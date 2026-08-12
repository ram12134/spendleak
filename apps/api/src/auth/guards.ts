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
  constructor(private keys: KeysService, private auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers['authorization'];
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Missing bearer token');
    try {
      const payload = await this.keys.verify(header.slice(7));
      const ok = await this.auth.checkVersion(payload.sub as string, Number(payload.pv ?? 0));
      if (!ok) throw new UnauthorizedException('Session revoked');
      req.user = { id: payload.sub, email: payload.email };
      return true;
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException('Invalid token');
    }
  }
}

// ---- Layer 2: WorkspaceGuard (membership + permission check) ----------
// Reads workspace id from the x-workspace-id header (dashboard sets it on
// switch) or a :workspaceId route param. Membership is cached in Redis and
// invalidated by bumping pv:ws:{ws}:{uid} on any role change/removal —
// permission revocation takes effect on the next request.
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
