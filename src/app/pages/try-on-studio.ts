import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ModelPhotoGallery } from '../components/model-photo-gallery';
import { OutfitLookPanel } from '../components/outfit-look-panel';
import { Product3dViewer } from '../components/product-3d-viewer';
import { SizeGuideModal } from '../components/size-guide-modal';
import { ModelPhotoAngle } from '../models/marketplace';
import {
  formatShoeSizeLabel,
  GARMENT_SLOT_LABELS,
  GarmentFilterCategory,
  GarmentSlot,
  resolveProductSizeChart,
  ShoeSizeSystem,
  ShoeWidth,
} from '../models/try-on';
import { ModelPhotoCatalogService } from '../services/model-photo-catalog';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';
import { DeepLinkResult, HydratedWearable, TryOnStore } from '../services/tryon-store';

type DesktopRailTab = 'catalog' | 'outfit';
type MobileStudioTab = 'viewer' | 'catalog' | 'outfit';
type StudioStageMode = '3d' | 'photo';

const CATEGORY_FILTERS: readonly { id: GarmentFilterCategory; labelKey: string }[] = [
  { id: 'all', labelKey: 'slotAll' },
  { id: 'outerwear', labelKey: 'slotOuterwear' },
  { id: 'top', labelKey: 'slotTop' },
  { id: 'bottom', labelKey: 'slotBottom' },
  { id: 'dress', labelKey: 'slotDress' },
  { id: 'footwear', labelKey: 'slotFootwear' },
  { id: 'bags', labelKey: 'slotBags' },
  { id: 'jewelry', labelKey: 'slotJewelry' },
  { id: 'home', labelKey: 'slotHome' },
  { id: 'timepiece', labelKey: 'slotTimepiece' },
  { id: 'accessory', labelKey: 'slotAccessory' },
];

const SHOE_SIZE_SYSTEMS: readonly ShoeSizeSystem[] = ['EU', 'UK', 'US'];
const SHOE_WIDTH_OPTIONS: readonly { id: ShoeWidth; label: string }[] = [
  { id: 'narrow', label: 'Narrow (C)' },
  { id: 'standard', label: 'Standard (D)' },
  { id: 'wide', label: 'Wide (EE)' },
];

@Component({
  selector: 'app-try-on-studio',
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    RouterLink,
    Product3dViewer,
    ModelPhotoGallery,
    OutfitLookPanel,
    SizeGuideModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <!-- Compact Studio Header -->
      <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
        <div class="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                {{ prefs.t('studioEyebrow') }}
              </p>
              <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#171513]">
                {{ prefs.t('tryOnHeaderTitle') }}
              </h1>
              <p class="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#686259]">
                {{ prefs.t('studioSubtitle') }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                (click)="openSizeGuide()"
                data-testid="open-size-guide-btn"
                class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 py-2 text-xs font-medium text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#8E6C34]">
                  straighten
                </mat-icon>
                <span>{{ prefs.t('sizeGuide') }}</span>
              </button>

              <a
                routerLink="/stores"
                class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#171513] hover:border-[#171513] transition-colors"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>{{ prefs.t('vendors') }}</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- Non-Apparel Deep-Link Notice -->
      @if (deepLinkNotice(); as notice) {
        <section class="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6 lg:px-8">
          <div
            role="status"
            data-testid="non-wearable-notice"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B08948]/40 bg-[#FBF4E4] px-4 py-3 text-xs text-[#4E3B16]"
          >
            <div class="flex items-start gap-2.5">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] mt-0.5 shrink-0 text-[#8E6C34]">
                info
              </mat-icon>
              <p>
                <strong>{{ notice.productName }}</strong> is a standalone atelier object rather than
                an apparel, footwear, or eyewear listing in the Model View Studio.
              </p>
            </div>
            @if (notice.productSlug) {
              <a
                [routerLink]="['/products', notice.productSlug]"
                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors"
              >
                <span>Inspect Product Page</span>
              </a>
            }
          </div>
        </section>
      }

      <!-- Mobile Studio Tab Switcher -->
      <div class="sticky top-16 z-30 border-b border-[#171513]/10 bg-[#FAF8F5]/95 px-4 py-2.5 lg:hidden">
        <div
          class="grid grid-cols-3 gap-1.5 rounded-xl bg-[#EFEAE2] p-1"
          role="tablist"
          aria-label="Model View Studio sections"
        >
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="mobileTab() === 'viewer'"
            (click)="mobileTab.set('viewer')"
            data-testid="mobile-tab-viewer"
            class="rounded-lg px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="mobileTab() === 'viewer'"
            [class.text-[#FAF8F5]]="mobileTab() === 'viewer'"
            [class.text-[#524C44]]="mobileTab() !== 'viewer'"
          >
            {{ prefs.t('modelViewTab') }}
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="mobileTab() === 'catalog'"
            (click)="mobileTab.set('catalog')"
            data-testid="mobile-tab-catalog"
            class="rounded-lg px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="mobileTab() === 'catalog'"
            [class.text-[#FAF8F5]]="mobileTab() === 'catalog'"
            [class.text-[#524C44]]="mobileTab() !== 'catalog'"
          >
            {{ prefs.t('catalog') }} ({{ tryOn.allHydratedPieces().length }})
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="mobileTab() === 'outfit'"
            (click)="mobileTab.set('outfit')"
            data-testid="mobile-tab-outfit"
            class="rounded-lg px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="mobileTab() === 'outfit'"
            [class.text-[#FAF8F5]]="mobileTab() === 'outfit'"
            [class.text-[#524C44]]="mobileTab() !== 'outfit'"
          >
            {{ prefs.t('outfitTab') }} ({{ tryOn.wornCount() }})
          </button>
        </div>
      </div>

      <!-- Main Studio Workspace -->
      <section class="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <!-- Primary Left Column: Model Photo Viewer + Selected Product Specifications -->
          <div
            class="space-y-6 lg:col-span-7"
            [class.hidden]="mobileTab() !== 'viewer'"
            [class.lg:block]="true"
          >
            @if (tryOn.activePiece(); as active) {
              <!-- Stage Header: 3D Interactive Model (Default) vs Optional Photo Gallery -->
              <div
                class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] px-4 py-2.5"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#8E6C34] shrink-0">
                    view_in_ar
                  </mat-icon>
                  <p class="truncate text-xs font-semibold uppercase tracking-[0.14em] text-[#171513]">
                    {{ active.product.name }}
                  </p>
                </div>

                <div
                  class="inline-flex items-center rounded-xl bg-[#EFEAE2] p-0.5 shrink-0"
                  role="tablist"
                  aria-label="Studio stage presentation mode"
                >
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="stageMode() === '3d'"
                    (click)="stageMode.set('3d')"
                    data-testid="studio-stage-3d-tab"
                    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                    [class.bg-[#171513]]="stageMode() === '3d'"
                    [class.text-[#FAF8F5]]="stageMode() === '3d'"
                    [class.text-[#524C44]]="stageMode() !== '3d'"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
                      3d_rotation
                    </mat-icon>
                    <span>{{ prefs.t('stage3dMode') }}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="stageMode() === 'photo'"
                    (click)="stageMode.set('photo')"
                    data-testid="studio-stage-photo-tab"
                    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                    [class.bg-[#171513]]="stageMode() === 'photo'"
                    [class.text-[#FAF8F5]]="stageMode() === 'photo'"
                    [class.text-[#524C44]]="stageMode() !== 'photo'"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
                      photo_library
                    </mat-icon>
                    <span>{{ prefs.t('stagePhotoMode') }}</span>
                  </button>
                </div>
              </div>

              @if (stageMode() === '3d') {
                <!-- Primary Interactive 3D Product Model Viewer -->
                <app-product-3d-viewer
                  [product]="active.product"
                  [tintHex]="activeTintHex()"
                  stageHeightClass="aspect-[4/3] min-h-[380px] sm:min-h-[460px] w-full"
                />
              } @else {
                <!-- Optional Verified Model & Studio Photo Gallery -->
                <app-model-photo-gallery
                  [product]="active.product"
                  [variant]="tryOn.activeVariant()"
                  [selectedSize]="formattedActiveSize()"
                  [photoSet]="tryOn.activePhotoSet()"
                  [activeAngle]="tryOn.activeAngle()"
                  [manifestLoading]="modelPhotos.loading()"
                  (angleChange)="onAngleChange($event)"
                />
              }

              <!-- Active Product Details, Variants, Sizes, Actions & Size Chart -->
              <article
                class="rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-5 sm:p-6"
                data-testid="active-product-details"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#171513]/10 pb-3.5 text-[11px]">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1 uppercase tracking-[0.16em]">
                    <a
                      [routerLink]="['/stores', active.vendor.slug]"
                      class="font-semibold text-[#947034] hover:text-[#171513] transition-colors"
                    >
                      {{ active.vendor.name }}
                    </a>
                    <span class="text-[#8A8277]" aria-hidden="true">·</span>
                    <span class="text-[#686259]">{{ slotLabel(active.garment.garmentSlot) }}</span>
                  </div>

                  <a
                    [routerLink]="['/products', active.product.slug]"
                    class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-medium text-[#524C44] underline underline-offset-2 hover:text-[#171513]"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">view_in_ar</mat-icon>
                    <span>{{ prefs.t('inspectProduct3d') }}</span>
                  </a>
                </div>

                <div class="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <h2
                      class="font-display text-2xl sm:text-3xl font-medium leading-tight text-[#171513]"
                      data-testid="active-product-title"
                    >
                      {{ active.product.name }}
                    </h2>
                    <p class="mt-1 text-xs leading-relaxed text-[#686259]">
                      {{ active.product.tagline }}
                    </p>
                  </div>

                  <p
                    class="tabular-nums text-xl font-semibold text-[#171513]"
                    data-testid="active-product-price"
                  >
                    {{ prefs.formatPrice(tryOn.activeUnitPrice()) }}
                  </p>
                </div>

                <!-- Colorway / Variant Selector -->
                <div class="mt-5 border-t border-[#171513]/10 pt-4">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      {{ prefs.t('finishAndColorway') }}
                    </span>
                    <span class="font-medium text-[#171513]" data-testid="active-variant-name">
                      {{ tryOn.activeVariant()?.name }}
                    </span>
                  </div>

                  <div class="mt-2.5 flex flex-wrap gap-2">
                    @for (variant of active.product.variants; track variant.id) {
                      <button
                        type="button"
                        (click)="selectActiveVariant(active.garment.id, variant.id)"
                        [attr.aria-pressed]="tryOn.activeVariant()?.id === variant.id"
                        [attr.data-testid]="'variant-btn-' + variant.id"
                        class="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
                        [class.border-[#171513]]="tryOn.activeVariant()?.id === variant.id"
                        [class.bg-[#171513]/5]="tryOn.activeVariant()?.id === variant.id"
                        [class.border-[#171513]/15]="tryOn.activeVariant()?.id !== variant.id"
                        [class.bg-white]="tryOn.activeVariant()?.id !== variant.id"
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
                <div class="mt-5 border-t border-[#171513]/10 pt-4">
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      {{ prefs.t('sizeAndFit') }}
                    </span>

                    <div class="flex items-center gap-3">
                      <span class="font-medium text-[#171513]" data-testid="active-selected-size">
                        {{ formattedActiveSize() }}
                      </span>

                      @if (active.garment.garmentSlot === 'footwear') {
                        <div class="inline-flex rounded-lg border border-[#171513]/15 bg-[#F4F1EC] p-0.5">
                          @for (sys of shoeSizeSystems; track sys) {
                            <button
                              type="button"
                              (click)="tryOn.setShoeSizeSystem(sys)"
                              class="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase transition-colors cursor-pointer"
                              [class.bg-[#171513]]="tryOn.shoeSizeSystem() === sys"
                              [class.text-[#FAF8F5]]="tryOn.shoeSizeSystem() === sys"
                              [class.text-[#524C44]]="tryOn.shoeSizeSystem() !== sys"
                            >
                              {{ sys }}
                            </button>
                          }
                        </div>
                      }
                    </div>
                  </div>

                  <div class="mt-2.5 flex flex-wrap gap-2">
                    @for (sz of active.garment.availableSizes; track sz) {
                      <button
                        type="button"
                        (click)="tryOn.selectSizeForGarment(active.garment.id, sz)"
                        [attr.aria-pressed]="tryOn.activeSize() === sz"
                        [attr.data-testid]="'size-btn-' + sz"
                        class="min-w-[46px] rounded-xl border px-3 py-2 text-xs font-medium tabular-nums transition-colors cursor-pointer"
                        [class.bg-[#171513]]="tryOn.activeSize() === sz"
                        [class.text-[#FAF8F5]]="tryOn.activeSize() === sz"
                        [class.border-[#171513]]="tryOn.activeSize() === sz"
                        [class.bg-white]="tryOn.activeSize() !== sz"
                        [class.text-[#171513]]="tryOn.activeSize() !== sz"
                        [class.border-[#171513]/15]="tryOn.activeSize() !== sz"
                      >
                        {{ formatSizeOption(sz, active.garment.garmentSlot) }}
                      </button>
                    }
                  </div>

                  @if (active.garment.garmentSlot === 'footwear') {
                    <div class="mt-3 flex flex-wrap items-center gap-2">
                      <span class="text-[11px] font-medium text-[#686259]">
                        {{ prefs.t('shoeWidthLabel') }}:
                      </span>
                      @for (w of shoeWidthOptions; track w.id) {
                        <button
                          type="button"
                          (click)="tryOn.selectWidthForGarment(active.garment.id, w.id)"
                          class="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                          [class.border-[#171513]]="tryOn.activeShoeWidth() === w.id"
                          [class.bg-[#171513]/6]="tryOn.activeShoeWidth() === w.id"
                          [class.text-[#171513]]="tryOn.activeShoeWidth() === w.id"
                          [class.border-[#171513]/14]="tryOn.activeShoeWidth() !== w.id"
                          [class.text-[#686259]]="tryOn.activeShoeWidth() !== w.id"
                        >
                          {{ w.label }}
                        </button>
                      }
                    </div>
                  }
                </div>

                <!-- Primary Purchase & Outfit Actions -->
                <div class="mt-6 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    (click)="addActivePieceToBag()"
                    data-testid="active-add-to-bag-btn"
                    class="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#171513] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors cursor-pointer"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#E4C992]">
                      shopping_bag
                    </mat-icon>
                    <span>
                      {{ prefs.t('addToBag') }} · {{ prefs.formatPrice(tryOn.activeUnitPrice()) }}
                    </span>
                  </button>

                  @if (tryOn.isActivePieceInOutfit()) {
                    <button
                      type="button"
                      (click)="tryOn.removeSlot(active.garment.garmentSlot)"
                      data-testid="toggle-outfit-btn"
                      class="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#B08948] bg-[#FBF4E4] px-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#5C4319] hover:bg-[#171513] hover:border-[#171513] hover:text-[#FAF8F5] transition-colors cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">check</mat-icon>
                      <span>{{ prefs.t('inOutfit') }}</span>
                    </button>
                  } @else {
                    <button
                      type="button"
                      (click)="addActivePieceToOutfit()"
                      data-testid="toggle-outfit-btn"
                      class="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#171513]/20 bg-[#F4F1EC] px-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#171513] hover:bg-[#171513] hover:text-[#FAF8F5] transition-colors cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">add</mat-icon>
                      <span>{{ prefs.t('addToOutfit') }}</span>
                    </button>
                  }
                </div>

                <!-- Product Description, Materials & Dimensions -->
                <div class="mt-6 border-t border-[#171513]/10 pt-5">
                  <h3 class="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6C34]">
                    {{ prefs.t('descriptionAndMaterials') }}
                  </h3>
                  <p class="mt-2 text-sm leading-relaxed text-[#524C44]" data-testid="active-product-description">
                    {{ active.product.description }}
                  </p>
                  <dl class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                    <div class="rounded-xl border border-[#171513]/8 bg-[#F4F1EC]/70 p-3">
                      <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        {{ prefs.t('materialsLabel') }}
                      </dt>
                      <dd class="mt-1 text-[#171513]" data-testid="active-product-materials">
                        {{ active.product.materials }}
                      </dd>
                    </div>
                    <div class="rounded-xl border border-[#171513]/8 bg-[#F4F1EC]/70 p-3">
                      <dt class="font-semibold uppercase tracking-[0.14em] text-[#686259]">
                        {{ prefs.t('dimensionsLabel') }}
                      </dt>
                      <dd class="mt-1 text-[#171513]">{{ active.product.dimensions }}</dd>
                    </div>
                  </dl>
                </div>

                <!-- Vendor / Reference Size Chart (No Personalized Fit Claims) -->
                @if (activeSizeChart(); as chart) {
                  <details
                    class="mt-5 rounded-xl border border-[#171513]/12 bg-[#F4F1EC]/60"
                    data-testid="product-size-chart"
                  >
                    <summary
                      class="flex cursor-pointer items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] list-none"
                    >
                      <span class="inline-flex items-center gap-2">
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#8E6C34]">
                          straighten
                        </mat-icon>
                        <span>{{ chart.title }}</span>
                      </span>
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#686259]">
                        expand_more
                      </mat-icon>
                    </summary>

                    <div class="border-t border-[#171513]/10 px-4 py-3.5">
                      <p class="mb-3 text-[11px] leading-relaxed text-[#686259]">
                        {{ chart.sourceNote }}
                      </p>
                      <div class="overflow-x-auto rounded-lg border border-[#171513]/10 bg-white">
                        <table class="w-full text-left text-xs tabular-nums">
                          <thead class="border-b border-[#171513]/10 bg-[#F4EFE7] text-[10px] uppercase tracking-[0.14em] text-[#686259]">
                            <tr>
                              @for (col of chart.columns; track col.key) {
                                <th class="px-3 py-2 font-semibold">{{ col.label }}</th>
                              }
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-[#171513]/8">
                            @for (row of chart.rows; track row.size) {
                              <tr
                                [class.bg-[#FBF4E4]]="row.size === tryOn.activeSize()"
                              >
                                @for (col of chart.columns; track col.key) {
                                  <td class="px-3 py-2 text-[#171513]">
                                    {{ row.measurements[col.key] }}
                                  </td>
                                }
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                }
              </article>
            }
          </div>

          <!-- Right Rail: Catalog Selection + Outfit Builder & Saved Looks -->
          <aside class="lg:col-span-5">
            <div class="rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-4 sm:p-5 lg:sticky lg:top-20">
              <!-- Desktop Rail Tab Bar -->
              <div
                class="mb-4 hidden lg:grid grid-cols-2 gap-1.5 rounded-xl bg-[#EFEAE2] p-1"
                role="tablist"
                aria-label="Studio workspace panel"
              >
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="desktopTab() === 'catalog'"
                  (click)="desktopTab.set('catalog')"
                  data-testid="desktop-tab-catalog"
                  class="rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="desktopTab() === 'catalog'"
                  [class.text-[#FAF8F5]]="desktopTab() === 'catalog'"
                  [class.text-[#524C44]]="desktopTab() !== 'catalog'"
                >
                  {{ prefs.t('catalog') }} ({{ tryOn.allHydratedPieces().length }})
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="desktopTab() === 'outfit'"
                  (click)="desktopTab.set('outfit')"
                  data-testid="desktop-tab-outfit"
                  class="rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="desktopTab() === 'outfit'"
                  [class.text-[#FAF8F5]]="desktopTab() === 'outfit'"
                  [class.text-[#524C44]]="desktopTab() !== 'outfit'"
                >
                  {{ prefs.t('outfitBuilder') }} ({{ tryOn.wornCount() }})
                </button>
              </div>

              <!-- Catalog Panel -->
              <div
                [class.hidden]="!showCatalogPanel()"
                [class.lg:hidden]="desktopTab() !== 'catalog'"
                [class.lg:block]="desktopTab() === 'catalog'"
                data-testid="studio-catalog-panel"
              >
                <!-- Studio Catalog Search -->
                <div class="relative mb-3">
                  <mat-icon
                    class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#686259]"
                  >
                    search
                  </mat-icon>
                  <input
                    type="search"
                    [formControl]="catalogSearchControl"
                    data-testid="studio-catalog-search"
                    [placeholder]="prefs.t('searchCollectionPlaceholder')"
                    aria-label="Search 3D studio catalog"
                    class="h-9 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] pl-9 pr-3 text-xs text-[#171513] placeholder:text-[#7A7268] focus:border-[#B08948] focus:bg-white focus:outline-none"
                  />
                </div>

                <!-- Category Slot Filters -->
                <div class="flex flex-wrap gap-1.5 pb-4 border-b border-[#171513]/10">
                  @for (cat of categoryFilters; track cat.id) {
                    <button
                      type="button"
                      (click)="tryOn.setCategoryFilter(cat.id)"
                      [attr.aria-pressed]="tryOn.activeCategoryFilter() === cat.id"
                      [attr.data-testid]="'filter-slot-' + cat.id"
                      class="whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
                      [class.bg-[#171513]]="tryOn.activeCategoryFilter() === cat.id"
                      [class.text-[#FAF8F5]]="tryOn.activeCategoryFilter() === cat.id"
                      [class.border-[#171513]]="tryOn.activeCategoryFilter() === cat.id"
                      [class.bg-[#F4F1EC]]="tryOn.activeCategoryFilter() !== cat.id"
                      [class.text-[#524C44]]="tryOn.activeCategoryFilter() !== cat.id"
                      [class.border-[#171513]/14]="tryOn.activeCategoryFilter() !== cat.id"
                    >
                      {{ prefs.t(cat.labelKey) }}
                    </button>
                  }
                </div>

                <!-- Product List -->
                <div class="mt-4 max-h-[64vh] space-y-2.5 overflow-y-auto gebeya-scroll pr-1">
                  @if (tryOn.filteredWearables().length === 0) {
                    <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#F4F1EC]/60 p-6 text-center text-xs text-[#686259]">
                      <p class="font-medium text-[#171513]">No matching 3D studio items</p>
                      <button
                        type="button"
                        (click)="clearCatalogSearch()"
                        class="mt-3 rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] cursor-pointer"
                      >
                        Reset Filter
                      </button>
                    </div>
                  }
                  @for (item of tryOn.filteredWearables(); track item.garment.id) {
                    @let isFocused = tryOn.activeGarmentId() === item.garment.id;
                    @let inOutfit = tryOn.isGarmentWorn(item.garment.id);
                    <article
                      class="rounded-2xl border p-3 transition-colors"
                      [class.border-[#171513]]="isFocused"
                      [class.bg-white]="isFocused"
                      [class.border-[#171513]/12]="!isFocused"
                      [class.bg-[#F4F1EC]/60]="!isFocused"
                      [attr.data-testid]="'catalog-piece-' + item.garment.id"
                    >
                      <div class="flex gap-3">
                        <button
                          type="button"
                          (click)="focusCatalogPiece(item.garment.id)"
                          class="h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-[#171513]/10 bg-[#EDE8DF] cursor-pointer"
                          [attr.aria-label]="'Inspect ' + item.product.name + ' in Model View'"
                        >
                          <img
                            [src]="catalogThumbnailUrl(item)"
                            [alt]="item.product.name"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        </button>

                        <div class="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <p class="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E6C34]">
                              {{ item.vendor.name }} · {{ slotLabel(item.garment.garmentSlot) }}
                            </p>
                            <button
                              type="button"
                              (click)="focusCatalogPiece(item.garment.id)"
                              class="mt-0.5 block w-full truncate text-left font-display text-lg leading-snug text-[#171513] hover:text-[#947034] cursor-pointer"
                            >
                              {{ item.product.name }}
                            </button>

                            <!-- Swatch Quick Pickers -->
                            <div class="mt-1.5 flex items-center gap-1.5">
                              @for (variant of item.product.variants; track variant.id) {
                                <button
                                  type="button"
                                  (click)="selectCatalogVariant(item.garment.id, variant.id)"
                                  [title]="variant.name"
                                  [attr.aria-label]="item.product.name + ' colorway ' + variant.name"
                                  class="h-4 w-4 rounded-full border transition-transform hover:scale-110 cursor-pointer"
                                  [style.backgroundColor]="variant.swatchHex"
                                  [class.ring-2]="tryOn.getSelectedVariantIdForGarment(item.garment.id) === variant.id"
                                  [class.ring-[#171513]]="tryOn.getSelectedVariantIdForGarment(item.garment.id) === variant.id"
                                  [class.ring-offset-1]="tryOn.getSelectedVariantIdForGarment(item.garment.id) === variant.id"
                                  [class.border-[#171513]/30]="true"
                                ></button>
                              }
                            </div>
                          </div>

                          <div class="mt-2.5 flex items-center justify-between gap-2">
                            <span class="tabular-nums text-xs font-semibold text-[#171513]">
                              {{ prefs.formatPrice(item.product.price) }}
                            </span>

                            <div class="flex items-center gap-1.5">
                              <button
                                type="button"
                                (click)="focusCatalogPiece(item.garment.id)"
                                class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/15 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#171513] hover:border-[#B08948] transition-colors cursor-pointer"
                              >
                                <mat-icon class="!text-[12px] !w-[12px] !h-[12px] !leading-[12px] text-[#8E6C34]">
                                  view_in_ar
                                </mat-icon>
                                <span>{{ prefs.t('inspectIn3dAction') }}</span>
                              </button>
                              @if (inOutfit) {
                                <button
                                  type="button"
                                  (click)="tryOn.removeSlot(item.garment.garmentSlot)"
                                  class="whitespace-nowrap shrink-0 rounded-lg border border-[#B08948] bg-[#FBF4E4] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5C4319] hover:bg-[#171513] hover:border-[#171513] hover:text-white transition-colors cursor-pointer"
                                >
                                  {{ prefs.t('inOutfit') }}
                                </button>
                              } @else {
                                <button
                                  type="button"
                                  (click)="addCatalogPieceToOutfit(item)"
                                  class="whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
                                >
                                  {{ prefs.t('addToOutfit') }}
                                </button>
                              }
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  }
                </div>
              </div>

              <!-- Outfit Builder & Saved Looks Panel -->
              <div
                [class.hidden]="!showOutfitPanel()"
                [class.lg:hidden]="desktopTab() !== 'outfit'"
                [class.lg:block]="desktopTab() === 'outfit'"
                data-testid="studio-outfit-panel"
              >
                <app-outfit-look-panel (focusPiece)="onFocusPieceFromOutfit()" />
              </div>
            </div>
          </aside>
        </div>
      </section>
    </main>

    <app-size-guide-modal
      [open]="sizeGuideOpen()"
      [initialTab]="sizeGuideTab()"
      (closed)="sizeGuideOpen.set(false)"
    />
  `,
})
export class TryOnStudioPage {
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  protected readonly tryOn = inject(TryOnStore);
  protected readonly modelPhotos = inject(ModelPhotoCatalogService);
  protected readonly prefs = inject(PreferencesService);
  private readonly showroom = inject(ShowroomStore);

  protected readonly categoryFilters = CATEGORY_FILTERS;
  protected readonly shoeSizeSystems = SHOE_SIZE_SYSTEMS;
  protected readonly shoeWidthOptions = SHOE_WIDTH_OPTIONS;

  protected readonly desktopTab = signal<DesktopRailTab>('catalog');
  protected readonly mobileTab = signal<MobileStudioTab>('viewer');
  protected readonly stageMode = signal<StudioStageMode>('3d');
  protected readonly sizeGuideOpen = signal<boolean>(false);
  protected readonly sizeGuideTab = signal<'apparel' | 'footwear'>('apparel');
  protected readonly deepLinkNotice = signal<DeepLinkResult | null>(null);
  protected readonly catalogSearchControl = new FormControl<string>('', { nonNullable: true });

  private readonly routeProductSlug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('productSlug') ?? '')),
    { initialValue: '' },
  );

  private readonly sharedLookParam = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('look') ?? '')),
    { initialValue: '' },
  );

  private readonly searchValue = toSignal(this.catalogSearchControl.valueChanges, {
    initialValue: '',
  });

  protected readonly showCatalogPanel = computed(() => this.mobileTab() === 'catalog');
  protected readonly showOutfitPanel = computed(() => this.mobileTab() === 'outfit');

  protected readonly activeTintHex = computed<string>(
    () =>
      this.tryOn.activeVariant()?.threeTintHex ??
      this.tryOn.activePiece()?.product.fallbackTone ??
      '#EAE3D4',
  );

  protected readonly activeSizeChart = computed(() => {
    const active = this.tryOn.activePiece();
    if (!active) return null;
    return resolveProductSizeChart(active.product, active.garment.garmentSlot);
  });

  protected readonly formattedActiveSize = computed(() => {
    const active = this.tryOn.activePiece();
    if (!active) return '';
    return this.formatSizeOption(this.tryOn.activeSize(), active.garment.garmentSlot);
  });

  constructor() {
    this.seo.setPageMetadata({
      title: '3D Virtual Try-On Studio',
      description: 'Preview luxury apparel, footwear, and accessories in the Gebeya 3D Virtual Try-On Studio.',
      canonicalPath: '/try-on',
      robots: 'noindex, follow',
    });
    effect(() => {
      const q = this.searchValue();
      untracked(() => this.tryOn.setSearchQuery(q));
    });

    effect(() => {
      const lookParam = this.sharedLookParam();
      if (!lookParam) return;
      untracked(() => {
        const applied = this.tryOn.applySharedLookParam(lookParam);
        if (applied > 0) {
          this.desktopTab.set('outfit');
          this.showroom.showToast(`Loaded shared collection (${applied} pieces)`);
        }
      });
    });

    effect(() => {
      const slug = this.routeProductSlug();
      if (!slug) {
        this.deepLinkNotice.set(null);
        return;
      }
      untracked(() => {
        const result = this.tryOn.openWithProductSlug(slug);
        if (result.matched && !result.isWearable) {
          this.deepLinkNotice.set(result);
        } else {
          this.deepLinkNotice.set(null);
          this.mobileTab.set('viewer');
        }
      });
    });
  }

  protected clearCatalogSearch(): void {
    this.catalogSearchControl.setValue('');
    this.tryOn.setSearchQuery('');
    this.tryOn.setCategoryFilter('all');
  }

  protected slotLabel(slot: GarmentSlot): string {
    return GARMENT_SLOT_LABELS[slot];
  }

  protected formatSizeOption(size: string, slot: GarmentSlot): string {
    if (slot === 'footwear') {
      return formatShoeSizeLabel(size, this.tryOn.shoeSizeSystem());
    }
    return size;
  }

  protected catalogThumbnailUrl(item: HydratedWearable): string {
    const variantId = this.tryOn.getSelectedVariantIdForGarment(item.garment.id);
    const photoSet = this.modelPhotos.resolvePhotoSet(item.product, variantId);
    return photoSet?.front.url ?? item.product.imageUrl;
  }

  protected onAngleChange(angle: ModelPhotoAngle): void {
    this.tryOn.setActiveAngle(angle);
  }

  protected focusCatalogPiece(garmentId: string): void {
    this.tryOn.focusGarment(garmentId);
    this.mobileTab.set('viewer');
  }

  protected selectActiveVariant(garmentId: string, variantId: string): void {
    this.tryOn.selectVariantForGarment(garmentId, variantId);
  }

  protected selectCatalogVariant(garmentId: string, variantId: string): void {
    this.tryOn.selectVariantForGarment(garmentId, variantId);
    this.tryOn.focusGarment(garmentId);
    this.mobileTab.set('viewer');
  }

  protected addCatalogPieceToOutfit(item: HydratedWearable): void {
    const res = this.tryOn.wearGarment(item.garment.id);
    if (res.ok) {
      this.showroom.showToast(`Added ${item.product.name} to outfit`);
    }
  }

  protected addActivePieceToOutfit(): void {
    const active = this.tryOn.activePiece();
    if (!active) return;
    const res = this.tryOn.wearGarment(active.garment.id);
    if (res.ok) {
      this.showroom.showToast(`Added ${active.product.name} to outfit`);
    }
  }

  protected async addActivePieceToBag(): Promise<void> {
    const active = this.tryOn.activePiece();
    const variant = this.tryOn.activeVariant();
    if (!active || !variant) return;
    const ok = await this.tryOn.addGarmentToCartAsync(
      active.garment.id,
      variant.id,
      this.tryOn.activeSize(),
      active.garment.garmentSlot === 'footwear' ? this.tryOn.activeShoeWidth() : undefined,
    );
    if (ok) {
      this.showroom.showToast(`Added ${active.product.name} (${variant.name}) to bag`);
    } else {
      this.showroom.showToast(`Could not add ${active.product.name} to bag`);
    }
  }

  protected onFocusPieceFromOutfit(): void {
    this.mobileTab.set('viewer');
  }

  protected openSizeGuide(): void {
    const activeSlot = this.tryOn.activePiece()?.garment.garmentSlot;
    this.sizeGuideTab.set(activeSlot === 'footwear' ? 'footwear' : 'apparel');
    this.sizeGuideOpen.set(true);
  }
}
