import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { EntityModule } from '@/entities/entity.module';
import { StorageModule } from '@/storage/storage.module';
import { DEFAULT_MAX_GLB_BYTES } from '@/storage/storage.service';
import { VendorStudioController } from './vendor-studio.controller';
import { VendorStudioService } from './vendor-studio.service';

@Module({
  imports: [
    EntityModule,
    StorageModule,
    MulterModule.registerAsync({
      useFactory: () => {
        const parsed = Number.parseInt(
          process.env.UPLOAD_MAX_GLB_BYTES ?? String(DEFAULT_MAX_GLB_BYTES),
          10,
        );
        const fileSize =
          Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_GLB_BYTES;
        return { limits: { fileSize } };
      },
    }),
  ],
  controllers: [VendorStudioController],
  providers: [VendorStudioService],
  exports: [VendorStudioService],
})
export class VendorStudioModule {}
