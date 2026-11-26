import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Product3dViewer } from '../components/product-3d-viewer';
import { ProductCard } from '../components/product-card';
import { SizeGuideModal } from '../components/size-guide-modal';
import { COLOR_FAMILY_LABELS, MATERIAL_LABELS } from '../models/marketplace';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { INVENTORY_API } from '../services/marketplace-api';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-product-detail',
  imports: [MatIconModule, RouterLink, ProductCard, Product3dViewer, SizeGuideModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      @if (product(); as item) {
        <section class="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
          <!-- Breadcrumbs -->
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs text-[#686259]">
            <a routerLink="/" class="hover:text-[#171513]">{{ prefs.t('grandAtrium') }}</a>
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
            <!-- Left: Interactive Standalone 3D GLB Viewer + Specifications -->
            <div class="lg:col-span-7">
              <app-product-3d-viewer
                [product]="item"
                [tintHex]="activeTintHex()"
              />

              @if (item.galleryImages && item.galleryImages.length > 1) {
                <div class="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6">
                  @for (img of item.galleryImages; track img; let idx = $index) {
                    <div class="overflow-hidden rounded-xl border border-[#171513]/12 bg-[#FAF8F5]">
                      <img
                        [src]="img"
                        [alt]="item.name + ' studio view ' + (idx + 1)"
                        referrerpolicy="no-referrer"
                        class="aspect-square w-full object-cover"
                      />
                    </div>
                  }
                </div>
              }

              <!-- Craftsmanship Details Card -->
              <div class="mt-6 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
                <h2 class="font-display text-2xl font-medium text-[#171513]">
                  {{ prefs.t('provenanceHeading') }}
                </h2>
                <p class="mt-2.5 text-sm leading-relaxed text-[#524C44]">
                  {{ item.description }}
                </p>
                <dl class="mt-5 grid grid-cols-1 gap-4 border-t border-[#171513]/10 pt-4 sm:grid-cols-3 text-xs">
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('materialsLabel') }}</dt>
                    <dd class="mt-1 text-[#171513]">{{ item.materials }}</dd>
                  </div>
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('dimensionsLabel') }}</dt>
                    <dd class="mt-1 text-[#171513]">{{ item.dimensions }}</dd>
                  </div>
                  <div>
                    <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('classificationLabel') }}</dt>
                    <dd class="mt-1 text-[#171513]">
                      {{ materialLabel() }} · {{ colorFamilyLabel() }}
                    </dd>
                  </div>
                </dl>
                <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#171513]/10 pt-3.5 text-[11px] text-[#686259]">
                  @if (item.modelRepresentation === 'exact') {
                    <span class="inline-flex items-center gap-1.5 text-[#1F5E3B] font-medium">
                      <mat-icon class="!h-4 !w-4 !text-[15px]">verified</mat-icon>
                      <span>{{ prefs.t('previewStatusLabel') }}: <strong>{{ prefs.t('exactModelBadge') }}</strong> — {{ prefs.t('exactDetailNote') }}</span>
                    </span>
                  } @else {
                    <span>
                      {{ prefs.t('previewStatusLabel') }}: <strong class="text-[#171513]">{{ prefs.t('illustrativeShort') }}</strong> — {{ prefs.t('illustrativeDetailNote') }}
                    </span>
                  }
                  <a
                    routerLink="/asset-credits"
                    class="font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#171513] whitespace-nowrap shrink-0"
                  >
                    {{ prefs.t('assetCredits') }}
                  </a>
                </div>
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
                        <p class="flex items-center gap-1 truncate text-xs font-semibold uppercase tracking-[0.16em] text-[#B08948] group-hover:text-[#947034]">
                          <span class="truncate">{{ house.name }}</span>
                          @if (house.verified) {
                            <mat-icon
                              class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] shrink-0"
                              [title]="house.verificationNote"
                            >
                              verified
                            </mat-icon>
                          }
                        </p>
                        <p class="truncate text-[11px] text-[#686259]">
                          {{ house.origin }} · ★ {{ house.rating.toFixed(1) }} (demo)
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
                    {{ categoryName() }} · {{ item.editionNote }}
                  </p>
                  <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium leading-tight text-[#171513]">
                    {{ item.name }}
                  </h1>
                  <p class="mt-2 text-sm leading-relaxed text-[#524C44]">
                    {{ item.tagline }}
                  </p>
                  <div class="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                    <p class="tabular-nums text-2xl font-semibold text-[#171513]">
                      {{ prefs.formatPrice(activePrice()) }}
                      <span class="ml-1 text-xs font-normal text-[#686259]">
                        {{ prefs.currency() }} ({{ prefs.t('demoPricing') }})
                      </span>
                    </p>
                    @if (variantStock(); as stock) {
                      <span
                        class="text-[11px] font-semibold uppercase tracking-[0.12em] tabular-nums"
                        [class.text-[#1F5E3B]]="stock.inStock && !stock.lowStock"
                        [class.text-[#946218]]="stock.inStock && stock.lowStock"
                        [class.text-red-700]="!stock.inStock"
                      >
                        @if (!stock.inStock) {
                          {{ prefs.t('outOfStock') }}
                        } @else if (stock.lowStock) {
                          {{ prefs.t('lowStock') }} ({{ stock.availableQuantity }} {{ prefs.t('availableUnits') }})
                        } @else {
                          {{ prefs.t('inStock') }} ({{ stock.availableQuantity }} {{ prefs.t('availableUnits') }})
                        }
                      </span>
                    }
                  </div>
                </div>

                <!-- Colorway / Finish Selection (Updates 3D Viewer live) -->
                <div class="mt-6 space-y-2.5 border-t border-[#171513]/10 pt-5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      {{ prefs.t('finishAndColorway') }}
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
                            +{{ prefs.formatPrice(variant.priceDelta) }}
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
                      {{ prefs.t('sizeAndFit') }}
                    </span>
                    <div class="flex items-center gap-3">
                      <span class="font-medium text-[#171513]">{{ selectedSize() }}</span>
                      @if (item.categorySlug === 'fashion' || item.categorySlug === 'footwear') {
                        <button
                          type="button"
                          (click)="openSizeGuide(item.categorySlug === 'footwear' ? 'footwear' : 'apparel')"
                          class="inline-flex items-center gap-1 text-[11px] font-medium text-[#947034] underline underline-offset-2 hover:text-[#171513] cursor-pointer"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">straighten</mat-icon>
                          <span>{{ prefs.t('sizeGuide') }}</span>
                        </button>
                      }
                    </div>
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

                <!-- Quantity + Add to Bag + Wishlist -->
                <div class="mt-6 flex items-center gap-2.5">
                  <div class="inline-flex items-center rounded-xl border border-[#171513]/15 bg-[#F4F1EC]">
                    <button
                      type="button"
                      (click)="decrementQty()"
                      class="flex h-12 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-l-xl cursor-pointer"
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
                      [disabled]="quantity() >= maxOrderableQty()"
                      class="flex h-12 w-10 items-center justify-center text-[#171513] hover:bg-[#171513]/5 disabled:opacity-35 rounded-r-xl cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
                    </button>
                  </div>

                  <button
                    type="button"
                    (click)="addToCart()"
                    [disabled]="!variantStock().inStock"
                    class="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#171513] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2F2B27] disabled:opacity-45 transition-colors cursor-pointer"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">
                      shopping_bag
                    </mat-icon>
                    <span>
                      @if (!variantStock().inStock) {
                        {{ prefs.t('outOfStock') }}
                      } @else {
                        {{ prefs.t('addToBag') }} · {{ prefs.formatPrice(activePrice() * quantity()) }}
                      }
                    </span>
                  </button>

                  <button
                    type="button"
                    (click)="toggleWishlist()"
                    class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#171513]/15 bg-[#F4F1EC] text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
                    [attr.aria-label]="isWishlisted() ? 'Remove from wishlist' : 'Save to wishlist'"
                    [attr.aria-pressed]="isWishlisted()"
                    title="Save to wishlist"
                  >
                    <mat-icon
                      class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]"
                      [class.text-[#B08948]]="isWishlisted()"
                    >
                      {{ isWishlisted() ? 'favorite' : 'favorite_border' }}
                    </mat-icon>
                  </button>
                </div>

                <!-- Open in 3D Model View Studio CTA (Supported for all 3D marketplace objects) -->
                @if (item.displayModelUrl || item.modelUrl || item.proceduralStudioModel) {
                  <div class="mt-3">
                    <a
                      [routerLink]="['/try-on', item.slug]"
                      class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#B08948] bg-[#FBF4E4] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#5C4319] hover:bg-[#B08948] hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">
                        view_in_ar
                      </mat-icon>
                      <span>{{ prefs.t('tryOnInStudio') }}</span>
                    </a>
                  </div>
                }

                <div class="mt-4 flex items-center justify-between text-[11px] text-[#686259]">
                  <span>{{ prefs.t('frontendDemoCheckoutNote') }}</span>
                  <a routerLink="/cart" class="font-medium text-[#171513] underline">
                    {{ prefs.t('viewBag') }}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <!-- Related Pieces -->
          @if (relatedProducts().length > 0) {
            <section class="mt-14 border-t border-[#171513]/10 pt-10">
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                {{ prefs.t('continueExploring') }}
              </p>
              <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                {{ prefs.t('relatedWorks') }}
              </h2>
              <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                @for (rel of relatedProducts(); track rel.id) {
                  <app-product-card [product]="rel" />
                }
              </div>
            </section>
          }

          <!-- Recently Viewed Pieces -->
          @if (recentlyViewedOthers().length > 0) {
            <section class="mt-12 border-t border-[#171513]/10 pt-10">
              <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                {{ prefs.t('browsingTrail') }}
              </p>
              <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                {{ prefs.t('recentlyViewed') }}
              </h2>
              <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                @for (recent of recentlyViewedOthers(); track recent.id) {
                  <app-product-card [product]="recent" />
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

    <app-size-guide-modal
      [open]="sizeGuideOpen()"
      [initialTab]="sizeGuideTab()"
      (closed)="sizeGuideOpen.set(false)"
    />
  `,
})
export class ProductDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);
  private readonly activity = inject(UserActivityStore);
  protected readonly prefs = inject(PreferencesService);

  private readonly productSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('productSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly selectedSize = signal<string>('One Size');
  protected readonly quantity = signal<number>(1);
  protected readonly sizeGuideOpen = signal<boolean>(false);
  protected readonly sizeGuideTab = signal<'apparel' | 'footwear'>('apparel');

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

  protected readonly materialLabel = computed(() => {
    const p = this.product();
    return p ? MATERIAL_LABELS[p.primaryMaterial] : '';
  });

  protected readonly colorFamilyLabel = computed(() => {
    const p = this.product();
    return p ? COLOR_FAMILY_LABELS[p.colorFamily] : '';
  });

  protected readonly activeVariant = computed(() => {
    const p = this.product();
    if (!p) return null;
    const chosenId = this.showroom.selectedVariantByProduct()[p.id];
    return p.variants.find((v) => v.id === chosenId) ?? p.variants[0] ?? null;
  });

  protected readonly activeTintHex = computed(
    () => this.activeVariant()?.threeTintHex ?? this.product()?.fallbackTone ?? '#EAE3D4',
  );

  protected readonly activePrice = computed(() => {
    const p = this.product();
    const v = this.activeVariant();
    if (!p) return 0;
    return p.price + (v?.priceDelta ?? 0);
  });

  private readonly inventoryApi = inject(INVENTORY_API);

  protected readonly variantStock = computed(() => {
    this.inventoryApi.stockVersion?.();
    const p = this.product();
    const v = this.activeVariant();
    if (!p || !v) {
      return { inStock: false, lowStock: false, availableQuantity: 0 };
    }
    return this.catalog.getVariantStock(p.id, v.id);
  });

  protected readonly maxOrderableQty = computed(() =>
    Math.min(10, Math.max(1, this.variantStock().availableQuantity)),
  );

  protected readonly isWishlisted = computed(() => {
    const p = this.product();
    return p ? this.activity.wishlistIds().includes(p.id) : false;
  });

  protected readonly relatedProducts = computed(() => {
    const p = this.product();
    return p ? this.catalog.getRelatedProducts(p, 4) : [];
  });

  protected readonly recentlyViewedOthers = computed(() => {
    const currentId = this.product()?.id;
    return this.activity
      .recentlyViewedProducts()
      .filter((p) => p.id !== currentId)
      .slice(0, 4);
  });

  constructor() {
    effect(() => {
      const p = this.product();
      if (p) {
        this.selectedSize.set(p.sizes[0] ?? 'One Size');
        this.quantity.set(1);
        untracked(() => this.activity.recordViewed(p.id));
      }
    });

    effect(() => {
      const cap = this.maxOrderableQty();
      if (this.quantity() > cap) {
        this.quantity.set(cap);
      }
    });
  }

  protected selectVariant(productId: string, variantId: string): void {
    this.showroom.setProductVariant(productId, variantId);
  }

  protected toggleWishlist(): void {
    const p = this.product();
    if (!p) return;
    const added = this.activity.toggleWishlist(p.id);
    this.showroom.showToast(
      added ? `Saved ${p.name} to wishlist` : `Removed ${p.name} from wishlist`,
    );
  }

  protected incrementQty(): void {
    const cap = this.maxOrderableQty();
    this.quantity.update((q) => Math.min(cap, q + 1));
  }

  protected decrementQty(): void {
    this.quantity.update((q) => Math.max(1, q - 1));
  }

  protected openSizeGuide(tab: 'apparel' | 'footwear'): void {
    this.sizeGuideTab.set(tab);
    this.sizeGuideOpen.set(true);
  }

  protected addToCart(): void {
    const p = this.product();
    const v = this.activeVariant();
    if (!p || !v || !this.variantStock().inStock) return;
    this.cart.addItem(p.id, v.id, this.selectedSize(), this.quantity());
    this.showroom.showToast(`Added ${p.name} (${v.name}) to bag`);
  }
}
