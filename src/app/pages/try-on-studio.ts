import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SizeGuideModal } from '../components/size-guide-modal';
import { QualityProfile } from '../models/marketplace';
import {
  FitPreference,
  FitZoneStatus,
  formatShoeSizeLabel,
  GarmentSlot,
  ShoeSizeSystem,
  ShoeWidth,
  TryOnPoseMode,
  TryOnViewPreset,
  ZoneFitItem,
} from '../models/try-on';
import { AssetLoader } from '../services/asset-loader';
import { PreferencesService, TranslationKey } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { DeepLinkResult, HydratedWearable, TryOnStore } from '../services/tryon-store';
import type {
  TryOnEngineTelemetry,
  TryOnStudioEngine,
  WornGarmentRenderSpec,
} from '../showroom/three/tryon-studio-engine';

interface PresetOption {
  id: TryOnViewPreset;
  labelKey: TranslationKey;
  icon: string;
}

const FULL_BODY_PRESETS: readonly PresetOption[] = [
  { id: 'front', labelKey: 'frontView', icon: 'person' },
  { id: 'back', labelKey: 'backView', icon: 'flip_to_back' },
  { id: 'left', labelKey: 'leftView', icon: 'west' },
  { id: 'right', labelKey: 'rightView', icon: 'east' },
  { id: 'threeSixty', labelKey: 'threeSixtyView', icon: '360' },
];

const FOOTWEAR_PRESETS: readonly PresetOption[] = [
  { id: 'shoeFront', labelKey: 'frontView', icon: 'visibility' },
  { id: 'shoeBack', labelKey: 'backView', icon: 'flip_to_back' },
  { id: 'shoeSide', labelKey: 'sideView', icon: 'trending_flat' },
  { id: 'shoeTop', labelKey: 'topView', icon: 'vertical_align_bottom' },
  { id: 'shoeSole', labelKey: 'soleInspection', icon: 'hiking' },
];

const POSE_OPTIONS: readonly {
  id: TryOnPoseMode;
  labelKey: TranslationKey;
  icon: string;
}[] = [
  { id: 'editorial', labelKey: 'poseEditorial', icon: 'accessibility' },
  { id: 'walk', labelKey: 'poseWalk', icon: 'directions_walk' },
  { id: 'turn', labelKey: 'poseTurn', icon: '360' },
  { id: 'neutral', labelKey: 'poseNeutral', icon: 'straighten' },
];

const ZONE_LABEL_KEYS: Record<ZoneFitItem['zone'], TranslationKey> = {
  chest: 'zoneChest',
  waist: 'zoneWaist',
  hips: 'zoneHips',
  footwear: 'zoneFootwear',
};

const FIT_STATUS_KEYS: Record<FitZoneStatus, TranslationKey> = {
  snug: 'fitStatusSnug',
  tailored: 'fitStatusTailored',
  ideal: 'fitStatusIdeal',
  relaxed: 'fitStatusRelaxed',
};

const SLOT_FILTERS: readonly { id: 'all' | GarmentSlot; labelKey: TranslationKey }[] = [
  { id: 'all', labelKey: 'allPieces' },
  { id: 'outerwear', labelKey: 'outerwear' },
  { id: 'top', labelKey: 'tops' },
  { id: 'bottom', labelKey: 'bottoms' },
  { id: 'dress', labelKey: 'dresses' },
  { id: 'footwear', labelKey: 'footwear' },
  { id: 'accessory', labelKey: 'eyewear' },
];

const SLOT_LABEL_KEYS: Record<GarmentSlot, TranslationKey> = {
  outerwear: 'outerwear',
  top: 'tops',
  bottom: 'bottoms',
  dress: 'dresses',
  footwear: 'footwear',
  accessory: 'eyewear',
};

@Component({
  selector: 'app-try-on-studio',
  imports: [RouterLink, MatIconModule, ReactiveFormsModule, SizeGuideModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:fullscreenchange)': 'onFullscreenChange()',
    '(document:webkitfullscreenchange)': 'onFullscreenChange()',
  },
  template: `
    <div class="min-h-screen bg-[#F4EFE7] pt-16 text-[#181614]">
      <!-- Compact Studio Header Bar -->
      <div class="border-b border-[#181614]/10 bg-[#FAF7F2]">
        <div class="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div class="min-w-0">
            <div class="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#8E6C34]">
              <span>Gebeya Virtual Fashion Studio</span>
              <span aria-hidden="true">·</span>
              <span class="text-[#6F665B]">VALID Digital Humans · Rig v2.0</span>
            </div>
            <h1 class="font-display text-xl font-medium tracking-tight text-[#181614] sm:text-2xl">
              {{ prefs.t('tryOnHeaderTitle') }}
            </h1>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Quality Profile Selector -->
            <div
              class="inline-flex items-center rounded-xl border border-[#181614]/12 bg-white p-0.5 text-[11px] font-medium"
              role="group"
              aria-label="3D rendering quality"
            >
              @for (q of qualityOptions; track q) {
                <button
                  type="button"
                  (click)="selectQuality(q)"
                  class="rounded-lg px-2.5 py-1 capitalize transition-colors whitespace-nowrap shrink-0"
                  [class.bg-[#181614]]="state.qualityProfile() === q"
                  [class.text-white]="state.qualityProfile() === q"
                  [class.text-[#5C544B]]="state.qualityProfile() !== q"
                >
                  {{ q }}
                </button>
              }
            </div>

            <button
              type="button"
              (click)="openSizeGuide(tryOn.footwearFocusMode() ? 'footwear' : 'apparel')"
              class="inline-flex items-center gap-1.5 rounded-xl border border-[#181614]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#181614] transition-colors hover:border-[#181614] whitespace-nowrap shrink-0"
            >
              <mat-icon class="!h-4 !w-4 !text-[15px]">straighten</mat-icon>
              <span>{{ prefs.t('sizeGuide') }}</span>
            </button>

            <button
              type="button"
              (click)="toggleFallback2D()"
              class="inline-flex items-center gap-1.5 rounded-xl border border-[#181614]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#181614] transition-colors hover:border-[#181614] whitespace-nowrap shrink-0"
            >
              <mat-icon class="!h-4 !w-4 !text-[15px]">
                {{ force2DFallback() ? 'view_in_ar' : 'photo_camera' }}
              </mat-icon>
              <span>{{ force2DFallback() ? prefs.t('runway3d') : prefs.t('preview2d') }}</span>
            </button>
          </div>
        </div>

        @if (nonWearableNotice(); as notice) {
          <div class="border-t border-[#B08948]/25 bg-[#FBF4E4] px-4 py-2.5 sm:px-6">
            <div class="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-[#59421B]">
              <p class="flex items-center gap-2">
                <mat-icon class="!h-4 !w-4 !text-[16px] text-[#9A7130]">info</mat-icon>
                <span>
                  <strong>{{ notice.productName }}</strong> is a standalone display object without a
                  rigged wearable try-on mesh. Inspect it in the standalone 3D viewer or try on our
                  verified rigged garments below.
                </span>
              </p>
              @if (notice.productSlug) {
                <a
                  [routerLink]="['/products', notice.productSlug]"
                  class="font-semibold underline underline-offset-4 hover:text-[#181614] whitespace-nowrap shrink-0"
                >
                  Open Standalone 3D Viewer
                </a>
              }
            </div>
          </div>
        }
      </div>

      <!-- Mobile Panel Switcher -->
      <div class="border-b border-[#181614]/10 bg-white px-4 py-2 lg:hidden">
        <div class="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            (click)="mobileTab.set('stage')"
            class="rounded-xl py-2 text-xs font-semibold transition-colors"
            [class.bg-[#181614]]="mobileTab() === 'stage'"
            [class.text-white]="mobileTab() === 'stage'"
            [class.text-[#5C544B]]="mobileTab() !== 'stage'"
          >
            {{ prefs.t('runway3d') }}
          </button>
          <button
            type="button"
            (click)="mobileTab.set('models')"
            class="rounded-xl py-2 text-xs font-semibold transition-colors"
            [class.bg-[#181614]]="mobileTab() === 'models'"
            [class.text-white]="mobileTab() === 'models'"
            [class.text-[#5C544B]]="mobileTab() !== 'models'"
          >
            {{ prefs.t('modelsLabel') }} ({{ tryOn.avatars.length }})
          </button>
          <button
            type="button"
            (click)="mobileTab.set('wardrobe')"
            class="rounded-xl py-2 text-xs font-semibold transition-colors"
            [class.bg-[#181614]]="mobileTab() === 'wardrobe'"
            [class.text-white]="mobileTab() === 'wardrobe'"
            [class.text-[#5C544B]]="mobileTab() !== 'wardrobe'"
          >
            {{ prefs.t('wardrobe') }} ({{ tryOn.wornCount() }})
          </button>
        </div>
      </div>

      <!-- 3-Panel Fashion Studio Workspace -->
      <div class="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 p-4 sm:px-6 lg:grid-cols-[270px_minmax(0,1fr)_360px] lg:gap-5 lg:py-5">
        <!-- LEFT PANEL: Model Collection -->
        <aside
          aria-label="Virtual fashion models"
          class="flex flex-col rounded-2xl border border-[#181614]/10 bg-[#FAF7F2]"
          [class.hidden]="mobileTab() !== 'models'"
          [class.lg:flex]="true"
        >
          <div class="border-b border-[#181614]/10 px-4 py-3.5">
            <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8E6C34]">
              {{ prefs.t('modelCollection') }}
            </p>
            <p class="mt-0.5 text-xs text-[#6F665B]">
              All 6 models share the canonical rig; switching preserves your outfit.
            </p>
          </div>

          <div class="grid grid-cols-2 gap-2.5 p-3 lg:grid-cols-1 lg:overflow-y-auto lg:max-h-[calc(100vh-220px)]">
            @for (avatar of tryOn.avatars; track avatar.id) {
              @let selected = tryOn.selectedAvatarId() === avatar.id;
              <button
                type="button"
                (click)="onSelectAvatar(avatar.id)"
                [attr.aria-pressed]="selected"
                class="group flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all"
                [class.border-[#181614]]="selected"
                [class.bg-white]="selected"
                [class.shadow-sm]="selected"
                [class.border-[#181614]/10]="!selected"
                [class.bg-[#F4EFE7]/60]="!selected"
                [class.hover:bg-white]="!selected"
              >
                <div class="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-[#181614]/10 bg-[#EDE6DA]">
                  <img
                    [src]="avatar.thumbnailUrl"
                    [alt]="avatar.name + ' virtual fashion model portrait'"
                    referrerpolicy="no-referrer"
                    class="h-full w-full object-cover object-top"
                  />
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="truncate text-sm font-semibold text-[#181614]">
                      {{ avatar.name }}
                    </span>
                    <span
                      class="h-3 w-3 shrink-0 rounded-full border border-black/15"
                      [style.backgroundColor]="avatar.skinToneHex"
                      [attr.title]="avatar.skinTone"
                    ></span>
                  </div>
                  <p class="truncate text-[11px] text-[#6F665B]">
                    {{ avatar.originNote }}
                  </p>
                  <p class="mt-1 text-[10px] font-medium uppercase tracking-[0.08em] text-[#8E6C34]">
                    {{ avatar.heightCm }} cm · {{ avatar.bodyShape }}
                  </p>
                </div>
              </button>
            }
          </div>

          <!-- Body Measurements & Fit Recommendation Panel -->
          <details class="border-t border-[#181614]/10 px-4 py-3 text-xs text-[#5C544B]">
            <summary class="flex cursor-pointer items-center justify-between font-semibold uppercase tracking-[0.14em] text-[#181614] hover:text-[#8E6C34]">
              <span class="inline-flex items-center gap-1.5">
                <mat-icon class="!h-4 !w-4 !text-[15px] text-[#8E6C34]">straighten</mat-icon>
                <span>{{ prefs.t('myMeasurements') }}</span>
              </span>
              <span class="rounded-md bg-[#EFE9DF] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B4F1F]">
                {{ tryOn.measurementRecommendation().apparelSize }}
              </span>
            </summary>

            <form
              [formGroup]="measurementsForm"
              class="mt-3 space-y-2.5"
              aria-label="Body measurements"
            >
              <div class="grid grid-cols-2 gap-2">
                <label class="block">
                  <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                    {{ prefs.t('heightCm') }}
                  </span>
                  <input
                    type="number"
                    min="145"
                    max="205"
                    formControlName="heightCm"
                    class="mt-1 w-full rounded-lg border border-[#181614]/15 bg-white px-2 py-1 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                  />
                </label>
                <label class="block">
                  <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                    {{ prefs.t('chestCm') }}
                  </span>
                  <input
                    type="number"
                    min="75"
                    max="130"
                    formControlName="chestCm"
                    class="mt-1 w-full rounded-lg border border-[#181614]/15 bg-white px-2 py-1 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                  />
                </label>
                <label class="block">
                  <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                    {{ prefs.t('waistCm') }}
                  </span>
                  <input
                    type="number"
                    min="58"
                    max="118"
                    formControlName="waistCm"
                    class="mt-1 w-full rounded-lg border border-[#181614]/15 bg-white px-2 py-1 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                  />
                </label>
                <label class="block">
                  <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                    {{ prefs.t('hipCm') }}
                  </span>
                  <input
                    type="number"
                    min="80"
                    max="136"
                    formControlName="hipCm"
                    class="mt-1 w-full rounded-lg border border-[#181614]/15 bg-white px-2 py-1 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                  />
                </label>
              </div>

              <label class="block">
                <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                  {{ prefs.t('footLengthCm') }}
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="22"
                  max="31"
                  formControlName="footLengthCm"
                  class="mt-1 w-full rounded-lg border border-[#181614]/15 bg-white px-2 py-1 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                />
              </label>

              <div>
                <span class="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F665B]">
                  {{ prefs.t('fitPreference') }}
                </span>
                <div class="mt-1 grid grid-cols-3 gap-1">
                  @for (pref of fitPreferences; track pref.id) {
                    <button
                      type="button"
                      (click)="setFitPreference(pref.id)"
                      class="rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors"
                      [class.border-[#181614]]="tryOn.bodyMeasurements().fitPreference === pref.id"
                      [class.bg-[#181614]]="tryOn.bodyMeasurements().fitPreference === pref.id"
                      [class.text-white]="tryOn.bodyMeasurements().fitPreference === pref.id"
                      [class.border-[#181614]/12]="tryOn.bodyMeasurements().fitPreference !== pref.id"
                      [class.bg-white]="tryOn.bodyMeasurements().fitPreference !== pref.id"
                      [class.text-[#5C544B]]="tryOn.bodyMeasurements().fitPreference !== pref.id"
                    >
                      {{ prefs.t(pref.labelKey) }}
                    </button>
                  }
                </div>
              </div>

              @let rec = tryOn.measurementRecommendation();
              @let fitAssessment = tryOn.zoneFitAssessment();
              <div class="rounded-xl border border-[#B08948]/25 bg-[#FBF4E4] px-2.5 py-2 text-[11px] text-[#59421B]">
                <p class="font-semibold">
                  {{ prefs.t('recommendedFit') }}: {{ rec.apparelSize }} · {{ formatShoeSize(rec.shoeSizeEu, tryOn.shoeSizeSystem()) }}
                </p>
                <p class="mt-0.5 text-[10px]">
                  {{ prefs.t('recommendedModel') }}: {{ rec.recommendedAvatarName }}
                </p>
              </div>

              <!-- Unboxed Zone-by-Zone Fit Comfort Breakdown -->
              <div class="border-t border-[#181614]/10 pt-2">
                <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6F665B]">
                  {{ prefs.t('fitAssessmentTitle') }} · {{ fitAssessment.apparelSize }}
                </p>
                <dl class="mt-1.5 divide-y divide-[#181614]/8 text-[11px]">
                  @for (z of fitAssessment.zones; track z.zone) {
                    <div class="flex items-center justify-between py-1">
                      <dt class="text-[#5C544B]">{{ zoneLabel(z.zone) }}</dt>
                      <dd
                        class="font-medium tabular-nums"
                        [class.text-emerald-800]="z.status === 'ideal'"
                        [class.text-[#8E6C34]]="z.status === 'tailored' || z.status === 'relaxed'"
                        [class.text-amber-800]="z.status === 'snug'"
                      >
                        {{ fitStatusLabel(z.status) }}
                      </dd>
                    </div>
                  }
                </dl>
              </div>

              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  (click)="onApplyRecommendedFit()"
                  class="flex-1 rounded-xl bg-[#181614] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#312C27] cursor-pointer"
                >
                  {{ prefs.t('applyRecommendedFit') }}
                </button>
                <button
                  type="button"
                  (click)="onResetMeasurements()"
                  class="rounded-xl border border-[#181614]/15 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#5C544B] hover:border-[#181614] cursor-pointer"
                >
                  {{ prefs.t('resetMeasurements') }}
                </button>
              </div>
            </form>
          </details>

          <details class="mt-auto border-t border-[#181614]/10 px-4 py-3 text-[11px] text-[#6F665B]">
            <summary class="cursor-pointer font-semibold uppercase tracking-[0.14em] text-[#5C544B] hover:text-[#181614]">
              {{ prefs.t('assetCredits') }}
            </summary>
            <ul class="mt-2 space-y-1.5 leading-relaxed">
              <li>
                <strong class="text-[#181614]">Digital Humans:</strong> VALID Dataset (Tiffany Do,
                <span class="font-medium">MIT License</span>).
              </li>
              <li>
                <strong class="text-[#181614]">Court Sneakers:</strong> Shopify MaterialsVariantsShoe
                (<span class="font-medium">CC-BY-4.0</span>).
              </li>
              <li>
                <strong class="text-[#181614]">Eyewear:</strong> Eric Chadwick / DGG SunglassesKhronos
                (<span class="font-medium">CC-BY-4.0</span>).
              </li>
              <li>
                <strong class="text-[#181614]">Fabric &amp; Leather PBR:</strong> Poly Haven 1K Scans
                (<span class="font-medium">CC0-1.0</span>).
              </li>
            </ul>
            <a
              routerLink="/asset-credits"
              class="mt-2.5 inline-flex items-center gap-1 font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#181614]"
            >
              <span>View Full {{ prefs.t('assetCredits') }}</span>
              <mat-icon class="!h-3.5 !w-3.5 !text-[13px]">arrow_forward</mat-icon>
            </a>
          </details>
        </aside>

        <!-- CENTER PANEL: 3D Avatar Runway Viewport -->
        <section
          aria-label="3D Virtual Try-On Runway"
          class="flex flex-col overflow-hidden rounded-2xl border border-[#181614]/12 bg-[#F3EEE6]"
          [class.hidden]="mobileTab() !== 'stage'"
          [class.lg:flex]="true"
        >
          <!-- Top Runway Controls Bar (Opaque — never uses backdrop-blur over WebGL) -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#181614]/10 bg-[#FAF7F2] px-3.5 py-2.5">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="setFootwearFocus(false)"
                class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                [class.bg-[#181614]]="!tryOn.footwearFocusMode()"
                [class.text-white]="!tryOn.footwearFocusMode()"
                [class.text-[#5C544B]]="tryOn.footwearFocusMode()"
                [class.hover:bg-[#EFE9DF]]="tryOn.footwearFocusMode()"
              >
                <mat-icon class="!h-4 !w-4 !text-[15px]">accessibility_new</mat-icon>
                <span>{{ prefs.t('fullBodyView') }}</span>
              </button>
              <button
                type="button"
                (click)="setFootwearFocus(true)"
                class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                [class.bg-[#181614]]="tryOn.footwearFocusMode()"
                [class.text-white]="tryOn.footwearFocusMode()"
                [class.text-[#5C544B]]="!tryOn.footwearFocusMode()"
                [class.hover:bg-[#EFE9DF]]="!tryOn.footwearFocusMode()"
              >
                <mat-icon class="!h-4 !w-4 !text-[15px]">hiking</mat-icon>
                <span>{{ prefs.t('footwearFocus') }}</span>
              </button>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="toggleAutoRotate()"
                [attr.aria-pressed]="tryOn.autoRotate()"
                class="inline-flex items-center gap-1 rounded-xl border border-[#181614]/12 bg-white px-2.5 py-1.5 text-xs font-medium text-[#181614] transition-colors hover:border-[#181614] whitespace-nowrap shrink-0"
              >
                <mat-icon class="!h-4 !w-4 !text-[15px]">
                  {{ tryOn.autoRotate() ? 'pause' : 'play_arrow' }}
                </mat-icon>
                <span>{{ tryOn.autoRotate() ? prefs.t('pauseRotation') : prefs.t('autoRotate') }}</span>
              </button>

              <button
                type="button"
                (click)="zoom(0.84)"
                aria-label="Zoom in"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#181614]/12 bg-white text-[#181614] hover:border-[#181614]"
              >
                <mat-icon class="!h-4 !w-4 !text-[16px]">add</mat-icon>
              </button>
              <button
                type="button"
                (click)="zoom(1.18)"
                aria-label="Zoom out"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#181614]/12 bg-white text-[#181614] hover:border-[#181614]"
              >
                <mat-icon class="!h-4 !w-4 !text-[16px]">remove</mat-icon>
              </button>
              <button
                type="button"
                (click)="resetCamera()"
                aria-label="Reset camera view"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#181614]/12 bg-white text-[#181614] hover:border-[#181614]"
              >
                <mat-icon class="!h-4 !w-4 !text-[16px]">center_focus_strong</mat-icon>
              </button>
              <button
                type="button"
                (click)="toggleFullscreen()"
                aria-label="Toggle fullscreen studio"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#181614]/12 bg-white text-[#181614] hover:border-[#181614]"
              >
                <mat-icon class="!h-4 !w-4 !text-[16px]">
                  {{ isFullscreen() ? 'fullscreen_exit' : 'fullscreen' }}
                </mat-icon>
              </button>
            </div>
          </div>

          <!-- 3D Viewport / 2D Fallback Stage -->
          <div
            #stageHost
            class="relative min-h-[460px] flex-1 bg-[#F3EEE6] sm:min-h-[560px] lg:min-h-[610px]"
          >
            @if (!show2DView()) {
              <div
                #canvasContainer
                class="h-full w-full min-h-[460px] cursor-grab active:cursor-grabbing sm:min-h-[560px] lg:min-h-[610px]"
                role="img"
                [attr.aria-label]="
                  'Interactive 3D Virtual Fashion Studio showing ' +
                  tryOn.selectedAvatar().name +
                  ' wearing ' +
                  tryOn.wornCount() +
                  ' items'
                "
              ></div>

              <!-- Loading Indicator -->
              @if (!telemetry().avatarReady || telemetry().loadingSlots > 0) {
                <div class="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-xl border border-[#181614]/12 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#181614] shadow-sm">
                  <mat-icon class="!h-4 !w-4 !text-[16px] animate-spin text-[#B08948]">
                    progress_activity
                  </mat-icon>
                  <span>
                    {{ !telemetry().avatarReady ? 'Preparing rigged model...' : 'Fitting garment...' }}
                  </span>
                </div>
              }

              <!-- Active Model Caption (Solid surface, unobtrusive) -->
              <div class="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-[#181614]/10 bg-[#FAF7F2]/95 px-3 py-2 text-[11px] text-[#5C544B] shadow-sm">
                <p class="font-semibold text-[#181614]">
                  {{ tryOn.selectedAvatar().name }} · {{ tryOn.selectedAvatar().heightCm }} cm
                </p>
                <p class="text-[10px]">
                  Drag to orbit 360° · Scroll or pinch to zoom
                </p>
              </div>

              <!-- WebGL Context Lost Recovery Banner -->
              @if (telemetry().webglContextLost) {
                <div class="absolute inset-0 flex items-center justify-center bg-[#F3EEE6]/95 p-6">
                  <div class="max-w-sm rounded-2xl border border-[#181614]/15 bg-white p-6 text-center shadow-md">
                    <mat-icon class="!h-8 !w-8 !text-[32px] text-[#9A7130]">warning</mat-icon>
                    <h2 class="mt-2 font-display text-lg font-medium">{{ prefs.t('webglPausedTitle') }}</h2>
                    <p class="mt-1 text-xs text-[#6F665B]">
                      {{ prefs.t('webglPausedBody') }}
                    </p>
                    <div class="mt-4 flex justify-center gap-2">
                      <button
                        type="button"
                        (click)="retryWebGL()"
                        class="rounded-xl bg-[#181614] px-4 py-2 text-xs font-semibold text-white"
                      >
                        {{ prefs.t('restore3d') }}
                      </button>
                      <button
                        type="button"
                        (click)="force2DFallback.set(true)"
                        class="rounded-xl border border-[#181614]/15 bg-white px-4 py-2 text-xs font-semibold text-[#181614]"
                      >
                        {{ prefs.t('use2dPreview') }}
                      </button>
                    </div>
                  </div>
                </div>
              }
            } @else {
              <!-- Graceful 2D Studio Preview Fallback -->
              <div class="flex h-full min-h-[460px] flex-col items-center justify-center gap-5 p-6 text-center sm:min-h-[560px]">
                <div class="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:text-left">
                  <img
                    [src]="tryOn.selectedAvatar().thumbnailUrl"
                    [alt]="tryOn.selectedAvatar().name + ' studio reference'"
                    referrerpolicy="no-referrer"
                    class="h-64 w-48 rounded-2xl border border-[#181614]/12 bg-[#EDE6DA] object-cover object-top shadow-sm"
                  />
                  <div class="max-w-xs space-y-2.5">
                    <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6C34]">
                      2D Studio Lookbook Fallback
                    </p>
                    <h2 class="font-display text-2xl font-medium">
                      {{ tryOn.selectedAvatar().name }}
                    </h2>
                    <p class="text-xs text-[#6F665B]">
                      {{ tryOn.selectedAvatar().appearancePreset }} ·
                      {{ tryOn.selectedAvatar().heightCm }} cm
                    </p>
                    @if (webglUnavailableReason()) {
                      <p class="rounded-xl border border-[#B08948]/25 bg-[#FBF4E4] px-3 py-2 text-[11px] text-[#6B4F1F]">
                        {{ webglUnavailableReason() }}
                      </p>
                    }
                    <div class="space-y-1.5 pt-1">
                      <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6F665B]">
                        Current Styled Pieces ({{ tryOn.wornCount() }})
                      </p>
                      @for (item of tryOn.hydratedWornSlots(); track item.slot) {
                        <div class="flex items-center justify-between gap-2 rounded-lg border border-[#181614]/10 bg-white px-3 py-1.5 text-xs">
                          <span class="truncate font-medium text-[#181614]">{{ item.product.name }}</span>
                          <span class="text-[#6F665B] whitespace-nowrap shrink-0">
                            {{ item.variant.name }} · {{ item.entry.size }}
                          </span>
                        </div>
                      } @empty {
                        <p class="text-xs text-[#6F665B]">Select garments in the Wardrobe panel.</p>
                      }
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Bottom Camera Angle & Studio Pose Preset Strip -->
          <div class="border-t border-[#181614]/10 bg-[#FAF7F2] px-3.5 py-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera angle presets">
                @for (preset of activePresetList(); track preset.id) {
                  @let active = tryOn.activeViewPreset() === preset.id;
                  <button
                    type="button"
                    (click)="selectViewPreset(preset.id)"
                    [attr.aria-pressed]="active"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    [class.border-[#181614]]="active"
                    [class.bg-[#181614]]="active"
                    [class.text-white]="active"
                    [class.border-[#181614]/12]="!active"
                    [class.bg-white]="!active"
                    [class.text-[#4B443D]]="!active"
                    [class.hover:border-[#181614]]="!active"
                  >
                    <mat-icon class="!h-3.5 !w-3.5 !text-[14px]">{{ preset.icon }}</mat-icon>
                    <span>{{ prefs.t(preset.labelKey) }}</span>
                  </button>
                }
              </div>

              <!-- Studio Pose / Motion Selector -->
              <div
                class="flex flex-wrap items-center gap-1"
                role="group"
                [attr.aria-label]="prefs.t('poseLabel')"
              >
                <span class="mr-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6F665B]">
                  {{ prefs.t('poseLabel') }}
                </span>
                @for (pose of poseOptions; track pose.id) {
                  @let poseActive = tryOn.activePose() === pose.id;
                  <button
                    type="button"
                    (click)="selectPoseMode(pose.id)"
                    [attr.aria-pressed]="poseActive"
                    class="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    [class.border-[#181614]]="poseActive"
                    [class.bg-[#181614]]="poseActive"
                    [class.text-white]="poseActive"
                    [class.border-[#181614]/12]="!poseActive"
                    [class.bg-white]="!poseActive"
                    [class.text-[#4B443D]]="!poseActive"
                    [class.hover:border-[#181614]]="!poseActive"
                  >
                    <mat-icon class="!h-3.5 !w-3.5 !text-[14px]">{{ pose.icon }}</mat-icon>
                    <span>{{ prefs.t(pose.labelKey) }}</span>
                  </button>
                }
              </div>

              @if (assetErrorMessage()) {
                <p class="text-[11px] font-medium text-amber-800">{{ assetErrorMessage() }}</p>
              }
            </div>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#181614]/8 pt-2 text-[11px] text-[#6F665B]">
              <span>
                {{ prefs.t('illustrativePreviewNotice') }} {{ prefs.t('fitEaseDisclaimer') }}
              </span>
              <a
                routerLink="/asset-credits"
                class="font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#181614] whitespace-nowrap shrink-0"
              >
                {{ prefs.t('assetCredits') }}
              </a>
            </div>
          </div>
        </section>

        <!-- RIGHT PANEL: Wardrobe & Outfit Builder -->
        <aside
          aria-label="Wardrobe and Outfit Builder"
          class="flex flex-col overflow-hidden rounded-2xl border border-[#181614]/10 bg-[#FAF7F2]"
          [class.hidden]="mobileTab() !== 'wardrobe'"
          [class.lg:flex]="true"
        >
          <!-- Right Panel Mode Tabs -->
          <div class="grid grid-cols-2 border-b border-[#181614]/10 bg-white">
            <button
              type="button"
              (click)="rightPanelTab.set('wardrobe')"
              class="flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0"
              [class.border-[#181614]]="rightPanelTab() === 'wardrobe'"
              [class.text-[#181614]]="rightPanelTab() === 'wardrobe'"
              [class.border-transparent]="rightPanelTab() !== 'wardrobe'"
              [class.text-[#6F665B]]="rightPanelTab() !== 'wardrobe'"
            >
              <mat-icon class="!h-4 !w-4 !text-[16px]">checkroom</mat-icon>
              <span>{{ prefs.t('wardrobe') }}</span>
            </button>
            <button
              type="button"
              (click)="rightPanelTab.set('outfit')"
              class="flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0"
              [class.border-[#181614]]="rightPanelTab() === 'outfit'"
              [class.text-[#181614]]="rightPanelTab() === 'outfit'"
              [class.border-transparent]="rightPanelTab() !== 'outfit'"
              [class.text-[#6F665B]]="rightPanelTab() !== 'outfit'"
            >
              <mat-icon class="!h-4 !w-4 !text-[16px]">style</mat-icon>
              <span>{{ prefs.t('outfitBuilder') }} ({{ tryOn.wornCount() }})</span>
            </button>
          </div>

          @if (rightPanelTab() === 'wardrobe') {
            <!-- Category Filter Row -->
            <div class="flex flex-wrap gap-1.5 border-b border-[#181614]/10 px-3.5 py-2.5">
              @for (f of slotFilters; track f.id) {
                <button
                  type="button"
                  (click)="tryOn.setCategoryFilter(f.id)"
                  class="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                  [class.border-[#181614]]="tryOn.activeCategoryFilter() === f.id"
                  [class.bg-[#181614]]="tryOn.activeCategoryFilter() === f.id"
                  [class.text-white]="tryOn.activeCategoryFilter() === f.id"
                  [class.border-[#181614]/12]="tryOn.activeCategoryFilter() !== f.id"
                  [class.bg-white]="tryOn.activeCategoryFilter() !== f.id"
                  [class.text-[#5C544B]]="tryOn.activeCategoryFilter() !== f.id"
                >
                  {{ prefs.t(f.labelKey) }}
                </button>
              }
            </div>

            <!-- Wearable Garments List -->
            <div class="flex-1 space-y-3 overflow-y-auto p-3.5 lg:max-h-[calc(100vh-270px)]">
              @for (item of tryOn.filteredWearables(); track item.garment.id) {
                @let wornEntry = tryOn.wornGarments()[item.garment.garmentSlot];
                @let isWorn = wornEntry?.garmentId === item.garment.id;
                @let activeVariantId = getSelectedVariantId(item);
                @let activeSize = getSelectedSize(item);
                @let activeWidth = getSelectedWidth(item);

                <article
                  class="rounded-xl border p-3.5 transition-all"
                  [class.border-[#181614]]="isWorn"
                  [class.bg-white]="isWorn"
                  [class.shadow-sm]="isWorn"
                  [class.border-[#181614]/10]="!isWorn"
                  [class.bg-white/80]="!isWorn"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8E6C34]">
                        {{ slotLabel(item.garment.garmentSlot) }} · {{ item.vendor.name }}
                      </p>
                      <h3 class="mt-0.5 text-sm font-semibold text-[#181614]">
                        {{ item.product.name }}
                      </h3>
                    </div>
                    <p class="text-sm font-semibold text-[#181614] whitespace-nowrap shrink-0">
                      {{ prefs.formatPrice(item.product.price) }}
                    </p>
                  </div>

                  <p class="mt-1 text-[11px] leading-relaxed text-[#6F665B]">
                    {{ item.product.materials }}
                  </p>

                  <!-- Color / Material Swatches -->
                  <div class="mt-3 flex flex-wrap items-center gap-2">
                    @for (variant of item.product.variants; track variant.id) {
                      @let vActive = activeVariantId === variant.id;
                      <button
                        type="button"
                        (click)="onSelectGarmentVariant(item, variant.id)"
                        [attr.aria-label]="'Select color ' + variant.name"
                        [attr.aria-pressed]="vActive"
                        [attr.title]="variant.name"
                        class="flex h-6 w-6 items-center justify-center rounded-full border transition-transform"
                        [class.border-[#181614]]="vActive"
                        [class.scale-110]="vActive"
                        [class.ring-2]="vActive"
                        [class.ring-[#B08948]/50]="vActive"
                        [class.border-black/15]="!vActive"
                      >
                        <span
                          class="h-4 w-4 rounded-full"
                          [style.backgroundColor]="variant.swatchHex"
                        ></span>
                      </button>
                    }
                    <span class="text-[11px] text-[#5C544B]">
                      {{ getVariantName(item, activeVariantId) }}
                    </span>
                  </div>

                  <!-- Size Selector (Apparel vs Footwear EU/UK/US + Width) -->
                  <div class="mt-3 space-y-2">
                    @if (item.garment.garmentSlot === 'footwear') {
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6F665B]">
                          Shoe Size
                        </span>
                        <div class="inline-flex rounded-lg border border-[#181614]/12 bg-[#F4EFE7] p-0.5 text-[10px] font-semibold">
                          @for (sys of shoeSystems; track sys) {
                            <button
                              type="button"
                              (click)="tryOn.setShoeSizeSystem(sys)"
                              class="rounded-md px-1.5 py-0.5 transition-colors"
                              [class.bg-[#181614]]="tryOn.shoeSizeSystem() === sys"
                              [class.text-white]="tryOn.shoeSizeSystem() === sys"
                              [class.text-[#5C544B]]="tryOn.shoeSizeSystem() !== sys"
                            >
                              {{ sys }}
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <div class="flex flex-wrap gap-1">
                      @for (sz of item.garment.availableSizes; track sz) {
                        @let szActive = activeSize === sz;
                        <button
                          type="button"
                          (click)="onSelectGarmentSize(item, sz)"
                          class="rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                          [class.border-[#181614]]="szActive"
                          [class.bg-[#181614]]="szActive"
                          [class.text-white]="szActive"
                          [class.border-[#181614]/12]="!szActive"
                          [class.bg-[#FAF7F2]]="!szActive"
                          [class.text-[#4B443D]]="!szActive"
                        >
                          {{
                            item.garment.garmentSlot === 'footwear'
                              ? formatShoeSize(sz, tryOn.shoeSizeSystem())
                              : sz
                          }}
                        </button>
                      }
                    </div>

                    @if (item.garment.garmentSlot === 'footwear') {
                      <div class="flex items-center gap-1.5 pt-0.5">
                        <span class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6F665B]">
                          Width
                        </span>
                        @for (w of shoeWidths; track w) {
                          <button
                            type="button"
                            (click)="onSelectGarmentWidth(item, w)"
                            class="rounded-lg border px-2 py-0.5 text-[10px] font-medium capitalize transition-colors"
                            [class.border-[#181614]]="activeWidth === w"
                            [class.bg-[#181614]]="activeWidth === w"
                            [class.text-white]="activeWidth === w"
                            [class.border-[#181614]/12]="activeWidth !== w"
                            [class.bg-white]="activeWidth !== w"
                            [class.text-[#5C544B]]="activeWidth !== w"
                          >
                            {{ w }}
                          </button>
                        }
                      </div>
                    }
                  </div>

                  <!-- Actions -->
                  <div class="mt-3.5 flex items-center gap-2">
                    @if (isWorn) {
                      <button
                        type="button"
                        (click)="tryOn.removeSlot(item.garment.garmentSlot)"
                        class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#181614] bg-white px-3 py-2 text-xs font-semibold text-[#181614] transition-colors hover:bg-[#F4EFE7] whitespace-nowrap shrink-0"
                      >
                        <mat-icon class="!h-4 !w-4 !text-[15px]">remove_circle_outline</mat-icon>
                        <span>{{ prefs.t('removeFromModel') }}</span>
                      </button>
                    } @else {
                      <button
                        type="button"
                        (click)="onWearGarment(item)"
                        class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#181614] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#312C27] whitespace-nowrap shrink-0"
                      >
                        <mat-icon class="!h-4 !w-4 !text-[15px]">checkroom</mat-icon>
                        <span>{{ prefs.t('wearOnModel') }}</span>
                      </button>
                    }

                    <button
                      type="button"
                      (click)="onAddSingleToCart(item)"
                      class="inline-flex items-center justify-center gap-1 rounded-xl border border-[#181614]/15 bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#181614] transition-colors hover:border-[#181614] whitespace-nowrap shrink-0"
                      [attr.aria-label]="'Add ' + item.product.name + ' to shopping bag'"
                    >
                      <mat-icon class="!h-4 !w-4 !text-[15px]">shopping_bag</mat-icon>
                      <span>{{ prefs.t('addToBag') }}</span>
                    </button>
                  </div>
                </article>
              }
            </div>
          } @else {
            <!-- OUTFIT BUILDER TAB -->
            <div class="flex flex-1 flex-col justify-between overflow-y-auto p-3.5 lg:max-h-[calc(100vh-225px)]">
              <div class="space-y-4">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8E6C34]">
                      Active Ensemble on {{ tryOn.selectedAvatar().name }}
                    </p>
                    <p class="text-xs text-[#6F665B]">
                      {{ tryOn.wornCount() }} pieces styled ·
                      {{ prefs.formatPrice(tryOn.outfitTotalUsd()) }}
                    </p>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      (click)="tryOn.applyDefaultRunwayLook()"
                      class="rounded-lg border border-[#181614]/12 bg-white px-2.5 py-1 text-[11px] font-medium text-[#181614] hover:border-[#181614]"
                    >
                      Runway Preset
                    </button>
                    @if (tryOn.wornCount() > 0) {
                      <button
                        type="button"
                        (click)="tryOn.clearOutfit()"
                        class="rounded-lg border border-[#181614]/12 bg-white px-2.5 py-1 text-[11px] font-medium text-[#6F665B] hover:text-[#181614]"
                      >
                        Clear
                      </button>
                    }
                  </div>
                </div>

                @if (tryOn.hydratedWornSlots().length > 0) {
                  <div class="space-y-2">
                    @for (slotItem of tryOn.hydratedWornSlots(); track slotItem.slot) {
                      <div class="flex items-center justify-between gap-2.5 rounded-xl border border-[#181614]/10 bg-white p-3">
                        <div class="min-w-0">
                          <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E6C34]">
                            {{ slotLabel(slotItem.slot) }} · {{ slotItem.vendor.name }}
                          </p>
                          <p class="truncate text-xs font-semibold text-[#181614]">
                            {{ slotItem.product.name }}
                          </p>
                          <p class="mt-0.5 text-[11px] text-[#6F665B]">
                            {{ slotItem.variant.name }} · {{ slotItem.entry.size }} ·
                            {{ prefs.formatPrice(slotItem.unitPrice) }}
                          </p>
                        </div>
                        <button
                          type="button"
                          (click)="tryOn.removeSlot(slotItem.slot)"
                          [attr.aria-label]="'Remove ' + slotItem.product.name"
                          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#181614]/10 text-[#6F665B] hover:border-[#181614] hover:text-[#181614]"
                        >
                          <mat-icon class="!h-4 !w-4 !text-[16px]">close</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                } @else {
                  <div class="rounded-xl border border-dashed border-[#181614]/20 bg-white/60 p-5 text-center">
                    <p class="text-xs font-medium text-[#181614]">No garments worn yet</p>
                    <p class="mt-1 text-[11px] text-[#6F665B]">
                      Pick pieces from the Wardrobe tab or load the Runway Preset.
                    </p>
                  </div>
                }

                <!-- Save Look Locally -->
                <div class="rounded-xl border border-[#181614]/10 bg-white p-3.5">
                  <label
                    for="save-look-name"
                    class="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6F665B]"
                  >
                    Save Current Look Locally
                  </label>
                  <div class="mt-2 flex gap-2">
                    <input
                      id="save-look-name"
                      type="text"
                      [formControl]="lookNameControl"
                      placeholder="e.g. Addis Evening Tailoring"
                      class="min-w-0 flex-1 rounded-xl border border-[#181614]/15 bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#181614] placeholder:text-[#8E8478] focus:border-[#181614] focus:outline-none"
                    />
                    <button
                      type="button"
                      [disabled]="tryOn.wornCount() === 0"
                      (click)="onSaveLook()"
                      class="inline-flex items-center gap-1 rounded-xl bg-[#181614] px-3 py-1.5 text-xs font-semibold text-white transition-opacity disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!h-4 !w-4 !text-[15px]">bookmark_add</mat-icon>
                      <span>{{ prefs.t('saveLook') }}</span>
                    </button>
                  </div>
                </div>

                <!-- Saved Looks List -->
                @if (tryOn.savedLooks().length > 0) {
                  <div class="space-y-2">
                    <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6F665B]">
                      Saved Looks ({{ tryOn.savedLooks().length }})
                    </p>
                    @for (look of tryOn.savedLooks(); track look.id) {
                      <div class="flex items-center justify-between gap-2 rounded-xl border border-[#181614]/10 bg-white px-3 py-2">
                        <div class="min-w-0">
                          <p class="truncate text-xs font-semibold text-[#181614]">{{ look.name }}</p>
                          <p class="text-[10px] text-[#6F665B]">Saved {{ look.savedAt }}</p>
                        </div>
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            (click)="tryOn.applySavedLook(look.id)"
                            class="rounded-lg border border-[#181614]/15 px-2.5 py-1 text-[11px] font-semibold text-[#181614] hover:bg-[#181614] hover:text-white"
                          >
                            Wear
                          </button>
                          <button
                            type="button"
                            (click)="tryOn.deleteSavedLook(look.id)"
                            aria-label="Delete saved look"
                            class="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6F665B] hover:bg-[#F4EFE7] hover:text-[#181614]"
                          >
                            <mat-icon class="!h-3.5 !w-3.5 !text-[15px]">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Add Entire Outfit CTA -->
              <div class="mt-4 border-t border-[#181614]/10 pt-3.5">
                @if (bagFeedback()) {
                  <p class="mb-2 text-center text-xs font-medium text-emerald-800">
                    {{ bagFeedback() }}
                  </p>
                }
                <button
                  type="button"
                  [disabled]="tryOn.wornCount() === 0"
                  (click)="onAddEntireOutfit()"
                  class="flex w-full items-center justify-center gap-2 rounded-xl bg-[#181614] px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#312C27] disabled:opacity-40"
                >
                  <mat-icon class="!h-4 !w-4 !text-[16px]">shopping_bag</mat-icon>
                  <span>
                    {{ prefs.t('addEntireOutfit') }} · {{ prefs.formatPrice(tryOn.outfitTotalUsd()) }}
                  </span>
                </button>
              </div>
            </div>
          }
        </aside>
      </div>
    </div>

    <app-size-guide-modal
      [open]="sizeGuideOpen()"
      [initialTab]="sizeGuideTab()"
      (closed)="sizeGuideOpen.set(false)"
    />
  `,
})
export class TryOnStudioPage implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetLoader = inject(AssetLoader);

  protected readonly tryOn = inject(TryOnStore);
  protected readonly state = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);

  private readonly canvasContainer = viewChild<ElementRef<HTMLElement>>('canvasContainer');
  private readonly stageHost = viewChild<ElementRef<HTMLElement>>('stageHost');

  protected readonly slotFilters = SLOT_FILTERS;
  protected readonly poseOptions = POSE_OPTIONS;
  protected readonly qualityOptions: readonly QualityProfile[] = [
    'high',
    'balanced',
    'lite',
  ];
  protected readonly shoeSystems: readonly ShoeSizeSystem[] = ['EU', 'UK', 'US'];
  protected readonly shoeWidths: readonly ShoeWidth[] = ['narrow', 'standard', 'wide'];

  protected readonly mobileTab = signal<'stage' | 'models' | 'wardrobe'>('stage');
  protected readonly rightPanelTab = signal<'wardrobe' | 'outfit'>('wardrobe');
  protected readonly force2DFallback = signal<boolean>(false);
  protected readonly webglSupported = signal<boolean>(true);
  protected readonly webglUnavailableReason = signal<string | null>(null);
  protected readonly assetErrorMessage = signal<string | null>(null);
  protected readonly isFullscreen = signal<boolean>(false);
  protected readonly sizeGuideOpen = signal<boolean>(false);
  protected readonly sizeGuideTab = signal<'apparel' | 'footwear'>('apparel');
  protected readonly bagFeedback = signal<string | null>(null);
  protected readonly nonWearableNotice = signal<DeepLinkResult | null>(null);
  protected readonly telemetry = signal<TryOnEngineTelemetry>({
    avatarReady: false,
    loadingSlots: 0,
    triangles: 0,
    drawCalls: 0,
    webglContextLost: false,
  });

  protected readonly lookNameControl = new FormControl<string>('', { nonNullable: true });
  protected readonly fitPreferences: readonly { id: FitPreference; labelKey: TranslationKey }[] = [
    { id: 'tailored', labelKey: 'tailoredFit' },
    { id: 'regular', labelKey: 'regularFit' },
    { id: 'relaxed', labelKey: 'relaxedFit' },
  ];
  protected readonly measurementsForm = new FormGroup({
    heightCm: new FormControl<number>(this.tryOn.bodyMeasurements().heightCm, { nonNullable: true }),
    chestCm: new FormControl<number>(this.tryOn.bodyMeasurements().chestCm, { nonNullable: true }),
    waistCm: new FormControl<number>(this.tryOn.bodyMeasurements().waistCm, { nonNullable: true }),
    hipCm: new FormControl<number>(this.tryOn.bodyMeasurements().hipCm, { nonNullable: true }),
    footLengthCm: new FormControl<number>(this.tryOn.bodyMeasurements().footLengthCm, {
      nonNullable: true,
    }),
  });

  // Local per-garment draft selections before clicking "Wear on Model"
  private readonly draftVariants = signal<Record<string, string>>({});
  private readonly draftSizes = signal<Record<string, string>>({});
  private readonly draftWidths = signal<Record<string, ShoeWidth>>({});

  protected readonly show2DView = computed<boolean>(
    () => this.force2DFallback() || !this.webglSupported(),
  );

  protected readonly activePresetList = computed<readonly PresetOption[]>(() =>
    this.tryOn.footwearFocusMode() ? FOOTWEAR_PRESETS : FULL_BODY_PRESETS,
  );

  private readonly renderSpecs = computed<WornGarmentRenderSpec[]>(() =>
    this.tryOn.hydratedWornSlots().map((item) => ({
      slot: item.slot,
      garment: item.garment,
      tintHex: item.variant.threeTintHex || item.variant.swatchHex,
      isDefaultVariant: item.entry.variantId === item.garment.defaultVariantId,
      size: item.entry.size,
      shoeWidth: item.entry.shoeWidth,
    })),
  );

  private engine: TryOnStudioEngine | null = null;
  private isDestroyed = false;
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('productSlug');
      if (slug) {
        const res = this.tryOn.openWithProductSlug(slug);
        if (res.matched && !res.isWearable) {
          this.nonWearableNotice.set(res);
        } else {
          this.nonWearableNotice.set(null);
        }
      } else {
        this.nonWearableNotice.set(null);
      }
    });

    // Reactively sync selected avatar into 3D engine
    effect(() => {
      const avatar = this.tryOn.selectedAvatar();
      untracked(() => {
        if (this.engine) {
          void this.engine.setAvatar(avatar);
        }
      });
    });

    // Reactively sync worn outfit specs (garments, variants, sizes, footwear widths) into 3D engine
    effect(() => {
      const specs = this.renderSpecs();
      untracked(() => {
        if (this.engine) {
          this.engine.syncOutfit(specs);
        }
      });
    });

    // Sync measurements form values into TryOnStore
    this.measurementsForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        this.tryOn.updateBodyMeasurements({
          heightCm: Number(val.heightCm),
          chestCm: Number(val.chestCm),
          waistCm: Number(val.waistCm),
          hipCm: Number(val.hipCm),
          footLengthCm: Number(val.footLengthCm),
        });
      });

    // Reactively sync camera preset (kept separate from autoRotate so toggling play/pause never snaps camera back)
    effect(() => {
      const preset = this.tryOn.activeViewPreset();
      untracked(() => {
        if (this.engine) {
          this.engine.setViewPreset(preset);
        }
      });
    });

    // Reactively sync auto-rotation independently of view preset
    effect(() => {
      const auto = this.tryOn.autoRotate();
      untracked(() => {
        if (this.engine) {
          this.engine.setAutoRotate(auto);
        }
      });
    });

    // Reactively sync user body measurements for visual proportion ease calibration
    effect(() => {
      const measurements = this.tryOn.bodyMeasurements();
      untracked(() => {
        if (this.engine) {
          this.engine.setBodyMeasurements(measurements);
        }
      });
    });

    // Reactively sync studio pose mode ('editorial', 'walk', 'turn', 'neutral')
    effect(() => {
      const pose = this.tryOn.activePose();
      untracked(() => {
        if (this.engine) {
          this.engine.setPoseMode(pose);
        }
      });
    });

    // Reactively sync quality profile
    effect(() => {
      const quality = this.state.qualityProfile();
      untracked(() => {
        if (this.engine) {
          this.engine.setQualityProfile(quality);
        }
      });
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    void this.initEngine();
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    this.teardownEngine();
  }

  private async initEngine(): Promise<void> {
    if (this.isDestroyed || this.show2DView()) return;
    const container = this.canvasContainer()?.nativeElement;
    if (!container) return;

    const [{ detectWebGLSupport }, { TryOnStudioEngine }] = await Promise.all([
      import('../showroom/three/render-quality'),
      import('../showroom/three/tryon-studio-engine'),
    ]);

    if (this.isDestroyed) return;

    const support = detectWebGLSupport();
    if (!support.supported) {
      this.webglSupported.set(false);
      this.webglUnavailableReason.set(
        'WebGL is unavailable on this browser — displaying 2D Studio Lookbook fallback.',
      );
      return;
    }

    this.teardownEngine();

    try {
      this.engine = new TryOnStudioEngine(
        container,
        this.assetLoader,
        this.state.qualityProfile(),
        {
          onTelemetry: (t) => this.telemetry.set(t),
          onAssetError: (msg) => this.assetErrorMessage.set(msg),
          onWebGLContextLost: () =>
            this.assetErrorMessage.set('WebGL context lost — click Restore 3D.'),
          onWebGLContextRestored: () => this.assetErrorMessage.set(null),
        },
        support.isSoftwareGl,
      );
    } catch {
      this.webglSupported.set(false);
      this.webglUnavailableReason.set(
        'Could not initialize 3D WebGL renderer — displaying 2D Studio Lookbook fallback.',
      );
      return;
    }

    if (isPlatformBrowser(this.platformId)) {
      (
        window as unknown as { __gebeyaTryOnDebug?: () => unknown }
      ).__gebeyaTryOnDebug = () => this.engine?.getDebugSnapshot() ?? null;
    }

    this.engine.setBodyMeasurements(this.tryOn.bodyMeasurements());
    this.engine.setPoseMode(this.tryOn.activePose());
    this.engine.setViewPreset(this.tryOn.activeViewPreset());
    this.engine.setAutoRotate(this.tryOn.autoRotate());
    await this.engine.setAvatar(this.tryOn.selectedAvatar());
    if (!this.isDestroyed && this.engine) {
      this.engine.syncOutfit(this.renderSpecs());
    }
  }

  private teardownEngine(): void {
    if (isPlatformBrowser(this.platformId)) {
      delete (window as unknown as { __gebeyaTryOnDebug?: () => unknown }).__gebeyaTryOnDebug;
    }
    if (this.engine) {
      this.engine.dispose();
      this.engine = null;
    }
  }

  protected onSelectAvatar(avatarId: string): void {
    this.assetErrorMessage.set(null);
    this.tryOn.selectAvatar(avatarId);
  }

  protected selectQuality(profile: QualityProfile): void {
    this.state.setQualityProfile(profile);
  }

  protected selectViewPreset(preset: TryOnViewPreset): void {
    this.tryOn.setViewPreset(preset);
    this.engine?.setViewPreset(preset);
  }

  protected selectPoseMode(pose: TryOnPoseMode): void {
    this.tryOn.setPoseMode(pose);
    this.engine?.setPoseMode(pose);
  }

  protected zoneLabel(zone: ZoneFitItem['zone']): string {
    return this.prefs.t(ZONE_LABEL_KEYS[zone]);
  }

  protected fitStatusLabel(status: FitZoneStatus): string {
    return this.prefs.t(FIT_STATUS_KEYS[status]);
  }

  protected setFootwearFocus(enabled: boolean): void {
    this.tryOn.setFootwearFocusMode(enabled);
  }

  protected toggleAutoRotate(): void {
    this.tryOn.toggleAutoRotate();
    this.engine?.setAutoRotate(this.tryOn.autoRotate());
  }

  protected zoom(factor: number): void {
    this.engine?.zoomBy(factor);
  }

  protected resetCamera(): void {
    const preset: TryOnViewPreset = this.tryOn.footwearFocusMode() ? 'shoeFront' : 'front';
    this.tryOn.setViewPreset(preset);
    this.engine?.resetView(this.tryOn.footwearFocusMode());
  }

  protected toggleFallback2D(): void {
    const next = !this.force2DFallback();
    this.force2DFallback.set(next);
    if (next) {
      this.teardownEngine();
    } else {
      setTimeout(() => void this.initEngine(), 0);
    }
  }

  protected retryWebGL(): void {
    this.webglSupported.set(true);
    this.force2DFallback.set(false);
    this.assetErrorMessage.set(null);
    setTimeout(() => void this.initEngine(), 0);
  }

  protected toggleFullscreen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = this.stageHost()?.nativeElement;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {
        this.onFullscreenChange();
      });
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {
        this.onFullscreenChange();
      });
    }
  }

  protected onFullscreenChange(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const el = this.stageHost()?.nativeElement;
    const active = Boolean(el && document.fullscreenElement === el);
    this.isFullscreen.set(active);
    this.engine?.handleResize();
  }

  protected setFitPreference(pref: FitPreference): void {
    this.tryOn.updateBodyMeasurements({ fitPreference: pref });
  }

  protected onApplyRecommendedFit(): void {
    const rec = this.tryOn.applyRecommendedSizesToOutfit();
    this.showFeedback(
      `${this.prefs.t('recommendedFit')}: ${rec.apparelSize} · ${rec.recommendedAvatarName}`,
    );
  }

  protected onResetMeasurements(): void {
    this.tryOn.resetBodyMeasurements();
    const m = this.tryOn.bodyMeasurements();
    this.measurementsForm.setValue(
      {
        heightCm: m.heightCm,
        chestCm: m.chestCm,
        waistCm: m.waistCm,
        hipCm: m.hipCm,
        footLengthCm: m.footLengthCm,
      },
      { emitEvent: false },
    );
  }

  protected openSizeGuide(tab: 'apparel' | 'footwear'): void {
    this.sizeGuideTab.set(tab);
    this.sizeGuideOpen.set(true);
  }

  protected slotLabel(slot: GarmentSlot): string {
    return this.prefs.t(SLOT_LABEL_KEYS[slot] ?? 'allPieces');
  }

  protected formatShoeSize(euLabel: string, system: ShoeSizeSystem): string {
    return formatShoeSizeLabel(euLabel, system);
  }

  protected getSelectedVariantId(item: HydratedWearable): string {
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id) return worn.variantId;
    return this.draftVariants()[item.garment.id] ?? item.garment.defaultVariantId;
  }

  protected getSelectedSize(item: HydratedWearable): string {
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id) return worn.size;
    return this.draftSizes()[item.garment.id] ?? item.garment.defaultSize;
  }

  protected getSelectedWidth(item: HydratedWearable): ShoeWidth {
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id && worn.shoeWidth) return worn.shoeWidth;
    return this.draftWidths()[item.garment.id] ?? 'standard';
  }

  protected getVariantName(item: HydratedWearable, variantId: string): string {
    return (
      item.product.variants.find((v) => v.id === variantId)?.name ??
      item.product.variants[0]?.name ??
      ''
    );
  }

  protected onSelectGarmentVariant(item: HydratedWearable, variantId: string): void {
    this.draftVariants.update((m) => ({ ...m, [item.garment.id]: variantId }));
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id) {
      this.tryOn.setSlotVariant(item.garment.garmentSlot, variantId);
    }
  }

  protected onSelectGarmentSize(item: HydratedWearable, size: string): void {
    this.draftSizes.update((m) => ({ ...m, [item.garment.id]: size }));
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id) {
      this.tryOn.setSlotSize(item.garment.garmentSlot, size);
    }
  }

  protected onSelectGarmentWidth(item: HydratedWearable, width: ShoeWidth): void {
    this.draftWidths.update((m) => ({ ...m, [item.garment.id]: width }));
    const worn = this.tryOn.wornGarments()[item.garment.garmentSlot];
    if (worn?.garmentId === item.garment.id) {
      this.tryOn.setSlotWidth(item.garment.garmentSlot, width);
    }
  }

  protected onWearGarment(item: HydratedWearable): void {
    this.assetErrorMessage.set(null);
    this.tryOn.wearGarment(item.garment.id, {
      variantId: this.getSelectedVariantId(item),
      size: this.getSelectedSize(item),
      shoeWidth: item.garment.garmentSlot === 'footwear' ? this.getSelectedWidth(item) : undefined,
    });
    if (item.garment.supportsFootwearFocus) {
      this.tryOn.setFootwearFocusMode(true);
    }
  }

  protected onAddSingleToCart(item: HydratedWearable): void {
    const ok = this.tryOn.addGarmentToCart(
      item.garment.id,
      this.getSelectedVariantId(item),
      this.getSelectedSize(item),
      item.garment.garmentSlot === 'footwear' ? this.getSelectedWidth(item) : undefined,
    );
    if (ok) {
      this.showFeedback(`Added ${item.product.name} to your bag.`);
      this.state.openCart();
    }
  }

  protected onAddEntireOutfit(): void {
    const count = this.tryOn.addEntireOutfitToCart();
    if (count > 0) {
      this.showFeedback(`Added ${count} styled pieces to your bag.`);
      this.state.openCart();
    }
  }

  protected onSaveLook(): void {
    const look = this.tryOn.saveCurrentLook(this.lookNameControl.value);
    if (look) {
      this.lookNameControl.setValue('');
      this.showFeedback(`Saved "${look.name}" locally.`);
    }
  }

  private showFeedback(message: string): void {
    this.bagFeedback.set(message);
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => this.bagFeedback.set(null), 3200);
  }
}
