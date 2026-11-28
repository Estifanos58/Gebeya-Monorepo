import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtAuthGuard } from '@/guard/auth.guard';
import { RoleGuard } from '@/guard/role.guard';
import { ProductController } from '@/product/product.controller';
import { ProductService } from '@/product/product.service';
import { OrderController } from '@/order/order.controller';
import { OrderService } from '@/order/order.service';
import { OrderFulfillmentStatus, ProductStatus, UserRole } from '@/entities';
import { generateJWTToken, verifyToken } from '@/utils/generateToken';

describe('Customer & Vendor Journeys Security & Integration (E2E)', () => {
  let app: INestApplication;
  let productService: ProductService;
  let orderService: OrderService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';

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
      transaction: jest.fn(async (cb) =>
        cb({
          getRepository: () => ({
            findOne: jest.fn().mockResolvedValue({
              id: 'slice-1',
              status: OrderFulfillmentStatus.PACKED,
              store: { id: 's1', user: { id: 'vendor-owner-1' } },
              items: [],
              timeline: [],
            }),
            save: jest.fn(async (x) => x),
          }),
        }),
      ),
    };

    const mockVendorOrderRepo: any = {
      createQueryBuilder: () => ({
        leftJoinAndSelect: () => ({
          leftJoinAndSelect: () => ({
            leftJoinAndSelect: () => ({
              where: () => ({
                orderBy: () => ({
                  getMany: jest.fn().mockResolvedValue([]),
                }),
              }),
            }),
          }),
        }),
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ProductController, OrderController],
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
      ],
    }).compile();

    productService = moduleFixture.get(ProductService);
    orderService = moduleFixture.get(OrderService);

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

  it('allows DELIVERY role to view shipments and ship, but blocks CONFIRMED transition', async () => {
    const deliveryToken = generateJWTToken(
      'delivery-1',
      'courier@gebeya.demo',
      UserRole.DELIVERY,
      false,
    );

    await request(app.getHttpServer())
      .get('/order/delivery/shipments')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderFulfillmentStatus.CONFIRMED })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/order/vendor/slice-1/status')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderFulfillmentStatus.SHIPPED, trackingNumber: 'ET-123' })
      .expect(200);
  });
});
