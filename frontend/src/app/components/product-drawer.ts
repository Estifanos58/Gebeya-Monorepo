import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-product-drawer',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (product(); as item) {
      <aside
        class="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col bg-[#FAF8F5] border-l border-[#171513]/12 shadow-2xl"
        role="dialog"
        aria-modal="false"
        [attr.aria-label]="item.name + ' details'"
      >
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-[#171513]/10 px-6 py-4">
          <div class="min-w-0">
            <a
              [routerLink]="['/stores', vendor()?.slug]"
              (click)="showroom.closeProductDetail()"
              class="block truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B08948] hover:text-[#947034]"
            >
              {{ vendor()?.name }} · {{ vendor()?.origin }}
            </a>
            <p class="mt-0.5 text-[11px] text-[#686259]">
              {{ categoryName() }} · {{ item.editionNote }}
            </p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              (click)="toggleWishlist(item.id, item.name)"
              class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#171513]/12 text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
              [attr.aria-label]="isWishlisted() ? 'Remove from wishlist' : 'Save to wishlist'"
              [attr.aria-pressed]="isWishlisted()"
            >
              <mat-icon
                class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]"
                [class.text-[#B08948]]="isWishlisted()"
              >
                {{ isWishlisted() ? 'favorite' : 'favorite_border' }}
              </mat-icon>
            </button>
            <button
              type="button"
              (click)="showroom.closeProductDetail()"
              class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#171513]/12 text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
              aria-label="Close product panel"
            >
              <mat-icon class="!text-[19px] !w-[19px] !h-[19px] !leading-[19px]">close</mat-icon>
            </button>
          </div>
        </div>

        <!-- Scrollable Body -->
        <div class="gebeya-scroll flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <!-- Studio Photography -->
          <div
            class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#171513]/10"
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
              <div class="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#FAF8F5]">
                <span class="font-display text-2xl">{{ item.name }}</span>
                <span class="mt-1 text-xs opacity-80">{{ vendor()?.name }}</span>
              </div>
            }
          </div>

          <!-- Title + Price -->
          <div>
            <div class="flex items-start justify-between gap-4">
              <h2 class="font-display text-3xl font-medium leading-tight text-[#171513]">
                {{ item.name }}
              </h2>
              <p class="shrink-0 tabular-nums text-xl font-semibold text-[#171513]">
                {{ prefs.formatPrice(activePrice()) }}
              </p>
            </div>
            <p class="mt-1.5 text-sm leading-relaxed text-[#524C44]">
              {{ item.tagline }}
            </p>
          </div>

          <!-- Colorway / Finish Variants (updates live 3D display tint) -->
          <div class="space-y-2.5 border-t border-[#171513]/10 pt-4">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium uppercase tracking-[0.14em] text-[#686259]">
                Finish & Material
              </span>
              <span class="font-medium text-[#171513]">{{ activeVariant()?.name }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (variant of item.variants; track variant.id) {
                <button
                  type="button"
                  (click)="selectVariant(item.id, variant.id)"
                  class="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer"
                  [class.border-[#171513]]="activeVariant()?.id === variant.id"
                  [class.bg-[#171513]/5]="activeVariant()?.id === variant.id"
                  [class.border-[#171513]/15]="activeVariant()?.id !== variant.id"
                  [class.text-[#171513]]="true"
                >
                  <span
                    class="h-3.5 w-3.5 rounded-full border border-[#171513]/25"
                    [style.backgroundColor]="variant.swatchHex"
                  ></span>
                  <span>{{ variant.name }}</span>
                  @if (variant.priceDelta > 0) {
                    <span class="tabular-nums text-[11px] text-[#686259]">
                      +{{ prefs.formatPrice(variant.priceDelta) }}
                    </span>
                  }
                </button>
              }
            </div>
          </div>

          <!-- Size Selector -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium uppercase tracking-[0.14em] text-[#686259]">
                Size / Edition
              </span>
              <span class="font-medium text-[#171513]">{{ selectedSize() }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (sz of item.sizes; track sz) {
                <button
                  type="button"
                  (click)="selectedSize.set(sz)"
                  class="min-w-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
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
          <div class="flex items-center gap-3 pt-1">
            <div class="inline-flex items-center rounded-xl border border-[#171513]/15 bg-[#F4F1EC]">
              <button
                type="button"
                (click)="decrementQty()"
                class="flex h-11 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-l-xl cursor-pointer"
                aria-label="Decrease quantity"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">remove</mat-icon>
              </button>
              <span class="w-8 text-center tabular-nums text-sm font-medium text-[#171513]">
                {{ quantity() }}
              </span>
              <button
                type="button"
                (click)="incrementQty()"
                class="flex h-11 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-r-xl cursor-pointer"
                aria-label="Increase quantity"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
              </button>
            </div>

            <button
              type="button"
              (click)="addToCart()"
              class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px]">shopping_bag</mat-icon>
              <span>{{ prefs.t('addToBag') }} · {{ prefs.formatPrice(activePrice() * quantity()) }}</span>
            </button>
          </div>

          <!-- Craftsmanship Notes -->
          <div class="space-y-2.5 border-t border-[#171513]/10 pt-4 text-xs leading-relaxed text-[#524C44]">
            <p>{{ item.description }}</p>
            <div class="grid grid-cols-1 gap-2 rounded-xl bg-[#F4F1EC] p-3.5 text-[11px]">
              <div>
                <span class="font-semibold uppercase tracking-[0.12em] text-[#171513]">Materials: </span>
                <span>{{ item.materials }}</span>
              </div>
              <div>
                <span class="font-semibold uppercase tracking-[0.12em] text-[#171513]">Dimensions: </span>
                <span>{{ item.dimensions }}</span>
              </div>
              <p class="pt-1 text-[10px] text-[#7A7268]">
                Local demonstration catalog · Swatch selection updates the live 3D GLB material.
              </p>
            </div>
          </div>
        </div>

        <!-- Footer Deep Links -->
        <div class="flex items-center gap-2 border-t border-[#171513]/10 bg-[#F4F1EC] px-6 py-3.5">
          <a
            [routerLink]="['/products', item.slug]"
            (click)="showroom.closeProductDetail()"
            class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#171513] hover:border-[#171513] transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">open_in_new</mat-icon>
            <span>Full Product Page</span>
          </a>
          @if (vendor(); as house) {
            <a
              [routerLink]="['/stores', house.slug, 'showroom']"
              (click)="showroom.closeProductDetail()"
              class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#B08948]/50 bg-[#FAF8F5] px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#947034] hover:bg-[#B08948]/10 transition-colors"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">view_in_ar</mat-icon>
              <span>Vendor 3D Room</span>
            </a>
          }
        </div>
      </aside>
    }
  `,
})
export class ProductDrawer {
  protected readonly showroom = inject(ShowroomStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly activity = inject(UserActivityStore);
  protected readonly prefs = inject(PreferencesService);

  protected readonly product = this.showroom.selectedProduct;
  protected readonly selectedSize = signal<string>('One Size');
  protected readonly quantity = signal<number>(1);
  protected readonly imageFailed = signal<boolean>(false);

  protected readonly isWishlisted = computed(() => {
    const p = this.product();
    return p ? this.activity.wishlistIds().includes(p.id) : false;
  });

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

  constructor() {
    effect(() => {
      const p = this.product();
      if (p) {
        this.selectedSize.set(p.sizes[0] ?? 'One Size');
        this.quantity.set(1);
        this.imageFailed.set(false);
        untracked(() => this.activity.recordViewed(p.id));
      }
    });
  }

  protected async toggleWishlist(productId: string, name: string): Promise<void> {
    const res = await this.activity.toggleWishlistAsync(productId);
    if (!res.ok) {
      this.showroom.showToast(res.error ?? 'Could not update wishlist.');
      return;
    }
    this.showroom.showToast(
      res.added ? `Saved ${name} to wishlist` : `Removed ${name} from wishlist`,
    );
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

  protected async addToCart(): Promise<void> {
    const p = this.product();
    const v = this.activeVariant();
    if (!p || !v) return;
    const ok = await this.cart.addItemAsync(p.id, v.id, this.selectedSize(), this.quantity());
    if (ok) {
      this.showroom.showToast(`Added ${p.name} (${v.name}) to bag`);
    } else {
      this.showroom.showToast(this.cart.stockNotice() ?? `Could not add ${p.name} to bag`);
    }
  }

  protected onEscape(): void {
    if (this.product()) {
      this.showroom.closeProductDetail();
    }
  }
}
