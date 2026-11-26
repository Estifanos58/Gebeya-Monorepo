import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Product, ProductModelPhotoSet } from '../models/marketplace';
import {
  ManifestValidationReport,
  ModelPhotoValidationOptions,
  validateModelPhotoManifest,
} from '../models/model-photo-validator';
import { resolveModelPhotoSet } from '../models/try-on';
import { CatalogRepository } from './catalog';

const MODEL_PHOTO_MANIFEST_URL = '/assets/model-photos/manifest.json';

/**
 * Single runtime registry for product- and variant-specific human model photography sets.
 * Loads studio photography metadata from `/assets/model-photos/manifest.json` and enforces
 * strict structural, catalog-ownership, and vendor-approval validation before any set is
 * exposed to shoppers. Unapproved or malformed sets are rejected and recorded in
 * `validationReport` while preserving honest fallback behavior.
 */
@Injectable({ providedIn: 'root' })
export class ModelPhotoCatalogService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);

  private readonly productsById: ReadonlyMap<string, Product> = new Map(
    this.catalog.getProducts().map((product) => [product.id, product]),
  );

  readonly manifestSets = signal<readonly ProductModelPhotoSet[]>([]);
  readonly validationReport = signal<ManifestValidationReport | null>(null);
  readonly rejectedSetCount = computed<number>(
    () => this.validationReport()?.rejectedSets.length ?? 0,
  );
  readonly loading = signal<boolean>(false);
  readonly loadError = signal<string | null>(null);

  private loadSequence = 0;
  private allowDataUrlsOverride = false;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.reloadManifest();
    }
  }

  /**
   * Resolves the verified, vendor-approved model photography set for an exact product +
   * color variant pair. Returns `null` when no verified set exists for that exact pair.
   */
  resolvePhotoSet(product: Product | undefined, variantId: string): ProductModelPhotoSet | null {
    return resolveModelPhotoSet(product, variantId, this.manifestSets(), {
      allowDataUrls: this.allowDataUrlsOverride,
    });
  }

  /**
   * Allows programmatic hydration or deterministic testing with model photography sets.
   * All supplied sets still pass through strict structural and vendor-approval validation.
   */
  setExternalPhotoSets(
    sets: readonly ProductModelPhotoSet[],
    options?: Pick<ModelPhotoValidationOptions, 'allowDataUrls'>,
  ): ManifestValidationReport {
    this.loadSequence++;
    this.allowDataUrlsOverride = Boolean(options?.allowDataUrls);
    const report = validateModelPhotoManifest(
      { schemaVersion: '2.0.0', sets },
      {
        productsById: this.productsById,
        allowDataUrls: this.allowDataUrlsOverride,
      },
    );
    this.manifestSets.set(report.validSets);
    this.validationReport.set(report);
    this.loading.set(false);
    this.loadError.set(null);
    return report;
  }

  async reloadManifest(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || typeof fetch !== 'function') {
      return;
    }

    const requestId = ++this.loadSequence;
    this.allowDataUrlsOverride = false;
    this.loading.set(true);
    this.loadError.set(null);

    try {
      const response = await fetch(MODEL_PHOTO_MANIFEST_URL, {
        headers: { Accept: 'application/json' },
      });
      if (requestId !== this.loadSequence) return;
      if (!response.ok) {
        this.manifestSets.set([]);
        this.validationReport.set(null);
        this.loadError.set(`Could not load photography manifest (HTTP ${response.status}).`);
        return;
      }

      const data = (await response.json()) as unknown;
      if (requestId !== this.loadSequence) return;

      const report = validateModelPhotoManifest(data, {
        productsById: this.productsById,
        allowDataUrls: false,
      });
      this.manifestSets.set(report.validSets);
      this.validationReport.set(report);
    } catch {
      if (requestId !== this.loadSequence) return;
      this.manifestSets.set([]);
      this.validationReport.set(null);
      this.loadError.set('Unable to reach the model photography manifest.');
    } finally {
      if (requestId === this.loadSequence) {
        this.loading.set(false);
      }
    }
  }
}
