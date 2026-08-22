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
  gpu?: string; // WebGL renderer string
  dm?: number; // dwell time in ms if available
}

export interface ScoredEvent {
  trafficClass: 'ORGANIC' | 'PAID';
  channel: 'Google Ads' | 'Meta Ads' | 'Microsoft Ads' | 'TikTok Ads' | 'Paid Other' | 'Organic';
  clickIds: Record<string, string>;
  score: number;
  verdict: 'CLEAN' | 'SUSPICIOUS' | 'FRAUD';
  signals: Record<string, any>;
  topReason?: string;
}

const PAID_PARAMS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'li_fat_id'];
const PAID_MEDIUMS = ['cpc', 'ppc', 'paid', 'paidsocial', 'paid_social', 'display', 'cpm'];

const DATACENTER_PREFIXES = ['3.', '13.', '15.', '18.', '34.', '35.', '52.', '54.', '104.196.', '104.197.', '20.', '40.', '13.64.', '159.', '167.99.', '134.209.', '178.128.'];

@Injectable()
export class FraudService {
  constructor(private redis: RedisService) {}

  classifyTraffic(url: string, referrer?: string): {
    trafficClass: 'ORGANIC' | 'PAID';
    channel: 'Google Ads' | 'Meta Ads' | 'Microsoft Ads' | 'TikTok Ads' | 'Paid Other' | 'Organic';
    clickIds: Record<string, string>;
  } {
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
    const isPaid = PAID_PARAMS.some((p) => clickIds[p]) || PAID_MEDIUMS.includes(medium);

    let channel: 'Google Ads' | 'Meta Ads' | 'Microsoft Ads' | 'TikTok Ads' | 'Paid Other' | 'Organic' = 'Organic';
    if (clickIds['gclid'] || clickIds['gbraid'] || clickIds['wbraid'] || clickIds['utm_source']?.includes('google')) {
      channel = 'Google Ads';
    } else if (clickIds['fbclid'] || clickIds['utm_source']?.includes('facebook') || clickIds['utm_source']?.includes('instagram') || clickIds['utm_source']?.includes('meta')) {
      channel = 'Meta Ads';
    } else if (clickIds['msclkid'] || clickIds['utm_source']?.includes('bing')) {
      channel = 'Microsoft Ads';
    } else if (clickIds['ttclid'] || clickIds['utm_source']?.includes('tiktok')) {
      channel = 'TikTok Ads';
    } else if (isPaid) {
      channel = 'Paid Other';
    }

    return { trafficClass: isPaid ? 'PAID' : 'ORGANIC', channel, clickIds };
  }

  async score(workspaceId: string, ip: string, ua: string, p: CollectPayload): Promise<ScoredEvent> {
    const { trafficClass, channel, clickIds } = this.classifyTraffic(p.u, p.r);
    const signals: Record<string, any> = {};
    const reasons: string[] = [];
    let score = 0;

    // Extract flat or nested telemetry fields
    const gpuRaw = String(p.gpu || (p as any)?.g?.renderer || (p as any)?.g?.vendor || '');
    const wdRaw = Boolean(p.wd || (p as any)?.f?.wd || (p as any)?.f?.webdriver);

    // 1. WebGL Software / Headless GPU Detection (SwiftShader / llvmpipe / Mesa)
    const gpuLower = gpuRaw.toLowerCase();
    if (/swiftshader|llvmpipe|softpipe|mesa offscreen|virtualbox|vmware/.test(gpuLower)) {
      signals.virtualGpu = gpuRaw;
      score += 45;
      reasons.push(`Virtual Software GPU (${gpuRaw})`);
    }

    // 2. Automation / Headless Webdriver
    if (wdRaw) {
      signals.webdriver = true;
      score += 40;
      reasons.push('Headless Webdriver Active');
    }

    // 3. Known Bot User Agents
    const uaLower = (ua || '').toLowerCase();
    if (/headless|phantomjs|puppeteer|playwright|selenium|python-requests|curl|bot|spider|crawl/.test(uaLower)) {
      signals.botUserAgent = true;
      score += 45;
      reasons.push('Bot / Automation User-Agent');
    }

    // 4. Desktop without plugins & no touch
    if (p.pl === 0 && !p.tt && !/mobile|android|iphone/.test(uaLower)) {
      signals.noPluginsDesktop = true;
      score += 10;
      reasons.push('Headless Browser Plugin Signature');
    }

    // 5. Impossible Viewport
    if ((p.sw && p.sw < 200) || (p.sh && p.sh < 200)) {
      signals.impossibleViewport = true;
      score += 20;
      reasons.push('Impossible Screen Dimensions (<200px)');
    }

    // 6. Datacenter IP Prefix
    if (DATACENTER_PREFIXES.some((pre) => ip.startsWith(pre))) {
      signals.datacenterIp = true;
      score += 25;
      reasons.push('Datacenter / Cloud Server IP');
    }

    // 7. Rapid Click Velocity per IP (Redis Sliding Window)
    const minuteKey = `vel:m:${workspaceId}:${ip}`;
    const hourKey = `vel:h:${workspaceId}:${ip}`;
    const [perMin, perHour] = await Promise.all([
      this.redis.incr(minuteKey),
      this.redis.incr(hourKey),
    ]);
    if (perMin === 1) await this.redis.expire(minuteKey, 60);
    if (perHour === 1) await this.redis.expire(hourKey, 3600);

    if (perMin > 5) {
      signals.burstPerMinute = perMin;
      score += 30;
      reasons.push(`Burst Click Velocity (${perMin} clicks/min)`);
    } else if (perHour > 30) {
      signals.highHourlyRate = perHour;
      score += 15;
      reasons.push(`High Hourly Rate (${perHour} clicks/hr)`);
    }

    // 8. Same IP Cycling Multiple Ad Click IDs (Classic Click Farm)
    const primaryClickId = clickIds['gclid'] || clickIds['fbclid'] || clickIds['msclkid'];
    if (primaryClickId) {
      const cidKey = `cids:${workspaceId}:${ip}`;
      await this.redis.sadd(cidKey, primaryClickId);
      await this.redis.expire(cidKey, 86400);
      const distinct = await this.redis.scard(cidKey);
      if (distinct > 10) {
        signals.manyClickIdsSameIp = distinct;
        score += 30;
        reasons.push(`Click Farm ID Cycling (${distinct} click IDs)`);
      } else if (distinct > 4) {
        signals.manyClickIdsSameIp = distinct;
        score += 15;
        reasons.push(`Multiple Ad Click IDs (${distinct} IDs)`);
      }
    }

    // 9. Paid Click with No Referrer Header
    if (trafficClass === 'PAID' && !p.r) {
      signals.paidNoReferrer = true;
      score += 5;
    }

    score = Math.min(100, score);
    const verdict = score >= 70 ? 'FRAUD' : score >= 40 ? 'SUSPICIOUS' : 'CLEAN';
    const topReason = reasons[0] || (verdict === 'CLEAN' ? 'Verified Human Visitor' : 'Suspicious Telemetry');

    return { trafficClass, channel, clickIds, score, verdict, signals, topReason };
  }
}
