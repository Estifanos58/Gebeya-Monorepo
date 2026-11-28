import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AssetKind,
  CustomerActivityEvent,
  InventoryLog,
  OrderFulfillmentStatus,
  Store,
  Vendor3dAsset,
  VendorNotification,
  VendorOrder,
} from '@/entities';
import {
  mapActivityEvent,
  mapInventoryLog,
  mapVendor3dAsset,
  mapVendorNotification,
} from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

@Injectable()
export class VendorStudioService {
  constructor(
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(InventoryLog)
    private readonly invLogRepo: Repository<InventoryLog>,
    @InjectRepository(VendorNotification)
    private readonly notifRepo: Repository<VendorNotification>,
    @InjectRepository(CustomerActivityEvent)
    private readonly activityRepo: Repository<CustomerActivityEvent>,
    @InjectRepository(Vendor3dAsset)
    private readonly assetRepo: Repository<Vendor3dAsset>,
    @InjectRepository(VendorOrder)
    private readonly vendorOrderRepo: Repository<VendorOrder>,
  ) {}

  private async getOwnedStore(userId: string): Promise<Store> {
    const store = await this.storeRepo.findOne({
      where: { user: { id: userId } },
    });
    if (!store) {
      throw new NotFoundException('Approved vendor storefront not found');
    }
    return store;
  }

  async getInventoryLogs(userId: string) {
    const store = await this.getOwnedStore(userId);
    const logs = await this.invLogRepo.find({
      where: { store: { id: store.id } },
      relations: ['store', 'product', 'variant'],
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return { data: logs.map(mapInventoryLog) };
  }

  async getNotifications(userId: string) {
    const store = await this.getOwnedStore(userId);
    const notifs = await this.notifRepo.find({
      where: { store: { id: store.id } },
      relations: ['store'],
      order: { createdAt: 'DESC' },
    });
    return { data: notifs.map(mapVendorNotification) };
  }

  async markNotificationRead(userId: string, notificationId: string) {
    const store = await this.getOwnedStore(userId);
    const notif = await this.notifRepo.findOne({
      where: isUuid(notificationId)
        ? { id: notificationId, store: { id: store.id } }
        : { externalId: notificationId, store: { id: store.id } },
      relations: ['store'],
    });
    if (!notif) throw new NotFoundException('Notification not found');
    notif.read = true;
    const saved = await this.notifRepo.save(notif);
    return { data: mapVendorNotification(saved) };
  }

  async markAllNotificationsRead(userId: string) {
    const store = await this.getOwnedStore(userId);
    await this.notifRepo.update({ store: { id: store.id } }, { read: true });
    return { message: 'All notifications marked as read' };
  }

  async getActivityEvents(userId: string) {
    const store = await this.getOwnedStore(userId);
    const events = await this.activityRepo.find({
      where: { store: { id: store.id } },
      relations: ['store'],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return { data: events.map(mapActivityEvent) };
  }

  async get3dAssets(userId: string) {
    const store = await this.getOwnedStore(userId);
    const assets = await this.assetRepo.find({
      where: { store: { id: store.id } },
      relations: ['store'],
      order: { uploadedAt: 'DESC' },
    });
    return { data: assets.map(mapVendor3dAsset) };
  }

  async register3dAsset(
    userId: string,
    payload: {
      name: string;
      filename: string;
      assetUrl: string;
      storageKey?: string;
      kind: AssetKind;
      byteLength: number;
      validationReport?: Record<string, unknown>;
      linkedProductIds?: string[];
    },
  ) {
    const store = await this.getOwnedStore(userId);

    // Reject browser-only temporary Blob or IndexedDB URLs
    const lowerUrl = payload.assetUrl.trim().toLowerCase();
    if (lowerUrl.startsWith('blob:') || lowerUrl.startsWith('indexeddb:')) {
      throw new BadRequestException(
        'Temporary browser Blob or IndexedDB URLs cannot be persisted; provide a permanent asset path or storage URL.',
      );
    }

    const asset = await this.assetRepo.save(
      this.assetRepo.create({
        store,
        name: payload.name.trim(),
        filename: payload.filename.trim(),
        storageKey: payload.storageKey ?? null,
        assetUrl: payload.assetUrl.trim(),
        kind: payload.kind,
        byteLength: payload.byteLength,
        validationReport: payload.validationReport ?? null,
        linkedProductIds: payload.linkedProductIds ?? [],
        isBuiltInPreset: false,
      }),
    );

    return { message: '3D asset metadata registered', data: mapVendor3dAsset(asset) };
  }

  async delete3dAsset(userId: string, assetId: string) {
    const store = await this.getOwnedStore(userId);
    const asset = await this.assetRepo.findOne({
      where: isUuid(assetId)
        ? { id: assetId, store: { id: store.id } }
        : { externalId: assetId, store: { id: store.id } },
    });
    if (!asset) throw new NotFoundException('3D asset not found');
    await this.assetRepo.remove(asset);
    return { message: '3D asset removed' };
  }

  async getAnalytics(userId: string) {
    const store = await this.getOwnedStore(userId);
    const allOrders = await this.vendorOrderRepo.find({
      where: { store: { id: store.id } },
    });

    const realOrders = allOrders.filter(
      (o) => !o.isSimulated && o.status !== OrderFulfillmentStatus.CANCELLED,
    );
    const simulatedOrders = allOrders.filter((o) => o.isSimulated);

    const realRevenue = Number(
      realOrders.reduce((sum, o) => sum + Number(o.subtotal), 0).toFixed(2),
    );
    const simulatedRevenue = Number(
      simulatedOrders.reduce((sum, o) => sum + Number(o.subtotal), 0).toFixed(2),
    );

    return {
      data: {
        vendorId: store.externalId ?? store.id,
        liveOrderMetrics: {
          isSimulated: false,
          orderCount: realOrders.length,
          revenueUsd: realRevenue,
          avgOrderValueUsd:
            realOrders.length > 0
              ? Number((realRevenue / realOrders.length).toFixed(2))
              : 0,
        },
        simulatedDemoMetrics: {
          isSimulated: true,
          seededOrderCount: simulatedOrders.length,
          seededRevenueUsd: simulatedRevenue,
          note: 'Demonstration baseline figures are clearly separated from real transaction metrics.',
        },
      },
    };
  }

  async getMonthlyOrderTrends(userId: string, months: 6 | 12 = 12) {
    const store = await this.getOwnedStore(userId);
    const orders = await this.vendorOrderRepo.find({
      where: { store: { id: store.id } },
      order: { placedAt: 'ASC' },
    });

    const realOrders = orders.filter(
      (o) => !o.isSimulated && o.status !== OrderFulfillmentStatus.CANCELLED,
    );

    const anchor = new Date();
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const buckets = new Map<string, { revenue: number; orders: number }>();
    for (const o of realOrders) {
      const d = o.placedAt ?? o.createdAt;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cur = buckets.get(key) ?? { revenue: 0, orders: 0 };
      cur.revenue = Number((cur.revenue + Number(o.subtotal)).toFixed(2));
      cur.orders += 1;
      buckets.set(key, cur);
    }

    const points: {
      monthKey: string;
      monthLabel: string;
      fullLabel: string;
      revenue: number;
      orders: number;
      avgOrderValue: number;
      isSimulated: boolean;
    }[] = [];
    for (let offset = months - 1; offset >= 0; offset--) {
      const d = new Date(anchor.getFullYear(), anchor.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = monthNames[d.getMonth()];
      const bucket = buckets.get(key) ?? { revenue: 0, orders: 0 };
      points.push({
        monthKey: key,
        monthLabel: label,
        fullLabel: `${label} ${d.getFullYear()}`,
        revenue: bucket.revenue,
        orders: bucket.orders,
        avgOrderValue:
          bucket.orders > 0 ? Math.round(bucket.revenue / bucket.orders) : 0,
        isSimulated: false,
      });
    }

    return { data: points };
  }
}
