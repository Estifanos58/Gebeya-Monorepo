import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';

const DB_NAME = 'gebeya3d_glb_assets_v1';
const STORE_NAME = 'glb_blobs';
const DB_VERSION = 1;

export interface StoredGlbBlobRecord {
  assetId: string;
  filename: string;
  mimeType: string;
  byteLength: number;
  buffer: ArrayBuffer;
  savedAt: string;
}

/**
 * Browser-local IndexedDB persistence adapter for vendor-uploaded `.glb` binary models.
 * Keeps uploaded 3D files playable across page reloads without requiring a backend.
 */
@Injectable({ providedIn: 'root' })
export class GlbBlobStorageService {
  private readonly platformId = inject(PLATFORM_ID);
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly activeObjectUrls = new Map<string, string>();

  isSupported(): boolean {
    return isPlatformBrowser(this.platformId) && typeof window.indexedDB !== 'undefined';
  }

  async saveBlob(
    assetId: string,
    filename: string,
    buffer: ArrayBuffer,
    mimeType = 'model/gltf-binary',
  ): Promise<boolean> {
    const db = await this.openDb();
    if (!db) return false;

    const record: StoredGlbBlobRecord = {
      assetId,
      filename,
      mimeType,
      byteLength: buffer.byteLength,
      buffer: buffer.slice(0),
      savedAt: new Date().toISOString(),
    };

    return new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async loadObjectUrl(assetId: string): Promise<string | null> {
    const cached = this.activeObjectUrls.get(assetId);
    if (cached) return cached;

    const db = await this.openDb();
    if (!db) return null;

    const record = await new Promise<StoredGlbBlobRecord | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(assetId);
        req.onsuccess = () => resolve((req.result as StoredGlbBlobRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (!record || !(record.buffer instanceof ArrayBuffer)) {
      return null;
    }

    const blob = new Blob([record.buffer], {
      type: record.mimeType || 'model/gltf-binary',
    });
    const url = URL.createObjectURL(blob);
    this.activeObjectUrls.set(assetId, url);
    return url;
  }

  registerObjectUrl(assetId: string, objectUrl: string): string {
    const prev = this.activeObjectUrls.get(assetId);
    if (prev && prev !== objectUrl) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // Ignore revoke error
      }
    }
    this.activeObjectUrls.set(assetId, objectUrl);
    return objectUrl;
  }

  async deleteBlob(assetId: string): Promise<void> {
    const existingUrl = this.activeObjectUrls.get(assetId);
    if (existingUrl) {
      try {
        URL.revokeObjectURL(existingUrl);
      } catch {
        // Ignore revoke error
      }
      this.activeObjectUrls.delete(assetId);
    }

    const db = await this.openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(assetId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (!this.isSupported()) {
      return Promise.resolve(null);
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'assetId' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }
}
