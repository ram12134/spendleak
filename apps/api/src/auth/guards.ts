import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { KeysService } from './keys.service';
import { AuthService } from './auth.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';

// ---- Permission model -------------------------------------------------
export type Permission =
  | 'workspace.read'
  | 'workspace.manage'
  | 'members.invite'
  | 'members.manage'
  | 'ips.block'
  | 'analytics.read';

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  OWNER: ['workspace.read', 'workspace.manage', 'members.invite', 'members.manage', 'ips.block', 'analytics.read'],
  ADMIN: ['workspace.read', 'workspace.manage', 'members.invite', 'ips.block', 'analytics.read'],
  ANALYST: ['workspace.read', 'ips.block', 'analytics.read'],
  VIEWER: ['workspace.read', 'analytics.read'],
};

export const RequirePermissions = (...perms: Permission[]) => SetMetadata('perms', perms);

// ---- Layer 1: JwtAuthGuard --------------------------------------------
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private keys: KeysService,
    private auth: AuthService,
    private prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers['authorization'];
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Missing bearer token');
    try {
      const payload = await this.keys.verify(header.slice(7));
      const ok = await this.auth.checkVersion(payload.sub as string, Number(payload.pv ?? 0));
      if (!ok) throw new UnauthorizedException('Session revoked');
      
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub as string },
        select: { id: true, email: true, isSuperAdmin: true },
      });
      if (!user) throw new UnauthorizedException('User not found');

      const primaryAdmin = (process.env.PRIMARY_SUPER_ADMIN_EMAIL || 'kuchiyaram03@gmail.com').toLowerCase();
      let isSuperAdmin = Boolean(user.isSuperAdmin || user.email?.toLowerCase() === primaryAdmin);
      if (user.email?.toLowerCase() === primaryAdmin && !user.isSuperAdmin) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { isSuperAdmin: true },
        });
        isSuperAdmin = true;
      }

      req.user = { id: user.id, email: user.email, isSuperAdmin };
      return true;
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException('Invalid token');
    }
  }
}

// ---- Layer 2: WorkspaceGuard (membership + permission check) ----------
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const workspaceId: string | undefined = req.params.workspaceId || req.headers['x-workspace-id'];
    if (!workspaceId) throw new ForbiddenException('No workspace selected');
    const userId: string = req.user?.id;
    const isSuperAdmin: boolean = Boolean(req.user?.isSuperAdmin);

    if (isSuperAdmin) {
      const ws = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
      if (!ws) throw new ForbiddenException('Workspace not found');
      req.workspaceId = workspaceId;
      req.role = 'OWNER';
      return true;
    }

    const ver = (await this.redis.get(`pv:ws:${workspaceId}:${userId}`)) || '0';
    const cacheKey = `member:${workspaceId}:${userId}:v${ver}`;
    let role = await this.redis.get(cacheKey);

    if (!role) {
      const membership = await this.prisma.membership.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
      });
      if (!membership) throw new ForbiddenException('Not a member of this workspace');
      role = membership.role;
      await this.redis.set(cacheKey, role, 'EX', 300);
    }

    const required = this.reflector.getAllAndOverride<Permission[]>('perms', [
      ctx.getHandler(),
      ctx.getClass(),
    ]) ?? [];
    const granted = ROLE_PERMISSIONS[role] ?? [];
    const missing = required.filter((p) => !granted.includes(p));
    if (missing.length) throw new ForbiddenException(`Missing permission: ${missing.join(', ')}`);

    req.workspaceId = workspaceId;
    req.role = role;
    return true;
  }
}

// ---- Layer 3: SuperAdminGuard (platform administration) -----------------
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (!req.user?.isSuperAdmin) {
      throw new ForbiddenException('Super Admin access required');
    }
    return true;
  }
}
