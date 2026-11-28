import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { SHOWROOM_TEMPLATE_LABELS, Vendor } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';
import { PreferencesService } from '../services/preferences';

@Component({
  selector: 'app-vendor-card',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="group flex flex-col overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] transition-all duration-300 hover:border-[#B08948]/50 hover:shadow-md"
    >
      <!-- Banner + Brand Monogram Logo -->
      <div
        class="relative h-36 w-full overflow-hidden"
        [style.backgroundColor]="vendor().primaryColor"
      >
        @if (!bannerFailed()) {
          <img
            [src]="vendor().bannerUrl"
            [alt]="vendor().name + ' showroom banner'"
            referrerpolicy="no-referrer"
            loading="lazy"
            (error)="bannerFailed.set(true)"
            class="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-[1.04]"
          />
        }
        <div
          class="pointer-events-none absolute inset-0"
          style="background: linear-gradient(180deg, rgba(23,21,19,0.12) 0%, rgba(23,21,19,0.72) 100%);"
        ></div>

        <!-- Subtle Brand Color Strip -->
        <div
          class="absolute inset-x-0 top-0 h-1"
          [style.backgroundColor]="vendor().secondaryColor"
        ></div>

        <div class="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <img
              [src]="vendor().logoUrl"
              [alt]="vendor().name + ' monogram'"
              referrerpolicy="no-referrer"
              class="h-11 w-11 shrink-0 rounded-xl border border-[#FAF8F5]/30 shadow-sm"
            />
            <div class="min-w-0">
              <h3 class="flex items-center gap-1.5 truncate font-display text-xl font-medium leading-tight text-[#FAF8F5]">
                <span class="truncate">{{ vendor().name }}</span>
                @if (vendor().verified) {
                  <mat-icon
                    class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] shrink-0 text-[#E4C992]"
                    [title]="vendor().verificationNote"
                    aria-label="Verified demonstration house"
                  >
                    verified
                  </mat-icon>
                }
              </h3>
              <p class="truncate text-[11px] tracking-[0.06em] text-[#E6DDD1]">
                {{ vendor().origin }} · Est. {{ vendor().founded }}@if (vendor().verified) { · Verified Demo }
              </p>
            </div>
          </div>

          <div
            class="flex items-center gap-1 shrink-0 text-xs font-medium text-[#F4E6C8] tabular-nums"
            title="Mock demonstration rating from local catalog"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">star</mat-icon>
            <span>{{ vendor().rating.toFixed(1) }}</span>
          </div>
        </div>
      </div>

      <!-- Body: Categories, Description, Sample Products -->
      <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div class="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.16em] text-[#B08948]">
            <span class="truncate">{{ categoryLine() }}</span>
            <span class="shrink-0 text-[#686259] tabular-nums">
              {{ products().length }} pieces
            </span>
          </div>

          <p class="mt-2 line-clamp-2 text-xs leading-relaxed text-[#524C44]">
            {{ vendor().description }}
          </p>

          <!-- Sample Products Preview -->
          @if (sampleProducts().length > 0) {
            <div class="mt-3.5 border-t border-[#171513]/8 pt-3">
              <p class="text-[10px] font-medium uppercase tracking-[0.16em] text-[#686259]">
                Featured Works · {{ templateLabel() }}
              </p>
              <div class="mt-2 grid grid-cols-2 gap-2">
                @for (item of sampleProducts(); track item.id) {
                  <a
                    [routerLink]="['/products', item.slug]"
                    class="flex items-center gap-2 rounded-lg border border-[#171513]/8 bg-[#F4F1EC] p-1.5 hover:border-[#B08948]/50 transition-colors min-w-0"
                  >
                    <img
                      [src]="item.imageUrl"
                      [alt]="item.name"
                      referrerpolicy="no-referrer"
                      loading="lazy"
                      class="h-8 w-8 shrink-0 rounded-md object-cover bg-[#E4DDD2]"
                    />
                    <div class="min-w-0">
                      <p class="truncate text-[11px] font-medium text-[#171513]">
                        {{ item.name }}
                      </p>
                      <p class="tabular-nums text-[10px] text-[#686259]">
                        {{ prefs.formatPrice(item.price) }}
                      </p>
                    </div>
                  </a>
                }
              </div>
            </div>
          }
        </div>

        <!-- Actions -->
        <div class="mt-4 flex items-center gap-2 pt-3 border-t border-[#171513]/8">
          <a
            [routerLink]="['/stores', vendor().slug]"
            class="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#171513]/15 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#171513] hover:border-[#171513] transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">storefront</mat-icon>
            <span>Catalog</span>
          </a>

          @if (vendor().showroomEnabled) {
            <a
              [routerLink]="['/stores', vendor().slug, 'showroom']"
              class="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#171513] px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">view_in_ar</mat-icon>
              <span>3D Showroom</span>
            </a>
          }
        </div>
      </div>
    </article>
  `,
})
export class VendorCard {
  private readonly catalog = inject(CatalogRepository);
  protected readonly prefs = inject(PreferencesService);

  readonly vendor = input.required<Vendor>();
  protected readonly bannerFailed = signal(false);

  protected readonly products = computed(() =>
    this.catalog.getProductsByVendor(this.vendor().id),
  );

  protected readonly sampleProducts = computed(() => this.products().slice(0, 2));

  protected readonly categoryLine = computed(() =>
    this.vendor()
      .categories.map((slug) => this.catalog.getCategoryBySlug(slug)?.shortLabel ?? slug)
      .join(' · '),
  );

  protected readonly templateLabel = computed(
    () => SHOWROOM_TEMPLATE_LABELS[this.vendor().showroomTemplate],
  );
}
