import { Injectable } from '@angular/core';
import type * as THREE from 'three';

export interface LoadedModelResult {
  scene: THREE.Group;
  sourceUrl: string;
}

/**
 * Lazy GLB/glTF asset loader pointing to local /assets/models/*.glb files.
 * Dynamically imports Three.js + GLTFLoader on demand so the initial app shell
 * stays lightweight, and caches parsed scenes for instant reuse.
 */
@Injectable({ providedIn: 'root' })
export class AssetLoader {
  private readonly cache = new Map<string, THREE.Group>();
  private readonly pending = new Map<string, Promise<THREE.Group>>();

  async loadGltfModel(
    url: string,
    onProgress?: (percent: number) => void,
  ): Promise<LoadedModelResult> {
    if (this.cache.has(url)) {
      onProgress?.(100);
      return {
        scene: this.cache.get(url)!.clone(true),
        sourceUrl: url,
      };
    }

    let request = this.pending.get(url);
    if (!request) {
      request = (async () => {
        const [THREE_MOD, { GLTFLoader }] = await Promise.all([
          import('three'),
          import('three/addons/loaders/GLTFLoader.js'),
        ]);
        const gltfLoader = new GLTFLoader();

        return new Promise<THREE.Group>((resolve, reject) => {
          gltfLoader.load(
            url,
            (gltf) => {
              const root = gltf.scene;
              this.normalizeLoadedModel(THREE_MOD, root);
              this.cache.set(url, root);
              this.pending.delete(url);
              resolve(root);
            },
            (event) => {
              if (event.lengthComputable && event.total > 0) {
                onProgress?.(Math.round((event.loaded / event.total) * 100));
              }
            },
            (error) => {
              this.pending.delete(url);
              reject(error);
            },
          );
        });
      })();
      this.pending.set(url, request);
    }

    const loaded = await request;
    return {
      scene: loaded.clone(true),
      sourceUrl: url,
    };
  }

  private normalizeLoadedModel(
    THREE_MOD: typeof import('three'),
    root: THREE.Group,
  ): void {
    root.traverse((child) => {
      if (child instanceof THREE_MOD.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    const box = new THREE_MOD.Box3().setFromObject(root);
    const size = new THREE_MOD.Vector3();
    const center = new THREE_MOD.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetScale = 1.0 / maxDim;
    root.scale.setScalar(targetScale);

    // Pivot bottom-center flush with display surface (y = 0)
    root.position.set(
      -center.x * targetScale,
      -box.min.y * targetScale,
      -center.z * targetScale,
    );
  }

  clearCache(): void {
    this.cache.clear();
    this.pending.clear();
  }
}
