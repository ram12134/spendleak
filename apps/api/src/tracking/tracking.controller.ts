import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { BlocklistService } from '../common/blocklist.service';
import { normalizeIp } from '../common/ip';
import { FraudService, CollectPayload } from '../fraud/fraud.service';
import { GoogleAdsService } from '../integrations/google-ads.service';
import { MetaCapiService } from '../integrations/meta-capi.service';
import { SNIPPET_TEMPLATE } from './snippet.template';

function clientIp(req: Request): string {
  return normalizeIp(req.ip || req.socket.remoteAddress || '');
}

@Controller()
export class TrackingController {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private fraud: FraudService,
    private blocklist: BlocklistService,
    private googleAds: GoogleAdsService,
    private metaCapi: MetaCapiService,
  ) {}

  /** Customer pastes: <script async src="https://api.spendleak.in/s/sl_xxx.js"></script> */
  @Get('s/:key.js')
  async snippet(@Param('key') key: string, @Res() res: Response) {
    const cacheKey = `wsbykey:${key}`;
    let workspaceId = await this.redis.get(cacheKey);
    if (!workspaceId) {
      const ws = await this.prisma.workspace.findUnique({ where: { trackingKey: key } });
      if (!ws) return res.status(404).type('text/plain').send('// unknown key');
      workspaceId = ws.id;
      await this.redis.set(cacheKey, workspaceId, 'EX', 600);
    }
    const origin = process.env.PUBLIC_API_ORIGIN || `http://localhost:${process.env.PORT || 4000}`;
    const js = SNIPPET_TEMPLATE.replace('__TRACKING_KEY__', key).replace('__API_ORIGIN__', origin);
    res.type('application/javascript').setHeader('Cache-Control', 'public, max-age=3600').send(js);
  }

  @Post('v1/collect')
  @HttpCode(200)
  async collect(@Body() p: CollectPayload, @Req() req: Request, @Res() res: Response) {
    if (!p?.k || !p?.u) return res.status(400).json({ error: 'bad payload' });
    const cacheKey = `wsbykey:${p.k}`;
    let workspaceId = await this.redis.get(cacheKey);
    let wsMeta: { id: string; autoBlockEnabled: boolean; autoBlockThreshold: number } | null = null;

    if (!workspaceId) {
      const ws = await this.prisma.workspace.findUnique({
        where: { trackingKey: p.k },
        select: { id: true, autoBlockEnabled: true, autoBlockThreshold: true },
      });
      if (!ws) return res.status(404).json({ error: 'unknown key' });
      workspaceId = ws.id;
      wsMeta = ws;
      await this.redis.set(cacheKey, workspaceId, 'EX', 600);
    }

    const ip = clientIp(req);

    // Drop blocked IPs — Postgres is source of truth (Redis is cache).
    if (await this.blocklist.isBlocked(workspaceId, ip)) {
      return res.status(204).json({ blocked: true });
    }

    const ua = (req.headers['user-agent'] as string) || '';
    const scored = await this.fraud.score(workspaceId, ip, ua, p);

    const event = await this.prisma.clickEvent.create({
      data: {
        workspaceId,
        ip,
        userAgent: ua.slice(0, 500),
        url: p.u.slice(0, 2000),
        referrer: p.r?.slice(0, 2000),
        clickIds: scored.clickIds,
        trafficClass: scored.trafficClass,
        fingerprint: p.fp,
        signals: scored.signals,
        score: scored.score,
        verdict: scored.verdict,
      },
    });

    // Real-Time Auto-Pilot Defense Trigger
    if (!wsMeta) {
      wsMeta = await this.prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { id: true, autoBlockEnabled: true, autoBlockThreshold: true },
      });
    }

    const autoBlockThreshold = wsMeta?.autoBlockThreshold ?? 75;
    const shouldAutoBlock = (wsMeta?.autoBlockEnabled ?? true) && (scored.score >= autoBlockThreshold || scored.verdict === 'FRAUD');

    if (shouldAutoBlock && ip) {
      // 1. Ingestion-level Block in Postgres & Redis
      void this.prisma.blockedIp.upsert({
        where: { workspaceId_ip: { workspaceId, ip } },
        create: { workspaceId, ip, reason: `Auto-Pilot: ${scored.topReason || 'Fraud Score >= 75'}`, blockedBy: 'SYSTEM_AUTOPILOT' },
        update: { reason: `Auto-Pilot: ${scored.topReason || 'Fraud Score >= 75'}` },
      }).then(() => this.blocklist.block(workspaceId, ip)).catch(() => {});

      // 2. Google Ads API Automated Campaign IP Exclusion
      void this.googleAds.excludeIp(workspaceId, ip, scored.topReason).catch(() => {});

      // 3. Meta Conversions API (CAPI) Lead Disavowal
      if (scored.clickIds?.fbclid) {
        void this.metaCapi.reportFraudClick(workspaceId, {
          ip,
          userAgent: ua,
          url: p.u,
          fbclid: scored.clickIds.fbclid,
          score: scored.score,
          reason: scored.topReason,
        }).catch(() => {});
      }
    }

    return res.json({ id: event.id });
  }

  /** Human-interaction beacon — flips interacted=true, softens the score. */
  @Post('v1/interact')
  @HttpCode(204)
  async interact(@Body() b: { k: string; id?: string; fp?: string }, @Res() res: Response) {
    if (b?.id) {
      await this.prisma.clickEvent.updateMany({
        where: { id: b.id },
        data: { interacted: true },
      });
    }
    return res.send();
  }
}
