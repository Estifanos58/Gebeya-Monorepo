import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ProductCard } from '../components/product-card';
import { CategorySlug, SHOWROOM_TEMPLATE_LABELS } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-vendor-profile',
  imports: [MatIconModule, RouterLink, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      @if (vendor(); as house) {
        <!-- Branded Vendor Hero -->
        <section
          class="relative overflow-hidden border-b border-[#171513]/12"
          [style.backgroundColor]="house.primaryColor"
        >
          <img
            [src]="house.bannerUrl"
            [alt]="house.name + ' banner'"
            referrerpolicy="no-referrer"
            class="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div
            class="absolute inset-0"
            style="background: linear-gradient(90deg, rgba(23,21,19,0.88) 0%, rgba(23,21,19,0.68) 60%, rgba(23,21,19,0.45) 100%);"
          ></div>

          <div class="relative mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
            <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#D8CFC2]">
              <a routerLink="/" class="hover:text-[#FAF8F5]">Grand Atrium</a>
              <span>/</span>
              <a routerLink="/stores" class="hover:text-[#FAF8F5]">Vendors</a>
              <span>/</span>
              <span class="text-[#FAF8F5]">{{ house.name }}</span>
            </nav>

            <div class="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div class="flex items-start gap-4 sm:gap-5">
                <img
                  [src]="house.logoUrl"
                  [alt]="house.name + ' logo'"
                  referrerpolicy="no-referrer"
                  class="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-2xl border border-[#FAF8F5]/30 shadow-lg"
                />
                <div class="max-w-2xl">
                  <div class="flex flex-wrap items-center gap-3 text-[11px] font-medium uppercase tracking-[0.18em] text-[#E4C992]">
                    <span>{{ house.origin }} · Est. {{ house.founded }}</span>
                    <span>·</span>
                    <span class="tabular-nums">★ {{ house.rating.toFixed(1) }}</span>
                    <span>·</span>
                    <span>{{ templateLabel() }}</span>
                  </div>
                  <h1 class="mt-2 font-display text-4xl sm:text-5xl font-medium text-[#FAF8F5]">
                    {{ house.name }}
                  </h1>
                  <p class="mt-3 text-sm leading-relaxed text-[#E7DFD3]">
                    {{ house.description }}
                  </p>
                  <div class="mt-4 flex flex-wrap gap-2">
                    @for (catSlug of house.categories; track catSlug) {
                      <a
                        [routerLink]="['/categories', catSlug]"
                        class="rounded-lg border border-[#FAF8F5]/25 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#FAF8F5] hover:border-[#E4C992] hover:text-[#E4C992] transition-colors"
                      >
                        {{ categoryLabel(catSlug) }}
                      </a>
                    }
                  </div>
                </div>
              </div>

              <!-- Direct Entry into Dedicated 3D Vendor Showroom -->
              @if (house.showroomEnabled) {
                <div class="flex flex-col items-start lg:items-end gap-2 shrink-0">
                  <a
                    [routerLink]="['/stores', house.slug, 'showroom']"
                    class="inline-flex items-center gap-2.5 whitespace-nowrap rounded-2xl px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#171513] shadow-lg transition-transform hover:scale-[1.02]"
                    [style.backgroundColor]="house.secondaryColor"
                  >
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">view_in_ar</mat-icon>
                    <span>Enter 3D Showroom</span>
                  </a>
                  <p class="text-[11px] text-[#D7CEBF]">
                    Displays {{ featured3DCount() }} curated pieces in interactive 3D
                  </p>
                </div>
              }
            </div>
          </div>
        </section>

        <!-- Full Conventional Product Catalog -->
        <section class="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[#171513]/10 pb-5">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                Complete House Catalog
              </p>
              <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                Collection Pieces ({{ filteredProducts().length }})
              </h2>
            </div>

            @if (house.categories.length > 1) {
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="activeCategoryFilter.set('all')"
                  class="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  [class.bg-[#171513]]="activeCategoryFilter() === 'all'"
                  [class.text-[#FAF8F5]]="activeCategoryFilter() === 'all'"
                  [class.border-[#171513]]="activeCategoryFilter() === 'all'"
                  [class.border-[#171513]/15]="activeCategoryFilter() !== 'all'"
                >
                  All ({{ vendorProducts().length }})
                </button>
                @for (catSlug of house.categories; track catSlug) {
                  <button
                    type="button"
                    (click)="activeCategoryFilter.set(catSlug)"
                    class="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
                    [class.bg-[#171513]]="activeCategoryFilter() === catSlug"
                    [class.text-[#FAF8F5]]="activeCategoryFilter() === catSlug"
                    [class.border-[#171513]]="activeCategoryFilter() === catSlug"
                    [class.border-[#171513]/15]="activeCategoryFilter() !== catSlug"
                  >
                    {{ categoryLabel(catSlug) }}
                  </button>
                }
              </div>
            }
          </div>

          <div class="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            @for (item of filteredProducts(); track item.id) {
              <app-product-card
                [product]="item"
                [allowQuickInspect]="true"
                (quickInspect)="showroom.selectProduct($event)"
              />
            }
          </div>
        </section>
      } @else {
        <!-- Vendor Not Found Fallback -->
        <section class="mx-auto max-w-2xl px-4 py-24 text-center">
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            404 · House Not Found
          </p>
          <h1 class="mt-2 font-display text-4xl font-medium text-[#171513]">
            This vendor storefront does not exist
          </h1>
          <p class="mt-3 text-sm text-[#686259]">
            The vendor link may have changed or been mistyped. Explore all active houses in our directory.
          </p>
          <a
            routerLink="/stores"
            class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
            <span>Return to Vendor Directory</span>
          </a>
        </section>
      }
    </main>
  `,
})
export class VendorProfilePage {
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(CatalogRepository);
  protected readonly showroom = inject(ShowroomStore);

  private readonly vendorSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('vendorSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly activeCategoryFilter = signal<CategorySlug | 'all'>('all');

  protected readonly vendor = computed(() =>
    this.catalog.getVendorBySlug(this.vendorSlug()) ?? null,
  );

  protected readonly vendorProducts = computed(() => {
    const house = this.vendor();
    return house ? this.catalog.getProductsByVendor(house.id) : [];
  });

  protected readonly featured3DCount = computed(() => {
    const house = this.vendor();
    return house ? this.catalog.getFeatured3DProductsForVendor(house).length : 0;
  });

  protected readonly filteredProducts = computed(() => {
    const filter = this.activeCategoryFilter();
    const list = this.vendorProducts();
    return filter === 'all' ? list : list.filter((p) => p.categorySlug === filter);
  });

  protected readonly templateLabel = computed(() => {
    const house = this.vendor();
    return house ? SHOWROOM_TEMPLATE_LABELS[house.showroomTemplate] : '';
  });

  protected categoryLabel(slug: CategorySlug): string {
    return this.catalog.getCategoryBySlug(slug)?.name ?? slug;
  }
}
