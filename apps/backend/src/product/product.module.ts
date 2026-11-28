import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityModule } from '@/entities/entity.module';
import { ActivityLogModule } from '@/log/activityLog.module';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';

@Module({
  imports: [EntityModule, CqrsModule, ActivityLogModule],
  controllers: [ProductController],
  providers: [ProductService],
  exports: [ProductService],
})
export class ProductModule {}
