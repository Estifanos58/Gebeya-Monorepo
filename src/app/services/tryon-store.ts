import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  buildWearableGarmentCatalog,
  createStudioPieceForProduct,
} from '../data/tryon-catalog';
import {
  ModelPhotoAngle,
  Product,
  ProductModelPhotoSet,
  ProductVariant,
  Vendor,
} from '../models/marketplace';
import {
  formatShoeSizeLabel,
  GarmentSlot,
  getAvailablePhotoAngles,
  OutfitState,
  SavedOutfitLook,
  ShoeSizeSystem,
  ShoeWidth,
  WearableGarment,
  WornGarmentEntry,
} from '../models/try-on';
import { CartStore } from './cart-store';
import { CatalogRepository } from './catalog';
import { ModelPhotoCatalogService } from './model-photo-catalog';

const SAVED_LOOKS_KEY = 'gebeya3d_saved_looks_v1';
const ACTIVE_OUTFIT_KEY = 'gebeya3d_active_outfit_v1';

export interface HydratedWearable {
  garment: WearableGarment;
  product: Product;
  vendor: Vendor;
}

export interface HydratedWornSlot {
  slot: GarmentSlot;
  entry: WornGarmentEntry;
  garment: WearableGarment;
  product: Product;
  vendor: Vendor;
  variant: ProductVariant;
  unitPrice: number;
  photoSet: ProductModelPhotoSet | null;
  thumbnailUrl: string;
}

export interface DeepLinkResult {
  matched: boolean;
  isWearable: boolean;
  productName?: string;
  productSlug?: string;
  garmentSlot?: GarmentSlot;
}

@Injectable({ providedIn: 'root' })
export class TryOnStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly modelPhotos = inject(ModelPhotoCatalogService);

  private readonly initialWearables: readonly WearableGarment[] = buildWearableGarmentCatalog(
    this.catalog.getProducts(),
  );

  private readonly extraWearables = signal<readonly WearableGarment[]>([]);

  readonly wearables: readonly WearableGarment[] = this.initialWearables;

  private readonly wearableById = new Map<string, WearableGarment>(
    this.initialWearables.map((w) => [w.id, w]),
  );
  private readonly wearableByProductId = new Map<string, WearableGarment>(
    this.initialWearables.map((w) => [w.productId, w]),
  );
  private readonly wearableByProductSlug = new Map<string, WearableGarment>(
    this.initialWearables.map((w) => [w.productSlug, w]),
  );

  readonly hydratedWearables: readonly HydratedWearable[] = this.initialWearables
    .map((garment) => {
      const product = this.catalog.getProductById(garment.productId);
      const vendor = product ? this.catalog.getVendorById(product.vendorId) : undefined;
      if (!product || !vendor) return null;
      return { garment, product, vendor };
    })
    .filter((item): item is HydratedWearable => item !== null);

  readonly allHydratedPieces = computed<readonly HydratedWearable[]>(() => {
    const extras = this.extraWearables()
      .map((garment) => {
        const product = this.catalog.getProductById(garment.productId);
        const vendor = product ? this.catalog.getVendorById(product.vendorId) : undefined;
        if (!product || !vendor) return null;
        return { garment, product, vendor };
      })
      .filter((item): item is HydratedWearable => item !== null);
    return [...this.hydratedWearables, ...extras];
  });

  readonly activeGarmentId = signal<string>(this.wearables[0]?.id ?? '');
  readonly activeAngle = signal<ModelPhotoAngle>('front');
  readonly selectedVariantsByGarment = signal<Record<string, string>>({});
  readonly selectedSizesByGarment = signal<Record<string, string>>({});
  readonly selectedWidthsByGarment = signal<Record<string, ShoeWidth>>({});
  readonly wornGarments = signal<Partial<Record<GarmentSlot, WornGarmentEntry>>>({});
  readonly shoeSizeSystem = signal<ShoeSizeSystem>('EU');
  readonly savedLooks = signal<SavedOutfitLook[]>([]);
  readonly activeCategoryFilter = signal<'all' | GarmentSlot>('all');

  readonly activePiece = computed<HydratedWearable | null>(() => {
    const id = this.activeGarmentId();
    const list = this.allHydratedPieces();
    return (
      list.find((item) => item.garment.id === id) ??
      list[0] ??
      null
    );
  });

  readonly activeVariant = computed<ProductVariant | null>(() => {
    const piece = this.activePiece();
    if (!piece) return null;
    const chosenId =
      this.selectedVariantsByGarment()[piece.garment.id] ??
      this.getWornEntryForGarment(piece.garment.id)?.variantId ??
      piece.garment.defaultVariantId;
    return (
      piece.product.variants.find((v) => v.id === chosenId) ??
      piece.product.variants[0] ??
      null
    );
  });

  readonly activeSize = computed<string>(() => {
    const piece = this.activePiece();
    if (!piece) return '';
    return (
      this.selectedSizesByGarment()[piece.garment.id] ??
      this.getWornEntryForGarment(piece.garment.id)?.size ??
      piece.garment.defaultSize
    );
  });

  readonly activeShoeWidth = computed<ShoeWidth>(() => {
    const piece = this.activePiece();
    if (!piece) return 'standard';
    return (
      this.selectedWidthsByGarment()[piece.garment.id] ??
      this.getWornEntryForGarment(piece.garment.id)?.shoeWidth ??
      'standard'
    );
  });

  readonly activeUnitPrice = computed<number>(() => {
    const piece = this.activePiece();
    const variant = this.activeVariant();
    if (!piece) return 0;
    return piece.product.price + (variant?.priceDelta ?? 0);
  });

  readonly activePhotoSet = computed<ProductModelPhotoSet | null>(() => {
    const piece = this.activePiece();
    const variant = this.activeVariant();
    if (!piece || !variant) return null;
    return this.modelPhotos.resolvePhotoSet(piece.product, variant.id);
  });

  readonly activeAvailableAngles = computed<readonly ModelPhotoAngle[]>(() =>
    getAvailablePhotoAngles(this.activePhotoSet()),
  );

  readonly isActivePieceInOutfit = computed<boolean>(() => {
    const piece = this.activePiece();
    if (!piece) return false;
    return this.isGarmentWorn(piece.garment.id);
  });

  readonly outfitState = computed<OutfitState>(() => ({
    activeGarmentId: this.activeGarmentId(),
    activeAngle: this.activeAngle(),
    wornGarments: this.wornGarments(),
    shoeSizeSystem: this.shoeSizeSystem(),
  }));

  readonly hydratedWornSlots = computed<HydratedWornSlot[]>(() => {
    const worn = this.wornGarments();
    const order: GarmentSlot[] = [
      'outerwear',
      'dress',
      'top',
      'bottom',
      'footwear',
      'bags',
      'jewelry',
      'timepiece',
      'accessory',
      'home',
    ];
    const result: HydratedWornSlot[] = [];

    for (const slot of order) {
      const entry = worn[slot];
      if (!entry) continue;
      const garment = this.wearableById.get(entry.garmentId);
      if (!garment) continue;
      const product = this.catalog.getProductById(garment.productId);
      if (!product) continue;
      const vendor = this.catalog.getVendorById(product.vendorId);
      if (!vendor) continue;
      const variant =
        product.variants.find((v) => v.id === entry.variantId) ?? product.variants[0];
      if (!variant) continue;

      const photoSet = this.modelPhotos.resolvePhotoSet(product, variant.id);
      result.push({
        slot,
        entry,
        garment,
        product,
        vendor,
        variant,
        unitPrice: product.price + variant.priceDelta,
        photoSet,
        thumbnailUrl: photoSet?.front.url ?? product.imageUrl,
      });
    }
    return result;
  });

  readonly wornCount = computed<number>(() => this.hydratedWornSlots().length);

  readonly outfitTotalUsd = computed<number>(() =>
    this.hydratedWornSlots().reduce((sum, item) => sum + item.unitPrice, 0),
  );

  readonly filteredWearables = computed<readonly HydratedWearable[]>(() => {
    const filter = this.activeCategoryFilter();
    if (filter === 'all') return this.hydratedWearables;
    return this.hydratedWearables.filter((item) => item.garment.garmentSlot === filter);
  });

  constructor() {
    this.hydrateSavedLooks();
    const restored = this.hydrateActiveOutfit();
    if (!restored) {
      this.applyDefaultLook();
    }
  }

  getWearableForProductId(productId: string): WearableGarment | undefined {
    return this.wearableByProductId.get(productId);
  }

  getWearableForProductSlug(slug: string): WearableGarment | undefined {
    return this.wearableByProductSlug.get(slug);
  }

  isProductWearable(productId: string): boolean {
    if (this.wearableByProductId.has(productId)) return true;
    const product = this.catalog.getProductById(productId);
    return Boolean(
      product && (product.displayModelUrl || product.modelUrl || product.proceduralStudioModel),
    );
  }

  isGarmentWorn(garmentId: string): boolean {
    const worn = this.wornGarments();
    return Object.values(worn).some((entry) => entry?.garmentId === garmentId);
  }

  getSelectedVariantIdForGarment(garmentId: string): string {
    const garment = this.wearableById.get(garmentId);
    if (!garment) return '';
    return (
      this.selectedVariantsByGarment()[garmentId] ??
      this.getWornEntryForGarment(garmentId)?.variantId ??
      garment.defaultVariantId
    );
  }

  getSelectedSizeForGarment(garmentId: string): string {
    const garment = this.wearableById.get(garmentId);
    if (!garment) return '';
    return (
      this.selectedSizesByGarment()[garmentId] ??
      this.getWornEntryForGarment(garmentId)?.size ??
      garment.defaultSize
    );
  }

  focusGarment(garmentId: string): boolean {
    if (!this.wearableById.has(garmentId)) return false;
    this.activeGarmentId.set(garmentId);
    this.activeAngle.set('front');
    this.persistActiveOutfit();
    return true;
  }

  setActiveAngle(angle: ModelPhotoAngle): void {
    if (angle === 'front') {
      this.activeAngle.set('front');
      return;
    }
    const available = this.activeAvailableAngles();
    if (available.includes(angle)) {
      this.activeAngle.set(angle);
    }
  }

  selectVariantForGarment(garmentId: string, variantId: string): void {
    const garment = this.wearableById.get(garmentId);
    if (!garment) return;
    const product = this.catalog.getProductById(garment.productId);
    if (!product || !product.variants.some((v) => v.id === variantId)) return;

    this.selectedVariantsByGarment.update((prev) => ({
      ...prev,
      [garmentId]: variantId,
    }));

    if (this.activeGarmentId() === garmentId) {
      this.activeAngle.set('front');
    }

    const worn = this.wornGarments()[garment.garmentSlot];
    if (worn?.garmentId === garmentId) {
      this.setSlotVariant(garment.garmentSlot, variantId);
    }
  }

  selectSizeForGarment(garmentId: string, size: string): void {
    const garment = this.wearableById.get(garmentId);
    if (!garment) return;

    this.selectedSizesByGarment.update((prev) => ({
      ...prev,
      [garmentId]: size,
    }));

    const worn = this.wornGarments()[garment.garmentSlot];
    if (worn?.garmentId === garmentId) {
      this.setSlotSize(garment.garmentSlot, size);
    }
  }

  selectWidthForGarment(garmentId: string, shoeWidth: ShoeWidth): void {
    const garment = this.wearableById.get(garmentId);
    if (!garment || garment.garmentSlot !== 'footwear') return;

    this.selectedWidthsByGarment.update((prev) => ({
      ...prev,
      [garmentId]: shoeWidth,
    }));

    const worn = this.wornGarments().footwear;
    if (worn?.garmentId === garmentId) {
      this.setSlotWidth('footwear', shoeWidth);
    }
  }

  /**
   * Adds or replaces a garment in the active multi-product outfit list and focuses it in the viewer.
   * Preserves dress vs top/bottom slot exclusivity.
   */
  wearGarment(
    garmentId: string,
    options?: {
      variantId?: string;
      size?: string;
      shoeWidth?: ShoeWidth;
    },
  ): { ok: boolean; reason?: string } {
    const garment = this.wearableById.get(garmentId);
    if (!garment) {
      return { ok: false, reason: 'Item is not available in the Model View Studio catalog.' };
    }

    const product = this.catalog.getProductById(garment.productId);
    const chosenVariantId =
      options?.variantId ??
      this.selectedVariantsByGarment()[garment.id] ??
      (this.wornGarments()[garment.garmentSlot]?.garmentId === garment.id
        ? this.wornGarments()[garment.garmentSlot]?.variantId
        : undefined) ??
      garment.defaultVariantId ??
      product?.variants[0]?.id ??
      '';
    const validVariant =
      product?.variants.find((v) => v.id === chosenVariantId)?.id ??
      product?.variants[0]?.id ??
      chosenVariantId;

    const chosenSize =
      options?.size ??
      this.selectedSizesByGarment()[garment.id] ??
      garment.defaultSize;
    const chosenWidth: ShoeWidth | undefined =
      garment.garmentSlot === 'footwear'
        ? (options?.shoeWidth ??
            this.selectedWidthsByGarment()[garment.id] ??
            this.wornGarments().footwear?.shoeWidth ??
            'standard')
        : undefined;

    this.selectedVariantsByGarment.update((prev) => ({ ...prev, [garment.id]: validVariant }));
    this.selectedSizesByGarment.update((prev) => ({ ...prev, [garment.id]: chosenSize }));
    if (chosenWidth) {
      this.selectedWidthsByGarment.update((prev) => ({ ...prev, [garment.id]: chosenWidth }));
    }

    this.wornGarments.update((current) => {
      const next: Partial<Record<GarmentSlot, WornGarmentEntry>> = { ...current };
      if (garment.garmentSlot === 'dress') {
        delete next.top;
        delete next.bottom;
      } else if (garment.garmentSlot === 'top' || garment.garmentSlot === 'bottom') {
        delete next.dress;
      }

      next[garment.garmentSlot] = {
        garmentId: garment.id,
        productId: garment.productId,
        slot: garment.garmentSlot,
        variantId: validVariant,
        size: chosenSize,
        shoeWidth: chosenWidth,
      };
      return next;
    });

    this.activeGarmentId.set(garment.id);
    this.activeAngle.set('front');
    this.persistActiveOutfit();
    return { ok: true };
  }

  removeSlot(slot: GarmentSlot): void {
    this.wornGarments.update((current) => {
      if (!current[slot]) return current;
      const next = { ...current };
      delete next[slot];
      return next;
    });
    this.persistActiveOutfit();
  }

  clearOutfit(): void {
    this.wornGarments.set({});
    this.persistActiveOutfit();
  }

  setSlotVariant(slot: GarmentSlot, variantId: string): void {
    const entry = this.wornGarments()[slot];
    if (!entry) return;
    this.selectedVariantsByGarment.update((prev) => ({
      ...prev,
      [entry.garmentId]: variantId,
    }));
    this.wornGarments.update((current) => {
      const currentEntry = current[slot];
      if (!currentEntry) return current;
      return {
        ...current,
        [slot]: { ...currentEntry, variantId },
      };
    });
    if (this.activeGarmentId() === entry.garmentId) {
      this.activeAngle.set('front');
    }
    this.persistActiveOutfit();
  }

  setSlotSize(slot: GarmentSlot, size: string): void {
    const entry = this.wornGarments()[slot];
    if (!entry) return;
    this.selectedSizesByGarment.update((prev) => ({
      ...prev,
      [entry.garmentId]: size,
    }));
    this.wornGarments.update((current) => {
      const currentEntry = current[slot];
      if (!currentEntry) return current;
      return {
        ...current,
        [slot]: { ...currentEntry, size },
      };
    });
    this.persistActiveOutfit();
  }

  setSlotWidth(slot: GarmentSlot, shoeWidth: ShoeWidth): void {
    const entry = this.wornGarments()[slot];
    if (!entry) return;
    this.selectedWidthsByGarment.update((prev) => ({
      ...prev,
      [entry.garmentId]: shoeWidth,
    }));
    this.wornGarments.update((current) => {
      const currentEntry = current[slot];
      if (!currentEntry) return current;
      return {
        ...current,
        [slot]: { ...currentEntry, shoeWidth },
      };
    });
    this.persistActiveOutfit();
  }

  setShoeSizeSystem(system: ShoeSizeSystem): void {
    this.shoeSizeSystem.set(system);
  }

  setCategoryFilter(filter: 'all' | GarmentSlot): void {
    this.activeCategoryFilter.set(filter);
  }

  /**
   * Loads a curated multi-piece studio selection (overcoat, linen shirt, trousers, boots)
   * and focuses the flagship overcoat in Front view.
   */
  applyDefaultLook(): void {
    this.wornGarments.set({});
    this.wearGarment('garment-linen-tunic-shirt');
    this.wearGarment('garment-pleated-trousers');
    this.wearGarment('garment-chelsea-boots');
    this.wearGarment('garment-shemma-overcoat');
    this.activeGarmentId.set('garment-shemma-overcoat');
    this.activeAngle.set('front');
    this.persistActiveOutfit();
  }

  /**
   * Deep-links any 3D catalog product slug into `/try-on/:productSlug`.
   * Resolves curated studio pieces directly or registers partner-house 3D objects on demand.
   */
  openWithProductSlug(productSlug: string): DeepLinkResult {
    const product = this.catalog.getProductBySlug(productSlug);
    if (!product) {
      return { matched: false, isWearable: false };
    }
    let wearable = this.wearableByProductId.get(product.id);
    if (!wearable) {
      if (!product.displayModelUrl && !product.modelUrl && !product.proceduralStudioModel) {
        return {
          matched: true,
          isWearable: false,
          productName: product.name,
          productSlug: product.slug,
        };
      }
      wearable = createStudioPieceForProduct(product);
      this.wearableById.set(wearable.id, wearable);
      this.wearableByProductId.set(wearable.productId, wearable);
      this.wearableByProductSlug.set(wearable.productSlug, wearable);
      this.extraWearables.update((list) => [...list, wearable!]);
    }

    this.wearGarment(wearable.id);
    this.activeGarmentId.set(wearable.id);
    this.activeAngle.set('front');
    this.setCategoryFilter('all');

    return {
      matched: true,
      isWearable: true,
      productName: product.name,
      productSlug: product.slug,
      garmentSlot: wearable.garmentSlot,
    };
  }

  saveCurrentLook(customName?: string): SavedOutfitLook | null {
    const slots = this.hydratedWornSlots();
    if (slots.length === 0) return null;

    const lookName =
      customName?.trim() ||
      `${slots[0].product.name.split(' ').slice(0, 3).join(' ')} (${slots.length} pcs)`;

    const look: SavedOutfitLook = {
      id: `look-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: lookName,
      savedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      wornGarments: { ...this.wornGarments() },
    };

    this.savedLooks.update((list) => [look, ...list].slice(0, 12));
    this.persistSavedLooks();
    return look;
  }

  applySavedLook(lookId: string): boolean {
    const found = this.savedLooks().find((l) => l.id === lookId);
    if (!found) return false;

    const cleaned: Partial<Record<GarmentSlot, WornGarmentEntry>> = {};
    const nextVariants = { ...this.selectedVariantsByGarment() };
    const nextSizes = { ...this.selectedSizesByGarment() };
    const nextWidths = { ...this.selectedWidthsByGarment() };

    let firstGarmentId: string | null = null;
    for (const [slot, entry] of Object.entries(found.wornGarments) as [
      GarmentSlot,
      WornGarmentEntry | undefined,
    ][]) {
      if (!entry || !this.wearableById.has(entry.garmentId)) continue;
      cleaned[slot] = { ...entry };
      nextVariants[entry.garmentId] = entry.variantId;
      nextSizes[entry.garmentId] = entry.size;
      if (entry.shoeWidth) {
        nextWidths[entry.garmentId] = entry.shoeWidth;
      }
      if (!firstGarmentId) {
        firstGarmentId = entry.garmentId;
      }
    }

    this.selectedVariantsByGarment.set(nextVariants);
    this.selectedSizesByGarment.set(nextSizes);
    this.selectedWidthsByGarment.set(nextWidths);
    this.wornGarments.set(cleaned);

    if (firstGarmentId) {
      this.activeGarmentId.set(firstGarmentId);
      this.activeAngle.set('front');
    }

    this.persistActiveOutfit();
    return true;
  }

  deleteSavedLook(lookId: string): void {
    this.savedLooks.update((list) => list.filter((l) => l.id !== lookId));
    this.persistSavedLooks();
  }

  addGarmentToCart(
    garmentId: string,
    variantId?: string,
    size?: string,
    shoeWidth?: ShoeWidth,
  ): boolean {
    const garment = this.wearableById.get(garmentId);
    if (!garment) return false;
    const product = this.catalog.getProductById(garment.productId);
    if (!product) return false;

    const wornEntry = this.getWornEntryForGarment(garmentId);
    const resolvedVariant =
      variantId ??
      this.selectedVariantsByGarment()[garmentId] ??
      wornEntry?.variantId ??
      garment.defaultVariantId;
    const rawSize =
      size ??
      this.selectedSizesByGarment()[garmentId] ??
      wornEntry?.size ??
      garment.defaultSize;
    const resolvedWidth =
      shoeWidth ??
      this.selectedWidthsByGarment()[garmentId] ??
      wornEntry?.shoeWidth;

    const formattedSize =
      garment.garmentSlot === 'footwear'
        ? `${formatShoeSizeLabel(rawSize, this.shoeSizeSystem())}${
            resolvedWidth && resolvedWidth !== 'standard' ? ` (${resolvedWidth})` : ''
          }`
        : rawSize;

    this.cart.addItem(product.id, resolvedVariant, formattedSize, 1);
    return true;
  }

  addEntireOutfitToCart(): number {
    const slots = this.hydratedWornSlots();
    let added = 0;
    for (const item of slots) {
      const ok = this.addGarmentToCart(
        item.garment.id,
        item.entry.variantId,
        item.entry.size,
        item.entry.shoeWidth,
      );
      if (ok) added++;
    }
    return added;
  }

  private getWornEntryForGarment(garmentId: string): WornGarmentEntry | undefined {
    const worn = this.wornGarments();
    return Object.values(worn).find((entry) => entry?.garmentId === garmentId);
  }

  private hydrateSavedLooks(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(SAVED_LOOKS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid: SavedOutfitLook[] = [];
        for (const item of parsed) {
          if (
            typeof item === 'object' &&
            item !== null &&
            typeof (item as SavedOutfitLook).id === 'string' &&
            typeof (item as SavedOutfitLook).name === 'string' &&
            typeof (item as SavedOutfitLook).wornGarments === 'object' &&
            (item as SavedOutfitLook).wornGarments !== null
          ) {
            const look = item as SavedOutfitLook;
            valid.push({
              id: look.id,
              name: look.name,
              savedAt: typeof look.savedAt === 'string' ? look.savedAt : 'Saved',
              wornGarments: look.wornGarments,
            });
          }
        }
        this.savedLooks.set(valid);
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private persistSavedLooks(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(SAVED_LOOKS_KEY, JSON.stringify(this.savedLooks()));
    } catch {
      // Ignore storage write errors
    }
  }

  private hydrateActiveOutfit(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      const raw = window.localStorage.getItem(ACTIVE_OUTFIT_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {
        activeGarmentId?: string;
        wornGarments?: Partial<Record<GarmentSlot, WornGarmentEntry>>;
      };

      if (parsed.wornGarments && typeof parsed.wornGarments === 'object') {
        const cleaned: Partial<Record<GarmentSlot, WornGarmentEntry>> = {};
        const nextVariants: Record<string, string> = {};
        const nextSizes: Record<string, string> = {};
        const nextWidths: Record<string, ShoeWidth> = {};
        let firstGarmentId: string | null = null;

        for (const [slot, entry] of Object.entries(parsed.wornGarments) as [
          GarmentSlot,
          WornGarmentEntry | undefined,
        ][]) {
          if (entry && this.wearableById.has(entry.garmentId)) {
            cleaned[slot] = entry;
            nextVariants[entry.garmentId] = entry.variantId;
            nextSizes[entry.garmentId] = entry.size;
            if (entry.shoeWidth) {
              nextWidths[entry.garmentId] = entry.shoeWidth;
            }
            if (!firstGarmentId) {
              firstGarmentId = entry.garmentId;
            }
          }
        }

        if (Object.keys(cleaned).length > 0) {
          this.wornGarments.set(cleaned);
          this.selectedVariantsByGarment.set(nextVariants);
          this.selectedSizesByGarment.set(nextSizes);
          this.selectedWidthsByGarment.set(nextWidths);
          if (parsed.activeGarmentId && this.wearableById.has(parsed.activeGarmentId)) {
            this.activeGarmentId.set(parsed.activeGarmentId);
          } else if (firstGarmentId) {
            this.activeGarmentId.set(firstGarmentId);
          }
          return true;
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return false;
  }

  private persistActiveOutfit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(
        ACTIVE_OUTFIT_KEY,
        JSON.stringify({
          activeGarmentId: this.activeGarmentId(),
          wornGarments: this.wornGarments(),
        }),
      );
    } catch {
      // Ignore storage write errors
    }
  }
}
