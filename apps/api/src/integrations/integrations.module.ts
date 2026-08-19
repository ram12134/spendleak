import { Module } from '@nestjs/common';
import { GoogleAdsService } from './google-ads.service';
import { MetaCapiService } from './meta-capi.service';
import { IntegrationsController } from './integrations.controller';
import { PrismaService } from '../common/prisma.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [IntegrationsController],
  providers: [GoogleAdsService, MetaCapiService, PrismaService],
  exports: [GoogleAdsService, MetaCapiService],
})
export class IntegrationsModule {}
