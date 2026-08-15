import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard, WorkspaceGuard, RequirePermissions } from '../auth/guards';
import { normalizeIp } from '../common/ip';

@Controller('workspaces/:workspaceId/analytics')
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@RequirePermissions('analytics.read')
export class AnalyticsController {
  constructor(private prisma: PrismaService) {}

  /**
   * The headline dashboard payload:
   * - organic users (clean organic traffic)
   * - paid users, split into verified-paid (real humans you paid for)
   *   and fraud-paid (the leak)
   * - estimated ₹ leaked = fraud paid clicks × workspace estCpcInr
   */
  @Get('overview')
  async overview(@Param('workspaceId') workspaceId: string, @Query('days') days = '7') {
    const since = new Date(Date.now() - Number(days) * 86400_000);
    const ws = await this.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });

    const groups = await this.prisma.clickEvent.groupBy({
      by: ['trafficClass', 'verdict'],
      where: { workspaceId, createdAt: { gte: since } },
      _count: { _all: true },
    });
    const count = (tc: string, v?: string) =>
      groups
        .filter((g) => g.trafficClass === tc && (!v || g.verdict === v))
        .reduce((a, g) => a + g._count._all, 0);

    const paidTotal = count('PAID');
    const paidFraud = count('PAID', 'FRAUD');
    const paidSuspicious = count('PAID', 'SUSPICIOUS');
    const paidVerified = count('PAID', 'CLEAN');
    const organicTotal = count('ORGANIC');
    const organicClean = count('ORGANIC', 'CLEAN');

    return {
      windowDays: Number(days),
      organic: { total: organicTotal, verified: organicClean, flagged: organicTotal - organicClean },
      paid: { total: paidTotal, verified: paidVerified, suspicious: paidSuspicious, fraud: paidFraud },
      leak: {
        fraudClicks: paidFraud,
        estCpcInr: ws.estCpcInr,
        estLossInr: Math.round(paidFraud * ws.estCpcInr),
        leakRatePct: paidTotal ? Math.round((paidFraud / paidTotal) * 1000) / 10 : 0,
      },
    };
  }

  /** Daily buckets for the trend chart. */
  @Get('timeseries')
  async timeseries(@Param('workspaceId') workspaceId: string, @Query('days') days = '14') {
    const since = new Date(Date.now() - Number(days) * 86400_000);
    const rows = await this.prisma.$queryRaw<
      { day: Date; trafficclass: string; verdict: string; n: bigint }[]
    >`SELECT date_trunc('day', "createdAt") AS day, "trafficClass" AS trafficclass, "verdict", count(*) AS n
      FROM "ClickEvent" WHERE "workspaceId" = ${workspaceId} AND "createdAt" >= ${since}
      GROUP BY 1, 2, 3 ORDER BY 1`;
    return rows.map((r) => ({
      day: r.day,
      trafficClass: r.trafficclass,
      verdict: r.verdict,
      count: Number(r.n),
    }));
  }

  /** "These IPs are causing the leak" table, ranked by fraud volume. */
  @Get('offending-ips')
  async offendingIps(@Param('workspaceId') workspaceId: string, @Query('days') days = '7') {
    const since = new Date(Date.now() - Number(days) * 86400_000);
    const rows = await this.prisma.$queryRaw<
      { ip: string; events: bigint; fraud: bigint; avgscore: number; lastseen: Date }[]
    >`SELECT ip,
             count(*) AS events,
             count(*) FILTER (WHERE verdict = 'FRAUD') AS fraud,
             avg(score)::float AS avgscore,
             max("createdAt") AS lastseen
      FROM "ClickEvent"
      WHERE "workspaceId" = ${workspaceId} AND "createdAt" >= ${since}
      GROUP BY ip
      HAVING count(*) FILTER (WHERE verdict = 'FRAUD') > 0 OR avg(score) >= 40
      ORDER BY fraud DESC, avgscore DESC
      LIMIT 50`;
    const blocked = await this.prisma.blockedIp.findMany({ where: { workspaceId } });
    const blockedSet = new Set(blocked.map((b) => normalizeIp(b.ip)));
    return rows.map((r) => ({
      ip: normalizeIp(r.ip) || r.ip,
      events: Number(r.events),
      fraudEvents: Number(r.fraud),
      avgScore: Math.round(r.avgscore),
      lastSeen: r.lastseen,
      blocked: blockedSet.has(normalizeIp(r.ip)),
    }));
  }

  /** Recent raw events for the live feed. */
  @Get('events')
  async events(@Param('workspaceId') workspaceId: string, @Query('limit') limit = '50') {
    return this.prisma.clickEvent.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit), 200),
      select: {
        id: true, ip: true, url: true, referrer: true, trafficClass: true,
        verdict: true, score: true, signals: true, interacted: true, createdAt: true,
      },
    });
  }
}
