import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Reports a fraudulent click to Meta Conversions API (CAPI) to invalidate the lead profile
   * and protect Lookalike audience optimization.
   */
  async reportFraudClick(workspaceId: string, eventData: {
    ip: string;
    userAgent: string;
    url: string;
    fbclid?: string;
    score: number;
    reason?: string;
  }): Promise<{ success: boolean; message: string }> {
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, metaPixelId: true, metaAccessToken: true, metaSyncActive: true },
    });

    if (!ws) return { success: false, message: 'Workspace not found' };

    if (!ws.metaSyncActive || !ws.metaPixelId || !ws.metaAccessToken) {
      this.logger.log(`[MetaCAPI] Auto-Pilot: Local fraud click logged for ${eventData.ip} (Meta CAPI pending credentials)`);
      return { success: true, message: 'Local fraud recorded. Configure Meta Pixel credentials to disavow via CAPI.' };
    }

    try {
      this.logger.log(`[MetaCAPI] Dispatching fraud disavowal event to Pixel ${ws.metaPixelId} for IP ${eventData.ip}`);

      const payload = {
        data: [
          {
            event_name: 'FraudulentClick',
            event_time: Math.floor(Date.now() / 1000),
            action_source: 'website',
            event_source_url: eventData.url,
            user_data: {
              client_ip_address: eventData.ip,
              client_user_agent: eventData.userAgent,
              fbc: eventData.fbclid ? `fb.1.${Date.now()}.${eventData.fbclid}` : undefined,
            },
            custom_data: {
              fraud_score: eventData.score,
              detection_reason: eventData.reason || 'Bot Automation Detected',
              lead_quality: 'invalid',
            },
          },
        ],
      };

      const res = await fetch(`https://graph.facebook.com/v19.0/${ws.metaPixelId}/events?access_token=${encodeURIComponent(ws.metaAccessToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message || `HTTP ${res.status}`);
      }

      await this.prisma.auditLog.create({
        data: {
          workspaceId,
          action: 'meta.capi_disavowed',
          meta: { ip: eventData.ip, fbclid: eventData.fbclid, score: eventData.score },
        },
      });

      return { success: true, message: `Disavowed click on Meta CAPI (Pixel: ${ws.metaPixelId})` };
    } catch (err: any) {
      this.logger.error(`[MetaCAPI] Failed to report fraud click to Meta: ${err.message}`);
      return { success: false, message: err.message };
    }
  }
}
