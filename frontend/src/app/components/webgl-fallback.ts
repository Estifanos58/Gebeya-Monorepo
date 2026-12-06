import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Vendor } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';
import { ProductCard } from './product-card';

@Component({
  selector: 'app-webgl-fallback',
  imports: [MatIconModule, RouterLink, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full w-full overflow-y-auto bg-[#F4F1EC] px-6 py-8 sm:px-10">
      <div class="mx-auto max-w-6xl">
        <div
          class="rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-6 sm:p-8"
        >
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                2D Editorial Gallery Mode · WebGL Unavailable
              </p>
              <h2 class="mt-2 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
                {{ vendor() ? vendor()!.name + ' Showroom' : 'Gebeya Grand Atrium' }}
              </h2>
              <p class="mt-2 max-w-2xl text-sm leading-relaxed text-[#686259]">
                Your browser currently cannot initialize hardware WebGL rendering. All marketplace browsing,
                product inspection, color finishes, and shopping cart features remain fully interactive below.
              </p>
            </div>
            @if (vendor(); as house) {
              <a
                [routerLink]="['/stores', house.slug]"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>View Full Catalog</span>
              </a>
            } @else {
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>Explore All {{ vendorCount() }} Vendors</span>
              </a>
            }
          </div>

          @if (!vendor()) {
            <div class="mt-6 flex flex-wrap gap-2 border-t border-[#171513]/10 pt-5">
              @for (summary of categorySummaries(); track summary.category.slug) {
                <a
                  [routerLink]="['/categories', summary.category.slug]"
                  class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/12 bg-[#F4F1EC] px-3.5 py-2 text-xs font-medium text-[#171513] hover:border-[#B08948]"
                >
                  <span>{{ summary.category.name }}</span>
                  <span class="tabular-nums text-[11px] text-[#686259]">
                    ({{ summary.vendorCount }})
                  </span>
                </a>
              }
            </div>
          }
        </div>

        <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          @for (item of displayProducts(); track item.id) {
            <app-product-card
              [product]="item"
              [allowQuickInspect]="true"
              (quickInspect)="showroom.selectProduct($event)"
            />
          }
        </div>
      </div>
    </div>
  `,
})
export class WebglFallback {
  private readonly catalog = inject(CatalogRepository);
  protected readonly showroom = inject(ShowroomStore);

  readonly vendor = input<Vendor | null>(null);

  protected readonly categorySummaries = computed(() => this.catalog.getCategorySummaries());
  protected readonly vendorCount = computed(() => this.catalog.getVendorCount());

  protected readonly displayProducts = computed(() => {
    const house = this.vendor();
    if (house) {
      return this.catalog.getFeatured3DProductsForVendor(house);
    }
    return this.catalog.getFeaturedAtriumProducts();
  });
}
