import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { startWith } from 'rxjs';
import { ProductCard } from '../components/product-card';
import { VendorCard } from '../components/vendor-card';
import {
  CategorySlug,
  SHOWROOM_TEMPLATE_LABELS,
  ShowroomTemplateId,
} from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

type VendorSortOption = 'featured' | 'name-asc' | 'rating-desc' | 'newest' | 'most-products';

@Component({
  selector: 'app-stores-directory',
  imports: [ReactiveFormsModule, MatIconModule, VendorCard, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <!-- Directory Header -->
      <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
        <div class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Vendor Discovery · Multi-House Marketplace
              </p>
              <h1 class="mt-1.5 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
                Independent Vendor Directory
              </h1>
              <p class="mt-2 max-w-2xl text-sm leading-relaxed text-[#686259]">
                Browse all {{ allVendors().length }} resident ateliers, leather workshops, jewelers, and studios.
                Visit any house's full catalog or step directly into its customized 3D showroom.
              </p>
            </div>
            <div class="tabular-nums text-xs font-medium uppercase tracking-[0.14em] text-[#686259]">
              Showing {{ filteredVendors().length }} of {{ allVendors().length }} vendors
            </div>
          </div>

          <!-- Search, Template Filter & Sort Controls (Reactive Forms) -->
          <div class="mt-7 grid grid-cols-1 gap-3 md:grid-cols-12">
            <div class="relative md:col-span-5">
              <mat-icon
                class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 !text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#686259]"
              >
                search
              </mat-icon>
              <input
                type="search"
                [formControl]="searchControl"
                placeholder="Search vendors by name, city, craftsmanship, or category..."
                aria-label="Search vendors"
                class="h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] pl-10 pr-4 text-sm text-[#171513] placeholder:text-[#686259] focus:border-[#B08948] focus:bg-[#FAF8F5]"
              />
            </div>

            <div class="md:col-span-3">
              <select
                [formControl]="templateControl"
                aria-label="Filter by 3D showroom template"
                class="h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-xs font-medium text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
              >
                <option value="all">All 3D Showroom Styles</option>
                @for (tpl of templateOptions; track tpl.id) {
                  <option [value]="tpl.id">{{ tpl.label }}</option>
                }
              </select>
            </div>

            <div class="md:col-span-2">
              <select
                [formControl]="sortControl"
                aria-label="Sort vendors"
                class="h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-xs font-medium text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="name-asc">Name (A – Z)</option>
                <option value="rating-desc">Highest Rated</option>
                <option value="newest">Newest Houses</option>
                <option value="most-products">Largest Catalog</option>
              </select>
            </div>

            <div class="md:col-span-2">
              <button
                type="button"
                (click)="toggleVerifiedOnly()"
                [attr.aria-pressed]="verifiedOnly()"
                class="inline-flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer"
                [class.bg-[#171513]]="verifiedOnly()"
                [class.text-[#FAF8F5]]="verifiedOnly()"
                [class.border-[#171513]]="verifiedOnly()"
                [class.bg-[#F4F1EC]]="!verifiedOnly()"
                [class.text-[#524C44]]="!verifiedOnly()"
                [class.border-[#171513]/15]="!verifiedOnly()"
                title="Filter to mock verified demonstration houses"
              >
                <mat-icon
                  class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]"
                  [class.text-[#E4C992]]="verifiedOnly()"
                  [class.text-[#B08948]]="!verifiedOnly()"
                >
                  verified
                </mat-icon>
                <span>Verified Demo</span>
              </button>
            </div>
          </div>

          <!-- Dynamic Category Filter Strip -->
          <div class="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              (click)="selectCategory('all')"
              class="whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
              [class.bg-[#171513]]="selectedCategory() === 'all'"
              [class.text-[#FAF8F5]]="selectedCategory() === 'all'"
              [class.border-[#171513]]="selectedCategory() === 'all'"
              [class.bg-[#F4F1EC]]="selectedCategory() !== 'all'"
              [class.text-[#524C44]]="selectedCategory() !== 'all'"
              [class.border-[#171513]/12]="selectedCategory() !== 'all'"
            >
              All Disciplines ({{ allVendors().length }})
            </button>

            @for (summary of categorySummaries(); track summary.category.slug) {
              <button
                type="button"
                (click)="selectCategory(summary.category.slug)"
                class="whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
                [class.bg-[#171513]]="selectedCategory() === summary.category.slug"
                [class.text-[#FAF8F5]]="selectedCategory() === summary.category.slug"
                [class.border-[#171513]]="selectedCategory() === summary.category.slug"
                [class.bg-[#F4F1EC]]="selectedCategory() !== summary.category.slug"
                [class.text-[#524C44]]="selectedCategory() !== summary.category.slug"
                [class.border-[#171513]/12]="selectedCategory() !== summary.category.slug"
              >
                {{ summary.category.name }}
                <span class="ml-1 tabular-nums opacity-75">({{ summary.vendorCount }})</span>
              </button>
            }
          </div>
        </div>
      </section>

      <!-- Vendor Cards Grid -->
      <section class="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        @if (filteredVendors().length === 0) {
          <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
            <mat-icon class="!text-[32px] !w-[32px] !h-[32px] !leading-[32px] text-[#B08948]">
              search_off
            </mat-icon>
            <h2 class="mt-3 font-display text-2xl text-[#171513]">No matching vendors</h2>
            <p class="mt-1 text-xs text-[#686259]">
              Try clearing your search query or switching to another category filter.
            </p>
            <button
              type="button"
              (click)="resetFilters()"
              class="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">refresh</mat-icon>
              <span>Reset Filters</span>
            </button>
          </div>
        } @else {
          <div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (vendor of visibleVendors(); track vendor.id) {
              <app-vendor-card [vendor]="vendor" />
            }
          </div>

          @if (visibleVendors().length < filteredVendors().length) {
            <div class="mt-10 flex flex-col items-center gap-3">
              <p class="tabular-nums text-xs text-[#686259]">
                Viewing {{ visibleVendors().length }} of {{ filteredVendors().length }} matching houses
              </p>
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  (click)="loadMore()"
                  class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">expand_more</mat-icon>
                  <span>Load More Vendors</span>
                </button>
                <button
                  type="button"
                  (click)="showAll()"
                  class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-5 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#171513] hover:border-[#171513] transition-colors cursor-pointer"
                >
                  <span>Show All ({{ filteredVendors().length }})</span>
                </button>
              </div>
            </div>
          }
        }

        <!-- Recently Viewed Pieces Shelf -->
        @if (recentlyViewed().length > 0) {
          <section class="mt-14 border-t border-[#171513]/10 pt-10">
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
              Continue Inspecting
            </p>
            <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
              Recently Viewed Pieces
            </h2>
            <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              @for (item of recentlyViewed(); track item.id) {
                <app-product-card
                  [product]="item"
                  [allowQuickInspect]="true"
                  (quickInspect)="showroom.selectProduct($event)"
                />
              }
            </div>
          </section>
        }

        <p class="mt-12 border-t border-[#171513]/10 pt-4 text-[11px] text-[#7A7268]">
          Demonstration Marketplace Notice: Vendor profiles, verification indicators, ratings, and
          product listings are local mock showcase records.
        </p>
      </section>
    </main>
  `,
})
export class StoresDirectoryPage {
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);
  protected readonly showroom = inject(ShowroomStore);
  private readonly activity = inject(UserActivityStore);

  constructor() {
    const origin = this.seo.resolveOrigin();
    this.seo.setPageMetadata({
      title: 'Verified Ateliers & 3D Storefronts',
      description:
        'Browse independent luxury ateliers and verified multi-vendor 3D storefronts on Gebeya 3D across apparel, leatherwork, footwear, and fine jewelry.',
      canonicalPath: '/stores',
      robots: 'index, follow',
      jsonLd: [
        {
          '@type': 'CollectionPage',
          name: 'Gebeya 3D Verified Ateliers & Storefronts',
          url: `${origin}/stores`,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Stores', item: `${origin}/stores` },
          ],
        },
      ],
    });
  }

  protected readonly allVendors = computed(() => this.catalog.getVendors());
  protected readonly categorySummaries = computed(() => this.catalog.getCategorySummaries());
  protected readonly templateOptions: { id: ShowroomTemplateId; label: string }[] = (
    Object.keys(SHOWROOM_TEMPLATE_LABELS) as ShowroomTemplateId[]
  ).map((id) => ({ id, label: SHOWROOM_TEMPLATE_LABELS[id] }));

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly templateControl = new FormControl<string>('all', { nonNullable: true });
  protected readonly sortControl = new FormControl<VendorSortOption>('featured', {
    nonNullable: true,
  });

  private readonly searchQuery = toSignal(
    this.searchControl.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );
  private readonly selectedTemplate = toSignal(
    this.templateControl.valueChanges.pipe(startWith('all')),
    { initialValue: 'all' },
  );
  private readonly sortOption = toSignal(
    this.sortControl.valueChanges.pipe(startWith<VendorSortOption>('featured')),
    { initialValue: 'featured' as VendorSortOption },
  );

  protected readonly selectedCategory = signal<CategorySlug | 'all'>('all');
  protected readonly verifiedOnly = signal<boolean>(false);
  protected readonly pageLimit = signal<number>(18);

  protected readonly recentlyViewed = computed(() =>
    this.activity.recentlyViewedProducts().slice(0, 4),
  );

  protected readonly filteredVendors = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const category = this.selectedCategory();
    const template = this.selectedTemplate();
    const onlyVerified = this.verifiedOnly();
    const sort = this.sortOption();

    const list = this.allVendors().filter((vendor) => {
      if (onlyVerified && !vendor.verified) {
        return false;
      }
      if (category !== 'all' && !vendor.categories.includes(category)) {
        return false;
      }
      if (template !== 'all' && vendor.showroomTemplate !== template) {
        return false;
      }
      if (query.length > 0) {
        const haystack =
          `${vendor.name} ${vendor.origin} ${vendor.description} ${vendor.categories.join(' ')}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...list];
    switch (sort) {
      case 'name-asc':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'rating-desc':
        sorted.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
        break;
      case 'newest':
        sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      case 'most-products':
        sorted.sort(
          (a, b) =>
            this.catalog.getProductsByVendor(b.id).length -
            this.catalog.getProductsByVendor(a.id).length,
        );
        break;
      case 'featured':
      default:
        sorted.sort(
          (a, b) =>
            Number(b.isFeaturedInAtrium) - Number(a.isFeaturedInAtrium) ||
            b.rating - a.rating,
        );
        break;
    }

    return sorted;
  });

  protected readonly visibleVendors = computed(() =>
    this.filteredVendors().slice(0, this.pageLimit()),
  );

  protected selectCategory(category: CategorySlug | 'all'): void {
    this.selectedCategory.set(category);
    this.pageLimit.set(18);
  }

  protected toggleVerifiedOnly(): void {
    this.verifiedOnly.update((v) => !v);
    this.pageLimit.set(18);
  }

  protected loadMore(): void {
    this.pageLimit.update((n) => n + 18);
  }

  protected showAll(): void {
    this.pageLimit.set(this.filteredVendors().length);
  }

  protected resetFilters(): void {
    this.searchControl.setValue('');
    this.templateControl.setValue('all');
    this.sortControl.setValue('featured');
    this.selectedCategory.set('all');
    this.verifiedOnly.set(false);
    this.pageLimit.set(18);
  }
}
