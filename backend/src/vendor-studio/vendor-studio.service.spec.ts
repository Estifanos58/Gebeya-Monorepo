import { BadGatewayException, BadRequestException } from '@nestjs/common';
import {
  AssetKind,
  CustomerOrderPaymentStatus,
  OrderFulfillmentStatus,
} from '@/entities';
import { StorageService } from '@/storage/storage.service';
import { VendorStudioService } from './vendor-studio.service';

function createValidGlbBuffer(jsonObj: Record<string, unknown> = { asset: { version: '2.0' }, meshes: [{}] }): Buffer {
  const jsonText = JSON.stringify(jsonObj);
  const padLen = (4 - (jsonText.length % 4)) % 4;
  const paddedJson = Buffer.from(jsonText + ' '.repeat(padLen), 'utf8');
  const totalLen = 12 + 8 + paddedJson.length;
  const buf = Buffer.alloc(totalLen);
  buf.writeUInt32LE(0x46546c67, 0); // glTF
  buf.writeUInt32LE(2, 4); // version 2
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(paddedJson.length, 12);
  buf.writeUInt32LE(0x4e4f534a, 16); // JSON
  paddedJson.copy(buf, 20);
  return buf;
}

describe('VendorStudioService', () => {
  let service: VendorStudioService;
  let storeRepo: any;
  let assetRepo: any;
  let vendorOrderRepo: any;
  let activityRepo: any;
  let storageService: jest.Mocked<StorageService>;
  let productRepo: any;
  let wearableRepo: any;

  beforeEach(() => {
    storeRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'store-1', externalId: 's1' }),
    };
    productRepo = {
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn().mockImplementation((p) => Promise.resolve(p)),
    };
    wearableRepo = {
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    assetRepo = {
      findOne: jest.fn(),
      create: jest.fn((v) => ({ id: 'asset-1', ...v })),
      save: jest.fn((v) => Promise.resolve({ id: 'asset-1', ...v })),
      remove: jest.fn().mockResolvedValue(undefined),
      manager: {
        getRepository: jest.fn((entity) => {
          if (entity.name === 'Product') return productRepo;
          if (entity.name === 'WearableGarment') return wearableRepo;
          return null;
        }),
      },
    };
    vendorOrderRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    activityRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    storageService = {
      getConfiguredProviderName: jest.fn().mockReturnValue('cloudinary'),
      getMaxGlbBytes: jest.fn().mockReturnValue(5 * 1024 * 1024),
      uploadGlb: jest.fn(),
      deleteAsset: jest.fn(),
    } as unknown as jest.Mocked<StorageService>;

    service = new VendorStudioService(
      storeRepo,
      {} as any,
      {} as any,
      activityRepo,
      assetRepo,
      vendorOrderRepo,
      storageService,
    );
  });

  describe('GLB upload & validation', () => {
    it('rejects non-GLB files and oversized files', async () => {
      await expect(
        service.upload3dAsset('user-1', undefined, {}),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.upload3dAsset(
          'user-1',
          { originalname: 'model.obj', buffer: Buffer.from('test'), size: 4 },
          {},
        ),
      ).rejects.toThrow(BadRequestException);

      storageService.getMaxGlbBytes.mockReturnValue(10);
      const validBuf = createValidGlbBuffer();
      await expect(
        service.upload3dAsset(
          'user-1',
          { originalname: 'large.glb', buffer: validBuf, size: validBuf.length },
          {},
        ),
      ).rejects.toThrow(/maximum allowed size/i);
    });

    it('uploads valid GLB to storage provider and persists secure_url + public_id', async () => {
      const validBuf = createValidGlbBuffer();
      storageService.uploadGlb.mockResolvedValue({
        provider: 'cloudinary',
        assetUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb',
        storageKey: 'gebeya/models/x.glb',
        publicId: 'gebeya/models/x.glb',
        byteLength: validBuf.length,
      });

      const res = await service.upload3dAsset(
        'user-1',
        { originalname: 'amphora.glb', buffer: validBuf, size: validBuf.length },
        { kind: AssetKind.DISPLAY, name: 'Amphora' },
      );

      expect(res.data.assetUrl).toBe(
        'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb',
      );
      expect(res.data.publicId).toBe('gebeya/models/x.glb');
      expect(res.data.storageProvider).toBe('cloudinary');
    });

    it('does not create DB record if Cloudinary upload fails', async () => {
      const validBuf = createValidGlbBuffer();
      storageService.uploadGlb.mockRejectedValue(
        new BadGatewayException('Cloudinary upload failed'),
      );

      await expect(
        service.upload3dAsset(
          'user-1',
          { originalname: 'amphora.glb', buffer: validBuf, size: validBuf.length },
          {},
        ),
      ).rejects.toThrow(BadGatewayException);

      expect(assetRepo.save).not.toHaveBeenCalled();
    });

    it('cleans up uploaded file if DB persistence fails', async () => {
      const validBuf = createValidGlbBuffer();
      storageService.uploadGlb.mockResolvedValue({
        provider: 'cloudinary',
        assetUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb',
        storageKey: 'gebeya/models/x.glb',
        publicId: 'gebeya/models/x.glb',
        byteLength: validBuf.length,
      });
      assetRepo.save.mockRejectedValue(new Error('DB write failed'));
      storageService.deleteAsset.mockResolvedValue(undefined);

      await expect(
        service.upload3dAsset(
          'user-1',
          { originalname: 'amphora.glb', buffer: validBuf, size: validBuf.length },
          {},
        ),
      ).rejects.toThrow('DB write failed');

      expect(storageService.deleteAsset).toHaveBeenCalledWith({
        provider: 'cloudinary',
        storageKey: 'gebeya/models/x.glb',
        publicId: 'gebeya/models/x.glb',
        assetUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb',
      });
    });
  });

  describe('Asset deletion', () => {
    it('does not remove DB record or product links when provider deletion fails', async () => {
      assetRepo.findOne.mockResolvedValue({
        id: 'asset-1',
        storageProvider: 'cloudinary',
        publicId: 'gebeya/models/x.glb',
        storageKey: 'gebeya/models/x.glb',
        assetUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb',
      });
      storageService.deleteAsset.mockRejectedValue(
        new BadGatewayException('Cloudinary error'),
      );

      await expect(service.delete3dAsset('user-1', 'asset-1')).rejects.toThrow(
        BadGatewayException,
      );
      expect(assetRepo.remove).not.toHaveBeenCalled();
      expect(productRepo.save).not.toHaveBeenCalled();
    });

    it('clears linked product URLs and wearable records on successful deletion', async () => {
      const assetUrl = 'https://res.cloudinary.com/demo/raw/upload/v1/gebeya/models/x.glb';
      assetRepo.findOne.mockResolvedValue({
        id: 'asset-1',
        externalId: null,
        storageProvider: 'cloudinary',
        publicId: 'gebeya/models/x.glb',
        storageKey: 'gebeya/models/x.glb',
        assetUrl,
      });
      productRepo.find.mockResolvedValue([
        {
          id: 'prod-1',
          vendorAssetId: 'asset-1',
          displayModelUrl: assetUrl,
          lodDisplayModelUrl: null,
          wearableModelUrl: assetUrl,
          lodWearableModelUrl: null,
          wearableGarmentId: null,
        },
      ]);
      storageService.deleteAsset.mockResolvedValue(undefined);

      await service.delete3dAsset('user-1', 'asset-1');

      expect(productRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'prod-1',
          vendorAssetId: null,
          displayModelUrl: null,
          wearableModelUrl: null,
        }),
      );
      expect(wearableRepo.delete).toHaveBeenCalledWith({ product: { id: 'prod-1' } });
      expect(assetRepo.remove).toHaveBeenCalled();
    });
  });

  describe('Vendor Analytics', () => {
    it('counts only paid orders as realized revenue and separates pending/failed orders', async () => {
      vendorOrderRepo.find.mockResolvedValue([
        {
          id: 'vo-paid',
          subtotal: '150.00',
          isSimulated: false,
          status: OrderFulfillmentStatus.CONFIRMED,
          placedAt: new Date(),
          customerOrder: { paymentStatus: CustomerOrderPaymentStatus.PAID },
        },
        {
          id: 'vo-pending',
          subtotal: '200.00',
          isSimulated: false,
          status: OrderFulfillmentStatus.PENDING,
          placedAt: new Date(),
          customerOrder: { paymentStatus: CustomerOrderPaymentStatus.PENDING },
        },
        {
          id: 'vo-failed',
          subtotal: '90.00',
          isSimulated: false,
          status: OrderFulfillmentStatus.CANCELLED,
          placedAt: new Date(),
          customerOrder: { paymentStatus: CustomerOrderPaymentStatus.FAILED },
        },
        {
          id: 'vo-sim',
          subtotal: '500.00',
          isSimulated: true,
          status: OrderFulfillmentStatus.DELIVERED,
          placedAt: new Date(),
          customerOrder: { paymentStatus: CustomerOrderPaymentStatus.SIMULATED_NO_CHARGE },
        },
      ]);

      const analytics = await service.getAnalytics('user-1');
      expect(analytics.data.liveOrderMetrics).toEqual({
        isSimulated: false,
        orderCount: 1,
        paidOrderCount: 1,
        pendingOrderCount: 1,
        failedOrderCount: 1,
        revenueUsd: 150,
        pendingRevenueUsd: 200,
        avgOrderValueUsd: 150,
      });
      expect(analytics.data.simulatedDemoMetrics.seededRevenueUsd).toBe(500);

      const trends = await service.getMonthlyOrderTrends('user-1', 6);
      const totalTrendRev = trends.data.reduce((s, p) => s + p.revenue, 0);
      const totalTrendOrders = trends.data.reduce((s, p) => s + p.orders, 0);
      expect(totalTrendRev).toBe(150);
      expect(totalTrendOrders).toBe(1);
    });
  });
});
