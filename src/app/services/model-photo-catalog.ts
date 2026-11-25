import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Product, ProductModelPhotoSet } from '../models/marketplace';
import { ModelPhotoManifest, resolveModelPhotoSet } from '../models/try-on';

const MODEL_PHOTO_MANIFEST_URL = '/assets/model-photos/manifest.json';

function isValidPhotoSet(candidate: unknown): candidate is ProductModelPhotoSet {
  if (!candidate || typeof candidate !== 'object') return false;
  const set = candidate as Partial<ProductModelPhotoSet>;
  return (
    typeof set.photoSetId === 'string' &&
    set.photoSetId.trim().length > 0 &&
    typeof set.productId === 'string' &&
    set.productId.trim().length > 0 &&
    typeof set.variantId === 'string' &&
    set.variantId.trim().length > 0 &&
    Boolean(set.front && typeof set.front.url === 'string' && set.front.url.trim().length > 0)
  );
}

/**
 * Single runtime registry for product- and variant-specific human model photography sets.
 * Loads verified studio photography metadata from `/assets/model-photos/manifest.json`
 * and merges it with inline `product.modelPhotoSets` using strict same-product, same-variant,
 * same-set (`photoSetId`) matching.
 */
@Injectable({ providedIn: 'root' })
export class ModelPhotoCatalogService {
  private readonly platformId = inject(PLATFORM_ID);

  readonly manifestSets = signal<readonly ProductModelPhotoSet[]>([]);
  readonly loading = signal<boolean>(false);
  readonly loadError = signal<string | null>(null);
  private loadSequence = 0;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.reloadManifest();
    }
  }

  /**
   * Resolves the verified model photography set for an exact product + color variant pair.
   * Returns `null` when no verified photography set exists for that exact combination.
   */
  resolvePhotoSet(product: Product | undefined, variantId: string): ProductModelPhotoSet | null {
    return resolveModelPhotoSet(product, variantId, this.manifestSets());
  }

  /**
   * Allows programmatic hydration or deterministic testing with verified model photography sets.
   */
  setExternalPhotoSets(sets: readonly ProductModelPhotoSet[]): void {
    this.loadSequence++;
    this.manifestSets.set(sets.filter(isValidPhotoSet));
    this.loading.set(false);
    this.loadError.set(null);
  }

  async reloadManifest(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || typeof fetch !== 'function') {
      return;
    }

    const requestId = ++this.loadSequence;
    this.loading.set(true);
    this.loadError.set(null);

    try {
      const response = await fetch(MODEL_PHOTO_MANIFEST_URL, {
        headers: { Accept: 'application/json' },
      });
      if (requestId !== this.loadSequence) return;
      if (!response.ok) {
        this.manifestSets.set([]);
        this.loadError.set(`Could not load photography manifest (HTTP ${response.status}).`);
        return;
      }
      const data = (await response.json()) as Partial<ModelPhotoManifest> | null;
      if (requestId !== this.loadSequence) return;
      const rawSets = Array.isArray(data?.sets) ? data.sets : [];
      this.manifestSets.set(rawSets.filter(isValidPhotoSet));
    } catch {
      if (requestId !== this.loadSequence) return;
      this.manifestSets.set([]);
      this.loadError.set('Unable to reach the model photography manifest.');
    } finally {
      if (requestId === this.loadSequence) {
        this.loading.set(false);
      }
    }
  }
}
