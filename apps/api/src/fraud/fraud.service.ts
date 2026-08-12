import { Injectable } from '@nestjs/common';
import { RedisService } from '../common/redis.service';

export interface CollectPayload {
  k: string; // tracking key
  u: string; // page url
  r?: string; // referrer
  fp?: string; // client fingerprint hash
  tz?: string; // Intl timezone
  lang?: string;
  sw?: number; // screen width
  sh?: number; // screen height
  wd?: boolean; // navigator.webdriver
  pl?: number; // plugin count
  hc?: number; // hardwareConcurrency
  tt?: boolean; // touch support
}

export interface ScoredEvent {
  trafficClass: 'ORGANIC' | 'PAID';
  clickIds: Record<string, string>;
  score: number;
  verdict: 'CLEAN' | 'SUSPICIOUS' | 'FRAUD';
  signals: Record<string, any>;
}

const PAID_PARAMS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'li_fat_id'];
const PAID_MEDIUMS = ['cpc', 'ppc', 'paid', 'paidsocial', 'paid_social', 'display', 'cpm'];

// Cheap datacenter/cloud heuristic for the MVP. Swap for MaxMind/IPinfo ASN
// lookup in production.
const DATACENTER_PREFIXES = ['3.', '13.', '15.', '18.', '34.', '35.', '52.', '54.', '104.196.', '104.197.', '20.', '40.', '13.64.', '159.', '167.99.', '134.209.', '178.128.'];

@Injectable()
export class FraudService {
  constructor(private redis: RedisService) {}

  classifyTraffic(url: string, referrer?: string): { trafficClass: 'ORGANIC' | 'PAID'; clickIds: Record<string, string> } {
    const clickIds: Record<string, string> = {};
    try {
      const parsed = new URL(url);
      for (const p of PAID_PARAMS) {
        const v = parsed.searchParams.get(p);
        if (v) clickIds[p] = v;
      }
      for (const [k, v] of parsed.searchParams.entries()) {
        if (k.startsWith('utm_')) clickIds[k] = v;
      }
    } catch {
      /* unparseable url -> treat as organic */
    }
    const medium = (clickIds['utm_medium'] || '').toLowerCase();
    const isPaid =
      PAID_PARAMS.some((p) => clickIds[p]) || PAID_MEDIUMS.includes(medium);
    return { trafficClass: isPaid ? 'PAID' : 'ORGANIC', clickIds };
  }

  /**
   * Score 0–100. >=70 FRAUD, 40–69 SUSPICIOUS, else CLEAN.
   * Signals mix client-side (snippet) and server-side (velocity, IP class).
   */
  async score(workspaceId: string, ip: string, ua: string, p: CollectPayload): Promise<ScoredEvent> {
    const { trafficClass, clickIds } = this.classifyTraffic(p.u, p.r);
    const signals: Record<string, any> = {};
    let score = 0;

    // -- automation / headless signals from the snippet
    if (p.wd) { signals.webdriver = true; score += 40; }
    const uaLower = (ua || '').toLowerCase();
    if (/headless|phantomjs|puppeteer|playwright|selenium|python-requests|curl|bot|spider|crawl/.test(uaLower)) {
      signals.botUserAgent = true; score += 45;
    }
    if (p.pl === 0 && !p.tt && !/mobile|android|iphone/.test(uaLower)) {
      signals.noPluginsDesktop = true; score += 10;
    }
    if ((p.sw && p.sw < 200) || (p.sh && p.sh < 200)) {
      signals.impossibleViewport = true; score += 20;
    }

    // -- geo/environment consistency
    if (p.tz && p.lang) {
      const indiaTz = p.tz === 'Asia/Kolkata' || p.tz === 'Asia/Calcutta';
      const indiaLang = /(^|,)(en-in|hi|ta|te|kn|mr|bn)/i.test(p.lang);
      if (!indiaTz && indiaLang) { signals.tzLangMismatch = true; score += 8; }
    }

    // -- datacenter IP
    if (DATACENTER_PREFIXES.some((pre) => ip.startsWith(pre))) {
      signals.datacenterIp = true; score += 25;
    }

    // -- click velocity per IP (Redis sliding counters)
    const minuteKey = `vel:m:${workspaceId}:${ip}`;
    const hourKey = `vel:h:${workspaceId}:${ip}`;
    const [perMin, perHour] = await Promise.all([
      this.redis.incr(minuteKey),
      this.redis.incr(hourKey),
    ]);
    if (perMin === 1) await this.redis.expire(minuteKey, 60);
    if (perHour === 1) await this.redis.expire(hourKey, 3600);
    if (perMin > 5) { signals.burstPerMinute = perMin; score += 30; }
    else if (perHour > 30) { signals.highHourlyRate = perHour; score += 15; }

    // -- same IP cycling through many distinct paid click IDs (classic click farm)
    const primaryClickId = clickIds['gclid'] || clickIds['fbclid'] || clickIds['msclkid'];
    if (primaryClickId) {
      const cidKey = `cids:${workspaceId}:${ip}`;
      await this.redis.sadd(cidKey, primaryClickId);
      await this.redis.expire(cidKey, 86400);
      const distinct = await this.redis.scard(cidKey);
      if (distinct > 10) { signals.manyClickIdsSameIp = distinct; score += 30; }
      else if (distinct > 4) { signals.manyClickIdsSameIp = distinct; score += 15; }
    }

    // -- paid click with no referrer at all is mildly suspicious (direct-load of a tagged URL)
    if (trafficClass === 'PAID' && !p.r) { signals.paidNoReferrer = true; score += 5; }

    score = Math.min(100, score);
    const verdict = score >= 70 ? 'FRAUD' : score >= 40 ? 'SUSPICIOUS' : 'CLEAN';
    return { trafficClass, clickIds, score, verdict, signals };
  }
}
