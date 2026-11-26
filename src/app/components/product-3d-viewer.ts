import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Product, QUALITY_PROFILE_LABELS, QualityProfile } from '../models/marketplace';
import { AssetLoader } from '../services/asset-loader';
import { PreferencesService, TranslationKey } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import type {
  ProductViewerEngine,
  ProductViewPreset,
} from '../showroom/three/product-viewer-engine';

const QUALITY_MODES: readonly QualityProfile[] = ['lite', 'balanced', 'high'];
const VIEW_PRESETS: readonly { id: ProductViewPreset; labelKey: TranslationKey }[] = [
  { id: 'front', labelKey: 'frontView' },
  { id: 'back', labelKey: 'backView' },
  { id: 'left', labelKey: 'leftView' },
  { id: 'right', labelKey: 'rightView' },
  { id: 'top', labelKey: 'topView' },
];

@Component({
  selector: 'app-product-3d-viewer',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:fullscreenchange)': 'onFullscreenChange()',
    '(document:webkitfullscreenchange)': 'onFullscreenChange()',
  },
  template: `
    <div
      #viewerShell
      data-testid="product-3d-viewer"
      class="relative overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#EFEAE2]"
      [class]="isFullscreen() ? 'h-screen w-screen rounded-none' : stageHeightClass()"
    >
      <!-- Top Mode Switcher: 3D Interactive vs Studio Photo -->
      <div
        class="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2"
      >
        <div
          class="pointer-events-auto inline-flex items-center rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 shadow-xs"
          role="tablist"
          aria-label="Product media view mode"
        >
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="viewMode() === '3d'"
            (click)="setViewMode('3d')"
            [disabled]="viewerError()"
            data-testid="viewer-mode-3d"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer disabled:opacity-45"
            [class.bg-[#171513]]="viewMode() === '3d'"
            [class.text-[#FAF8F5]]="viewMode() === '3d'"
            [class.text-[#5C554C]]="viewMode() !== '3d'"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
              view_in_ar
            </mat-icon>
            <span>{{ prefs.t('view3d') }}</span>
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="viewMode() === 'photo'"
            (click)="setViewMode('photo')"
            data-testid="viewer-mode-photo"
            class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
            [class.bg-[#171513]]="viewMode() === 'photo'"
            [class.text-[#FAF8F5]]="viewMode() === 'photo'"
            [class.text-[#5C554C]]="viewMode() !== 'photo'"
          >
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">
              photo_camera
            </mat-icon>
            <span>{{ prefs.t('studioPhoto') }}</span>
          </button>
        </div>

        @if (viewMode() === '3d' && !viewerError() && !contextLost()) {
          <div
            class="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-1 shadow-xs"
          >
            <div class="hidden sm:inline-flex items-center rounded-lg bg-[#F4F1EC] p-0.5">
              @for (q of qualityModes; track q) {
                <button
                  type="button"
                  (click)="showroom.setQualityProfile(q)"
                  class="whitespace-nowrap shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="showroom.qualityProfile() === q"
                  [class.text-[#FAF8F5]]="showroom.qualityProfile() === q"
                  [class.text-[#686259]]="showroom.qualityProfile() !== q"
                >
                  {{ qualityLabel(q) }}
                </button>
              }
            </div>
            <button
              type="button"
              (click)="toggleAutoRotate()"
              [attr.aria-pressed]="autoRotate()"
              class="inline-flex items-center justify-center rounded-lg p-1.5 transition-colors cursor-pointer"
              [class.bg-[#171513]]="autoRotate()"
              [class.text-[#FAF8F5]]="autoRotate()"
              [class.text-[#524C44]]="!autoRotate()"
              [class.hover:bg-[#171513]/6]="!autoRotate()"
              [attr.aria-label]="autoRotate() ? 'Pause auto-rotate' : 'Start auto-rotate'"
              [title]="autoRotate() ? 'Pause auto-rotate' : 'Auto-rotate 360°'"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                {{ autoRotate() ? 'pause' : 'play_arrow' }}
              </mat-icon>
            </button>
            <button
              type="button"
              (click)="zoom(0.84)"
              class="inline-flex items-center justify-center rounded-lg p-1.5 text-[#524C44] hover:bg-[#171513]/6 hover:text-[#171513] transition-colors cursor-pointer"
              aria-label="Zoom in 3D view"
              title="Zoom in"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">add</mat-icon>
            </button>
            <button
              type="button"
              (click)="zoom(1.18)"
              class="inline-flex items-center justify-center rounded-lg p-1.5 text-[#524C44] hover:bg-[#171513]/6 hover:text-[#171513] transition-colors cursor-pointer"
              aria-label="Zoom out 3D view"
              title="Zoom out"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">remove</mat-icon>
            </button>
            <button
              type="button"
              (click)="resetCamera()"
              class="inline-flex items-center justify-center rounded-lg p-1.5 text-[#524C44] hover:bg-[#171513]/6 hover:text-[#171513] transition-colors cursor-pointer"
              aria-label="Reset 3D product view"
              title="Reset view"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                center_focus_strong
              </mat-icon>
            </button>
            <button
              type="button"
              (click)="toggleFullscreen()"
              class="inline-flex items-center justify-center rounded-lg p-1.5 text-[#524C44] hover:bg-[#171513]/6 hover:text-[#171513] transition-colors cursor-pointer"
              [attr.aria-label]="isFullscreen() ? 'Exit fullscreen' : 'Fullscreen 3D inspection'"
              title="Fullscreen"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                {{ isFullscreen() ? 'fullscreen_exit' : 'fullscreen' }}
              </mat-icon>
            </button>
          </div>
        }
      </div>

      <!-- View Body -->
      @if (viewMode() === 'photo' || viewerError()) {
        <div class="relative h-full w-full" [style.backgroundColor]="product().fallbackTone">
          <img
            [src]="product().imageUrl"
            [alt]="product().name"
            class="h-full w-full object-cover"
            referrerpolicy="no-referrer"
          />
          @if (viewerError()) {
            <div
              class="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 py-2 text-xs text-[#524C44]"
            >
              <span>3D WebGL unavailable — displaying studio photography.</span>
              <button
                type="button"
                (click)="retry3D()"
                class="whitespace-nowrap shrink-0 font-semibold text-[#947034] hover:underline cursor-pointer"
              >
                Retry 3D
              </button>
            </div>
          }
        </div>
      } @else {
        <div
          #canvasHost
          class="h-full w-full cursor-grab active:cursor-grabbing"
          role="application"
          [attr.aria-label]="'Interactive 3D model of ' + product().name + '. Drag to rotate, scroll or pinch to zoom.'"
        ></div>

        <!-- Bottom Angle Presets & Gesture Hint -->
        @if (!isLoading() && !contextLost()) {
          <div class="pointer-events-none absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-between gap-2">
            <div
              class="pointer-events-auto inline-flex items-center gap-0.5 rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 shadow-xs"
              role="group"
              aria-label="3D camera angle presets"
            >
              @for (preset of viewPresets; track preset.id) {
                <button
                  type="button"
                  (click)="selectPreset(preset.id)"
                  [attr.aria-pressed]="activePreset() === preset.id"
                  [attr.data-testid]="'viewer-preset-' + preset.id"
                  class="whitespace-nowrap shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="activePreset() === preset.id"
                  [class.text-[#FAF8F5]]="activePreset() === preset.id"
                  [class.text-[#5C554C]]="activePreset() !== preset.id"
                >
                  {{ prefs.t(preset.labelKey) }}
                </button>
              }
            </div>
            <span
              class="hidden sm:inline-block rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-medium tracking-[0.04em] text-[#5C554C]"
            >
              Drag to orbit 360° · Pinch or scroll to zoom
            </span>
          </div>
        }

        <!-- Context Lost Recovery Overlay -->
        @if (contextLost()) {
          <div
            class="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#F4F1EC] px-6 text-center"
          >
            <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px] text-[#B08948]">
              warning_amber
            </mat-icon>
            <p class="mt-2 font-display text-2xl text-[#171513]">3D View Interrupted</p>
            <div class="mt-4 flex items-center gap-2">
              <button
                type="button"
                (click)="retry3D()"
                class="rounded-xl bg-[#171513] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] cursor-pointer"
              >
                Retry 3D
              </button>
              <button
                type="button"
                (click)="setViewMode('photo')"
                class="rounded-xl border border-[#171513]/20 bg-[#FAF8F5] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#171513] cursor-pointer"
              >
                Studio Photo
              </button>
            </div>
          </div>
        }

        <!-- Loading Progress Overlay -->
        @if (isLoading()) {
          <div
            class="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#EFEAE2]/92 px-6 text-center"
            role="status"
          >
            <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Loading 3D Asset
            </p>
            <p class="mt-1 font-display text-2xl text-[#171513]">{{ product().name }}</p>
            <div class="mt-4 h-1 w-44 overflow-hidden rounded-full bg-[#171513]/10">
              <div
                class="h-full bg-[#B08948] transition-all duration-200"
                [style.width.%]="loadingProgress()"
              ></div>
            </div>
          </div>
        }
      }
    </div>

    @if (product().modelRepresentation === 'exact') {
      <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-emerald-900">
        <p class="flex items-center gap-1.5 font-medium">
          <mat-icon class="!h-3.5 !w-3.5 !text-[14px] text-emerald-700">verified</mat-icon>
          <span>{{ prefs.t('exactModelBadge') }}</span>
        </p>
        <a
          routerLink="/asset-credits"
          class="font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#171513] whitespace-nowrap shrink-0"
        >
          {{ prefs.t('assetCredits') }}
        </a>
      </div>
    } @else {
      <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#686259]">
        <p class="flex items-center gap-1.5">
          <mat-icon class="!h-3.5 !w-3.5 !text-[14px] text-[#8E6C34]">info</mat-icon>
          <span>{{ prefs.t('illustrativePreviewNotice') }}</span>
        </p>
        <a
          routerLink="/asset-credits"
          class="font-semibold text-[#8E6C34] underline underline-offset-2 hover:text-[#171513] whitespace-nowrap shrink-0"
        >
          {{ prefs.t('assetCredits') }}
        </a>
      </div>
    }
  `,
})
export class Product3dViewer implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly assetLoader = inject(AssetLoader);
  protected readonly showroom = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);

  readonly product = input.required<Product>();
  readonly tintHex = input.required<string>();
  readonly stageHeightClass = input<string>('aspect-square w-full');

  private readonly canvasHost = viewChild<ElementRef<HTMLElement>>('canvasHost');
  private readonly viewerShell = viewChild<ElementRef<HTMLElement>>('viewerShell');

  protected readonly qualityModes = QUALITY_MODES;
  protected readonly viewPresets = VIEW_PRESETS;
  protected readonly viewMode = signal<'3d' | 'photo'>('3d');
  protected readonly activePreset = signal<ProductViewPreset>('front');
  protected readonly autoRotate = signal<boolean>(true);
  protected readonly isLoading = signal<boolean>(false);
  protected readonly loadingProgress = signal<number>(0);
  protected readonly viewerError = signal<boolean>(false);
  protected readonly contextLost = signal<boolean>(false);
  protected readonly isFullscreen = signal<boolean>(false);
  private readonly retryTick = signal<number>(0);

  private engine: ProductViewerEngine | null = null;
  private mountedProductId: string | null = null;
  private mountedRetry = -1;
  private mountNonce = 0;
  private destroyed = false;

  private lastSeenProductId: string | null = null;

  constructor() {
    // Reset per-product viewer error state when navigating to a different product
    effect(() => {
      const prod = this.product();
      if (this.lastSeenProductId !== null && this.lastSeenProductId !== prod.id) {
        untracked(() => {
          this.viewerError.set(false);
          this.contextLost.set(false);
          this.activePreset.set('front');
        });
      }
      this.lastSeenProductId = prod.id;
    });

    // Mount or reload engine when product, viewMode, or retryTick changes
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      const mode = this.viewMode();
      const prod = this.product();
      const err = this.viewerError();
      const tick = this.retryTick();

      if (mode !== '3d' || err) {
        untracked(() => this.teardown());
        return;
      }

      const host = this.canvasHost();
      if (!host) return;

      if (this.engine && this.mountedRetry === tick) {
        if (this.mountedProductId !== prod.id) {
          this.mountedProductId = prod.id;
          const tint = untracked(() => this.tintHex());
          void this.engine.loadProduct(prod, tint);
        }
        return;
      }

      untracked(() => {
        this.teardown();
        this.mountedProductId = prod.id;
        this.mountedRetry = tick;
        void this.mountEngine(host.nativeElement, prod, this.tintHex());
      });
    });

    // Live variant color tint updates on the loaded GLB
    effect(() => {
      const hex = this.tintHex();
      this.engine?.setTintHex(hex);
    });

    // Sync adaptive quality profile
    effect(() => {
      const quality = this.showroom.qualityProfile();
      this.engine?.setQualityProfile(quality);
    });
  }

  protected qualityLabel(q: QualityProfile): string {
    return QUALITY_PROFILE_LABELS[q];
  }

  protected setViewMode(mode: '3d' | 'photo'): void {
    this.viewMode.set(mode);
  }

  protected selectPreset(preset: ProductViewPreset): void {
    this.activePreset.set(preset);
    this.autoRotate.set(false);
    this.engine?.setViewPreset(preset);
  }

  protected toggleAutoRotate(): void {
    const next = !this.autoRotate();
    this.autoRotate.set(next);
    this.engine?.setAutoRotate(next);
  }

  protected zoom(factor: number): void {
    this.engine?.zoomBy(factor);
  }

  protected resetCamera(): void {
    this.activePreset.set('front');
    this.engine?.resetView();
  }

  protected retry3D(): void {
    this.viewerError.set(false);
    this.contextLost.set(false);
    this.viewMode.set('3d');
    this.retryTick.update((n) => n + 1);
  }

  protected toggleFullscreen(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const shell = this.viewerShell()?.nativeElement;
    if (!shell) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {
        this.onFullscreenChange();
      });
    } else {
      void shell.requestFullscreen?.().catch(() => {
        this.onFullscreenChange();
      });
    }
  }

  protected onFullscreenChange(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const shell = this.viewerShell()?.nativeElement;
    this.isFullscreen.set(Boolean(shell && document.fullscreenElement === shell));
    this.engine?.handleResize();
  }

  private async mountEngine(
    container: HTMLElement,
    product: Product,
    tintHex: string,
  ): Promise<void> {
    const nonce = ++this.mountNonce;
    this.isLoading.set(true);
    this.loadingProgress.set(10);

    try {
      const { ProductViewerEngine: ViewerCtor } = await import(
        '../showroom/three/product-viewer-engine'
      );
      if (this.destroyed || nonce !== this.mountNonce) return;

      const instance = new ViewerCtor(
        container,
        this.assetLoader,
        {
          onLoadingProgress: (loading, progress) => {
            this.isLoading.set(loading);
            this.loadingProgress.set(progress);
          },
          onWebglError: () => {
            this.isLoading.set(false);
            this.viewerError.set(true);
          },
          onContextLost: () => {
            this.contextLost.set(true);
          },
          onContextRestored: () => {
            this.contextLost.set(false);
          },
        },
        this.showroom.qualityProfile(),
      );

      const ok = instance.init(product, tintHex);
      if (!ok || this.destroyed || nonce !== this.mountNonce) {
        instance.dispose();
        return;
      }

      this.engine = instance;
      instance.setAutoRotate(this.autoRotate());
    } catch {
      if (!this.destroyed && nonce === this.mountNonce) {
        this.isLoading.set(false);
        this.viewerError.set(true);
      }
    }
  }

  private teardown(): void {
    this.mountNonce++;
    if (this.engine) {
      this.engine.dispose();
      this.engine = null;
    }
    this.mountedProductId = null;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.teardown();
  }
}
