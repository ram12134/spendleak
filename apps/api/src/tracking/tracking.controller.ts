import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { FraudService, CollectPayload } from '../fraud/fraud.service';
import { SNIPPET_TEMPLATE } from './snippet.template';

function clientIp(req: Request): string {
  const xf = (req.headers['x-forwarded-for'] as string) || '';
  return (xf.split(',')[0] || req.socket.remoteAddress || '').trim();
}

@Controller()
export class TrackingController {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private fraud: FraudService,
  ) {}

  /** Customer pastes: <script async src="https://api.spendleak.in/s/sl_xxx.js"></script> */
  @Get('s/:key.js')
  async snippet(@Param('key') key: string, @Res() res: Response) {
    // cached workspace lookup so this stays cheap under load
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
    if (!workspaceId) {
      const ws = await this.prisma.workspace.findUnique({ where: { trackingKey: p.k } });
      if (!ws) return res.status(404).json({ error: 'unknown key' });
      workspaceId = ws.id;
      await this.redis.set(cacheKey, workspaceId, 'EX', 600);
    }

    const ip = clientIp(req);
    // Blocked IPs are dropped at the edge — no event stored, snippet gets 204.
    if (await this.redis.sismember(`blocked:${workspaceId}`, ip)) {
      return res.status(204).send();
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
