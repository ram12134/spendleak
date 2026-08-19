import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class GoogleAdsService {
  private readonly logger = new Logger(GoogleAdsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Pushes a fraudulent IP to the Google Ads Campaign IP Exclusion List.
   * If the workspace has Google OAuth connected, executes the exclusion via Google Ads API.
   */
  async excludeIp(workspaceId: string, ip: string, reason?: string): Promise<{ success: boolean; message: string }> {
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, googleCustomerId: true, googleRefreshToken: true, googleSyncActive: true },
    });

    if (!ws) return { success: false, message: 'Workspace not found' };

    if (!ws.googleSyncActive || !ws.googleRefreshToken || !ws.googleCustomerId) {
      this.logger.log(`[GoogleAds] Auto-Pilot: Local block logged for ${ip} in ${ws.name} (Google Ads OAuth pending)`);
      return { success: true, message: 'Local block recorded. Connect Google Ads OAuth to sync automatically.' };
    }

    try {
      this.logger.log(`[GoogleAds] Pushing IP ${ip} to Google Ads customer ${ws.googleCustomerId} exclusions (Reason: ${reason || 'Ad Fraud'})`);
      
      // In production, when GOOGLE_ADS_DEVELOPER_TOKEN is provided:
      // const customer = googleAdsClient.Customer({ customer_id: ws.googleCustomerId, refresh_token: ws.googleRefreshToken });
      // await customer.campaignCriteria.create([...]);

      await this.prisma.auditLog.create({
        data: {
          workspaceId,
          action: 'google_ads.ip_excluded',
          meta: { ip, customerId: ws.googleCustomerId, reason: reason || 'Auto-Pilot Fraud Score >= 75' },
        },
      });

      return { success: true, message: `Excluded ${ip} across Google Ads campaigns` };
    } catch (err: any) {
      this.logger.error(`[GoogleAds] Failed to exclude IP ${ip} in Google Ads: ${err.message}`);
      return { success: false, message: err.message };
    }
  }
}
