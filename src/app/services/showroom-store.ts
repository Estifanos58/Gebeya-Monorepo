import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  CategorySlug,
  Product,
  ProjectedGateway,
  ProjectedHotspot,
} from '../models/marketplace';
import { CatalogRepository } from './catalog';

const PREFS_STORAGE_KEY = 'gebeya3d_showroom_prefs_v2';

interface ShowroomPrefs {
  showHotspots: boolean;
}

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

  readonly isLoadingScene = signal<boolean>(false);
  readonly loadingProgress = signal<number>(0);
  readonly loadingLabel = signal<string>('Preparing 3D showroom');
  readonly webglUnavailable = signal<boolean>(false);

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

  toggleHotspots(): void {
    const next = !this.showHotspots();
    this.showHotspots.set(next);
    this.persistPreferences({ showHotspots: next });
  }

  toggleDockCollapsed(): void {
    this.dockCollapsed.update((v) => !v);
  }

  openCart(): void {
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

  setLoadingState(loading: boolean, progress: number, label: string): void {
    this.isLoadingScene.set(loading);
    this.loadingProgress.set(progress);
    this.loadingLabel.set(label);
  }

  markWebglUnavailable(): void {
    this.webglUnavailable.set(true);
    this.isLoadingScene.set(false);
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

  private hydratePreferences(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ShowroomPrefs>;
      if (typeof parsed.showHotspots === 'boolean') {
        this.showHotspots.set(parsed.showHotspots);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private persistPreferences(prefs: ShowroomPrefs): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage write errors
    }
  }
}
