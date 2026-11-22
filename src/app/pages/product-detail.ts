import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ProductCard } from '../components/product-card';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-product-detail',
  imports: [MatIconModule, RouterLink, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      @if (product(); as item) {
        <section class="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
          <!-- Breadcrumbs -->
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-[#686259]">
            <a routerLink="/" class="hover:text-[#171513]">Grand Atrium</a>
            <span>/</span>
            <a [routerLink]="['/categories', item.categorySlug]" class="hover:text-[#171513]">
              {{ categoryName() }}
            </a>
            <span>/</span>
            @if (vendor(); as house) {
              <a [routerLink]="['/stores', house.slug]" class="hover:text-[#171513]">
                {{ house.name }}
              </a>
              <span>/</span>
            }
            <span class="text-[#171513]">{{ item.name }}</span>
          </nav>

          <!-- 2-Column Editorial Product Split -->
          <div class="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <!-- Left: Studio Media -->
            <div class="lg:col-span-7">
              <div
                class="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[#171513]/10 shadow-sm"
                [style.backgroundColor]="item.fallbackTone"
              >
                @if (!imageFailed()) {
                  <img
                    [src]="item.imageUrl"
                    [alt]="item.name"
                    referrerpolicy="no-referrer"
                    (error)="imageFailed.set(true)"
                    class="h-full w-full object-cover"
                  />
                } @else {
                  <div class="flex h-full w-full flex-col items-center justify-center p-8 text-center text-[#FAF8F5]">
                    <span class="font-display text-3xl">{{ item.name }}</span>
                    <span class="mt-2 text-xs uppercase tracking-[0.2em] opacity-75">
                      {{ vendor()?.name }}
                    </span>
                  </div>
                }
              </div>

              <!-- Craftsmanship Details Card -->
              <div class="mt-6 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
                <h2 class="font-display text-2xl font-medium text-[#171513]">
                  Atelier Provenance & Specifications
                </h2>
                <p class="mt-2.5 text-sm leading-relaxed text-[#524C44]">
                  {{ item.description }}
                </p>
                <dl class="mt-5 grid grid-cols-1 gap-4 border-t border-[#171513]/10 pt-4 sm:grid-cols-3 text-xs">
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">Materials</dt>
                    <dd class="mt-1 text-[#171513]">{{ item.materials }}</dd>
                  </div>
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">Dimensions</dt>
                    <dd class="mt-1 text-[#171513]">{{ item.dimensions }}</dd>
                  </div>
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">Edition</dt>
                    <dd class="mt-1 text-[#171513]">{{ item.editionNote }}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <!-- Right: Contiguous Purchase Module -->
            <div class="lg:col-span-5">
              <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-8 shadow-sm">
                @if (vendor(); as house) {
                  <div class="flex items-center justify-between gap-3 border-b border-[#171513]/10 pb-4">
                    <a
                      [routerLink]="['/stores', house.slug]"
                      class="flex items-center gap-3 min-w-0 group"
                    >
                      <img
                        [src]="house.logoUrl"
                        [alt]="house.name"
                        referrerpolicy="no-referrer"
                        class="h-10 w-10 rounded-xl border border-[#171513]/10 shrink-0"
                      />
                      <div class="min-w-0">
                        <p class="truncate text-xs font-semibold uppercase tracking-[0.16em] text-[#B08948] group-hover:text-[#947034]">
                          {{ house.name }}
                        </p>
                        <p class="truncate text-[11px] text-[#686259]">
                          {{ house.origin }} · ★ {{ house.rating.toFixed(1) }}
                        </p>
                      </div>
                    </a>

                    @if (house.showroomEnabled) {
                      <a
                        [routerLink]="['/stores', house.slug, 'showroom']"
                        class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#B08948]/50 bg-[#F4F1EC] px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#947034] hover:bg-[#B08948]/10 transition-colors"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">view_in_ar</mat-icon>
                        <span>3D Room</span>
                      </a>
                    }
                  </div>
                }

                <div class="mt-5">
                  <p class="text-[11px] font-medium uppercase tracking-[0.18em] text-[#686259]">
                    {{ categoryName() }}
                  </p>
                  <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium leading-tight text-[#171513]">
                    {{ item.name }}
                  </h1>
                  <p class="mt-2 text-sm leading-relaxed text-[#524C44]">
                    {{ item.tagline }}
                  </p>
                  <p class="mt-4 tabular-nums text-2xl font-semibold text-[#171513]">
                    \${{ activePrice().toLocaleString() }}
                    <span class="ml-1 text-xs font-normal text-[#686259]">USD</span>
                  </p>
                </div>

                <!-- Colorway / Finish Selection -->
                <div class="mt-6 space-y-2.5 border-t border-[#171513]/10 pt-5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Finish & Colorway
                    </span>
                    <span class="font-medium text-[#171513]">{{ activeVariant()?.name }}</span>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    @for (variant of item.variants; track variant.id) {
                      <button
                        type="button"
                        (click)="selectVariant(item.id, variant.id)"
                        class="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer"
                        [class.border-[#171513]]="activeVariant()?.id === variant.id"
                        [class.bg-[#171513]/5]="activeVariant()?.id === variant.id"
                        [class.border-[#171513]/15]="activeVariant()?.id !== variant.id"
                      >
                        <span
                          class="h-3.5 w-3.5 rounded-full border border-[#171513]/25"
                          [style.backgroundColor]="variant.swatchHex"
                        ></span>
                        <span>{{ variant.name }}</span>
                        @if (variant.priceDelta > 0) {
                          <span class="tabular-nums text-[11px] text-[#686259]">
                            +\${{ variant.priceDelta }}
                          </span>
                        }
                      </button>
                    }
                  </div>
                </div>

                <!-- Size Selection -->
                <div class="mt-5 space-y-2.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Size / Fit
                    </span>
                    <span class="font-medium text-[#171513]">{{ selectedSize() }}</span>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    @for (sz of item.sizes; track sz) {
                      <button
                        type="button"
                        (click)="selectedSize.set(sz)"
                        class="min-w-[48px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
                        [class.bg-[#171513]]="selectedSize() === sz"
                        [class.text-[#FAF8F5]]="selectedSize() === sz"
                        [class.border-[#171513]]="selectedSize() === sz"
                        [class.border-[#171513]/15]="selectedSize() !== sz"
                        [class.text-[#171513]]="selectedSize() !== sz"
                      >
                        {{ sz }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Quantity + Add to Bag -->
                <div class="mt-6 flex items-center gap-3">
                  <div class="inline-flex items-center rounded-xl border border-[#171513]/15 bg-[#F4F1EC]">
                    <button
                      type="button"
                      (click)="decrementQty()"
                      class="flex h-12 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-l-xl cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">remove</mat-icon>
                    </button>
                    <span class="w-9 text-center tabular-nums text-sm font-medium text-[#171513]">
                      {{ quantity() }}
                    </span>
                    <button
                      type="button"
                      (click)="incrementQty()"
                      class="flex h-12 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-r-xl cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
                    </button>
                  </div>

                  <button
                    type="button"
                    (click)="addToCart()"
                    class="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors cursor-pointer"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">
                      shopping_bag
                    </mat-icon>
                    <span>Add to Bag · \${{ (activePrice() * quantity()).toLocaleString() }}</span>
                  </button>
                </div>

                <div class="mt-4 flex items-center justify-between text-[11px] text-[#686259]">
                  <span>Complimentary courier shipping above $500</span>
                  <a routerLink="/cart" class="font-medium text-[#171513] underline">
                    View Bag
                  </a>
                </div>
              </div>
            </div>
          </div>

          <!-- Related Pieces -->
          @if (relatedProducts().length > 0) {
            <section class="mt-14 border-t border-[#171513]/10 pt-10">
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                Continue Exploring
              </p>
              <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                Related Works
              </h2>
              <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                @for (rel of relatedProducts(); track rel.id) {
                  <app-product-card [product]="rel" />
                }
              </div>
            </section>
          }
        </section>
      } @else {
        <section class="mx-auto max-w-2xl px-4 py-24 text-center">
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Piece Not Found
          </p>
          <h1 class="mt-2 font-display text-4xl font-medium text-[#171513]">
            This product listing is unavailable
          </h1>
          <a
            routerLink="/stores"
            class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
            <span>Browse Vendors</span>
          </a>
        </section>
      }
    </main>
  `,
})
export class ProductDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);

  private readonly productSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('productSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly selectedSize = signal<string>('One Size');
  protected readonly quantity = signal<number>(1);
  protected readonly imageFailed = signal<boolean>(false);

  protected readonly product = computed(() =>
    this.catalog.getProductBySlug(this.productSlug()) ?? null,
  );

  protected readonly vendor = computed(() => {
    const p = this.product();
    return p ? this.catalog.getVendorById(p.vendorId) ?? null : null;
  });

  protected readonly categoryName = computed(() => {
    const p = this.product();
    if (!p) return '';
    return this.catalog.getCategoryBySlug(p.categorySlug)?.name ?? p.categorySlug;
  });

  protected readonly activeVariant = computed(() => {
    const p = this.product();
    if (!p) return null;
    const chosenId = this.showroom.selectedVariantByProduct()[p.id];
    return p.variants.find((v) => v.id === chosenId) ?? p.variants[0] ?? null;
  });

  protected readonly activePrice = computed(() => {
    const p = this.product();
    const v = this.activeVariant();
    if (!p) return 0;
    return p.price + (v?.priceDelta ?? 0);
  });

  protected readonly relatedProducts = computed(() => {
    const p = this.product();
    return p ? this.catalog.getRelatedProducts(p, 4) : [];
  });

  constructor() {
    effect(() => {
      const p = this.product();
      if (p) {
        this.selectedSize.set(p.sizes[0] ?? 'One Size');
        this.quantity.set(1);
        this.imageFailed.set(false);
      }
    });
  }

  protected selectVariant(productId: string, variantId: string): void {
    this.showroom.setProductVariant(productId, variantId);
  }

  protected incrementQty(): void {
    this.quantity.update((q) => Math.min(10, q + 1));
  }

  protected decrementQty(): void {
    this.quantity.update((q) => Math.max(1, q - 1));
  }

  protected addToCart(): void {
    const p = this.product();
    const v = this.activeVariant();
    if (!p || !v) return;
    this.cart.addItem(p.id, v.id, this.selectedSize(), this.quantity());
    this.showroom.showToast(`Added ${p.name} (${v.name}) to bag`);
  }
}
