import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtAuthGuard } from '@/guard/auth.guard';
import { RoleGuard } from '@/guard/role.guard';
import { ProductController } from '@/product/product.controller';
import { ProductService } from '@/product/product.service';
import { OrderController } from '@/order/order.controller';
import { OrderService } from '@/order/order.service';
import { CartController } from '@/cart/cart.controller';
import { CartService } from '@/cart/cart.service';
import { PaymentController } from '@/payment/payment.controller';
import { PaymentService } from '@/payment/payment.service';
import { VendorStudioController } from '@/vendor-studio/vendor-studio.controller';
import { VendorStudioService } from '@/vendor-studio/vendor-studio.service';
import { StorageService } from '@/storage/storage.service';
import { LocalStorageProvider } from '@/storage/local-storage.provider';
import { CloudinaryStorageProvider } from '@/storage/cloudinary-storage.provider';
import {
  AssetKind,
  CustomerOrderPaymentStatus,
  OrderFulfillmentStatus,
  PaymentGateway,
  PaymentStatus,
  ProductStatus,
  UserRole,
} from '@/entities';
import { generateJWTToken, verifyToken } from '@/utils/generateToken';

function buildValidGlbBuffer(): Buffer {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    meshes: [{ primitives: [] }],
    materials: [{ name: 'primary_tint' }],
  });
  const paddedLen = Math.ceil(json.length / 4) * 4;
  const jsonBuf = Buffer.alloc(paddedLen, 0x20);
  jsonBuf.write(json, 0, 'utf8');
  const totalLen = 20 + paddedLen;
  const buf = Buffer.alloc(totalLen);
  buf.writeUInt32LE(0x46546c67, 0); // glTF
  buf.writeUInt32LE(2, 4); // version 2
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(paddedLen, 12);
  buf.writeUInt32LE(0x4e4f534a, 16); // JSON
  jsonBuf.copy(buf, 20);
  return buf;
}

describe('Customer, Vendor & Delivery Journeys Security & Integration (E2E)', () => {
  let app: INestApplication;
  let tmpUploadsDir: string;
  let sliceStatus: OrderFulfillmentStatus;
  let sliceAssignedUser: { id: string; firstName: string; lastName: string; email: string } | null;
  let deliveryQueryUserFilter: string | null;
  const paymentsByRef = new Map<string, any>();
  const assetsById = new Map<string, any>();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    tmpUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gebeya-glb-test-'));
    process.env.UPLOADS_DIR = tmpUploadsDir;

    sliceStatus = OrderFulfillmentStatus.PACKED;
    sliceAssignedUser = {
      id: 'delivery-1',
      firstName: 'Abebe',
      lastName: 'Tadesse',
      email: 'courier@gebeya.demo',
    };
    deliveryQueryUserFilter = null;

    const mockProductRepo: any = {
      findOne: jest.fn().mockImplementation(({ where }: any) => {
        const key = Array.isArray(where) ? where[0]?.id ?? where[0]?.externalId ?? where[0]?.slug : undefined;
        if (key === 'draft-prod') {
          return Promise.resolve({
            id: 'draft-prod',
            slug: 'draft-prod',
            name: 'Draft Piece',
            status: ProductStatus.DRAFT,
            store: { id: 's1', banned: false, user: { id: 'vendor-owner-1' } },
            category: { slug: 'fashion' },
            variants: [],
          });
        }
        return Promise.resolve(null);
      }),
    };

    const mockOrderDataSource: any = {
      getRepository: (entity: any) => {
        if (entity.name === 'User') {
          return {
            find: jest.fn().mockResolvedValue([
              { id: 'delivery-1', firstName: 'Abebe', lastName: 'Tadesse', email: 'courier@gebeya.demo', role: UserRole.DELIVERY },
            ]),
          };
        }
        return {};
      },
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'User') {
              return {
                findOne: jest.fn().mockResolvedValue({
                  id: 'delivery-1',
                  firstName: 'Abebe',
                  lastName: 'Tadesse',
                  email: 'courier@gebeya.demo',
                  role: UserRole.DELIVERY,
                  isActive: true,
                  banned: false,
                }),
              };
            }
            if (entity.name === 'Cart') {
              return {
                findOne: jest.fn().mockResolvedValue({
                  id: 'cart-draft',
                  cartItems: [{ id: 'ci-1', productSku: { id: 'sku-draft' }, quantity: 1, size: 'M' }],
                }),
              };
            }
            if (entity.name === 'ProductSkus') {
              return {
                createQueryBuilder: () => ({
                  setLock: () => ({
                    leftJoinAndSelect: () => ({
                      leftJoinAndSelect: () => ({
                        leftJoinAndSelect: () => ({
                          whereInIds: () => ({
                            getMany: jest.fn().mockResolvedValue([
                              {
                                id: 'sku-draft',
                                isActive: true,
                                quantity: 5,
                                reservedQuantity: 0,
                                product: {
                                  id: 'draft-prod',
                                  name: 'Draft Piece',
                                  status: ProductStatus.DRAFT,
                                  store: { id: 's1', banned: false },
                                },
                              },
                            ]),
                          }),
                        }),
                      }),
                    }),
                  }),
                }),
              };
            }
            return {
              findOne: jest.fn().mockImplementation(async () => ({
                id: 'slice-1',
                orderNumber: 'GBY-1001',
                status: sliceStatus,
                store: { id: 's1', user: { id: 'vendor-owner-1' } },
                assignedDeliveryUser: sliceAssignedUser,
                items: [],
                timeline: [],
              })),
              save: jest.fn(async (x) => {
                sliceStatus = x.status;
                sliceAssignedUser = x.assignedDeliveryUser;
                return x;
              }),
            };
          },
        }),
      ),
    };

    const mockVendorOrderRepo: any = {
      createQueryBuilder: () => {
        const chain: any = {
          leftJoinAndSelect: () => chain,
          where: () => chain,
          andWhere: (_sql: string, params: any) => {
            deliveryQueryUserFilter = params?.userId ?? null;
            return chain;
          },
          orderBy: () => chain,
          getMany: jest.fn().mockImplementation(async () => {
            if (!deliveryQueryUserFilter || sliceAssignedUser?.id === deliveryQueryUserFilter) {
              return [
                {
                  id: 'slice-1',
                  orderNumber: 'GBY-1001',
                  status: sliceStatus,
                  store: { id: 's1', name: 'Addis Atelier' },
                  assignedDeliveryUser: sliceAssignedUser,
                  items: [],
                  timeline: [],
                },
              ];
            }
            return [];
          }),
        };
        return chain;
      },
    };

    const mockSkuRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'sku-draft',
        isActive: true,
        quantity: 5,
        reservedQuantity: 0,
        product: {
          id: 'draft-prod',
          name: 'Draft Piece',
          status: ProductStatus.DRAFT,
          store: { id: 's1', banned: false },
        },
      }),
    };

    const mockPaymentRepo: any = {
      findOne: jest.fn().mockImplementation(async ({ where }: any) => {
        if (where?.reference) return paymentsByRef.get(where.reference) ?? null;
        if (where?.idempotencyKey) {
          for (const p of paymentsByRef.values()) {
            if (
              p.idempotencyKey === where.idempotencyKey &&
              p.user?.id === where.user?.id &&
              p.customerOrder?.id === where.customerOrder?.id
            ) {
              return p;
            }
          }
        }
        return null;
      }),
      create: (d: any) => ({ id: `pay-${paymentsByRef.size + 1}`, ...d }),
      save: jest.fn(async (p) => {
        paymentsByRef.set(p.reference, p);
        return p;
      }),
    };

    const mockCustomerOrderRepo: any = {
      findOne: jest.fn().mockImplementation(async ({ where }: any) => {
        const key = Array.isArray(where)
          ? where[0]?.id ?? where[0]?.externalId ?? where[0]?.orderNumber
          : undefined;
        if (key === 'order-user-1') {
          return {
            id: 'order-user-1',
            orderNumber: 'GBY-U1',
            total: 250,
            currency: 'USD',
            isSimulated: false,
            paymentStatus: CustomerOrderPaymentStatus.PENDING,
            user: { id: 'user-1', email: 'u1@gebeya.demo', firstName: 'U', lastName: '1' },
          };
        }
        if (key === 'order-user-2') {
          return {
            id: 'order-user-2',
            orderNumber: 'GBY-U2',
            total: 300,
            currency: 'USD',
            isSimulated: false,
            paymentStatus: CustomerOrderPaymentStatus.PENDING,
            user: { id: 'user-2', email: 'u2@gebeya.demo', firstName: 'U', lastName: '2' },
          };
        }
        return null;
      }),
    };

    const mockPaymentDataSource: any = {
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: (entity: any) => {
            if (entity.name === 'Payment') {
              return {
                createQueryBuilder: () => {
                  let ref = '';
                  const qb: any = {
                    setLock: () => qb,
                    leftJoinAndSelect: () => qb,
                    where: (_s: string, p: any) => {
                      ref = p.ref;
                      return qb;
                    },
                    getOne: jest.fn(async () => paymentsByRef.get(ref) ?? null),
                  };
                  return qb;
                },
                save: jest.fn(async (p) => {
                  paymentsByRef.set(p.reference, p);
                  return p;
                }),
              };
            }
            return { update: jest.fn() };
          },
        }),
      ),
    };

    const mockStoreRepo: any = {
      findOne: jest.fn().mockResolvedValue({ id: 'store-1', name: 'Addis Atelier' }),
    };

    const mockAssetRepo: any = {
      create: (d: any) => ({ id: 'asset-uuid-1', ...d }),
      save: jest.fn(async (a) => {
        assetsById.set(a.id, a);
        return a;
      }),
      findOne: jest.fn(async ({ where }: any) =>
        assetsById.get(where?.id ?? where?.externalId) ?? null,
      ),
      remove: jest.fn(async (a) => {
        assetsById.delete(a.id);
        return a;
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        ProductController,
        OrderController,
        CartController,
        PaymentController,
        VendorStudioController,
      ],
      providers: [
        Reflector,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RoleGuard },
        {
          provide: ProductService,
          useValue: new ProductService(
            {} as any,
            mockProductRepo,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
          ),
        },
        {
          provide: OrderService,
          useValue: new OrderService(
            mockOrderDataSource,
            {} as any,
            mockVendorOrderRepo,
            {} as any,
          ),
        },
        {
          provide: CartService,
          useValue: new CartService({} as any, {} as any, mockSkuRepo, {} as any),
        },
        {
          provide: PaymentService,
          useValue: new PaymentService(
            mockPaymentDataSource,
            {} as any,
            { emit: jest.fn() } as any,
            mockPaymentRepo,
            mockCustomerOrderRepo,
          ),
        },
        {
          provide: VendorStudioService,
          useValue: new VendorStudioService(
            mockStoreRepo,
            {} as any,
            {} as any,
            {} as any,
            mockAssetRepo,
            {} as any,
            new StorageService(
              new LocalStorageProvider(),
              new CloudinaryStorageProvider(),
            ),
          ),
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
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
    fs.rmSync(tmpUploadsDir, { recursive: true, force: true });
  });

  it('hides draft products from public callers while allowing the owning vendor', async () => {
    await request(app.getHttpServer()).get('/product/draft-prod').expect(404);

    const ownerToken = generateJWTToken(
      'vendor-owner-1',
      'atelier@gebeya.demo',
      UserRole.VENDOR,
      false,
    );
    const res = await request(app.getHttpServer())
      .get('/product/draft-prod')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(res.body.data.status).toBe(ProductStatus.DRAFT);
  });

  it('prevents adding or purchasing unpublished products via cart and checkout', async () => {
    const customerToken = generateJWTToken('user-1', 'u1@gebeya.demo', UserRole.CUSTOMER, false);

    await request(app.getHttpServer())
      .post('/cart/add')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productSkuId: 'sku-draft', quantity: 1 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ deliveryAddress: 'Bole Road', contactInfo: '+251911000000' })
      .expect(400);
  });

  it('scopes payment idempotency to user+order and supports dev mock-checkout completion', async () => {
    const token1 = generateJWTToken('user-1', 'u1@gebeya.demo', UserRole.CUSTOMER, false);
    const token2 = generateJWTToken('user-2', 'u2@gebeya.demo', UserRole.CUSTOMER, false);

    const pay1 = await request(app.getHttpServer())
      .post('/payment/chapa/initialize')
      .set('Authorization', `Bearer ${token1}`)
      .send({ orderId: 'order-user-1', idempotencyKey: 'shared-key' })
      .expect(201);

    const pay2 = await request(app.getHttpServer())
      .post('/payment/chapa/initialize')
      .set('Authorization', `Bearer ${token2}`)
      .send({ orderId: 'order-user-2', idempotencyKey: 'shared-key' })
      .expect(201);

    expect(pay1.body.data.reference).not.toBe(pay2.body.data.reference);

    const txRef = pay1.body.data.reference;
    await request(app.getHttpServer()).get(`/payment/mock-checkout/${txRef}`).expect(200);

    const completed = await request(app.getHttpServer())
      .post(`/payment/mock-checkout/${txRef}/complete`)
      .send({ status: 'success' })
      .expect(201);
    expect(completed.body.data.status).toBe(PaymentStatus.SUCCESS);
  });

  it('validates uploaded GLB binary files and deletes physical files on asset removal', async () => {
    const vendorToken = generateJWTToken('vendor-owner-1', 'atelier@gebeya.demo', UserRole.VENDOR, false);

    await request(app.getHttpServer())
      .post('/vendor-studio/assets-3d/upload')
      .set('Authorization', `Bearer ${vendorToken}`)
      .attach('file', Buffer.from('not-a-glb-file'), 'fake.glb')
      .field('kind', AssetKind.DISPLAY)
      .expect(400);

    const validGlb = buildValidGlbBuffer();
    const uploadRes = await request(app.getHttpServer())
      .post('/vendor-studio/assets-3d/upload')
      .set('Authorization', `Bearer ${vendorToken}`)
      .attach('file', validGlb, 'amphora.glb')
      .field('kind', AssetKind.DISPLAY)
      .expect(201);

    const assetId = uploadRes.body.data.id;
    const assetUrl: string = uploadRes.body.data.assetUrl;
    const diskPath = path.join(tmpUploadsDir, assetUrl.replace('/uploads/', ''));
    expect(fs.existsSync(diskPath)).toBe(true);

    await request(app.getHttpServer())
      .delete(`/vendor-studio/assets-3d/${assetId}`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);

    expect(fs.existsSync(diskPath)).toBe(false);
  });

  it('restricts delivery shipment visibility & updates to assigned courier and enforces status transitions', async () => {
    const assignedToken = generateJWTToken('delivery-1', 'courier@gebeya.demo', UserRole.DELIVERY, false);
    const otherDeliveryToken = generateJWTToken('delivery-2', 'other@gebeya.demo', UserRole.DELIVERY, false);
    const vendorToken = generateJWTToken('vendor-owner-1', 'atelier@gebeya.demo', UserRole.VENDOR, false);

    // Assigned courier sees the shipment; unassigned courier does not
    const mine = await request(app.getHttpServer())
      .get('/order/delivery/shipments')
      .set('Authorization', `Bearer ${assignedToken}`)
      .expect(200);
    expect(mine.body.data).toHaveLength(1);

    const others = await request(app.getHttpServer())
      .get('/order/delivery/shipments')
      .set('Authorization', `Bearer ${otherDeliveryToken}`)
      .expect(200);
    expect(others.body.data).toHaveLength(0);

    // Unassigned courier cannot update status
    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${otherDeliveryToken}`)
      .send({ status: OrderFulfillmentStatus.SHIPPED })
      .expect(403);

    // Assigned courier cannot jump to CONFIRMED or skip SHIPPED -> DELIVERED
    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${assignedToken}`)
      .send({ status: OrderFulfillmentStatus.CONFIRMED })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${assignedToken}`)
      .send({ status: OrderFulfillmentStatus.DELIVERED })
      .expect(400);

    // Vendor can assign delivery personnel
    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/assign-delivery')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ deliveryUserId: 'delivery-1' })
      .expect(200);

    // Assigned courier transitions PACKED -> SHIPPED -> DELIVERED
    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${assignedToken}`)
      .send({ status: OrderFulfillmentStatus.SHIPPED, trackingNumber: 'ET-123' })
      .expect(200);

    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${assignedToken}`)
      .send({ status: OrderFulfillmentStatus.DELIVERED })
      .expect(200);
  });
});
