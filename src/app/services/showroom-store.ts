import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Product, ProjectedHotspot, ShowroomZone, ZoneId } from '../models/marketplace';
import { CatalogRepository } from './catalog';

const PREFS_STORAGE_KEY = 'gebeya3d_showroom_prefs_v1';

interface ShowroomPrefs {
  showHotspots: boolean;
}

@Injectable({ providedIn: 'root' })
export class ShowroomStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly activeZoneId = signal<ZoneId>('atrium');
  readonly selectedProductId = signal<string | null>(null);
  readonly hoveredProductId = signal<string | null>(null);

  readonly showHotspots = signal<boolean>(true);
  readonly dockCollapsed = signal<boolean>(false);
  readonly directoryOpen = signal<boolean>(false);
  readonly cartOpen = signal<boolean>(false);

  readonly isLoadingScene = signal<boolean>(true);
  readonly loadingProgress = signal<number>(15);
  readonly loadingLabel = signal<string>('Preparing travertine atrium');
  readonly webglUnavailable = signal<boolean>(false);

  readonly cameraResetNonce = signal<number>(0);
  readonly hotspots = signal<ProjectedHotspot[]>([]);
  readonly toastMessage = signal<string | null>(null);

  /** Tracks active colorway variant per product for live 3D material tinting */
  readonly selectedVariantByProduct = signal<Record<string, string>>({});

  readonly activeZone = computed<ShowroomZone>(() =>
    this.catalog.getZoneById(this.activeZoneId()),
  );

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

  navigateToZone(zoneId: ZoneId): void {
    this.selectedProductId.set(null);
    this.directoryOpen.set(false);
    this.activeZoneId.set(zoneId);
    this.cameraResetNonce.update((n) => n + 1);
  }

  resetCameraView(): void {
    this.selectedProductId.set(null);
    this.activeZoneId.set('atrium');
    this.cameraResetNonce.update((n) => n + 1);
  }

  selectProduct(productId: string): void {
    const product = this.catalog.getProductById(productId);
    if (!product) return;
    this.directoryOpen.set(false);
    this.cartOpen.set(false);
    this.activeZoneId.set(product.zoneId);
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

  openDirectory(): void {
    this.cartOpen.set(false);
    this.selectedProductId.set(null);
    this.directoryOpen.set(true);
  }

  closeDirectory(): void {
    this.directoryOpen.set(false);
  }

  toggleDirectory(): void {
    if (this.directoryOpen()) {
      this.closeDirectory();
    } else {
      this.openDirectory();
    }
  }

  openCart(): void {
    this.directoryOpen.set(false);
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
      // Ignore storage access errors in private browsing contexts
    }
  }

  private persistPreferences(prefs: ShowroomPrefs): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage write failures
    }
  }
}
