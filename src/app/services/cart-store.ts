import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  CartItem,
  CheckoutShippingDetails,
  HydratedCartItem,
  MockOrder,
  MockUser,
  Vendor,
} from '../models/marketplace';
import { CatalogRepository } from './catalog';

const CART_STORAGE_KEY = 'gebeya3d_cart_v1';
const USER_STORAGE_KEY = 'gebeya3d_user_v1';

export interface VendorCartGroup {
  vendor: Vendor;
  items: HydratedCartItem[];
  vendorSubtotal: number;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);

  private readonly rawItems = signal<CartItem[]>([]);
  readonly user = signal<MockUser>(this.catalog.getDefaultUser());
  readonly lastOrder = signal<MockOrder | null>(null);

  readonly items = computed<HydratedCartItem[]>(() => {
    const hydrated: HydratedCartItem[] = [];
    for (const item of this.rawItems()) {
      const product = this.catalog.getProductById(item.productId);
      if (!product) continue;
      const vendor = this.catalog.getVendorById(product.vendorId);
      if (!vendor) continue;
      const variant =
        product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
      if (!variant) continue;
      const unitPrice = product.price + variant.priceDelta;
      hydrated.push({
        ...item,
        product,
        vendor,
        variant,
        unitPrice,
        lineTotal: unitPrice * item.quantity,
      });
    }
    return hydrated;
  });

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
    this.hydrateFromStorage();
  }

  addItem(productId: string, variantId: string, size: string, quantity = 1): void {
    const safeQty = Math.max(1, Math.min(10, Math.floor(quantity)));
    const key = `${productId}::${variantId}::${size}`;
    this.lastOrder.set(null);

    this.rawItems.update((list) => {
      const index = list.findIndex((entry) => entry.key === key);
      if (index === -1) {
        return [...list, { key, productId, variantId, size, quantity: safeQty }];
      }
      const next = [...list];
      next[index] = {
        ...next[index],
        quantity: Math.min(10, next[index].quantity + safeQty),
      };
      return next;
    });
    this.persistCart();
  }

  updateQuantity(key: string, delta: number): void {
    this.rawItems.update((list) => {
      const next: CartItem[] = [];
      for (const item of list) {
        if (item.key !== key) {
          next.push(item);
          continue;
        }
        const updatedQty = item.quantity + delta;
        if (updatedQty > 0) {
          next.push({ ...item, quantity: Math.min(10, updatedQty) });
        }
      }
      return next;
    });
    this.persistCart();
  }

  removeItem(key: string): void {
    this.rawItems.update((list) => list.filter((item) => item.key !== key));
    this.persistCart();
  }

  clearCart(): void {
    this.rawItems.set([]);
    this.persistCart();
  }

  placeMockOrder(details?: CheckoutShippingDetails): MockOrder | null {
    const count = this.totalCount();
    const vendorCount = this.groupedByVendor().length;
    const subtotal = this.subtotal();
    const shippingFee = this.shippingFee();
    const total = this.grandTotal();
    if (count === 0) return null;

    const currentUser = this.user();
    const recipient = details?.fullName.trim() || currentUser.name;
    const email = details?.email.trim() || currentUser.email;
    const city = details?.city.trim() || currentUser.city;
    const address = details?.address.trim() || currentUser.address;

    this.user.set({ name: recipient, email, city, address });
    this.persistUser();

    const suffix = Math.floor(1000 + Math.random() * 9000);
    const order: MockOrder = {
      orderNumber: `GBY-${suffix}`,
      placedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      itemCount: count,
      vendorCount,
      subtotal,
      shippingFee,
      total,
      recipient,
      email,
      city,
      address,
    };

    this.lastOrder.set(order);
    this.clearCart();
    return order;
  }

  dismissOrderReceipt(): void {
    this.lastOrder.set(null);
  }

  private hydrateFromStorage(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);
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
        }
      }

      const rawUser = window.localStorage.getItem(USER_STORAGE_KEY);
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
        }
      }
    } catch {
      // Ignore malformed or blocked localStorage
    }
  }

  private persistCart(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.rawItems()));
    } catch {
      // Ignore storage write errors
    }
  }

  private persistUser(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(this.user()));
    } catch {
      // Ignore storage write errors
    }
  }
}
