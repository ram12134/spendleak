import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';
import { normalizeIp } from './ip';

@Injectable()
export class BlocklistService implements OnModuleInit {
  private readonly logger = new Logger(BlocklistService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async onModuleInit() {
    // Rebuild Redis sets from Postgres so blocks survive Redis restarts.
    try {
      const rows = await this.prisma.blockedIp.findMany({ select: { workspaceId: true, ip: true } });
      const byWs = new Map<string, string[]>();
      for (const r of rows) {
        const ip = normalizeIp(r.ip);
        if (!ip) continue;
        const list = byWs.get(r.workspaceId) || [];
        list.push(ip);
        byWs.set(r.workspaceId, list);
      }
      for (const [workspaceId, ips] of byWs) {
        const key = this.key(workspaceId);
        if (ips.length) await this.redis.sadd(key, ...ips);
      }
      this.logger.log(`Synced ${rows.length} blocked IPs into Redis`);
    } catch (err) {
      this.logger.warn(`Blocklist Redis sync skipped: ${(err as Error).message}`);
    }
  }

  private key(workspaceId: string) {
    return `blocked:${workspaceId}`;
  }

  async block(workspaceId: string, ipRaw: string) {
    const ip = normalizeIp(ipRaw);
    if (!ip) return;
    await this.redis.sadd(this.key(workspaceId), ip);
  }

  async unblock(workspaceId: string, ipRaw: string) {
    const ip = normalizeIp(ipRaw);
    if (!ip) return;
    await this.redis.srem(this.key(workspaceId), ip);
  }

  /**
   * Source of truth = Postgres. Redis is a fast cache.
   * If Redis misses (restart / desync), fall back to DB and re-warm the set.
   */
  async isBlocked(workspaceId: string, ipRaw: string): Promise<boolean> {
    const ip = normalizeIp(ipRaw);
    if (!ip) return false;

    try {
      if (await this.redis.sismember(this.key(workspaceId), ip)) return true;
    } catch {
      // fall through to Postgres
    }

    const row = await this.prisma.blockedIp.findFirst({
      where: {
        workspaceId,
        // Match both normalized and legacy IPv6-mapped forms
        OR: [{ ip }, { ip: `::ffff:${ip}` }],
      },
      select: { id: true },
    });
    if (row) {
      try {
        await this.redis.sadd(this.key(workspaceId), ip);
      } catch {
        /* ignore cache warm failure */
      }
      return true;
    }
    return false;
  }
}

