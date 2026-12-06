import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { SHOWROOM_TEMPLATE_LABELS } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';
import { ShowroomViewport } from '../showroom/showroom-viewport';

@Component({
  selector: 'app-vendor-showroom',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink, ShowroomViewport],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (vendor(); as house) {
      <main class="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-[#EAE4DA]">
        <!-- Dedicated Level C Individual Vendor 3D Showroom -->
        <app-showroom-viewport
          mode="vendor"
          [vendor]="house"
          heightClass="h-full"
        />

        <!-- Compact Branded Showroom Header Overlay (top-left, clear of top-right quality controls) -->
        <div
          class="pointer-events-auto absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex max-w-[calc(100%-1.5rem)] md:max-w-[58%] flex-wrap items-center gap-2.5 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] px-3.5 py-2.5 shadow-md"
        >
          <img
            [src]="house.logoUrl"
            [alt]="house.name"
            referrerpolicy="no-referrer"
            class="h-9 w-9 shrink-0 rounded-xl border border-[#171513]/12"
          />
          <div class="min-w-0 pr-1">
            <div class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B08948]">
              <span>{{ templateLabel() }}</span>
              <span>·</span>
              <span>{{ house.origin }}</span>
            </div>
            <h1 class="flex items-center gap-1.5 truncate font-display text-xl sm:text-2xl font-medium leading-tight text-[#171513]">
              <span class="truncate">{{ house.name }}</span>
              @if (house.verified) {
                <mat-icon
                  class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] shrink-0 text-[#B08948]"
                  [title]="house.verificationNote"
                >
                  verified
                </mat-icon>
              }
            </h1>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <a
              routerLink="/"
              class="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[#171513]/12 bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#524C44] hover:border-[#B08948] hover:text-[#171513] transition-colors"
              title="Return to Gebeya Grand Atrium"
            >
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#B08948]">
                account_balance
              </mat-icon>
              <span class="hidden sm:inline">Atrium</span>
            </a>

            <a
              [routerLink]="['/stores', house.slug]"
              class="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#171513] hover:border-[#171513] transition-colors"
            >
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">storefront</mat-icon>
              <span>Catalog ({{ allVendorProducts().length }})</span>
            </a>

            <button
              type="button"
              (click)="toggleSwitcher()"
              class="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#171513] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors cursor-pointer"
              [attr.aria-expanded]="switcherOpen()"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">swap_horiz</mat-icon>
              <span>Switch House</span>
            </button>
          </div>
        </div>

        <!-- Searchable Vendor Switcher Panel (covers all 52+ houses) -->
        @if (switcherOpen()) {
          <aside
            class="absolute top-24 left-3 sm:left-4 z-30 w-84 max-w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl border border-[#171513]/15 bg-[#FAF8F5] shadow-xl"
            aria-label="Search and switch vendor 3D showroom"
          >
            <div class="flex items-center justify-between border-b border-[#171513]/10 px-4 py-3">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                Switch 3D Showroom ({{ filteredShowrooms().length }}/{{ totalVendors() }})
              </span>
              <button
                type="button"
                (click)="switcherOpen.set(false)"
                class="text-[#686259] hover:text-[#171513] cursor-pointer"
                aria-label="Close house switcher"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">close</mat-icon>
              </button>
            </div>

            <!-- Reactive Search Input -->
            <div class="border-b border-[#171513]/10 bg-[#F4F1EC] px-3 py-2">
              <div class="relative">
                <mat-icon
                  class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 !text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#8A8277]"
                >
                  search
                </mat-icon>
                <input
                  type="search"
                  [formControl]="switcherSearchControl"
                  placeholder="Filter {{ totalVendors() }} houses by name or city..."
                  aria-label="Filter vendor showrooms"
                  class="h-9 w-full rounded-xl border border-[#171513]/15 bg-[#FAF8F5] pl-8 pr-3 text-xs text-[#171513] placeholder:text-[#8A8277] focus:border-[#B08948] focus:outline-none"
                />
              </div>
            </div>

            <div class="gebeya-scroll max-h-72 overflow-y-auto p-2 space-y-1">
              @if (filteredShowrooms().length === 0) {
                <p class="py-6 text-center text-xs text-[#686259]">
                  No houses match "{{ switcherQuery() }}".
                </p>
              } @else {
                @for (other of filteredShowrooms(); track other.id) {
                  <a
                    [routerLink]="['/stores', other.slug, 'showroom']"
                    (click)="switcherOpen.set(false)"
                    class="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#F4F1EC] transition-colors"
                    [class.bg-[#F4F1EC]]="other.slug === house.slug"
                  >
                    <img
                      [src]="other.logoUrl"
                      [alt]="other.name"
                      referrerpolicy="no-referrer"
                      class="h-8 w-8 shrink-0 rounded-lg"
                    />
                    <div class="min-w-0 flex-1">
                      <p class="flex items-center gap-1 truncate text-xs font-semibold text-[#171513]">
                        <span class="truncate">{{ other.name }}</span>
                        @if (other.verified) {
                          <mat-icon
                            class="!text-[12px] !w-[12px] !h-[12px] !leading-[12px] shrink-0 text-[#B08948]"
                            [title]="other.verificationNote"
                          >
                            verified
                          </mat-icon>
                        }
                      </p>
                      <p class="truncate text-[10px] text-[#686259]">
                        {{ getTemplateLabel(other.showroomTemplate) }} · {{ other.origin }}
                      </p>
                    </div>
                  </a>
                }
              }
            </div>
            <div class="border-t border-[#171513]/10 bg-[#F4F1EC] p-2.5 text-center">
              <a
                routerLink="/stores"
                (click)="switcherOpen.set(false)"
                class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#947034] hover:text-[#171513]"
              >
                Browse Full Directory ({{ totalVendors() }} Houses) →
              </a>
            </div>
          </aside>
        }
      </main>
    } @else {
      <main class="mx-auto max-w-2xl px-4 py-24 text-center">
        <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
          Showroom Unavailable
        </p>
        <h1 class="mt-2 font-display text-4xl font-medium text-[#171513]">
          Vendor showroom not found
        </h1>
        <p class="mt-3 text-sm text-[#686259]">
          Choose any house from the directory to enter its dedicated 3D showroom.
        </p>
        <a
          routerLink="/stores"
          class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
          <span>Open Vendor Directory</span>
        </a>
      </main>
    }
  `,
})
export class VendorShowroomPage {
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(CatalogRepository);
  private readonly seo = inject(SeoService);

  constructor() {
    effect(() => {
      const v = this.vendor();
      this.seo.setPageMetadata({
        title: v ? `${v.name} — 3D Showroom` : '3D Showroom Not Found',
        description: v
          ? `Explore ${v.name}'s interactive 3D digital showroom on Gebeya 3D.`
          : 'The requested 3D showroom could not be found.',
        canonicalPath: v ? `/stores/${v.slug}/showroom` : undefined,
        robots: v ? 'noindex, follow' : 'noindex, nofollow',
      });
    });
  }
  protected readonly showroom = inject(ShowroomStore);

  private readonly vendorSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('vendorSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly switcherOpen = signal(false);
  protected readonly totalVendors = computed(() => this.catalog.getVendorCount());
  protected readonly switcherSearchControl = new FormControl('', { nonNullable: true });

  protected readonly switcherQuery = toSignal(
    this.switcherSearchControl.valueChanges.pipe(startWith('')),
    { initialValue: '' },
  );

  protected readonly vendor = computed(() =>
    this.catalog.getVendorBySlug(this.vendorSlug()) ?? null,
  );

  protected readonly allVendorProducts = computed(() => {
    const house = this.vendor();
    return house ? this.catalog.getProductsByVendor(house.id) : [];
  });

  protected readonly templateLabel = computed(() => {
    const house = this.vendor();
    return house ? SHOWROOM_TEMPLATE_LABELS[house.showroomTemplate] : '';
  });

  protected readonly filteredShowrooms = computed(() => {
    const q = this.switcherQuery().trim().toLowerCase();
    const all = this.catalog.getVendors();
    if (!q) {
      return all.slice(0, 20);
    }
    return all
      .filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          v.origin.toLowerCase().includes(q) ||
          SHOWROOM_TEMPLATE_LABELS[v.showroomTemplate].toLowerCase().includes(q) ||
          v.categories.some((c) => c.includes(q)),
      )
      .slice(0, 25);
  });

  protected toggleSwitcher(): void {
    const next = !this.switcherOpen();
    this.switcherOpen.set(next);
    if (!next) {
      this.switcherSearchControl.setValue('');
    }
  }

  protected getTemplateLabel(template: keyof typeof SHOWROOM_TEMPLATE_LABELS): string {
    return SHOWROOM_TEMPLATE_LABELS[template];
  }
}
