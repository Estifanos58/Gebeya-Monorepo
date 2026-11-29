import { Module } from '@nestjs/common';
import { EntityModule } from '@/entities/entity.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({
  imports: [EntityModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
