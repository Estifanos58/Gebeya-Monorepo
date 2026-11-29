import { Test } from '@nestjs/testing';
import { ForbiddenException, HttpException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { Reflector } from '@nestjs/core';
import { CreateUserHandler } from './handlers/create-user.handler';
import { CreateUserCommand } from './commands/create-user.command';
import { Credentials, User, UserRole } from '@/entities';
import { ActivityLogService } from '@/log/activityLog.service';
import { RoleGuard } from '@/guard/role.guard';
import { JwtAuthGuard } from '@/guard/auth.guard';

describe('Auth & Authorization Security', () => {
  describe('CreateUserHandler', () => {
    let handler: CreateUserHandler;
    let userRepo: { findOne: jest.Mock };
    let dataSource: { transaction: jest.Mock };

    beforeEach(async () => {
      userRepo = { findOne: jest.fn().mockResolvedValue(null) };
      dataSource = {
        transaction: jest.fn(async (cb) => {
          const savedUser = {
            id: '11111111-1111-4111-8111-111111111111',
            email: 'new@gebeya.demo',
            firstName: 'Abebe',
            lastName: 'Kebede',
            displayName: 'Abebe Kebede',
            role: UserRole.CUSTOMER,
            isActive: true,
            isEmailVerified: false,
            banned: false,
            isSimulatedDemo: false,
            joinedAt: new Date(),
          };
          const manager = {
            getRepository: (entity: unknown) => {
              if (entity === User) {
                return {
                  create: (d: any) => d,
                  save: jest.fn().mockResolvedValue(savedUser),
                };
              }
              return {
                create: (d: any) => d,
                save: jest.fn().mockResolvedValue({
                  id: 'cred-1',
                  otp: 123456,
                  otpExpires_at: new Date(),
                }),
              };
            },
          };
          return cb(manager);
        }),
      };

      const moduleRef = await Test.createTestingModule({
        providers: [
          CreateUserHandler,
          { provide: getRepositoryToken(User), useValue: userRepo },
          { provide: getRepositoryToken(Credentials), useValue: {} },
          { provide: DataSource, useValue: dataSource },
          { provide: EventEmitter2, useValue: { emit: jest.fn() } },
          {
            provide: ActivityLogService,
            useValue: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
          },
        ],
      }).compile();

      handler = moduleRef.get(CreateUserHandler);
    });

    it('blocks self-assignment of ADMIN role on signup', async () => {
      await expect(
        handler.execute(
          new CreateUserCommand(
            'attacker@gebeya.demo',
            'password123',
            'Attacker',
            'User',
            UserRole.ADMIN,
          ),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks self-assignment of DELIVERY role on signup', async () => {
      await expect(
        handler.execute(
          new CreateUserCommand(
            'driver@gebeya.demo',
            'password123',
            'Driver',
            'User',
            UserRole.DELIVERY,
          ),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows CUSTOMER signup and returns sanitized user with accessToken', async () => {
      const res = await handler.execute(
        new CreateUserCommand(
          'new@gebeya.demo',
          'password123',
          'Abebe',
          'Kebede',
          UserRole.CUSTOMER,
        ),
      );
      expect(res.data.email).toBe('new@gebeya.demo');
      expect(res.data.role).toBe(UserRole.CUSTOMER);
      expect((res.data as any).password).toBeUndefined();
      expect(res.accessToken).toBeDefined();
    });

    it('throws CONFLICT (409) when email already exists', async () => {
      userRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(
        handler.execute(
          new CreateUserCommand(
            'dup@gebeya.demo',
            'password123',
            'Dup',
            'User',
            UserRole.CUSTOMER,
          ),
        ),
      ).rejects.toThrow(HttpException);
    });
  });

  describe('RoleGuard & JwtAuthGuard', () => {
    it('allows @Public routes without user', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(true),
      } as unknown as Reflector;
      const authGuard = new JwtAuthGuard(reflector);
      const roleGuard = new RoleGuard(reflector);
      const ctx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({}) }),
      };

      expect(authGuard.canActivate(ctx)).toBe(true);
      expect(roleGuard.canActivate(ctx)).toBe(true);
    });

    it('enforces @Roles on protected routes and treats merchant as vendor', () => {
      const reflector = {
        getAllAndOverride: jest
          .fn()
          .mockReturnValueOnce(false) // isPublic
          .mockReturnValueOnce([UserRole.VENDOR]), // Roles
      } as unknown as Reflector;
      const roleGuard = new RoleGuard(reflector);

      const merchantCtx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u1' }, userRole: UserRole.MERCHANT }),
        }),
      };
      expect(roleGuard.canActivate(merchantCtx)).toBe(true);

      const reflector2 = {
        getAllAndOverride: jest
          .fn()
          .mockReturnValueOnce(false)
          .mockReturnValueOnce([UserRole.ADMIN]),
      } as unknown as Reflector;
      const roleGuard2 = new RoleGuard(reflector2);
      const customerCtx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u2' }, userRole: UserRole.CUSTOMER }),
        }),
      };
      expect(roleGuard2.canActivate(customerCtx)).toBe(false);
    });
  });
});
