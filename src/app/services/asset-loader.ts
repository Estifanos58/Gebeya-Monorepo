import { Injectable, signal } from '@angular/core';
import type * as THREE from 'three';
import type { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { AssetLoadingStatus, Vec3Tuple } from '../models/marketplace';

export interface ModelTransformOptions {
  targetDimensionsM?: Vec3Tuple;
  modelScale?: number;
  modelPivot?: Vec3Tuple;
  modelRotationY?: number;
}

export interface ModelAcquireOptions extends ModelTransformOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  renderer?: THREE.WebGLRenderer;
  isLod?: boolean;
}

export interface ModelInstanceHandle {
  scene: THREE.Group;
  sourceUrl: string;
  isLod: boolean;
  /** Isolated cloned primary materials safe to tint per product/vendor instance */
  tintMaterials: THREE.MeshStandardMaterial[];
  /** Decrements reference count on shared geometries/textures and disposes instance-cloned materials */
  release: () => void;
}

interface CachedModelEntry {
  url: string;
  template: THREE.Group;
  sharedGeometries: Set<THREE.BufferGeometry>;
  sharedTextures: Set<THREE.Texture>;
  templateMaterials: Set<THREE.Material>;
  refCount: number;
  lastUsedAt: number;
}

const MAX_IDLE_CACHE_ENTRIES = 16;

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
 * Reference-counted GLB/glTF asset manager with local Draco, KTX2/Basis, and Meshopt decoder support.
 *
 * Resource ownership model:
 * - Shared geometries and textures live in a ref-counted cache entry per URL.
 * - Every acquired instance clones its own Materials so per-product/vendor color variants
 *   never mutate another instance or shared cache entry.
 * - Calling handle.release() disposes the instance's cloned materials and decrements refCount.
 * - Shared geometries, textures, and ImageBitmaps are ONLY disposed during eviction/clear
 *   when refCount === 0, preventing premature disposal of in-use GPU resources.
 */
@Injectable({ providedIn: 'root' })
export class AssetLoader {
  private readonly cache = new Map<string, CachedModelEntry>();
  private readonly pending = new Map<string, Promise<CachedModelEntry>>();

  private gltfLoaderPromise: Promise<{
    THREE_MOD: typeof import('three');
    gltfLoader: GLTFLoader;
    dracoLoader: DRACOLoader;
    ktx2Loader: KTX2Loader;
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
    entries: { url: string; refCount: number; geometries: number; textures: number }[];
  } {
    let activeRefCount = 0;
    const entries: { url: string; refCount: number; geometries: number; textures: number }[] = [];
    for (const entry of this.cache.values()) {
      activeRefCount += entry.refCount;
      entries.push({
        url: entry.url,
        refCount: entry.refCount,
        geometries: entry.sharedGeometries.size,
        textures: entry.sharedTextures.size,
      });
    }
    return {
      cachedUrls: this.cache.size,
      activeRefCount,
      entries,
    };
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
        ] = await Promise.all([
          import('three'),
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/loaders/DRACOLoader.js'),
          import('three/addons/loaders/KTX2Loader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'),
        ]);

        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('/assets/decoders/draco/');

        const ktx2Loader = new KTX2Loader();
        ktx2Loader.setTranscoderPath('/assets/decoders/basis/');

        const gltfLoader = new GLTFLoader();
        gltfLoader.setDRACOLoader(dracoLoader);
        gltfLoader.setKTX2Loader(ktx2Loader);
        if (meshoptMod.MeshoptDecoder) {
          gltfLoader.setMeshoptDecoder(meshoptMod.MeshoptDecoder);
        }

        return { THREE_MOD, gltfLoader, dracoLoader, ktx2Loader };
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
   * Respects AbortSignal so stale async loads never modify a destroyed showroom.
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
      let request = this.pending.get(url);
      if (!request) {
        request = this.fetchAndCacheEntry(url, options.renderer, options.onProgress);
        this.pending.set(url, request);
      }
      try {
        entry = await request;
        this.setStatus(url, 'loaded');
      } catch (err) {
        this.setStatus(url, 'error');
        throw err;
      }
    } else {
      options.onProgress?.(100);
      this.setStatus(url, 'loaded');
    }

    if (options.signal?.aborted) {
      this.evictExcessIdleEntries();
      throw new DOMException('Asset load aborted after resolve', 'AbortError');
    }

    const { THREE_MOD } = await this.ensureLoaders(options.renderer);
    return this.instantiateFromEntry(THREE_MOD, entry, options);
  }

  /**
   * Parses a binary GLB ArrayBuffer directly into the reference-counted cache.
   * Useful for offline verification and unit tests without network fetches.
   */
  async parseGlbBuffer(
    buffer: ArrayBuffer,
    cacheKey: string,
    options: ModelAcquireOptions = {},
  ): Promise<ModelInstanceHandle> {
    if (options.signal?.aborted) {
      throw new DOMException('Asset parse aborted', 'AbortError');
    }

    const { THREE_MOD, gltfLoader } = await this.ensureLoaders(options.renderer);
    let entry = this.cache.get(cacheKey);
    if (!entry) {
      this.setStatus(cacheKey, 'loading');
      const root = await new Promise<THREE.Group>((resolve, reject) => {
        gltfLoader.parse(
          buffer,
          '',
          (gltf) => resolve(gltf.scene),
          (err) => reject(err),
        );
      });
      entry = this.registerTemplateEntry(THREE_MOD, cacheKey, root);
      this.setStatus(cacheKey, 'loaded');
    }

    if (options.signal?.aborted) {
      throw new DOMException('Asset parse aborted after resolve', 'AbortError');
    }

    return this.instantiateFromEntry(THREE_MOD, entry, options);
  }

  private async fetchAndCacheEntry(
    url: string,
    renderer?: THREE.WebGLRenderer,
    onProgress?: (percent: number) => void,
  ): Promise<CachedModelEntry> {
    const { THREE_MOD, gltfLoader } = await this.ensureLoaders(renderer);
    try {
      const root = await new Promise<THREE.Group>((resolve, reject) => {
        gltfLoader.load(
          url,
          (gltf) => resolve(gltf.scene),
          (event) => {
            if (event.lengthComputable && event.total > 0) {
              onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
            }
          },
          (error) => reject(error),
        );
      });
      onProgress?.(100);
      return this.registerTemplateEntry(THREE_MOD, url, root);
    } finally {
      this.pending.delete(url);
    }
  }

  private registerTemplateEntry(
    THREE_MOD: typeof import('three'),
    url: string,
    root: THREE.Group,
  ): CachedModelEntry {
    const sharedGeometries = new Set<THREE.BufferGeometry>();
    const sharedTextures = new Set<THREE.Texture>();
    const templateMaterials = new Set<THREE.Material>();

    root.traverse((child) => {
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
    entry: CachedModelEntry,
    options: ModelAcquireOptions,
  ): ModelInstanceHandle {
    entry.refCount += 1;
    entry.lastUsedAt = Date.now();

    const clonedModel = entry.template.clone(true);
    const clonedMaterials: THREE.Material[] = [];
    const tintMaterials: THREE.MeshStandardMaterial[] = [];
    const allStandardMats: THREE.MeshStandardMaterial[] = [];

    // Clone materials per instance so tinting & vendor overrides remain strictly isolated
    const matCloneMap = new Map<THREE.Material, THREE.Material>();

    clonedModel.traverse((child) => {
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

    // Fallback: if an imported external GLB has no primary_tint material name, tint all non-neutral materials
    if (tintMaterials.length === 0 && allStandardMats.length > 0) {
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

    // Apply physical dimension normalization, scale, bottom-center pivot, and orientation
    const wrapper = new THREE_MOD.Group();
    wrapper.name = `Instance_${entry.url}`;
    wrapper.add(clonedModel);
    this.applyPhysicalNormalization(THREE_MOD, clonedModel, wrapper, options);

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      // Only dispose instance-owned cloned materials (never shared geometries/textures still referenced)
      for (const mat of clonedMaterials) {
        mat.dispose();
      }
      clonedMaterials.length = 0;
      tintMaterials.length = 0;

      entry.refCount = Math.max(0, entry.refCount - 1);
      entry.lastUsedAt = Date.now();
      this.evictExcessIdleEntries();
    };

    return {
      scene: wrapper,
      sourceUrl: entry.url,
      isLod: Boolean(options.isLod),
      tintMaterials,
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
   */
  evictUnused(forceAllIdle = false): number {
    const idleEntries = Array.from(this.cache.values())
      .filter((e) => e.refCount === 0)
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    const toEvict = forceAllIdle
      ? idleEntries
      : idleEntries.slice(0, Math.max(0, this.cache.size - MAX_IDLE_CACHE_ENTRIES));

    let disposedCount = 0;
    for (const entry of toEvict) {
      this.disposeCachedEntry(entry);
      this.cache.delete(entry.url);
      disposedCount++;
    }
    return disposedCount;
  }

  private evictExcessIdleEntries(): void {
    if (this.cache.size > MAX_IDLE_CACHE_ENTRIES) {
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
