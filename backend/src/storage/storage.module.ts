import { Module } from '@nestjs/common';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider';
import { LocalStorageProvider } from './local-storage.provider';
import { StorageService } from './storage.service';

@Module({
  providers: [LocalStorageProvider, CloudinaryStorageProvider, StorageService],
  exports: [StorageService, LocalStorageProvider, CloudinaryStorageProvider],
})
export class StorageModule {}
