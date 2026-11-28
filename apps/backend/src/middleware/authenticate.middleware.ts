import { Injectable, NestMiddleware } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { NextFunction, Request, Response } from 'express';
import { User } from '@/entities';
import { verifyToken } from '@/utils/generateToken';
import { Repository } from 'typeorm';

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
    userId?: User['id'];
    userRole?: User['role'];
  }
}

/**
 * Attaches `req.user`, `req.userId`, and `req.userRole` when a valid access
 * token (cookie or Bearer header) is present. Does not block public routes;
 * route protection is enforced by `JwtAuthGuard` and `RoleGuard`.
 */
@Injectable()
export class AuthenticateMiddleware implements NestMiddleware {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {}

  async use(req: Request, _res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    const token = bearerToken || req.cookies?.accessToken;

    if (!token) {
      return next();
    }

    try {
      const payload = verifyToken(token, false);
      if (payload?.userId) {
        const user = await this.userRepo.findOne({
          where: { id: payload.userId },
          relations: ['store'],
        });
        if (user && !user.banned && user.isActive) {
          req.user = user;
          req.userId = user.id;
          req.userRole = user.role;
        }
      }
    } catch {
      // Invalid/expired token leaves req.user undefined; JwtAuthGuard handles 401 on protected routes.
    }

    return next();
  }
}
