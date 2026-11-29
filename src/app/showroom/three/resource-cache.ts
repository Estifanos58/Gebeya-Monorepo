import { createShowroomMaterials, ShowroomMaterials } from './materials';
import { createProceduralTextureSet, ProceduralTextureSet } from './textures';

interface CachedTextureBucket {
  textures: ProceduralTextureSet;
  materials: ShowroomMaterials;
  refCount: number;
}

/**
 * Shared cache for common procedural showroom textures and base architectural materials.
 * Lives inside the lazy Three.js module graph so `three` never leaks into the initial bundle.
 *
 * Vendor-specific materials (signage, branded walls, accent plinths) remain strictly
 * isolated per ShowroomEngine instance and are disposed on every scene teardown.
 */
export class SharedRenderResourceCache {
  private readonly buckets = new Map<string, CachedTextureBucket>();

  acquire(
    maxAnisotropy: number,
    isSoftwareGl: boolean,
  ): {
    textures: ProceduralTextureSet;
    materials: ShowroomMaterials;
    release: () => void;
  } {
    const anisoBucket = Math.min(8, Math.max(1, Math.round(maxAnisotropy)));
    const key = `${anisoBucket}::${isSoftwareGl ? 'sw' : 'hw'}`;

    let bucket = this.buckets.get(key);
    if (!bucket) {
      const textures = createProceduralTextureSet(anisoBucket);
      const materials = createShowroomMaterials(textures, isSoftwareGl);
      bucket = { textures, materials, refCount: 0 };
      this.buckets.set(key, bucket);
    }

    bucket.refCount += 1;
    let released = false;

    return {
      textures: bucket.textures,
      materials: bucket.materials,
      release: () => {
        if (released) return;
        released = true;
        if (bucket) {
          bucket.refCount = Math.max(0, bucket.refCount - 1);
        }
      },
    };
  }

  getStats(): { bucketCount: number; activeRefCount: number } {
    let activeRefCount = 0;
    for (const bucket of this.buckets.values()) {
      activeRefCount += bucket.refCount;
    }
    return { bucketCount: this.buckets.size, activeRefCount };
  }

  /**
   * Disposes all idle shared texture/material buckets (refCount === 0).
   */
  disposeIdleBuckets(): number {
    let disposed = 0;
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.refCount === 0) {
        bucket.materials.dispose();
        for (const tex of bucket.textures.all) {
          tex.dispose();
        }
        this.buckets.delete(key);
        disposed++;
      }
    }
    return disposed;
  }

  /**
   * Force-disposes every cached bucket (for full teardown or tests).
   */
  disposeAll(): void {
    for (const bucket of this.buckets.values()) {
      bucket.materials.dispose();
      for (const tex of bucket.textures.all) {
        tex.dispose();
      }
    }
    this.buckets.clear();
  }
}

export const sharedRenderResourceCache = new SharedRenderResourceCache();
