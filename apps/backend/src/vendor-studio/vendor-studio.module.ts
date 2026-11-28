import { Module } from '@nestjs/common';
import { EntityModule } from '@/entities/entity.module';
import { VendorStudioController } from './vendor-studio.controller';
import { VendorStudioService } from './vendor-studio.service';

@Module({
  imports: [EntityModule],
  controllers: [VendorStudioController],
  providers: [VendorStudioService],
  exports: [VendorStudioService],
})
export class VendorStudioModule {}
