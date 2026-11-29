import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { EntityModule } from '@/entities/entity.module';
import { ActivityLogModule } from '@/log/activityLog.module';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';

@Module({
  imports: [HttpModule, EntityModule, ActivityLogModule],
  controllers: [PaymentController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
