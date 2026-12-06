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
import { INVENTORY_API, MARKETPLACE_API_CONFIG, ORDER_API } from './marketplace-api';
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
  private readonly apiConfig = inject(MARKETPLACE_API_CONFIG);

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
      const stock = this.inventoryApi.getVariantStock(product, variant.id, item.size);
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

  private applyRemoteCartItems(lines: CartResponse['data']['items']): void {
    const remoteItems: CartItem[] = lines.map((line) => ({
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

  async syncCartFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    const res = await this.apiClient.get<CartResponse>('/cart');
    if (res?.data?.items) {
      this.applyRemoteCartItems(res.data.items);
    }
  }

  addItem(productId: string, variantId: string, size: string, quantity = 1): boolean {
    const prep = this.applyLocalAddItem(productId, variantId, size, quantity);
    if (!prep.added) return false;
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncAddItemRemote(prep.snapshot, prep.payload);
    }
    return true;
  }

  async addItemAsync(
    productId: string,
    variantId: string,
    size: string,
    quantity = 1,
  ): Promise<boolean> {
    const prep = this.applyLocalAddItem(productId, variantId, size, quantity);
    if (!prep.added) return false;
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      return this.syncAddItemRemote(prep.snapshot, prep.payload);
    }
    return true;
  }

  private async syncAddItemRemote(
    snapshot: CartItem[],
    payload: {
      productSkuId?: string;
      productId: string;
      variantId: string;
      size: string;
      quantity: number;
    },
  ): Promise<boolean> {
    try {
      const res = await this.apiClient.post<CartResponse>('/cart/add', payload);
      if (res?.data?.items) {
        this.applyRemoteCartItems(res.data.items);
      }
      return true;
    } catch (err) {
      this.rawItems.set(snapshot);
      this.persistCart();
      this.stockNotice.set(extractHttpErrorMessage(err));
      return false;
    }
  }

  private applyLocalAddItem(
    productId: string,
    variantId: string,
    size: string,
    quantity = 1,
  ): {
    added: boolean;
    snapshot: CartItem[];
    payload: {
      productSkuId?: string;
      productId: string;
      variantId: string;
      size: string;
      quantity: number;
    };
  } {
    const emptyPayload = { productId, variantId, size, quantity };
    const product = this.catalog.getProductById(productId);
    if (!product || (product.status && product.status !== 'published')) {
      this.stockNotice.set('This product is currently unavailable.');
      return { added: false, snapshot: [], payload: emptyPayload };
    }
    const stock = this.inventoryApi.getVariantStock(product, variantId, size);
    if (!stock.inStock || stock.availableQuantity <= 0) {
      this.stockNotice.set(`${product.name} is currently out of stock.`);
      return { added: false, snapshot: [], payload: emptyPayload };
    }

    const maxAllowed = Math.min(10, stock.availableQuantity);
    const requested = Math.max(1, Math.floor(quantity));
    const key = `${productId}::${variantId}::${size}`;
    const resolvedSkuId = resolveProductSku(product, variantId, size)?.id;
    this.lastOrder.set(null);
    this.stockNotice.set(null);

    const snapshot = [...this.rawItems()];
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
    return {
      added: true,
      snapshot,
      payload: {
        productSkuId: resolvedSkuId,
        productId: product.uuid ?? productId,
        variantId,
        size,
        quantity: requested,
      },
    };
  }

  async updateQuantity(key: string, delta: number): Promise<boolean> {
    this.stockNotice.set(null);
    const snapshot = [...this.rawItems()];
    let targetItem: CartItem | undefined;
    let nextQuantity = 0;

    this.rawItems.update((list) => {
      const next: CartItem[] = [];
      for (const item of list) {
        if (item.key !== key) {
          next.push(item);
          continue;
        }
        targetItem = item;
        const product = this.catalog.getProductById(item.productId);
        const stock = product
          ? this.inventoryApi.getVariantStock(product, item.variantId, item.size)
          : { availableQuantity: 10, inStock: true };
        const updatedQty = item.quantity + delta;
        if (updatedQty <= 0) {
          nextQuantity = 0;
          continue;
        }
        if (stock.availableQuantity <= 0) {
          if (product) {
            this.stockNotice.set(
              `${product.name} is currently out of stock. Remove it or save it to your wishlist.`,
            );
          }
          nextQuantity = item.quantity;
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
        nextQuantity = finalQty;
        next.push({ ...item, quantity: finalQty });
      }
      return next;
    });
    this.persistCart();

    if (targetItem && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      const skuOrItemId = targetItem.productSkuId ?? targetItem.id;
      if (skuOrItemId) {
        try {
          const res =
            nextQuantity <= 0 && targetItem.id
              ? await this.apiClient.delete<CartResponse>(
                  `/cart/${encodeURIComponent(targetItem.id)}`,
                )
              : await this.apiClient.patch<CartResponse>('/cart/update', {
                  productSkuId: skuOrItemId,
                  quantity: nextQuantity,
                });
          if (res?.data?.items) {
            this.applyRemoteCartItems(res.data.items);
          }
          return true;
        } catch (err) {
          this.rawItems.set(snapshot);
          this.persistCart();
          this.stockNotice.set(extractHttpErrorMessage(err));
          return false;
        }
      }
    }
    return true;
  }

  async removeItem(key: string): Promise<boolean> {
    const snapshot = [...this.rawItems()];
    const existing = snapshot.find((i) => i.key === key);
    this.stockNotice.set(null);
    this.rawItems.update((list) => list.filter((item) => item.key !== key));
    this.persistCart();
    const deleteId = existing?.id ?? existing?.productSkuId;
    if (deleteId && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        const res = await this.apiClient.delete<CartResponse>(
          `/cart/${encodeURIComponent(deleteId)}`,
        );
        if (res?.data?.items) {
          this.applyRemoteCartItems(res.data.items);
        }
        return true;
      } catch (err) {
        this.rawItems.set(snapshot);
        this.persistCart();
        this.stockNotice.set(extractHttpErrorMessage(err));
        return false;
      }
    }
    return true;
  }

  async clearCart(): Promise<boolean> {
    const snapshot = [...this.rawItems()];
    this.stockNotice.set(null);
    this.rawItems.set([]);
    this.persistCart();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        await this.apiClient.delete('/cart/delete');
        return true;
      } catch (err) {
        this.rawItems.set(snapshot);
        this.persistCart();
        this.stockNotice.set(extractHttpErrorMessage(err));
        return false;
      }
    }
    return true;
  }

  async placeOrderAsync(
    details?: CheckoutShippingDetails,
  ): Promise<{ order: MockOrder | null; paymentUrl?: string; error?: string }> {
    this.checkoutError.set(null);
    if (!this.apiClient.canUseRemoteApi || this.apiConfig.mode === 'local-demo') {
      if (this.apiConfig.mode === 'remote-api') {
        const msg = 'Backend API is unavailable. Please try again.';
        this.checkoutError.set(msg);
        return { order: null, error: msg };
      }
      const mock = this.placeMockOrder(details);
      return { order: mock };
    }

    if (!this.apiClient.accessToken()) {
      const msg = 'Please sign in to complete your order.';
      this.checkoutError.set(msg);
      return { order: null, error: msg };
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

      const orderKey = record.uuid ?? record.orderNumber;
      const userKey = this.auth.currentUser()?.id ?? 'user';
      const selectedGateway: 'chapa' | 'stripe' =
        details?.paymentGateway === 'stripe' ? 'stripe' : 'chapa';
      let paymentUrl: string | undefined;
      let txRef: string | undefined;
      let resolvedGateway: 'chapa' | 'stripe' = selectedGateway;
      let paymentInitError: string | undefined;

      try {
        const payRes = await this.apiClient.post<PaymentResponse>('/payment/initialize', {
          orderId: orderKey,
          gateway: selectedGateway,
          idempotencyKey: `chk-${userKey}-${orderKey}-${selectedGateway}`,
        });
        paymentUrl = payRes.data?.paymentUrl;
        txRef = payRes.data?.reference;
        if (payRes.data?.gateway === 'stripe' || payRes.data?.gateway === 'chapa') {
          resolvedGateway = payRes.data.gateway;
        }
      } catch (payErr) {
        paymentInitError = extractHttpErrorMessage(payErr);
        this.checkoutError.set(paymentInitError);
      }

      const orderSummary: MockOrder = {
        id: record.id,
        uuid: record.uuid,
        orderNumber: record.orderNumber,
        placedAt: record.placedAt,
        itemCount: record.itemCount,
        vendorCount: record.vendorCount,
        subtotal: record.subtotal,
        shippingFee: record.shippingFee,
        total: record.total,
        recipient: record.recipient,
        email: record.email,
        contactInfo,
        city: record.city,
        address: record.address,
        isSimulated: Boolean(record.isSimulated),
        paymentStatus: record.paymentStatus ?? 'pending',
        paymentUrl,
        paymentGateway: resolvedGateway,
        txRef,
      };

      this.lastOrder.set(orderSummary);
      this.orderHistory.update((history) => [orderSummary, ...history].slice(0, 10));
      this.rawItems.set([]);
      this.persistCart();
      void this.catalog.refreshFromBackend();
      return { order: orderSummary, paymentUrl, error: paymentInitError };
    } catch (err) {
      const msg = extractHttpErrorMessage(err);
      this.checkoutError.set(msg);
      return { order: null, error: msg };
    } finally {
      this.isSubmittingOrder.set(false);
    }
  }

  async retryOrderPayment(
    orderKey: string,
    gateway: 'chapa' | 'stripe' = 'chapa',
  ): Promise<{ paymentUrl?: string; txRef?: string; error?: string }> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return { error: 'Please sign in to retry payment.' };
    }
    this.checkoutError.set(null);
    try {
      const payRes = await this.apiClient.post<PaymentResponse>('/payment/initialize', {
        orderId: orderKey,
        gateway,
        idempotencyKey: `retry-${orderKey}-${gateway}-${Date.now()}`,
      });
      const paymentUrl = payRes.data?.paymentUrl;
      const txRef = payRes.data?.reference;
      const resolvedGateway: 'chapa' | 'stripe' =
        payRes.data?.gateway === 'stripe' ? 'stripe' : gateway;
      const cur = this.lastOrder();
      if (cur && (cur.uuid === orderKey || cur.orderNumber === orderKey || cur.id === orderKey)) {
        this.lastOrder.set({
          ...cur,
          paymentStatus: 'pending',
          paymentUrl,
          paymentGateway: resolvedGateway,
          txRef,
        });
      }
      this.orderHistory.update((list) =>
        list.map((o) =>
          o.uuid === orderKey || o.orderNumber === orderKey || o.id === orderKey
            ? { ...o, paymentStatus: 'pending', paymentUrl, paymentGateway: resolvedGateway, txRef }
            : o,
        ),
      );
      return { paymentUrl, txRef };
    } catch (err) {
      const msg = extractHttpErrorMessage(err);
      this.checkoutError.set(msg);
      return { error: msg };
    }
  }

  async verifyPayment(
    txRef: string,
    sessionId?: string,
  ): Promise<PaymentResponse['data'] | null> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return null;
    const res = await this.apiClient.post<PaymentResponse>('/payment/verify', {
      tx_ref: txRef,
      ...(sessionId ? { session_id: sessionId } : {}),
    });
    const payment = res?.data ?? null;
    if (payment) {
      const mappedStatus: MockOrder['paymentStatus'] =
        payment.status === 'success'
          ? 'paid'
          : payment.status === 'failed'
            ? 'failed'
            : 'pending';

      const currentLast = this.lastOrder();
      if (currentLast && (currentLast.txRef === txRef || currentLast.uuid === payment.customerOrderId || currentLast.orderNumber === payment.orderNumber)) {
        this.lastOrder.set({
          ...currentLast,
          paymentStatus: mappedStatus,
          txRef: payment.reference ?? txRef,
          paymentUrl: payment.paymentUrl ?? currentLast.paymentUrl,
        });
      } else {
        const orderKey = payment.customerOrderId ?? payment.orderNumber;
        if (orderKey) {
          try {
            const orderRes = await this.apiClient.get<CustomerOrderResponse>(
              `/order/${encodeURIComponent(orderKey)}`,
            );
            const r = orderRes?.data;
            if (r) {
              this.lastOrder.set({
                id: r.id,
                uuid: r.uuid,
                orderNumber: r.orderNumber,
                placedAt: r.placedAt,
                itemCount: r.itemCount,
                vendorCount: r.vendorCount,
                subtotal: r.subtotal,
                shippingFee: r.shippingFee,
                total: r.total,
                recipient: r.recipient,
                email: r.email,
                city: r.city,
                address: r.address,
                isSimulated: Boolean(r.isSimulated),
                paymentStatus: mappedStatus,
                paymentUrl: payment.paymentUrl,
                txRef: payment.reference ?? txRef,
              });
            }
          } catch {
            // Fall back to orderHistory after sync below
          }
        }
      }

      await this.syncCustomerOrdersFromBackend();
      if (!this.lastOrder() && payment.orderNumber) {
        const fromHistory = this.orderHistory().find(
          (o) =>
            o.orderNumber === payment.orderNumber ||
            (payment.customerOrderId && o.uuid === payment.customerOrderId),
        );
        if (fromHistory) {
          this.lastOrder.set({
            ...fromHistory,
            paymentStatus: mappedStatus,
            paymentUrl: payment.paymentUrl,
            txRef: payment.reference ?? txRef,
          });
        }
      }
    }
    return payment;
  }

  async syncCustomerOrdersFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    const res = await this.apiClient.get<{ data: CustomerOrderResponse['data'][] }>('/order');
    if (Array.isArray(res?.data)) {
      this.orderHistory.set(
        res.data.map((r) => ({
          id: r.id,
          uuid: r.uuid,
          orderNumber: r.orderNumber,
          placedAt: r.placedAt,
          itemCount: r.itemCount,
          vendorCount: r.vendorCount,
          subtotal: r.subtotal,
          shippingFee: r.shippingFee,
          total: r.total,
          recipient: r.recipient,
          email: r.email,
          city: r.city,
          address: r.address,
          isSimulated: Boolean(r.isSimulated),
          paymentStatus: r.paymentStatus,
        })),
      );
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

      if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
        void this.apiClient
          .post<CartResponse>('/cart/merge', {
            items: guestCarryOver.map((g) => ({
              productSkuId: g.productSkuId,
              productId: g.productId,
              variantId: g.variantId,
              size: g.size,
              quantity: g.quantity,
            })),
          })
          .then((res) => {
            if (res?.data?.items) {
              this.applyRemoteCartItems(res.data.items);
            }
          })
          .catch((err) => {
            this.stockNotice.set(extractHttpErrorMessage(err));
          });
      }
    } else if (nextScope !== 'guest' && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncCartFromBackend().catch(() => undefined);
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
