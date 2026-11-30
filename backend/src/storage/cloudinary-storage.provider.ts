import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { randomUUID } from 'crypto';
import {
  DeleteAssetInput,
  StorageProvider,
  UploadGlbInput,
  UploadGlbResult,
} from './storage.types';

@Injectable()
export class CloudinaryStorageProvider implements StorageProvider {
  readonly name = 'cloudinary' as const;

  private configureClient(): { folder: string } {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary storage is configured, but CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET is missing.',
      );
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });

    const folder = (process.env.CLOUDINARY_FOLDER ?? 'gebeya/models').trim() || 'gebeya/models';
    return { folder };
  }

  async uploadGlb(input: UploadGlbInput): Promise<UploadGlbResult> {
    const { folder: defaultFolder } = this.configureClient();
    const folder = input.folder?.trim() || defaultFolder;
    const publicId = `${randomUUID()}.glb`;

    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'raw',
          folder,
          public_id: publicId,
          use_filename: false,
          unique_filename: false,
          overwrite: false,
        },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            reject(
              new BadGatewayException(
                `Cloudinary upload failed: ${error?.message ?? 'empty response'}`,
              ),
            );
            return;
          }
          resolve(uploadResult);
        },
      );

      stream.end(input.buffer);
    });

    if (!result.secure_url || !result.public_id) {
      throw new BadGatewayException(
        'Cloudinary upload succeeded without returning secure_url and public_id.',
      );
    }

    return {
      provider: 'cloudinary',
      assetUrl: result.secure_url,
      storageKey: result.public_id,
      publicId: result.public_id,
      byteLength: result.bytes ?? input.buffer.length,
    };
  }

  async deleteAsset(input: DeleteAssetInput): Promise<void> {
    this.configureClient();
    const targetPublicId = input.publicId?.trim() || input.storageKey?.trim();
    if (!targetPublicId) {
      return;
    }

    const res = (await cloudinary.uploader.destroy(targetPublicId, {
      resource_type: 'raw',
      invalidate: true,
    })) as { result?: string } | undefined;

    if (res?.result !== 'ok' && res?.result !== 'not found') {
      throw new BadGatewayException(
        `Cloudinary asset deletion failed for "${targetPublicId}": ${res?.result ?? 'unknown error'}`,
      );
    }
  }
}
