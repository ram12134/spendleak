import { Module } from '@nestjs/common';
import { GoogleAdsService } from './google-ads.service';
import { MetaCapiService } from './meta-capi.service';
import { PrismaService } from '../common/prisma.service';

@Module({
  providers: [GoogleAdsService, MetaCapiService, PrismaService],
  exports: [GoogleAdsService, MetaCapiService],
})
export class IntegrationsModule {}
