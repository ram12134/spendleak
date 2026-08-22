import { Controller, Get, Post, Query, Body, Req, Res, UseGuards, BadRequestException } from '@nestjs/common';
import { Response, Request } from 'express';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard, WorkspaceGuard, RequirePermissions } from '../auth/guards';
import { GoogleAdsService } from './google-ads.service';
import { MetaCapiService } from './meta-capi.service';

@Controller('integrations')
export class IntegrationsController {
  constructor(
    private prisma: PrismaService,
    private googleAds: GoogleAdsService,
    private metaCapi: MetaCapiService,
  ) {}

  /**
   * Generates the Google OAuth2 consent URL for the advertiser to link their Google Ads account.
   */
  @Get('google-ads/auth-url')
  @UseGuards(JwtAuthGuard)
  getGoogleAuthUrl(@Query('workspaceId') workspaceId: string) {
    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    if (!clientId) {
      throw new BadRequestException('GOOGLE_ADS_CLIENT_ID is not configured in server environment');
    }

    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI || `${process.env.PUBLIC_API_ORIGIN || 'https://www.spendleak.in'}/integrations/google-ads/callback`;
    const scope = encodeURIComponent('https://www.googleapis.com/auth/adwords');
    const state = encodeURIComponent(workspaceId);

    const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&access_type=offline&prompt=consent&state=${state}`;

    return { url };
  }

  /**
   * Google OAuth2 callback endpoint: exchanges auth code for refresh_token and saves to Workspace.
   */
  @Get('google-ads/callback')
  async handleGoogleCallback(
    @Query('code') code: string,
    @Query('state') workspaceId: string,
    @Res() res: Response,
  ) {
    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI || `${process.env.PUBLIC_API_ORIGIN || 'https://www.spendleak.in'}/integrations/google-ads/callback`;
    const origin = process.env.PUBLIC_API_ORIGIN || 'https://www.spendleak.in';

    if (!code || !workspaceId || !clientId || !clientSecret) {
      return res.redirect(`${origin}/?tab=shield&error=google_oauth_failed`);
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.refresh_token) {
        throw new Error(tokenData.error_description || 'Failed to exchange Google OAuth code');
      }

      await this.prisma.workspace.update({
        where: { id: workspaceId },
        data: {
          googleRefreshToken: tokenData.refresh_token,
          googleSyncActive: true,
        },
      });

      return res.redirect(`${origin}/?tab=shield&google_connected=true`);
    } catch (err: any) {
      return res.redirect(`${origin}/?tab=shield&error=${encodeURIComponent(err.message)}`);
    }
  }

  /**
   * Updates Google Ads Customer ID and settings.
   */
  @Post('google-ads/config')
  @UseGuards(JwtAuthGuard, WorkspaceGuard)
  @RequirePermissions('workspace.manage')
  async updateGoogleConfig(
    @Body() body: { workspaceId: string; customerId: string; syncActive?: boolean },
  ) {
    const cleanedId = body.customerId.replace(/[^0-9]/g, '');
    const ws = await this.prisma.workspace.update({
      where: { id: body.workspaceId },
      data: {
        googleCustomerId: cleanedId || null,
        googleSyncActive: body.syncActive ?? true,
      },
    });
    return { ok: true, googleCustomerId: ws.googleCustomerId, googleSyncActive: ws.googleSyncActive };
  }

  /**
   * Updates Meta CAPI Pixel ID and Access Token.
   */
  @Post('meta/config')
  @UseGuards(JwtAuthGuard, WorkspaceGuard)
  @RequirePermissions('workspace.manage')
  async updateMetaConfig(
    @Body() body: { workspaceId: string; pixelId: string; accessToken: string; syncActive?: boolean },
  ) {
    const ws = await this.prisma.workspace.update({
      where: { id: body.workspaceId },
      data: {
        metaPixelId: body.pixelId?.trim() || null,
        metaAccessToken: body.accessToken?.trim() || null,
        metaSyncActive: body.syncActive ?? true,
      },
    });
    return { ok: true, metaPixelId: ws.metaPixelId, metaSyncActive: ws.metaSyncActive };
  }

  /**
   * Tests and validates Meta Pixel ID and Access Token against Meta Graph API.
   */
  @Post('meta/test-connection')
  @UseGuards(JwtAuthGuard, WorkspaceGuard)
  @RequirePermissions('workspace.manage')
  async testMetaConnection(
    @Body() body: { workspaceId: string; pixelId: string; accessToken: string },
  ) {
    if (!body.pixelId?.trim() || !body.accessToken?.trim()) {
      throw new BadRequestException('Meta Pixel ID and Access Token are required');
    }
    try {
      const res = await fetch(`https://graph.facebook.com/v19.0/${body.pixelId.trim()}?access_token=${encodeURIComponent(body.accessToken.trim())}`);
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error?.message || `Meta Graph API error (${res.status})`);
      }
      await this.prisma.workspace.update({
        where: { id: body.workspaceId },
        data: {
          metaPixelId: body.pixelId.trim(),
          metaAccessToken: body.accessToken.trim(),
          metaSyncActive: true,
        },
      });
      return { ok: true, name: data.name || 'Verified Pixel', id: data.id };
    } catch (err: any) {
      throw new BadRequestException(`Meta CAPI Verification Failed: ${err.message}`);
    }
  }
}
