import { Injectable } from '@nestjs/common';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider';
import { LocalStorageProvider } from './local-storage.provider';
import {
  DeleteAssetInput,
  StorageProvider,
  StorageProviderName,
  UploadGlbInput,
  UploadGlbResult,
} from './storage.types';

export const DEFAULT_MAX_GLB_BYTES = 15 * 1024 * 1024; // 15 MB

@Injectable()
export class StorageService {
  constructor(
    private readonly localProvider: LocalStorageProvider,
    private readonly cloudinaryProvider: CloudinaryStorageProvider,
  ) {}

  getConfiguredProviderName(): StorageProviderName {
    const raw = (process.env.STORAGE_PROVIDER ?? 'local').trim().toLowerCase();
    return raw === 'cloudinary' ? 'cloudinary' : 'local';
  }

  getMaxGlbBytes(): number {
    const raw = process.env.UPLOAD_MAX_GLB_BYTES;
    if (raw) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return DEFAULT_MAX_GLB_BYTES;
  }

  private resolveProvider(name: StorageProviderName): StorageProvider {
    return name === 'cloudinary' ? this.cloudinaryProvider : this.localProvider;
  }

  async uploadGlb(input: UploadGlbInput): Promise<UploadGlbResult> {
    const provider = this.resolveProvider(this.getConfiguredProviderName());
    return provider.uploadGlb(input);
  }

  async deleteAsset(input: DeleteAssetInput): Promise<void> {
    const targetProvider: StorageProviderName =
      input.provider === 'cloudinary' || input.provider === 'local'
        ? input.provider
        : input.publicId
          ? 'cloudinary'
          : 'local';

    const provider = this.resolveProvider(targetProvider);
    await provider.deleteAsset(input);
  }
}
