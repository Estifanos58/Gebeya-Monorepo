import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Product3dViewer } from '../components/product-3d-viewer';
import { ProductCard } from '../components/product-card';
import { SizeGuideModal } from '../components/size-guide-modal';
import { COLOR_FAMILY_LABELS, MATERIAL_LABELS } from '../models/marketplace';
import { extractHttpErrorMessage } from '../services/api-client.service';
import { AuthStore } from '../services/auth-store';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { INVENTORY_API } from '../services/marketplace-api';
import { SeoService } from '../services/seo.service';
import { MarketplaceEngagementStore } from '../services/marketplace-engagement';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-product-detail',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink, ProductCard, Product3dViewer, SizeGuideModal],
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
            <!-- Left: Interactive 3D Viewer + Interactive Studio Photo Gallery + Specifications -->
            <div class="lg:col-span-7">
              <!-- Stage Mode Switcher (3D Model vs Studio Photos) -->
              <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-xs">
                  <button
                    type="button"
                    (click)="stageMode.set('3d')"
                    data-testid="detail-stage-3d"
                    class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-colors cursor-pointer"
                    [class.bg-[#171513]]="stageMode() === '3d'"
                    [class.text-[#FAF8F5]]="stageMode() === '3d'"
                    [class.text-[#686259]]="stageMode() !== '3d'"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">view_in_ar</mat-icon>
                    <span>{{ prefs.t('stage3dMode') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="stageMode.set('gallery')"
                    data-testid="detail-stage-gallery"
                    class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-colors cursor-pointer"
                    [class.bg-[#171513]]="stageMode() === 'gallery'"
                    [class.text-[#FAF8F5]]="stageMode() === 'gallery'"
                    [class.text-[#686259]]="stageMode() !== 'gallery'"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">photo_library</mat-icon>
                    <span>{{ prefs.t('stagePhotoMode') }} ({{ galleryPhotos().length }})</span>
                  </button>
                </div>

                @if (stageMode() === 'gallery') {
                  <button
                    type="button"
                    (click)="lightboxOpen.set(true)"
                    class="inline-flex items-center gap-1 rounded-xl border border-[#171513]/14 bg-[#FAF8F5] px-3 py-1.5 text-[11px] font-medium text-[#171513] hover:border-[#B08948] cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">fullscreen</mat-icon>
                    <span>{{ prefs.t('fullscreenView') }}</span>
                  </button>
                }
              </div>

              @if (stageMode() === '3d') {
                <app-product-3d-viewer
                  [product]="item"
                  [tintHex]="activeTintHex()"
                />
              } @else {
                <!-- Interactive Studio Photo Stage -->
                <div class="relative overflow-hidden rounded-3xl border border-[#171513]/10 bg-[#EAE5DD] aspect-[4/3]">
                  <button
                    type="button"
                    (click)="lightboxOpen.set(true)"
                    [attr.aria-label]="prefs.t('fullscreenView')"
                    class="block h-full w-full p-0 border-0 bg-transparent cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#B08948]"
                  >
                    <img
                      [src]="activeGalleryPhoto()"
                      [alt]="item.name + ' studio photograph ' + (activePhotoIdx() + 1)"
                      referrerpolicy="no-referrer"
                      class="h-full w-full object-cover transition-opacity duration-300"
                    />
                  </button>
                  @if (galleryPhotos().length > 1) {
                    <button
                      type="button"
                      (click)="stepPhoto(-1)"
                      [attr.aria-label]="prefs.t('previousMedia')"
                      class="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-xl border border-[#171513]/15 bg-[#FAF8F5]/92 text-[#171513] hover:border-[#B08948] cursor-pointer"
                    >
                      <mat-icon>chevron_left</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="stepPhoto(1)"
                      [attr.aria-label]="prefs.t('nextMedia')"
                      class="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-xl border border-[#171513]/15 bg-[#FAF8F5]/92 text-[#171513] hover:border-[#B08948] cursor-pointer"
                    >
                      <mat-icon>chevron_right</mat-icon>
                    </button>
                    <span class="absolute bottom-3 right-3 rounded-lg bg-[#171513]/85 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#FAF8F5]">
                      {{ activePhotoIdx() + 1 }} / {{ galleryPhotos().length }}
                    </span>
                  }
                </div>
              }

              <!-- Interactive Thumbnail Strip (Switches straight to Photo Mode) -->
              @if (galleryPhotos().length > 0) {
                <div class="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6">
                  <button
                    type="button"
                    (click)="stageMode.set('3d')"
                    class="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border bg-[#FAF8F5] text-[10px] font-semibold uppercase tracking-[0.12em] transition-all cursor-pointer"
                    [class.border-[#B08948]]="stageMode() === '3d'"
                    [class.text-[#947034]]="stageMode() === '3d'"
                    [class.border-[#171513]/12]="stageMode() !== '3d'"
                    [class.text-[#686259]]="stageMode() !== '3d'"
                  >
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">view_in_ar</mat-icon>
                    <span>3D</span>
                  </button>
                  @for (img of galleryPhotos(); track img; let idx = $index) {
                    <button
                      type="button"
                      (click)="openGalleryPhoto(idx)"
                      class="overflow-hidden rounded-xl border bg-[#FAF8F5] transition-all cursor-pointer"
                      [class.border-[#B08948]]="stageMode() === 'gallery' && activePhotoIdx() === idx"
                      [class.ring-2]="stageMode() === 'gallery' && activePhotoIdx() === idx"
                      [class.ring-[#B08948]/40]="stageMode() === 'gallery' && activePhotoIdx() === idx"
                      [class.border-[#171513]/12]="!(stageMode() === 'gallery' && activePhotoIdx() === idx)"
                    >
                      <img
                        [src]="img"
                        [alt]="item.name + ' studio view ' + (idx + 1)"
                        referrerpolicy="no-referrer"
                        class="aspect-square w-full object-cover"
                      />
                    </button>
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

                <!-- Secondary Actions: Model View Studio, Compare & Share -->
                <div class="mt-3 space-y-2.5">
                  @if (item.displayModelUrl || item.modelUrl || item.proceduralStudioModel) {
                    <a
                      [routerLink]="['/try-on', item.slug]"
                      class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#B08948] bg-[#FBF4E4] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#5C4319] hover:bg-[#B08948] hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">
                        view_in_ar
                      </mat-icon>
                      <span>{{ prefs.t('tryOnInStudio') }}</span>
                    </a>
                  }

                  <div class="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      (click)="toggleCompare()"
                      data-testid="detail-compare-btn"
                      class="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer"
                      [class.border-[#B08948]]="isCompared()"
                      [class.bg-[#171513]]="isCompared()"
                      [class.text-[#FAF8F5]]="isCompared()"
                      [class.border-[#171513]/15]="!isCompared()"
                      [class.bg-[#F4F1EC]]="!isCompared()"
                      [class.text-[#171513]]="!isCompared()"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">compare_arrows</mat-icon>
                      <span>{{ isCompared() ? prefs.t('comparingLabel') : prefs.t('compareAction') }}</span>
                    </button>

                    <button
                      type="button"
                      (click)="copyProductLink()"
                      data-testid="detail-share-btn"
                      class="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] text-xs font-medium text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">share</mat-icon>
                      <span>{{ prefs.t('shareCollection') }}</span>
                    </button>
                  </div>
                </div>

                <div class="mt-4 flex items-center justify-between text-[11px] text-[#686259]">
                  <span>{{ prefs.t('frontendDemoCheckoutNote') }}</span>
                  <a routerLink="/cart" class="font-medium text-[#171513] underline">
                    {{ prefs.t('viewBag') }}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <!-- COLLECTOR REVIEWS & ATELIER Q&A -->
          <section
            data-testid="product-reviews-qa"
            class="mt-14 border-t border-[#171513]/10 pt-10"
          >
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                  Community &amp; Provenance
                </p>
                <h2 class="mt-1 font-display text-3xl font-medium text-[#171513]">
                  {{ prefs.t('reviewsHeading') }} &amp; {{ prefs.t('qaHeading') }}
                </h2>
              </div>

              <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-xs">
                <button
                  type="button"
                  (click)="communityTab.set('reviews')"
                  data-testid="tab-reviews"
                  class="rounded-lg px-4 py-2 font-semibold transition-colors cursor-pointer"
                  [class.bg-[#171513]]="communityTab() === 'reviews'"
                  [class.text-[#FAF8F5]]="communityTab() === 'reviews'"
                  [class.text-[#686259]]="communityTab() !== 'reviews'"
                >
                  {{ prefs.t('reviewsHeading') }} ({{ reviews().length }})
                </button>
                <button
                  type="button"
                  (click)="communityTab.set('qa')"
                  data-testid="tab-qa"
                  class="rounded-lg px-4 py-2 font-semibold transition-colors cursor-pointer"
                  [class.bg-[#171513]]="communityTab() === 'qa'"
                  [class.text-[#FAF8F5]]="communityTab() === 'qa'"
                  [class.text-[#686259]]="communityTab() !== 'qa'"
                >
                  {{ prefs.t('qaHeading') }} ({{ questions().length }})
                </button>
              </div>
            </div>

            @if (communityTab() === 'reviews') {
              <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <!-- Left: Review List + Summary -->
                <div class="lg:col-span-7 space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] px-5 py-4">
                    <div class="flex items-center gap-3">
                      <span class="font-display text-4xl font-medium tabular-nums text-[#171513]">
                        {{ reviewSummary().count > 0 ? reviewSummary().average.toFixed(1) : '—' }}
                      </span>
                      <div>
                        <div class="flex items-center gap-0.5 text-[#B08948]">
                          @for (star of starScale; track star) {
                            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
                              {{ star <= roundedRating() ? 'star' : 'star_border' }}
                            </mat-icon>
                          }
                        </div>
                        <p class="mt-0.5 text-xs text-[#686259] tabular-nums">
                          Based on {{ reviewSummary().count }} review{{ reviewSummary().count === 1 ? '' : 's' }}
                        </p>
                      </div>
                    </div>
                    <span class="text-[11px] text-[#686259]">
                      Seeded samples are tagged as <strong>{{ prefs.t('simulatedReviewBadge') }}</strong>
                    </span>
                  </div>

                  @if (reviews().length === 0) {
                    <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-8 text-center text-xs text-[#686259]">
                      No collector reviews yet for this piece. Share the first impression using the form.
                    </div>
                  } @else {
                    @for (rev of reviews(); track rev.id) {
                      <article class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <div class="flex items-center text-[#B08948]">
                              @for (s of starScale; track s) {
                                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                                  {{ s <= rev.rating ? 'star' : 'star_border' }}
                                </mat-icon>
                              }
                            </div>
                            <h3 class="text-sm font-semibold text-[#171513]">{{ rev.title }}</h3>
                          </div>
                          <span
                            class="text-[10px] font-semibold uppercase tracking-[0.14em]"
                            [class.text-[#686259]]="rev.isSimulatedDemo"
                            [class.text-[#1F5E3B]]="!rev.isSimulatedDemo"
                          >
                            {{ rev.isSimulatedDemo ? prefs.t('simulatedReviewBadge') : prefs.t('sessionEntryBadge') }}
                          </span>
                        </div>
                        <p class="mt-2 text-xs leading-relaxed text-[#524C44]">{{ rev.comment }}</p>
                        <p class="mt-3 text-[11px] text-[#686259]">
                          <strong class="text-[#171513]">{{ rev.authorName }}</strong> · {{ rev.createdAt }}
                        </p>
                      </article>
                    }
                  }
                </div>

                <!-- Right: Write a Review Form -->
                <div class="lg:col-span-5">
                  <form
                    [formGroup]="reviewForm"
                    (ngSubmit)="submitReview()"
                    data-testid="review-form"
                    class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4"
                  >
                    <h3 class="font-display text-2xl font-medium text-[#171513]">
                      {{ prefs.t('writeReview') }}
                    </h3>

                    <div>
                      <span class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Rating
                      </span>
                      <div class="mt-1.5 flex items-center gap-1">
                        @for (s of starScale; track s) {
                          <button
                            type="button"
                            (click)="reviewRating.set(s)"
                            [attr.aria-label]="'Rate ' + s + ' out of 5'"
                            class="p-1 text-[#B08948] cursor-pointer"
                          >
                            <mat-icon class="!text-[22px] !w-[22px] !h-[22px] !leading-[22px]">
                              {{ s <= reviewRating() ? 'star' : 'star_border' }}
                            </mat-icon>
                          </button>
                        }
                      </div>
                    </div>

                    <div>
                      <label for="rev-author" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Your Name
                      </label>
                      <input
                        id="rev-author"
                        type="text"
                        formControlName="authorName"
                        placeholder="e.g. Selamawit B."
                        class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs text-[#171513]"
                      />
                    </div>

                    <div>
                      <label for="rev-title" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Headline
                      </label>
                      <input
                        id="rev-title"
                        type="text"
                        formControlName="title"
                        placeholder="Summarize your impression"
                        class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs text-[#171513]"
                      />
                    </div>

                    <div>
                      <label for="rev-comment" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Review Details
                      </label>
                      <textarea
                        id="rev-comment"
                        rows="3"
                        formControlName="comment"
                        placeholder="Comment on fabric handfeel, drape, finish, or sizing..."
                        class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3 text-xs text-[#171513]"
                      ></textarea>
                    </div>

                    <button
                      type="submit"
                      [disabled]="reviewForm.invalid"
                      class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">rate_review</mat-icon>
                      <span>Publish Review</span>
                    </button>
                  </form>
                </div>
              </div>
            } @else {
              <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <!-- Left: Q&A Thread -->
                <div class="lg:col-span-7 space-y-4">
                  @if (questions().length === 0) {
                    <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-8 text-center text-xs text-[#686259]">
                      No questions asked yet about this piece. Ask the atelier about sizing, custom lead times, or care.
                    </div>
                  } @else {
                    @for (qa of questions(); track qa.id) {
                      <article class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 space-y-3">
                        <div class="flex items-start justify-between gap-3">
                          <p class="text-sm font-semibold text-[#171513]">Q: {{ qa.question }}</p>
                          <span
                            class="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em]"
                            [class.text-[#686259]]="qa.isSimulatedDemo"
                            [class.text-[#1F5E3B]]="!qa.isSimulatedDemo"
                          >
                            {{ qa.isSimulatedDemo ? prefs.t('simulatedReviewBadge') : prefs.t('sessionEntryBadge') }}
                          </span>
                        </div>
                        <p class="text-[11px] text-[#686259]">
                          Asked by {{ qa.authorName }} · {{ qa.createdAt }}
                        </p>
                        @if (qa.answer) {
                          <div class="rounded-xl border-l-2 border-[#B08948] bg-[#F4F1EC] p-3.5 text-xs text-[#524C44]">
                            <p class="font-semibold text-[#171513]">{{ qa.answeredBy ?? vendor()?.name ?? 'Atelier Team' }}</p>
                            <p class="mt-1 leading-relaxed">{{ qa.answer }}</p>
                          </div>
                        } @else {
                          @if (isOwningVendor()) {
                            <div class="mt-2 flex gap-2">
                              <input
                                type="text"
                                [value]="answerDrafts()[qa.id] ?? ''"
                                (input)="setAnswerDraft(qa.id, $any($event.target).value)"
                                placeholder="Write an official atelier reply..."
                                class="h-9 flex-1 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs text-[#171513]"
                              />
                              <button
                                type="button"
                                (click)="submitVendorAnswer(qa.id)"
                                [disabled]="!(answerDrafts()[qa.id] ?? '').trim()"
                                class="rounded-xl bg-[#171513] px-3.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] disabled:opacity-45 cursor-pointer"
                              >
                                Reply
                              </button>
                            </div>
                          } @else {
                            <p class="text-[11px] italic text-[#686259]">
                              Awaiting atelier response.
                            </p>
                          }
                        }
                      </article>
                    }
                  }
                </div>

                <!-- Right: Ask Question Form -->
                <div class="lg:col-span-5">
                  <form
                    [formGroup]="qaForm"
                    (ngSubmit)="submitQuestion()"
                    data-testid="qa-form"
                    class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4"
                  >
                    <h3 class="font-display text-2xl font-medium text-[#171513]">
                      {{ prefs.t('askQuestion') }}
                    </h3>
                    <div>
                      <label for="qa-author" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Your Name
                      </label>
                      <input
                        id="qa-author"
                        type="text"
                        formControlName="askedBy"
                        placeholder="e.g. Dawit M."
                        class="mt-1.5 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs text-[#171513]"
                      />
                    </div>
                    <div>
                      <label for="qa-question" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        Question
                      </label>
                      <textarea
                        id="qa-question"
                        rows="3"
                        formControlName="question"
                        placeholder="Ask about garment measurements, care, leather conditioning, or bespoke dispatch..."
                        class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3 text-xs text-[#171513]"
                      ></textarea>
                    </div>
                    <button
                      type="submit"
                      [disabled]="qaForm.invalid"
                      class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">help_outline</mat-icon>
                      <span>Submit Question</span>
                    </button>
                  </form>
                </div>
              </div>
            }
          </section>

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

        <!-- Fullscreen Photo Lightbox -->
        @if (lightboxOpen()) {
          <div
            class="fixed inset-0 z-50 flex items-center justify-center bg-[#171513]/92 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Fullscreen studio photography viewer"
            tabindex="-1"
            (keydown.escape)="lightboxOpen.set(false)"
          >
            <button
              type="button"
              (click)="lightboxOpen.set(false)"
              aria-label="Close fullscreen viewer"
              class="absolute inset-0 h-full w-full cursor-default border-0 bg-transparent"
            ></button>
            <div class="relative z-10 max-h-[90vh] max-w-4xl">
              <img
                [src]="activeGalleryPhoto()"
                [alt]="item.name + ' fullscreen studio photo'"
                referrerpolicy="no-referrer"
                class="max-h-[82vh] w-auto rounded-2xl object-contain shadow-2xl"
              />
              <button
                type="button"
                (click)="lightboxOpen.set(false)"
                aria-label="Close fullscreen viewer"
                class="absolute -top-3 -right-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#FAF8F5] text-[#171513] shadow-lg cursor-pointer"
              >
                <mat-icon>close</mat-icon>
              </button>
              @if (galleryPhotos().length > 1) {
                <div class="mt-3 flex items-center justify-center gap-3 text-xs text-[#FAF8F5]">
                  <button
                    type="button"
                    (click)="stepPhoto(-1)"
                    class="rounded-xl border border-white/20 px-3 py-1.5 hover:bg-white/10 cursor-pointer"
                  >
                    Prev
                  </button>
                  <span class="tabular-nums">{{ activePhotoIdx() + 1 }} / {{ galleryPhotos().length }}</span>
                  <button
                    type="button"
                    (click)="stepPhoto(1)"
                    class="rounded-xl border border-white/20 px-3 py-1.5 hover:bg-white/10 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              }
            </div>
          </div>
        }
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
  private readonly platformId = inject(PLATFORM_ID);
  private readonly fb = inject(FormBuilder);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);
  private readonly activity = inject(UserActivityStore);
  private readonly engagement = inject(MarketplaceEngagementStore);
  private readonly auth = inject(AuthStore);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly seo = inject(SeoService);
  protected readonly prefs = inject(PreferencesService);

  private readonly productSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('productSlug') ?? '')),
    { initialValue: '' },
  );

  protected readonly starScale = [1, 2, 3, 4, 5];
  protected readonly selectedSize = signal<string>('One Size');
  protected readonly quantity = signal<number>(1);
  protected readonly sizeGuideOpen = signal<boolean>(false);
  protected readonly sizeGuideTab = signal<'apparel' | 'footwear'>('apparel');
  protected readonly stageMode = signal<'3d' | 'gallery'>('3d');
  protected readonly activePhotoIdx = signal<number>(0);
  protected readonly lightboxOpen = signal<boolean>(false);
  protected readonly communityTab = signal<'reviews' | 'qa'>('reviews');
  protected readonly reviewRating = signal<number>(5);
  protected readonly answerDrafts = signal<Record<string, string | undefined>>({});
  protected readonly isOwningVendor = computed(() => {
    const p = this.product();
    const v = this.auth.activeVendor();
    return Boolean(p && v && p.vendorId === v.id);
  });

  protected readonly reviewForm = this.fb.nonNullable.group({
    authorName: [this.auth.currentUser()?.name ?? '', [Validators.required, Validators.minLength(2)]],
    title: ['', [Validators.required, Validators.minLength(3)]],
    comment: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly qaForm = this.fb.nonNullable.group({
    askedBy: [this.auth.currentUser()?.name ?? '', [Validators.required, Validators.minLength(2)]],
    question: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly product = computed(() => {
    this.catalog.version();
    return this.catalog.getProductBySlug(this.productSlug()) ?? null;
  });

  protected readonly galleryPhotos = computed<string[]>(() => {
    const p = this.product();
    if (!p) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const url of [p.imageUrl, ...(p.galleryImages ?? [])]) {
      if (url && !seen.has(url)) {
        seen.add(url);
        list.push(url);
      }
    }
    return list;
  });

  protected readonly activeGalleryPhoto = computed(() => {
    const photos = this.galleryPhotos();
    if (photos.length === 0) return '';
    const idx = Math.min(this.activePhotoIdx(), photos.length - 1);
    return photos[Math.max(0, idx)];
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

  protected readonly isCompared = computed(() => {
    const p = this.product();
    return p ? this.engagement.isComparing(p.id) : false;
  });

  protected readonly reviews = computed(() => {
    const p = this.product();
    return p ? this.engagement.getReviewsForProduct(p.id) : [];
  });

  protected readonly reviewSummary = computed(() => {
    const p = this.product();
    return p ? this.engagement.getAverageRating(p.id) : { count: 0, average: 0 };
  });

  protected readonly roundedRating = computed(() => Math.round(this.reviewSummary().average));

  protected readonly questions = computed(() => {
    const p = this.product();
    return p ? this.engagement.getQuestionsForProduct(p.id) : [];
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
      const v = this.vendor();
      const revs = this.reviews();
      const origin = this.seo.resolveOrigin();

      if (!p) {
        this.seo.setPageMetadata({
          title: 'Product Not Found',
          description: 'The requested product could not be found in the Gebeya 3D marketplace.',
          robots: 'noindex, nofollow',
        });
        return;
      }

      const cat = this.catalog.getCategoryBySlug(p.categorySlug) ?? null;
      const inStock = p.variants?.some((variant) => variant.inStock) ?? true;
      const productUrl = `${origin}/products/${p.slug}`;
      const productImage = p.imageUrl
        ? p.imageUrl.startsWith('http')
          ? p.imageUrl
          : `${origin}${p.imageUrl.startsWith('/') ? '' : '/'}${p.imageUrl}`
        : undefined;
      const productSchema: Record<string, unknown> = {
        '@type': 'Product',
        name: p.name,
        description: p.description || p.tagline,
        image: productImage,
        sku: p.variants?.[0]?.sku || p.id,
        brand: v ? { '@type': 'Brand', name: v.name } : undefined,
        category: cat?.name,
        offers: {
          '@type': 'Offer',
          url: productUrl,
          priceCurrency: p.currency || 'USD',
          price: p.price,
          availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
      };

      if (revs.length > 0) {
        const avg = revs.reduce((sum, r) => sum + r.rating, 0) / revs.length;
        productSchema['aggregateRating'] = {
          '@type': 'AggregateRating',
          ratingValue: Number(avg.toFixed(1)),
          reviewCount: revs.length,
        };
      }

      const breadcrumbItems: Record<string, unknown>[] = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      ];
      if (cat) {
        breadcrumbItems.push({
          '@type': 'ListItem',
          position: 2,
          name: cat.name,
          item: `${origin}/categories/${cat.slug}`,
        });
      }
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: breadcrumbItems.length + 1,
        name: p.name,
        item: productUrl,
      });

      this.seo.setPageMetadata({
        title: v ? `${p.name} — ${v.name}` : p.name,
        description: p.description || p.tagline,
        canonicalPath: `/products/${p.slug}`,
        robots: 'index, follow',
        ogType: 'product',
        image: p.imageUrl,
        jsonLd: [
          productSchema,
          { '@type': 'BreadcrumbList', itemListElement: breadcrumbItems },
        ],
      });
    });

    effect(() => {
      const p = this.product();
      if (p) {
        this.selectedSize.set(p.sizes[0] ?? 'One Size');
        this.quantity.set(1);
        this.stageMode.set('3d');
        this.activePhotoIdx.set(0);
        this.lightboxOpen.set(false);
        untracked(() => {
          this.activity.recordViewed(p.id);
          void this.engagement.loadProductEngagement(p.id);
        });
      }
    });

    effect(() => {
      const user = this.auth.currentUser();
      if (user?.name) {
        if (!this.reviewForm.controls.authorName.value) {
          this.reviewForm.controls.authorName.setValue(user.name);
        }
        if (!this.qaForm.controls.askedBy.value) {
          this.qaForm.controls.askedBy.setValue(user.name);
        }
      }
    });

    effect(() => {
      const cap = this.maxOrderableQty();
      if (this.quantity() > cap) {
        this.quantity.set(cap);
      }
    });
  }

  protected openGalleryPhoto(idx: number): void {
    this.activePhotoIdx.set(idx);
    this.stageMode.set('gallery');
  }

  protected stepPhoto(delta: number): void {
    const len = this.galleryPhotos().length;
    if (len === 0) return;
    this.activePhotoIdx.update((cur) => (cur + delta + len) % len);
  }

  protected selectVariant(productId: string, variantId: string): void {
    this.showroom.setProductVariant(productId, variantId);
  }

  protected async toggleWishlist(): Promise<void> {
    const p = this.product();
    if (!p) return;
    const res = await this.activity.toggleWishlistAsync(p.id);
    if (!res.ok) {
      this.showroom.showToast(res.error ?? 'Could not update wishlist.');
      return;
    }
    this.showroom.showToast(
      res.added ? `Saved ${p.name} to wishlist` : `Removed ${p.name} from wishlist`,
    );
  }

  protected toggleCompare(): void {
    const p = this.product();
    if (!p) return;
    const res = this.engagement.toggleCompare(p.id);
    if (res.limitReached) {
      this.showroom.showToast('You can compare up to 4 pieces at once.');
      return;
    }
    this.showroom.showToast(
      res.added ? `Added ${p.name} to comparison` : `Removed ${p.name} from comparison`,
    );
  }

  protected copyProductLink(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url);
    }
    this.showroom.showToast(this.prefs.t('productLinkCopied'));
  }

  protected async submitReview(): Promise<void> {
    const p = this.product();
    if (!p || this.reviewForm.invalid) return;
    const val = this.reviewForm.getRawValue();
    try {
      await this.engagement.addReviewAsync({
        productId: p.id,
        authorName: val.authorName,
        rating: this.reviewRating(),
        title: val.title,
        comment: val.comment,
      });
      this.reviewForm.patchValue({ title: '', comment: '' });
      this.reviewRating.set(5);
      this.showroom.showToast('Your review has been published.');
    } catch (err) {
      this.showroom.showToast(extractHttpErrorMessage(err));
    }
  }

  protected async submitQuestion(): Promise<void> {
    const p = this.product();
    if (!p || this.qaForm.invalid) return;
    const val = this.qaForm.getRawValue();
    try {
      await this.engagement.addQuestionAsync({
        productId: p.id,
        authorName: val.askedBy,
        question: val.question,
      });
      this.qaForm.patchValue({ question: '' });
      this.showroom.showToast('Your question has been submitted to the atelier.');
    } catch (err) {
      this.showroom.showToast(extractHttpErrorMessage(err));
    }
  }

  protected setAnswerDraft(questionId: string, text: string): void {
    this.answerDrafts.update((prev) => ({ ...prev, [questionId]: text }));
  }

  protected async submitVendorAnswer(questionId: string): Promise<void> {
    const text = (this.answerDrafts()[questionId] ?? '').trim();
    const vendorName = this.auth.activeVendor()?.name ?? 'Atelier Team';
    if (!text) return;
    try {
      await this.engagement.answerQuestionAsync(questionId, text, vendorName);
      this.answerDrafts.update((prev) => ({ ...prev, [questionId]: '' }));
      this.showroom.showToast('Atelier reply published.');
    } catch (err) {
      this.showroom.showToast(extractHttpErrorMessage(err));
    }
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

  protected async addToCart(): Promise<void> {
    const p = this.product();
    const v = this.activeVariant();
    if (!p || !v || !this.variantStock().inStock) return;
    const added = await this.cart.addItemAsync(p.id, v.id, this.selectedSize(), this.quantity());
    if (added) {
      this.showroom.showToast(`Added ${p.name} (${v.name}) to bag`);
    } else if (this.cart.stockNotice()) {
      this.showroom.showToast(this.cart.stockNotice()!);
    }
  }
}
