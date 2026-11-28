import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FocusTrapDirective } from '../directives/focus-trap';
import {
  ModelPhotoAngle,
  Product,
  ProductModelPhotoSet,
  ProductVariant,
} from '../models/marketplace';
import {
  buildGalleryMediaItems,
  GalleryMediaItem,
  getAvailablePhotoAngles,
} from '../models/try-on';
import { PreferencesService } from '../services/preferences';
import { PhotoSequence360 } from './photo-sequence-360';

const ZOOM_STEPS = [1, 1.75, 2.5, 3.5] as const;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const WHEEL_ZOOM_STEP = 0.25;
const SWIPE_THRESHOLD_PX = 48;

@Component({
  selector: 'app-model-photo-gallery',
  imports: [MatIconModule, FocusTrapDirective, PhotoSequence360],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  template: `
    <section
      class="overflow-hidden rounded-2xl border border-[#171513]/12 bg-[#FAF8F5]"
      aria-label="Product model photography gallery"
      data-testid="model-photo-gallery"
      tabindex="-1"
      (keydown)="onGalleryKeydown($event)"
    >
      <!-- Top Editorial Toolbar: Angles / Media Modes + Zoom & Lightbox Controls -->
      <div
        class="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#171513]/10 bg-[#FAF8F5] px-4 py-3 sm:px-5"
      >
        <!-- Primary Viewing Modes -->
        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Model viewing angles and media"
        >
          <button
            type="button"
            (click)="selectAngle('front')"
            [attr.aria-pressed]="activeMedia()?.kind === 'front'"
            data-testid="angle-front-btn"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="activeMedia()?.kind === 'front'"
            [class.text-[#FAF8F5]]="activeMedia()?.kind === 'front'"
            [class.border-[#171513]]="activeMedia()?.kind === 'front'"
            [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'front'"
            [class.text-[#524C44]]="activeMedia()?.kind !== 'front'"
            [class.border-[#171513]/14]="activeMedia()?.kind !== 'front'"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
              photo_camera_front
            </mat-icon>
            <span>{{ prefs.t('frontView') }}</span>
          </button>

          <button
            type="button"
            (click)="selectAngle('back')"
            [disabled]="!hasBackPhoto()"
            [attr.aria-pressed]="activeMedia()?.kind === 'back'"
            [title]="
              hasBackPhoto()
                ? 'View back model photograph from this shoot'
                : 'Back model photograph unavailable for this variant'
            "
            data-testid="angle-back-btn"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors"
            [class.cursor-pointer]="hasBackPhoto()"
            [class.cursor-not-allowed]="!hasBackPhoto()"
            [class.opacity-45]="!hasBackPhoto()"
            [class.bg-[#171513]]="activeMedia()?.kind === 'back'"
            [class.text-[#FAF8F5]]="activeMedia()?.kind === 'back'"
            [class.border-[#171513]]="activeMedia()?.kind === 'back'"
            [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'back'"
            [class.text-[#524C44]]="activeMedia()?.kind !== 'back'"
            [class.border-[#171513]/14]="activeMedia()?.kind !== 'back'"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
              flip_camera_android
            </mat-icon>
            <span>{{ prefs.t('backView') }}</span>
          </button>

          @if (hasSidePhoto()) {
            <button
              type="button"
              (click)="selectAngle('side')"
              [attr.aria-pressed]="activeMedia()?.kind === 'side'"
              data-testid="angle-side-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="activeMedia()?.kind === 'side'"
              [class.text-[#FAF8F5]]="activeMedia()?.kind === 'side'"
              [class.border-[#171513]]="activeMedia()?.kind === 'side'"
              [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'side'"
              [class.text-[#524C44]]="activeMedia()?.kind !== 'side'"
              [class.border-[#171513]/14]="activeMedia()?.kind !== 'side'"
            >
              <span>{{ prefs.t('sideView') }}</span>
            </button>
          }

          @if (hasDetailPhoto()) {
            <button
              type="button"
              (click)="selectAngle('detail')"
              [attr.aria-pressed]="activeMedia()?.kind === 'detail'"
              data-testid="angle-detail-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="activeMedia()?.kind === 'detail'"
              [class.text-[#FAF8F5]]="activeMedia()?.kind === 'detail'"
              [class.border-[#171513]]="activeMedia()?.kind === 'detail'"
              [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'detail'"
              [class.text-[#524C44]]="activeMedia()?.kind !== 'detail'"
              [class.border-[#171513]/14]="activeMedia()?.kind !== 'detail'"
            >
              <span>{{ prefs.t('detailView') }}</span>
            </button>
          }

          @if (hasVideoMedia()) {
            <button
              type="button"
              (click)="selectMediaById('media-video')"
              [attr.aria-pressed]="activeMedia()?.kind === 'video'"
              data-testid="media-video-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="activeMedia()?.kind === 'video'"
              [class.text-[#FAF8F5]]="activeMedia()?.kind === 'video'"
              [class.border-[#171513]]="activeMedia()?.kind === 'video'"
              [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'video'"
              [class.text-[#524C44]]="activeMedia()?.kind !== 'video'"
              [class.border-[#171513]/14]="activeMedia()?.kind !== 'video'"
            >
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">play_circle</mat-icon>
              <span>{{ prefs.t('videoView') }}</span>
            </button>
          }

          @if (hasTurntable360()) {
            <button
              type="button"
              (click)="selectMediaById('media-360')"
              [attr.aria-pressed]="activeMedia()?.kind === 'turntable360'"
              data-testid="media-360-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="activeMedia()?.kind === 'turntable360'"
              [class.text-[#FAF8F5]]="activeMedia()?.kind === 'turntable360'"
              [class.border-[#171513]]="activeMedia()?.kind === 'turntable360'"
              [class.bg-[#F4F1EC]]="activeMedia()?.kind !== 'turntable360'"
              [class.text-[#524C44]]="activeMedia()?.kind !== 'turntable360'"
              [class.border-[#171513]/14]="activeMedia()?.kind !== 'turntable360'"
            >
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">360</mat-icon>
              <span>{{ prefs.t('sequence360View') }}</span>
            </button>
          }
        </div>

        <!-- Zoom & Fullscreen Controls -->
        <div
          class="flex items-center gap-1"
          role="group"
          aria-label="Gallery zoom and fullscreen controls"
        >
          @if (isStillImageMode()) {
            <button
              type="button"
              (click)="zoomOut()"
              [disabled]="zoomScale() <= minZoom"
              aria-label="Zoom out photograph"
              data-testid="zoom-out-btn"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171513]/14 bg-[#F4F1EC] text-[#171513] transition-colors hover:border-[#B08948] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">zoom_out</mat-icon>
            </button>

            <span
              class="min-w-[46px] text-center tabular-nums text-[11px] font-semibold text-[#524C44]"
              data-testid="zoom-level-readout"
            >
              {{ zoomPercent() }}%
            </span>

            <button
              type="button"
              (click)="zoomIn()"
              [disabled]="zoomScale() >= maxZoom"
              aria-label="Zoom in photograph"
              data-testid="zoom-in-btn"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171513]/14 bg-[#F4F1EC] text-[#171513] transition-colors hover:border-[#B08948] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">zoom_in</mat-icon>
            </button>

            @if (zoomScale() > minZoom) {
              <button
                type="button"
                (click)="resetZoom()"
                data-testid="zoom-reset-btn"
                class="ml-0.5 inline-flex h-8 items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/14 bg-white px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#524C44] hover:border-[#171513] hover:text-[#171513] cursor-pointer"
              >
                <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">restart_alt</mat-icon>
                <span>{{ prefs.t('resetView') }}</span>
              </button>
            }
          }

          <button
            type="button"
            (click)="openFullscreen()"
            [attr.aria-label]="prefs.t('fullscreenView')"
            [title]="prefs.t('fullscreenView') + ' (F)'"
            data-testid="fullscreen-open-btn"
            class="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171513]/14 bg-[#F4F1EC] text-[#171513] transition-colors hover:border-[#B08948] cursor-pointer"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">fullscreen</mat-icon>
          </button>
        </div>
      </div>

      <!-- Editorial Split Stage: Vertical Thumbnail Rail (sm+) + Main Portrait Viewport -->
      <div class="flex flex-col sm:flex-row bg-[#EDE8DF]">
        @if (mediaItems().length > 1) {
          <nav
            aria-label="Product photography thumbnails"
            data-testid="gallery-thumbnail-rail"
            class="order-2 flex gap-2 overflow-x-auto border-t border-[#171513]/10 bg-[#FAF8F5] p-3 sm:order-1 sm:w-[88px] sm:shrink-0 sm:flex-col sm:overflow-y-auto sm:overflow-x-hidden sm:border-t-0 sm:border-r sm:max-h-[640px]"
          >
            @for (item of mediaItems(); track item.id) {
              @let isSelected = activeMediaId() === item.id;
              <button
                type="button"
                (click)="selectMediaById(item.id)"
                [attr.aria-pressed]="isSelected"
                [attr.aria-label]="'View ' + item.label"
                [attr.data-testid]="'gallery-thumb-' + item.id"
                class="group relative flex flex-col items-center gap-1 rounded-xl border p-1 transition-all shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B08948]"
                [class.border-[#171513]]="isSelected"
                [class.bg-[#F4F1EC]]="isSelected"
                [class.border-[#171513]/12]="!isSelected"
                [class.bg-white]="!isSelected"
                [class.hover:border-[#B08948]]="!isSelected"
              >
                <div class="relative h-16 w-12 overflow-hidden rounded-lg bg-[#EDE8DF] sm:h-[74px] sm:w-[58px]">
                  <img
                    [src]="item.thumbnailUrl"
                    [alt]="item.alt"
                    referrerpolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    class="h-full w-full object-cover"
                  />
                  @if (item.kind === 'video') {
                    <span
                      class="absolute inset-0 flex items-center justify-center bg-[#171513]/35 text-white"
                      aria-hidden="true"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">
                        play_circle
                      </mat-icon>
                    </span>
                  } @else if (item.kind === 'turntable360') {
                    <span
                      class="absolute inset-x-0 bottom-0 flex items-center justify-center bg-[#171513]/75 py-0.5 text-[9px] font-semibold text-[#FAF8F5]"
                      aria-hidden="true"
                    >
                      360°
                    </span>
                  }
                </div>
                <span class="max-w-[60px] truncate text-[10px] font-medium text-[#524C44]">
                  {{ item.label }}
                </span>
              </button>
            }
          </nav>
        }

        <!-- Main Editorial 4:5 Portrait Stage -->
        <div
          #stageContainer
          class="order-1 relative flex-1 aspect-[4/5] max-h-[640px] w-full overflow-hidden bg-[#EDE8DF] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B08948] sm:order-2"
          [class.cursor-zoom-in]="isStillImageMode() && zoomScale() === minZoom && !imageError() && !!activeImageUrl()"
          [class.cursor-grab]="isStillImageMode() && zoomScale() > minZoom && !isPanning()"
          [class.cursor-grabbing]="isStillImageMode() && zoomScale() > minZoom && isPanning()"
          [style.touchAction]="isStillImageMode() && zoomScale() > minZoom ? 'none' : 'pan-y'"
          (wheel)="onStageWheel($event)"
          (pointerdown)="onStagePointerDown($event)"
          (pointermove)="onStagePointerMove($event)"
          (pointerup)="onStagePointerUp($event)"
          (pointercancel)="onStagePointerUp($event)"
          (touchstart)="onStageTouchStart($event)"
          (touchmove)="onStageTouchMove($event)"
          (touchend)="onStageTouchEnd($event)"
          data-testid="photo-stage"
        >
          @if (manifestLoading()) {
            <div
              class="flex h-full w-full flex-col items-center justify-center gap-4 p-8"
              role="status"
              aria-live="polite"
              data-testid="photo-loading-state"
            >
              <div
                class="h-4/5 w-4/5 max-w-md rounded-2xl bg-[#E3DDD2] animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              ></div>
              <p class="text-xs font-medium tracking-[0.08em] text-[#524C44]">
                {{ prefs.t('loadingPhotograph') }}
              </p>
            </div>
          } @else if (activeMedia()?.kind === 'video' && activeMedia()?.video; as vid) {
            @if (videoError()) {
              <div
                class="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center"
                role="alert"
                data-testid="video-error-state"
              >
                <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px] text-[#8E6C34]">
                  videocam_off
                </mat-icon>
                <p class="max-w-sm text-xs leading-relaxed text-[#524C44]">
                  {{ prefs.t('videoLoadError') }}
                </p>
                <button
                  type="button"
                  (click)="retryVideo()"
                  class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">refresh</mat-icon>
                  <span>{{ prefs.t('retryPhoto') }}</span>
                </button>
              </div>
            } @else {
              <div
                class="flex h-full w-full items-center justify-center bg-[#181614]"
                data-testid="active-model-video-container"
              >
                <video
                  [src]="vid.url"
                  [poster]="vid.posterUrl"
                  [muted]="vid.mutedByDefault !== false"
                  [attr.aria-label]="vid.alt"
                  controls
                  playsinline
                  preload="metadata"
                  (error)="videoError.set(true)"
                  data-testid="active-model-video"
                  class="h-full w-full object-contain"
                >
                  @if (vid.captionsUrl) {
                    <track kind="captions" [src]="vid.captionsUrl" srclang="en" label="English" />
                  }
                </video>
              </div>
            }
          } @else if (activeMedia()?.kind === 'turntable360' && activeMedia()?.turntable360; as seq) {
            <app-photo-sequence-360
              [sequence]="seq"
              [reducedMotion]="prefersReducedMotion()"
            />
          } @else if (!activeImageUrl() || imageError()) {
            <div
              class="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center"
              role="alert"
              data-testid="photo-error-state"
            >
              <div
                class="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] text-[#8E6C34]"
              >
                <mat-icon class="!text-[26px] !w-[26px] !h-[26px] !leading-[26px]">
                  broken_image
                </mat-icon>
              </div>
              <div class="max-w-sm">
                <p class="font-display text-2xl font-medium text-[#171513]">
                  {{ product().name }}
                </p>
                @if (variant(); as v) {
                  <p class="mt-0.5 text-xs text-[#686259]">{{ v.name }}</p>
                }
                <p class="mt-2 text-xs leading-relaxed text-[#524C44]">
                  {{ prefs.t('photoLoadError') }}
                </p>
              </div>
              <button
                type="button"
                (click)="retryImageLoad($event)"
                data-testid="photo-retry-btn"
                class="mt-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#171513] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">refresh</mat-icon>
                <span>{{ prefs.t('retryPhoto') }}</span>
              </button>
            </div>
          } @else {
            @if (imageLoading()) {
              <div
                class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#EDE8DF]/90 p-8"
                role="status"
                aria-live="polite"
                data-testid="photo-image-loading"
              >
                <div
                  class="h-4/5 w-4/5 max-w-md rounded-2xl bg-[#E1DACD] animate-pulse motion-reduce:animate-none"
                  aria-hidden="true"
                ></div>
                <span class="text-xs font-medium text-[#524C44]">
                  {{ prefs.t('loadingPhotograph') }}
                </span>
              </div>
            }

            <img
              #studioImg
              [src]="resolvedImageSrc()"
              [attr.srcset]="activePhotoView()?.srcSet ?? null"
              [attr.sizes]="activePhotoView()?.sizes ?? '(min-width: 1024px) 56vw, 100vw'"
              [attr.width]="activePhotoView()?.width ?? null"
              [attr.height]="activePhotoView()?.height ?? null"
              [alt]="activeImageAlt()"
              referrerpolicy="no-referrer"
              draggable="false"
              decoding="async"
              fetchpriority="high"
              (load)="onImageLoaded()"
              (error)="onImageError()"
              data-testid="active-model-image"
              [attr.data-photo-source]="hasModelPhoto() ? 'model-photo' : 'product-fallback'"
              [attr.data-photo-angle]="activeMedia()?.angle ?? activeMedia()?.kind ?? 'front'"
              class="h-full w-full object-contain will-change-transform motion-reduce:transition-none"
              [class.transition-transform]="!isPanning()"
              [class.duration-200]="!isPanning()"
              [class.ease-out]="!isPanning()"
              [style.transform]="imageTransform()"
            />
          }

          <!-- Previous / Next Editorial Floating Navigation Arrows -->
          @if (mediaItems().length > 1 && isStillImageMode() && zoomScale() === minZoom) {
            <button
              type="button"
              (click)="stepMedia(-1, $event)"
              [attr.aria-label]="prefs.t('previousMedia')"
              data-testid="gallery-prev-btn"
              class="absolute left-3 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#171513]/14 bg-[#FAF8F5]/90 text-[#171513] shadow-xs transition-colors hover:border-[#171513] hover:bg-white cursor-pointer"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">chevron_left</mat-icon>
            </button>

            <button
              type="button"
              (click)="stepMedia(1, $event)"
              [attr.aria-label]="prefs.t('nextMedia')"
              data-testid="gallery-next-btn"
              class="absolute right-3 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#171513]/14 bg-[#FAF8F5]/90 text-[#171513] shadow-xs transition-colors hover:border-[#171513] hover:bg-white cursor-pointer"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">chevron_right</mat-icon>
            </button>
          }
        </div>
      </div>

      <!-- Studio Editorial Footer Metadata (Never Exposes Raw Internal photoSetId) -->
      <div class="border-t border-[#171513]/10 bg-[#FAF8F5] px-4 py-3.5 sm:px-5">
        @if (hasModelPhoto() && photoSet(); as set) {
          <div
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#524C44]"
            data-testid="model-photo-metadata"
          >
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span class="font-semibold text-[#171513]">
                {{ activeMedia()?.label }} · {{ variant()?.name }}
              </span>
              @if (set.modelHeightCm) {
                <span class="text-[#8A8277]" aria-hidden="true">·</span>
                <span class="tabular-nums" data-testid="model-height-info">
                  {{ prefs.t('modelHeightLabel') }}: {{ set.modelHeightCm }} cm
                </span>
              }
              @if (set.modelWearingSize) {
                <span class="text-[#8A8277]" aria-hidden="true">·</span>
                <span data-testid="model-wearing-size-info">
                  {{ prefs.t('modelWearingSizeLabel') }}: {{ set.modelWearingSize }}
                </span>
              }
              <span class="text-[#8A8277]" aria-hidden="true">·</span>
              <span class="text-[#686259]" data-testid="photo-provenance-label">
                {{ set.shootStudio || prefs.t('vendorApprovedPhoto') }}
              </span>
            </div>

            @if (mediaItems().length > 1) {
              <span
                class="tabular-nums text-[11px] font-medium text-[#686259]"
                data-testid="gallery-media-counter"
              >
                {{ activeMediaIndex() + 1 }} / {{ mediaItems().length }}
              </span>
            }
          </div>

          @if (set.shootNote) {
            <p class="mt-1.5 text-[11px] text-[#686259]">{{ set.shootNote }}</p>
          } @else if (isStillImageMode()) {
            <p class="mt-1.5 text-[11px] text-[#7A7267]">
              {{ prefs.t('galleryInteractionHint') }}
            </p>
          }
        } @else {
          <div
            class="flex items-start gap-2.5 text-xs leading-relaxed text-[#524C44]"
            role="status"
            data-testid="model-photo-unavailable-notice"
          >
            <mat-icon class="mt-0.5 !text-[17px] !w-[17px] !h-[17px] !leading-[17px] shrink-0 text-[#8E6C34]">
              photo_library
            </mat-icon>
            <div>
              <p class="font-medium text-[#171513]">
                {{ prefs.t('modelPhotoUnavailableTitle') }}
              </p>
              <p class="mt-0.5 text-[11px] text-[#686259]">
                {{ prefs.t('modelPhotoUnavailableBody') }}
                @if (variant(); as v) {
                  <span>
                    ({{ product().name }} · {{ v.name }} · Selected size: {{ selectedSize() }})
                  </span>
                }
              </p>
            </div>
          </div>
        }
      </div>
    </section>

    <!-- Full-Screen Editorial Lightbox Modal -->
    @if (fullscreenOpen()) {
      <div
        appFocusTrap
        role="dialog"
        aria-modal="true"
        aria-label="Full-screen product photography viewer"
        data-testid="gallery-lightbox"
        class="fixed inset-0 z-50 flex flex-col bg-[#141210]/96 text-[#FAF8F5] backdrop-blur-xs"
      >
        <!-- Lightbox Top Bar -->
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6"
        >
          <div class="min-w-0">
            <p class="truncate font-display text-xl font-medium text-[#FAF8F5]">
              {{ product().name }}
            </p>
            <p class="text-xs text-[#C7C0B5]">
              {{ activeMedia()?.label }}
              @if (variant(); as v) {
                <span> · {{ v.name }}</span>
              }
              @if (mediaItems().length > 1) {
                <span class="tabular-nums">
                  · {{ activeMediaIndex() + 1 }} / {{ mediaItems().length }}
                </span>
              }
            </p>
          </div>

          <div class="flex items-center gap-1.5">
            @if (isStillImageMode()) {
              <button
                type="button"
                (click)="zoomOut()"
                [disabled]="zoomScale() <= minZoom"
                aria-label="Zoom out fullscreen photograph"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#FAF8F5] hover:border-[#E4C992] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">zoom_out</mat-icon>
              </button>

              <span class="min-w-[48px] text-center tabular-nums text-xs font-semibold text-[#E4C992]">
                {{ zoomPercent() }}%
              </span>

              <button
                type="button"
                (click)="zoomIn()"
                [disabled]="zoomScale() >= maxZoom"
                aria-label="Zoom in fullscreen photograph"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#FAF8F5] hover:border-[#E4C992] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">zoom_in</mat-icon>
              </button>

              @if (zoomScale() > minZoom) {
                <button
                  type="button"
                  (click)="resetZoom()"
                  class="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-white/8 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:border-[#E4C992] cursor-pointer"
                >
                  <span>{{ prefs.t('resetView') }}</span>
                </button>
              }
            }

            <button
              type="button"
              (click)="closeFullscreen()"
              [attr.aria-label]="prefs.t('exitFullscreen')"
              data-testid="fullscreen-close-btn"
              class="ml-1 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-white hover:text-[#171513] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px]">close</mat-icon>
              <span class="hidden sm:inline">{{ prefs.t('exitFullscreen') }}</span>
            </button>
          </div>
        </div>

        <!-- Lightbox Viewport -->
        <div
          #lightboxStageContainer
          class="relative flex flex-1 items-center justify-center overflow-hidden p-4 select-none sm:p-8"
          [class.cursor-zoom-in]="isStillImageMode() && zoomScale() === minZoom"
          [class.cursor-grab]="isStillImageMode() && zoomScale() > minZoom && !isPanning()"
          [class.cursor-grabbing]="isStillImageMode() && zoomScale() > minZoom && isPanning()"
          [style.touchAction]="isStillImageMode() && zoomScale() > minZoom ? 'none' : 'pan-y'"
          (wheel)="onStageWheel($event)"
          (pointerdown)="onStagePointerDown($event)"
          (pointermove)="onStagePointerMove($event)"
          (pointerup)="onStagePointerUp($event)"
          (pointercancel)="onStagePointerUp($event)"
          (touchstart)="onStageTouchStart($event)"
          (touchmove)="onStageTouchMove($event)"
          (touchend)="onStageTouchEnd($event)"
        >
          @if (activeMedia()?.kind === 'video' && activeMedia()?.video; as vid) {
            <video
              [src]="vid.url"
              [poster]="vid.posterUrl"
              [muted]="vid.mutedByDefault !== false"
              [attr.aria-label]="vid.alt"
              controls
              playsinline
              class="max-h-full max-w-full rounded-xl"
            ></video>
          } @else if (activeMedia()?.kind === 'turntable360' && activeMedia()?.turntable360; as seq) {
            <div class="h-full w-full max-w-3xl overflow-hidden rounded-xl border border-white/12">
              <app-photo-sequence-360
                [sequence]="seq"
                [reducedMotion]="prefersReducedMotion()"
                [darkSurface]="true"
              />
            </div>
          } @else if (activeImageUrl() && !imageError()) {
            <img
              [src]="resolvedImageSrc()"
              [attr.srcset]="activePhotoView()?.srcSet ?? null"
              [attr.sizes]="'100vw'"
              [alt]="activeImageAlt()"
              referrerpolicy="no-referrer"
              draggable="false"
              data-testid="lightbox-active-image"
              class="max-h-full max-w-full object-contain will-change-transform motion-reduce:transition-none"
              [class.transition-transform]="!isPanning()"
              [class.duration-200]="!isPanning()"
              [style.transform]="imageTransform()"
            />
          }

          @if (mediaItems().length > 1) {
            <button
              type="button"
              (click)="stepMedia(-1, $event)"
              [attr.aria-label]="prefs.t('previousMedia')"
              data-testid="lightbox-prev-btn"
              class="absolute left-4 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#171513]/80 text-[#FAF8F5] hover:border-[#E4C992] hover:bg-[#171513] cursor-pointer"
            >
              <mat-icon class="!text-[22px] !w-[22px] !h-[22px] !leading-[22px]">chevron_left</mat-icon>
            </button>

            <button
              type="button"
              (click)="stepMedia(1, $event)"
              [attr.aria-label]="prefs.t('nextMedia')"
              data-testid="lightbox-next-btn"
              class="absolute right-4 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#171513]/80 text-[#FAF8F5] hover:border-[#E4C992] hover:bg-[#171513] cursor-pointer"
            >
              <mat-icon class="!text-[22px] !w-[22px] !h-[22px] !leading-[22px]">chevron_right</mat-icon>
            </button>
          }
        </div>

        <!-- Lightbox Bottom Filmstrip -->
        @if (mediaItems().length > 1) {
          <div class="border-t border-white/10 px-4 py-3">
            <div class="mx-auto flex max-w-3xl items-center justify-center gap-2 overflow-x-auto">
              @for (item of mediaItems(); track item.id) {
                @let isSelected = activeMediaId() === item.id;
                <button
                  type="button"
                  (click)="selectMediaById(item.id)"
                  [attr.aria-pressed]="isSelected"
                  [attr.aria-label]="'Switch fullscreen view to ' + item.label"
                  class="flex items-center gap-2 rounded-lg border p-1 pr-2.5 text-xs transition-colors shrink-0 cursor-pointer"
                  [class.border-[#E4C992]]="isSelected"
                  [class.bg-white/14]="isSelected"
                  [class.border-white/15]="!isSelected"
                  [class.bg-white/5]="!isSelected"
                >
                  <img
                    [src]="item.thumbnailUrl"
                    [alt]="item.alt"
                    referrerpolicy="no-referrer"
                    class="h-10 w-8 rounded object-cover"
                  />
                  <span class="text-[11px] font-medium text-[#FAF8F5]">{{ item.label }}</span>
                </button>
              }
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class ModelPhotoGallery {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly prefs = inject(PreferencesService);

  readonly product = input.required<Product>();
  readonly variant = input<ProductVariant | null>(null);
  readonly selectedSize = input<string>('');
  readonly photoSet = input<ProductModelPhotoSet | null>(null);
  readonly activeAngle = input<ModelPhotoAngle>('front');
  readonly manifestLoading = input<boolean>(false);

  readonly angleChange = output<ModelPhotoAngle>();

  private readonly studioImgRef = viewChild<ElementRef<HTMLImageElement>>('studioImg');
  private readonly stageContainerRef = viewChild<ElementRef<HTMLElement>>('stageContainer');
  private readonly lightboxStageRef = viewChild<ElementRef<HTMLElement>>('lightboxStageContainer');

  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;

  protected readonly internalAngle = signal<ModelPhotoAngle>('front');
  protected readonly selectedNonAngleMediaId = signal<string | null>(null);
  protected readonly zoomScale = signal<number>(MIN_ZOOM);
  protected readonly panX = signal<number>(0);
  protected readonly panY = signal<number>(0);
  protected readonly isPanning = signal<boolean>(false);
  protected readonly fullscreenOpen = signal<boolean>(false);
  protected readonly imageLoading = signal<boolean>(false);
  protected readonly imageError = signal<boolean>(false);
  protected readonly videoError = signal<boolean>(false);
  protected readonly prefersReducedMotion = signal<boolean>(false);
  private readonly retryCounter = signal<number>(0);

  private activePointerId: number | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerStartPanX = 0;
  private pointerStartPanY = 0;
  private pointerMoved = false;

  private pinchStartDistance: number | null = null;
  private pinchStartZoom = MIN_ZOOM;
  private touchSwipeStartX: number | null = null;
  private touchSwipeStartY: number | null = null;

  protected readonly hasModelPhoto = computed(() => Boolean(this.photoSet()?.front?.url));
  protected readonly availableAngles = computed(() => getAvailablePhotoAngles(this.photoSet()));
  protected readonly hasBackPhoto = computed(() => this.availableAngles().includes('back'));
  protected readonly hasSidePhoto = computed(() => this.availableAngles().includes('side'));
  protected readonly hasDetailPhoto = computed(() => this.availableAngles().includes('detail'));
  protected readonly hasVideoMedia = computed(() => Boolean(this.photoSet()?.video?.url));
  protected readonly hasTurntable360 = computed(
    () => (this.photoSet()?.turntable360?.frames.length ?? 0) >= 8,
  );

  protected readonly fallbackAlt = computed(() => {
    const variantName = this.variant()?.name;
    return variantName
      ? `${this.product().name} in ${variantName} — standard product photograph`
      : `${this.product().name} — standard product photograph`;
  });

  protected readonly mediaItems = computed<readonly GalleryMediaItem[]>(() =>
    buildGalleryMediaItems(this.photoSet(), this.product().imageUrl ?? '', this.fallbackAlt(), {
      front: this.prefs.t('frontView'),
      back: this.prefs.t('backView'),
      side: this.prefs.t('sideView'),
      detail: this.prefs.t('detailView'),
      video: this.prefs.t('videoView'),
      sequence360: this.prefs.t('sequence360View'),
    }),
  );

  protected readonly effectiveAngle = computed<ModelPhotoAngle>(() => {
    const requested = this.internalAngle();
    if (!this.hasModelPhoto()) return 'front';
    return this.availableAngles().includes(requested) ? requested : 'front';
  });

  protected readonly activeMediaId = computed<string>(() => {
    const items = this.mediaItems();
    const overrideId = this.selectedNonAngleMediaId();
    if (overrideId && items.some((item) => item.id === overrideId)) {
      return overrideId;
    }
    const targetAngle = this.effectiveAngle();
    const matchingAngle = items.find((item) => item.angle === targetAngle);
    return matchingAngle?.id ?? items[0]?.id ?? 'fallback-product';
  });

  protected readonly activeMediaIndex = computed<number>(() => {
    const id = this.activeMediaId();
    const idx = this.mediaItems().findIndex((item) => item.id === id);
    return idx >= 0 ? idx : 0;
  });

  protected readonly activeMedia = computed<GalleryMediaItem | null>(
    () => this.mediaItems()[this.activeMediaIndex()] ?? null,
  );

  protected readonly isStillImageMode = computed<boolean>(() => {
    const kind = this.activeMedia()?.kind;
    return kind !== 'video' && kind !== 'turntable360';
  });

  protected readonly activePhotoView = computed(() => this.activeMedia()?.photoView ?? null);

  protected readonly activeImageUrl = computed<string>(() => {
    if (!this.isStillImageMode()) return '';
    return this.activePhotoView()?.url ?? this.product().imageUrl ?? '';
  });

  protected readonly resolvedImageSrc = computed<string>(() => {
    const base = this.activeImageUrl();
    const retry = this.retryCounter();
    if (!base || retry === 0 || base.startsWith('data:')) {
      return base;
    }
    const separator = base.includes('?') ? '&' : '?';
    return `${base}${separator}retry=${retry}`;
  });

  protected readonly activeImageAlt = computed<string>(
    () => this.activePhotoView()?.alt ?? this.fallbackAlt(),
  );

  protected readonly zoomPercent = computed(() => Math.round(this.zoomScale() * 100));

  protected readonly imageTransform = computed(
    () =>
      `translate3d(${Math.round(this.panX())}px, ${Math.round(this.panY())}px, 0) scale(${this.zoomScale()})`,
  );

  constructor() {
    if (isPlatformBrowser(this.platformId) && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion.set(mq.matches);
      const onChange = (event: MediaQueryListEvent) => this.prefersReducedMotion.set(event.matches);
      mq.addEventListener?.('change', onChange);
      this.destroyRef.onDestroy(() => mq.removeEventListener?.('change', onChange));
    }

    this.destroyRef.onDestroy(() => {
      this.setBodyScrollLock(false);
    });

    // Clear non-angle selection (video / 360 / extra detail) when product, variant, or set changes
    effect(() => {
      this.product();
      this.variant();
      this.photoSet();
      this.selectedNonAngleMediaId.set(null);
      this.videoError.set(false);
    });

    // When parent explicitly changes activeAngle input, sync internal angle & switch back to angle view
    effect(() => {
      const nextAngle = this.activeAngle();
      this.internalAngle.set(nextAngle);
      this.selectedNonAngleMediaId.set(null);
    });

    // Reset zoom, pan, and image load/error state ONLY when the resolved photograph URL changes
    effect(() => {
      const src = this.resolvedImageSrc();
      this.zoomScale.set(MIN_ZOOM);
      this.panX.set(0);
      this.panY.set(0);
      this.isPanning.set(false);
      this.imageError.set(false);

      if (!src) {
        this.imageLoading.set(false);
        return;
      }

      const img = untracked(() => this.studioImgRef()?.nativeElement);
      if (img && img.complete && img.naturalWidth > 0 && img.getAttribute('src') === src) {
        this.imageLoading.set(false);
      } else {
        this.imageLoading.set(true);
      }
    });
  }

  protected selectAngle(angle: ModelPhotoAngle): void {
    if (angle !== 'front' && !this.availableAngles().includes(angle)) {
      return;
    }
    this.selectedNonAngleMediaId.set(null);
    this.internalAngle.set(angle);
    this.angleChange.emit(angle);
  }

  protected selectMediaById(id: string): void {
    const target = this.mediaItems().find((item) => item.id === id);
    if (!target) return;
    this.videoError.set(false);
    if (target.angle) {
      this.selectedNonAngleMediaId.set(null);
      this.internalAngle.set(target.angle);
      this.angleChange.emit(target.angle);
    } else {
      this.selectedNonAngleMediaId.set(target.id);
    }
  }

  protected stepMedia(delta: number, event?: Event): void {
    event?.stopPropagation();
    const items = this.mediaItems();
    if (items.length <= 1) return;
    const nextIdx = (((this.activeMediaIndex() + delta) % items.length) + items.length) % items.length;
    const nextItem = items[nextIdx];
    if (nextItem) {
      this.selectMediaById(nextItem.id);
    }
  }

  protected zoomIn(): void {
    const current = this.zoomScale();
    const nextStep = ZOOM_STEPS.find((level) => level > current + 0.05) ?? MAX_ZOOM;
    this.applyZoom(nextStep);
  }

  protected zoomOut(): void {
    const current = this.zoomScale();
    const reversed = [...ZOOM_STEPS].reverse();
    const prevStep = reversed.find((level) => level < current - 0.05) ?? MIN_ZOOM;
    this.applyZoom(prevStep);
  }

  protected resetZoom(): void {
    this.zoomScale.set(MIN_ZOOM);
    this.panX.set(0);
    this.panY.set(0);
    this.isPanning.set(false);
  }

  protected openFullscreen(): void {
    this.fullscreenOpen.set(true);
    this.setBodyScrollLock(true);
  }

  protected closeFullscreen(): void {
    this.fullscreenOpen.set(false);
    this.setBodyScrollLock(false);
  }

  protected onStageWheel(event: WheelEvent): void {
    if (!this.isStillImageMode() || this.imageError() || !this.activeImageUrl()) return;
    const current = this.zoomScale();
    const zoomingIn = event.deltaY < 0;

    // Allow normal page scroll when already at 1x and scrolling downward
    if (!zoomingIn && current <= MIN_ZOOM) {
      return;
    }

    event.preventDefault();
    const nextScale = zoomingIn
      ? Math.min(MAX_ZOOM, Number((current + WHEEL_ZOOM_STEP).toFixed(2)))
      : Math.max(MIN_ZOOM, Number((current - WHEEL_ZOOM_STEP).toFixed(2)));
    this.applyZoom(nextScale);
  }

  protected onStagePointerDown(event: PointerEvent): void {
    if (!this.isStillImageMode() || this.imageError() || !this.activeImageUrl()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    // Ignore clicks on overlay buttons inside the stage
    const targetEl = event.target as HTMLElement | null;
    if (targetEl?.closest('button')) return;

    this.activePointerId = event.pointerId;
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    this.pointerStartPanX = this.panX();
    this.pointerStartPanY = this.panY();
    this.pointerMoved = false;

    if (this.zoomScale() > MIN_ZOOM) {
      this.isPanning.set(true);
      const container = event.currentTarget as HTMLElement | null;
      try {
        container?.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore synthetic pointer capture errors
      }
    }
  }

  protected onStagePointerMove(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) return;
    const dx = event.clientX - this.pointerDownX;
    const dy = event.clientY - this.pointerDownY;
    if (Math.hypot(dx, dy) > 5) {
      this.pointerMoved = true;
    }
    if (this.zoomScale() <= MIN_ZOOM || !this.isPanning()) return;
    const clamped = this.clampPan(this.pointerStartPanX + dx, this.pointerStartPanY + dy, this.zoomScale());
    this.panX.set(clamped.x);
    this.panY.set(clamped.y);
  }

  protected onStagePointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) return;
    const wasMoved = this.pointerMoved;
    this.activePointerId = null;
    this.isPanning.set(false);
    const container = event.currentTarget as HTMLElement | null;
    try {
      container?.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events
    }

    // Tap / click without dragging cycles zoom smoothly for fast inspection
    if (!wasMoved && event.type === 'pointerup' && event.pointerType !== 'touch') {
      if (this.zoomScale() >= 2.5) {
        this.resetZoom();
      } else {
        this.zoomIn();
      }
    }
  }

  protected onStageTouchStart(event: TouchEvent): void {
    if (!this.isStillImageMode() || this.imageError() || !this.activeImageUrl()) return;

    if (event.touches.length === 2) {
      this.touchSwipeStartX = null;
      this.touchSwipeStartY = null;
      this.pinchStartDistance = this.measureTouchDistance(event.touches[0], event.touches[1]);
      this.pinchStartZoom = this.zoomScale();
    } else if (event.touches.length === 1 && this.zoomScale() === MIN_ZOOM) {
      this.pinchStartDistance = null;
      this.touchSwipeStartX = event.touches[0].clientX;
      this.touchSwipeStartY = event.touches[0].clientY;
    }
  }

  protected onStageTouchMove(event: TouchEvent): void {
    if (!this.isStillImageMode() || this.imageError()) return;

    if (event.touches.length === 2 && this.pinchStartDistance && this.pinchStartDistance > 0) {
      event.preventDefault();
      const dist = this.measureTouchDistance(event.touches[0], event.touches[1]);
      const ratio = dist / this.pinchStartDistance;
      const nextScale = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((this.pinchStartZoom * ratio).toFixed(2))),
      );
      this.applyZoom(nextScale);
    }
  }

  protected onStageTouchEnd(event: TouchEvent): void {
    if (event.touches.length < 2) {
      this.pinchStartDistance = null;
    }

    if (
      this.touchSwipeStartX !== null &&
      this.touchSwipeStartY !== null &&
      this.zoomScale() === MIN_ZOOM &&
      event.changedTouches.length > 0
    ) {
      const endTouch = event.changedTouches[0];
      const dx = endTouch.clientX - this.touchSwipeStartX;
      const dy = endTouch.clientY - this.touchSwipeStartY;
      this.touchSwipeStartX = null;
      this.touchSwipeStartY = null;

      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
        this.stepMedia(dx < 0 ? 1 : -1);
      }
    }
  }

  protected onGalleryKeydown(event: KeyboardEvent): void {
    if (this.fullscreenOpen()) return;
    this.handleKeyboardNavigation(event);
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.fullscreenOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeFullscreen();
      return;
    }
    this.handleKeyboardNavigation(event);
  }

  protected onImageLoaded(): void {
    this.imageLoading.set(false);
    this.imageError.set(false);
  }

  protected onImageError(): void {
    this.imageLoading.set(false);
    this.imageError.set(true);
  }

  protected retryImageLoad(event: Event): void {
    event.stopPropagation();
    this.imageError.set(false);
    this.imageLoading.set(true);
    this.retryCounter.update((c) => c + 1);
  }

  protected retryVideo(): void {
    this.videoError.set(false);
  }

  private handleKeyboardNavigation(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    if (event.key === 'ArrowLeft' && this.activeMedia()?.kind !== 'turntable360') {
      event.preventDefault();
      this.stepMedia(-1);
    } else if (event.key === 'ArrowRight' && this.activeMedia()?.kind !== 'turntable360') {
      event.preventDefault();
      this.stepMedia(1);
    } else if ((event.key === '+' || event.key === '=') && this.isStillImageMode()) {
      event.preventDefault();
      this.zoomIn();
    } else if ((event.key === '-' || event.key === '_') && this.isStillImageMode()) {
      event.preventDefault();
      this.zoomOut();
    } else if (event.key === '0' && this.isStillImageMode()) {
      event.preventDefault();
      this.resetZoom();
    } else if ((event.key === 'f' || event.key === 'F') && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (this.fullscreenOpen()) {
        this.closeFullscreen();
      } else {
        this.openFullscreen();
      }
    } else if (event.key === 'Escape' && this.zoomScale() > MIN_ZOOM) {
      event.preventDefault();
      this.resetZoom();
    }
  }

  private applyZoom(nextScale: number): void {
    const clampedScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale));
    this.zoomScale.set(clampedScale);
    if (clampedScale <= MIN_ZOOM) {
      this.panX.set(0);
      this.panY.set(0);
      this.isPanning.set(false);
    } else {
      const clamped = this.clampPan(this.panX(), this.panY(), clampedScale);
      this.panX.set(clamped.x);
      this.panY.set(clamped.y);
    }
  }

  private clampPan(x: number, y: number, scale: number): { x: number; y: number } {
    const container = this.fullscreenOpen()
      ? this.lightboxStageRef()?.nativeElement
      : this.stageContainerRef()?.nativeElement;
    const width = container?.clientWidth || 480;
    const height = container?.clientHeight || 600;
    const maxOffsetX = Math.max(0, ((scale - 1) * width) / 2);
    const maxOffsetY = Math.max(0, ((scale - 1) * height) / 2);
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, x)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, y)),
    };
  }

  private measureTouchDistance(t1: Touch, t2: Touch): number {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  private setBodyScrollLock(locked: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    document.body.style.overflow = locked ? 'hidden' : '';
  }
}
