import { Injectable, signal } from '@angular/core';
import type * as THREE from 'three';
import type { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { AssetLoadingStatus, Vec3Tuple } from '../models/marketplace';

export const ASSET_CACHE_VERSION = '2026.5';

export interface ModelTransformOptions {
  targetDimensionsM?: Vec3Tuple;
  modelScale?: number;
  modelPivot?: Vec3Tuple;
  modelRotationY?: number;
  /** Skip bounding-box normalization for canonical rigged avatars/garments in real-world meters */
  preserveRigSpace?: boolean;
}

export interface ModelAcquireOptions extends ModelTransformOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  renderer?: THREE.WebGLRenderer;
  isLod?: boolean;
  /** Optional asset cache-busting version appended as query parameter */
  assetVersion?: string;
}

export interface ModelInstanceHandle {
  scene: THREE.Group;
  sourceUrl: string;
  isLod: boolean;
  isRigged: boolean;
  /** Cloned Skeleton instances owned exclusively by this model instance */
  skeletons: THREE.Skeleton[];
  /** Shared immutable AnimationClips safe to play on independent AnimationMixers */
  animations: THREE.AnimationClip[];
  /** Isolated cloned primary materials safe to tint per product/vendor instance */
  tintMaterials: THREE.MeshStandardMaterial[];
  /** Isolated cloned secondary/accent materials keyed by name */
  materialsByName: Map<string, THREE.MeshStandardMaterial>;
  /** Decrements reference count on shared geometries/textures and disposes instance-cloned materials */
  release: () => void;
}

interface CachedModelEntry {
  url: string;
  template: THREE.Group;
  animations: THREE.AnimationClip[];
  isRigged: boolean;
  byteLength: number;
  sharedGeometries: Set<THREE.BufferGeometry>;
  sharedTextures: Set<THREE.Texture>;
  templateMaterials: Set<THREE.Material>;
  refCount: number;
  lastUsedAt: number;
}

interface PendingFetchEntry {
  promise: Promise<CachedModelEntry>;
  controller: AbortController;
  waiters: Set<AbortSignal | undefined>;
}

const DESKTOP_MAX_IDLE_ENTRIES = 20;
const MOBILE_MAX_IDLE_ENTRIES = 8;
const DESKTOP_MAX_IDLE_BYTES = 72 * 1024 * 1024;
const MOBILE_MAX_IDLE_BYTES = 24 * 1024 * 1024;

export function buildVersionedAssetUrl(url: string, version = ASSET_CACHE_VERSION): string {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(version)}`;
}

function collectTexturesFromMaterial(
  material: THREE.Material,
  bucket: Set<THREE.Texture>,
): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const val = record[key];
    if (val && typeof val === 'object' && (val as { isTexture?: boolean }).isTexture) {
      bucket.add(val as THREE.Texture);
    }
  }
}

function disposeTextureWithBitmap(texture: THREE.Texture): void {
  const sourceData = (texture.source as { data?: unknown } | undefined)?.data;
  if (
    sourceData &&
    typeof sourceData === 'object' &&
    'close' in sourceData &&
    typeof (sourceData as { close: unknown }).close === 'function'
  ) {
    try {
      (sourceData as { close: () => void }).close();
    } catch {
      // Ignore already-closed ImageBitmap
    }
  }
  texture.dispose();
}

/**
 * Reference-counted GLB/glTF asset manager with:
 * - Local Draco, KTX2/Basis, and Meshopt decoder support (zero external CDNs).
 * - True HTTP download cancellation via AbortController when all callers abort.
 * - Per-instance SkeletonUtils.clone() for rigged SkinnedMesh avatars and garments.
 * - Isolated per-instance Material cloning for safe variant tinting.
 * - Safe ref-counted disposal of shared geometries, textures, and ImageBitmaps.
 */
@Injectable({ providedIn: 'root' })
export class AssetLoader {
  private readonly cache = new Map<string, CachedModelEntry>();
  private readonly pending = new Map<string, PendingFetchEntry>();

  private gltfLoaderPromise: Promise<{
    THREE_MOD: typeof import('three');
    gltfLoader: GLTFLoader;
    dracoLoader: DRACOLoader;
    ktx2Loader: KTX2Loader;
    cloneSkinned: (source: THREE.Object3D) => THREE.Object3D;
  }> | null = null;

  private readonly ktx2ConfiguredRenderer = new WeakSet<THREE.WebGLRenderer>();

  readonly statusByUrl = signal<Record<string, AssetLoadingStatus>>({});

  getAssetStatus(url: string | undefined): AssetLoadingStatus {
    if (!url) return 'idle';
    return this.statusByUrl()[url] ?? 'idle';
  }

  getCacheStats(): {
    cachedUrls: number;
    activeRefCount: number;
    pendingDownloads: number;
    totalCachedBytes: number;
    entries: {
      url: string;
      refCount: number;
      byteLength: number;
      geometries: number;
      textures: number;
      isRigged: boolean;
    }[];
  } {
    let activeRefCount = 0;
    let totalCachedBytes = 0;
    const entries: {
      url: string;
      refCount: number;
      byteLength: number;
      geometries: number;
      textures: number;
      isRigged: boolean;
    }[] = [];
    for (const entry of this.cache.values()) {
      activeRefCount += entry.refCount;
      totalCachedBytes += entry.byteLength;
      entries.push({
        url: entry.url,
        refCount: entry.refCount,
        byteLength: entry.byteLength,
        geometries: entry.sharedGeometries.size,
        textures: entry.sharedTextures.size,
        isRigged: entry.isRigged,
      });
    }
    return {
      cachedUrls: this.cache.size,
      activeRefCount,
      pendingDownloads: this.pending.size,
      totalCachedBytes,
      entries,
    };
  }

  private resolveCacheBudget(): { maxEntries: number; maxBytes: number } {
    if (typeof window === 'undefined') {
      return { maxEntries: DESKTOP_MAX_IDLE_ENTRIES, maxBytes: DESKTOP_MAX_IDLE_BYTES };
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const isMobileOrLowMem =
      window.innerWidth < 768 ||
      (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4);
    return isMobileOrLowMem
      ? { maxEntries: MOBILE_MAX_IDLE_ENTRIES, maxBytes: MOBILE_MAX_IDLE_BYTES }
      : { maxEntries: DESKTOP_MAX_IDLE_ENTRIES, maxBytes: DESKTOP_MAX_IDLE_BYTES };
  }

  private setStatus(url: string, status: AssetLoadingStatus): void {
    this.statusByUrl.update((map) =>
      map[url] === status ? map : { ...map, [url]: status },
    );
  }

  private async ensureLoaders(renderer?: THREE.WebGLRenderer) {
    if (!this.gltfLoaderPromise) {
      this.gltfLoaderPromise = (async () => {
        const [
          THREE_MOD,
          { GLTFLoader },
          { DRACOLoader },
          { KTX2Loader },
          meshoptMod,
          skeletonUtils,
        ] = await Promise.all([
          import('three'),
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/loaders/DRACOLoader.js'),
          import('three/addons/loaders/KTX2Loader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'),
          import('three/addons/utils/SkeletonUtils.js'),
        ]);

        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('/assets/decoders/draco/');

        const ktx2Loader = new KTX2Loader();
        ktx2Loader.setTranscoderPath('/assets/decoders/basis/');

        const gltfLoader = new GLTFLoader();
        gltfLoader.setDRACOLoader(dracoLoader);
        gltfLoader.setKTX2Loader(ktx2Loader);
        if (meshoptMod.MeshoptDecoder) {
          if (meshoptMod.MeshoptDecoder.ready) {
            await meshoptMod.MeshoptDecoder.ready;
          }
          gltfLoader.setMeshoptDecoder(meshoptMod.MeshoptDecoder);
        }

        return {
          THREE_MOD,
          gltfLoader,
          dracoLoader,
          ktx2Loader,
          cloneSkinned: skeletonUtils.clone,
        };
      })();
    }

    const bundle = await this.gltfLoaderPromise;
    if (renderer && !this.ktx2ConfiguredRenderer.has(renderer)) {
      try {
        bundle.ktx2Loader.detectSupport(renderer);
        this.ktx2ConfiguredRenderer.add(renderer);
      } catch {
        // Safe in headless/mock renderer contexts
      }
    }
    return bundle;
  }

  /**
   * Acquires a reference-counted instance of a local GLB model.
   * Cancels the underlying download if all callers waiting on that URL abort.
   */
  async acquireModel(
    url: string,
    options: ModelAcquireOptions = {},
  ): Promise<ModelInstanceHandle> {
    if (options.signal?.aborted) {
      throw new DOMException('Asset load aborted', 'AbortError');
    }

    let entry = this.cache.get(url);
    if (!entry) {
      this.setStatus(url, 'loading');
      let pendingEntry = this.pending.get(url);
      if (!pendingEntry) {
        const controller = new AbortController();
        const waiters = new Set<AbortSignal | undefined>();
        const versionedUrl = buildVersionedAssetUrl(url, options.assetVersion);
        const promise = this.fetchAndCacheEntry(
          url,
          versionedUrl,
          controller.signal,
          options.renderer,
          options.onProgress,
        );
        pendingEntry = { promise, controller, waiters };
        this.pending.set(url, pendingEntry);
      }

      pendingEntry.waiters.add(options.signal);
      const onCallerAbort = () => {
        if (!pendingEntry) return;
        pendingEntry.waiters.delete(options.signal);
        // Cancel the underlying network request if no active callers remain
        const hasLiveWaiter = Array.from(pendingEntry.waiters).some(
          (sig) => !sig || !sig.aborted,
        );
        if (!hasLiveWaiter) {
          pendingEntry.controller.abort();
        }
      };

      options.signal?.addEventListener('abort', onCallerAbort, { once: true });

      try {
        entry = await pendingEntry.promise;
        this.setStatus(url, 'loaded');
      } catch (err) {
        if (!options.signal?.aborted) {
          this.setStatus(url, 'error');
        }
        throw err;
      } finally {
        options.signal?.removeEventListener('abort', onCallerAbort);
        pendingEntry.waiters.delete(options.signal);
      }
    } else {
      options.onProgress?.(100);
      this.setStatus(url, 'loaded');
    }

    if (options.signal?.aborted) {
      this.evictExcessIdleEntries();
      throw new DOMException('Asset load aborted after resolve', 'AbortError');
    }

    const { THREE_MOD, cloneSkinned } = await this.ensureLoaders(options.renderer);
    return this.instantiateFromEntry(THREE_MOD, cloneSkinned, entry, options);
  }

  /**
   * Parses a binary GLB ArrayBuffer directly into the reference-counted cache.
   * Supports both static meshes and rigged SkinnedMesh models.
   */
  async parseGlbBuffer(
    buffer: ArrayBuffer,
    cacheKey: string,
    options: ModelAcquireOptions = {},
  ): Promise<ModelInstanceHandle> {
    if (options.signal?.aborted) {
      throw new DOMException('Asset parse aborted', 'AbortError');
    }

    const { THREE_MOD, gltfLoader, cloneSkinned } = await this.ensureLoaders(
      options.renderer,
    );
    let entry = this.cache.get(cacheKey);
    if (!entry) {
      this.setStatus(cacheKey, 'loading');
      const parsed = await new Promise<{
        scene: THREE.Group;
        animations: THREE.AnimationClip[];
      }>((resolve, reject) => {
        gltfLoader.parse(
          buffer,
          '',
          (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations ?? [] }),
          (err) => reject(err),
        );
      });
      if (options.signal?.aborted) {
        throw new DOMException('Asset parse aborted after parse', 'AbortError');
      }
      entry = this.registerTemplateEntry(
        THREE_MOD,
        cacheKey,
        parsed.scene,
        parsed.animations,
        buffer.byteLength,
      );
      this.setStatus(cacheKey, 'loaded');
    }

    if (options.signal?.aborted) {
      throw new DOMException('Asset parse aborted after resolve', 'AbortError');
    }

    return this.instantiateFromEntry(THREE_MOD, cloneSkinned, entry, options);
  }

  private async fetchAndCacheEntry(
    cacheKey: string,
    fetchUrl: string,
    signal: AbortSignal,
    renderer?: THREE.WebGLRenderer,
    onProgress?: (percent: number) => void,
  ): Promise<CachedModelEntry> {
    const { THREE_MOD, gltfLoader } = await this.ensureLoaders(renderer);
    try {
      const response = await fetch(fetchUrl, { signal });
      if (!response.ok) {
        throw new Error(`Failed to fetch GLB asset (${response.status}): ${cacheKey}`);
      }

      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
      let buffer: ArrayBuffer;

      if (response.body && totalBytes > 0 && onProgress) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            onProgress(Math.min(96, Math.round((received / totalBytes) * 100)));
          }
        }
        const merged = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        buffer = merged.buffer;
      } else {
        buffer = await response.arrayBuffer();
      }

      if (signal.aborted) {
        throw new DOMException('Asset fetch aborted before parse', 'AbortError');
      }

      const parsed = await new Promise<{
        scene: THREE.Group;
        animations: THREE.AnimationClip[];
      }>((resolve, reject) => {
        gltfLoader.parse(
          buffer,
          '',
          (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations ?? [] }),
          (error) => reject(error),
        );
      });

      onProgress?.(100);
      return this.registerTemplateEntry(
        THREE_MOD,
        cacheKey,
        parsed.scene,
        parsed.animations,
        buffer.byteLength,
      );
    } finally {
      this.pending.delete(cacheKey);
    }
  }

  private registerTemplateEntry(
    THREE_MOD: typeof import('three'),
    url: string,
    root: THREE.Group,
    animations: THREE.AnimationClip[],
    byteLength = 0,
  ): CachedModelEntry {
    const sharedGeometries = new Set<THREE.BufferGeometry>();
    const sharedTextures = new Set<THREE.Texture>();
    const templateMaterials = new Set<THREE.Material>();
    let isRigged = false;

    root.traverse((child) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        isRigged = true;
      }
      if (child instanceof THREE_MOD.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.geometry) {
          sharedGeometries.add(child.geometry);
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m) continue;
          templateMaterials.add(m);
          collectTexturesFromMaterial(m, sharedTextures);
        }
      }
    });

    const entry: CachedModelEntry = {
      url,
      template: root,
      animations,
      isRigged,
      byteLength,
      sharedGeometries,
      sharedTextures,
      templateMaterials,
      refCount: 0,
      lastUsedAt: Date.now(),
    };
    this.cache.set(url, entry);
    this.evictExcessIdleEntries();
    return entry;
  }

  private instantiateFromEntry(
    THREE_MOD: typeof import('three'),
    cloneSkinned: (source: THREE.Object3D) => THREE.Object3D,
    entry: CachedModelEntry,
    options: ModelAcquireOptions,
  ): ModelInstanceHandle {
    entry.refCount += 1;
    entry.lastUsedAt = Date.now();

    // Use SkeletonUtils.clone for rigged assets so every instance owns an independent Skeleton & Bone tree
    const clonedModel = (
      entry.isRigged ? cloneSkinned(entry.template) : entry.template.clone(true)
    ) as THREE.Group;

    const clonedMaterials: THREE.Material[] = [];
    const tintMaterials: THREE.MeshStandardMaterial[] = [];
    const allStandardMats: THREE.MeshStandardMaterial[] = [];
    const materialsByName = new Map<string, THREE.MeshStandardMaterial>();
    const skeletonsSet = new Set<THREE.Skeleton>();

    const matCloneMap = new Map<THREE.Material, THREE.Material>();

    clonedModel.traverse((child) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        const skinned = child as THREE.SkinnedMesh;
        skinned.frustumCulled = false;
        if (skinned.skeleton) {
          skeletonsSet.add(skinned.skeleton);
        }
      }
      if (!(child instanceof THREE_MOD.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;

      const cloneOne = (src: THREE.Material): THREE.Material => {
        const existing = matCloneMap.get(src);
        if (existing) return existing;
        const cloned = src.clone();
        matCloneMap.set(src, cloned);
        clonedMaterials.push(cloned);

        if (
          cloned instanceof THREE_MOD.MeshStandardMaterial ||
          cloned instanceof THREE_MOD.MeshPhysicalMaterial
        ) {
          allStandardMats.push(cloned);
          if (cloned.name) {
            materialsByName.set(cloned.name, cloned);
          }
          const lowerName = (cloned.name || '').toLowerCase();
          if (lowerName.includes('primary_tint')) {
            tintMaterials.push(cloned);
          }
        }
        return cloned;
      };

      if (Array.isArray(child.material)) {
        child.material = child.material.map(cloneOne);
      } else if (child.material) {
        child.material = cloneOne(child.material);
      }
    });

    if (tintMaterials.length === 0 && allStandardMats.length > 0 && !entry.isRigged) {
      for (const m of allStandardMats) {
        const name = (m.name || '').toLowerCase();
        if (!name.includes('neutral_') && !name.includes('accent_')) {
          tintMaterials.push(m);
        }
      }
      if (tintMaterials.length === 0) {
        tintMaterials.push(allStandardMats[0]);
      }
    }

    const wrapper = new THREE_MOD.Group();
    wrapper.name = `Instance_${entry.url}`;
    wrapper.add(clonedModel);

    if (!options.preserveRigSpace) {
      this.applyPhysicalNormalization(THREE_MOD, clonedModel, wrapper, options);
    }

    const skeletons = Array.from(skeletonsSet);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      for (const skel of skeletons) {
        skel.dispose();
      }
      skeletons.length = 0;

      for (const mat of clonedMaterials) {
        mat.dispose();
      }
      clonedMaterials.length = 0;
      tintMaterials.length = 0;
      materialsByName.clear();

      entry.refCount = Math.max(0, entry.refCount - 1);
      entry.lastUsedAt = Date.now();
      this.evictExcessIdleEntries();
    };

    return {
      scene: wrapper,
      sourceUrl: entry.url,
      isLod: Boolean(options.isLod),
      isRigged: entry.isRigged,
      skeletons,
      animations: entry.animations,
      tintMaterials,
      materialsByName,
      release,
    };
  }

  private applyPhysicalNormalization(
    THREE_MOD: typeof import('three'),
    model: THREE.Group,
    wrapper: THREE.Group,
    options: ModelTransformOptions,
  ): void {
    model.updateMatrixWorld(true);
    const box = new THREE_MOD.Box3().setFromObject(model);
    const size = new THREE_MOD.Vector3();
    const center = new THREE_MOD.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let scale = options.modelScale ?? 1.0;
    if (options.targetDimensionsM) {
      const targetMax = Math.max(
        options.targetDimensionsM.x,
        options.targetDimensionsM.y,
        options.targetDimensionsM.z,
        0.05,
      );
      const sourceMax = Math.max(size.x, size.y, size.z, 0.001);
      scale = (targetMax / sourceMax) * (options.modelScale ?? 1.0);
    }

    model.scale.setScalar(scale);
    model.position.set(
      -center.x * scale + (options.modelPivot?.x ?? 0),
      -box.min.y * scale + (options.modelPivot?.y ?? 0),
      -center.z * scale + (options.modelPivot?.z ?? 0),
    );

    if (typeof options.modelRotationY === 'number') {
      wrapper.rotation.y = options.modelRotationY;
    }
  }

  /**
   * Evicts cached entries whose refCount === 0 and disposes their GPU geometries,
   * template materials, textures, and ImageBitmaps cleanly.
   * Enforces both adaptive entry-count and byte-size budgets.
   */
  evictUnused(forceAllIdle = false): number {
    const idleEntries = Array.from(this.cache.values())
      .filter((e) => e.refCount === 0)
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    let disposedCount = 0;
    if (forceAllIdle) {
      for (const entry of idleEntries) {
        this.disposeCachedEntry(entry);
        this.cache.delete(entry.url);
        disposedCount++;
      }
      return disposedCount;
    }

    const { maxEntries, maxBytes } = this.resolveCacheBudget();
    let currentBytes = 0;
    for (const entry of this.cache.values()) {
      currentBytes += entry.byteLength;
    }

    for (const entry of idleEntries) {
      if (this.cache.size <= maxEntries && currentBytes <= maxBytes) {
        break;
      }
      this.disposeCachedEntry(entry);
      this.cache.delete(entry.url);
      currentBytes = Math.max(0, currentBytes - entry.byteLength);
      disposedCount++;
    }
    return disposedCount;
  }

  private evictExcessIdleEntries(): void {
    const { maxEntries, maxBytes } = this.resolveCacheBudget();
    let totalBytes = 0;
    for (const entry of this.cache.values()) {
      totalBytes += entry.byteLength;
    }
    if (this.cache.size > maxEntries || totalBytes > maxBytes) {
      this.evictUnused(false);
    }
  }

  private disposeCachedEntry(entry: CachedModelEntry): void {
    for (const geo of entry.sharedGeometries) {
      geo.dispose();
    }
    for (const mat of entry.templateMaterials) {
      mat.dispose();
    }
    for (const tex of entry.sharedTextures) {
      disposeTextureWithBitmap(tex);
    }
    entry.sharedGeometries.clear();
    entry.templateMaterials.clear();
    entry.sharedTextures.clear();
  }

  /**
   * Disposes all unused cached entries (refCount === 0). Entries still referenced
   * by active scenes are preserved safely until released.
   */
  clearCache(): number {
    return this.evictUnused(true);
  }

  /**
   * Disposes decoder workers (Draco/KTX2) when tearing down completely.
   */
  async disposeDecoders(): Promise<void> {
    if (!this.gltfLoaderPromise) return;
    const bundle = await this.gltfLoaderPromise;
    bundle.dracoLoader.dispose();
    bundle.ktx2Loader.dispose();
    this.gltfLoaderPromise = null;
  }
}
