import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  ModelPhotoAngle,
  Product,
  ProductModelPhotoSet,
  ProductVariant,
} from '../models/marketplace';
import { getAvailablePhotoAngles, getPhotoViewForAngle } from '../models/try-on';
import { PreferencesService } from '../services/preferences';

const ZOOM_LEVELS = [1, 1.75, 2.5] as const;

@Component({
  selector: 'app-model-photo-gallery',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="overflow-hidden rounded-2xl border border-[#171513]/12 bg-[#FAF8F5]"
      aria-label="Product model photography viewer"
      data-testid="model-photo-gallery"
    >
      <!-- Top Studio Controls Bar: Angle Selector + Zoom Controls -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b border-[#171513]/10 bg-[#FAF8F5] px-4 py-3 sm:px-5"
      >
        <!-- Viewing Angles (Front / Back + Optional Side / Detail from same photo set) -->
        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Model viewing angles"
        >
          <button
            type="button"
            (click)="selectAngle('front')"
            [attr.aria-pressed]="effectiveAngle() === 'front'"
            data-testid="angle-front-btn"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="effectiveAngle() === 'front'"
            [class.text-[#FAF8F5]]="effectiveAngle() === 'front'"
            [class.border-[#171513]]="effectiveAngle() === 'front'"
            [class.bg-[#F4F1EC]]="effectiveAngle() !== 'front'"
            [class.text-[#524C44]]="effectiveAngle() !== 'front'"
            [class.border-[#171513]/14]="effectiveAngle() !== 'front'"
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
            [attr.aria-pressed]="effectiveAngle() === 'back'"
            [title]="
              hasBackPhoto()
                ? 'View back model photograph from this set'
                : 'Back model photograph unavailable for this variant'
            "
            data-testid="angle-back-btn"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors"
            [class.cursor-pointer]="hasBackPhoto()"
            [class.cursor-not-allowed]="!hasBackPhoto()"
            [class.opacity-45]="!hasBackPhoto()"
            [class.bg-[#171513]]="effectiveAngle() === 'back'"
            [class.text-[#FAF8F5]]="effectiveAngle() === 'back'"
            [class.border-[#171513]]="effectiveAngle() === 'back'"
            [class.bg-[#F4F1EC]]="effectiveAngle() !== 'back'"
            [class.text-[#524C44]]="effectiveAngle() !== 'back'"
            [class.border-[#171513]/14]="effectiveAngle() !== 'back'"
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
              [attr.aria-pressed]="effectiveAngle() === 'side'"
              data-testid="angle-side-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="effectiveAngle() === 'side'"
              [class.text-[#FAF8F5]]="effectiveAngle() === 'side'"
              [class.border-[#171513]]="effectiveAngle() === 'side'"
              [class.bg-[#F4F1EC]]="effectiveAngle() !== 'side'"
              [class.text-[#524C44]]="effectiveAngle() !== 'side'"
              [class.border-[#171513]/14]="effectiveAngle() !== 'side'"
            >
              <span>{{ prefs.t('sideView') }}</span>
            </button>
          }

          @if (hasDetailPhoto()) {
            <button
              type="button"
              (click)="selectAngle('detail')"
              [attr.aria-pressed]="effectiveAngle() === 'detail'"
              data-testid="angle-detail-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="effectiveAngle() === 'detail'"
              [class.text-[#FAF8F5]]="effectiveAngle() === 'detail'"
              [class.border-[#171513]]="effectiveAngle() === 'detail'"
              [class.bg-[#F4F1EC]]="effectiveAngle() !== 'detail'"
              [class.text-[#524C44]]="effectiveAngle() !== 'detail'"
              [class.border-[#171513]/14]="effectiveAngle() !== 'detail'"
            >
              <span>{{ prefs.t('detailView') }}</span>
            </button>
          }
        </div>

        <!-- Zoom Controls -->
        <div
          class="flex items-center gap-1"
          role="group"
          aria-label="Image zoom controls"
        >
          <button
            type="button"
            (click)="zoomOut()"
            [disabled]="zoomIndex() === 0"
            aria-label="Zoom out photograph"
            data-testid="zoom-out-btn"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171513]/14 bg-[#F4F1EC] text-[#171513] transition-colors hover:border-[#B08948] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">zoom_out</mat-icon>
          </button>

          <span
            class="min-w-[48px] text-center tabular-nums text-[11px] font-semibold text-[#524C44]"
            data-testid="zoom-level-readout"
          >
            {{ zoomPercent() }}%
          </span>

          <button
            type="button"
            (click)="zoomIn()"
            [disabled]="zoomIndex() === maxZoomIndex"
            aria-label="Zoom in photograph"
            data-testid="zoom-in-btn"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171513]/14 bg-[#F4F1EC] text-[#171513] transition-colors hover:border-[#B08948] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">zoom_in</mat-icon>
          </button>

          @if (zoomScale() > 1) {
            <button
              type="button"
              (click)="resetZoom()"
              data-testid="zoom-reset-btn"
              class="ml-1 inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#171513]/14 bg-white px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#524C44] hover:border-[#171513] hover:text-[#171513] cursor-pointer"
            >
              <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">restart_alt</mat-icon>
              <span>{{ prefs.t('resetView') }}</span>
            </button>
          }
        </div>
      </div>

      <!-- Main Responsive Studio Photography Frame -->
      <div
        class="relative aspect-[4/5] max-h-[620px] w-full overflow-hidden bg-[#EDE8DF] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B08948]"
        role="button"
        tabindex="0"
        [attr.aria-label]="zoomScale() > 1 ? 'Reset or adjust photograph zoom' : 'Zoom in on photograph'"
        [class.cursor-zoom-in]="zoomScale() === 1 && !imageError() && !!activeImageUrl()"
        [class.cursor-zoom-out]="zoomScale() > 1 && !imageError() && !!activeImageUrl()"
        (click)="onStageClick($event)"
        (keydown.enter)="onStageKeyZoom($event)"
        (keydown.space)="onStageKeyZoom($event)"
        (mousemove)="onStageMouseMove($event)"
        data-testid="photo-stage"
      >
        @if (manifestLoading()) {
          <div
            class="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center"
            role="status"
            aria-live="polite"
            data-testid="photo-loading-state"
          >
            <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px] animate-spin text-[#B08948]">
              progress_activity
            </mat-icon>
            <p class="text-xs font-medium tracking-[0.08em] text-[#524C44]">
              {{ prefs.t('loadingPhotograph') }}
            </p>
          </div>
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
              class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#EDE8DF]/80"
              role="status"
              aria-live="polite"
              data-testid="photo-image-loading"
            >
              <div class="flex items-center gap-2 rounded-xl border border-[#171513]/12 bg-[#FAF8F5] px-3.5 py-2 text-xs text-[#524C44] shadow-xs">
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] animate-spin text-[#B08948]">
                  progress_activity
                </mat-icon>
                <span>{{ prefs.t('loadingPhotograph') }}</span>
              </div>
            </div>
          }

          <img
            #studioImg
            [src]="resolvedImageSrc()"
            [alt]="activeImageAlt()"
            referrerpolicy="no-referrer"
            (load)="onImageLoaded()"
            (error)="onImageError()"
            data-testid="active-model-image"
            [attr.data-photo-source]="hasModelPhoto() ? 'model-photo' : 'product-fallback'"
            [attr.data-photo-angle]="effectiveAngle()"
            [attr.data-photo-set-id]="photoSet()?.photoSetId ?? ''"
            class="h-full w-full object-contain transition-transform duration-200 ease-out"
            [style.transform]="imageTransform()"
            [style.transformOrigin]="transformOrigin()"
          />
        }
      </div>

      <!-- Studio Footer Metadata & Honest Model Photography Notice -->
      <div class="border-t border-[#171513]/10 bg-[#FAF8F5] px-4 py-3.5 sm:px-5">
        @if (hasModelPhoto() && photoSet(); as set) {
          <div
            class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#524C44]"
            data-testid="model-photo-metadata"
          >
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span class="font-semibold text-[#171513]">
                {{ angleLabel(effectiveAngle()) }} · {{ variant()?.name }}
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
            </div>

            <span class="tabular-nums text-[11px] text-[#686259]" data-testid="photo-set-id">
              {{ prefs.t('photoSetLabel') }} {{ set.photoSetId }}
            </span>
          </div>

          @if (set.shootNote) {
            <p class="mt-1.5 text-[11px] text-[#686259]">{{ set.shootNote }}</p>
          }

          @if (availableAngles().length > 1) {
            <div class="mt-3 flex items-center gap-2 overflow-x-auto pb-0.5">
              @for (angle of availableAngles(); track angle) {
                @let thumb = getAngleView(angle);
                @if (thumb) {
                  <button
                    type="button"
                    (click)="selectAngle(angle)"
                    [attr.aria-label]="'Switch to ' + angleLabel(angle) + ' photograph'"
                    class="group flex items-center gap-2 rounded-xl border p-1.5 pr-3 text-left transition-colors shrink-0 cursor-pointer"
                    [class.border-[#171513]]="effectiveAngle() === angle"
                    [class.bg-[#F4F1EC]]="effectiveAngle() === angle"
                    [class.border-[#171513]/12]="effectiveAngle() !== angle"
                    [class.bg-white]="effectiveAngle() !== angle"
                  >
                    <img
                      [src]="thumb.url"
                      [alt]="thumb.alt"
                      referrerpolicy="no-referrer"
                      class="h-11 w-9 rounded-lg object-cover bg-[#EDE8DF] shrink-0"
                    />
                    <span class="text-[11px] font-medium text-[#171513]">
                      {{ angleLabel(angle) }}
                    </span>
                  </button>
                }
              }
            </div>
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
  `,
})
export class ModelPhotoGallery {
  protected readonly prefs = inject(PreferencesService);

  readonly product = input.required<Product>();
  readonly variant = input<ProductVariant | null>(null);
  readonly selectedSize = input<string>('');
  readonly photoSet = input<ProductModelPhotoSet | null>(null);
  readonly activeAngle = input<ModelPhotoAngle>('front');
  readonly manifestLoading = input<boolean>(false);

  readonly angleChange = output<ModelPhotoAngle>();

  private readonly studioImgRef = viewChild<ElementRef<HTMLImageElement>>('studioImg');

  protected readonly zoomIndex = signal<number>(0);
  protected readonly originX = signal<number>(50);
  protected readonly originY = signal<number>(50);
  protected readonly imageLoading = signal<boolean>(false);
  protected readonly imageError = signal<boolean>(false);
  private readonly retryCounter = signal<number>(0);

  protected readonly maxZoomIndex = ZOOM_LEVELS.length - 1;
  protected readonly zoomScale = computed(() => ZOOM_LEVELS[this.zoomIndex()] ?? 1);
  protected readonly zoomPercent = computed(() => Math.round(this.zoomScale() * 100));

  protected readonly hasModelPhoto = computed(() => Boolean(this.photoSet()?.front?.url));
  protected readonly availableAngles = computed(() => getAvailablePhotoAngles(this.photoSet()));
  protected readonly hasBackPhoto = computed(() => this.availableAngles().includes('back'));
  protected readonly hasSidePhoto = computed(() => this.availableAngles().includes('side'));
  protected readonly hasDetailPhoto = computed(() => this.availableAngles().includes('detail'));

  protected readonly effectiveAngle = computed<ModelPhotoAngle>(() => {
    const requested = this.activeAngle();
    if (!this.hasModelPhoto()) return 'front';
    return this.availableAngles().includes(requested) ? requested : 'front';
  });

  protected readonly activeView = computed(() =>
    getPhotoViewForAngle(this.photoSet(), this.effectiveAngle()),
  );

  protected readonly activeImageUrl = computed<string>(() => {
    const modelView = this.activeView();
    if (modelView?.url) {
      return modelView.url;
    }
    return this.product().imageUrl ?? '';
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

  protected readonly activeImageAlt = computed<string>(() => {
    const modelView = this.activeView();
    if (modelView?.alt) {
      return modelView.alt;
    }
    const variantName = this.variant()?.name;
    return variantName
      ? `${this.product().name} in ${variantName} — standard product photograph`
      : `${this.product().name} — standard product photograph`;
  });

  protected readonly imageTransform = computed(() => `scale(${this.zoomScale()})`);
  protected readonly transformOrigin = computed(() => `${this.originX()}% ${this.originY()}%`);

  constructor() {
    // Reset zoom and image load/error state ONLY when the resolved photograph URL changes
    effect(() => {
      const src = this.resolvedImageSrc();
      this.zoomIndex.set(0);
      this.originX.set(50);
      this.originY.set(50);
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
    this.angleChange.emit(angle);
  }

  protected getAngleView(angle: ModelPhotoAngle) {
    return getPhotoViewForAngle(this.photoSet(), angle);
  }

  protected angleLabel(angle: ModelPhotoAngle): string {
    switch (angle) {
      case 'front':
        return this.prefs.t('frontView');
      case 'back':
        return this.prefs.t('backView');
      case 'side':
        return this.prefs.t('sideView');
      case 'detail':
        return this.prefs.t('detailView');
    }
  }

  protected zoomIn(): void {
    this.zoomIndex.update((i) => Math.min(this.maxZoomIndex, i + 1));
  }

  protected zoomOut(): void {
    this.zoomIndex.update((i) => Math.max(0, i - 1));
    if (this.zoomIndex() === 0) {
      this.originX.set(50);
      this.originY.set(50);
    }
  }

  protected resetZoom(): void {
    this.zoomIndex.set(0);
    this.originX.set(50);
    this.originY.set(50);
  }

  protected onStageClick(event: MouseEvent): void {
    if (this.imageError() || !this.activeImageUrl()) return;
    this.updatePointerOrigin(event);
    this.cycleZoomLevel();
  }

  protected onStageKeyZoom(event: Event): void {
    if (this.imageError() || !this.activeImageUrl()) return;
    event.preventDefault();
    this.cycleZoomLevel();
  }

  private cycleZoomLevel(): void {
    this.zoomIndex.update((i) => (i >= this.maxZoomIndex ? 0 : i + 1));
    if (this.zoomIndex() === 0) {
      this.originX.set(50);
      this.originY.set(50);
    }
  }

  protected onStageMouseMove(event: MouseEvent): void {
    if (this.zoomScale() <= 1) return;
    this.updatePointerOrigin(event);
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

  private updatePointerOrigin(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pctX = Math.max(5, Math.min(95, ((event.clientX - rect.left) / rect.width) * 100));
    const pctY = Math.max(5, Math.min(95, ((event.clientY - rect.top) / rect.height) * 100));
    this.originX.set(Math.round(pctX));
    this.originY.set(Math.round(pctY));
  }
}
