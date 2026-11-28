import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles } from '@/decorator/roles.decorator';
import { IS_PUBLIC_KEY } from '@/decorator/public.decorator';
import { UserRole } from '@/entities';

function normalizeRole(role?: string): string | undefined {
  if (!role) return undefined;
  // Treat legacy 'merchant' as equivalent to 'vendor'
  if (role === UserRole.MERCHANT) return UserRole.VENDOR;
  return role;
}

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(Roles, [
      context.getHandler(),
      context.getClass(),
    ]);

    // If no @Roles decorator is present, allow any authenticated user
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    if (!request.user) {
      return false;
    }

    const userRole = normalizeRole(request.userRole ?? request.user.role);
    const normalizedRequired = requiredRoles.map((r) => normalizeRole(r));
    return Boolean(userRole && normalizedRequired.includes(userRole));
  }
}
