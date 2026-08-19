import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { BlocklistService } from '../common/blocklist.service';
import { normalizeIp } from '../common/ip';
import { GoogleAdsService } from '../integrations/google-ads.service';
import { nanoid } from 'nanoid';

@Injectable()
export class WorkspacesService {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private blocklist: BlocklistService,
    private googleAds: GoogleAdsService,
  ) {}

  private async isActorSuperAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true, email: true },
    });
    const primaryAdmin = (process.env.PRIMARY_SUPER_ADMIN_EMAIL || 'kuchiyaram03@gmail.com').toLowerCase();
    return Boolean(user?.isSuperAdmin || user?.email?.toLowerCase() === primaryAdmin);
  }

  /** Every workspace = one company. A user can own/join many. */
  async create(userId: string, name: string, domain?: string, estCpcInr?: number) {
    const ws = await this.prisma.workspace.create({
      data: {
        name,
        domain,
        estCpcInr: estCpcInr ?? 15,
        trackingKey: `sl_${nanoid(21)}`,
        memberships: { create: { userId, role: 'OWNER' } },
        auditLogs: { create: { actorId: userId, action: 'workspace.created' } },
      },
    });
    return ws;
  }

  /** Powers the workspace switcher in the dashboard. Super Admins get ALL workspaces. */
  async listForUser(userId: string) {
    const isSuper = await this.isActorSuperAdmin(userId);
    if (isSuper) {
      const all = await this.prisma.workspace.findMany({
        orderBy: { createdAt: 'desc' },
        include: { memberships: { where: { userId } } },
      });
      return all.map((w) => ({
        id: w.id,
        name: w.name,
        domain: w.domain,
        role: w.memberships[0]?.role || 'SUPER_ADMIN',
        trackingKey: w.trackingKey,
        estCpcInr: w.estCpcInr,
        autoBlockEnabled: w.autoBlockEnabled,
        autoBlockThreshold: w.autoBlockThreshold,
        googleSyncActive: w.googleSyncActive,
        metaSyncActive: w.metaSyncActive,
      }));
    }

    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { createdAt: 'desc' },
    });
    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      domain: m.workspace.domain,
      role: m.role,
      trackingKey: m.workspace.trackingKey,
      estCpcInr: m.workspace.estCpcInr,
      autoBlockEnabled: m.workspace.autoBlockEnabled,
      autoBlockThreshold: m.workspace.autoBlockThreshold,
      googleSyncActive: m.workspace.googleSyncActive,
      metaSyncActive: m.workspace.metaSyncActive,
    }));
  }

  async update(
    workspaceId: string,
    actorId: string,
    patch: {
      name?: string;
      domain?: string;
      estCpcInr?: number;
      autoBlockEnabled?: boolean;
      autoBlockThreshold?: number;
      googleCustomerId?: string;
      googleRefreshToken?: string;
      googleSyncActive?: boolean;
      metaPixelId?: string;
      metaAccessToken?: string;
      metaSyncActive?: boolean;
    },
  ) {
    const isSuper = await this.isActorSuperAdmin(actorId);
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: actorId, workspaceId } },
    });
    if (!isSuper && (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN'))) {
      throw new ForbiddenException('Admin role required');
    }
    const data: any = {};
    if (patch.name?.trim()) data.name = patch.name.trim();
    if (patch.domain !== undefined) data.domain = patch.domain.trim() || null;
    if (typeof patch.estCpcInr === 'number' && Number.isFinite(patch.estCpcInr)) data.estCpcInr = patch.estCpcInr;
    if (typeof patch.autoBlockEnabled === 'boolean') data.autoBlockEnabled = patch.autoBlockEnabled;
    if (typeof patch.autoBlockThreshold === 'number') data.autoBlockThreshold = patch.autoBlockThreshold;
    if (patch.googleCustomerId !== undefined) data.googleCustomerId = patch.googleCustomerId;
    if (patch.googleRefreshToken !== undefined) data.googleRefreshToken = patch.googleRefreshToken;
    if (typeof patch.googleSyncActive === 'boolean') data.googleSyncActive = patch.googleSyncActive;
    if (patch.metaPixelId !== undefined) data.metaPixelId = patch.metaPixelId;
    if (patch.metaAccessToken !== undefined) data.metaAccessToken = patch.metaAccessToken;
    if (typeof patch.metaSyncActive === 'boolean') data.metaSyncActive = patch.metaSyncActive;

    if (!Object.keys(data).length) throw new Error('nothing_to_update');
    const ws = await this.prisma.workspace.update({ where: { id: workspaceId }, data });
    await this.audit(workspaceId, actorId, 'workspace.updated', data);
    return ws;
  }

  /** Owner-only hard delete. Cascades memberships, events, blocks, invites. */
  async removeWorkspace(workspaceId: string, actorId: string) {
    const isSuper = await this.isActorSuperAdmin(actorId);
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: actorId, workspaceId } },
    });
    if (!isSuper && (!membership || membership.role !== 'OWNER')) {
      throw new ForbiddenException('Only the owner can delete a company');
    }
    await this.prisma.auditLog.deleteMany({ where: { workspaceId } });
    await this.prisma.workspace.delete({ where: { id: workspaceId } });
    try {
      await this.redis.del(`blocked:${workspaceId}`);
    } catch {
      /* ignore */
    }
    return { ok: true };
  }

  async invite(workspaceId: string, actorId: string, email: string, role: 'ADMIN' | 'ANALYST' | 'VIEWER') {
    const allowedRoles = ['ADMIN', 'ANALYST', 'VIEWER'];
    if (!allowedRoles.includes(role)) {
      throw new BadRequestException('Cannot invite member as OWNER');
    }
    const invite = await this.prisma.invite.create({
      data: {
        email: email.toLowerCase(),
        role,
        token: nanoid(32),
        workspaceId,
        invitedBy: actorId,
        expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      },
    });
    await this.audit(workspaceId, actorId, 'member.invited', { email, role });
    return { inviteLink: `/accept-invite?token=${invite.token}`, id: invite.id };
  }

  /**
   * Invite acceptance is bound to the authenticated user's verified email —
   * closes the unverified-invite account-takeover hole.
   */
  async acceptInvite(userId: string, userEmail: string, token: string) {
    const invite = await this.prisma.invite.findUnique({ where: { token } });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      throw new NotFoundException('Invite is invalid or expired');
    }
    if (invite.email !== userEmail.toLowerCase()) {
      throw new ForbiddenException('This invite was sent to a different email');
    }
    await this.prisma.$transaction([
      this.prisma.membership.upsert({
        where: { userId_workspaceId: { userId, workspaceId: invite.workspaceId } },
        create: { userId, workspaceId: invite.workspaceId, role: invite.role },
        update: { role: invite.role },
      }),
      this.prisma.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } }),
      this.prisma.auditLog.create({
        data: { workspaceId: invite.workspaceId, actorId: userId, action: 'invite.accepted' },
      }),
    ]);
    await this.bumpWorkspaceVersion(invite.workspaceId, userId);
    return { workspaceId: invite.workspaceId };
  }

  async changeRole(workspaceId: string, actorId: string, targetUserId: string, role: 'ADMIN' | 'ANALYST' | 'VIEWER') {
    const target = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
    });
    if (!target) throw new NotFoundException('Member not found');
    // Privilege-escalation guard: OWNER role can't be granted or removed here.
    if (target.role === 'OWNER') throw new ForbiddenException('Owner role cannot be changed');
    await this.prisma.membership.update({ where: { id: target.id }, data: { role } });
    await this.bumpWorkspaceVersion(workspaceId, targetUserId); // instant revocation
    await this.audit(workspaceId, actorId, 'member.role_changed', { targetUserId, role });
    return { ok: true };
  }

  async removeMember(workspaceId: string, actorId: string, targetUserId: string) {
    const target = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
    });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === 'OWNER') throw new ForbiddenException('Owner cannot be removed');
    await this.prisma.membership.delete({ where: { id: target.id } });
    await this.bumpWorkspaceVersion(workspaceId, targetUserId);
    await this.audit(workspaceId, actorId, 'member.removed', { targetUserId });
    return { ok: true };
  }

  async members(workspaceId: string) {
    const list = await this.prisma.membership.findMany({
      where: { workspaceId },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    return list.map((m) => ({ ...m.user, role: m.role }));
  }

  // ---- IP blocklist ----------------------------------------------------
  async blockIp(workspaceId: string, actorId: string, ipRaw: string, reason?: string) {
    const ip = normalizeIp(ipRaw);
    if (!ip) throw new Error('invalid_ip');
    await this.prisma.blockedIp.upsert({
      where: { workspaceId_ip: { workspaceId, ip } },
      create: { workspaceId, ip, reason, blockedBy: actorId },
      update: { reason },
    });
    await this.blocklist.block(workspaceId, ip);
    await this.audit(workspaceId, actorId, 'ip.blocked', { ip, reason });
    return { ok: true, ip };
  }

  async unblockIp(workspaceId: string, actorId: string, ipRaw: string) {
    const ip = normalizeIp(ipRaw);
    await this.prisma.blockedIp.deleteMany({
      where: { workspaceId, ip },
    });
    await this.blocklist.unblock(workspaceId, ip);
    await this.audit(workspaceId, actorId, 'ip.unblocked', { ip });
    return { ok: true, ip };
  }

  async blockedIps(workspaceId: string) {
    return this.prisma.blockedIp.findMany({ where: { workspaceId }, orderBy: { createdAt: 'desc' } });
  }

  private async bumpWorkspaceVersion(workspaceId: string, userId: string) {
    await this.redis.incr(`pv:ws:${workspaceId}:${userId}`);
  }

  private audit(workspaceId: string, actorId: string, action: string, meta?: any) {
    return this.prisma.auditLog.create({ data: { workspaceId, actorId, action, meta } });
  }
}
