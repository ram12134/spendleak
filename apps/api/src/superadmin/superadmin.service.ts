import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class SuperAdminService {
  constructor(private prisma: PrismaService) {}

  async listUsers() {
    const users = await this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        isSuperAdmin: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      isSuperAdmin: Boolean(u.isSuperAdmin || u.email === 'kuchiyaram03@gmail.com'),
      createdAt: u.createdAt,
      workspaceCount: u._count.memberships,
    }));
  }

  async grantSuperAdmin(emailRaw: string) {
    const email = String(emailRaw || '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Email required');

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException(`User with email ${email} not found. Ensure they have registered first.`);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { isSuperAdmin: true },
      select: { id: true, email: true, name: true, isSuperAdmin: true },
    });
    return { ok: true, user: updated };
  }

  async revokeSuperAdmin(emailRaw: string) {
    const email = String(emailRaw || '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Email required');

    if (email === 'kuchiyaram03@gmail.com') {
      throw new BadRequestException('Cannot revoke primary seed super admin (kuchiyaram03@gmail.com)');
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException(`User with email ${email} not found`);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { isSuperAdmin: false },
      select: { id: true, email: true, name: true, isSuperAdmin: true },
    });
    return { ok: true, user: updated };
  }

  async getPlatformOverview() {
    const [totalUsers, totalWorkspaces, totalEvents, fraudEvents] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.workspace.count(),
      this.prisma.clickEvent.count(),
      this.prisma.clickEvent.count({ where: { verdict: 'FRAUD' } }),
    ]);
    return {
      totalUsers,
      totalWorkspaces,
      totalEvents,
      fraudEvents,
    };
  }
}
