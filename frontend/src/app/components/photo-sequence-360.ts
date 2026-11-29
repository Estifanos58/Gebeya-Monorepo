import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProductPhotoSequence360 } from '../models/marketplace';
import { PreferencesService } from '../services/preferences';

/**
 * Pure 2D photographic 360-degree sequence viewer backed by ordered studio photographs
 * (`ProductPhotoSequence360`). Uses pointer drag scrubbing, range slider, keyboard arrows,
 * and optional auto-stepping — zero WebGL / zero Three.js.
 */
@Component({
  selector: 'app-photo-sequence-360',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex h-full w-full flex-col justify-between bg-[#EDE8DF] select-none"
      [class.bg-[#1C1A18]]="darkSurface()"
      data-testid="photo-sequence-360"
    >
      <!-- Interactive Photographic Frame Stage -->
      <div
        class="relative flex flex-1 items-center justify-center overflow-hidden touch-pan-y focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B08948]"
        [class.cursor-grab]="!dragging()"
        [class.cursor-grabbing]="dragging()"
        role="region"
        tabindex="0"
        [attr.aria-label]="stageAriaLabel()"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (pointercancel)="onPointerUp($event)"
        (keydown)="onKeydown($event)"
        data-testid="sequence-360-stage"
      >
        @if (activeFrame(); as frame) {
          @if (frameError()) {
            <div
              class="flex flex-col items-center justify-center gap-2.5 p-6 text-center"
              role="alert"
              data-testid="sequence-360-error"
            >
              <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px] text-[#B08948]">
                broken_image
              </mat-icon>
              <p
                class="max-w-xs text-xs"
                [class.text-[#524C44]]="!darkSurface()"
                [class.text-[#D8D1C7]]="darkSurface()"
              >
                {{ prefs.t('photoLoadError') }}
              </p>
              <button
                type="button"
                (click)="retryFrame()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">refresh</mat-icon>
                <span>{{ prefs.t('retryPhoto') }}</span>
              </button>
            </div>
          } @else {
            <img
              [src]="resolvedFrameSrc()"
              [attr.srcset]="frame.srcSet ?? null"
              [attr.sizes]="frame.sizes ?? null"
              [alt]="frameAlt()"
              referrerpolicy="no-referrer"
              draggable="false"
              decoding="async"
              (load)="frameError.set(false)"
              (error)="frameError.set(true)"
              data-testid="sequence-360-image"
              [attr.data-frame-index]="currentIndex()"
              class="h-full w-full object-contain pointer-events-none"
            />
          }
        }

        <!-- Subtle Frame / Degree Readout Overlay -->
        <div
          class="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums backdrop-blur-xs"
          [class.bg-[#171513]/80]="!darkSurface()"
          [class.text-[#FAF8F5]]="!darkSurface()"
          [class.bg-white/12]="darkSurface()"
          [class.text-[#FAF8F5]]="darkSurface()"
          data-testid="sequence-360-readout"
        >
          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#E4C992]">
            360
          </mat-icon>
          <span>{{ prefs.t('frameCounterLabel') }} {{ currentIndex() + 1 }} / {{ frameCount() }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ angleDegrees() }}°</span>
        </div>
      </div>

      <!-- Bottom Scrubber & Step Controls -->
      <div
        class="border-t px-3.5 py-2.5 sm:px-4"
        [class.border-[#171513]/10]="!darkSurface()"
        [class.bg-[#FAF8F5]]="!darkSurface()"
        [class.text-[#171513]]="!darkSurface()"
        [class.border-white/12]="darkSurface()"
        [class.bg-[#171513]]="darkSurface()"
        [class.text-[#FAF8F5]]="darkSurface()"
      >
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              (click)="stepFrame(-1)"
              aria-label="Previous 360 degree photograph"
              data-testid="sequence-360-prev-btn"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer"
              [class.border-[#171513]/15]="!darkSurface()"
              [class.bg-[#F4F1EC]]="!darkSurface()"
              [class.hover:border-[#B08948]]="!darkSurface()"
              [class.border-white/18]="darkSurface()"
              [class.bg-white/8]="darkSurface()"
              [class.hover:border-[#E4C992]]="darkSurface()"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">chevron_left</mat-icon>
            </button>

            <button
              type="button"
              (click)="stepFrame(1)"
              aria-label="Next 360 degree photograph"
              data-testid="sequence-360-next-btn"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer"
              [class.border-[#171513]/15]="!darkSurface()"
              [class.bg-[#F4F1EC]]="!darkSurface()"
              [class.hover:border-[#B08948]]="!darkSurface()"
              [class.border-white/18]="darkSurface()"
              [class.bg-white/8]="darkSurface()"
              [class.hover:border-[#E4C992]]="darkSurface()"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">chevron_right</mat-icon>
            </button>

            <button
              type="button"
              (click)="togglePlayback()"
              [attr.aria-pressed]="playing()"
              data-testid="sequence-360-play-btn"
              class="inline-flex h-8 items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border px-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
              [class.border-[#171513]/15]="!darkSurface() && !playing()"
              [class.bg-[#F4F1EC]]="!darkSurface() && !playing()"
              [class.text-[#171513]]="!darkSurface() && !playing()"
              [class.border-[#171513]]="!darkSurface() && playing()"
              [class.bg-[#171513]]="!darkSurface() && playing()"
              [class.text-[#FAF8F5]]="!darkSurface() && playing()"
              [class.border-white/18]="darkSurface() && !playing()"
              [class.bg-white/8]="darkSurface() && !playing()"
              [class.text-[#FAF8F5]]="darkSurface() && !playing()"
              [class.border-[#E4C992]]="darkSurface() && playing()"
              [class.bg-[#E4C992]]="darkSurface() && playing()"
              [class.text-[#171513]]="darkSurface() && playing()"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                {{ playing() ? 'pause' : 'play_arrow' }}
              </mat-icon>
              <span>{{ playing() ? prefs.t('pauseSequence') : prefs.t('playSequence') }}</span>
            </button>
          </div>

          <input
            type="range"
            min="0"
            [max]="Math.max(0, frameCount() - 1)"
            [value]="currentIndex()"
            (input)="onSliderInput($event)"
            aria-label="Scrub through 360 degree studio photographs"
            data-testid="sequence-360-slider"
            class="h-1.5 min-w-[120px] flex-1 cursor-pointer accent-[#B08948]"
          />
        </div>

        <p
          class="mt-1.5 text-[11px]"
          [class.text-[#686259]]="!darkSurface()"
          [class.text-[#A8A095]]="darkSurface()"
        >
          {{ prefs.t('drag360Hint') }}
        </p>
      </div>
    </div>
  `,
})
export class PhotoSequence360 {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly prefs = inject(PreferencesService);
  protected readonly Math = Math;

  readonly sequence = input.required<ProductPhotoSequence360>();
  readonly reducedMotion = input<boolean>(false);
  readonly darkSurface = input<boolean>(false);

  protected readonly currentIndex = signal<number>(0);
  protected readonly dragging = signal<boolean>(false);
  protected readonly playing = signal<boolean>(false);
  protected readonly frameError = signal<boolean>(false);
  private readonly retryCounter = signal<number>(0);

  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartFrame = 0;
  private playbackTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly frameCount = computed(() => this.sequence().frames.length);

  protected readonly activeFrame = computed(() => {
    const frames = this.sequence().frames;
    if (frames.length === 0) return null;
    const safeIndex = ((this.currentIndex() % frames.length) + frames.length) % frames.length;
    return frames[safeIndex] ?? frames[0];
  });

  protected readonly resolvedFrameSrc = computed(() => {
    const frame = this.activeFrame();
    if (!frame) return '';
    const retry = this.retryCounter();
    if (retry === 0 || frame.url.startsWith('data:')) return frame.url;
    const sep = frame.url.includes('?') ? '&' : '?';
    return `${frame.url}${sep}retry=${retry}`;
  });

  protected readonly angleDegrees = computed(() => {
    const count = this.frameCount();
    if (count <= 0) return 0;
    return Math.round((this.currentIndex() / count) * 360) % 360;
  });

  protected readonly frameAlt = computed(() => {
    const frame = this.activeFrame();
    if (frame?.alt) return frame.alt;
    const prefix = this.sequence().altPrefix ?? 'Product';
    return `${prefix} — 360° photograph ${this.currentIndex() + 1} of ${this.frameCount()}`;
  });

  protected readonly stageAriaLabel = computed(
    () =>
      `360-degree photographic viewer, frame ${this.currentIndex() + 1} of ${this.frameCount()}. Drag left or right, or press Left and Right arrow keys to inspect angles.`,
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.stopPlayback());

    // Reset frame index and preload ordered photographs when sequence identity changes
    effect(() => {
      const seq = this.sequence();
      this.currentIndex.set(0);
      this.frameError.set(false);
      this.retryCounter.set(0);
      untracked(() => this.stopPlayback());

      if (isPlatformBrowser(this.platformId) && typeof Image === 'function') {
        for (const frame of seq.frames) {
          const preloader = new Image();
          preloader.decoding = 'async';
          preloader.src = frame.url;
        }
      }
    });
  }

  protected stepFrame(delta: number): void {
    const count = this.frameCount();
    if (count <= 0) return;
    this.frameError.set(false);
    this.currentIndex.update((i) => (((i + delta) % count) + count) % count);
  }

  protected onSliderInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const parsed = Number.parseInt(target.value, 10);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed < this.frameCount()) {
      this.stopPlayback();
      this.frameError.set(false);
      this.currentIndex.set(parsed);
    }
  }

  protected togglePlayback(): void {
    if (this.playing()) {
      this.stopPlayback();
      return;
    }
    if (!isPlatformBrowser(this.platformId) || this.frameCount() < 2) return;
    this.playing.set(true);
    const stepMs = this.reducedMotion() ? 450 : 140;
    this.playbackTimer = setInterval(() => {
      this.stepFrame(1);
    }, stepMs);
  }

  protected stopPlayback(): void {
    if (this.playbackTimer !== null) {
      clearInterval(this.playbackTimer);
      this.playbackTimer = null;
    }
    this.playing.set(false);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.stopPlayback();
    this.activePointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartFrame = this.currentIndex();
    this.dragging.set(true);
    const target = event.currentTarget as HTMLElement | null;
    try {
      target?.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic PointerEvents without active pointer capture
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.dragging() || this.activePointerId !== event.pointerId) return;
    const count = this.frameCount();
    if (count < 2) return;
    const el = event.currentTarget as HTMLElement | null;
    const width = el?.getBoundingClientRect().width || 360;
    const pixelsPerFrame = Math.max(12, Math.min(28, width / Math.max(count, 8)));
    const deltaX = event.clientX - this.dragStartX;
    const directionMultiplier = this.sequence().direction === 'counterclockwise' ? -1 : 1;
    const frameDelta = Math.round((deltaX / pixelsPerFrame) * directionMultiplier);
    const nextIndex = (((this.dragStartFrame + frameDelta) % count) + count) % count;
    if (nextIndex !== this.currentIndex()) {
      this.frameError.set(false);
      this.currentIndex.set(nextIndex);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) return;
    this.dragging.set(false);
    this.activePointerId = null;
    const target = event.currentTarget as HTMLElement | null;
    try {
      target?.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.stopPlayback();
      this.stepFrame(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.stopPlayback();
      this.stepFrame(1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.stopPlayback();
      this.currentIndex.set(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      this.stopPlayback();
      this.currentIndex.set(Math.max(0, this.frameCount() - 1));
    } else if (event.key === ' ') {
      event.preventDefault();
      this.togglePlayback();
    }
  }

  protected retryFrame(): void {
    this.frameError.set(false);
    this.retryCounter.update((c) => c + 1);
  }
}
