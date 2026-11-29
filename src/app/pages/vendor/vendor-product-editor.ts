import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CategorySlug,
  COLOR_FAMILY_LABELS,
  MATERIAL_LABELS,
  ProceduralDisplayType,
  Product,
  ProductColorFamily,
  ProductMaterialCategory,
  ProductVariant,
} from '../../models/marketplace';
import { buildSku } from '../../models/platform';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

const BUILTIN_MODEL_PRESETS: readonly {
  label: string;
  modelUrl: string;
  proceduralType: ProceduralDisplayType;
}[] = [
  {
    label: 'Shemma Tailored Overcoat GLB',
    modelUrl: '/assets/models/shemma-overcoat.glb',
    proceduralType: 'overcoat-mannequin',
  },
  {
    label: 'Sculpted Leather Jacket GLB',
    modelUrl: '/assets/models/obsidian-blazer.glb',
    proceduralType: 'blazer-mannequin',
  },
  {
    label: 'Saddle Leather Tote GLB',
    modelUrl: '/assets/models/saddle-tote.glb',
    proceduralType: 'structured-tote',
  },
  {
    label: 'Heritage Chelsea Boot GLB',
    modelUrl: '/assets/models/chelsea-boot.glb',
    proceduralType: 'chelsea-boot',
  },
  {
    label: 'Gold Solstice Cuff GLB',
    modelUrl: '/assets/models/solstice-cuff.glb',
    proceduralType: 'sculpted-cuff',
  },
  {
    label: 'Ceramic Amphora Vessel GLB',
    modelUrl: '/assets/models/ceramic-amphora.glb',
    proceduralType: 'ceramic-vessel',
  },
];

const GALLERY_PRESETS: readonly { label: string; url: string }[] = [
  { label: 'Overcoat Editorial', url: '/assets/products/shemma-overcoat.jpg' },
  { label: 'Blazer Tailoring', url: '/assets/products/obsidian-blazer.jpg' },
  { label: 'Linen Tunic', url: '/assets/products/linen-tunic-shirt.jpg' },
  { label: 'Leather Tote', url: '/assets/products/saddle-tote.jpg' },
  { label: 'Ceramic Amphora', url: '/assets/products/ceramic-amphora.jpg' },
  { label: 'Gold Cuff', url: '/assets/products/solstice-cuff.jpg' },
];

type VariantFormGroup = FormGroup<{
  id: FormControl<string>;
  name: FormControl<string>;
  swatchHex: FormControl<string>;
  threeTintHex: FormControl<string>;
  priceDelta: FormControl<number>;
  sku: FormControl<string>;
  stockQuantity: FormControl<number>;
  lowStockThreshold: FormControl<number>;
}>;

@Component({
  selector: 'app-vendor-product-editor',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-product-editor" class="space-y-6 pb-12">
      <!-- HEADER -->
      <header class="flex flex-wrap items-center justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <a
            routerLink="/vendor/dashboard/products"
            class="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#947034] hover:text-[#171513]"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">arrow_back</mat-icon>
            <span>Back to Products</span>
          </a>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            {{ editingProductId() ? 'Edit Product' : 'Create New Product' }}
          </h1>
          <p class="mt-0.5 text-xs text-[#686259]">
            Configure photography, pricing, sizes, colorway variants, SKUs, and 3D GLB display assets.
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            (click)="saveProduct('draft')"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/16 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948] cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">save</mat-icon>
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            data-testid="product-editor-publish-btn"
            (click)="saveProduct('published')"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">publish</mat-icon>
            <span>Publish to Marketplace</span>
          </button>
        </div>
      </header>

      @if (validationMessage()) {
        <div class="rounded-xl border border-[#9A3412]/30 bg-[#9A3412]/8 px-4 py-3 text-xs text-[#9A3412]">
          {{ validationMessage() }}
        </div>
      }

      <form [formGroup]="productForm" class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- LEFT COLUMN (Core Info, Media, Variants) -->
        <div class="xl:col-span-8 space-y-6">
          <!-- 1. CORE DETAILS -->
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <h2 class="font-display text-2xl font-medium text-[#171513]">01. Product Details</h2>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label for="pe-name" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Product Title
                </label>
                <input
                  id="pe-name"
                  type="text"
                  formControlName="name"
                  data-testid="product-editor-name"
                  placeholder="e.g. Lalibela Handwoven Shawl Coat"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>

              <div class="sm:col-span-2">
                <label for="pe-tagline" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Editorial Tagline
                </label>
                <input
                  id="pe-tagline"
                  type="text"
                  formControlName="tagline"
                  data-testid="product-editor-tagline"
                  placeholder="Double-faced highland cotton with concealed horn closures"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>

              <div class="sm:col-span-2">
                <label for="pe-desc" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Description &amp; Craft Notes
                </label>
                <textarea
                  id="pe-desc"
                  rows="3"
                  formControlName="description"
                  data-testid="product-editor-description"
                  class="mt-1.5 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] p-3.5 text-sm"
                ></textarea>
              </div>

              <div>
                <label for="pe-materials" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Materials Summary
                </label>
                <input
                  id="pe-materials"
                  type="text"
                  formControlName="materials"
                  placeholder="100% Hand-spun Ethiopian highland cotton"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>

              <div>
                <label for="pe-dimensions" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Dimensions / Fit Notes
                </label>
                <input
                  id="pe-dimensions"
                  type="text"
                  formControlName="dimensions"
                  placeholder="Relaxed architectural silhouette · 118 cm length"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm"
                />
              </div>
            </div>
          </section>

          <!-- 2. MULTI-IMAGE GALLERY -->
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-display text-2xl font-medium text-[#171513]">02. Product Photography</h2>
                <p class="text-xs text-[#686259]">
                  Upload multiple studio images, add URLs, or pick curated presets. First image serves as the cover.
                </p>
              </div>
              <label
                class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">upload</mat-icon>
                <span>Upload Images</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  (change)="onGalleryFilesSelected($event)"
                  class="hidden"
                />
              </label>
            </div>

            <!-- Active Gallery Grid -->
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              @for (imgUrl of galleryImages(); track imgUrl; let i = $index) {
                <div
                  class="group relative overflow-hidden rounded-xl border bg-[#EFEAE2]"
                  [class.border-[#B08948]]="i === 0"
                  [class.border-[#171513]/12]="i > 0"
                >
                  <img
                    [src]="imgUrl"
                    [alt]="'Product photo ' + (i + 1)"
                    referrerpolicy="no-referrer"
                    class="h-28 w-full object-cover"
                  />
                  <div class="flex items-center justify-between bg-[#FAF8F5] px-2 py-1.5 text-[10px]">
                    @if (i === 0) {
                      <span class="font-semibold uppercase tracking-[0.1em] text-[#947034]">Cover</span>
                    } @else {
                      <button
                        type="button"
                        (click)="setCoverImage(i)"
                        class="font-semibold text-[#524C44] hover:text-[#171513] cursor-pointer"
                      >
                        Set Cover
                      </button>
                    }
                    @if (galleryImages().length > 1) {
                      <button
                        type="button"
                        (click)="removeGalleryImage(i)"
                        aria-label="Remove image"
                        class="text-[#9A3412] hover:text-[#171513] cursor-pointer"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">close</mat-icon>
                      </button>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- Add Image URL + Quick Presets -->
            <div class="flex flex-wrap gap-2">
              <input
                type="url"
                [formControl]="imageUrlInput"
                placeholder="Paste image URL (/assets/products/... or https://...)"
                class="h-10 flex-1 min-w-[200px] rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              />
              <button
                type="button"
                (click)="addImageUrl()"
                class="rounded-xl border border-[#171513]/15 px-3.5 py-2 text-xs font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
              >
                Add URL
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span class="text-[#686259]">Quick studio photos:</span>
              @for (preset of galleryPresets; track preset.url) {
                <button
                  type="button"
                  (click)="addPresetImage(preset.url)"
                  class="rounded-lg border border-[#171513]/12 bg-[#F4F1EC] px-2.5 py-1 text-[#524C44] hover:border-[#B08948] hover:text-[#171513] cursor-pointer"
                >
                  + {{ preset.label }}
                </button>
              }
            </div>
          </section>

          <!-- 3. VARIANTS, COLORWAYS, SKUs & OPENING STOCK -->
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-display text-2xl font-medium text-[#171513]">03. Colorways, Variants &amp; SKUs</h2>
                <p class="text-xs text-[#686259]">
                  Each colorway syncs its 3D tint hex directly to the 3D viewer and tracks stock in Inventory.
                </p>
              </div>
              <button
                type="button"
                data-testid="add-variant-row-btn"
                (click)="addVariantRow()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/16 px-3.5 py-2 text-xs font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
                <span>Add Variant</span>
              </button>
            </div>

            <div formArrayName="variants" class="space-y-3">
              @for (group of variantGroups(); track group; let i = $index) {
                <div
                  [formGroupName]="i"
                  class="rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-4 space-y-3"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Variant 0{{ i + 1 }}
                    </span>
                    @if (variantsArray.length > 1) {
                      <button
                        type="button"
                        (click)="removeVariantRow(i)"
                        class="text-[11px] font-semibold text-[#9A3412] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    }
                  </div>

                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                    <label class="lg:col-span-2 block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        Colorway Name
                      </span>
                      <input
                        type="text"
                        formControlName="name"
                        placeholder="Raw Ivory"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] px-2.5 text-xs"
                      />
                    </label>
                    <label class="lg:col-span-2 block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        SKU Code
                      </span>
                      <input
                        type="text"
                        formControlName="sku"
                        placeholder="Auto-generated if blank"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] px-2.5 font-mono text-xs"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        Swatch Hex
                      </span>
                      <input
                        type="color"
                        formControlName="swatchHex"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] p-0.5 cursor-pointer"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        3D Tint Hex
                      </span>
                      <input
                        type="color"
                        formControlName="threeTintHex"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] p-0.5 cursor-pointer"
                      />
                    </label>
                  </div>

                  <div class="grid grid-cols-3 gap-3">
                    <label class="block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        Price Delta (USD)
                      </span>
                      <input
                        type="number"
                        formControlName="priceDelta"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] px-2.5 text-xs tabular-nums"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        Stock Qty
                      </span>
                      <input
                        type="number"
                        min="0"
                        formControlName="stockQuantity"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] px-2.5 text-xs tabular-nums"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                        Low-Stock Alert
                      </span>
                      <input
                        type="number"
                        min="1"
                        formControlName="lowStockThreshold"
                        class="mt-1 h-9 w-full rounded-lg border border-[#171513]/14 bg-[#FAF8F5] px-2.5 text-xs tabular-nums"
                      />
                    </label>
                  </div>
                </div>
              }
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN (Pricing, Organization, Sizes, 3D Model) -->
        <div class="xl:col-span-4 space-y-6">
          <!-- PRICING & SIZES -->
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <h2 class="font-display text-2xl font-medium text-[#171513]">Pricing &amp; Classification</h2>

            <div>
              <label for="pe-price" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Base Price (USD)
              </label>
              <input
                id="pe-price"
                type="number"
                min="1"
                formControlName="price"
                data-testid="product-editor-price"
                class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3.5 text-sm font-semibold tabular-nums"
              />
            </div>

            <div>
              <label for="pe-cat" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Category
              </label>
              <select
                id="pe-cat"
                formControlName="categorySlug"
                class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-sm"
              >
                @for (cat of categories; track cat.slug) {
                  <option [value]="cat.slug">{{ cat.name }}</option>
                }
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="pe-mat" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Material Family
                </label>
                <select
                  id="pe-mat"
                  formControlName="primaryMaterial"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-2.5 text-xs"
                >
                  @for (opt of materialOptions; track opt.key) {
                    <option [value]="opt.key">{{ opt.label }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="pe-color" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Color Family
                </label>
                <select
                  id="pe-color"
                  formControlName="colorFamily"
                  class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-2.5 text-xs"
                >
                  @for (opt of colorOptions; track opt.key) {
                    <option [value]="opt.key">{{ opt.label }}</option>
                  }
                </select>
              </div>
            </div>

            <div>
              <label for="pe-sizes" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Available Sizes (comma-separated)
              </label>
              <input
                id="pe-sizes"
                type="text"
                formControlName="sizesText"
                placeholder="S, M, L, XL or One Size"
                class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              />
            </div>

            <div>
              <label for="pe-edition" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Edition Note
              </label>
              <input
                id="pe-edition"
                type="text"
                formControlName="editionNote"
                placeholder="Numbered studio edition"
                class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-3 text-xs"
              />
            </div>
          </section>

          <!-- 3D MODEL ATTACHMENT -->
          <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="font-display text-2xl font-medium text-[#171513]">3D Display GLB</h2>
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px] text-[#B08948]">view_in_ar</mat-icon>
            </div>
            <p class="text-xs text-[#686259]">
              Attach a validated vendor GLB asset or choose a verified Gebeya 3D template.
            </p>

            <div>
              <label for="pe-model" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                Linked 3D Model
              </label>
              <select
                id="pe-model"
                formControlName="modelUrl"
                class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] px-2.5 text-xs"
              >
                @if (vendorAssets().length > 0) {
                  <optgroup label="Vendor Studio 3D Assets">
                    @for (asset of vendorAssets(); track asset.id) {
                      <option [value]="asset.assetUrl">{{ asset.name }} ({{ asset.filename }})</option>
                    }
                  </optgroup>
                }
                <optgroup label="Verified Gebeya 3D Templates">
                  @for (preset of modelPresets; track preset.modelUrl) {
                    <option [value]="preset.modelUrl">{{ preset.label }}</option>
                  }
                </optgroup>
              </select>
            </div>

            <div class="rounded-xl border border-dashed border-[#171513]/18 bg-[#F4F1EC] p-3.5 space-y-2">
              <p class="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#171513]">
                Or Upload New .GLB Inline
              </p>
              <input
                type="file"
                accept=".glb,model/gltf-binary"
                (change)="onInlineGlbUpload($event)"
                class="block w-full text-[11px] text-[#686259] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#171513] file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#FAF8F5]"
              />
              @if (glbUploadFeedback(); as fb) {
                <p
                  class="text-[11px]"
                  [class.text-[#1F5E3B]]="fb.valid"
                  [class.text-[#9A3412]]="!fb.valid"
                >
                  {{ fb.message }}
                </p>
              }
            </div>

            <a
              routerLink="/vendor/dashboard/assets-3d"
              class="inline-flex items-center gap-1 text-xs font-semibold text-[#947034] hover:text-[#171513]"
            >
              <span>Inspect &amp; preview in 3D Asset Manager</span>
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">arrow_forward</mat-icon>
            </a>
          </section>
        </div>
      </form>
    </div>
  `,
})
export class VendorProductEditorPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly categories = this.catalog.getCategories();
  protected readonly modelPresets = BUILTIN_MODEL_PRESETS;
  protected readonly galleryPresets = GALLERY_PRESETS;
  protected readonly materialOptions = (
    Object.keys(MATERIAL_LABELS) as ProductMaterialCategory[]
  ).map((key) => ({ key, label: MATERIAL_LABELS[key] }));
  protected readonly colorOptions = (
    Object.keys(COLOR_FAMILY_LABELS) as ProductColorFamily[]
  ).map((key) => ({ key, label: COLOR_FAMILY_LABELS[key] }));

  protected readonly editingProductId = signal<string | null>(null);
  protected readonly existingProduct = signal<Product | null>(null);
  protected readonly galleryImages = signal<string[]>(['/assets/products/shemma-overcoat.jpg']);
  protected readonly validationMessage = signal<string | null>(null);
  protected readonly isSaving = signal<boolean>(false);
  protected readonly glbUploadFeedback = signal<{ valid: boolean; message: string } | null>(null);
  protected readonly imageUrlInput = new FormControl<string>('', { nonNullable: true });

  protected readonly vendorAssets = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getAssetsForVendor(v.id) : [];
  });

  protected readonly productForm = new FormGroup({
    name: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    tagline: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    description: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    materials: new FormControl<string>('Hand-loomed Ethiopian highland cotton', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    dimensions: new FormControl<string>('Tailored architectural proportion', { nonNullable: true }),
    editionNote: new FormControl<string>('Numbered Atelier Edition', { nonNullable: true }),
    price: new FormControl<number>(320, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    categorySlug: new FormControl<CategorySlug>('fashion', { nonNullable: true }),
    primaryMaterial: new FormControl<ProductMaterialCategory>('cotton-linen', {
      nonNullable: true,
    }),
    colorFamily: new FormControl<ProductColorFamily>('ivory-sand', { nonNullable: true }),
    sizesText: new FormControl<string>('S, M, L, XL', { nonNullable: true }),
    modelUrl: new FormControl<string>('/assets/models/shemma-overcoat.glb', { nonNullable: true }),
    variants: new FormArray<VariantFormGroup>([]),
  });

  protected readonly selectedVendorAssetId = signal<string | null>(null);

  protected get variantsArray(): FormArray<VariantFormGroup> {
    return this.productForm.controls.variants;
  }

  protected variantGroups(): VariantFormGroup[] {
    return this.variantsArray.controls;
  }

  ngOnInit(): void {
    const productId = this.route.snapshot.paramMap.get('productId');
    if (productId) {
      const found = this.catalog.getProductById(productId);
      const vendor = this.auth.activeVendor();
      if (found && vendor && found.vendorId === vendor.id) {
        this.editingProductId.set(found.id);
        this.existingProduct.set(found);
        this.hydrateFromProduct(found);
        return;
      }
    }
    this.addVariantRow({
      id: `var-${Date.now().toString(36)}-1`,
      name: 'Raw Ivory',
      swatchHex: '#EDE6D8',
      threeTintHex: '#EAE1D2',
      priceDelta: 0,
      sku: '',
      stockQuantity: 8,
      lowStockThreshold: 3,
    });
  }

  private hydrateFromProduct(p: Product): void {
    this.productForm.patchValue({
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      materials: p.materials,
      dimensions: p.dimensions,
      editionNote: p.editionNote,
      price: p.price,
      categorySlug: p.categorySlug,
      primaryMaterial: p.primaryMaterial,
      colorFamily: p.colorFamily,
      sizesText: p.sizes.join(', '),
      modelUrl: p.displayModelUrl ?? p.modelUrl ?? '/assets/models/shemma-overcoat.glb',
    });
    this.selectedVendorAssetId.set(p.vendorAssetId ?? null);

    const imgs =
      p.galleryImages && p.galleryImages.length > 0 ? [...p.galleryImages] : [p.imageUrl];
    this.galleryImages.set(imgs);

    this.variantsArray.clear();
    for (const v of p.variants) {
      const stock = this.inventoryApi.getVariantStock(p, v.id);
      this.addVariantRow({
        id: v.id,
        name: v.name,
        swatchHex: v.swatchHex,
        threeTintHex: v.threeTintHex,
        priceDelta: v.priceDelta,
        sku: v.sku ?? buildSku(p.slug, v.name),
        stockQuantity: stock.availableQuantity,
        lowStockThreshold: v.lowStockThreshold ?? stock.lowStockThreshold ?? 3,
      });
    }
  }

  protected addVariantRow(seed?: {
    id: string;
    name: string;
    swatchHex: string;
    threeTintHex: string;
    priceDelta: number;
    sku: string;
    stockQuantity: number;
    lowStockThreshold: number;
  }): void {
    const idx = this.variantsArray.length + 1;
    const group: VariantFormGroup = new FormGroup({
      id: new FormControl<string>(seed?.id ?? `var-${Date.now().toString(36)}-${idx}`, {
        nonNullable: true,
      }),
      name: new FormControl<string>(seed?.name ?? `Edition ${idx}`, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      swatchHex: new FormControl<string>(seed?.swatchHex ?? '#2B2623', { nonNullable: true }),
      threeTintHex: new FormControl<string>(seed?.threeTintHex ?? '#3A332E', { nonNullable: true }),
      priceDelta: new FormControl<number>(seed?.priceDelta ?? 0, { nonNullable: true }),
      sku: new FormControl<string>(seed?.sku ?? '', { nonNullable: true }),
      stockQuantity: new FormControl<number>(seed?.stockQuantity ?? 6, {
        nonNullable: true,
        validators: [Validators.min(0)],
      }),
      lowStockThreshold: new FormControl<number>(seed?.lowStockThreshold ?? 3, {
        nonNullable: true,
        validators: [Validators.min(1)],
      }),
    });
    this.variantsArray.push(group);
  }

  protected removeVariantRow(index: number): void {
    if (this.variantsArray.length <= 1) return;
    this.variantsArray.removeAt(index);
  }

  protected onGalleryFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const files = input?.files;
    if (!files || files.length === 0) return;
    for (let i = 0; i < files.length; i++) {
      const file = files.item(i);
      if (!file) continue;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.galleryImages.update((imgs) => [...imgs, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    }
    input.value = '';
  }

  protected addImageUrl(): void {
    const url = this.imageUrlInput.value.trim();
    if (!url) return;
    this.galleryImages.update((imgs) => [...imgs, url]);
    this.imageUrlInput.setValue('');
  }

  protected addPresetImage(url: string): void {
    if (!this.galleryImages().includes(url)) {
      this.galleryImages.update((imgs) => [...imgs, url]);
    }
  }

  protected setCoverImage(index: number): void {
    this.galleryImages.update((imgs) => {
      const target = imgs[index];
      if (!target) return imgs;
      return [target, ...imgs.filter((_, i) => i !== index)];
    });
  }

  protected removeGalleryImage(index: number): void {
    this.galleryImages.update((imgs) => imgs.filter((_, i) => i !== index));
  }

  protected async onInlineGlbUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    const vendor = this.auth.activeVendor();
    if (!file || !vendor) return;
    const asset = await this.studio.uploadGlbFile(vendor.id, file, 'display');
    this.productForm.controls.modelUrl.setValue(asset.assetUrl);
    this.selectedVendorAssetId.set(asset.uuid ?? asset.id);
    this.glbUploadFeedback.set({
      valid: asset.report.valid,
      message: asset.report.valid
        ? `Validated ${asset.filename} (${asset.report.metrics.estimatedTriangles.toLocaleString()} tris) and attached.`
        : `${asset.filename} uploaded with ${asset.report.errors.length} validation error(s). Inspect in 3D Assets.`,
    });
    input.value = '';
  }

  protected async saveProduct(status: 'published' | 'draft'): Promise<void> {
    if (this.isSaving()) return;
    this.validationMessage.set(null);
    const vendor = this.auth.activeVendor();
    if (!vendor) return;

    if (this.productForm.invalid || this.variantsArray.length === 0) {
      this.productForm.markAllAsTouched();
      this.validationMessage.set(
        'Please complete the product title, tagline, description, base price, and at least one colorway variant.',
      );
      return;
    }

    const raw = this.productForm.getRawValue();
    const existing = this.existingProduct();
    const slug =
      existing?.slug ??
      `${raw.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'piece'}-${Date.now().toString(36).slice(-4)}`;
    const productId = existing?.id ?? `prod-v-${Date.now().toString(36)}`;

    const sizes = raw.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const variants: ProductVariant[] = raw.variants.map((v) => ({
      id: v.id,
      name: v.name.trim() || 'Standard',
      swatchHex: v.swatchHex,
      threeTintHex: v.threeTintHex,
      priceDelta: Number(v.priceDelta) || 0,
      inStock: (Number(v.stockQuantity) || 0) > 0,
      stockQuantity: Math.max(0, Math.floor(Number(v.stockQuantity) || 0)),
      sku: v.sku.trim() || buildSku(slug, v.name || 'STD'),
      lowStockThreshold: Math.max(1, Math.floor(Number(v.lowStockThreshold) || 3)),
    }));

    const gallery = this.galleryImages().length > 0
      ? [...this.galleryImages()]
      : ['/assets/products/shemma-overcoat.jpg'];
    const matchedPreset = this.modelPresets.find((m) => m.modelUrl === raw.modelUrl);

    const product: Product = {
      ...(existing ?? {}),
      id: productId,
      slug,
      name: raw.name.trim(),
      vendorId: vendor.id,
      categorySlug: raw.categorySlug,
      price: Math.max(1, Math.round(Number(raw.price) || 1)),
      currency: 'USD',
      tagline: raw.tagline.trim(),
      description: raw.description.trim(),
      materials: raw.materials.trim(),
      primaryMaterial: raw.primaryMaterial,
      colorFamily: raw.colorFamily,
      dimensions: raw.dimensions.trim() || 'Studio proportion',
      editionNote: raw.editionNote.trim() || 'Atelier Edition',
      imageUrl: gallery[0],
      galleryImages: gallery,
      fallbackTone: variants[0]?.swatchHex ?? '#D8CFC2',
      modelUrl: raw.modelUrl,
      displayModelUrl: raw.modelUrl,
      lodModelUrl: raw.modelUrl,
      lodDisplayModelUrl: raw.modelUrl,
      proceduralType: matchedPreset?.proceduralType ?? existing?.proceduralType ?? 'overcoat-mannequin',
      featuredIn3D: true,
      isNewArrival: true,
      isFeaturedInAtrium: existing?.isFeaturedInAtrium ?? false,
      sizes: sizes.length > 0 ? sizes : ['One Size'],
      variants,
      status,
      vendorAssetId: matchedPreset ? undefined : (this.selectedVendorAssetId() ?? existing?.vendorAssetId),
      modelRepresentation: 'exact',
      sellerAssetMetadata: {
        providedBySeller: true,
        attributionNote: `Managed by ${vendor.name} in Gebeya Vendor Studio`,
      },
    };

    this.isSaving.set(true);
    try {
      const saved = await this.catalog.createOrUpdateProductRemote(product, !existing);
      this.showroom.notify(
        status === 'published'
          ? `"${saved.name}" published live to Gebeya Marketplace & 3D Studio.`
          : `"${saved.name}" saved as Draft.`,
      );
      void this.router.navigate(['/vendor/dashboard/products']);
    } catch (err) {
      this.validationMessage.set(extractHttpErrorMessage(err));
    } finally {
      this.isSaving.set(false);
    }
  }
}
