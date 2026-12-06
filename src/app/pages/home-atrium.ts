import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ProductCard } from '../components/product-card';
import { VendorCard } from '../components/vendor-card';
import { CatalogRepository } from '../services/catalog';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';
import { ShowroomViewport } from '../showroom/showroom-viewport';

@Component({
  selector: 'app-home-atrium',
  imports: [MatIconModule, RouterLink, ShowroomViewport, VendorCard, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <!-- Level A: Gebeya Grand Atrium 3D Hero Viewport -->
      <section class="relative w-full border-b border-[#171513]/10" aria-label="Gebeya Grand Atrium 3D Environment">
        <app-showroom-viewport
          mode="atrium"
          heightClass="h-[74vh] min-h-[520px] max-h-[780px]"
        />

        <!-- Minimal Floating Architectural Title Overlay (top-left, pointer-events-none except CTA) -->
        <div
          class="pointer-events-none absolute top-5 left-4 sm:left-8 z-20 max-w-sm rounded-2xl border border-[#171513]/12 bg-[#FAF8F5]/95 p-4 sm:p-5 shadow-md"
        >
          <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Gebeya Grand Atrium · {{ vendorCount() }} Independent Houses
          </p>
          <h1 class="mt-1 font-display text-2xl sm:text-3xl font-medium leading-tight text-[#171513]">
            Explore Virtual Showrooms
          </h1>
          <p class="mt-1.5 text-xs leading-relaxed text-[#686259]">
            Drag to orbit the Grand Atrium. Click any architectural Category Gateway to browse resident vendors, or inspect a featured piece.
          </p>
          <div class="pointer-events-auto mt-3.5 flex flex-wrap items-center gap-2">
            <a
              routerLink="/stores"
              class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#171513] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">storefront</mat-icon>
              <span>All {{ vendorCount() }} Vendors</span>
            </a>
            @if (featuredVendors().length > 0) {
              <a
                [routerLink]="['/stores', featuredVendors()[0].slug, 'showroom']"
                class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948] transition-colors"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">view_in_ar</mat-icon>
                <span>Step Inside a House</span>
              </a>
            }
          </div>
        </div>
      </section>

      <!-- Section 1: Architectural Category Gateways -->
      <section class="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Category Gateways
            </p>
            <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
              Navigate by Discipline
            </h2>
          </div>
          <p class="max-w-md text-xs leading-relaxed text-[#686259]">
            Each gateway connects you to independent houses and curated works spanning {{ categorySummaries().length }} marketplace disciplines.
          </p>
        </div>

        <div class="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (entry of categorySummaries(); track entry.category.slug) {
            <a
              [routerLink]="['/categories', entry.category.slug]"
              class="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 transition-all duration-300 hover:border-[#B08948]/60 hover:shadow-md"
            >
              <div class="flex items-start justify-between gap-4">
                <div>
                  <p class="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B08948] tabular-nums">
                    {{ entry.vendorCount }} Vendors · {{ entry.productCount }} Pieces
                  </p>
                  <h3 class="mt-1.5 font-display text-2xl font-medium text-[#171513] group-hover:text-[#947034] transition-colors">
                    {{ entry.category.name }}
                  </h3>
                </div>
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#171513]/10 bg-[#F4F1EC] text-[#171513] group-hover:bg-[#171513] group-hover:text-[#FAF8F5] transition-colors">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">arrow_forward</mat-icon>
                </span>
              </div>

              <p class="mt-3 text-xs leading-relaxed text-[#686259]">
                {{ entry.category.tagline }}
              </p>
            </a>
          }
        </div>
      </section>

      <!-- Section 2: Featured Vendors (Curated subset with direct 3D Showroom entry) -->
      <section class="border-t border-[#171513]/10 bg-[#FAF8F5]/65">
        <div class="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Atrium Spotlight Houses
              </p>
              <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
                Featured Vendors
              </h2>
            </div>
            <a
              routerLink="/stores"
              class="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#171513] hover:border-[#171513] transition-colors"
            >
              <span>Explore All {{ vendorCount() }} Vendors</span>
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">arrow_forward</mat-icon>
            </a>
          </div>

          <div class="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (house of featuredVendors(); track house.id) {
              <app-vendor-card [vendor]="house" />
            }
          </div>
        </div>
      </section>

      <!-- Section 3: Featured Collections & New Arrivals -->
      <section class="border-t border-[#171513]/10">
        <div class="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Seasonal Curations
              </p>
              <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
                New Arrivals & Featured Works
              </h2>
            </div>
            <span class="text-xs text-[#686259] tabular-nums">
              {{ productCount() }} total catalog pieces across {{ vendorCount() }} houses
            </span>
          </div>

          <div class="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            @for (item of newArrivals(); track item.id) {
              <app-product-card
                [product]="item"
                [allowQuickInspect]="true"
                (quickInspect)="showroom.selectProduct($event)"
              />
            }
          </div>
        </div>
      </section>
    </main>
  `,
})
export class HomeAtriumPage {
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);
  protected readonly showroom = inject(ShowroomStore);

  constructor() {
    const origin = this.seo.resolveOrigin();
    this.seo.setPageMetadata({
      title: 'Gebeya 3D — Interactive Luxury Showroom',
      rawTitle: true,
      description:
        'Explore Gebeya 3D, an interactive multi-vendor luxury showroom marketplace featuring 3D storefronts, virtual try-on, apparel, leather goods, footwear, and fine jewelry.',
      canonicalPath: '/',
      robots: 'index, follow',
      jsonLd: [
        {
          '@type': 'Organization',
          name: 'Gebeya 3D',
          url: origin,
          logo: `${origin}/icon-512.png`,
        },
        {
          '@type': 'WebSite',
          name: 'Gebeya 3D',
          url: origin,
          description:
            'A 3D multi-vendor marketplace for discovering, exploring, and shopping products through immersive digital storefronts.',
        },
      ],
    });
  }

  protected readonly vendorCount = computed(() => this.catalog.getVendorCount());
  protected readonly productCount = computed(() => this.catalog.getProductCount());
  protected readonly categorySummaries = computed(() => this.catalog.getCategorySummaries());
  protected readonly featuredVendors = computed(() => this.catalog.getFeaturedAtriumVendors());
  protected readonly newArrivals = computed(() => this.catalog.getNewArrivals(8));
}
