import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { COLOR_FAMILY_LABELS, MATERIAL_LABELS, Product } from '../models/marketplace';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { INVENTORY_API } from '../services/marketplace-api';
import { MarketplaceEngagementStore } from '../services/marketplace-engagement';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-compare-page',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main data-testid="compare-page" class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
        <div class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#686259]">
            <a routerLink="/" class="hover:text-[#171513]">{{ prefs.t('grandAtrium') }}</a>
            <span>/</span>
            <span class="text-[#171513]">{{ prefs.t('compareProductsTitle') }}</span>
          </nav>

          <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Gebeya Atelier Matrix
              </p>
              <h1 class="mt-1 font-display text-4xl font-medium text-[#171513]">
                {{ prefs.t('compareProductsTitle') }}
              </h1>
              <p class="mt-1 text-xs text-[#686259]">
                Compare up to 4 pieces side by side across pricing ({{ prefs.currency() }}), craftsmanship, sizing, live stock, and 3D model availability.
              </p>
            </div>

            @if (products().length > 0) {
              <div class="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  (click)="highlightDiffs.set(!highlightDiffs())"
                  data-testid="compare-highlight-diffs-btn"
                  class="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
                  [class.border-[#B08948]]="highlightDiffs()"
                  [class.bg-[#171513]]="highlightDiffs()"
                  [class.text-[#FAF8F5]]="highlightDiffs()"
                  [class.border-[#171513]/15]="!highlightDiffs()"
                  [class.bg-[#F4F1EC]]="!highlightDiffs()"
                  [class.text-[#171513]]="!highlightDiffs()"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">difference</mat-icon>
                  <span>{{ prefs.t('highlightDifferences') }}</span>
                </button>
                <button
                  type="button"
                  (click)="engagement.clearCompare()"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3.5 py-2 text-xs font-medium text-[#686259] hover:text-[#171513] cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">delete_sweep</mat-icon>
                  <span>{{ prefs.t('clearAction') }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        @if (products().length === 0) {
          <div class="mx-auto max-w-xl rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-10 text-center">
            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F1EC] text-[#947034]">
              <mat-icon class="!text-[24px] !w-[24px] !h-[24px] !leading-[24px]">compare_arrows</mat-icon>
            </div>
            <h2 class="mt-4 font-display text-3xl font-medium text-[#171513]">
              {{ prefs.t('compareEmptyTitle') }}
            </h2>
            <p class="mt-2 text-sm text-[#686259]">
              {{ prefs.t('compareEmptyBody') }}
            </p>
            <div class="mt-6 flex flex-wrap justify-center gap-3">
              <a
                routerLink="/categories/fashion"
                class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">checkroom</mat-icon>
                <span>{{ prefs.t('fashion') }}</span>
              </a>
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>{{ prefs.t('browseVendors') }}</span>
              </a>
            </div>
          </div>
        } @else {
          <div class="overflow-x-auto rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] shadow-xs">
            <table class="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-[#171513]/10">
                  <th class="w-44 bg-[#F4F1EC]/70 p-5 align-bottom text-[10px] font-semibold uppercase tracking-[0.18em] text-[#686259]">
                    Specification
                  </th>
                  @for (prod of products(); track prod.id) {
                    <th class="min-w-[220px] border-l border-[#171513]/8 p-5 align-top font-normal">
                      <div class="flex justify-end">
                        <button
                          type="button"
                          (click)="engagement.removeFromCompare(prod.id)"
                          [attr.aria-label]="'Remove ' + prod.name"
                          class="inline-flex items-center gap-1 text-[11px] text-[#686259] hover:text-[#9A3412] cursor-pointer"
                        >
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">close</mat-icon>
                          <span>Remove</span>
                        </button>
                      </div>
                      <a [routerLink]="['/products', prod.slug]" class="mt-2 block group">
                        <div class="aspect-[4/3] overflow-hidden rounded-2xl bg-[#EAE5DD]">
                          <img
                            [src]="prod.imageUrl"
                            [alt]="prod.name"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <p class="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B08948]">
                          {{ vendorName(prod.vendorId) }}
                        </p>
                        <h2 class="mt-0.5 font-display text-xl font-medium text-[#171513] group-hover:text-[#947034]">
                          {{ prod.name }}
                        </h2>
                      </a>
                      <div class="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          (click)="addToBag(prod)"
                          [disabled]="!productStock(prod).inStock"
                          class="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#171513] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-40 cursor-pointer"
                        >
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#E4C992]">shopping_bag</mat-icon>
                          <span>{{ prefs.t('addToBag') }}</span>
                        </button>
                        <a
                          [routerLink]="['/try-on', prod.slug]"
                          class="inline-flex items-center justify-center rounded-xl border border-[#171513]/15 px-2.5 py-2 text-[#171513] hover:border-[#B08948]"
                          [title]="prefs.t('tryOnInStudio')"
                          [attr.aria-label]="'Open ' + prod.name + ' in Model View Studio'"
                        >
                          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">view_in_ar</mat-icon>
                        </a>
                      </div>
                    </th>
                  }
                </tr>
              </thead>

              <tbody class="divide-y divide-[#171513]/8">
                <!-- Price -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('price')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Price ({{ prefs.currency() }})
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 font-display text-xl font-medium tabular-nums text-[#171513]">
                      {{ prefs.formatPrice(prod.price) }}
                    </td>
                  }
                </tr>

                <!-- Category -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('category')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Department
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 text-[#171513]">
                      {{ categoryName(prod.categorySlug) }}
                    </td>
                  }
                </tr>

                <!-- Availability -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('stock')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Live Stock
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 tabular-nums font-semibold">
                      @if (productStock(prod); as st) {
                        <span
                          [class.text-[#1F5E3B]]="st.inStock && !st.lowStock"
                          [class.text-[#946218]]="st.inStock && st.lowStock"
                          [class.text-[#9A3412]]="!st.inStock"
                        >
                          {{ st.inStock ? st.availableQuantity + ' units available' : prefs.t('outOfStock') }}
                        </span>
                      }
                    </td>
                  }
                </tr>

                <!-- Materials -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('materials')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('materialsLabel') }}
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 text-[#524C44]">
                      <p class="font-medium text-[#171513]">{{ materialLabel(prod.primaryMaterial) }}</p>
                      <p class="mt-0.5 text-[11px]">{{ prod.materials }}</p>
                    </td>
                  }
                </tr>

                <!-- Finishes / Swatches -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('finishes')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('finishAndColorway') }}
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5">
                      <div class="flex flex-wrap gap-1.5">
                        @for (v of prod.variants; track v.id) {
                          <span class="inline-flex items-center gap-1 rounded-lg border border-[#171513]/12 bg-[#F4F1EC] px-2 py-1 text-[11px]">
                            <span class="h-2.5 w-2.5 rounded-full border border-[#171513]/20" [style.backgroundColor]="v.swatchHex"></span>
                            <span>{{ v.name }}</span>
                          </span>
                        }
                      </div>
                    </td>
                  }
                </tr>

                <!-- Sizes -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('sizes')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('sizeAndFit') }}
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 text-[#524C44]">
                      {{ prod.sizes.join(' · ') }}
                    </td>
                  }
                </tr>

                <!-- Dimensions -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('dimensions')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('dimensionsLabel') }}
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 text-[#524C44]">
                      {{ prod.dimensions }}
                    </td>
                  }
                </tr>

                <!-- Color Family -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('colorFamily')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Palette Family
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5 text-[#524C44]">
                      {{ colorLabel(prod.colorFamily) }}
                    </td>
                  }
                </tr>

                <!-- 3D Model Verification -->
                <tr [class.bg-[#B08948]/8]="highlightDiffs() && rowDiffers('modelRep')">
                  <th class="bg-[#F4F1EC]/60 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('previewStatusLabel') }}
                  </th>
                  @for (prod of products(); track prod.id) {
                    <td class="border-l border-[#171513]/8 px-5 py-3.5">
                      @if (prod.modelRepresentation === 'exact') {
                        <span class="inline-flex items-center gap-1 font-semibold text-[#1F5E3B]">
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">verified</mat-icon>
                          <span>{{ prefs.t('exactModelBadge') }}</span>
                        </span>
                      } @else {
                        <span class="text-[#686259]">{{ prefs.t('illustrativeShort') }}</span>
                      }
                    </td>
                  }
                </tr>
              </tbody>
            </table>
          </div>
        }
      </section>
    </main>
  `,
})
export class ComparePage {
  protected readonly engagement = inject(MarketplaceEngagementStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Compare Pieces',
      description: 'Side-by-side comparison of luxury products on Gebeya 3D.',
      canonicalPath: '/compare',
      robots: 'noindex, follow',
    });
  }
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly highlightDiffs = signal<boolean>(false);

  protected readonly products = computed(() => {
    this.inventoryApi.stockVersion?.();
    return this.engagement.compareProducts();
  });

  protected vendorName(vendorId: string): string {
    return this.catalog.getVendorById(vendorId)?.name ?? 'Gebeya House';
  }

  protected categoryName(slug: string): string {
    return this.catalog.getCategoryBySlug(slug)?.name ?? slug;
  }

  protected materialLabel(m: Product['primaryMaterial']): string {
    return MATERIAL_LABELS[m];
  }

  protected colorLabel(c: Product['colorFamily']): string {
    return COLOR_FAMILY_LABELS[c];
  }

  protected productStock(prod: Product): { inStock: boolean; lowStock: boolean; availableQuantity: number } {
    const firstVariant = prod.variants[0];
    if (!firstVariant) return { inStock: false, lowStock: false, availableQuantity: 0 };
    return this.inventoryApi.getVariantStock(prod, firstVariant.id);
  }

  protected rowDiffers(
    field:
      | 'price'
      | 'category'
      | 'stock'
      | 'materials'
      | 'finishes'
      | 'sizes'
      | 'dimensions'
      | 'colorFamily'
      | 'modelRep',
  ): boolean {
    const list = this.products();
    if (list.length < 2) return false;
    const values = new Set(
      list.map((p) => {
        switch (field) {
          case 'price':
            return String(p.price);
          case 'category':
            return p.categorySlug;
          case 'stock':
            return String(this.productStock(p).availableQuantity);
          case 'materials':
            return p.primaryMaterial;
          case 'finishes':
            return p.variants.map((v) => v.name).join('|');
          case 'sizes':
            return p.sizes.join('|');
          case 'dimensions':
            return p.dimensions;
          case 'colorFamily':
            return p.colorFamily;
          case 'modelRep':
            return p.modelRepresentation ?? 'illustrative';
        }
      }),
    );
    return values.size > 1;
  }

  protected async addToBag(prod: Product): Promise<void> {
    const variant = prod.variants[0];
    if (!variant) return;
    const ok = await this.cart.addItemAsync(prod.id, variant.id, prod.sizes[0] ?? 'One Size', 1);
    if (ok) {
      this.showroom.notify(`Added ${prod.name} (${variant.name}) to bag.`);
    } else {
      this.showroom.notify(this.cart.stockNotice() ?? `Could not add ${prod.name} to bag.`);
    }
  }
}
