import { Module } from '@nestjs/common';
import { TrackingController } from './tracking.controller';
import { FraudService } from '../fraud/fraud.service';
import { IntegrationsModule } from '../integrations/integrations.module';

@Module({
  imports: [IntegrationsModule],
  controllers: [TrackingController],
  providers: [FraudService],
})
export class TrackingModule {}
