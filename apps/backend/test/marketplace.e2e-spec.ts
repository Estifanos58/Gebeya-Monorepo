import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import * as cookieParser from 'cookie-parser';
import { APP_GUARD } from '@nestjs/core';
import { Reflector } from '@nestjs/core';
import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { JwtAuthGuard } from '@/guard/auth.guard';
import { RoleGuard } from '@/guard/role.guard';
import { CategoryController } from '@/category/category.controller';
import { PaymentController } from '@/payment/payment.controller';
import { PaymentService } from '@/payment/payment.service';
import { AdminController } from '@/admin/admin.controller';
import { Category, UserRole } from '@/entities';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { generateJWTToken, verifyToken } from '@/utils/generateToken';

describe('Marketplace Security & Routing (E2E)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.CHAPA_WEBHOOK_SECRET = 'e2e-chapa-webhook-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        AppController,
        CategoryController,
        PaymentController,
        AdminController,
      ],
      providers: [
        AppService,
        Reflector,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RoleGuard },
        {
          provide: getRepositoryToken(Category),
          useValue: {
            find: jest.fn().mockResolvedValue([
              {
                id: '11111111-1111-4111-8111-111111111111',
                externalId: 'cat-fashion',
                slug: 'fashion',
                name: 'Fashion Apparel',
                shortLabel: 'Fashion',
              },
            ]),
          },
        },
        {
          provide: PaymentService,
          useValue: new PaymentService(
            {} as any,
            {} as any,
            { emit: jest.fn() } as any,
            {} as any,
            {} as any,
          ),
        },
        { provide: DataSource, useValue: {} },
        { provide: getRepositoryToken(require('@/entities').User), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: getRepositoryToken(require('@/entities').Store), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: getRepositoryToken(require('@/entities').VendorApplication), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: getRepositoryToken(require('@/entities').ActivityLog), useValue: { find: jest.fn().mockResolvedValue([]) } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

    // Lightweight auth attachment matching AuthenticateMiddleware behavior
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

  it('allows public access to / and /categories without authentication', async () => {
    await request(app.getHttpServer()).get('/').expect(200);
    const res = await request(app.getHttpServer()).get('/categories').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe('fashion');
  });

  it('returns 401 for unauthenticated access to protected /admin/users', async () => {
    await request(app.getHttpServer()).get('/admin/users').expect(401);
  });

  it('returns 403 when a customer accesses /admin/users', async () => {
    const token = generateJWTToken(
      '22222222-2222-4222-8222-222222222222',
      'customer@gebeya.demo',
      UserRole.CUSTOMER,
      false,
    );
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('allows admin token on /admin/users', async () => {
    const token = generateJWTToken(
      '33333333-3333-4333-8333-333333333333',
      'admin@gebeya.demo',
      UserRole.ADMIN,
      false,
    );
    await request(app.getHttpServer())
      .get('/admin/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('allows webhook route without JWT but rejects invalid HMAC signature with 401', async () => {
    await request(app.getHttpServer())
      .post('/payment/chapa/webhook')
      .send({ tx_ref: 'GBY-TX-1', status: 'success' })
      .expect(401);
  });
});
