import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { ProductCard } from '../components/product-card';
import { VendorCard } from '../components/vendor-card';
import {
  COLOR_FAMILY_LABELS,
  MATERIAL_LABELS,
  ProductColorFamily,
  ProductMaterialCategory,
} from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { INVENTORY_API } from '../services/marketplace-api';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';

type ProductSortMode = 'featured' | 'price-asc' | 'price-desc' | 'name-asc';
type PriceBandFilter = 'all' | 'under-250' | '250-600' | '600-plus';

@Component({
  selector: 'app-category-discovery',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink, VendorCard, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      @if (category(); as cat) {
        <!-- Category Header -->
        <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
          <div class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#686259]">
              <a routerLink="/" class="hover:text-[#171513]">{{ prefs.t('grandAtrium') }}</a>
              <span>/</span>
              <span>{{ prefs.t('catalog') }}</span>
              <span>/</span>
              <span class="text-[#171513]">{{ cat.name }}</span>
            </nav>

            <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
              <div class="max-w-2xl">
                <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948] tabular-nums">
                  {{ categoryVendors().length }} Resident Houses · {{ categoryProducts().length }} Pieces
                </p>
                <h1 class="mt-1.5 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
                  {{ cat.name }}
                </h1>
                <p class="mt-2 text-sm leading-relaxed text-[#686259]">
                  {{ cat.description }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2.5">
                @if (isInteractive3dCategory()) {
                  <a
                    routerLink="/try-on"
                    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#FAF8F5] transition-colors hover:bg-[#2E2A26]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">checkroom</mat-icon>
                    <span>{{ prefs.locale() === 'am' ? prefs.t('tryOnStudio') : 'Model View Studio' }}</span>
                  </a>
                }
                <a
                  routerLink="/stores"
                  class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:border-[#171513]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                  <span>{{ prefs.t('vendorDirectory') }}</span>
                </a>
              </div>
            </div>

            <!-- Reactive Category Switcher Tabs -->
            <div class="mt-6 flex flex-wrap gap-2">
              @for (summary of allCategorySummaries(); track summary.category.slug) {
                <a
                  [routerLink]="['/categories', summary.category.slug]"
                  (click)="resetProductFilters()"
                  class="whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                  [class.bg-[#171513]]="summary.category.slug === cat.slug"
                  [class.text-[#FAF8F5]]="summary.category.slug === cat.slug"
                  [class.border-[#171513]]="summary.category.slug === cat.slug"
                  [class.bg-[#F4F1EC]]="summary.category.slug !== cat.slug"
                  [class.text-[#524C44]]="summary.category.slug !== cat.slug"
                  [class.border-[#171513]/12]="summary.category.slug !== cat.slug"
                >
                  {{ summary.category.name }}
                  <span class="ml-1 tabular-nums opacity-75">({{ summary.productCount }})</span>
                </a>
              }
            </div>
          </div>
        </section>

        <!-- Resident Vendors in this Category -->
        <section class="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                Resident Houses
              </p>
              <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                Vendors in {{ cat.name }} ({{ categoryVendors().length }})
              </h2>
            </div>
          </div>

          <div class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (house of categoryVendors(); track house.id) {
              <app-vendor-card [vendor]="house" />
            }
          </div>
        </section>

        <!-- Products in this Category with Search, Price, Material, Color & Stock Filters -->
        <section class="border-t border-[#171513]/10 bg-[#FAF8F5]/65">
          <div class="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
            <div class="space-y-4 border-b border-[#171513]/10 pb-5">
              <div class="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                    Category Collection
                  </p>
                  <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                    {{ cat.name }} Pieces ({{ filteredSortedProducts().length }})
                  </h2>
                </div>

                <!-- Keyword Search -->
                <div class="relative w-full sm:w-72">
                  <mat-icon
                    class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#686259]"
                  >
                    search
                  </mat-icon>
                  <input
                    type="search"
                    [formControl]="searchControl"
                    data-testid="category-search-input"
                    [placeholder]="prefs.t('searchCollectionPlaceholder')"
                    aria-label="Search pieces in category"
                    class="h-10 w-full rounded-xl border border-[#171513]/15 bg-[#FAF8F5] pl-9 pr-3 text-xs text-[#171513] placeholder:text-[#7A7268] focus:border-[#B08948] focus:outline-none"
                  />
                </div>
              </div>

              <!-- Filter Bar: Material, Color, Price Band, In-Stock Only, Sort -->
              <div class="flex flex-wrap items-center gap-2">
                <select
                  [formControl]="materialControl"
                  aria-label="Filter by material"
                  class="h-10 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 text-xs font-medium text-[#171513]"
                >
                  <option value="all">All Materials</option>
                  @for (mat of availableMaterials(); track mat) {
                    <option [value]="mat">{{ materialLabel(mat) }}</option>
                  }
                </select>

                <select
                  [formControl]="colorControl"
                  aria-label="Filter by color palette"
                  class="h-10 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 text-xs font-medium text-[#171513]"
                >
                  <option value="all">All Color Palettes</option>
                  @for (col of availableColors(); track col) {
                    <option [value]="col">{{ colorLabel(col) }}</option>
                  }
                </select>

                <select
                  [formControl]="priceControl"
                  data-testid="category-price-filter"
                  aria-label="Filter by price range"
                  class="h-10 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 text-xs font-medium text-[#171513]"
                >
                  <option value="all">{{ prefs.t('priceRangeAll') }}</option>
                  <option value="under-250">{{ prefs.t('priceRangeUnder250') }}</option>
                  <option value="250-600">{{ prefs.t('priceRange250To600') }}</option>
                  <option value="600-plus">{{ prefs.t('priceRangeOver600') }}</option>
                </select>

                <button
                  type="button"
                  (click)="inStockOnly.set(!inStockOnly())"
                  data-testid="category-instock-toggle"
                  [attr.aria-pressed]="inStockOnly()"
                  class="inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors cursor-pointer"
                  [class.bg-[#171513]]="inStockOnly()"
                  [class.text-[#FAF8F5]]="inStockOnly()"
                  [class.border-[#171513]]="inStockOnly()"
                  [class.bg-[#FAF8F5]]="!inStockOnly()"
                  [class.text-[#171513]]="!inStockOnly()"
                  [class.border-[#171513]/15]="!inStockOnly()"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                    {{ inStockOnly() ? 'check_circle' : 'inventory_2' }}
                  </mat-icon>
                  <span>{{ prefs.t('inStockOnly') }}</span>
                </button>

                <select
                  [formControl]="sortControl"
                  aria-label="Sort category products"
                  class="h-10 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 text-xs font-medium text-[#171513] sm:ml-auto"
                >
                  <option value="featured">Sort: Curated Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A – Z</option>
                </select>

                @if (hasActiveFilters()) {
                  <button
                    type="button"
                    (click)="resetProductFilters()"
                    class="h-10 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs font-medium text-[#524C44] hover:border-[#B08948] hover:text-[#171513] cursor-pointer"
                  >
                    {{ prefs.t('resetView') }}
                  </button>
                }
              </div>
            </div>

            @if (filteredSortedProducts().length === 0) {
              <div class="mt-6 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-10 text-center">
                <p class="font-display text-2xl text-[#171513]">No matching pieces</p>
                <p class="mt-1 text-xs text-[#686259]">
                  Try adjusting your search, price range, or material filters to view all items in {{ cat.name }}.
                </p>
                <button
                  type="button"
                  (click)="resetProductFilters()"
                  class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
                >
                  <span>Clear Filters</span>
                </button>
              </div>
            } @else {
              <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                @for (item of filteredSortedProducts(); track item.id) {
                  <app-product-card
                    [product]="item"
                    [allowQuickInspect]="true"
                    [enable3dPreview]="true"
                    [preferTryOnNavigation]="isInteractive3dCategory()"
                    (quickInspect)="showroom.selectProduct($event)"
                  />
                }
              </div>
            }
          </div>
        </section>
      } @else {
        <section class="mx-auto max-w-2xl px-4 py-24 text-center">
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Category Not Found
          </p>
          <h1 class="mt-2 font-display text-4xl font-medium text-[#171513]">
            This category gateway does not exist
          </h1>
          <a
            routerLink="/"
            class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">account_balance</mat-icon>
            <span>{{ prefs.t('returnToGrandAtrium') }}</span>
          </a>
        </section>
      }
    </main>
  `,
})
export class CategoryDiscoveryPage {
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);

  constructor() {
    effect(() => {
      const cat = this.category();
      const origin = this.seo.resolveOrigin();
      if (!cat) {
        this.seo.setPageMetadata({
          title: 'Category Not Found',
          description: 'The requested collection category could not be found on Gebeya 3D.',
          robots: 'noindex, nofollow',
        });
        return;
      }

      const categoryUrl = `${origin}/categories/${cat.slug}`;
      this.seo.setPageMetadata({
        title: `${cat.name} — Curated 3D Collection`,
        description: cat.description || cat.tagline,
        canonicalPath: `/categories/${cat.slug}`,
        robots: 'index, follow',
        image: cat.bannerImage,
        jsonLd: [
          {
            '@type': 'CollectionPage',
            name: cat.name,
            description: cat.description || cat.tagline,
            url: categoryUrl,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: cat.name, item: categoryUrl },
            ],
          },
        ],
      });
    });
  }
  private readonly inventoryApi = inject(INVENTORY_API);
  protected readonly showroom = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);

  protected readonly sortControl = new FormControl<ProductSortMode>('featured', {
    nonNullable: true,
  });
  protected readonly materialControl = new FormControl<string>('all', { nonNullable: true });
  protected readonly colorControl = new FormControl<string>('all', { nonNullable: true });
  protected readonly priceControl = new FormControl<PriceBandFilter>('all', { nonNullable: true });
  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly inStockOnly = signal<boolean>(false);

  private readonly categorySlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('categorySlug') ?? '')),
    { initialValue: '' },
  );

  private readonly sortMode = toSignal(
    this.sortControl.valueChanges.pipe(startWith<ProductSortMode>('featured')),
    { initialValue: 'featured' as ProductSortMode },
  );
  private readonly selectedMaterial = toSignal(
    this.materialControl.valueChanges.pipe(startWith('all')),
    { initialValue: 'all' },
  );
  private readonly selectedColor = toSignal(
    this.colorControl.valueChanges.pipe(startWith('all')),
    { initialValue: 'all' },
  );
  private readonly selectedPrice = toSignal(
    this.priceControl.valueChanges.pipe(startWith<PriceBandFilter>('all')),
    { initialValue: 'all' as PriceBandFilter },
  );
  private readonly searchQuery = toSignal(
    this.searchControl.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );

  protected readonly allCategorySummaries = computed(() => {
    this.catalog.version();
    return this.catalog.getCategorySummaries();
  });

  protected readonly category = computed(() =>
    this.catalog.getCategoryBySlug(this.categorySlug()) ?? null,
  );

  protected readonly isInteractive3dCategory = computed(() => Boolean(this.category()));

  protected readonly categoryVendors = computed(() => {
    this.catalog.version();
    const cat = this.category();
    return cat ? this.catalog.getVendorsByCategory(cat.slug) : [];
  });

  protected readonly categoryProducts = computed(() => {
    this.catalog.version();
    const cat = this.category();
    return cat ? this.catalog.getProductsByCategory(cat.slug) : [];
  });

  protected readonly availableMaterials = computed(() =>
    this.catalog.getAvailableMaterials(this.categoryProducts()),
  );

  protected readonly availableColors = computed(() =>
    this.catalog.getAvailableColorFamilies(this.categoryProducts()),
  );

  protected readonly hasActiveFilters = computed(
    () =>
      this.selectedMaterial() !== 'all' ||
      this.selectedColor() !== 'all' ||
      this.selectedPrice() !== 'all' ||
      this.inStockOnly() ||
      this.searchQuery().trim().length > 0,
  );

  protected readonly filteredSortedProducts = computed(() => {
    this.inventoryApi.stockVersion?.();
    const mat = this.selectedMaterial();
    const col = this.selectedColor();
    const priceBand = this.selectedPrice();
    const q = this.searchQuery().trim().toLowerCase();
    const stockOnly = this.inStockOnly();

    const list = this.categoryProducts().filter((p) => {
      if (mat !== 'all' && p.primaryMaterial !== mat) return false;
      if (col !== 'all' && p.colorFamily !== col) return false;
      if (priceBand === 'under-250' && p.price >= 250) return false;
      if (priceBand === '250-600' && (p.price < 250 || p.price > 600)) return false;
      if (priceBand === '600-plus' && p.price <= 600) return false;
      if (stockOnly) {
        const hasAnyStock = p.variants.some(
          (v) => this.inventoryApi.getVariantStock(p, v.id).inStock,
        );
        if (!hasAnyStock) return false;
      }
      if (q) {
        const vendorName = this.catalog.getVendorById(p.vendorId)?.name.toLowerCase() ?? '';
        const haystack = `${p.name} ${p.tagline} ${p.materials} ${vendorName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    switch (this.sortMode()) {
      case 'price-asc':
        list.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        list.sort((a, b) => b.price - a.price);
        break;
      case 'name-asc':
        list.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'featured':
      default:
        list.sort(
          (a, b) =>
            Number(b.isFeaturedInAtrium) - Number(a.isFeaturedInAtrium) ||
            Number(b.isNewArrival) - Number(a.isNewArrival),
        );
        break;
    }
    return list;
  });

  protected materialLabel(m: ProductMaterialCategory): string {
    return MATERIAL_LABELS[m];
  }

  protected colorLabel(c: ProductColorFamily): string {
    return COLOR_FAMILY_LABELS[c];
  }

  protected resetProductFilters(): void {
    this.materialControl.setValue('all');
    this.colorControl.setValue('all');
    this.priceControl.setValue('all');
    this.searchControl.setValue('');
    this.inStockOnly.set(false);
    this.sortControl.setValue('featured');
  }
}
