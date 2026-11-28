import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityModule } from '@/entities/entity.module';
import { ActivityLogModule } from '@/log/activityLog.module';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';

@Module({
  imports: [EntityModule, CqrsModule, ActivityLogModule],
  controllers: [OrderController],
  providers: [OrderService],
  exports: [OrderService],
})
export class OrderModule {}
