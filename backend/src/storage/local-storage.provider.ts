import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  DeleteAssetInput,
  StorageProvider,
  UploadGlbInput,
  UploadGlbResult,
} from './storage.types';

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local' as const;

  private getUploadsBase(): string {
    return path.resolve(
      process.env.UPLOADS_DIR ?? path.join(process.cwd(), 'uploads'),
    );
  }

  async uploadGlb(input: UploadGlbInput): Promise<UploadGlbResult> {
    const uploadsBase = this.getUploadsBase();
    const safeName = `${randomUUID()}.glb`;
    const modelsDir = path.join(uploadsBase, 'models');
    fs.mkdirSync(modelsDir, { recursive: true });
    fs.writeFileSync(path.join(modelsDir, safeName), input.buffer);

    return {
      provider: 'local',
      assetUrl: `/uploads/models/${safeName}`,
      storageKey: `models/${safeName}`,
      publicId: null,
      byteLength: input.buffer.length,
    };
  }

  async deleteAsset(input: DeleteAssetInput): Promise<void> {
    const uploadsBase = this.getUploadsBase();
    const relativeStoragePath = input.storageKey
      ? input.storageKey
      : input.assetUrl?.startsWith('/uploads/')
        ? input.assetUrl.slice('/uploads/'.length)
        : null;

    if (!relativeStoragePath) {
      return;
    }

    const resolvedFile = path.resolve(uploadsBase, relativeStoragePath);
    if (
      resolvedFile.startsWith(uploadsBase + path.sep) &&
      fs.existsSync(resolvedFile)
    ) {
      fs.unlinkSync(resolvedFile);
    }
  }
}
