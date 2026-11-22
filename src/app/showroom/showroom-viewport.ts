import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { WebglFallback } from '../components/webgl-fallback';
import { AssetLoader } from '../services/asset-loader';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';
import type { ShowroomEngine } from './three/showroom-engine';

@Component({
  selector: 'app-showroom-viewport',
  imports: [MatIconModule, WebglFallback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative w-screen h-screen overflow-hidden bg-[#eae4da]">
      @if (showroom.webglUnavailable()) {
        <app-webgl-fallback />
      } @else {
        <!-- Isolated WebGL Canvas Host (outside Angular UI overlays) -->
        <div
          #canvasHost
          class="w-full h-full select-none"
          aria-label="Gebeya 3D interactive virtual showroom canvas"
        ></div>

        <!-- Semantic DOM Projected Product Hotspots (Zero Pulsing Dots) -->
        @if (!showroom.isLoadingScene() && showroom.showHotspots()) {
          <div class="pointer-events-none fixed inset-0 z-10 overflow-hidden">
            @for (pin of showroom.hotspots(); track pin.productId) {
              @if (pin.visible) {
                <button
                  type="button"
                  (click)="onHotspotClick(pin.productId)"
                  (mouseenter)="showroom.setHoveredProduct(pin.productId)"
                  (mouseleave)="showroom.setHoveredProduct(null)"
                  class="pointer-events-auto absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 group cursor-pointer"
                  [style.transform]="'translate3d(' + pin.x + 'px, ' + pin.y + 'px, 0) translate(-50%, -50%)'"
                  [attr.aria-label]="'Inspect ' + pin.name + ' by ' + pin.vendorName + ', $' + pin.price"
                >
                  <span
                    class="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border transition-all duration-150 shadow-sm whitespace-nowrap"
                    [class.bg-[#171513]]="
                      showroom.selectedProductId() === pin.productId ||
                      showroom.hoveredProductId() === pin.productId
                    "
                    [class.text-[#faf8f5]]="
                      showroom.selectedProductId() === pin.productId ||
                      showroom.hoveredProductId() === pin.productId
                    "
                    [class.border-[#c9a259]]="
                      showroom.selectedProductId() === pin.productId ||
                      showroom.hoveredProductId() === pin.productId
                    "
                    [class.bg-[#faf8f5]/94]="
                      showroom.selectedProductId() !== pin.productId &&
                      showroom.hoveredProductId() !== pin.productId
                    "
                    [class.text-[#171513]]="
                      showroom.selectedProductId() !== pin.productId &&
                      showroom.hoveredProductId() !== pin.productId
                    "
                    [class.border-[#171513]/15]="
                      showroom.selectedProductId() !== pin.productId &&
                      showroom.hoveredProductId() !== pin.productId
                    "
                  >
                    <span
                      class="w-1.5 h-1.5 rounded-full bg-[#b08948] shrink-0"
                      aria-hidden="true"
                    ></span>
                    <span class="text-[11px] font-semibold tracking-tight">
                      {{ pin.name }}
                    </span>
                    <span
                      class="text-[11px] tabular-nums"
                      [class.text-[#e2be79]]="
                        showroom.selectedProductId() === pin.productId ||
                        showroom.hoveredProductId() === pin.productId
                      "
                      [class.text-[#686259]]="
                        showroom.selectedProductId() !== pin.productId &&
                        showroom.hoveredProductId() !== pin.productId
                      "
                    >
                      \${{ pin.price }}
                    </span>
                  </span>
                </button>
              }
            }
          </div>
        }

        <!-- Quiet Architectural Zone Title Plaque (Top-Left below Top Bar, Zero Obstruction) -->
        @if (!showroom.isLoadingScene() && !showroom.directoryOpen()) {
          <div
            class="pointer-events-none fixed top-20 left-5 sm:left-8 z-10 max-w-xs hidden sm:block"
          >
            <p class="text-[11px] font-medium text-[#686259]">
              {{ showroom.activeZone().vendorName }}
            </p>
            <h1 class="font-display text-2xl font-semibold text-[#171513] leading-tight">
              {{ showroom.activeZone().title }}
            </h1>
            <p class="text-[11px] text-[#686259] mt-1">
              Drag to orbit · Scroll to zoom · Click any piece to inspect
            </p>
          </div>
        }

        <!-- Hover Tooltip When Labels Are Hidden -->
        @if (
          !showroom.isLoadingScene() &&
          !showroom.showHotspots() &&
          hoveredProductInfo();
          as hovered
        ) {
          <div
            class="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg bg-[#171513]/92 text-[#faf8f5] border border-white/10 text-xs flex items-center gap-2 whitespace-nowrap"
          >
            <span class="font-semibold">{{ hovered.name }}</span>
            <span class="text-[#a69f95]">·</span>
            <span class="text-[#e2be79] tabular-nums">\${{ hovered.price }}</span>
          </div>
        }

        <!-- Architectural Loading Curtain -->
        @if (showroom.isLoadingScene()) {
          <div
            class="fixed inset-0 z-50 bg-[#f4f1ec] flex flex-col items-center justify-center px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <p class="text-xs font-medium text-[#785c2b] tracking-wide mb-2">
              Virtual Flagship Showroom
            </p>
            <h1 class="font-display text-4xl sm:text-5xl font-semibold text-[#171513]">
              Gebeya 3D
            </h1>
            <p class="text-xs text-[#686259] mt-3">
              {{ showroom.loadingLabel() }}
            </p>
            <div class="w-56 h-1 bg-[#171513]/10 rounded-full overflow-hidden mt-5">
              <div
                class="h-full bg-[#b08948] transition-all duration-200"
                [style.width.%]="showroom.loadingProgress()"
              ></div>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class ShowroomViewport implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly showroom = inject(ShowroomStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly assetLoader = inject(AssetLoader);

  private readonly canvasHost = viewChild<ElementRef<HTMLElement>>('canvasHost');
  private engine: ShowroomEngine | null = null;
  private destroyed = false;

  protected readonly hoveredProductInfo = computed(() => this.showroom.hoveredProduct());

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      void this.mountEngine();
    });

    // React to zone teleports & camera resets
    effect(() => {
      const zone = this.showroom.activeZone();
      const _nonce = this.showroom.cameraResetNonce();
      const selected = this.showroom.selectedProduct();
      if (!this.engine) return;

      if (selected) {
        this.engine.flyToCamera(
          selected.inspectCameraPosition,
          selected.inspectCameraTarget,
        );
      } else {
        this.engine.flyToCamera(zone.cameraPosition, zone.cameraTarget);
      }
      void _nonce;
    });

    // React to selected product highlight
    effect(() => {
      const selectedId = this.showroom.selectedProductId();
      this.engine?.setSelectedProduct(selectedId);
    });

    // React to hotspot visibility toggle
    effect(() => {
      const enabled = this.showroom.showHotspots();
      this.engine?.setHotspotsEnabled(enabled);
    });

    // React to live variant color changes (tints 3D product materials in real time)
    effect(() => {
      const variantMap = this.showroom.selectedVariantByProduct();
      if (!this.engine) return;
      for (const product of this.catalog.getProducts()) {
        const chosenId = variantMap[product.id];
        const variant = product.variants.find((v) => v.id === chosenId);
        if (variant) {
          this.engine.setProductTint(product.id, variant.threeTintHex);
        }
      }
    });
  }

  private async mountEngine(): Promise<void> {
    const hostEl = this.canvasHost()?.nativeElement;
    if (!hostEl) return;

    this.showroom.setLoadingState(true, 18, 'Loading 3D showroom engine');
    try {
      const { ShowroomEngine } = await import('./three/showroom-engine');
      if (this.destroyed) return;

      this.engine = new ShowroomEngine(
        hostEl,
        this.catalog.getProducts(),
        (vendorId) => this.catalog.getVendorById(vendorId).name,
        this.assetLoader,
        {
          onSelectProduct: (id) => this.showroom.selectProduct(id),
          onHoverProduct: (id) => this.showroom.setHoveredProduct(id),
          onHotspotsUpdated: (pins) => this.showroom.updateProjectedHotspots(pins),
          onLoadingProgress: (loading, progress, label) =>
            this.showroom.setLoadingState(loading, progress, label),
          onWebglError: () => this.showroom.markWebglUnavailable(),
        },
      );

      const ok = this.engine.init(this.showroom.activeZone());
      if (ok) {
        this.engine.setHotspotsEnabled(this.showroom.showHotspots());
      }
    } catch {
      if (!this.destroyed) {
        this.showroom.markWebglUnavailable();
      }
    }
  }

  protected onHotspotClick(productId: string): void {
    this.showroom.selectProduct(productId);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.engine?.dispose();
    this.engine = null;
  }
}
