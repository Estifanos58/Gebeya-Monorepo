import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
import {
  CartItem,
  CheckoutShippingDetails,
  HydratedCartItem,
  MockOrder,
  MockUser,
  resolveProductSku,
  Vendor,
} from '../models/marketplace';
import { AuthStore } from './auth-store';
import { CatalogRepository } from './catalog';
import { INVENTORY_API, ORDER_API } from './marketplace-api';
import { ApiClientService, extractHttpErrorMessage } from './api-client.service';
import {
  CartResponse,
  CheckoutOrderRequest,
  CustomerOrderResponse,
  PaymentResponse,
} from '../models/api-contracts';
import { VendorStudioStore } from './vendor-studio-store';

const CART_STORAGE_PREFIX = 'gebeya3d_cart_v1';
const USER_STORAGE_PREFIX = 'gebeya3d_user_v1';

export interface VendorCartGroup {
  vendor: Vendor;
  items: HydratedCartItem[];
  vendorSubtotal: number;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly orderApi = inject(ORDER_API);
  private readonly auth = inject(AuthStore);
  private readonly vendorStudio = inject(VendorStudioStore);
  private readonly apiClient = inject(ApiClientService);

  readonly checkoutError = signal<string | null>(null);
  readonly isSubmittingOrder = signal<boolean>(false);

  private activeScope = 'guest';

  private readonly rawItems = signal<CartItem[]>([]);
  readonly user = signal<MockUser>(this.catalog.getDefaultUser());
  readonly lastOrder = signal<MockOrder | null>(null);
  readonly orderHistory = signal<MockOrder[]>([]);
  readonly stockNotice = signal<string | null>(null);
  readonly isSimulatedCheckout = this.orderApi.isSimulated;

  readonly items = computed<HydratedCartItem[]>(() => {
    // Subscribe reactively to live vendor catalog & inventory updates
    this.catalog.version();
    this.inventoryApi.stockVersion?.();

    const hydrated: HydratedCartItem[] = [];
    for (const item of this.rawItems()) {
      const product = this.catalog.getProductById(item.productId);
      if (!product || (product.status && product.status !== 'published')) continue;
      const vendor = this.catalog.getVendorById(product.vendorId);
      if (!vendor) continue;
      const variant =
        product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
      if (!variant) continue;
      const stock = this.inventoryApi.getVariantStock(product, variant.id);
      const unitPrice = product.price + variant.priceDelta;
      hydrated.push({
        ...item,
        product,
        vendor,
        variant,
        unitPrice,
        lineTotal: unitPrice * item.quantity,
        maxAvailable: stock.availableQuantity,
      });
    }
    return hydrated;
  });

  readonly hasStockIssues = computed<boolean>(() =>
    this.items().some(
      (item) =>
        item.maxAvailable !== undefined &&
        (item.maxAvailable <= 0 || item.quantity > item.maxAvailable),
    ),
  );

  readonly groupedByVendor = computed<VendorCartGroup[]>(() => {
    const map = new Map<string, VendorCartGroup>();
    for (const item of this.items()) {
      const existing = map.get(item.vendor.id);
      if (existing) {
        existing.items.push(item);
        existing.vendorSubtotal += item.lineTotal;
      } else {
        map.set(item.vendor.id, {
          vendor: item.vendor,
          items: [item],
          vendorSubtotal: item.lineTotal,
        });
      }
    }
    return Array.from(map.values());
  });

  readonly totalCount = computed<number>(() =>
    this.items().reduce((sum, item) => sum + item.quantity, 0),
  );

  readonly subtotal = computed<number>(() =>
    this.items().reduce((sum, item) => sum + item.lineTotal, 0),
  );

  readonly complimentaryShippingThreshold = 500;

  readonly shippingFee = computed<number>(() => {
    const sub = this.subtotal();
    if (sub === 0 || sub >= this.complimentaryShippingThreshold) {
      return 0;
    }
    return 25;
  });

  readonly grandTotal = computed<number>(() => this.subtotal() + this.shippingFee());

  constructor() {
    this.activeScope = this.auth.currentUser()?.id ?? 'guest';
    this.hydrateFromStorage(this.activeScope);

    effect(() => {
      const nextScope = this.auth.currentUser()?.id ?? 'guest';
      if (nextScope === this.activeScope) return;
      untracked(() => this.handleScopeTransition(this.activeScope, nextScope));
    });

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncCartFromBackend();
    }
  }

  async syncCartFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const res = await this.apiClient.get<CartResponse>('/cart');
      if (res?.data?.items) {
        const remoteItems: CartItem[] = res.data.items.map((line) => ({
          id: line.id,
          key: `${line.productId}::${line.variantId ?? ''}::${line.size}`,
          productSkuId: line.productSkuId,
          productId: line.productId,
          variantId: line.variantId ?? '',
          size: line.size,
          quantity: line.quantity,
        }));
        this.rawItems.set(remoteItems);
        this.persistCart();
      }
    } catch {
      // Retain local storage fallback if offline
    }
  }

  addItem(productId: string, variantId: string, size: string, quantity = 1): boolean {
    const product = this.catalog.getProductById(productId);
    if (!product || (product.status && product.status !== 'published')) return false;
    const stock = this.inventoryApi.getVariantStock(product, variantId);
    if (!stock.inStock || stock.availableQuantity <= 0) {
      this.stockNotice.set(`${product.name} is currently out of stock.`);
      return false;
    }

    const maxAllowed = Math.min(10, stock.availableQuantity);
    const requested = Math.max(1, Math.floor(quantity));
    const key = `${productId}::${variantId}::${size}`;
    const resolvedSkuId = resolveProductSku(product, variantId, size)?.id;
    this.lastOrder.set(null);
    this.stockNotice.set(null);

    let clamped = false;
    this.rawItems.update((list) => {
      const index = list.findIndex((entry) => entry.key === key);
      if (index === -1) {
        const nextQty = Math.min(maxAllowed, requested);
        clamped = nextQty < requested;
        return [
          ...list,
          {
            key,
            productSkuId: resolvedSkuId,
            productId,
            variantId,
            size,
            quantity: nextQty,
          },
        ];
      }
      const combined = list[index].quantity + requested;
      const nextQty = Math.min(maxAllowed, combined);
      clamped = nextQty < combined;
      const next = [...list];
      next[index] = {
        ...next[index],
        productSkuId: next[index].productSkuId ?? resolvedSkuId,
        quantity: nextQty,
      };
      return next;
    });

    if (clamped) {
      this.stockNotice.set(
        `Limited to ${maxAllowed} available units for ${product.name}.`,
      );
    }
    this.persistCart();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post<CartResponse>('/cart/add', {
          productSkuId: resolvedSkuId,
          productId,
          variantId,
          size,
          quantity: requested,
        })
        .then((res) => {
          if (res?.data?.items) {
            this.rawItems.set(
              res.data.items.map((line) => ({
                id: line.id,
                key: `${line.productId}::${line.variantId ?? ''}::${line.size}`,
                productSkuId: line.productSkuId,
                productId: line.productId,
                variantId: line.variantId ?? '',
                size: line.size,
                quantity: line.quantity,
              })),
            );
            this.persistCart();
          }
        })
        .catch(() => undefined);
    }
    return true;
  }

  updateQuantity(key: string, delta: number): void {
    this.stockNotice.set(null);
    this.rawItems.update((list) => {
      const next: CartItem[] = [];
      for (const item of list) {
        if (item.key !== key) {
          next.push(item);
          continue;
        }
        const product = this.catalog.getProductById(item.productId);
        const stock = product
          ? this.inventoryApi.getVariantStock(product, item.variantId)
          : { availableQuantity: 10, inStock: true };
        const updatedQty = item.quantity + delta;
        if (updatedQty <= 0) {
          continue;
        }
        if (stock.availableQuantity <= 0) {
          if (product) {
            this.stockNotice.set(
              `${product.name} is currently out of stock. Remove it or save it to your wishlist.`,
            );
          }
          next.push(item);
          continue;
        }
        const maxAllowed = Math.min(10, stock.availableQuantity);
        const finalQty = Math.min(maxAllowed, updatedQty);
        if (finalQty < updatedQty && product) {
          this.stockNotice.set(
            `Maximum ${maxAllowed} units currently available for ${product.name}.`,
          );
        }
        next.push({ ...item, quantity: finalQty });
      }
      return next;
    });
    this.persistCart();
  }

  removeItem(key: string): void {
    const existing = this.rawItems().find((i) => i.key === key);
    this.stockNotice.set(null);
    this.rawItems.update((list) => list.filter((item) => item.key !== key));
    this.persistCart();
    if (existing?.id && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient.delete(`/cart/${encodeURIComponent(existing.id)}`).catch(() => undefined);
    }
  }

  clearCart(): void {
    this.stockNotice.set(null);
    this.rawItems.set([]);
    this.persistCart();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient.delete('/cart/delete').catch(() => undefined);
    }
  }

  async placeOrderAsync(
    details?: CheckoutShippingDetails,
  ): Promise<{ order: MockOrder | null; paymentUrl?: string; error?: string }> {
    this.checkoutError.set(null);
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      const mock = this.placeMockOrder(details);
      return { order: mock };
    }

    const items = this.items();
    if (items.length === 0) return { order: null, error: 'Your bag is empty.' };

    this.isSubmittingOrder.set(true);
    try {
      const currentUser = this.user();
      const recipient = details?.fullName.trim() || currentUser.name;
      const email = details?.email.trim() || currentUser.email;
      const city = details?.city.trim() || currentUser.city;
      const address = details?.address.trim() || currentUser.address;
      const contactInfo =
        details?.contactInfo?.trim() ||
        details?.phone?.trim() ||
        this.auth.currentUser()?.phone ||
        email;

      const req: CheckoutOrderRequest = {
        recipient,
        email,
        city,
        deliveryAddress: address,
        contactInfo,
        deliveryNotes: details?.deliveryNotes,
      };
      const orderRes = await this.apiClient.post<CustomerOrderResponse>('/order', req);
      const record = orderRes.data;

      let paymentUrl: string | undefined;
      try {
        const payRes = await this.apiClient.post<PaymentResponse>('/payment/chapa/initialize', {
          orderId: record.uuid ?? record.orderNumber,
          idempotencyKey: `chk-${record.orderNumber}`,
        });
        paymentUrl = payRes.data?.paymentUrl;
      } catch {
        // Order created; payment initialization can be retried
      }

      const orderSummary: MockOrder = {
        orderNumber: record.orderNumber,
        placedAt: record.placedAt,
        itemCount: record.itemCount,
        vendorCount: record.vendorCount,
        subtotal: record.subtotal,
        shippingFee: record.shippingFee,
        total: record.total,
        recipient: record.recipient,
        email: record.email,
        city: record.city,
        address: record.address,
        isSimulated: record.isSimulated,
        paymentStatus: 'simulated_no_charge',
      };

      this.lastOrder.set(orderSummary);
      this.orderHistory.update((history) => [orderSummary, ...history].slice(0, 10));
      this.rawItems.set([]);
      this.persistCart();
      void this.catalog.refreshFromBackend();
      return { order: orderSummary, paymentUrl };
    } catch (err) {
      const msg = extractHttpErrorMessage(err);
      this.checkoutError.set(msg);
      return { order: null, error: msg };
    } finally {
      this.isSubmittingOrder.set(false);
    }
  }

  placeMockOrder(details?: CheckoutShippingDetails): MockOrder | null {
    const items = this.items();
    const count = this.totalCount();
    const vendorCount = this.groupedByVendor().length;
    const subtotal = this.subtotal();
    const shippingFee = this.shippingFee();
    const total = this.grandTotal();
    if (count === 0) return null;

    // Live stock re-validation immediately prior to confirming order
    for (const entry of items) {
      const stock = this.inventoryApi.getVariantStock(entry.product, entry.variant.id);
      if (!stock.inStock || stock.availableQuantity < entry.quantity) {
        this.stockNotice.set(
          stock.availableQuantity <= 0
            ? `${entry.product.name} (${entry.variant.name}) went out of stock. Remove it from your bag to proceed.`
            : `Only ${stock.availableQuantity} units remain for ${entry.product.name}. Please adjust quantity before checkout.`,
        );
        return null;
      }
    }

    const currentUser = this.user();
    const recipient = details?.fullName.trim() || currentUser.name;
    const email = details?.email.trim() || currentUser.email;
    const city = details?.city.trim() || currentUser.city;
    const address = details?.address.trim() || currentUser.address;

    this.user.set({ name: recipient, email, city, address });
    this.persistUser();

    this.inventoryApi.reserveLocalStock(items);
    const order = this.orderApi.submitOrder({
      items,
      shipping: {
        fullName: recipient,
        email,
        city,
        address,
        deliveryNotes: details?.deliveryNotes,
      },
      subtotal,
      shippingFee,
      total,
      vendorCount,
    });

    this.lastOrder.set(order);
    this.orderHistory.update((history) => [order, ...history].slice(0, 10));

    const customerId = this.auth.currentUser()?.id ?? 'guest-session';
    this.vendorStudio.recordCheckoutOrder(order, items, customerId, details?.deliveryNotes);

    this.clearCart();
    return order;
  }

  dismissOrderReceipt(): void {
    this.lastOrder.set(null);
  }

  clearStockNotice(): void {
    this.stockNotice.set(null);
  }

  private handleScopeTransition(prevScope: string, nextScope: string): void {
    const guestCarryOver = prevScope === 'guest' && nextScope !== 'guest' ? [...this.rawItems()] : [];
    this.activeScope = nextScope;
    this.stockNotice.set(null);
    this.hydrateFromStorage(nextScope);

    // Merge guest bag items cleanly when signing into an account
    if (guestCarryOver.length > 0) {
      const merged = new Map<string, CartItem>();
      for (const existing of this.rawItems()) {
        merged.set(existing.key, { ...existing });
      }
      for (const guestItem of guestCarryOver) {
        const existing = merged.get(guestItem.key);
        if (existing) {
          merged.set(guestItem.key, {
            ...existing,
            quantity: Math.min(10, existing.quantity + guestItem.quantity),
          });
        } else {
          merged.set(guestItem.key, { ...guestItem });
        }
      }
      this.rawItems.set(Array.from(merged.values()));
      this.persistCart();
      this.clearScopedStorage('guest');
    }
  }

  private cartKey(scope: string): string {
    return scope === 'guest' ? CART_STORAGE_PREFIX : `${CART_STORAGE_PREFIX}::${scope}`;
  }

  private userKey(scope: string): string {
    return scope === 'guest' ? USER_STORAGE_PREFIX : `${USER_STORAGE_PREFIX}::${scope}`;
  }

  private clearScopedStorage(scope: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.removeItem(this.cartKey(scope));
    } catch {
      // Ignore storage errors
    }
  }

  private hydrateFromStorage(scope: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const rawCart = window.localStorage.getItem(this.cartKey(scope));
      if (rawCart) {
        const parsed = JSON.parse(rawCart) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (x): x is CartItem =>
              typeof x === 'object' &&
              x !== null &&
              typeof (x as CartItem).key === 'string' &&
              typeof (x as CartItem).productId === 'string' &&
              typeof (x as CartItem).variantId === 'string' &&
              typeof (x as CartItem).size === 'string' &&
              typeof (x as CartItem).quantity === 'number' &&
              (x as CartItem).quantity > 0,
          );
          this.rawItems.set(valid);
        } else {
          this.rawItems.set([]);
        }
      } else {
        this.rawItems.set([]);
      }

      const rawUser = window.localStorage.getItem(this.userKey(scope));
      if (rawUser) {
        const parsedUser = JSON.parse(rawUser) as Partial<MockUser>;
        if (parsedUser.name && parsedUser.email) {
          const fallback = this.catalog.getDefaultUser();
          this.user.set({
            name: parsedUser.name,
            email: parsedUser.email,
            city: parsedUser.city ?? fallback.city,
            address: parsedUser.address ?? fallback.address,
          });
          return;
        }
      }

      const signed = this.auth.currentUser();
      const addr = this.auth.defaultAddress();
      const fallback = this.catalog.getDefaultUser();
      this.user.set(
        signed
          ? {
              name: addr?.recipient || signed.name,
              email: signed.email,
              city: addr?.city || fallback.city,
              address: addr ? `${addr.streetAddress}, ${addr.subCity}` : fallback.address,
            }
          : fallback,
      );
    } catch {
      this.rawItems.set([]);
    }
  }

  private persistCart(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(this.cartKey(this.activeScope), JSON.stringify(this.rawItems()));
    } catch {
      // Ignore storage write errors
    }
  }

  private persistUser(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(this.userKey(this.activeScope), JSON.stringify(this.user()));
    } catch {
      // Ignore storage write errors
    }
  }
}
