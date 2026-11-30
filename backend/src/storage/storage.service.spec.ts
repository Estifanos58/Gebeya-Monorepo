import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider';
import { LocalStorageProvider } from './local-storage.provider';
import { DEFAULT_MAX_GLB_BYTES, StorageService } from './storage.service';

describe('StorageService & Providers', () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gebeya-storage-test-'));
    process.env.UPLOADS_DIR = tmpDir;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    jest.restoreAllMocks();
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe('LocalStorageProvider', () => {
    it('writes a GLB buffer to disk and deletes it safely', async () => {
      const provider = new LocalStorageProvider();
      const buf = Buffer.from('glTF-test-payload');
      const uploaded = await provider.uploadGlb({
        buffer: buf,
        originalname: 'amphora.glb',
      });

      expect(uploaded.provider).toBe('local');
      expect(uploaded.assetUrl).toMatch(/^\/uploads\/models\/.+\.glb$/);
      expect(uploaded.storageKey).toMatch(/^models\/.+\.glb$/);
      expect(uploaded.publicId).toBeNull();
      expect(uploaded.byteLength).toBe(buf.length);

      const filePath = path.join(tmpDir, uploaded.storageKey!);
      expect(fs.existsSync(filePath)).toBe(true);

      await provider.deleteAsset({
        provider: 'local',
        storageKey: uploaded.storageKey,
        assetUrl: uploaded.assetUrl,
      });
      expect(fs.existsSync(filePath)).toBe(false);
    });

    it('ignores path traversal keys on deleteAsset', async () => {
      const provider = new LocalStorageProvider();
      await expect(
        provider.deleteAsset({
          provider: 'local',
          storageKey: '../../outside.glb',
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('CloudinaryStorageProvider', () => {
    it('throws ServiceUnavailableException when credentials are missing', async () => {
      delete process.env.CLOUDINARY_CLOUD_NAME;
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;

      const provider = new CloudinaryStorageProvider();
      await expect(
        provider.uploadGlb({
          buffer: Buffer.from('glTF'),
          originalname: 'test.glb',
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('uploads GLB with resource_type=raw and returns secure_url and public_id', async () => {
      process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
      process.env.CLOUDINARY_API_KEY = 'demo-key';
      process.env.CLOUDINARY_API_SECRET = 'demo-secret';
      process.env.CLOUDINARY_FOLDER = 'gebeya/test-models';

      const uploadStreamSpy = jest
        .spyOn(cloudinary.uploader, 'upload_stream')
        .mockImplementation(((options: any, callback: any) => {
          expect(options.resource_type).toBe('raw');
          expect(options.folder).toBe('gebeya/test-models');
          callback(undefined, {
            secure_url: 'https://res.cloudinary.com/demo-cloud/raw/upload/v1/gebeya/test-models/abc.glb',
            public_id: 'gebeya/test-models/abc.glb',
            bytes: 128,
          });
          return { end: jest.fn() } as any;
        }) as any);

      const provider = new CloudinaryStorageProvider();
      const result = await provider.uploadGlb({
        buffer: Buffer.alloc(128, 1),
        originalname: 'shoe.glb',
      });

      expect(uploadStreamSpy).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        provider: 'cloudinary',
        assetUrl:
          'https://res.cloudinary.com/demo-cloud/raw/upload/v1/gebeya/test-models/abc.glb',
        storageKey: 'gebeya/test-models/abc.glb',
        publicId: 'gebeya/test-models/abc.glb',
        byteLength: 128,
      });
    });

    it('throws BadGatewayException when Cloudinary upload fails', async () => {
      process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
      process.env.CLOUDINARY_API_KEY = 'demo-key';
      process.env.CLOUDINARY_API_SECRET = 'demo-secret';

      jest
        .spyOn(cloudinary.uploader, 'upload_stream')
        .mockImplementation(((_options: any, callback: any) => {
          callback(new Error('Network timeout'), undefined);
          return { end: jest.fn() } as any;
        }) as any);

      const provider = new CloudinaryStorageProvider();
      await expect(
        provider.uploadGlb({
          buffer: Buffer.from('glTF'),
          originalname: 'shoe.glb',
        }),
      ).rejects.toThrow(BadGatewayException);
    });

    it('destroys raw resource on deleteAsset and throws on failure', async () => {
      process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
      process.env.CLOUDINARY_API_KEY = 'demo-key';
      process.env.CLOUDINARY_API_SECRET = 'demo-secret';

      const destroySpy = jest
        .spyOn(cloudinary.uploader, 'destroy')
        .mockResolvedValueOnce({ result: 'ok' } as any)
        .mockResolvedValueOnce({ result: 'error' } as any);

      const provider = new CloudinaryStorageProvider();
      await expect(
        provider.deleteAsset({
          provider: 'cloudinary',
          publicId: 'gebeya/models/abc.glb',
        }),
      ).resolves.toBeUndefined();

      expect(destroySpy).toHaveBeenCalledWith('gebeya/models/abc.glb', {
        resource_type: 'raw',
        invalidate: true,
      });

      await expect(
        provider.deleteAsset({
          provider: 'cloudinary',
          publicId: 'gebeya/models/abc.glb',
        }),
      ).rejects.toThrow(BadGatewayException);
    });
  });

  describe('StorageService', () => {
    it('uses configurable UPLOAD_MAX_GLB_BYTES', () => {
      const service = new StorageService(
        new LocalStorageProvider(),
        new CloudinaryStorageProvider(),
      );
      delete process.env.UPLOAD_MAX_GLB_BYTES;
      expect(service.getMaxGlbBytes()).toBe(DEFAULT_MAX_GLB_BYTES);

      process.env.UPLOAD_MAX_GLB_BYTES = '2097152';
      expect(service.getMaxGlbBytes()).toBe(2097152);
    });

    it('never falls back to local storage when STORAGE_PROVIDER=cloudinary fails', async () => {
      process.env.STORAGE_PROVIDER = 'cloudinary';
      delete process.env.CLOUDINARY_CLOUD_NAME;
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;

      const localProvider = new LocalStorageProvider();
      const localSpy = jest.spyOn(localProvider, 'uploadGlb');
      const service = new StorageService(
        localProvider,
        new CloudinaryStorageProvider(),
      );

      await expect(
        service.uploadGlb({
          buffer: Buffer.from('glTF'),
          originalname: 'model.glb',
        }),
      ).rejects.toThrow(ServiceUnavailableException);

      expect(localSpy).not.toHaveBeenCalled();
    });
  });
});
