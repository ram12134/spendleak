import { Module } from '@nestjs/common';
import { TrackingController } from './tracking.controller';
import { FraudService } from '../fraud/fraud.service';

@Module({
  controllers: [TrackingController],
  providers: [FraudService],
})
export class TrackingModule {}
