import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  CategorySlug,
  Product,
  ProjectedGateway,
  ProjectedHotspot,
  QualityProfile,
  RenderMetrics,
} from '../models/marketplace';
import {
  detectDeviceCapabilities,
  recommendQualityProfile,
} from '../showroom/three/render-quality';
import { CatalogRepository } from './catalog';

const PREFS_STORAGE_KEY = 'gebeya3d_showroom_prefs_v3';

interface ShowroomPrefs {
  showHotspots: boolean;
  qualityProfile: QualityProfile;
  qualityAutoDetected?: boolean;
  showPerfOverlay: boolean;
}

const INITIAL_METRICS: RenderMetrics = {
  profile: 'balanced',
  dpr: 1,
  frameTimeMs: 0,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  shadowsEnabled: true,
  paused: false,
  isSoftwareGl: false,
};

@Injectable({ providedIn: 'root' })
export class ShowroomStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedProductId = signal<string | null>(null);
  readonly hoveredProductId = signal<string | null>(null);
  readonly activeAtriumCategory = signal<CategorySlug | null>(null);

  readonly showHotspots = signal<boolean>(true);
  readonly dockCollapsed = signal<boolean>(false);
  readonly cartOpen = signal<boolean>(false);
  readonly searchOpen = signal<boolean>(false);

  /** Adaptive 3D quality profile: high | balanced | lite */
  readonly qualityProfile = signal<QualityProfile>('balanced');
  readonly qualityAutoDetected = signal<boolean>(true);
  readonly showPerfOverlay = signal<boolean>(false);
  readonly renderMetrics = signal<RenderMetrics>(INITIAL_METRICS);

  /** Explicit 2D browsing toggle + WebGL error / recoverable context-loss states */
  readonly browse2DMode = signal<boolean>(false);
  readonly webglUnavailable = signal<boolean>(false);
  readonly contextLost = signal<boolean>(false);
  readonly retryNonce = signal<number>(0);

  readonly isLoadingScene = signal<boolean>(false);
  readonly loadingProgress = signal<number>(0);
  readonly loadingLabel = signal<string>('Preparing 3D showroom');

  readonly cameraResetNonce = signal<number>(0);
  readonly hotspots = signal<ProjectedHotspot[]>([]);
  readonly gateways = signal<ProjectedGateway[]>([]);
  readonly toastMessage = signal<string | null>(null);

  /** Tracks active colorway variant per product for live 3D material tinting */
  readonly selectedVariantByProduct = signal<Record<string, string>>({});

  /** Tracks disposed 3D scenes for clean lifecycle verification */
  readonly disposedSceneCount = signal<number>(0);

  readonly selectedProduct = computed<Product | null>(() => {
    const id = this.selectedProductId();
    return id ? (this.catalog.getProductById(id) ?? null) : null;
  });

  readonly hoveredProduct = computed<Product | null>(() => {
    const id = this.hoveredProductId();
    return id ? (this.catalog.getProductById(id) ?? null) : null;
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.qualityProfile.set(recommendQualityProfile(detectDeviceCapabilities()));
      this.qualityAutoDetected.set(true);
    }
    this.hydratePreferences();

    const initialVariants: Record<string, string> = {};
    for (const product of this.catalog.getProducts()) {
      if (product.variants.length > 0) {
        initialVariants[product.id] = product.variants[0].id;
      }
    }
    this.selectedVariantByProduct.set(initialVariants);
  }

  selectProduct(productId: string): void {
    const product = this.catalog.getProductById(productId);
    if (!product) return;
    this.cartOpen.set(false);
    this.searchOpen.set(false);
    this.selectedProductId.set(productId);
  }

  closeProductDetail(): void {
    this.selectedProductId.set(null);
  }

  setHoveredProduct(productId: string | null): void {
    if (this.hoveredProductId() !== productId) {
      this.hoveredProductId.set(productId);
    }
  }

  focusAtriumCategory(slug: CategorySlug | null): void {
    this.selectedProductId.set(null);
    this.activeAtriumCategory.set(slug);
    this.cameraResetNonce.update((n) => n + 1);
  }

  resetCameraView(): void {
    this.selectedProductId.set(null);
    this.activeAtriumCategory.set(null);
    this.cameraResetNonce.update((n) => n + 1);
  }

  setProductVariant(productId: string, variantId: string): void {
    this.selectedVariantByProduct.update((map) => ({
      ...map,
      [productId]: variantId,
    }));
  }

  setQualityProfile(profile: QualityProfile): void {
    this.qualityProfile.set(profile);
    this.qualityAutoDetected.set(false);
    this.persistPreferences();
  }

  resetQualityToAuto(): void {
    const recommended = isPlatformBrowser(this.platformId)
      ? recommendQualityProfile(detectDeviceCapabilities())
      : 'balanced';
    this.qualityProfile.set(recommended);
    this.qualityAutoDetected.set(true);
    this.persistPreferences();
  }

  togglePerfOverlay(): void {
    this.showPerfOverlay.update((v) => !v);
    this.persistPreferences();
  }

  updateRenderMetrics(metrics: RenderMetrics): void {
    this.renderMetrics.set(metrics);
  }

  setBrowse2DMode(enabled: boolean): void {
    this.browse2DMode.set(enabled);
    if (!enabled && this.contextLost()) {
      this.retryWebgl();
    }
  }

  toggleBrowse2DMode(): void {
    this.setBrowse2DMode(!this.browse2DMode());
  }

  toggleHotspots(): void {
    this.showHotspots.update((v) => !v);
    this.persistPreferences();
  }

  toggleDockCollapsed(): void {
    this.dockCollapsed.update((v) => !v);
  }

  openCart(): void {
    this.searchOpen.set(false);
    this.cartOpen.set(true);
  }

  closeCart(): void {
    this.cartOpen.set(false);
  }

  toggleCart(): void {
    if (this.cartOpen()) {
      this.closeCart();
    } else {
      this.openCart();
    }
  }

  openSearch(): void {
    this.cartOpen.set(false);
    this.searchOpen.set(true);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
  }

  toggleSearch(): void {
    if (this.searchOpen()) {
      this.closeSearch();
    } else {
      this.openSearch();
    }
  }

  setLoadingState(loading: boolean, progress: number, label: string): void {
    this.isLoadingScene.set(loading);
    this.loadingProgress.set(progress);
    this.loadingLabel.set(label);
  }

  markWebglUnavailable(): void {
    this.webglUnavailable.set(true);
    this.isLoadingScene.set(false);
  }

  markContextLost(): void {
    this.contextLost.set(true);
    this.isLoadingScene.set(false);
  }

  clearContextLost(): void {
    this.contextLost.set(false);
  }

  retryWebgl(): void {
    this.webglUnavailable.set(false);
    this.contextLost.set(false);
    this.browse2DMode.set(false);
    this.retryNonce.update((n) => n + 1);
  }

  updateProjectedHotspots(list: ProjectedHotspot[]): void {
    this.hotspots.set(list);
  }

  updateProjectedGateways(list: ProjectedGateway[]): void {
    this.gateways.set(list);
  }

  clearSceneOverlays(): void {
    this.selectedProductId.set(null);
    this.hoveredProductId.set(null);
    this.hotspots.set([]);
    this.gateways.set([]);
  }

  recordSceneDisposed(): void {
    this.disposedSceneCount.update((n) => n + 1);
  }

  showToast(message: string): void {
    this.toastMessage.set(message);
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastMessage.set(null);
      this.toastTimer = null;
    }, 2800);
  }

  notify(message: string): void {
    this.showToast(message);
  }

  private hydratePreferences(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ShowroomPrefs>;
      if (typeof parsed.showHotspots === 'boolean') {
        this.showHotspots.set(parsed.showHotspots);
      }
      if (
        parsed.qualityProfile === 'high' ||
        parsed.qualityProfile === 'balanced' ||
        parsed.qualityProfile === 'lite'
      ) {
        this.qualityProfile.set(parsed.qualityProfile);
        this.qualityAutoDetected.set(Boolean(parsed.qualityAutoDetected));
      }
      if (typeof parsed.showPerfOverlay === 'boolean') {
        this.showPerfOverlay.set(parsed.showPerfOverlay);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private persistPreferences(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const prefs: ShowroomPrefs = {
        showHotspots: this.showHotspots(),
        qualityProfile: this.qualityProfile(),
        qualityAutoDetected: this.qualityAutoDetected(),
        showPerfOverlay: this.showPerfOverlay(),
      };
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage write errors
    }
  }
}
