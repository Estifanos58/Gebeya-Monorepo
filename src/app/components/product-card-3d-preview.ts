import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { Vec3Tuple } from '../models/marketplace';
import { Card3dPreviewPool } from '../services/card-3d-preview-pool';

/**
 * Live auto-rotating 3D product preview canvas for category discovery cards.
 * Connects to the shared singleton Card3dPreviewPool with IntersectionObserver
 * visibility gating and seamless 2D photography fallback when WebGL is unavailable.
 */
@Component({
  selector: 'app-product-card-3d-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block h-full w-full overflow-hidden',
    '(mouseenter)': 'onHoverChange(true)',
    '(mouseleave)': 'onHoverChange(false)',
  },
  template: `
    <div class="relative h-full w-full bg-gradient-to-b from-[#F5F0E8] via-[#EFE9DF] to-[#E6DDD0]">
      <!-- 2D photographic fallback stays underneath until first 3D frame renders -->
      @if (!imgFailed() && (!ready3d() || failed3d())) {
        <img
          [src]="fallbackImageUrl()"
          [alt]="altText()"
          referrerpolicy="no-referrer"
          loading="lazy"
          (error)="imgFailed.set(true)"
          class="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
          [class.opacity-0]="ready3d() && !failed3d()"
        />
      }

      @if (!failed3d()) {
        <canvas
          #previewCanvas
          width="420"
          height="315"
          class="relative z-10 h-full w-full transition-opacity duration-500"
          [class.opacity-100]="ready3d()"
          [class.opacity-0]="!ready3d()"
          [attr.aria-label]="'Rotating 3D preview of ' + altText()"
        ></canvas>
      }
    </div>
  `,
})
export class ProductCard3dPreview implements AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly pool = inject(Card3dPreviewPool);

  readonly modelUrl = input.required<string>();
  readonly tintHex = input<string>('#E5DDD1');
  readonly targetDimensionsM = input<Vec3Tuple | undefined>(undefined);
  readonly fallbackImageUrl = input.required<string>();
  readonly altText = input.required<string>();

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');

  protected readonly ready3d = signal(false);
  protected readonly failed3d = signal(false);
  protected readonly imgFailed = signal(false);

  private registrationId = -1;
  private observer: IntersectionObserver | null = null;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      this.failed3d.set(true);
      return;
    }

    this.registrationId = this.pool.register({
      canvas,
      modelUrl: this.modelUrl(),
      tintHex: this.tintHex(),
      targetDimensionsM: this.targetDimensionsM(),
      onReady: () => this.ready3d.set(true),
      onError: () => this.failed3d.set(true),
    });

    if (this.registrationId < 0) {
      this.failed3d.set(true);
      return;
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          const visible = Boolean(entry?.isIntersecting);
          if (this.registrationId >= 0) {
            this.pool.setVisibility(this.registrationId, visible);
          }
        },
        { rootMargin: '80px 0px', threshold: 0.01 },
      );
      this.observer.observe(this.hostRef.nativeElement);
    } else {
      // Fallback only in environments lacking IntersectionObserver
      this.pool.setVisibility(this.registrationId, true);
    }
  }

  protected onHoverChange(hovered: boolean): void {
    if (this.registrationId >= 0) {
      this.pool.setHovered(this.registrationId, hovered);
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.registrationId >= 0) {
      this.pool.unregister(this.registrationId);
      this.registrationId = -1;
    }
  }
}
