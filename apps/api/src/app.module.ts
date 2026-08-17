import { Module, Global } from '@nestjs/common';
import { PrismaService } from './common/prisma.service';
import { RedisService } from './common/redis.service';
import { BlocklistService } from './common/blocklist.service';
import { AuthModule } from './auth/auth.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { TrackingModule } from './tracking/tracking.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { HealthController } from './health.controller';

import { SuperAdminModule } from './superadmin/superadmin.module';

@Global()
@Module({
  providers: [PrismaService, RedisService, BlocklistService],
  exports: [PrismaService, RedisService, BlocklistService],
})
export class CoreModule {}

@Module({
  imports: [CoreModule, AuthModule, WorkspacesModule, TrackingModule, AnalyticsModule, SuperAdminModule],
  controllers: [HealthController],
})
export class AppModule {}
