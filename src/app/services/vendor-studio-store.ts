import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { AssetKind } from '../models/asset-management';
import { HydratedCartItem, MockOrder, Product } from '../models/marketplace';
import {
  AnalyticsPeriod,
  buildSku,
  CategoryRevenueSlice,
  ConversionFunnelStep,
  CustomerActivityEvent,
  CustomerOrderRecord,
  InventoryAdjustmentReason,
  InventoryLogEntry,
  ORDER_STATUS_LABELS,
  OrderFulfillmentStatus,
  OrderLineItem,
  PeriodDeltaSummary,
  ProductPerformanceRow,
  SalesDataPoint,
  Vendor3dAsset,
  VendorNotification,
  VendorNotificationType,
  VendorOrderSlice,
} from '../models/platform';
import { CatalogRepository } from './catalog';
import { GlbBlobStorageService } from './glb-blob-storage';
import { GlbValidatorService } from './glb-validator';
import { INVENTORY_API, MARKETPLACE_API_CONFIG } from './marketplace-api';
import { ApiClientService, extractHttpErrorMessage } from './api-client.service';
import {
  ApiEnvelope,
  CustomerOrderResponse,
  InventoryLogsResponse,
  Vendor3dAssetsResponse,
  VendorActivityResponse,
  VendorAnalyticsPayload,
  VendorAnalyticsResponse,
  VendorNotificationsResponse,
  VendorOrdersResponse,
} from '../models/api-contracts';

const STUDIO_STORAGE_KEY = 'gebeya3d_vendor_studio_v1';

export interface VendorStudioSeedGateway {
  readonly isRemote: boolean;
  getSeededOrders(): {
    customerOrders: CustomerOrderRecord[];
    vendorSlices: VendorOrderSlice[];
  };
  getSeededInventoryLogs(): InventoryLogEntry[];
  getSeededNotifications(): VendorNotification[];
  getSeededActivity(): CustomerActivityEvent[];
}

const SEEDED_VENDOR_SLICES: VendorOrderSlice[] = [
  {
    sliceId: 'slice-gby-9104-aa',
    orderNumber: 'GBY-9104',
    vendorId: 'vendor-addis-atelier',
    vendorName: 'Addis Atelier',
    customerId: 'user-demo-customer',
    customerName: 'Selamawit Bekele',
    customerEmail: 'selam.customer@gebeya.demo',
    city: 'Addis Ababa',
    address: 'Bole Medhanialem Road, Residence 14B',
    deliveryNotes: 'Call concierge upon arrival.',
    placedAt: '2 days ago',
    placedAtIso: '2026-04-06T09:20:00Z',
    items: [
      {
        productId: 'prod-shemma-coat',
        productSlug: 'shemma-tailored-overcoat',
        productName: 'Shemma Tailored Overcoat',
        vendorId: 'vendor-addis-atelier',
        vendorName: 'Addis Atelier',
        variantId: 'var-shemma-ivory',
        variantName: 'Raw Ivory',
        sku: 'GBY-SHEMMA-RAWI',
        size: 'M',
        quantity: 1,
        unitPrice: 480,
        lineTotal: 480,
        imageUrl: '/assets/products/shemma-overcoat.jpg',
      },
    ],
    subtotal: 480,
    status: 'shipped',
    trackingNumber: 'ET-COUR-48219',
    updatedAt: '2026-04-07T14:10:00Z',
    timeline: [
      { status: 'pending', at: '2026-04-06T09:20:00Z', note: 'Simulated order received via Gebeya Checkout.' },
      { status: 'confirmed', at: '2026-04-06T11:05:00Z', note: 'Confirmed by Addis Atelier order desk.' },
      { status: 'packed', at: '2026-04-07T08:40:00Z', note: 'Garment steamed, wrapped in cotton dust cover.' },
      { status: 'shipped', at: '2026-04-07T14:10:00Z', note: 'Dispatched with Bole Express Courier (ET-COUR-48219).' },
    ],
  },
  {
    sliceId: 'slice-gby-8842-aa',
    orderNumber: 'GBY-8842',
    vendorId: 'vendor-addis-atelier',
    vendorName: 'Addis Atelier',
    customerId: 'user-demo-customer',
    customerName: 'Selamawit Bekele',
    customerEmail: 'selam.customer@gebeya.demo',
    city: 'Addis Ababa',
    address: 'ECA Avenue, Atlas Tower Suite 602',
    placedAt: '9 days ago',
    placedAtIso: '2026-03-30T15:10:00Z',
    items: [
      {
        productId: 'prod-addis-linen-shirt',
        productSlug: 'addis-mandarin-linen-shirt',
        productName: 'Addis Tailored Linen Shirt',
        vendorId: 'vendor-addis-atelier',
        vendorName: 'Addis Atelier',
        variantId: 'var-shirt-chalk',
        variantName: 'Chalk Ivory',
        sku: 'GBY-ADDISM-CHAL',
        size: 'S',
        quantity: 2,
        unitPrice: 185,
        lineTotal: 370,
        imageUrl: '/assets/products/linen-tunic-shirt.jpg',
      },
    ],
    subtotal: 370,
    status: 'delivered',
    trackingNumber: 'ET-COUR-47011',
    updatedAt: '2026-04-02T16:30:00Z',
    timeline: [
      { status: 'pending', at: '2026-03-30T15:10:00Z', note: 'Simulated order received.' },
      { status: 'confirmed', at: '2026-03-30T17:00:00Z', note: 'Order verified by atelier.' },
      { status: 'packed', at: '2026-03-31T10:15:00Z', note: 'Packed in archive gift box.' },
      { status: 'shipped', at: '2026-04-01T09:00:00Z', note: 'Courier pickup completed.' },
      { status: 'delivered', at: '2026-04-02T16:30:00Z', note: 'Signed at Atlas Tower reception.' },
    ],
  },
  {
    sliceId: 'slice-gby-9218-aa',
    orderNumber: 'GBY-9218',
    vendorId: 'vendor-addis-atelier',
    vendorName: 'Addis Atelier',
    customerId: 'guest-yohannes',
    customerName: 'Yohannes Girma',
    customerEmail: 'yohannes.g@example.com',
    city: 'Addis Ababa',
    address: 'Old Airport District, Villa 9',
    placedAt: 'Today, 09:42',
    placedAtIso: '2026-04-08T09:42:00Z',
    items: [
      {
        productId: 'prod-obsidian-blazer',
        productSlug: 'obsidian-double-breasted-blazer',
        productName: 'Sculpted Leather Moto Jacket',
        vendorId: 'vendor-addis-atelier',
        vendorName: 'Addis Atelier',
        variantId: 'var-blazer-obsidian',
        variantName: 'Espresso Obsidian',
        sku: 'GBY-OBSIDI-ESPR',
        size: 'L',
        quantity: 1,
        unitPrice: 420,
        lineTotal: 420,
        imageUrl: '/assets/products/obsidian-blazer.jpg',
      },
      {
        productId: 'prod-entoto-trousers',
        productSlug: 'entoto-pleated-wool-trousers',
        productName: 'Entoto Super 120s Wool Trousers',
        vendorId: 'vendor-addis-atelier',
        vendorName: 'Addis Atelier',
        variantId: 'var-trouser-charcoal',
        variantName: 'Basalt Charcoal',
        sku: 'GBY-ENTOTO-BASA',
        size: '32',
        quantity: 1,
        unitPrice: 245,
        lineTotal: 245,
        imageUrl: '/assets/products/pleated-trousers.jpg',
      },
    ],
    subtotal: 665,
    status: 'pending',
    updatedAt: '2026-04-08T09:42:00Z',
    timeline: [
      { status: 'pending', at: '2026-04-08T09:42:00Z', note: 'Awaiting atelier confirmation.' },
    ],
  },
  {
    sliceId: 'slice-gby-9180-aa',
    orderNumber: 'GBY-9180',
    vendorId: 'vendor-addis-atelier',
    vendorName: 'Addis Atelier',
    customerId: 'guest-hanna',
    customerName: 'Hanna Alemayehu',
    customerEmail: 'hanna.a@example.com',
    city: 'Hawassa',
    address: 'Lakefront Avenue, Plot 22',
    placedAt: 'Yesterday, 16:15',
    placedAtIso: '2026-04-07T16:15:00Z',
    items: [
      {
        productId: 'prod-axum-column-dress',
        productSlug: 'axum-woven-column-dress',
        productName: 'Axum Woven Midi Dress',
        vendorId: 'vendor-addis-atelier',
        vendorName: 'Addis Atelier',
        variantId: 'var-dress-terracotta',
        variantName: 'Ochre Terracotta',
        sku: 'GBY-AXUMWO-OCHR',
        size: 'M',
        quantity: 1,
        unitPrice: 385,
        lineTotal: 385,
        imageUrl: '/assets/products/habesha-midi-dress.jpg',
      },
    ],
    subtotal: 385,
    status: 'confirmed',
    updatedAt: '2026-04-07T18:00:00Z',
    timeline: [
      { status: 'pending', at: '2026-04-07T16:15:00Z', note: 'Order placed online.' },
      { status: 'confirmed', at: '2026-04-07T18:00:00Z', note: 'Reserved in Bole finishing room.' },
    ],
  },
];

const SEEDED_CUSTOMER_ORDERS: CustomerOrderRecord[] = [
  {
    orderNumber: 'GBY-9104',
    customerId: 'user-demo-customer',
    placedAt: '2 days ago',
    placedAtIso: '2026-04-06T09:20:00Z',
    recipient: 'Selamawit Bekele',
    email: 'selam.customer@gebeya.demo',
    city: 'Addis Ababa',
    address: 'Bole Medhanialem Road, Residence 14B',
    deliveryNotes: 'Call concierge upon arrival.',
    subtotal: 480,
    shippingFee: 25,
    total: 505,
    itemCount: 1,
    vendorCount: 1,
    isSimulated: true,
    paymentStatus: 'simulated_no_charge',
    sliceIds: ['slice-gby-9104-aa'],
  },
  {
    orderNumber: 'GBY-8842',
    customerId: 'user-demo-customer',
    placedAt: '9 days ago',
    placedAtIso: '2026-03-30T15:10:00Z',
    recipient: 'Selamawit Bekele',
    email: 'selam.customer@gebeya.demo',
    city: 'Addis Ababa',
    address: 'ECA Avenue, Atlas Tower Suite 602',
    subtotal: 370,
    shippingFee: 25,
    total: 395,
    itemCount: 2,
    vendorCount: 1,
    isSimulated: true,
    paymentStatus: 'simulated_no_charge',
    sliceIds: ['slice-gby-8842-aa'],
  },
];

const SEEDED_INVENTORY_LOGS: InventoryLogEntry[] = [
  {
    id: 'invlog-1',
    vendorId: 'vendor-addis-atelier',
    productId: 'prod-shemma-coat',
    productName: 'Shemma Tailored Overcoat',
    variantId: 'var-shemma-ivory',
    variantName: 'Raw Ivory',
    sku: 'GBY-SHEMMA-RAWI',
    previousQty: 8,
    delta: -1,
    newQty: 7,
    reason: 'order_placed',
    note: 'Order GBY-9104 fulfillment reservation',
    timestamp: '2026-04-06T09:20:00Z',
  },
  {
    id: 'invlog-2',
    vendorId: 'vendor-addis-atelier',
    productId: 'prod-addis-linen-shirt',
    productName: 'Addis Tailored Linen Shirt',
    variantId: 'var-shirt-chalk',
    variantName: 'Chalk Ivory',
    sku: 'GBY-ADDISM-CHAL',
    previousQty: 4,
    delta: 6,
    newQty: 10,
    reason: 'restock',
    note: 'April weaving batch received from Shiro Meda loom',
    timestamp: '2026-04-05T13:45:00Z',
  },
  {
    id: 'invlog-3',
    vendorId: 'vendor-addis-atelier',
    productId: 'prod-axum-column-dress',
    productName: 'Axum Woven Midi Dress',
    variantId: 'var-dress-terracotta',
    variantName: 'Ochre Terracotta',
    sku: 'GBY-AXUMWO-OCHR',
    previousQty: 3,
    delta: -1,
    newQty: 2,
    reason: 'order_placed',
    note: 'Order GBY-9180 — crossed low-stock alert threshold',
    timestamp: '2026-04-07T16:15:00Z',
  },
];

const SEEDED_NOTIFICATIONS: VendorNotification[] = [
  {
    id: 'notif-1',
    vendorId: 'vendor-addis-atelier',
    type: 'order',
    title: 'New Order #GBY-9218',
    message: 'Yohannes Girma ordered Sculpted Leather Moto Jacket and Entoto Wool Trousers ($665).',
    read: false,
    createdAt: '2026-04-08T09:42:00Z',
    routeTarget: '/vendor/dashboard/orders',
  },
  {
    id: 'notif-2',
    vendorId: 'vendor-addis-atelier',
    type: 'low_stock',
    title: 'Low Stock Alert: Axum Woven Midi Dress',
    message: 'Ochre Terracotta colorway is running low. Review variant stock levels in Inventory.',
    read: false,
    createdAt: '2026-04-07T16:16:00Z',
    routeTarget: '/vendor/dashboard/inventory',
  },
  {
    id: 'notif-3',
    vendorId: 'vendor-addis-atelier',
    type: 'asset',
    title: '3D Model Validated for Model View Studio',
    message: 'shemma-overcoat.glb passed glTF 2.0, primary_tint, and triangle budget checks.',
    read: true,
    createdAt: '2026-04-04T11:30:00Z',
    routeTarget: '/vendor/dashboard/assets-3d',
  },
  {
    id: 'notif-4',
    vendorId: 'vendor-addis-atelier',
    type: 'store',
    title: 'Atrium Spotlight Active',
    message: 'Addis Atelier is featured inside the Grand Atrium 3D showcase this week.',
    read: true,
    createdAt: '2026-04-01T08:00:00Z',
    routeTarget: '/vendor/dashboard/store',
  },
];

const SEEDED_ACTIVITY: CustomerActivityEvent[] = [
  {
    id: 'act-1',
    vendorId: 'vendor-addis-atelier',
    customerName: 'Yohannes Girma',
    action: 'purchased',
    productName: 'Sculpted Leather Moto Jacket',
    timestamp: 'Today, 09:42',
    amount: 665,
  },
  {
    id: 'act-2',
    vendorId: 'vendor-addis-atelier',
    customerName: 'Selamawit Bekele',
    action: 'viewed_3d',
    productName: 'Shemma Tailored Overcoat',
    timestamp: 'Today, 08:19',
  },
  {
    id: 'act-3',
    vendorId: 'vendor-addis-atelier',
    customerName: 'Rahel Tadesse',
    action: 'wishlisted',
    productName: 'Axum Woven Midi Dress',
    timestamp: 'Yesterday, 20:05',
  },
  {
    id: 'act-4',
    vendorId: 'vendor-addis-atelier',
    customerName: 'Biniyam Kebede',
    action: 'added_to_bag',
    productName: 'Entoto Super 120s Wool Trousers',
    timestamp: 'Yesterday, 17:44',
    amount: 245,
  },
];

@Injectable({ providedIn: 'root' })
export class LocalMockVendorStudioGateway implements VendorStudioSeedGateway {
  readonly isRemote = false;

  getSeededOrders() {
    return {
      customerOrders: SEEDED_CUSTOMER_ORDERS.map((o) => ({ ...o, sliceIds: [...o.sliceIds] })),
      vendorSlices: SEEDED_VENDOR_SLICES.map((s) => ({
        ...s,
        items: s.items.map((i) => ({ ...i })),
        timeline: s.timeline.map((t) => ({ ...t })),
      })),
    };
  }

  getSeededInventoryLogs(): InventoryLogEntry[] {
    return SEEDED_INVENTORY_LOGS.map((l) => ({ ...l }));
  }

  getSeededNotifications(): VendorNotification[] {
    return SEEDED_NOTIFICATIONS.map((n) => ({ ...n }));
  }

  getSeededActivity(): CustomerActivityEvent[] {
    return SEEDED_ACTIVITY.map((a) => ({ ...a }));
  }
}

export const VENDOR_STUDIO_API = new InjectionToken<VendorStudioSeedGateway>('VENDOR_STUDIO_API', {
  providedIn: 'root',
  factory: () => inject(LocalMockVendorStudioGateway),
});

interface StoredStudioState {
  customerOrders?: CustomerOrderRecord[];
  vendorSlices?: VendorOrderSlice[];
  inventoryLogs?: InventoryLogEntry[];
  notifications?: VendorNotification[];
  activity?: CustomerActivityEvent[];
  customAssets?: Vendor3dAsset[];
}

@Injectable({ providedIn: 'root' })
export class VendorStudioStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly seedGateway = inject(VENDOR_STUDIO_API);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly glbValidator = inject(GlbValidatorService);
  private readonly glbBlobStorage = inject(GlbBlobStorageService);
  private readonly apiClient = inject(ApiClientService);
  private readonly apiConfig = inject(MARKETPLACE_API_CONFIG);

  private readonly seeded = this.seedGateway.getSeededOrders();

  readonly customerOrders = signal<CustomerOrderRecord[]>(
    this.apiConfig.mode === 'local-demo' ? this.seeded.customerOrders : [],
  );
  readonly vendorOrderSlices = signal<VendorOrderSlice[]>(
    this.apiConfig.mode === 'local-demo' ? this.seeded.vendorSlices : [],
  );
  readonly inventoryLogs = signal<InventoryLogEntry[]>(
    this.apiConfig.mode === 'local-demo' ? this.seedGateway.getSeededInventoryLogs() : [],
  );
  readonly notifications = signal<VendorNotification[]>(
    this.apiConfig.mode === 'local-demo' ? this.seedGateway.getSeededNotifications() : [],
  );
  readonly customerActivity = signal<CustomerActivityEvent[]>(
    this.apiConfig.mode === 'local-demo' ? this.seedGateway.getSeededActivity() : [],
  );
  readonly uploadedAssets = signal<Vendor3dAsset[]>([]);
  readonly remoteAnalytics = signal<VendorAnalyticsPayload | null>(null);
  readonly remoteMonthlyTrends = signal<Record<
    6 | 12,
    Array<{
      monthKey: string;
      monthLabel: string;
      fullLabel: string;
      revenue: number;
      orders: number;
      avgOrderValue: number;
      isSimulated: boolean;
    }>
  > | null>(null);
  readonly studioError = signal<string | null>(null);

  constructor() {
    if (this.apiConfig.mode === 'local-demo') {
      this.hydrate();
    }
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncVendorStudioFromBackend();
      void this.syncCustomerOrdersFromBackend();
    }
  }

  async syncCustomerOrdersFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const res = await this.apiClient.get<{ data: CustomerOrderResponse['data'][] }>('/order');
      if (Array.isArray(res?.data)) {
        this.customerOrders.set(res.data);
        const allSlices: VendorOrderSlice[] = [];
        for (const co of res.data) {
          if (Array.isArray(co.vendorOrders)) {
            allSlices.push(...co.vendorOrders);
          }
        }
        if (allSlices.length > 0) {
          this.vendorOrderSlices.update((existing) => {
            const byId = new Map(existing.map((s) => [s.sliceId, s]));
            for (const s of allSlices) byId.set(s.sliceId, s);
            return Array.from(byId.values());
          });
        }
      }
    } catch {
      // Ignore if unauthenticated
    }
  }

  async syncVendorStudioFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const [ordersRes, logsRes, notifsRes, actRes, assetsRes, analyticsRes, trends6Res, trends12Res] =
        await Promise.all([
          this.apiClient.get<VendorOrdersResponse>('/order/vendor/my-orders'),
          this.apiClient.get<InventoryLogsResponse>('/vendor-studio/inventory-logs'),
          this.apiClient.get<VendorNotificationsResponse>('/vendor-studio/notifications'),
          this.apiClient.get<VendorActivityResponse>('/vendor-studio/activity'),
          this.apiClient.get<Vendor3dAssetsResponse>('/vendor-studio/assets-3d'),
          this.apiClient.get<VendorAnalyticsResponse>('/vendor-studio/analytics').catch(() => null),
          this.apiClient
            .get<
              ApiEnvelope<
                Array<{
                  monthKey: string;
                  monthLabel: string;
                  fullLabel: string;
                  revenue: number;
                  orders: number;
                  avgOrderValue: number;
                  isSimulated: boolean;
                }>
              >
            >('/vendor-studio/analytics/trends', { months: 6 })
            .catch(() => null),
          this.apiClient
            .get<
              ApiEnvelope<
                Array<{
                  monthKey: string;
                  monthLabel: string;
                  fullLabel: string;
                  revenue: number;
                  orders: number;
                  avgOrderValue: number;
                  isSimulated: boolean;
                }>
              >
            >('/vendor-studio/analytics/trends', { months: 12 })
            .catch(() => null),
        ]);
      if (Array.isArray(ordersRes?.data)) {
        this.vendorOrderSlices.set(ordersRes.data);
      }
      if (Array.isArray(logsRes?.data)) {
        this.inventoryLogs.set(logsRes.data);
      }
      if (Array.isArray(notifsRes?.data)) {
        this.notifications.set(notifsRes.data);
      }
      if (Array.isArray(actRes?.data)) {
        this.customerActivity.set(actRes.data);
      }
      if (Array.isArray(assetsRes?.data)) {
        this.uploadedAssets.set(
          assetsRes.data.map((a) => ({
            ...a,
            assetUrl: this.apiClient.resolveAssetUrl(a.assetUrl),
          })),
        );
      }
      if (analyticsRes?.data) {
        this.remoteAnalytics.set(analyticsRes.data);
      }
      if (Array.isArray(trends6Res?.data) && Array.isArray(trends12Res?.data)) {
        this.remoteMonthlyTrends.set({
          6: trends6Res.data,
          12: trends12Res.data,
        });
      }
      this.persist();
    } catch {
      // User may not be an approved vendor; retain local state
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Orders & Fulfillment (Unified Checkout ↔ Vendor Orders ↔ Customer History)
  // ──────────────────────────────────────────────────────────────────────────

  recordCheckoutOrder(
    order: MockOrder,
    items: readonly HydratedCartItem[],
    customerId: string,
    deliveryNotes?: string,
  ): CustomerOrderRecord {
    const nowIso = new Date().toISOString();
    const byVendor = new Map<string, HydratedCartItem[]>();
    for (const item of items) {
      const list = byVendor.get(item.vendor.id) ?? [];
      list.push(item);
      byVendor.set(item.vendor.id, list);
    }

    const newSlices: VendorOrderSlice[] = [];
    const newLogs: InventoryLogEntry[] = [];
    const newNotifs: VendorNotification[] = [];
    const newActivity: CustomerActivityEvent[] = [];

    for (const [vendorId, vendorItems] of byVendor.entries()) {
      const vendorName = vendorItems[0].vendor.name;
      const sliceId = `slice-${order.orderNumber.toLowerCase()}-${vendorId}`;
      const lineItems: OrderLineItem[] = vendorItems.map((it) => ({
        productId: it.productId,
        productSlug: it.product.slug,
        productName: it.product.name,
        vendorId: it.vendor.id,
        vendorName: it.vendor.name,
        variantId: it.variantId,
        variantName: it.variant.name,
        sku: it.variant.sku ?? buildSku(it.product.slug, it.variant.name),
        size: it.size,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
        imageUrl: it.product.imageUrl,
      }));
      const sliceSubtotal = lineItems.reduce((sum, l) => sum + l.lineTotal, 0);

      newSlices.push({
        sliceId,
        orderNumber: order.orderNumber,
        vendorId,
        vendorName,
        customerId,
        customerName: order.recipient,
        customerEmail: order.email,
        city: order.city,
        address: order.address,
        deliveryNotes,
        placedAt: order.placedAt,
        placedAtIso: nowIso,
        items: lineItems,
        subtotal: sliceSubtotal,
        status: 'pending',
        updatedAt: nowIso,
        timeline: [
          {
            status: 'pending',
            at: nowIso,
            note: 'Order placed via Gebeya Checkout — awaiting vendor confirmation.',
          },
        ],
      });

      newNotifs.push({
        id: `notif-ord-${Date.now().toString(36)}-${vendorId.slice(-4)}`,
        vendorId,
        type: 'order',
        title: `New Order #${order.orderNumber}`,
        message: `${order.recipient} ordered ${lineItems.length} line item${lineItems.length > 1 ? 's' : ''} ($${sliceSubtotal}).`,
        read: false,
        createdAt: nowIso,
        routeTarget: '/vendor/dashboard/orders',
      });

      newActivity.push({
        id: `act-ord-${Date.now().toString(36)}-${vendorId.slice(-4)}`,
        vendorId,
        customerName: order.recipient,
        action: 'purchased',
        productName: lineItems[0].productName,
        timestamp: 'Just now',
        amount: sliceSubtotal,
      });

      // Write inventory ledger entries & low-stock notifications
      for (const it of vendorItems) {
        const after = this.inventoryApi.getVariantStock(it.product, it.variantId);
        const sku = it.variant.sku ?? buildSku(it.product.slug, it.variant.name);
        newLogs.push({
          id: `invlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          vendorId,
          productId: it.productId,
          productName: it.product.name,
          variantId: it.variantId,
          variantName: it.variant.name,
          sku,
          previousQty: after.availableQuantity + it.quantity,
          delta: -it.quantity,
          newQty: after.availableQuantity,
          reason: 'order_placed',
          note: `Order ${order.orderNumber}`,
          timestamp: nowIso,
        });

        if (after.lowStock || !after.inStock) {
          newNotifs.push({
            id: `notif-low-${Date.now().toString(36)}-${it.variantId.slice(-4)}`,
            vendorId,
            type: 'low_stock',
            title: after.inStock
              ? `Low Stock: ${it.product.name}`
              : `Out of Stock: ${it.product.name}`,
            message: `${it.variant.name} (${sku}) has ${after.availableQuantity} unit${after.availableQuantity === 1 ? '' : 's'} remaining.`,
            read: false,
            createdAt: nowIso,
            routeTarget: '/vendor/dashboard/inventory',
          });
        }
      }
    }

    const record: CustomerOrderRecord = {
      orderNumber: order.orderNumber,
      customerId,
      placedAt: order.placedAt,
      placedAtIso: nowIso,
      recipient: order.recipient,
      email: order.email,
      city: order.city,
      address: order.address,
      deliveryNotes,
      subtotal: order.subtotal,
      shippingFee: order.shippingFee,
      total: order.total,
      itemCount: order.itemCount,
      vendorCount: order.vendorCount,
      isSimulated: order.isSimulated,
      paymentStatus: order.paymentStatus,
      sliceIds: newSlices.map((s) => s.sliceId),
    };

    this.customerOrders.update((list) => [record, ...list]);
    this.vendorOrderSlices.update((list) => [...newSlices, ...list]);
    this.inventoryLogs.update((list) => [...newLogs, ...list].slice(0, 120));
    this.notifications.update((list) => [...newNotifs, ...list].slice(0, 80));
    this.customerActivity.update((list) => [...newActivity, ...list].slice(0, 60));
    this.persist();
    return record;
  }

  getOrdersForVendor(vendorId: string): VendorOrderSlice[] {
    return this.vendorOrderSlices().filter((s) => s.vendorId === vendorId);
  }

  getOrdersForCustomer(customerId: string, email?: string): {
    order: CustomerOrderRecord;
    slices: VendorOrderSlice[];
  }[] {
    const normalizedEmail = email?.trim().toLowerCase();
    const matching = this.customerOrders().filter(
      (o) =>
        o.customerId === customerId ||
        (normalizedEmail && o.email.toLowerCase() === normalizedEmail),
    );
    const sliceMap = new Map(this.vendorOrderSlices().map((s) => [s.sliceId, s]));
    return matching.map((order) => ({
      order,
      slices: order.sliceIds
        .map((id) => sliceMap.get(id))
        .filter((s): s is VendorOrderSlice => Boolean(s)),
    }));
  }

  async updateOrderSliceStatus(
    sliceId: string,
    nextStatus: OrderFulfillmentStatus,
    trackingNumber?: string,
    note?: string,
  ): Promise<VendorOrderSlice | null> {
    const snapshot = [...this.vendorOrderSlices()];
    const nowIso = new Date().toISOString();
    let updated: VendorOrderSlice | null = null;
    this.studioError.set(null);
    this.vendorOrderSlices.update((list) =>
      list.map((slice) => {
        if (slice.sliceId !== sliceId) return slice;
        const resolvedNote =
          note?.trim() ||
          (trackingNumber?.trim()
            ? `Status updated to ${ORDER_STATUS_LABELS[nextStatus]} · Tracking ${trackingNumber.trim()}`
            : `Status updated to ${ORDER_STATUS_LABELS[nextStatus]}.`);
        updated = {
          ...slice,
          status: nextStatus,
          trackingNumber: trackingNumber?.trim() || slice.trackingNumber,
          updatedAt: nowIso,
          timeline: [
            ...slice.timeline,
            { status: nextStatus, at: nowIso, note: resolvedNote },
          ],
        };
        return updated;
      }),
    );
    const result = updated as VendorOrderSlice | null;
    if (result) {
      this.persist();
      if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
        try {
          const res = await this.apiClient.patch<ApiEnvelope<VendorOrderSlice>>(
            `/order/vendor/${encodeURIComponent(result.uuid ?? result.sliceId)}/status`,
            {
              status: nextStatus,
              trackingNumber: trackingNumber?.trim() || undefined,
              note: note?.trim() || undefined,
            },
          );
          if (res?.data) {
            this.vendorOrderSlices.update((list) =>
              list.map((s) => (s.sliceId === sliceId ? res.data : s)),
            );
            this.persist();
            return res.data;
          }
        } catch (err) {
          this.vendorOrderSlices.set(snapshot);
          this.persist();
          this.studioError.set(extractHttpErrorMessage(err));
          return null;
        }
      }
    }
    return result;
  }

  async fetchDeliveryPersonnel(): Promise<Array<{ id: string; uuid: string; name: string; email: string }>> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return [];
    const res = await this.apiClient.get<{
      data: Array<{ id: string; uuid: string; name: string; email: string }>;
    }>('/order/delivery/personnel');
    return res?.data ?? [];
  }

  async assignDeliveryToSlice(sliceId: string, deliveryUserId: string): Promise<VendorOrderSlice> {
    const slice = this.vendorOrderSlices().find((s) => s.sliceId === sliceId);
    const res = await this.apiClient.patch<ApiEnvelope<VendorOrderSlice>>(
      `/order/vendor/${encodeURIComponent(slice?.uuid ?? sliceId)}/assign-delivery`,
      { deliveryUserId },
    );
    if (res?.data) {
      this.vendorOrderSlices.update((list) =>
        list.map((s) => (s.sliceId === sliceId ? res.data : s)),
      );
      this.persist();
      return res.data;
    }
    throw new Error('Failed to assign delivery personnel');
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Inventory Management & Ledger
  // ──────────────────────────────────────────────────────────────────────────

  private applyLocalStockAdjustment(
    params: {
      vendorId: string;
      product: Product;
      variantId: string;
      skuId?: string;
      size?: string;
      newQuantity: number;
      reason: InventoryAdjustmentReason;
      note?: string;
      lowStockThreshold?: number;
    },
    options: { pushLowStockNotification: boolean } = { pushLowStockNotification: true },
  ) {
    const variant = params.product.variants.find(
      (v) => v.id === params.variantId || v.uuid === params.variantId,
    );
    if (!variant) return null;

    const before = this.inventoryApi.getVariantStock(params.product, variant.id, params.size);
    const clampedQty = Math.max(0, Math.floor(params.newQuantity));
    const delta = clampedQty - before.availableQuantity;
    const targetSku =
      (params.skuId ? params.product.skus?.find((s) => s.id === params.skuId) : undefined) ??
      (params.size
        ? params.product.skus?.find(
            (s) => (s.variantId === variant.id || s.variantId === variant.uuid) && s.size === params.size,
          )
        : undefined) ??
      params.product.skus?.find((s) => s.variantId === variant.id || s.variantId === variant.uuid) ??
      params.product.skus?.[0];
    const sku = targetSku?.skuCode ?? variant.sku ?? buildSku(params.product.slug, variant.name);

    this.inventoryApi.setVariantStock?.(
      params.product.id,
      variant.id,
      clampedQty,
      targetSku?.id,
    );
    if (
      typeof params.lowStockThreshold === 'number' &&
      this.inventoryApi.setLowStockThreshold
    ) {
      this.inventoryApi.setLowStockThreshold(
        params.product.id,
        variant.id,
        params.lowStockThreshold,
      );
    }

    const nowIso = new Date().toISOString();
    const entry: InventoryLogEntry = {
      id: `invlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      vendorId: params.vendorId,
      productId: params.product.id,
      productName: params.product.name,
      variantId: variant.id,
      variantName: params.size ? `${variant.name} (${params.size})` : variant.name,
      sku,
      previousQty: before.availableQuantity,
      delta,
      newQty: clampedQty,
      reason: params.reason,
      note: params.note?.trim() || 'Updated in Vendor Inventory Console',
      timestamp: nowIso,
    };

    this.inventoryLogs.update((logs) => [entry, ...logs].slice(0, 120));

    const threshold = params.lowStockThreshold ?? before.lowStockThreshold ?? 3;
    if (options.pushLowStockNotification && clampedQty <= threshold) {
      this.pushNotification({
        vendorId: params.vendorId,
        type: 'low_stock',
        title:
          clampedQty === 0
            ? `Out of Stock: ${params.product.name}`
            : `Low Stock Alert: ${params.product.name}`,
        message: `${variant.name} (${sku}) now has ${clampedQty} unit${clampedQty === 1 ? '' : 's'} on hand.`,
        routeTarget: '/vendor/dashboard/inventory',
      });
    } else {
      this.persist();
    }

    return {
      entry,
      before,
      targetSku,
      variant,
      sku,
      clampedQty,
      delta,
      threshold,
    };
  }

  private rollbackLocalStockAdjustment(
    params: { product: Product; lowStockThreshold?: number },
    context: NonNullable<ReturnType<VendorStudioStore['applyLocalStockAdjustment']>>,
  ): void {
    this.inventoryApi.setVariantStock?.(
      params.product.id,
      context.variant.id,
      context.before.availableQuantity,
      context.targetSku?.id,
    );
    if (
      typeof params.lowStockThreshold === 'number' &&
      typeof context.before.lowStockThreshold === 'number' &&
      this.inventoryApi.setLowStockThreshold
    ) {
      this.inventoryApi.setLowStockThreshold(
        params.product.id,
        context.variant.id,
        context.before.lowStockThreshold,
      );
    }
    this.inventoryLogs.update((logs) => logs.filter((l) => l.id !== context.entry.id));
    this.persist();
  }

  private upsertRemoteNotification(notif: VendorNotification): void {
    const key = notif.uuid ?? notif.id;
    this.notifications.update((list) => [
      notif,
      ...list.filter((n) => (n.uuid ?? n.id) !== key && n.id !== notif.id),
    ].slice(0, 80));
    this.persist();
  }

  async refreshNotificationsFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const res = await this.apiClient.get<VendorNotificationsResponse>(
        '/vendor-studio/notifications',
      );
      if (Array.isArray(res?.data)) {
        this.notifications.set(res.data);
        this.persist();
      }
    } catch {
      // Ignore transient notification refresh failures
    }
  }

  adjustVariantStock(params: {
    vendorId: string;
    product: Product;
    variantId: string;
    skuId?: string;
    size?: string;
    newQuantity: number;
    reason: InventoryAdjustmentReason;
    note?: string;
    lowStockThreshold?: number;
  }): InventoryLogEntry | null {
    const isRemote = Boolean(this.apiClient.canUseRemoteApi && this.apiClient.accessToken());
    const context = this.applyLocalStockAdjustment(params, {
      pushLowStockNotification: !isRemote,
    });
    if (!context) return null;

    if (context.delta !== 0 && isRemote && context.targetSku) {
      this.studioError.set(null);
      void this.apiClient
        .post<{
          data?: {
            skuId?: string;
            quantity?: number;
            log?: InventoryLogEntry;
            notification?: VendorNotification;
          };
        }>(
          `/product/${encodeURIComponent(params.product.uuid ?? params.product.id)}/inventory/adjust`,
          {
            skuId: context.targetSku.id,
            delta: context.delta,
            reason: params.reason,
            note: params.note?.trim() || undefined,
          },
        )
        .then((res) => {
          if (res?.data?.notification) {
            this.upsertRemoteNotification(res.data.notification);
          } else if (context.clampedQty <= context.threshold) {
            void this.refreshNotificationsFromBackend();
          }
          void this.catalog.refreshFromBackend();
        })
        .catch((err) => {
          this.rollbackLocalStockAdjustment(params, context);
          this.studioError.set(extractHttpErrorMessage(err));
        });
    } else if (isRemote && context.clampedQty <= context.threshold) {
      void this.refreshNotificationsFromBackend();
    }

    return context.entry;
  }

  async adjustVariantStockAsync(params: {
    vendorId: string;
    product: Product;
    variantId: string;
    skuId?: string;
    size?: string;
    newQuantity: number;
    reason: InventoryAdjustmentReason;
    note?: string;
    lowStockThreshold?: number;
  }): Promise<InventoryLogEntry | null> {
    const context = this.applyLocalStockAdjustment(params, { pushLowStockNotification: false });
    if (!context) return null;

    const isRemote = Boolean(this.apiClient.canUseRemoteApi && this.apiClient.accessToken());
    let returnedEntry = context.entry;

    if (context.delta !== 0 && isRemote && context.targetSku) {
      this.studioError.set(null);
      try {
        const res = await this.apiClient.post<{
          data?: {
            skuId?: string;
            quantity?: number;
            log?: InventoryLogEntry;
            notification?: VendorNotification;
          };
        }>(
          `/product/${encodeURIComponent(params.product.uuid ?? params.product.id)}/inventory/adjust`,
          {
            skuId: context.targetSku.id,
            delta: context.delta,
            reason: params.reason,
            note: params.note?.trim() || undefined,
          },
        );
        if (res?.data?.log) {
          returnedEntry = { ...context.entry, ...res.data.log };
          this.inventoryLogs.update((logs) =>
            logs.map((l) => (l.id === context.entry.id ? returnedEntry : l)),
          );
          this.persist();
        }
        if (res?.data?.notification) {
          this.upsertRemoteNotification(res.data.notification);
        } else if (context.clampedQty <= context.threshold) {
          await this.refreshNotificationsFromBackend();
        }
        void this.catalog.refreshFromBackend();
      } catch (err) {
        this.rollbackLocalStockAdjustment(params, context);
        this.studioError.set(extractHttpErrorMessage(err));
        return null;
      }
      return returnedEntry;
    }

    if (!isRemote && context.clampedQty <= context.threshold) {
      this.pushNotification({
        vendorId: params.vendorId,
        type: 'low_stock',
        title:
          context.clampedQty === 0
            ? `Out of Stock: ${params.product.name}`
            : `Low Stock Alert: ${params.product.name}`,
        message: `${context.variant.name} (${context.sku}) now has ${context.clampedQty} unit${context.clampedQty === 1 ? '' : 's'} on hand.`,
        routeTarget: '/vendor/dashboard/inventory',
      });
    }

    return returnedEntry;
  }

  getInventoryLogsForVendor(vendorId: string): InventoryLogEntry[] {
    return this.inventoryLogs().filter((l) => l.vendorId === vendorId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 3D Asset Management (Reusing GlbValidatorService + Live Product3dViewer)
  // ──────────────────────────────────────────────────────────────────────────

  getAssetsForVendor(vendorId: string): Vendor3dAsset[] {
    this.catalog.version();
    const uploaded = this.uploadedAssets().filter((a) => a.vendorId === vendorId);
    const vendorProducts = this.catalog.getVendorProductsAllStatuses(vendorId);

    // Expose existing catalog GLB models linked to this vendor's products as inspectable studio assets
    const builtInMap = new Map<string, Vendor3dAsset>();
    for (const prod of vendorProducts) {
      const url = prod.displayModelUrl ?? prod.modelUrl;
      if (!url || url.startsWith('blob:')) continue;
      if (uploaded.some((u) => u.assetUrl === url)) continue;
      const existing = builtInMap.get(url);
      if (existing) {
        if (!existing.linkedProductIds.includes(prod.id)) {
          existing.linkedProductIds.push(prod.id);
        }
        continue;
      }
      const filename = url.split('/').pop() ?? 'model.glb';
      builtInMap.set(url, {
        id: `builtin-${vendorId}-${filename.replace(/[^a-z0-9]/gi, '')}`,
        vendorId,
        name: `${prod.name} 3D Asset`,
        filename,
        assetUrl: url,
        kind: prod.wearableModelUrl ? 'wearable' : 'display',
        byteLength: 420_000,
        report: {
          valid: true,
          kind: prod.wearableModelUrl ? 'wearable' : 'display',
          issues: [],
          errors: [],
          warnings: [],
          metrics: {
            byteLength: 420_000,
            gltfVersion: '2.0',
            meshCount: 3,
            primitiveCount: 4,
            materialCount: 2,
            textureCount: 2,
            skinCount: prod.wearableModelUrl ? 1 : 0,
            animationCount: 0,
            estimatedTriangles: 14_200,
            hasPrimaryTintMaterial: true,
            canonicalBonesFound: [],
            missingCanonicalBones: [],
            extensionsUsed: [],
            extensionsRequired: [],
          },
        },
        linkedProductIds: [prod.id],
        uploadedAt: '2026-03-15T10:00:00Z',
        isBuiltInPreset: true,
      });
    }

    return [...uploaded, ...Array.from(builtInMap.values())];
  }

  async uploadGlbFile(
    vendorId: string,
    file: File,
    kind: AssetKind = 'display',
    customName?: string,
  ): Promise<Vendor3dAsset> {
    const buffer = await file.arrayBuffer();
    const report = this.glbValidator.validateBuffer(buffer, { kind });

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      formData.append('name', customName?.trim() || file.name.replace(/\.glb$/i, ''));
      formData.append('validationReport', JSON.stringify(report));

      const res = await this.apiClient.upload<ApiEnvelope<Vendor3dAsset>>(
        '/vendor-studio/assets-3d/upload',
        formData,
      );
      if (res?.data) {
        const remoteAsset: Vendor3dAsset = {
          ...res.data,
          assetUrl: this.apiClient.resolveAssetUrl(res.data.assetUrl),
          report: res.data.report ?? report,
          isLocalSessionBlob: false,
          persistedInIndexedDb: false,
        };
        this.uploadedAssets.update((list) => [remoteAsset, ...list]);
        this.persist();
        return remoteAsset;
      }
      throw new Error('Failed to upload 3D asset to backend');
    }

    const id = `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const savedInDb = await this.glbBlobStorage.saveBlob(id, file.name, buffer);
    const blobUrl = isPlatformBrowser(this.platformId)
      ? this.glbBlobStorage.registerObjectUrl(id, URL.createObjectURL(file))
      : `/assets/models/ceramic-amphora.glb`;

    const asset = this.registerValidatedAsset({
      id,
      vendorId,
      name: customName?.trim() || file.name.replace(/\.glb$/i, ''),
      filename: file.name,
      assetUrl: blobUrl,
      kind,
      byteLength: buffer.byteLength,
      report,
      isLocalSessionBlob: true,
      persistedInIndexedDb: savedInDb,
    });
    this.persist();
    return asset;
  }

  registerValidatedAssetFromBuffer(
    vendorId: string,
    filename: string,
    buffer: ArrayBuffer,
    kind: AssetKind = 'display',
    assetUrl = '/assets/models/ceramic-amphora.glb',
  ): Vendor3dAsset {
    const report = this.glbValidator.validateBuffer(buffer, { kind });
    return this.registerValidatedAsset({
      vendorId,
      name: filename.replace(/\.glb$/i, ''),
      filename,
      assetUrl,
      kind,
      byteLength: buffer.byteLength,
      report,
      isLocalSessionBlob: assetUrl.startsWith('blob:'),
      persistedInIndexedDb: false,
    });
  }

  private registerValidatedAsset(params: {
    id?: string;
    vendorId: string;
    name: string;
    filename: string;
    assetUrl: string;
    kind: AssetKind;
    byteLength: number;
    report: Vendor3dAsset['report'];
    isLocalSessionBlob: boolean;
    persistedInIndexedDb?: boolean;
  }): Vendor3dAsset {
    const asset: Vendor3dAsset = {
      id:
        params.id ??
        `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      vendorId: params.vendorId,
      name: params.name,
      filename: params.filename,
      assetUrl: params.assetUrl,
      kind: params.kind,
      byteLength: params.byteLength,
      report: params.report,
      linkedProductIds: [],
      uploadedAt: new Date().toISOString(),
      isLocalSessionBlob: params.isLocalSessionBlob,
      persistedInIndexedDb: params.persistedInIndexedDb,
    };

    this.uploadedAssets.update((list) => [asset, ...list]);
    this.pushNotification({
      vendorId: params.vendorId,
      type: 'asset',
      title: params.report.valid
        ? `3D Asset Validated: ${params.filename}`
        : `3D Asset Needs Fixes: ${params.filename}`,
      message: params.report.valid
        ? `Passed glTF 2.0 checks (${params.report.metrics.estimatedTriangles.toLocaleString()} tris). Ready to attach to products.`
        : `${params.report.errors.length} error(s) found during glTF 2.0 validation.`,
      routeTarget: '/vendor/dashboard/assets-3d',
    });
    return asset;
  }

  async attachAssetToProduct(
    vendorId: string,
    assetId: string,
    productId: string,
  ): Promise<boolean> {
    const allAssets = this.getAssetsForVendor(vendorId);
    const asset = allAssets.find((a) => a.id === assetId);
    const product = this.catalog.getProductById(productId);
    if (!asset || !product || product.vendorId !== vendorId) return false;

    const updatedProduct: Product = {
      ...product,
      modelUrl: asset.assetUrl,
      displayModelUrl: asset.assetUrl,
      lodModelUrl: asset.assetUrl,
      lodDisplayModelUrl: asset.assetUrl,
      proceduralStudioModel: undefined,
      featuredIn3D: true,
      modelRepresentation: asset.report.valid ? 'exact' : 'illustrative',
      vendorAssetId: asset.uuid ?? asset.id,
      sellerAssetMetadata: {
        providedBySeller: true,
        attributionNote: `Uploaded and validated in Vendor 3D Studio (${asset.filename})`,
      },
    };

    await this.catalog.createOrUpdateProductRemote(updatedProduct, false);

    this.uploadedAssets.update((list) =>
      list.map((a) =>
        a.id === assetId && !a.linkedProductIds.includes(productId)
          ? { ...a, linkedProductIds: [...a.linkedProductIds, productId] }
          : a,
      ),
    );
    this.persist();
    return true;
  }

  async deleteUploadedAsset(assetId: string): Promise<void> {
    const existing = this.uploadedAssets().find((a) => a.id === assetId);
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken() && existing) {
      await this.apiClient.delete(
        `/vendor-studio/assets-3d/${encodeURIComponent(existing.uuid ?? existing.id)}`,
      );
    }
    if (existing?.isLocalSessionBlob && isPlatformBrowser(this.platformId)) {
      try {
        URL.revokeObjectURL(existing.assetUrl);
      } catch {
        // Ignore
      }
    }
    void this.glbBlobStorage.deleteBlob(assetId);
    this.uploadedAssets.update((list) => list.filter((a) => a.id !== assetId));
    this.persist();
    if (this.apiClient.canUseRemoteApi) {
      void this.catalog.refreshFromBackend();
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Notifications
  // ──────────────────────────────────────────────────────────────────────────

  pushNotification(params: {
    vendorId: string;
    type: VendorNotificationType;
    title: string;
    message: string;
    routeTarget?: string;
  }): VendorNotification {
    const notif: VendorNotification = {
      id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      vendorId: params.vendorId,
      type: params.type,
      title: params.title,
      message: params.message,
      read: false,
      createdAt: new Date().toISOString(),
      routeTarget: params.routeTarget,
    };
    this.notifications.update((list) => [notif, ...list].slice(0, 80));
    this.persist();
    return notif;
  }

  getNotificationsForVendor(vendorId: string): VendorNotification[] {
    return this.notifications().filter((n) => n.vendorId === vendorId);
  }

  getUnreadNotificationCount(vendorId: string): number {
    return this.notifications().filter((n) => n.vendorId === vendorId && !n.read).length;
  }

  toggleNotificationRead(id: string): void {
    void this.toggleNotificationReadAsync(id);
  }

  async toggleNotificationReadAsync(
    id: string,
  ): Promise<{ ok: boolean; read?: boolean; error?: string }> {
    const snapshot = [...this.notifications()];
    const target = snapshot.find((n) => n.id === id || n.uuid === id);
    if (!target) return { ok: false, error: 'Notification not found' };

    const nextRead = !target.read;
    this.studioError.set(null);
    this.notifications.update((list) =>
      list.map((n) => (n.id === target.id && n.uuid === target.uuid ? { ...n, read: nextRead } : n)),
    );
    this.persist();

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        const res = await this.apiClient.patch<{ data?: VendorNotification }>(
          `/vendor-studio/notifications/${encodeURIComponent(target.uuid ?? target.id)}/read`,
          { read: nextRead },
        );
        if (res?.data) {
          this.notifications.update((list) =>
            list.map((n) =>
              n.id === target.id && n.uuid === target.uuid ? { ...n, ...res.data! } : n,
            ),
          );
          this.persist();
        }
      } catch (err) {
        const msg = extractHttpErrorMessage(err);
        this.notifications.set(snapshot);
        this.persist();
        this.studioError.set(msg);
        return { ok: false, error: msg };
      }
    }

    return { ok: true, read: nextRead };
  }

  markAllNotificationsRead(vendorId: string): void {
    void this.markAllNotificationsReadAsync(vendorId);
  }

  async markAllNotificationsReadAsync(
    vendorId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const snapshot = [...this.notifications()];
    this.studioError.set(null);
    this.notifications.update((list) =>
      list.map((n) => (n.vendorId === vendorId ? { ...n, read: true } : n)),
    );
    this.persist();

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        await this.apiClient.post('/vendor-studio/notifications/read-all', {});
      } catch (err) {
        const msg = extractHttpErrorMessage(err);
        this.notifications.set(snapshot);
        this.persist();
        this.studioError.set(msg);
        return { ok: false, error: msg };
      }
    }

    return { ok: true };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Analytics & Performance Summaries
  // ──────────────────────────────────────────────────────────────────────────

  getSalesSeries(vendorId: string, period: AnalyticsPeriod): SalesDataPoint[] {
    const vendorOrders = this.getOrdersForVendor(vendorId).filter(
      (o) => o.status !== 'cancelled',
    );
    if (this.apiClient.canUseRemoteApi && Boolean(this.apiClient.accessToken())) {
      return this.buildRemoteSalesSeries(vendorId, vendorOrders, period);
    }

    const liveRevenue = vendorOrders.reduce((sum, o) => sum + o.subtotal, 0);
    const liveOrdersCount = vendorOrders.length;

    // Deterministic scale factor per vendor so newly onboarded vendors start fresh yet functional
    const baseFactor = vendorId === 'vendor-addis-atelier' ? 1 : 0.38;

    if (period === '7d') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
      const revWeights = [0.105, 0.145, 0.118, 0.162, 0.185, 0.132, 0.153];
      const visitorCurve = [390, 465, 430, 520, 610, 545, 595];
      const baseTotal = Math.max(liveRevenue, Math.round(4400 * baseFactor));
      return days.map((label, i) => ({
        label,
        revenue:
          i === days.length - 1
            ? Math.round(baseTotal * revWeights[i] + liveRevenue * 0.25)
            : Math.round(baseTotal * revWeights[i]),
        orders: Math.max(
          i === days.length - 1 ? Math.max(1, liveOrdersCount) : 1,
          Math.round(16 * baseFactor * revWeights[i] + (i === days.length - 1 ? liveOrdersCount : 0)),
        ),
        visitors: Math.round(visitorCurve[i] * baseFactor),
      }));
    }

    if (period === '30d') {
      const checkpoints = ['D3', 'D6', 'D9', 'D12', 'D15', 'D18', 'D21', 'D24', 'D27', 'Today'];
      const revWeights = [0.072, 0.088, 0.081, 0.098, 0.112, 0.094, 0.108, 0.119, 0.106, 0.122];
      const visitorCurve = [480, 540, 510, 615, 690, 620, 710, 760, 725, 815];
      const baseTotal = Math.max(liveRevenue * 2.4, Math.round(17600 * baseFactor));
      return checkpoints.map((label, i) => ({
        label,
        revenue:
          i === checkpoints.length - 1
            ? Math.round(baseTotal * revWeights[i] + liveRevenue * 0.18)
            : Math.round(baseTotal * revWeights[i]),
        orders: Math.max(
          1,
          Math.round((52 * baseFactor + liveOrdersCount) * revWeights[i]),
        ),
        visitors: Math.round(visitorCurve[i] * baseFactor),
      }));
    }

    const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12'];
    const revWeights = [0.058, 0.066, 0.062, 0.075, 0.082, 0.078, 0.089, 0.095, 0.088, 0.098, 0.102, 0.107];
    const visitorCurve = [980, 1080, 1040, 1190, 1290, 1240, 1380, 1460, 1410, 1520, 1590, 1680];
    const baseTotal = Math.max(liveRevenue * 4.2, Math.round(51200 * baseFactor));
    return weeks.map((label, i) => ({
      label,
      revenue:
        i === weeks.length - 1
          ? Math.round(baseTotal * revWeights[i] + liveRevenue * 0.15)
          : Math.round(baseTotal * revWeights[i]),
      orders: Math.max(
        2,
        Math.round((144 * baseFactor + liveOrdersCount) * revWeights[i]),
      ),
      visitors: Math.round(visitorCurve[i] * baseFactor),
    }));
  }

  private buildRemoteSalesSeries(
    vendorId: string,
    orders: VendorOrderSlice[],
    period: AnalyticsPeriod,
  ): SalesDataPoint[] {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const activities = this.getActivityForVendor(vendorId);

    const bucketOrderStats = (
      bucketCount: number,
      spanDaysPerBucket: number,
      labelForIndex: (idx: number) => string,
    ): SalesDataPoint[] => {
      const buckets: SalesDataPoint[] = Array.from({ length: bucketCount }, (_, i) => ({
        label: labelForIndex(i),
        revenue: 0,
        orders: 0,
        visitors: 0,
      }));
      const totalSpanMs = bucketCount * spanDaysPerBucket * dayMs;
      const startMs = now - totalSpanMs;

      for (const order of orders) {
        const ts = Date.parse(order.placedAtIso || order.updatedAt || '');
        if (!Number.isFinite(ts) || ts < startMs || ts > now + dayMs) continue;
        const idx = Math.min(
          bucketCount - 1,
          Math.max(0, Math.floor((ts - startMs) / (spanDaysPerBucket * dayMs))),
        );
        buckets[idx].revenue = Number((buckets[idx].revenue + order.subtotal).toFixed(2));
        buckets[idx].orders += 1;
      }

      for (const act of activities) {
        const ts = Date.parse(act.timestamp || '');
        if (!Number.isFinite(ts) || ts < startMs || ts > now + dayMs) continue;
        const idx = Math.min(
          bucketCount - 1,
          Math.max(0, Math.floor((ts - startMs) / (spanDaysPerBucket * dayMs))),
        );
        buckets[idx].visitors += 1;
      }
      return buckets;
    };

    if (period === '7d') {
      const days = ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'D-1', 'Today'];
      return bucketOrderStats(7, 1, (i) => days[i]);
    }
    if (period === '30d') {
      const checkpoints = ['D3', 'D6', 'D9', 'D12', 'D15', 'D18', 'D21', 'D24', 'D27', 'Today'];
      return bucketOrderStats(10, 3, (i) => checkpoints[i]);
    }
    const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12'];
    return bucketOrderStats(12, 7, (i) => weeks[i]);
  }

  getPeriodDeltaSummary(vendorId: string, period: AnalyticsPeriod): PeriodDeltaSummary {
    if (this.apiClient.canUseRemoteApi && Boolean(this.apiClient.accessToken())) {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      const dayMs = 24 * 60 * 60 * 1000;
      const now = Date.now();
      const curStart = now - days * dayMs;
      const prevStart = curStart - days * dayMs;
      const orders = this.getOrdersForVendor(vendorId).filter((o) => o.status !== 'cancelled');
      const curOrders = orders.filter((o) => {
        const ts = Date.parse(o.placedAtIso || o.updatedAt || '');
        return Number.isFinite(ts) && ts >= curStart;
      });
      const prevOrders = orders.filter((o) => {
        const ts = Date.parse(o.placedAtIso || o.updatedAt || '');
        return Number.isFinite(ts) && ts >= prevStart && ts < curStart;
      });
      const pct = (cur: number, prev: number) =>
        prev > 0 ? Number((((cur - prev) / prev) * 100).toFixed(1)) : 0;
      const curRev = curOrders.reduce((s, o) => s + o.subtotal, 0);
      const prevRev = prevOrders.reduce((s, o) => s + o.subtotal, 0);
      const curAov = curOrders.length > 0 ? curRev / curOrders.length : 0;
      const prevAov = prevOrders.length > 0 ? prevRev / prevOrders.length : 0;
      return {
        revenueDeltaPct: pct(curRev, prevRev),
        ordersDeltaPct: pct(curOrders.length, prevOrders.length),
        visitorsDeltaPct: 0,
        aovDeltaPct: pct(curAov, prevAov),
      };
    }

    const isFlagship = vendorId === 'vendor-addis-atelier';
    if (period === '7d') {
      return isFlagship
        ? { revenueDeltaPct: 14.2, ordersDeltaPct: 11.8, visitorsDeltaPct: 18.4, aovDeltaPct: 2.3 }
        : { revenueDeltaPct: 9.6, ordersDeltaPct: 8.4, visitorsDeltaPct: 12.1, aovDeltaPct: 1.4 };
    }
    if (period === '30d') {
      return isFlagship
        ? { revenueDeltaPct: 18.6, ordersDeltaPct: 14.9, visitorsDeltaPct: 22.1, aovDeltaPct: 3.4 }
        : { revenueDeltaPct: 12.8, ordersDeltaPct: 10.5, visitorsDeltaPct: 15.6, aovDeltaPct: 2.1 };
    }
    return isFlagship
      ? { revenueDeltaPct: 26.4, ordersDeltaPct: 21.7, visitorsDeltaPct: 31.2, aovDeltaPct: 4.1 }
      : { revenueDeltaPct: 19.2, ordersDeltaPct: 16.0, visitorsDeltaPct: 23.4, aovDeltaPct: 2.8 };
  }

  getCategoryRevenueBreakdown(vendorId: string): CategoryRevenueSlice[] {
    const perf = this.getProductPerformance(vendorId);
    if (perf.length === 0) return [];

    const palette = ['#171513', '#B08948', '#5E554B', '#8C6A36', '#A89E90', '#1F5E3B'];
    const grouped = new Map<
      Product['categorySlug'],
      { revenue: number; units: number }
    >();

    for (const row of perf) {
      const existing = grouped.get(row.categorySlug) ?? { revenue: 0, units: 0 };
      existing.revenue += row.revenue;
      existing.units += row.unitsSold;
      grouped.set(row.categorySlug, existing);
    }

    const totalRevenue = Array.from(grouped.values()).reduce((sum, g) => sum + g.revenue, 0);
    return Array.from(grouped.entries())
      .map(([categorySlug, stats], idx) => ({
        categorySlug,
        label: this.catalog.getCategoryBySlug(categorySlug)?.shortLabel ?? categorySlug,
        revenue: stats.revenue,
        units: stats.units,
        sharePct:
          totalRevenue > 0 ? Number(((stats.revenue / totalRevenue) * 100).toFixed(1)) : 0,
        color: palette[idx % palette.length],
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }

  getConversionFunnel(vendorId: string, period: AnalyticsPeriod): ConversionFunnelStep[] {
    const series = this.getSalesSeries(vendorId, period);
    const visitors = series.reduce((sum, s) => sum + s.visitors, 0);
    const orders = series.reduce((sum, s) => sum + s.orders, 0);
    const perf = this.getProductPerformance(vendorId);
    const product3dViews = perf.reduce((sum, p) => sum + p.views3d, 0);

    const safeRate = (part: number, whole: number): number =>
      whole > 0 ? Number(((part / whole) * 100).toFixed(1)) : 0;

    if (this.apiClient.canUseRemoteApi && Boolean(this.apiClient.accessToken())) {
      const activities = this.getActivityForVendor(vendorId);
      const views3d = activities.filter((a) => a.action === 'viewed_3d').length;
      const bagAdds = activities.filter((a) => a.action === 'added_to_bag').length;
      const top = Math.max(visitors, views3d, bagAdds, orders);
      return [
        {
          id: 'visitors',
          label: 'Storefront Interactions',
          count: top,
          ratePct: top > 0 ? 100 : 0,
          caption: 'Tracked storefront activity events',
        },
        {
          id: 'views_3d',
          label: '3D Model Inspections',
          count: views3d,
          ratePct: safeRate(views3d, top),
          caption: 'Recorded 3D showcase inspections',
        },
        {
          id: 'bag_adds',
          label: 'Added to Shopping Bag',
          count: bagAdds,
          ratePct: safeRate(bagAdds, top),
          caption: 'Recorded bag additions',
        },
        {
          id: 'orders',
          label: 'Completed Orders',
          count: orders,
          ratePct: safeRate(orders, top),
          caption: 'Confirmed checkout slices',
        },
      ];
    }

    const inspections3d = Math.min(
      Math.max(1, Math.round(visitors * 0.44)),
      Math.max(Math.round(visitors * 0.36), product3dViews),
    );
    const bagAdds = Math.max(orders * 2, Math.round(inspections3d * 0.24));

    return [
      {
        id: 'visitors',
        label: 'Showroom Visitors',
        count: visitors,
        ratePct: 100,
        caption: 'Unique storefront sessions',
      },
      {
        id: 'views_3d',
        label: '3D Model Inspections',
        count: inspections3d,
        ratePct: safeRate(inspections3d, visitors),
        caption: 'Rotated or zoomed GLB showcase',
      },
      {
        id: 'bag_adds',
        label: 'Added to Shopping Bag',
        count: bagAdds,
        ratePct: safeRate(bagAdds, visitors),
        caption: 'Selected variant & size',
      },
      {
        id: 'orders',
        label: 'Completed Orders',
        count: orders,
        ratePct: safeRate(orders, visitors),
        caption: 'Confirmed checkout slices',
      },
    ];
  }

  getProductPerformance(vendorId: string): ProductPerformanceRow[] {
    this.catalog.version();
    const products = this.catalog.getVendorProductsAllStatuses(vendorId);
    const slices = this.getOrdersForVendor(vendorId).filter((s) => s.status !== 'cancelled');

    const salesByProduct = new Map<string, { units: number; revenue: number }>();
    for (const s of slices) {
      for (const item of s.items) {
        const cur = salesByProduct.get(item.productId) ?? { units: 0, revenue: 0 };
        cur.units += item.quantity;
        cur.revenue += item.lineTotal;
        salesByProduct.set(item.productId, cur);
      }
    }

    return products
      .map((prod, idx) => {
        const fromOrders = salesByProduct.get(prod.id) ?? { units: 0, revenue: 0 };
        const stockTotal = prod.variants.reduce(
          (sum, v) => sum + this.inventoryApi.getVariantStock(prod, v.id).availableQuantity,
          0,
        );
        if (this.apiClient.canUseRemoteApi && Boolean(this.apiClient.accessToken())) {
          const views3d = this.getActivityForVendor(vendorId).filter(
            (a) => a.action === 'viewed_3d' && a.productName === prod.name,
          ).length;
          const conversionRate =
            views3d > 0 ? Number(((fromOrders.units / views3d) * 100).toFixed(1)) : 0;
          return {
            productId: prod.id,
            productName: prod.name,
            categorySlug: prod.categorySlug,
            imageUrl: prod.imageUrl,
            unitsSold: fromOrders.units,
            revenue: fromOrders.revenue,
            views3d,
            conversionRate,
            stockTotal,
          };
        }
        const baselineUnits = vendorId === 'vendor-addis-atelier' ? Math.max(2, 9 - idx) : 0;
        const unitsSold = fromOrders.units + baselineUnits;
        const revenue = fromOrders.revenue + baselineUnits * prod.price;
        const views3d = Math.max(18, unitsSold * 24 + (idx + 1) * 19);
        const conversionRate = Number(((unitsSold / Math.max(1, views3d)) * 100).toFixed(1));
        return {
          productId: prod.id,
          productName: prod.name,
          categorySlug: prod.categorySlug,
          imageUrl: prod.imageUrl,
          unitsSold,
          revenue,
          views3d,
          conversionRate,
          stockTotal,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }

  getActivityForVendor(vendorId: string): CustomerActivityEvent[] {
    return this.customerActivity().filter((a) => a.vendorId === vendorId);
  }

  /**
   * Separates real orders placed during the local browser session from seeded baseline demo orders
   * so dashboards can transparently communicate simulated vs live session metrics.
   */
  getLiveOrderSummary(vendorId: string): {
    liveOrderCount: number;
    liveRevenueUsd: number;
    seededOrderCount: number;
    seededRevenueUsd: number;
  } {
    const remote = this.remoteAnalytics();
    if (remote && remote.vendorId === vendorId) {
      return {
        liveOrderCount: remote.liveOrderMetrics.orderCount,
        liveRevenueUsd: remote.liveOrderMetrics.revenueUsd,
        seededOrderCount: remote.simulatedDemoMetrics.seededOrderCount,
        seededRevenueUsd: remote.simulatedDemoMetrics.seededRevenueUsd,
      };
    }
    const seededIds = new Set(this.seeded.vendorSlices.map((s) => s.sliceId));
    let liveOrderCount = 0;
    let liveRevenueUsd = 0;
    let seededOrderCount = 0;
    let seededRevenueUsd = 0;
    for (const slice of this.getOrdersForVendor(vendorId)) {
      if (slice.status === 'cancelled') continue;
      if (seededIds.has(slice.sliceId)) {
        seededOrderCount += 1;
        seededRevenueUsd += slice.subtotal;
      } else {
        liveOrderCount += 1;
        liveRevenueUsd += slice.subtotal;
      }
    }
    return { liveOrderCount, liveRevenueUsd, seededOrderCount, seededRevenueUsd };
  }

  private hydrate(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(STUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredStudioState;
      if (Array.isArray(parsed.customerOrders) && parsed.customerOrders.length > 0) {
        this.customerOrders.set(parsed.customerOrders);
      }
      if (Array.isArray(parsed.vendorSlices) && parsed.vendorSlices.length > 0) {
        this.vendorOrderSlices.set(parsed.vendorSlices);
      }
      if (Array.isArray(parsed.inventoryLogs) && parsed.inventoryLogs.length > 0) {
        this.inventoryLogs.set(parsed.inventoryLogs);
      }
      if (Array.isArray(parsed.notifications) && parsed.notifications.length > 0) {
        this.notifications.set(parsed.notifications);
      }
      if (Array.isArray(parsed.activity) && parsed.activity.length > 0) {
        this.customerActivity.set(parsed.activity);
      }
      if (Array.isArray(parsed.customAssets)) {
        const initialAssets = parsed.customAssets.map((a) => ({
          ...a,
          assetUrl: a.assetUrl.startsWith('blob:')
            ? '/assets/models/ceramic-amphora.glb'
            : a.assetUrl,
          isLocalSessionBlob: false,
        }));
        this.uploadedAssets.set(initialAssets);

        // Asynchronously restore real uploaded GLB binaries from IndexedDB across reloads
        const toRestore = parsed.customAssets.filter(
          (a) => a.persistedInIndexedDb || a.assetUrl.startsWith('blob:'),
        );
        if (toRestore.length > 0) {
          void this.rehydratePersistedGlbs(toRestore);
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private async rehydratePersistedGlbs(assets: readonly Vendor3dAsset[]): Promise<void> {
    for (const asset of assets) {
      const restoredUrl = await this.glbBlobStorage.loadObjectUrl(asset.id);
      if (!restoredUrl) continue;

      this.uploadedAssets.update((list) =>
        list.map((item) =>
          item.id === asset.id
            ? {
                ...item,
                assetUrl: restoredUrl,
                isLocalSessionBlob: true,
                persistedInIndexedDb: true,
              }
            : item,
        ),
      );

      // Re-link any live catalog products (published or draft) referencing this persisted vendor 3D asset
      for (const product of this.catalog.getVendorProductsAllStatuses(asset.vendorId)) {
        if (product.vendorAssetId === asset.id) {
          this.catalog.upsertProduct({
            ...product,
            modelUrl: restoredUrl,
            displayModelUrl: restoredUrl,
            lodModelUrl: restoredUrl,
            lodDisplayModelUrl: restoredUrl,
          });
        }
      }
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const payload: StoredStudioState = {
        customerOrders: this.customerOrders(),
        vendorSlices: this.vendorOrderSlices(),
        inventoryLogs: this.inventoryLogs(),
        notifications: this.notifications(),
        activity: this.customerActivity(),
        customAssets: this.uploadedAssets(),
      };
      window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
}
