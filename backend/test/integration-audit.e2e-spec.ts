import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { CategoryController } from '@/category/category.controller';
import { EngagementController } from '@/engagement/engagement.controller';
import { EngagementService } from '@/engagement/engagement.service';
import {
  Category,
  InventoryAdjustmentReason,
  ProductStatus,
  UserRole,
} from '@/entities';
import { JwtAuthGuard } from '@/guard/auth.guard';
import { RoleGuard } from '@/guard/role.guard';
import { ProductController } from '@/product/product.controller';
import { ProductService } from '@/product/product.service';
import { CloudinaryStorageProvider } from '@/storage/cloudinary-storage.provider';
import { LocalStorageProvider } from '@/storage/local-storage.provider';
import { StorageService } from '@/storage/storage.service';
import { generateJWTToken, verifyToken } from '@/utils/generateToken';
import { VendorStudioController } from '@/vendor-studio/vendor-studio.controller';
import { VendorStudioService } from '@/vendor-studio/vendor-studio.service';

describe('Integration Audit Endpoints (Inventory Notifications, Categories, Wishlist)', () => {
  jest.setTimeout(15000);
  let app: INestApplication;

  const storeUuid = '22222222-2222-4222-8222-222222222222';
  const productUuid = '11111111-1111-4111-8111-111111111111';
  const skuUuid = '33333333-3333-4333-8333-333333333333';
  const notifUuid = '44444444-4444-4444-8444-444444444444';
  const categoryUuid = '55555555-5555-4555-8555-555555555555';

  const notificationsStore = new Map<string, any>();
  const wishlistStore = new Map<string, any>();
  let categoryRecord: any;
  let skuRecord: any;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    notificationsStore.clear();
    wishlistStore.clear();

    categoryRecord = {
      id: categoryUuid,
      externalId: 'cat-fashion',
      slug: 'fashion',
      name: 'Fashion',
      shortLabel: 'Fashion',
      tagline: 'Original tagline',
      description: 'Original description',
      accentHex: '#B08948',
    };

    const storeRecord = {
      id: storeUuid,
      externalId: 'vendor-atelier',
      name: 'Addis Atelier',
      user: { id: 'vendor-owner-1' },
    };

    const variantRecord = {
      id: 'var-uuid-1',
      externalId: 'var-ivory',
      name: 'Raw Ivory',
      stockQuantity: 5,
      inStock: true,
    };

    skuRecord = {
      id: skuUuid,
      size: 'M',
      color: 'Raw Ivory',
      price: 420,
      quantity: 5,
      reservedQuantity: 0,
      lowStockThreshold: 3,
      skuCode: 'ATELIER-IVORY-M',
      isActive: true,
      variant: variantRecord,
    };

    const productRecord = {
      id: productUuid,
      externalId: 'prod-shemma-coat',
      slug: 'shemma-coat',
      name: 'Shemma Coat',
      status: ProductStatus.PUBLISHED,
      store: storeRecord,
      category: categoryRecord,
      variants: [variantRecord],
    };

    const mockProductDataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'Product') {
              return {
                findOne: jest.fn().mockResolvedValue(productRecord),
              };
            }
            if (entity.name === 'ProductSkus') {
              return {
                createQueryBuilder: () => ({
                  setLock: () => ({
                    leftJoinAndSelect: () => ({
                      where: () => ({
                        andWhere: () => ({
                          getOne: jest.fn().mockResolvedValue(skuRecord),
                        }),
                      }),
                    }),
                  }),
                }),
                find: jest.fn().mockResolvedValue([skuRecord]),
                save: jest.fn(async (s) => s),
              };
            }
            if (entity.name === 'ProductVariant') {
              return { save: jest.fn(async (v) => v) };
            }
            if (entity.name === 'InventoryLog') {
              return {
                create: (d: any) => ({
                  id: 'invlog-uuid-1',
                  createdAt: new Date(),
                  ...d,
                }),
                save: jest.fn(async (l) => l),
              };
            }
            if (entity.name === 'VendorNotification') {
              return {
                create: (d: any) => ({
                  id: notifUuid,
                  externalId: undefined,
                  createdAt: new Date(),
                  ...d,
                }),
                save: jest.fn(async (n) => {
                  notificationsStore.set(n.id, n);
                  return n;
                }),
              };
            }
            return { create: (d: any) => d, save: jest.fn(async (x) => x) };
          },
        }),
      ),
    };

    const mockNotifRepo: any = {
      find: jest.fn(async () => Array.from(notificationsStore.values())),
      findOne: jest.fn(async ({ where }: any) => {
        const key = where?.id ?? where?.externalId;
        return notificationsStore.get(key) ?? null;
      }),
      save: jest.fn(async (n) => {
        notificationsStore.set(n.id, n);
        return n;
      }),
    };

    const mockCategoryRepo: any = {
      find: jest.fn(async () => [categoryRecord]),
      findOne: jest.fn(async ({ where }: any) => {
        const checks = Array.isArray(where) ? where : [where];
        for (const c of checks) {
          if (
            c?.id === categoryRecord.id ||
            c?.externalId === categoryRecord.externalId ||
            c?.slug === categoryRecord.slug
          ) {
            return categoryRecord;
          }
        }
        return null;
      }),
      create: (d: any) => d,
      save: jest.fn(async (c) => {
        categoryRecord = { ...categoryRecord, ...c };
        return categoryRecord;
      }),
    };

    const mockEngagementProductRepo: any = {
      findOne: jest.fn(async ({ where }: any) => {
        const checks = Array.isArray(where) ? where : [where];
        for (const c of checks) {
          if (
            c?.id === productRecord.id ||
            c?.externalId === productRecord.externalId ||
            c?.slug === productRecord.slug
          ) {
            return productRecord;
          }
        }
        return null;
      }),
    };

    const mockWishlistRepo: any = {
      findOne: jest.fn(async ({ where }: any) => {
        const key = `${where?.user?.id}::${where?.product?.id}`;
        return wishlistStore.get(key) ?? null;
      }),
      find: jest.fn(async ({ where }: any) =>
        Array.from(wishlistStore.values()).filter((w) => w.user?.id === where?.user?.id),
      ),
      create: (d: any) => ({ id: `wish-${wishlistStore.size + 1}`, ...d }),
      save: jest.fn(async (w) => {
        const key = `${w.user.id}::${w.product.id}`;
        wishlistStore.set(key, w);
        return w;
      }),
      delete: jest.fn(async ({ user, product }: any) => {
        wishlistStore.delete(`${user.id}::${product.id}`);
        return { affected: 1 };
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        ProductController,
        VendorStudioController,
        CategoryController,
        EngagementController,
      ],
      providers: [
        Reflector,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RoleGuard },
        { provide: getRepositoryToken(Category), useValue: mockCategoryRepo },
        {
          provide: ProductService,
          useValue: new ProductService(
            mockProductDataSource,
            mockEngagementProductRepo,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
          ),
        },
        {
          provide: VendorStudioService,
          useValue: new VendorStudioService(
            { findOne: jest.fn().mockResolvedValue(storeRecord) } as any,
            {} as any,
            mockNotifRepo,
            {} as any,
            {} as any,
            {} as any,
            new StorageService(
              new LocalStorageProvider(),
              new CloudinaryStorageProvider(),
            ),
          ),
        },
        {
          provide: EngagementService,
          useValue: new EngagementService(
            mockEngagementProductRepo,
            {} as any,
            {} as any,
            {} as any,
            mockWishlistRepo,
            {} as any,
            {} as any,
            {} as any,
          ),
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      }),
    );
    app.use((req: any, _res: any, next: any) => {
      const auth = req.headers.authorization;
      if (auth?.startsWith('Bearer ')) {
        try {
          const decoded = verifyToken(auth.slice(7), false);
          req.user = {
            id: decoded.userId,
            email: decoded.email,
            firstName: 'Test',
            lastName: 'User',
            role: decoded.role,
            isActive: true,
            banned: false,
          };
          req.userId = decoded.userId;
          req.userRole = decoded.role;
        } catch {
          // ignore
        }
      }
      next();
    });

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates one persistent low-stock notification on inventory adjust and marks that exact record read', async () => {
    const vendorToken = generateJWTToken(
      'vendor-owner-1',
      'atelier@gebeya.demo',
      UserRole.VENDOR,
      false,
    );

    const adjustRes = await request(app.getHttpServer())
      .post(`/product/${productUuid}/inventory/adjust`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        skuId: skuUuid,
        delta: -3,
        reason: InventoryAdjustmentReason.MANUAL_ADJUSTMENT,
        note: 'Damaged display batch',
      })
      .expect(201);

    expect(adjustRes.body.data.quantity).toBe(2);
    expect(adjustRes.body.data.notification).toBeDefined();
    expect(adjustRes.body.data.notification.uuid).toBe(notifUuid);
    expect(adjustRes.body.data.notification.read).toBe(false);
    expect(notificationsStore.size).toBe(1);

    // Mark the returned notification read using its backend ID
    const markRes = await request(app.getHttpServer())
      .patch(`/vendor-studio/notifications/${adjustRes.body.data.notification.uuid}/read`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ read: true })
      .expect(200);

    expect(markRes.body.data.uuid).toBe(notifUuid);
    expect(markRes.body.data.read).toBe(true);
    expect(notificationsStore.get(notifUuid)?.read).toBe(true);
  });

  it('preserves PATCH /categories/:id fields under global ValidationPipe whitelist', async () => {
    const adminToken = generateJWTToken('admin-1', 'admin@gebeya.demo', UserRole.ADMIN, false);

    const patchRes = await request(app.getHttpServer())
      .patch(`/categories/${categoryUuid}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Updated Fashion',
        tagline: 'Updated highland tailoring',
      })
      .expect(200);

    expect(patchRes.body.data.name).toBe('Updated Fashion');
    expect(patchRes.body.data.tagline).toBe('Updated highland tailoring');
  });

  it('supports parameterized wishlist add, list, and delete endpoints', async () => {
    const customerToken = generateJWTToken(
      'customer-1',
      'customer@gebeya.demo',
      UserRole.CUSTOMER,
      false,
    );

    await request(app.getHttpServer())
      .post(`/engagement/wishlist/${productUuid}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);

    const listAfterAdd = await request(app.getHttpServer())
      .get('/engagement/wishlist')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(listAfterAdd.body.data).toHaveLength(1);
    expect(listAfterAdd.body.data[0].uuid).toBe(productUuid);

    await request(app.getHttpServer())
      .delete(`/engagement/wishlist/${productUuid}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const listAfterDelete = await request(app.getHttpServer())
      .get('/engagement/wishlist')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(listAfterDelete.body.data).toHaveLength(0);
  });
});
