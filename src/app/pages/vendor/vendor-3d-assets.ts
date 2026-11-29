import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Product3dViewer } from '../../components/product-3d-viewer';
import { AssetKind } from '../../models/asset-management';
import { Product } from '../../models/marketplace';
import { Vendor3dAsset } from '../../models/platform';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

const PREVIEW_TINTS: readonly { name: string; hex: string }[] = [
  { name: 'Natural Sand', hex: '#E8DFD1' },
  { name: 'Obsidian', hex: '#2B2826' },
  { name: 'Cognac', hex: '#9A5B32' },
  { name: 'Champagne Gold', hex: '#C6A15B' },
  { name: 'Highland Olive', hex: '#4F5A45' },
];

@Component({
  selector: 'app-vendor-3d-assets',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, Product3dViewer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-3d-assets-page" class="space-y-6">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            3D Pipeline &amp; Validation
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            3D Asset Manager
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Upload binary <code>.glb</code> models, run glTF 2.0 validation via Gebeya's validator, inspect live in 3D, and attach directly to products.
          </p>
        </div>

        <a
          routerLink="/try-on"
          class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948]"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">view_in_ar</mat-icon>
          <span>Open Model View Studio</span>
        </a>
      </header>

      <!-- UPLOAD DROPZONE BAR (Click or Drag-and-Drop) -->
      <section
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDropFile($event)"
        class="rounded-2xl border-2 border-dashed bg-[#FAF8F5] p-6 transition-colors"
        [class.border-[#B08948]]="isDragOver()"
        [class.bg-[#EFEAE2]/70]="isDragOver()"
        [class.border-[#171513]/15]="!isDragOver()"
      >
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <h2 class="font-display text-2xl font-medium text-[#171513]">Upload &amp; Validate .GLB Model</h2>
            <p class="text-xs text-[#686259]">
              Drag &amp; drop a binary <code>.glb</code> file here or browse. Validated uploads persist to your Vendor Studio library across reloads.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <!-- Asset Kind Selector -->
            <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-xs">
              <button
                type="button"
                (click)="uploadKind.set('display')"
                class="rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer"
                [class.bg-[#171513]]="uploadKind() === 'display'"
                [class.text-[#FAF8F5]]="uploadKind() === 'display'"
                [class.text-[#686259]]="uploadKind() !== 'display'"
              >
                Display 3D
              </button>
              <button
                type="button"
                (click)="uploadKind.set('wearable')"
                class="rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer"
                [class.bg-[#171513]]="uploadKind() === 'wearable'"
                [class.text-[#FAF8F5]]="uploadKind() === 'wearable'"
                [class.text-[#686259]]="uploadKind() !== 'wearable'"
              >
                Wearable Rig
              </button>
            </div>

            <label
              data-testid="upload-glb-trigger"
              class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">upload_file</mat-icon>
              <span>{{ uploading() ? 'Validating...' : 'Choose .GLB File' }}</span>
              <input
                type="file"
                accept=".glb,model/gltf-binary"
                (change)="onFileSelected($event)"
                data-testid="upload-glb-input"
                class="hidden"
              />
            </label>
          </div>
        </div>
      </section>

      <!-- MAIN SPLIT: ASSET LIBRARY LIST + LIVE 3D INSPECTOR & VALIDATION REPORT -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Asset Library List -->
        <div class="xl:col-span-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-semibold uppercase tracking-[0.16em] text-[#686259]">
              Studio Library ({{ assets().length }})
            </h2>
          </div>

          @if (assets().length === 0) {
            <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-8 text-center text-xs text-[#686259]">
              No 3D GLB assets registered for this storefront yet. Upload a <code>.glb</code> file above to inspect and attach it.
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (asset of assets(); track asset.id) {
                <button
                  type="button"
                  (click)="selectedAssetId.set(asset.id)"
                  [attr.data-testid]="'asset-card-' + asset.id"
                  class="w-full rounded-2xl border p-4 text-left transition-all cursor-pointer"
                  [class.border-[#B08948]]="activeAsset()?.id === asset.id"
                  [class.bg-[#FAF8F5]]="activeAsset()?.id === asset.id"
                  [class.border-[#171513]/10]="activeAsset()?.id !== asset.id"
                  [class.bg-[#FAF8F5]/75]="activeAsset()?.id !== asset.id"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium text-[#171513]">{{ asset.name }}</p>
                      <p class="mt-0.5 truncate font-mono text-[11px] text-[#686259]">
                        {{ asset.filename }} · {{ formatKb(asset.byteLength) }}
                      </p>
                    </div>
                    <span
                      class="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em]"
                      [class.text-[#1F5E3B]]="asset.report.valid"
                      [class.text-[#9A3412]]="!asset.report.valid"
                    >
                      {{ asset.report.valid ? 'Validated' : 'Needs Fix' }}
                    </span>
                  </div>

                  <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#686259] tabular-nums">
                    <span>
                      {{ asset.report.metrics.estimatedTriangles.toLocaleString() }} tris ·
                      {{ asset.report.metrics.meshCount }} meshes · {{ asset.kind }}
                    </span>
                    <span class="text-[10px] uppercase tracking-[0.1em]">
                      {{ storageLabel(asset) }} · {{ asset.linkedProductIds.length }} linked
                    </span>
                  </div>
                </button>
              }
            </div>
          }
        </div>

        <!-- Live 3D Preview + Validation Report + Product Linker -->
        <div class="xl:col-span-7 space-y-5">
          @if (activeAsset(); as asset) {
            <!-- Live 3D Stage -->
            <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
                    Interactive 3D Preview
                  </p>
                  <h3 class="font-display text-2xl font-medium text-[#171513]">{{ asset.name }}</h3>
                </div>

                <!-- Colorway Tint Swatch Tester -->
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                    Tint Test:
                  </span>
                  @for (t of previewTints; track t.hex) {
                    <button
                      type="button"
                      (click)="previewTintHex.set(t.hex)"
                      [attr.aria-label]="'Test tint ' + t.name"
                      [title]="t.name"
                      class="h-6 w-6 rounded-full border transition-transform cursor-pointer"
                      [style.backgroundColor]="t.hex"
                      [class.scale-110]="previewTintHex() === t.hex"
                      [class.ring-2]="previewTintHex() === t.hex"
                      [class.ring-[#B08948]]="previewTintHex() === t.hex"
                      [class.border-[#171513]/25]="true"
                    ></button>
                  }
                </div>
              </div>

              @if (previewProduct(); as previewProd) {
                <app-product-3d-viewer
                  [product]="previewProd"
                  [tintHex]="previewTintHex()"
                  stageHeightClass="h-[360px]"
                />
              }
            </div>

            <!-- glTF 2.0 Validation Report -->
            <div
              data-testid="glb-validation-report"
              class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 space-y-4"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <mat-icon
                    class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]"
                    [class.text-[#1F5E3B]]="asset.report.valid"
                    [class.text-[#9A3412]]="!asset.report.valid"
                  >
                    {{ asset.report.valid ? 'verified' : 'error_outline' }}
                  </mat-icon>
                  <h3 class="font-display text-xl font-medium text-[#171513]">
                    Validation Report · glTF {{ asset.report.metrics.gltfVersion ?? 'Unknown' }}
                  </h3>
                </div>
                <span class="font-mono text-[11px] text-[#686259]">
                  {{ formatKb(asset.byteLength) }}
                </span>
              </div>

              <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div class="rounded-xl bg-[#F4F1EC] p-3">
                  <dt class="text-[10px] uppercase tracking-[0.14em] text-[#686259]">Triangles</dt>
                  <dd class="mt-1 font-semibold tabular-nums text-[#171513]">
                    {{ asset.report.metrics.estimatedTriangles.toLocaleString() }}
                  </dd>
                </div>
                <div class="rounded-xl bg-[#F4F1EC] p-3">
                  <dt class="text-[10px] uppercase tracking-[0.14em] text-[#686259]">Meshes / Mats</dt>
                  <dd class="mt-1 font-semibold tabular-nums text-[#171513]">
                    {{ asset.report.metrics.meshCount }} / {{ asset.report.metrics.materialCount }}
                  </dd>
                </div>
                <div class="rounded-xl bg-[#F4F1EC] p-3">
                  <dt class="text-[10px] uppercase tracking-[0.14em] text-[#686259]">Primary Tint</dt>
                  <dd class="mt-1 font-semibold text-[#171513]">
                    {{ asset.report.metrics.hasPrimaryTintMaterial ? 'Detected' : 'Fallback' }}
                  </dd>
                </div>
                <div class="rounded-xl bg-[#F4F1EC] p-3">
                  <dt class="text-[10px] uppercase tracking-[0.14em] text-[#686259]">Textures / Skins</dt>
                  <dd class="mt-1 font-semibold tabular-nums text-[#171513]">
                    {{ asset.report.metrics.textureCount }} / {{ asset.report.metrics.skinCount }}
                  </dd>
                </div>
              </dl>

              @if (asset.report.errors.length > 0) {
                <div class="rounded-xl border border-[#9A3412]/25 bg-[#9A3412]/8 p-3.5 space-y-1">
                  <p class="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A3412]">
                    Validation Errors ({{ asset.report.errors.length }})
                  </p>
                  @for (err of asset.report.errors; track err.code) {
                    <p class="text-xs text-[#9A3412]">• {{ err.message }}</p>
                  }
                </div>
              }

              @if (asset.report.warnings.length > 0) {
                <div class="rounded-xl border border-[#B08948]/35 bg-[#B08948]/10 p-3.5 space-y-1">
                  <p class="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#947034]">
                    Optimization Notes ({{ asset.report.warnings.length }})
                  </p>
                  @for (warn of asset.report.warnings; track warn.code) {
                    <p class="text-xs text-[#524C44]">• {{ warn.message }}</p>
                  }
                </div>
              }

              <!-- Attach to Product Bar -->
              <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#171513]/10 pt-4">
                <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <select
                    [formControl]="attachProductControl"
                    aria-label="Select product to attach 3D asset"
                    class="h-10 flex-1 min-w-[180px] rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs"
                  >
                    <option value="">Attach to a product...</option>
                    @for (prod of vendorProducts(); track prod.id) {
                      <option [value]="prod.id">{{ prod.name }}</option>
                    }
                  </select>
                  <button
                    type="button"
                    (click)="attachToSelectedProduct(asset)"
                    [disabled]="!attachProductControl.value"
                    class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] disabled:opacity-45 cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">link</mat-icon>
                    <span>Attach Model</span>
                  </button>
                </div>

                @if (!asset.isBuiltInPreset) {
                  <button
                    type="button"
                    (click)="deleteAsset(asset)"
                    class="inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] hover:underline cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">delete_outline</mat-icon>
                    <span>Remove</span>
                  </button>
                }
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class Vendor3dAssetsPage {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly previewTints = PREVIEW_TINTS;
  protected readonly uploadKind = signal<AssetKind>('display');
  protected readonly uploading = signal<boolean>(false);
  protected readonly isDragOver = signal<boolean>(false);
  protected readonly selectedAssetId = signal<string | null>(null);
  protected readonly previewTintHex = signal<string>('#E8DFD1');
  protected readonly attachProductControl = new FormControl<string>('', { nonNullable: true });

  protected readonly vendorProducts = computed(() => {
    this.catalog.version();
    const v = this.auth.activeVendor();
    return v ? this.catalog.getVendorProductsAllStatuses(v.id) : [];
  });

  protected readonly assets = computed<Vendor3dAsset[]>(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getAssetsForVendor(v.id) : [];
  });

  protected readonly activeAsset = computed<Vendor3dAsset | null>(() => {
    const list = this.assets();
    if (list.length === 0) return null;
    const picked = this.selectedAssetId();
    return list.find((a) => a.id === picked) ?? list[0];
  });

  /**
   * Synthetic Product object passed into `app-product-3d-viewer` with unique `id`
   * so selecting a different GLB asset immediately reloads the Three.js stage.
   */
  protected readonly previewProduct = computed<Product | null>(() => {
    const asset = this.activeAsset();
    const vendor = this.auth.activeVendor();
    if (!asset || !vendor) return null;
    return {
      id: `preview-${asset.id}`,
      slug: `preview-${asset.id}`,
      name: asset.name,
      vendorId: vendor.id,
      categorySlug: 'fashion',
      price: 0,
      currency: 'USD',
      tagline: asset.filename,
      description: 'Live Vendor Studio 3D GLB preview',
      materials: 'glTF 2.0 PBR',
      primaryMaterial: 'cotton-linen',
      colorFamily: 'ivory-sand',
      dimensions: 'Normalized 1:1 studio scale',
      editionNote: '3D Validation Stage',
      imageUrl: vendor.logoUrl || '/assets/products/shemma-overcoat.jpg',
      fallbackTone: this.previewTintHex(),
      modelUrl: asset.assetUrl,
      displayModelUrl: asset.assetUrl,
      lodModelUrl: asset.assetUrl,
      lodDisplayModelUrl: asset.assetUrl,
      proceduralType: 'ceramic-vessel',
      featuredIn3D: true,
      isNewArrival: false,
      isFeaturedInAtrium: false,
      sizes: ['One Size'],
      variants: [
        {
          id: 'preview-var',
          name: 'Preview Tint',
          swatchHex: this.previewTintHex(),
          threeTintHex: this.previewTintHex(),
          priceDelta: 0,
          inStock: true,
        },
      ],
    };
  });

  protected formatKb(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  protected storageLabel(asset: Vendor3dAsset): string {
    if (asset.isBuiltInPreset) return 'Catalog Preset';
    if (asset.persistedInIndexedDb) return 'Saved Locally (IndexedDB)';
    return asset.isLocalSessionBlob ? 'Session Blob' : 'Cloud / Server Storage';
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);
  }

  protected async onDropFile(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.glb')) {
      this.showroom.notify('Please drop a binary .glb file.');
      return;
    }
    await this.processUploadFile(file);
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      await this.processUploadFile(file);
    } finally {
      if (input) input.value = '';
    }
  }

  private async processUploadFile(file: File): Promise<void> {
    const vendor = this.auth.activeVendor();
    if (!vendor) return;
    this.uploading.set(true);
    try {
      const asset = await this.studio.uploadGlbFile(vendor.id, file, this.uploadKind());
      this.selectedAssetId.set(asset.id);
      this.showroom.notify(
        asset.report.valid
          ? `3D GLB "${asset.filename}" passed validation & persisted.`
          : `3D GLB "${asset.filename}" analyzed with ${asset.report.errors.length} error(s).`,
      );
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    } finally {
      this.uploading.set(false);
    }
  }

  protected async attachToSelectedProduct(asset: Vendor3dAsset): Promise<void> {
    const vendor = this.auth.activeVendor();
    const productId = this.attachProductControl.value;
    if (!vendor || !productId) return;
    try {
      const ok = await this.studio.attachAssetToProduct(vendor.id, asset.id, productId);
      if (ok) {
        this.showroom.notify(`Attached "${asset.filename}" live to product.`);
        this.attachProductControl.setValue('');
      }
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async deleteAsset(asset: Vendor3dAsset): Promise<void> {
    try {
      await this.studio.deleteUploadedAsset(asset.id);
      if (this.selectedAssetId() === asset.id) {
        this.selectedAssetId.set(null);
      }
      this.showroom.notify(`Removed "${asset.filename}" from uploaded assets.`);
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }
}
