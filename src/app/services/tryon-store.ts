import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { AVATAR_CATALOG, buildWearableGarmentCatalog } from '../data/tryon-catalog';
import { Product, ProductVariant, Vendor } from '../models/marketplace';
import {
  AvatarDefinition,
  BodyMeasurementRecommendation,
  computeZoneFitAssessment,
  DEFAULT_BODY_MEASUREMENTS,
  formatShoeSizeLabel,
  GarmentSlot,
  isFixedViewPreset,
  isGarmentCompatibleWithAvatar,
  OutfitState,
  recommendApparelSize,
  recommendClosestAvatar,
  recommendShoeSizeEu,
  SavedOutfitLook,
  ShoeSizeSystem,
  ShoeWidth,
  TryOnPoseMode,
  TryOnViewPreset,
  UserBodyMeasurements,
  WearableGarment,
  WornGarmentEntry,
  ZoneFitAssessment,
} from '../models/try-on';
import { CartStore } from './cart-store';
import { CatalogRepository } from './catalog';

const SAVED_LOOKS_KEY = 'gebeya3d_saved_looks_v1';
const ACTIVE_OUTFIT_KEY = 'gebeya3d_active_outfit_v1';
const BODY_MEASUREMENTS_KEY = 'gebeya3d_body_measurements_v1';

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

  readonly avatars: readonly AvatarDefinition[] = AVATAR_CATALOG;
  readonly wearables: readonly WearableGarment[] = buildWearableGarmentCatalog(
    this.catalog.getProducts(),
  );

  private readonly wearableById = new Map<string, WearableGarment>(
    this.wearables.map((w) => [w.id, w]),
  );
  private readonly wearableByProductId = new Map<string, WearableGarment>(
    this.wearables.map((w) => [w.productId, w]),
  );
  private readonly wearableByProductSlug = new Map<string, WearableGarment>(
    this.wearables.map((w) => [w.productSlug, w]),
  );

  readonly hydratedWearables: readonly HydratedWearable[] = this.wearables
    .map((garment) => {
      const product = this.catalog.getProductById(garment.productId);
      const vendor = product ? this.catalog.getVendorById(product.vendorId) : undefined;
      if (!product || !vendor) return null;
      return { garment, product, vendor };
    })
    .filter((item): item is HydratedWearable => item !== null);

  readonly selectedAvatarId = signal<string>(AVATAR_CATALOG[0].id);
  readonly wornGarments = signal<Partial<Record<GarmentSlot, WornGarmentEntry>>>({});
  readonly activeViewPreset = signal<TryOnViewPreset>('front');
  readonly activePose = signal<TryOnPoseMode>('editorial');
  readonly footwearFocusMode = signal<boolean>(false);
  readonly autoRotate = signal<boolean>(false);
  readonly shoeSizeSystem = signal<ShoeSizeSystem>('EU');
  readonly savedLooks = signal<SavedOutfitLook[]>([]);
  readonly activeCategoryFilter = signal<'all' | GarmentSlot>('all');
  readonly selectedWardrobeGarmentId = signal<string>(this.wearables[0]?.id ?? '');
  readonly bodyMeasurements = signal<UserBodyMeasurements>({ ...DEFAULT_BODY_MEASUREMENTS });

  readonly selectedAvatar = computed<AvatarDefinition>(
    () =>
      this.avatars.find((a) => a.id === this.selectedAvatarId()) ?? this.avatars[0],
  );

  readonly measurementRecommendation = computed<BodyMeasurementRecommendation>(() => {
    const m = this.bodyMeasurements();
    const closest = recommendClosestAvatar(this.avatars, m);
    return {
      apparelSize: recommendApparelSize(m),
      shoeSizeEu: recommendShoeSizeEu(m.footLengthCm),
      recommendedAvatarId: closest.id,
      recommendedAvatarName: closest.name,
    };
  });

  readonly zoneFitAssessment = computed<ZoneFitAssessment>(() => {
    const m = this.bodyMeasurements();
    const worn = this.wornGarments();
    const apparelEntry = worn.top ?? worn.dress ?? worn.outerwear ?? worn.bottom;
    const footwearEntry = worn.footwear;
    return computeZoneFitAssessment(m, apparelEntry?.size, footwearEntry?.size);
  });

  readonly outfitState = computed<OutfitState>(() => ({
    avatarId: this.selectedAvatarId(),
    wornGarments: this.wornGarments(),
    activeViewPreset: this.activeViewPreset(),
    footwearFocusMode: this.footwearFocusMode(),
    autoRotate: this.autoRotate(),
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
      'accessory',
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

      result.push({
        slot,
        entry,
        garment,
        product,
        vendor,
        variant,
        unitPrice: product.price + variant.priceDelta,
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
    if (
      isPlatformBrowser(this.platformId) &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.activePose.set('neutral');
    }
    this.hydrateSavedLooks();
    this.hydrateBodyMeasurements();
    const restored = this.hydrateActiveOutfit();
    if (!restored) {
      this.applyDefaultRunwayLook();
    }
  }

  setPoseMode(pose: TryOnPoseMode): void {
    this.activePose.set(pose);
  }

  getWearableForProductId(productId: string): WearableGarment | undefined {
    return this.wearableByProductId.get(productId);
  }

  getWearableForProductSlug(slug: string): WearableGarment | undefined {
    return this.wearableByProductSlug.get(slug);
  }

  isProductWearable(productId: string): boolean {
    return this.wearableByProductId.has(productId);
  }

  isGarmentWorn(garmentId: string): boolean {
    const worn = this.wornGarments();
    return Object.values(worn).some((entry) => entry?.garmentId === garmentId);
  }

  /**
   * Switches avatar while preserving every compatible worn garment across the outfit.
   */
  selectAvatar(avatarId: string): boolean {
    const nextAvatar = this.avatars.find((a) => a.id === avatarId);
    if (!nextAvatar) return false;

    this.selectedAvatarId.set(nextAvatar.id);

    // Filter only if any worn garment were ever incompatible (all canonical garments stay worn)
    const current = this.wornGarments();
    const preserved: Partial<Record<GarmentSlot, WornGarmentEntry>> = {};
    for (const [slotKey, entry] of Object.entries(current) as [
      GarmentSlot,
      WornGarmentEntry | undefined,
    ][]) {
      if (!entry) continue;
      const garment = this.wearableById.get(entry.garmentId);
      if (garment && isGarmentCompatibleWithAvatar(garment, nextAvatar)) {
        preserved[slotKey] = entry;
      }
    }

    this.wornGarments.set(preserved);
    this.persistActiveOutfit();
    return true;
  }

  /**
   * Attaches or replaces a wearable garment in its designated slot on the current avatar.
   * Respects dress vs top/bottom exclusivity so garments never overlap unnaturally.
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
      return { ok: false, reason: 'Garment is not available in the wearable catalog.' };
    }
    const avatar = this.selectedAvatar();
    if (!isGarmentCompatibleWithAvatar(garment, avatar)) {
      return {
        ok: false,
        reason: `${garment.name} is not compatible with ${avatar.name}'s rig.`,
      };
    }

    const product = this.catalog.getProductById(garment.productId);
    const chosenVariantId =
      options?.variantId ??
      this.wornGarments()[garment.garmentSlot]?.variantId ??
      garment.defaultVariantId ??
      product?.variants[0]?.id ??
      '';
    const validVariant =
      product?.variants.find((v) => v.id === chosenVariantId)?.id ??
      product?.variants[0]?.id ??
      chosenVariantId;

    const chosenSize = options?.size ?? garment.defaultSize;
    const chosenWidth: ShoeWidth | undefined =
      garment.garmentSlot === 'footwear'
        ? (options?.shoeWidth ??
            this.wornGarments().footwear?.shoeWidth ??
            'standard')
        : undefined;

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

    this.selectedWardrobeGarmentId.set(garment.id);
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
    this.wornGarments.update((current) => {
      const entry = current[slot];
      if (!entry) return current;
      return {
        ...current,
        [slot]: { ...entry, variantId },
      };
    });
    this.persistActiveOutfit();
  }

  setSlotSize(slot: GarmentSlot, size: string): void {
    this.wornGarments.update((current) => {
      const entry = current[slot];
      if (!entry) return current;
      return {
        ...current,
        [slot]: { ...entry, size },
      };
    });
    this.persistActiveOutfit();
  }

  setSlotWidth(slot: GarmentSlot, shoeWidth: ShoeWidth): void {
    this.wornGarments.update((current) => {
      const entry = current[slot];
      if (!entry) return current;
      return {
        ...current,
        [slot]: { ...entry, shoeWidth },
      };
    });
    this.persistActiveOutfit();
  }

  setViewPreset(preset: TryOnViewPreset): void {
    this.activeViewPreset.set(preset);
    // Fixed camera angles stop auto-rotation so the chosen front/back/side/shoe view stays locked;
    // only the continuous 360° runway preset enables automatic turntable rotation.
    this.autoRotate.set(!isFixedViewPreset(preset));
    const isFootwearPreset =
      preset === 'shoeFront' ||
      preset === 'shoeBack' ||
      preset === 'shoeSide' ||
      preset === 'shoeTop' ||
      preset === 'shoeSole';
    this.footwearFocusMode.set(isFootwearPreset);
  }

  setFootwearFocusMode(enabled: boolean): void {
    this.footwearFocusMode.set(enabled);
    this.autoRotate.set(false);
    if (enabled) {
      this.activeViewPreset.set('shoeFront');
    } else {
      this.activeViewPreset.set('front');
    }
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate.set(enabled);
  }

  toggleAutoRotate(): void {
    this.autoRotate.update((v) => !v);
  }

  setShoeSizeSystem(system: ShoeSizeSystem): void {
    this.shoeSizeSystem.set(system);
  }

  setCategoryFilter(filter: 'all' | GarmentSlot): void {
    this.activeCategoryFilter.set(filter);
  }

  updateBodyMeasurements(partial: Partial<UserBodyMeasurements>): void {
    const clamp = (val: number | undefined, fallback: number, min: number, max: number) => {
      const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
      return Math.round(Math.max(min, Math.min(max, n)) * 10) / 10;
    };
    this.bodyMeasurements.update((prev) => ({
      heightCm: clamp(partial.heightCm, prev.heightCm, 145, 205),
      chestCm: clamp(partial.chestCm, prev.chestCm, 75, 130),
      waistCm: clamp(partial.waistCm, prev.waistCm, 58, 118),
      hipCm: clamp(partial.hipCm, prev.hipCm, 80, 136),
      footLengthCm: clamp(partial.footLengthCm, prev.footLengthCm, 22.0, 31.0),
      fitPreference: partial.fitPreference ?? prev.fitPreference,
    }));
    this.persistBodyMeasurements();
  }

  resetBodyMeasurements(): void {
    this.bodyMeasurements.set({ ...DEFAULT_BODY_MEASUREMENTS });
    this.persistBodyMeasurements();
  }

  /**
   * Applies the measurement-derived apparel size, shoe size, and closest avatar
   * to the currently worn ensemble.
   */
  applyRecommendedSizesToOutfit(): BodyMeasurementRecommendation {
    const rec = this.measurementRecommendation();
    this.selectAvatar(rec.recommendedAvatarId);
    this.wornGarments.update((current) => {
      const next: Partial<Record<GarmentSlot, WornGarmentEntry>> = { ...current };
      for (const [slotKey, entry] of Object.entries(next) as [
        GarmentSlot,
        WornGarmentEntry | undefined,
      ][]) {
        if (!entry) continue;
        const garment = this.wearableById.get(entry.garmentId);
        if (!garment) continue;
        if (slotKey === 'footwear') {
          const targetShoe = garment.availableSizes.includes(rec.shoeSizeEu)
            ? rec.shoeSizeEu
            : garment.defaultSize;
          next[slotKey] = { ...entry, size: targetShoe };
        } else if (slotKey !== 'accessory') {
          const targetApparel = garment.availableSizes.includes(rec.apparelSize)
            ? rec.apparelSize
            : garment.defaultSize;
          next[slotKey] = { ...entry, size: targetApparel };
        }
      }
      return next;
    });
    this.persistActiveOutfit();
    return rec;
  }

  /**
   * Loads a curated editorial runway look (linen shirt + pleated trousers + chelsea boots).
   */
  applyDefaultRunwayLook(): void {
    this.wornGarments.set({});
    this.wearGarment('garment-linen-tunic-shirt');
    this.wearGarment('garment-pleated-trousers');
    this.wearGarment('garment-shemma-overcoat');
    this.wearGarment('garment-chelsea-boots');
    this.activeViewPreset.set('front');
    this.footwearFocusMode.set(false);
  }

  /**
   * Deep-links a product slug into the Virtual Fashion Studio.
   * Only dresses products that have a verified rigged wearable model.
   */
  openWithProductSlug(productSlug: string): DeepLinkResult {
    const product = this.catalog.getProductBySlug(productSlug);
    if (!product) {
      return { matched: false, isWearable: false };
    }
    const wearable = this.wearableByProductId.get(product.id);
    if (!wearable) {
      return {
        matched: true,
        isWearable: false,
        productName: product.name,
        productSlug: product.slug,
      };
    }

    this.wearGarment(wearable.id);
    this.selectedWardrobeGarmentId.set(wearable.id);

    if (wearable.supportsFootwearFocus) {
      this.setFootwearFocusMode(true);
      this.setCategoryFilter('footwear');
    } else {
      this.setFootwearFocusMode(false);
      this.setViewPreset('front');
      this.setCategoryFilter('all');
    }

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

    const avatar = this.selectedAvatar();
    const lookName =
      customName?.trim() ||
      `${avatar.name} · ${slots[0].product.name.split(' ').slice(0, 2).join(' ')} Look`;

    const look: SavedOutfitLook = {
      id: `look-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: lookName,
      savedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      avatarId: avatar.id,
      wornGarments: { ...this.wornGarments() },
    };

    this.savedLooks.update((list) => [look, ...list].slice(0, 12));
    this.persistSavedLooks();
    return look;
  }

  applySavedLook(lookId: string): boolean {
    const found = this.savedLooks().find((l) => l.id === lookId);
    if (!found) return false;
    this.selectedAvatarId.set(found.avatarId);
    this.wornGarments.set({ ...found.wornGarments });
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

    const wornEntry = this.wornGarments()[garment.garmentSlot];
    const resolvedVariant =
      variantId ??
      (wornEntry?.garmentId === garmentId ? wornEntry.variantId : undefined) ??
      garment.defaultVariantId;
    const rawSize =
      size ??
      (wornEntry?.garmentId === garmentId ? wornEntry.size : undefined) ??
      garment.defaultSize;
    const resolvedWidth =
      shoeWidth ??
      (wornEntry?.garmentId === garmentId ? wornEntry.shoeWidth : undefined);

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

  private hydrateSavedLooks(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(SAVED_LOOKS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (x): x is SavedOutfitLook =>
            typeof x === 'object' &&
            x !== null &&
            typeof (x as SavedOutfitLook).id === 'string' &&
            typeof (x as SavedOutfitLook).name === 'string' &&
            typeof (x as SavedOutfitLook).avatarId === 'string' &&
            typeof (x as SavedOutfitLook).wornGarments === 'object',
        );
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
        avatarId?: string;
        wornGarments?: Partial<Record<GarmentSlot, WornGarmentEntry>>;
      };
      if (parsed.avatarId && this.avatars.some((a) => a.id === parsed.avatarId)) {
        this.selectedAvatarId.set(parsed.avatarId);
      }
      if (parsed.wornGarments && typeof parsed.wornGarments === 'object') {
        const cleaned: Partial<Record<GarmentSlot, WornGarmentEntry>> = {};
        for (const [slot, entry] of Object.entries(parsed.wornGarments) as [
          GarmentSlot,
          WornGarmentEntry | undefined,
        ][]) {
          if (entry && this.wearableById.has(entry.garmentId)) {
            cleaned[slot] = entry;
          }
        }
        if (Object.keys(cleaned).length > 0) {
          this.wornGarments.set(cleaned);
          return true;
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return false;
  }

  private hydrateBodyMeasurements(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(BODY_MEASUREMENTS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<UserBodyMeasurements>;
      if (parsed && typeof parsed === 'object') {
        this.updateBodyMeasurements(parsed);
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private persistBodyMeasurements(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(
        BODY_MEASUREMENTS_KEY,
        JSON.stringify(this.bodyMeasurements()),
      );
    } catch {
      // Ignore storage write errors
    }
  }

  private persistActiveOutfit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(
        ACTIVE_OUTFIT_KEY,
        JSON.stringify({
          avatarId: this.selectedAvatarId(),
          wornGarments: this.wornGarments(),
        }),
      );
    } catch {
      // Ignore storage write errors
    }
  }
}
