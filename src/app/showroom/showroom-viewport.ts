import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { WebglFallback } from '../components/webgl-fallback';
import {
  CategorySlug,
  Product,
  SHOWROOM_TEMPLATE_LABELS,
  Vendor,
} from '../models/marketplace';
import { AssetLoader } from '../services/asset-loader';
import { CatalogRepository } from '../services/catalog';
import { ShowroomStore } from '../services/showroom-store';
import type { SceneDescriptor, ShowroomEngine } from './three/showroom-engine';

@Component({
  selector: 'app-showroom-viewport',
  imports: [MatIconModule, WebglFallback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onKeydown($event)',
  },
  template: `
    <div
      class="relative w-full overflow-hidden bg-[#EAE4DA] select-none"
      [class]="heightClass()"
      aria-label="Interactive 3D showroom environment"
    >
      @if (showroom.webglUnavailable()) {
        <app-webgl-fallback [vendor]="mode() === 'vendor' ? vendor() : null" />
      } @else {
        <!-- WebGL Canvas Host -->
        <div
          #canvasHost
          class="h-full w-full cursor-grab active:cursor-grabbing"
          role="application"
          [attr.aria-label]="sceneAriaLabel()"
        ></div>

        <!-- Projected Architectural Category Gateways (Grand Atrium Mode) -->
        @if (mode() === 'atrium' && showroom.showHotspots() && !showroom.isLoadingScene()) {
          <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            @for (gw of showroom.gateways(); track gw.categorySlug) {
              @if (gw.visible) {
                <button
                  type="button"
                  (click)="enterCategoryGateway(gw.categorySlug)"
                  class="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#C9A259]/75 bg-[#171513]/92 px-3 py-1.5 text-left text-[#FAF8F5] shadow-md transition-transform duration-150 hover:scale-105 hover:border-[#F0D59C] cursor-pointer"
                  [style.left.px]="gw.x"
                  [style.top.px]="gw.y"
                  [attr.aria-label]="'Enter ' + gw.label + ' category'"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#E4C992]">
                    door_front
                  </mat-icon>
                  <span class="text-[11px] font-semibold uppercase tracking-[0.12em]">
                    {{ gw.label }}
                  </span>
                  <span class="tabular-nums text-[10px] text-[#D7CEBF]">
                    {{ gw.vendorCount }} houses
                  </span>
                </button>
              }
            }
          </div>
        }

        <!-- Projected Clickable Product Hotspots -->
        @if (showroom.showHotspots() && !showroom.isLoadingScene()) {
          <div class="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            @for (spot of showroom.hotspots(); track spot.productId) {
              @if (spot.visible) {
                <button
                  type="button"
                  (click)="onHotspotClick(spot.productId)"
                  class="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-left shadow-sm transition-all duration-150 hover:scale-105 cursor-pointer"
                  [class.bg-[#171513]]="showroom.selectedProductId() === spot.productId"
                  [class.text-[#FAF8F5]]="showroom.selectedProductId() === spot.productId"
                  [class.border-[#C9A259]]="showroom.selectedProductId() === spot.productId"
                  [class.bg-[#FAF8F5]/95]="showroom.selectedProductId() !== spot.productId"
                  [class.text-[#171513]]="showroom.selectedProductId() !== spot.productId"
                  [class.border-[#171513]/20]="showroom.selectedProductId() !== spot.productId"
                  [style.left.px]="spot.x"
                  [style.top.px]="spot.y"
                  [attr.aria-label]="'Inspect ' + spot.name"
                >
                  <span
                    class="h-2 w-2 shrink-0 rounded-full"
                    [style.backgroundColor]="accentColor()"
                  ></span>
                  <span class="max-w-[145px] truncate text-[11px] font-medium">
                    {{ spot.name }}
                  </span>
                  <span
                    class="tabular-nums text-[11px] font-semibold"
                    [class.text-[#E4C992]]="showroom.selectedProductId() === spot.productId"
                    [class.text-[#947034]]="showroom.selectedProductId() !== spot.productId"
                  >
                    \${{ spot.price.toLocaleString() }}
                  </span>
                </button>
              }
            }
          </div>
        }

        <!-- Subtle Hover Indicator when Hotspots are Hidden -->
        @if (!showroom.showHotspots() && showroom.hoveredProduct(); as hovered) {
          <div
            class="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2 text-xs shadow-md"
          >
            <span class="font-medium text-[#171513]">{{ hovered.name }}</span>
            <span class="mx-2 text-[#686259]">·</span>
            <span class="tabular-nums font-semibold text-[#947034]">
              \${{ hovered.price.toLocaleString() }}
            </span>
          </div>
        }

        <!-- Collapsible Bottom HUD Control Dock (Solid opaque surface, no backdrop-filter over WebGL) -->
        @if (!showroom.isLoadingScene()) {
          <div
            class="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3 sm:px-6"
          >
            @if (showroom.dockCollapsed()) {
              <button
                type="button"
                (click)="showroom.toggleDockCollapsed()"
                class="pointer-events-auto inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#171513] shadow-md hover:border-[#B08948] cursor-pointer"
                aria-label="Show 3D camera controls"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#B08948]">
                  tune
                </mat-icon>
                <span>Show Controls (H)</span>
              </button>
            } @else {
              <div
                class="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] px-2.5 py-2 shadow-md"
                role="toolbar"
                aria-label="3D showroom navigation controls"
              >
                @if (mode() === 'atrium') {
                  <button
                    type="button"
                    (click)="showroom.resetCameraView()"
                    class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] transition-colors cursor-pointer"
                    [class.bg-[#171513]]="showroom.activeAtriumCategory() === null"
                    [class.text-[#FAF8F5]]="showroom.activeAtriumCategory() === null"
                    [class.text-[#171513]]="showroom.activeAtriumCategory() !== null"
                    [class.hover:bg-[#171513]/6]="showroom.activeAtriumCategory() !== null"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                      account_balance
                    </mat-icon>
                    <span>Atrium</span>
                  </button>

                  @for (cat of categories; track cat.slug) {
                    <button
                      type="button"
                      (click)="showroom.focusAtriumCategory(cat.slug)"
                      class="hidden sm:inline-flex items-center whitespace-nowrap shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
                      [class.bg-[#171513]]="showroom.activeAtriumCategory() === cat.slug"
                      [class.text-[#FAF8F5]]="showroom.activeAtriumCategory() === cat.slug"
                      [class.text-[#524C44]]="showroom.activeAtriumCategory() !== cat.slug"
                      [class.hover:bg-[#171513]/6]="showroom.activeAtriumCategory() !== cat.slug"
                    >
                      {{ cat.shortLabel }}
                    </button>
                  }
                } @else {
                  <button
                    type="button"
                    (click)="showroom.resetCameraView()"
                    class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] transition-colors cursor-pointer"
                    [class.bg-[#171513]]="showroom.selectedProductId() === null"
                    [class.text-[#FAF8F5]]="showroom.selectedProductId() === null"
                    [class.text-[#171513]]="showroom.selectedProductId() !== null"
                    [class.hover:bg-[#171513]/6]="showroom.selectedProductId() !== null"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                      center_focus_strong
                    </mat-icon>
                    <span>Overview</span>
                  </button>

                  @for (item of activeSceneProducts(); track item.id) {
                    <button
                      type="button"
                      (click)="onHotspotClick(item.id)"
                      class="hidden sm:inline-flex items-center whitespace-nowrap shrink-0 max-w-[155px] truncate rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
                      [class.bg-[#171513]]="showroom.selectedProductId() === item.id"
                      [class.text-[#FAF8F5]]="showroom.selectedProductId() === item.id"
                      [class.text-[#524C44]]="showroom.selectedProductId() !== item.id"
                      [class.hover:bg-[#171513]/6]="showroom.selectedProductId() !== item.id"
                    >
                      {{ item.name }}
                    </button>
                  }
                }

                <span class="mx-0.5 h-5 w-px bg-[#171513]/12" aria-hidden="true"></span>

                <button
                  type="button"
                  (click)="showroom.toggleHotspots()"
                  class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-[#171513] hover:bg-[#171513]/6 transition-colors cursor-pointer"
                  [attr.aria-pressed]="showroom.showHotspots()"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#B08948]">
                    {{ showroom.showHotspots() ? 'label' : 'label_off' }}
                  </mat-icon>
                  <span>Labels</span>
                </button>

                <button
                  type="button"
                  (click)="showroom.toggleDockCollapsed()"
                  class="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl px-2 py-1.5 text-[11px] font-medium text-[#686259] hover:text-[#171513] hover:bg-[#171513]/6 transition-colors cursor-pointer"
                  aria-label="Hide controls"
                  title="Hide controls (H)"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">
                    visibility_off
                  </mat-icon>
                </button>
              </div>
            }
          </div>
        }

        <!-- Architectural Loading Overlay -->
        @if (showroom.isLoadingScene()) {
          <div
            class="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#F4F1EC] px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <p class="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B08948]">
              {{ loadingSubtitle() }}
            </p>
            <h2 class="mt-2 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
              {{ loadingTitle() }}
            </h2>
            <p class="mt-2 text-xs text-[#686259]">
              {{ showroom.loadingLabel() }}
            </p>
            <div class="mt-5 h-1 w-56 overflow-hidden rounded-full bg-[#171513]/10">
              <div
                class="h-full bg-[#B08948] transition-all duration-300"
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
  private readonly catalog = inject(CatalogRepository);
  protected readonly showroom = inject(ShowroomStore);
  private readonly assetLoader = inject(AssetLoader);
  private readonly router = inject(Router);

  readonly mode = input<'atrium' | 'vendor'>('atrium');
  readonly vendor = input<Vendor | null>(null);
  readonly heightClass = input<string>('h-[72vh] min-h-[520px] max-h-[780px]');

  private readonly canvasHost = viewChild<ElementRef<HTMLElement>>('canvasHost');

  protected readonly categories = this.catalog.getCategories();

  protected readonly activeSceneProducts = computed<readonly Product[]>(() => {
    if (this.mode() === 'vendor') {
      const house = this.vendor();
      return house ? this.catalog.getFeatured3DProductsForVendor(house) : [];
    }
    return this.catalog.getFeaturedAtriumProducts();
  });

  protected readonly accentColor = computed(() => {
    if (this.mode() === 'vendor' && this.vendor()) {
      return this.vendor()!.secondaryColor || '#B08948';
    }
    return '#B08948';
  });

  protected readonly loadingTitle = computed(() =>
    this.mode() === 'vendor' && this.vendor()
      ? this.vendor()!.name
      : 'Gebeya Grand Atrium',
  );

  protected readonly loadingSubtitle = computed(() => {
    if (this.mode() === 'vendor' && this.vendor()) {
      return SHOWROOM_TEMPLATE_LABELS[this.vendor()!.showroomTemplate];
    }
    return '3D Virtual Marketplace';
  });

  protected readonly sceneAriaLabel = computed(() =>
    this.mode() === 'vendor' && this.vendor()
      ? `Interactive 3D showroom for ${this.vendor()!.name}. Drag to orbit, scroll to zoom, click displays to inspect.`
      : 'Interactive 3D Gebeya Grand Atrium. Drag to orbit, click category gateways or featured displays.',
  );

  private activeSceneKey: string | null = null;
  private engine: ShowroomEngine | null = null;
  private mountNonce = 0;
  private destroyed = false;

  constructor() {
    // Scene lifecycle effect: strictly disposes old scene whenever mode or vendor slug changes
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      if (this.showroom.webglUnavailable()) return;

      const hostRef = this.canvasHost();
      const currentMode = this.mode();
      const currentVendor = this.vendor();
      if (!hostRef) return;
      if (currentMode === 'vendor' && !currentVendor) return;

      const nextKey =
        currentMode === 'atrium' ? 'atrium' : `vendor:${currentVendor!.slug}`;
      if (this.activeSceneKey === nextKey) {
        return;
      }

      untracked(() => {
        this.teardownEngine();
        this.activeSceneKey = nextKey;
        const descriptor = this.buildSceneDescriptor(currentMode, currentVendor);
        void this.mountEngine(hostRef.nativeElement, descriptor);
      });
    });

    // Sync selected product highlight & inspection camera flight
    effect(() => {
      const productId = this.showroom.selectedProductId();
      if (!this.engine) return;
      this.engine.setSelectedProduct(productId);
      if (productId) {
        this.engine.flyToProduct(productId);
      }
    });

    // Sync Grand Atrium category gateway camera focus
    effect(() => {
      const categorySlug = this.showroom.activeAtriumCategory();
      this.showroom.cameraResetNonce();
      if (!this.engine) return;

      if (untracked(() => this.mode()) === 'atrium' && categorySlug) {
        const category = this.catalog.getCategoryBySlug(categorySlug);
        if (category) {
          this.engine.flyToCamera(
            category.gatewayCameraPosition,
            category.gatewayCameraTarget,
          );
          return;
        }
      }
      if (!untracked(() => this.showroom.selectedProductId())) {
        this.engine.flyToDefault();
      }
    });

    // Sync hotspot visibility
    effect(() => {
      const enabled = this.showroom.showHotspots();
      this.engine?.setHotspotsEnabled(enabled);
    });

    // Sync live 3D colorway material tinting
    effect(() => {
      const variantsMap = this.showroom.selectedVariantByProduct();
      if (!this.engine) return;
      const products = untracked(() => this.activeSceneProducts());
      for (const product of products) {
        const variantId = variantsMap[product.id];
        const variant = product.variants.find((v) => v.id === variantId);
        if (variant) {
          this.engine.setProductTint(product.id, variant.threeTintHex);
        }
      }
    });
  }

  private buildSceneDescriptor(
    mode: 'atrium' | 'vendor',
    vendor: Vendor | null,
  ): SceneDescriptor {
    if (mode === 'vendor' && vendor) {
      return {
        mode: 'vendor',
        vendor,
        featuredProducts: this.catalog.getFeatured3DProductsForVendor(vendor),
      };
    }

    const categories = this.catalog.getCategories();
    const countsByCategory = {} as Record<
      CategorySlug,
      { vendors: number; products: number }
    >;
    for (const summary of this.catalog.getCategorySummaries()) {
      countsByCategory[summary.category.slug] = {
        vendors: summary.vendorCount,
        products: summary.productCount,
      };
    }

    return {
      mode: 'atrium',
      categories,
      countsByCategory,
      totalVendorCount: this.catalog.getVendorCount(),
      featuredProducts: this.catalog.getFeaturedAtriumProducts(),
    };
  }

  private async mountEngine(
    container: HTMLElement,
    descriptor: SceneDescriptor,
  ): Promise<void> {
    const nonce = ++this.mountNonce;
    this.showroom.setLoadingState(
      true,
      12,
      descriptor.mode === 'atrium'
        ? 'Initializing Grand Atrium renderer'
        : `Initializing ${descriptor.vendor.name} showroom`,
    );

    try {
      const { ShowroomEngine: EngineCtor } = await import('./three/showroom-engine');
      if (this.destroyed || nonce !== this.mountNonce) {
        return;
      }

      const instance = new EngineCtor(
        container,
        (vendorId: string) =>
          this.catalog.getVendorById(vendorId)?.name ?? 'Gebeya House',
        this.assetLoader,
        {
          onSelectProduct: (productId) => {
            this.showroom.selectProduct(productId);
          },
          onSelectCategoryGateway: (categorySlug) => {
            this.enterCategoryGateway(categorySlug);
          },
          onHoverProduct: (productId) => {
            this.showroom.setHoveredProduct(productId);
          },
          onHotspotsUpdated: (spots) => {
            this.showroom.updateProjectedHotspots(spots);
          },
          onGatewaysUpdated: (gws) => {
            this.showroom.updateProjectedGateways(gws);
          },
          onLoadingProgress: (loading, progress, label) => {
            this.showroom.setLoadingState(loading, progress, label);
          },
          onWebglError: () => {
            this.showroom.markWebglUnavailable();
          },
        },
      );

      const ok = instance.init(descriptor);
      if (!ok) {
        instance.dispose();
        return;
      }

      if (this.destroyed || nonce !== this.mountNonce) {
        instance.dispose();
        return;
      }

      this.engine = instance;
      this.engine.setHotspotsEnabled(this.showroom.showHotspots());

      // Apply any already-selected colorways immediately
      const variantsMap = this.showroom.selectedVariantByProduct();
      for (const product of descriptor.featuredProducts) {
        const chosenId = variantsMap[product.id];
        const variant = product.variants.find((v) => v.id === chosenId);
        if (variant) {
          this.engine.setProductTint(product.id, variant.threeTintHex);
        }
      }
    } catch {
      if (!this.destroyed && nonce === this.mountNonce) {
        this.showroom.markWebglUnavailable();
      }
    }
  }

  private teardownEngine(): void {
    this.mountNonce++;
    if (this.engine) {
      this.engine.dispose();
      this.engine = null;
      this.showroom.recordSceneDisposed();
    }
    this.activeSceneKey = null;
    this.showroom.clearSceneOverlays();
  }

  protected onHotspotClick(productId: string): void {
    this.showroom.selectProduct(productId);
    this.engine?.flyToProduct(productId);
  }

  protected enterCategoryGateway(categorySlug: CategorySlug): void {
    this.showroom.closeProductDetail();
    void this.router.navigate(['/categories', categorySlug]);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      this.showroom.toggleDockCollapsed();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.teardownEngine();
  }
}
