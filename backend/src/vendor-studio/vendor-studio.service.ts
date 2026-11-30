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
  CustomerOrderPaymentStatus,
  InventoryLog,
  OrderFulfillmentStatus,
  Product,
  Store,
  Vendor3dAsset,
  VendorNotification,
  VendorOrder,
  WearableGarment,
} from '@/entities';
import {
  mapActivityEvent,
  mapInventoryLog,
  mapVendor3dAsset,
  mapVendorNotification,
} from '@/common/mappers/marketplace.mapper';
import { StorageService } from '@/storage/storage.service';
import { StorageProviderName } from '@/storage/storage.types';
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
    private readonly storageService: StorageService,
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

  async markNotificationRead(userId: string, notificationId: string, read = true) {
    const store = await this.getOwnedStore(userId);
    const notif = await this.notifRepo.findOne({
      where: isUuid(notificationId)
        ? { id: notificationId, store: { id: store.id } }
        : { externalId: notificationId, store: { id: store.id } },
      relations: ['store'],
    });
    if (!notif) throw new NotFoundException('Notification not found');
    notif.read = read;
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
      storageKey?: string | null;
      storageProvider?: StorageProviderName;
      publicId?: string | null;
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
        storageProvider: payload.storageProvider ?? (payload.publicId ? 'cloudinary' : 'local'),
        publicId: payload.publicId ?? null,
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

  async upload3dAsset(
    userId: string,
    file: { originalname: string; buffer: Buffer; size: number } | undefined,
    body: { kind?: AssetKind; name?: string; validationReport?: string },
  ) {
    if (!file || !file.originalname.toLowerCase().endsWith('.glb')) {
      throw new BadRequestException('A valid .glb file is required');
    }

    const maxBytes = this.storageService.getMaxGlbBytes();
    if (file.size > maxBytes || file.buffer.length > maxBytes) {
      throw new BadRequestException(
        `GLB file exceeds the maximum allowed size of ${maxBytes} bytes`,
      );
    }

    // Verify vendor owns an approved store before uploading to external storage
    await this.getOwnedStore(userId);

    const serverValidation = this.validateGlbBuffer(file.buffer);
    let parsedReport: Record<string, unknown> = serverValidation;
    if (body.validationReport) {
      try {
        const clientReport = JSON.parse(body.validationReport) as Record<string, unknown>;
        parsedReport = {
          ...clientReport,
          serverVerified: true,
          metrics: {
            ...(typeof clientReport.metrics === 'object' && clientReport.metrics
              ? (clientReport.metrics as Record<string, unknown>)
              : {}),
            ...(serverValidation.metrics as Record<string, unknown>),
          },
        };
      } catch {
        parsedReport = serverValidation;
      }
    }

    const stored = await this.storageService.uploadGlb({
      buffer: file.buffer,
      originalname: file.originalname,
    });

    try {
      return await this.register3dAsset(userId, {
        name: body.name?.trim() || file.originalname.replace(/\.glb$/i, ''),
        filename: file.originalname,
        storageKey: stored.storageKey,
        storageProvider: stored.provider,
        publicId: stored.publicId,
        assetUrl: stored.assetUrl,
        kind: body.kind ?? AssetKind.DISPLAY,
        byteLength: stored.byteLength,
        validationReport: parsedReport,
      });
    } catch (err) {
      await this.storageService
        .deleteAsset({
          provider: stored.provider,
          storageKey: stored.storageKey,
          publicId: stored.publicId,
          assetUrl: stored.assetUrl,
        })
        .catch(() => undefined);
      throw err;
    }
  }

  validateGlbBuffer(buffer: Buffer): Record<string, unknown> {
    if (!buffer || buffer.length < 20) {
      throw new BadRequestException('GLB file is too small to be a valid binary glTF 2.0 asset');
    }
    // glTF binary magic: "glTF" (0x46546C67 little-endian)
    const magic = buffer.readUInt32LE(0);
    if (magic !== 0x46546c67) {
      throw new BadRequestException('Invalid GLB header magic (expected binary glTF)');
    }
    const version = buffer.readUInt32LE(4);
    if (version !== 2) {
      throw new BadRequestException(`Unsupported glTF binary version ${version} (expected version 2)`);
    }
    const declaredLength = buffer.readUInt32LE(8);
    if (declaredLength < 20 || declaredLength > buffer.length) {
      throw new BadRequestException('Corrupted GLB byte length in header');
    }

    // First chunk must be JSON (0x4E4F534A)
    const jsonChunkLength = buffer.readUInt32LE(12);
    const jsonChunkType = buffer.readUInt32LE(16);
    if (jsonChunkType !== 0x4e4f534a || 20 + jsonChunkLength > declaredLength) {
      throw new BadRequestException('Invalid or truncated GLB JSON chunk');
    }

    let gltfJson: Record<string, unknown>;
    try {
      const jsonText = buffer.subarray(20, 20 + jsonChunkLength).toString('utf8');
      gltfJson = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      throw new BadRequestException('GLB JSON chunk is not valid JSON');
    }

    const assetMeta = gltfJson.asset as { version?: string } | undefined;
    if (!assetMeta?.version || !String(assetMeta.version).startsWith('2')) {
      throw new BadRequestException('GLB asset.version must be 2.x');
    }

    const meshes = Array.isArray(gltfJson.meshes) ? gltfJson.meshes : [];
    const materials = Array.isArray(gltfJson.materials) ? gltfJson.materials : [];
    const textures = Array.isArray(gltfJson.textures) ? gltfJson.textures : [];
    const skins = Array.isArray(gltfJson.skins) ? gltfJson.skins : [];

    return {
      valid: true,
      serverVerified: true,
      metrics: {
        byteLength: buffer.length,
        gltfVersion: String(assetMeta.version),
        meshCount: meshes.length,
        materialCount: materials.length,
        textureCount: textures.length,
        skinCount: skins.length,
      },
    };
  }

  async delete3dAsset(userId: string, assetId: string) {
    const store = await this.getOwnedStore(userId);
    const asset = await this.assetRepo.findOne({
      where: isUuid(assetId)
        ? { id: assetId, store: { id: store.id } }
        : { externalId: assetId, store: { id: store.id } },
    });
    if (!asset) throw new NotFoundException('3D asset not found');

    await this.storageService.deleteAsset({
      provider: asset.storageProvider,
      storageKey: asset.storageKey,
      publicId: asset.publicId,
      assetUrl: asset.assetUrl,
    });

    if (this.assetRepo.manager) {
      const productRepo = this.assetRepo.manager.getRepository(Product);
      const wearableRepo = this.assetRepo.manager.getRepository(WearableGarment);
      const linked = await productRepo.find({
        where: { store: { id: store.id } },
      });
      for (const p of linked) {
        const matchesId =
          p.vendorAssetId === asset.id ||
          (asset.externalId && p.vendorAssetId === asset.externalId);
        const matchesUrl =
          p.displayModelUrl === asset.assetUrl ||
          p.lodDisplayModelUrl === asset.assetUrl ||
          p.wearableModelUrl === asset.assetUrl ||
          p.lodWearableModelUrl === asset.assetUrl;
        if (matchesId || matchesUrl) {
          const hadWearable = Boolean(p.wearableModelUrl);
          if (matchesId) p.vendorAssetId = null;
          if (p.displayModelUrl === asset.assetUrl) p.displayModelUrl = null;
          if (p.lodDisplayModelUrl === asset.assetUrl) p.lodDisplayModelUrl = null;
          if (p.wearableModelUrl === asset.assetUrl) p.wearableModelUrl = null;
          if (p.lodWearableModelUrl === asset.assetUrl) p.lodWearableModelUrl = null;
          await productRepo.save(p);

          if (hadWearable && !p.wearableModelUrl && !p.wearableGarmentId && wearableRepo) {
            await wearableRepo.delete({ product: { id: p.id } });
          }
        }
      }
    }

    await this.assetRepo.remove(asset);
    return { message: '3D asset removed' };
  }

  async getAnalytics(userId: string) {
    const store = await this.getOwnedStore(userId);
    const [allOrders, activities] = await Promise.all([
      this.vendorOrderRepo.find({
        where: { store: { id: store.id } },
        relations: ['customerOrder'],
      }),
      this.activityRepo.find({
        where: { store: { id: store.id } },
      }),
    ]);

    const nonSimulatedNonCancelled = allOrders.filter(
      (o) => !o.isSimulated && o.status !== OrderFulfillmentStatus.CANCELLED,
    );
    const paidOrders = nonSimulatedNonCancelled.filter(
      (o) => o.customerOrder?.paymentStatus === CustomerOrderPaymentStatus.PAID,
    );
    const pendingOrders = nonSimulatedNonCancelled.filter(
      (o) =>
        !o.customerOrder ||
        o.customerOrder.paymentStatus === CustomerOrderPaymentStatus.PENDING,
    );
    const failedOrders = allOrders.filter(
      (o) =>
        !o.isSimulated &&
        (o.customerOrder?.paymentStatus === CustomerOrderPaymentStatus.FAILED ||
          o.customerOrder?.paymentStatus === CustomerOrderPaymentStatus.REFUNDED),
    );
    const simulatedOrders = allOrders.filter((o) => o.isSimulated);

    const paidRevenue = Number(
      paidOrders.reduce((sum, o) => sum + Number(o.subtotal), 0).toFixed(2),
    );
    const pendingRevenue = Number(
      pendingOrders.reduce((sum, o) => sum + Number(o.subtotal), 0).toFixed(2),
    );
    const simulatedRevenue = Number(
      simulatedOrders.reduce((sum, o) => sum + Number(o.subtotal), 0).toFixed(2),
    );

    const activityCounts = {
      viewed3d: activities.filter((a) => a.action === 'viewed_3d').length,
      addedToBag: activities.filter((a) => a.action === 'added_to_bag').length,
      wishlisted: activities.filter((a) => a.action === 'wishlisted').length,
      purchased: activities.filter((a) => a.action === 'purchased').length,
    };

    return {
      data: {
        vendorId: store.externalId ?? store.id,
        liveOrderMetrics: {
          isSimulated: false,
          orderCount: paidOrders.length,
          paidOrderCount: paidOrders.length,
          pendingOrderCount: pendingOrders.length,
          failedOrderCount: failedOrders.length,
          revenueUsd: paidRevenue,
          pendingRevenueUsd: pendingRevenue,
          avgOrderValueUsd:
            paidOrders.length > 0
              ? Number((paidRevenue / paidOrders.length).toFixed(2))
              : 0,
        },
        simulatedDemoMetrics: {
          isSimulated: true,
          seededOrderCount: simulatedOrders.length,
          seededRevenueUsd: simulatedRevenue,
          note: 'Demonstration baseline figures are clearly separated from real transaction metrics.',
        },
        activityCounts,
      },
    };
  }

  async getMonthlyOrderTrends(userId: string, months: 6 | 12 = 12) {
    const store = await this.getOwnedStore(userId);
    const orders = await this.vendorOrderRepo.find({
      where: { store: { id: store.id } },
      relations: ['customerOrder'],
      order: { placedAt: 'ASC' },
    });

    const realPaidOrders = orders.filter(
      (o) =>
        !o.isSimulated &&
        o.status !== OrderFulfillmentStatus.CANCELLED &&
        o.customerOrder?.paymentStatus === CustomerOrderPaymentStatus.PAID,
    );

    const anchor = new Date();
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const buckets = new Map<string, { revenue: number; orders: number }>();
    for (const o of realPaidOrders) {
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
