import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID, signal, Signal } from '@angular/core';
import {
  DEFAULT_MOCK_USER,
  MARKETPLACE_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
} from '../data/mock-catalog';
import {
  CategoryDefinition,
  CheckoutShippingDetails,
  HydratedCartItem,
  MockOrder,
  MockUser,
  Product,
  Vendor,
} from '../models/marketplace';

const INVENTORY_STORAGE_KEY = 'gebeya3d_inventory_overrides_v1';

export interface MarketplaceApiConfig {
  /** Null when operating in standalone frontend demonstration mode */
  apiBaseUrl: string | null;
  mode: 'local-demo' | 'remote-api';
  /** Explicitly documents that local demo checkout never processes real payments */
  simulatedCheckoutOnly: boolean;
}

export const DEFAULT_MARKETPLACE_API_CONFIG: MarketplaceApiConfig = {
  apiBaseUrl: null,
  mode: 'local-demo',
  simulatedCheckoutOnly: true,
};

export const MARKETPLACE_API_CONFIG = new InjectionToken<MarketplaceApiConfig>(
  'MARKETPLACE_API_CONFIG',
  {
    providedIn: 'root',
    factory: () => DEFAULT_MARKETPLACE_API_CONFIG,
  },
);

export interface CatalogApiGateway {
  readonly isRemote: boolean;
  getCategories(): readonly CategoryDefinition[];
  getVendors(): readonly Vendor[];
  getProducts(): readonly Product[];
  getDefaultUser(): MockUser;
}

export interface StockAvailability {
  inStock: boolean;
  availableQuantity: number;
  lowStock: boolean;
  lowStockThreshold?: number;
}

export interface InventoryApiGateway {
  readonly stockVersion?: Signal<number>;
  getVariantStock(product: Product, variantId: string): StockAvailability;
  clampQuantity(product: Product, variantId: string, requestedQuantity: number): number;
  reserveLocalStock(items: readonly HydratedCartItem[]): void;
  setVariantStock?(productId: string, variantId: string, quantity: number): void;
  setLowStockThreshold?(productId: string, variantId: string, threshold: number): void;
}

export interface OrderSubmissionRequest {
  items: readonly HydratedCartItem[];
  shipping: CheckoutShippingDetails;
  subtotal: number;
  shippingFee: number;
  total: number;
  vendorCount: number;
}

export interface OrderApiGateway {
  readonly isSimulated: boolean;
  submitOrder(request: OrderSubmissionRequest): MockOrder;
}

/**
 * Deterministic mock stock computation keyed by product/variant ID so inventory
 * rules are exercised cleanly without backend dependencies.
 */
function computeDeterministicStock(productId: string, variantId: string, inStock: boolean): number {
  if (!inStock) return 0;
  let hash = 0;
  const key = `${productId}:${variantId}`;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return 3 + (hash % 8); // 3..10 units per variant
}

@Injectable({ providedIn: 'root' })
export class LocalMockCatalogGateway implements CatalogApiGateway {
  readonly isRemote = false;

  getCategories(): readonly CategoryDefinition[] {
    return MARKETPLACE_CATEGORIES;
  }

  getVendors(): readonly Vendor[] {
    return MOCK_VENDORS;
  }

  getProducts(): readonly Product[] {
    return MOCK_PRODUCTS;
  }

  getDefaultUser(): MockUser {
    return DEFAULT_MOCK_USER;
  }
}

interface StoredInventoryState {
  overrides?: Record<string, number>;
  thresholds?: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class LocalMockInventoryGateway implements InventoryApiGateway {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly localReservations = new Map<string, number>();
  private readonly explicitOverrides = new Map<string, number>();
  private readonly thresholdOverrides = new Map<string, number>();

  readonly stockVersion = signal<number>(0);

  constructor() {
    this.hydrate();
  }

  getVariantStock(product: Product, variantId: string): StockAvailability {
    // Establish reactive signal dependency when called inside Angular computed()
    this.stockVersion();
    const variant =
      product.variants.find((v) => v.id === variantId) ?? product.variants[0];
    if (!variant) {
      return { inStock: false, availableQuantity: 0, lowStock: false, lowStockThreshold: 3 };
    }

    const key = `${product.id}::${variant.id}`;
    const threshold =
      this.thresholdOverrides.get(key) ?? variant.lowStockThreshold ?? 3;

    if (this.explicitOverrides.has(key)) {
      const qty = Math.max(0, Math.floor(this.explicitOverrides.get(key)!));
      return {
        inStock: qty > 0,
        availableQuantity: qty,
        lowStock: qty > 0 && qty <= threshold,
        lowStockThreshold: threshold,
      };
    }

    if (!variant.inStock) {
      return { inStock: false, availableQuantity: 0, lowStock: false, lowStockThreshold: threshold };
    }

    const baseStock =
      typeof variant.stockQuantity === 'number'
        ? Math.max(0, Math.floor(variant.stockQuantity))
        : computeDeterministicStock(product.id, variant.id, variant.inStock);
    const reserved = this.localReservations.get(key) ?? 0;
    const availableQuantity = Math.max(0, baseStock - reserved);
    return {
      inStock: availableQuantity > 0,
      availableQuantity,
      lowStock: availableQuantity > 0 && availableQuantity <= threshold,
      lowStockThreshold: threshold,
    };
  }

  clampQuantity(product: Product, variantId: string, requestedQuantity: number): number {
    const { availableQuantity } = this.getVariantStock(product, variantId);
    if (availableQuantity <= 0) return 0;
    return Math.max(1, Math.min(availableQuantity, Math.floor(requestedQuantity)));
  }

  reserveLocalStock(items: readonly HydratedCartItem[]): void {
    for (const item of items) {
      const k = `${item.productId}::${item.variantId}`;
      if (this.explicitOverrides.has(k)) {
        const next = Math.max(0, this.explicitOverrides.get(k)! - item.quantity);
        this.explicitOverrides.set(k, next);
      } else {
        this.localReservations.set(k, (this.localReservations.get(k) ?? 0) + item.quantity);
      }
    }
    this.stockVersion.update((v) => v + 1);
    this.persist();
  }

  setVariantStock(productId: string, variantId: string, quantity: number): void {
    const k = `${productId}::${variantId}`;
    this.localReservations.delete(k);
    this.explicitOverrides.set(k, Math.max(0, Math.floor(quantity)));
    this.stockVersion.update((v) => v + 1);
    this.persist();
  }

  setLowStockThreshold(productId: string, variantId: string, threshold: number): void {
    const k = `${productId}::${variantId}`;
    this.thresholdOverrides.set(k, Math.max(1, Math.floor(threshold)));
    this.stockVersion.update((v) => v + 1);
    this.persist();
  }

  private hydrate(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(INVENTORY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredInventoryState;
      if (parsed.overrides && typeof parsed.overrides === 'object') {
        for (const [k, v] of Object.entries(parsed.overrides)) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            this.explicitOverrides.set(k, Math.floor(v));
          }
        }
      }
      if (parsed.thresholds && typeof parsed.thresholds === 'object') {
        for (const [k, v] of Object.entries(parsed.thresholds)) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
            this.thresholdOverrides.set(k, Math.floor(v));
          }
        }
      }
    } catch {
      // Ignore malformed localStorage
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const payload: StoredInventoryState = {
        overrides: Object.fromEntries(this.explicitOverrides.entries()),
        thresholds: Object.fromEntries(this.thresholdOverrides.entries()),
      };
      window.localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
}

@Injectable({ providedIn: 'root' })
export class LocalSimulatedOrderGateway implements OrderApiGateway {
  private readonly config = inject(MARKETPLACE_API_CONFIG);
  readonly isSimulated = this.config.simulatedCheckoutOnly;

  submitOrder(request: OrderSubmissionRequest): MockOrder {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const itemCount = request.items.reduce((sum, item) => sum + item.quantity, 0);

    return {
      orderNumber: `GBY-${suffix}`,
      placedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      itemCount,
      vendorCount: request.vendorCount,
      subtotal: request.subtotal,
      shippingFee: request.shippingFee,
      total: request.total,
      recipient: request.shipping.fullName.trim(),
      email: request.shipping.email.trim(),
      city: request.shipping.city.trim(),
      address: request.shipping.address.trim(),
      isSimulated: true,
      paymentStatus: 'simulated_no_charge',
    };
  }
}

export const CATALOG_API = new InjectionToken<CatalogApiGateway>('CATALOG_API', {
  providedIn: 'root',
  factory: () => inject(LocalMockCatalogGateway),
});

export const INVENTORY_API = new InjectionToken<InventoryApiGateway>('INVENTORY_API', {
  providedIn: 'root',
  factory: () => inject(LocalMockInventoryGateway),
});

export const ORDER_API = new InjectionToken<OrderApiGateway>('ORDER_API', {
  providedIn: 'root',
  factory: () => inject(LocalSimulatedOrderGateway),
});
