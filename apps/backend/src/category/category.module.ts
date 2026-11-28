import { Module } from '@nestjs/common';
import { EntityModule } from '@/entities/entity.module';
import { CategoryController } from './category.controller';

@Module({
  imports: [EntityModule],
  controllers: [CategoryController],
})
export class CategoryModule {}
