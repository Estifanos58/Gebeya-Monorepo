import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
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
import { ApiClientService } from './api-client.service';
import { AuthStore } from './auth-store';
import { CartStore } from './cart-store';
import { CatalogRepository } from './catalog';
import { ModelPhotoCatalogService } from './model-photo-catalog';
import { ApiEnvelope } from '../models/api-contracts';

const SAVED_LOOKS_PREFIX = 'gebeya3d_saved_looks_v1';
const ACTIVE_OUTFIT_PREFIX = 'gebeya3d_active_outfit_v1';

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
  private readonly auth = inject(AuthStore);
  private readonly modelPhotos = inject(ModelPhotoCatalogService);
  private readonly apiClient = inject(ApiClientService);

  private activeScope = 'guest';
  private readonly remoteWearables = signal<readonly WearableGarment[]>([]);

  /**
   * Live, reactive studio piece catalog synchronized with `CatalogRepository.version()`.
   * Automatically includes curated pieces AND newly published/edited vendor 3D products.
   */
  readonly allHydratedPieces = computed<readonly HydratedWearable[]>(() => {
    this.catalog.version();
    const publishedProducts = this.catalog.getProducts();
    const remote = this.remoteWearables();
    const curated = remote.length > 0 ? [...remote] : buildWearableGarmentCatalog(publishedProducts);
    const coveredProductIds = new Set(curated.map((g) => g.productId));

    const dynamicVendorPieces: WearableGarment[] = [];
    for (const product of publishedProducts) {
      if (coveredProductIds.has(product.id)) continue;
      if (product.displayModelUrl || product.modelUrl || product.proceduralStudioModel) {
        dynamicVendorPieces.push(createStudioPieceForProduct(product));
      }
    }

    const combined = [...curated, ...dynamicVendorPieces];
    const hydrated: HydratedWearable[] = [];
    for (const garment of combined) {
      const product = this.catalog.getProductById(garment.productId);
      const vendor = product ? this.catalog.getVendorById(product.vendorId) : undefined;
      if (!product || !vendor) continue;
      hydrated.push({ garment, product, vendor });
    }
    return hydrated;
  });

  /** Backwards-compatible snapshot getter for existing templates/tests */
  get hydratedWearables(): readonly HydratedWearable[] {
    return this.allHydratedPieces();
  }

  get wearables(): readonly WearableGarment[] {
    return this.allHydratedPieces().map((item) => item.garment);
  }

  private readonly pieceMaps = computed(() => {
    const byId = new Map<string, HydratedWearable>();
    const byProductId = new Map<string, HydratedWearable>();
    const byProductSlug = new Map<string, HydratedWearable>();
    for (const item of this.allHydratedPieces()) {
      byId.set(item.garment.id, item);
      byProductId.set(item.garment.productId, item);
      byProductSlug.set(item.garment.productSlug, item);
    }
    return { byId, byProductId, byProductSlug };
  });

  readonly activeGarmentId = signal<string>('');
  readonly activeAngle = signal<ModelPhotoAngle>('front');
  readonly selectedVariantsByGarment = signal<Record<string, string>>({});
  readonly selectedSizesByGarment = signal<Record<string, string>>({});
  readonly selectedWidthsByGarment = signal<Record<string, ShoeWidth>>({});
  readonly wornGarments = signal<Partial<Record<GarmentSlot, WornGarmentEntry>>>({});
  readonly shoeSizeSystem = signal<ShoeSizeSystem>('EU');
  readonly savedLooks = signal<SavedOutfitLook[]>([]);
  readonly activeCategoryFilter = signal<'all' | GarmentSlot>('all');
  readonly searchQuery = signal<string>('');

  readonly activePiece = computed<HydratedWearable | null>(() => {
    const id = this.activeGarmentId();
    const list = this.allHydratedPieces();
    return list.find((item) => item.garment.id === id) ?? list[0] ?? null;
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
    const maps = this.pieceMaps();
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
      const hydrated = maps.byId.get(entry.garmentId) ?? maps.byProductId.get(entry.productId);
      if (!hydrated) continue;

      const { garment, product, vendor } = hydrated;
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
    const query = this.searchQuery().trim().toLowerCase();
    return this.allHydratedPieces().filter((item) => {
      if (filter !== 'all' && item.garment.garmentSlot !== filter) return false;
      if (query) {
        const hay = `${item.product.name} ${item.product.slug} ${item.vendor.name} ${item.product.tagline} ${item.product.materials} ${item.garment.garmentSlot}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  });

  constructor() {
    this.activeScope = this.auth.currentUser()?.id ?? 'guest';
    this.activeGarmentId.set(this.allHydratedPieces()[0]?.garment.id ?? '');
    this.hydrateSavedLooks(this.activeScope);
    const restored = this.hydrateActiveOutfit(this.activeScope);
    if (!restored) {
      this.applyDefaultLook();
    }

    if (this.apiClient.canUseRemoteApi) {
      void this.loadWearablesFromBackend();
    }

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncSavedLooksFromBackend();
    }

    effect(() => {
      const nextScope = this.auth.currentUser()?.id ?? 'guest';
      if (nextScope === this.activeScope) return;
      untracked(() => {
        this.activeScope = nextScope;
        this.hydrateSavedLooks(nextScope);
        if (nextScope !== 'guest' && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
          void this.syncSavedLooksFromBackend();
        }
        const restoredNext = this.hydrateActiveOutfit(nextScope);
        if (!restoredNext) {
          this.applyDefaultLook();
        }
      });
    });
  }

  async loadWearablesFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi) return;
    try {
      const res = await this.apiClient.get<ApiEnvelope<WearableGarment[]>>('/engagement/wearables');
      if (Array.isArray(res?.data) && res.data.length > 0) {
        this.remoteWearables.set(res.data);
      }
    } catch {
      // Fallback to buildWearableGarmentCatalog
    }
  }

  async syncSavedLooksFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const res = await this.apiClient.get<ApiEnvelope<SavedOutfitLook[]>>('/engagement/outfits');
      if (Array.isArray(res?.data)) {
        this.savedLooks.set(res.data);
        this.persistSavedLooks();
      }
    } catch {
      // Ignore if unauthenticated
    }
  }

  getWearableForProductId(productId: string): WearableGarment | undefined {
    return this.pieceMaps().byProductId.get(productId)?.garment;
  }

  getWearableForProductSlug(slug: string): WearableGarment | undefined {
    return this.pieceMaps().byProductSlug.get(slug)?.garment;
  }

  isProductWearable(productId: string): boolean {
    if (this.pieceMaps().byProductId.has(productId)) return true;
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
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) return '';
    return (
      this.selectedVariantsByGarment()[garmentId] ??
      this.getWornEntryForGarment(garmentId)?.variantId ??
      piece.garment.defaultVariantId
    );
  }

  getSelectedSizeForGarment(garmentId: string): string {
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) return '';
    return (
      this.selectedSizesByGarment()[garmentId] ??
      this.getWornEntryForGarment(garmentId)?.size ??
      piece.garment.defaultSize
    );
  }

  focusGarment(garmentId: string): boolean {
    if (!this.pieceMaps().byId.has(garmentId)) return false;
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
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) return;
    if (!piece.product.variants.some((v) => v.id === variantId)) return;

    this.selectedVariantsByGarment.update((prev) => ({
      ...prev,
      [garmentId]: variantId,
    }));

    if (this.activeGarmentId() === garmentId) {
      this.activeAngle.set('front');
    }

    const worn = this.wornGarments()[piece.garment.garmentSlot];
    if (worn?.garmentId === garmentId) {
      this.setSlotVariant(piece.garment.garmentSlot, variantId);
    }
  }

  selectSizeForGarment(garmentId: string, size: string): void {
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) return;

    this.selectedSizesByGarment.update((prev) => ({
      ...prev,
      [garmentId]: size,
    }));

    const worn = this.wornGarments()[piece.garment.garmentSlot];
    if (worn?.garmentId === garmentId) {
      this.setSlotSize(piece.garment.garmentSlot, size);
    }
  }

  selectWidthForGarment(garmentId: string, shoeWidth: ShoeWidth): void {
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece || piece.garment.garmentSlot !== 'footwear') return;

    this.selectedWidthsByGarment.update((prev) => ({
      ...prev,
      [garmentId]: shoeWidth,
    }));

    const worn = this.wornGarments().footwear;
    if (worn?.garmentId === garmentId) {
      this.setSlotWidth('footwear', shoeWidth);
    }
  }

  wearGarment(
    garmentId: string,
    options?: {
      variantId?: string;
      size?: string;
      shoeWidth?: ShoeWidth;
    },
  ): { ok: boolean; reason?: string } {
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) {
      return { ok: false, reason: 'Item is not available in the Model View Studio catalog.' };
    }
    const { garment, product } = piece;

    const chosenVariantId =
      options?.variantId ??
      this.selectedVariantsByGarment()[garment.id] ??
      (this.wornGarments()[garment.garmentSlot]?.garmentId === garment.id
        ? this.wornGarments()[garment.garmentSlot]?.variantId
        : undefined) ??
      garment.defaultVariantId ??
      product.variants[0]?.id ??
      '';
    const validVariant =
      product.variants.find((v) => v.id === chosenVariantId)?.id ??
      product.variants[0]?.id ??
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

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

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

  openWithProductSlug(productSlug: string): DeepLinkResult {
    const product = this.catalog.getProductBySlug(productSlug);
    if (!product) {
      return { matched: false, isWearable: false };
    }
    const piece = this.pieceMaps().byProductId.get(product.id);
    if (!piece) {
      return {
        matched: true,
        isWearable: false,
        productName: product.name,
        productSlug: product.slug,
      };
    }

    this.wearGarment(piece.garment.id);
    this.activeGarmentId.set(piece.garment.id);
    this.activeAngle.set('front');
    this.setCategoryFilter('all');
    this.setSearchQuery('');

    return {
      matched: true,
      isWearable: true,
      productName: product.name,
      productSlug: product.slug,
      garmentSlot: piece.garment.garmentSlot,
    };
  }

  /**
   * Serializes the active outfit into a compact URL-safe query token for shareable collections.
   * Format: `productSlug~variantId~size,productSlug2~variantId2~size2`
   */
  encodeCurrentLookParam(): string {
    const slots = this.hydratedWornSlots();
    if (slots.length === 0) return '';
    return slots
      .map(
        (item) =>
          `${encodeURIComponent(item.product.slug)}~${encodeURIComponent(item.entry.variantId)}~${encodeURIComponent(item.entry.size)}`,
      )
      .join(',');
  }

  /**
   * Restores a shared outfit collection from a `?look=` URL token.
   */
  applySharedLookParam(param: string): number {
    if (!param.trim()) return 0;
    const tokens = param.split(',').filter(Boolean).slice(0, 10);
    if (tokens.length === 0) return 0;

    let applied = 0;
    let firstId: string | null = null;
    this.wornGarments.set({});

    for (const token of tokens) {
      const [rawSlug, rawVariant, rawSize] = token.split('~');
      if (!rawSlug) continue;
      const slug = decodeURIComponent(rawSlug);
      const piece = this.pieceMaps().byProductSlug.get(slug);
      if (!piece) continue;

      const variantId = rawVariant ? decodeURIComponent(rawVariant) : undefined;
      const size = rawSize ? decodeURIComponent(rawSize) : undefined;
      const res = this.wearGarment(piece.garment.id, { variantId, size });
      if (res.ok) {
        applied += 1;
        if (!firstId) firstId = piece.garment.id;
      }
    }

    if (firstId) {
      this.activeGarmentId.set(firstId);
      this.activeAngle.set('front');
    }
    return applied;
  }

  saveCurrentLook(customName?: string): SavedOutfitLook | null {
    const look = this.buildLocalLook(customName);
    if (!look) return null;
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.persistRemoteLook(look).catch(() => undefined);
    }
    return look;
  }

  async saveCurrentLookAsync(customName?: string): Promise<SavedOutfitLook | null> {
    const look = this.buildLocalLook(customName);
    if (!look) return null;
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      return this.persistRemoteLook(look);
    }
    return look;
  }

  private buildLocalLook(customName?: string): SavedOutfitLook | null {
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

  private async persistRemoteLook(look: SavedOutfitLook): Promise<SavedOutfitLook> {
    try {
      const res = await this.apiClient.post<ApiEnvelope<SavedOutfitLook>>('/engagement/outfits', {
        name: look.name,
        wornGarments: look.wornGarments,
        shoeSizeSystem: this.shoeSizeSystem(),
      });
      if (res?.data) {
        this.savedLooks.update((list) =>
          list.map((l) => (l.id === look.id ? res.data : l)),
        );
        this.persistSavedLooks();
        return res.data;
      }
      return look;
    } catch (err) {
      this.savedLooks.update((list) => list.filter((l) => l.id !== look.id));
      this.persistSavedLooks();
      throw err;
    }
  }

  applySavedLook(lookId: string): boolean {
    const found = this.savedLooks().find((l) => l.id === lookId);
    if (!found) return false;

    const maps = this.pieceMaps();
    const cleaned: Partial<Record<GarmentSlot, WornGarmentEntry>> = {};
    const nextVariants = { ...this.selectedVariantsByGarment() };
    const nextSizes = { ...this.selectedSizesByGarment() };
    const nextWidths = { ...this.selectedWidthsByGarment() };

    let firstGarmentId: string | null = null;
    for (const [slot, entry] of Object.entries(found.wornGarments) as [
      GarmentSlot,
      WornGarmentEntry | undefined,
    ][]) {
      if (!entry || !maps.byId.has(entry.garmentId)) continue;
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

  async deleteSavedLook(lookId: string): Promise<boolean> {
    const snapshot = [...this.savedLooks()];
    this.savedLooks.update((list) => list.filter((l) => l.id !== lookId));
    this.persistSavedLooks();
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      try {
        await this.apiClient.delete(
          `/engagement/outfits/${encodeURIComponent(lookId)}`,
        );
        return true;
      } catch {
        this.savedLooks.set(snapshot);
        this.persistSavedLooks();
        return false;
      }
    }
    return true;
  }

  private resolveGarmentCartTarget(
    garmentId: string,
    variantId?: string,
    size?: string,
  ): { productId: string; variantId: string; size: string } | null {
    const piece = this.pieceMaps().byId.get(garmentId);
    if (!piece) return null;
    const { garment, product } = piece;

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

    const matchedSize =
      product.sizes.find((s) => s === rawSize) ??
      product.sizes.find((s) => rawSize.startsWith(s) || s.includes(rawSize)) ??
      rawSize;

    return { productId: product.id, variantId: resolvedVariant, size: matchedSize };
  }

  addGarmentToCart(
    garmentId: string,
    variantId?: string,
    size?: string,
    _shoeWidth?: ShoeWidth,
  ): boolean {
    const target = this.resolveGarmentCartTarget(garmentId, variantId, size);
    if (!target) return false;
    return this.cart.addItem(target.productId, target.variantId, target.size, 1);
  }

  async addGarmentToCartAsync(
    garmentId: string,
    variantId?: string,
    size?: string,
    _shoeWidth?: ShoeWidth,
  ): Promise<boolean> {
    const target = this.resolveGarmentCartTarget(garmentId, variantId, size);
    if (!target) return false;
    return this.cart.addItemAsync(target.productId, target.variantId, target.size, 1);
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

  async addEntireOutfitToCartAsync(): Promise<number> {
    const slots = this.hydratedWornSlots();
    let added = 0;
    for (const item of slots) {
      const ok = await this.addGarmentToCartAsync(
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

  private scopedKey(prefix: string, scope: string): string {
    return scope === 'guest' ? prefix : `${prefix}::${scope}`;
  }

  private hydrateSavedLooks(scope: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(this.scopedKey(SAVED_LOOKS_PREFIX, scope));
      if (!raw) {
        this.savedLooks.set([]);
        return;
      }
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
      } else {
        this.savedLooks.set([]);
      }
    } catch {
      this.savedLooks.set([]);
    }
  }

  private persistSavedLooks(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(
        this.scopedKey(SAVED_LOOKS_PREFIX, this.activeScope),
        JSON.stringify(this.savedLooks()),
      );
    } catch {
      // Ignore storage write errors
    }
  }

  private hydrateActiveOutfit(scope: string): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      const raw = window.localStorage.getItem(this.scopedKey(ACTIVE_OUTFIT_PREFIX, scope));
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {
        activeGarmentId?: string;
        wornGarments?: Partial<Record<GarmentSlot, WornGarmentEntry>>;
      };

      const maps = this.pieceMaps();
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
          if (entry && maps.byId.has(entry.garmentId)) {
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
          if (parsed.activeGarmentId && maps.byId.has(parsed.activeGarmentId)) {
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
        this.scopedKey(ACTIVE_OUTFIT_PREFIX, this.activeScope),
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
