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

    const ipList = rows.map((r) => r.ip);
    const latestEvents = ipList.length
      ? await this.prisma.clickEvent.findMany({
          where: { workspaceId, ip: { in: ipList } },
          orderBy: { createdAt: 'desc' },
          distinct: ['ip'],
          select: { ip: true, signals: true, clickIds: true, userAgent: true, url: true, interacted: true },
        })
      : [];

    const eventByIp = new Map(latestEvents.map((e) => [normalizeIp(e.ip) || e.ip, e]));

    return rows.map((r) => {
      const normIp = normalizeIp(r.ip) || r.ip;
      const latest = eventByIp.get(normIp);
      const signals = (latest?.signals as any) || {};
      const clickIds = (latest?.clickIds as any) || {};

      let reason = 'Abnormal Click Velocity';
      if (signals.virtualGpu) reason = `Virtual Software GPU (${signals.virtualGpu})`;
      else if (signals.webdriver) reason = 'Headless Webdriver Active';
      else if (signals.botUserAgent) reason = 'Bot Automation User-Agent';
      else if (signals.manyClickIdsSameIp) reason = `Click Farm (${signals.manyClickIdsSameIp} Ad IDs)`;
      else if (signals.datacenterIp) reason = 'Datacenter / Cloud Server IP';
      else if (signals.burstPerMinute) reason = `Burst Velocity (${signals.burstPerMinute}/min)`;

      let channel = 'Organic';
      if (clickIds.gclid || clickIds.gbraid || clickIds.wbraid) channel = 'Google Ads';
      else if (clickIds.fbclid) channel = 'Meta Ads';
      else if (clickIds.msclkid) channel = 'Microsoft Ads';
      else if (clickIds.ttclid) channel = 'TikTok Ads';
      else if (clickIds.utm_medium) channel = 'Paid Other';

      return {
        ip: normIp,
        events: Number(r.events),
        fraudEvents: Number(r.fraud),
        avgScore: Math.round(r.avgscore),
        lastSeen: r.lastseen,
        blocked: blockedSet.has(normIp),
        reason,
        channel,
        signals,
        clickIds,
        userAgent: latest?.userAgent || '',
        interacted: latest?.interacted ?? false,
      };
    });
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
