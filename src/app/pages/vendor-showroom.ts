import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SHOWROOM_TEMPLATE_LABELS } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';
import { ShowroomViewport } from '../showroom/showroom-viewport';

@Component({
  selector: 'app-vendor-showroom',
  imports: [MatIconModule, RouterLink, ShowroomViewport],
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

        <!-- Compact Branded Showroom Header Overlay (top-left) -->
        <div
          class="pointer-events-auto absolute top-4 left-4 z-20 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] px-4 py-3 shadow-md"
        >
          <img
            [src]="house.logoUrl"
            [alt]="house.name"
            referrerpolicy="no-referrer"
            class="h-10 w-10 shrink-0 rounded-xl border border-[#171513]/12"
          />
          <div class="min-w-0 pr-2">
            <div class="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
              <span>{{ templateLabel() }}</span>
              <span>·</span>
              <span>{{ house.origin }}</span>
            </div>
            <h1 class="truncate font-display text-xl sm:text-2xl font-medium leading-tight text-[#171513]">
              {{ house.name }}
            </h1>
          </div>

          <div class="flex items-center gap-1.5">
            <a
              [routerLink]="['/stores', house.slug]"
              class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#171513] hover:border-[#171513] transition-colors"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">grid_view</mat-icon>
              <span>Catalog ({{ allVendorProducts().length }})</span>
            </a>

            <button
              type="button"
              (click)="switcherOpen.set(!switcherOpen())"
              class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#171513] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">swap_horiz</mat-icon>
              <span>Switch House</span>
            </button>
          </div>
        </div>

        <!-- Back to Grand Atrium Quick Return (top-right on desktop) -->
        <div class="hidden md:flex absolute top-4 right-4 z-20 items-center gap-2">
          <a
            routerLink="/"
            class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/12 bg-[#FAF8F5] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#171513] shadow-sm hover:border-[#B08948] transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#B08948]">
              account_balance
            </mat-icon>
            <span>Grand Atrium</span>
          </a>
        </div>

        <!-- Quick Vendor Switcher Panel (verifies smooth disposal & cart retention across showrooms) -->
        @if (switcherOpen()) {
          <aside
            class="absolute top-24 left-4 z-30 w-80 max-w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-[#171513]/15 bg-[#FAF8F5] shadow-xl"
            aria-label="Switch vendor 3D showroom"
          >
            <div class="flex items-center justify-between border-b border-[#171513]/10 px-4 py-3">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                Jump to Another 3D Showroom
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
            <div class="gebeya-scroll max-h-72 overflow-y-auto p-2 space-y-1">
              @for (other of suggestedShowrooms(); track other.id) {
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
                    <p class="truncate text-xs font-semibold text-[#171513]">{{ other.name }}</p>
                    <p class="truncate text-[10px] text-[#686259]">
                      {{ getTemplateLabel(other.showroomTemplate) }} · {{ other.origin }}
                    </p>
                  </div>
                </a>
              }
            </div>
            <div class="border-t border-[#171513]/10 bg-[#F4F1EC] p-2.5 text-center">
              <a
                routerLink="/stores"
                (click)="switcherOpen.set(false)"
                class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#947034] hover:text-[#171513]"
              >
                Browse All {{ totalVendors }} Vendors →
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
  protected readonly showroom = inject(ShowroomStore);

  private readonly vendorSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('vendorSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly switcherOpen = signal(false);
  protected readonly totalVendors = this.catalog.getVendorCount();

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

  protected readonly suggestedShowrooms = computed(() =>
    this.catalog.getVendors().slice(0, 10),
  );

  protected getTemplateLabel(template: keyof typeof SHOWROOM_TEMPLATE_LABELS): string {
    return SHOWROOM_TEMPLATE_LABELS[template];
  }
}
