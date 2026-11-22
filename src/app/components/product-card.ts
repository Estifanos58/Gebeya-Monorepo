import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Product } from '../models/marketplace';
import { CatalogRepository } from '../services/catalog';

@Component({
  selector: 'app-product-card',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="group flex flex-col overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] transition-all duration-300 hover:border-[#B08948]/50 hover:shadow-md"
    >
      <a
        [routerLink]="['/products', product().slug]"
        class="relative block aspect-[4/3] w-full overflow-hidden bg-[#EAE5DD]"
        [style.backgroundColor]="product().fallbackTone"
      >
        @if (!imgFailed()) {
          <img
            [src]="product().imageUrl"
            [alt]="product().name"
            referrerpolicy="no-referrer"
            loading="lazy"
            (error)="imgFailed.set(true)"
            class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        } @else {
          <div class="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#FAF8F5]">
            <span class="font-display text-xl tracking-[0.06em]">{{ product().name }}</span>
            <span class="mt-1 text-[10px] uppercase tracking-[0.2em] opacity-75">
              {{ vendorName() }}
            </span>
          </div>
        }
      </a>

      <div class="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <!-- Unboxed subtle metadata line -->
          <div class="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#686259]">
            <a
              [routerLink]="['/stores', vendorSlug()]"
              class="truncate hover:text-[#B08948] transition-colors"
            >
              {{ vendorName() }}
            </a>
            <span class="shrink-0 text-[#B08948]">{{ categoryShortLabel() }}</span>
          </div>

          <a
            [routerLink]="['/products', product().slug]"
            class="mt-1.5 block font-display text-xl font-medium leading-snug text-[#171513] group-hover:text-[#947034] transition-colors"
          >
            {{ product().name }}
          </a>

          <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-[#686259]">
            {{ product().tagline }}
          </p>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-[#171513]/8 pt-3.5">
          <div class="flex items-baseline gap-2">
            <span class="tabular-nums text-sm font-semibold text-[#171513]">
              \${{ product().price.toLocaleString() }}
            </span>
            <span class="text-[11px] text-[#686259]">
              {{ product().variants.length }} finishes
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            @if (allowQuickInspect()) {
              <button
                type="button"
                (click)="quickInspect.emit(product().id)"
                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#171513] hover:border-[#B08948] hover:text-[#947034] transition-colors cursor-pointer"
                aria-label="Quick preview product"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">visibility</mat-icon>
                <span>Preview</span>
              </button>
            }
            <a
              [routerLink]="['/products', product().slug]"
              class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
            >
              <span>Details</span>
            </a>
          </div>
        </div>
      </div>
    </article>
  `,
})
export class ProductCard {
  private readonly catalog = inject(CatalogRepository);

  readonly product = input.required<Product>();
  readonly allowQuickInspect = input<boolean>(false);
  readonly quickInspect = output<string>();

  protected readonly imgFailed = signal(false);

  protected readonly vendor = computed(() =>
    this.catalog.getVendorById(this.product().vendorId),
  );

  protected readonly vendorName = computed(() => this.vendor()?.name ?? 'Gebeya House');
  protected readonly vendorSlug = computed(() => this.vendor()?.slug ?? '');

  protected readonly categoryShortLabel = computed(() => {
    const cat = this.catalog.getCategoryBySlug(this.product().categorySlug);
    return cat?.shortLabel ?? this.product().categorySlug;
  });
}
