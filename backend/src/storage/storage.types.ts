export type StorageProviderName = 'local' | 'cloudinary';

export interface UploadGlbInput {
  buffer: Buffer;
  originalname: string;
  folder?: string;
}

export interface UploadGlbResult {
  provider: StorageProviderName;
  assetUrl: string;
  storageKey: string | null;
  publicId: string | null;
  byteLength: number;
}

export interface DeleteAssetInput {
  provider?: StorageProviderName | null;
  storageKey?: string | null;
  publicId?: string | null;
  assetUrl?: string | null;
}

export interface StorageProvider {
  readonly name: StorageProviderName;
  uploadGlb(input: UploadGlbInput): Promise<UploadGlbResult>;
  deleteAsset(input: DeleteAssetInput): Promise<void>;
}
