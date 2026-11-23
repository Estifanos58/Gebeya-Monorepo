import { Product } from '../models/marketplace';
import {
  AvatarDefinition,
  CANONICAL_RIG_VERSION,
  CANONICAL_SKELETON_ID,
  WearableGarment,
} from '../models/try-on';

/**
 * Curated Virtual Fashion Model Collection — 6 diverse human models
 * sharing the canonical `gebeya-humanoid-v1` 20-bone skeleton.
 * All garments and footwear work across every model without skin-tone restrictions.
 */
export const AVATAR_CATALOG: readonly AvatarDefinition[] = [
  {
    id: 'avatar-selam',
    name: 'Selam',
    originNote: 'Addis Editorial Model',
    appearancePreset: 'East African · Braided Crown',
    skinTone: 'Warm Espresso',
    skinToneHex: '#5A3624',
    genderPresentation: 'feminine',
    bodyShape: 'athletic',
    heightCm: 174,
    modelUrl: '/assets/tryon/avatars/avatar-selam.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-selam.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-selam.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'CC0-1.0',
  },
  {
    id: 'avatar-dawit',
    name: 'Dawit',
    originNote: 'Men’s Tailoring Model',
    appearancePreset: 'East African · Tapered Fade',
    skinTone: 'Rich Umber',
    skinToneHex: '#6B422C',
    genderPresentation: 'masculine',
    bodyShape: 'broad',
    heightCm: 184,
    modelUrl: '/assets/tryon/avatars/avatar-dawit.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-dawit.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-dawit.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.057,
    license: 'CC0-1.0',
  },
  {
    id: 'avatar-hana',
    name: 'Hana',
    originNote: 'Runway Classic Model',
    appearancePreset: 'East Asian · Sleek Bob',
    skinTone: 'Warm Ivory',
    skinToneHex: '#E2BEA2',
    genderPresentation: 'feminine',
    bodyShape: 'classic',
    heightCm: 166,
    modelUrl: '/assets/tryon/avatars/avatar-hana.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-hana.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-hana.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 0.954,
    license: 'CC0-1.0',
  },
  {
    id: 'avatar-tariq',
    name: 'Tariq',
    originNote: 'Contemporary Menswear Model',
    appearancePreset: 'Mediterranean · Wavy Crop',
    skinTone: 'Golden Olive',
    skinToneHex: '#BA8B64',
    genderPresentation: 'masculine',
    bodyShape: 'lean',
    heightCm: 180,
    modelUrl: '/assets/tryon/avatars/avatar-tariq.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-tariq.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-tariq.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.034,
    license: 'CC0-1.0',
  },
  {
    id: 'avatar-amara',
    name: 'Amara',
    originNote: 'Atelier Curve Model',
    appearancePreset: 'West African · Sculpted Afro',
    skinTone: 'Deep Mahogany',
    skinToneHex: '#432619',
    genderPresentation: 'feminine',
    bodyShape: 'curvy',
    heightCm: 171,
    modelUrl: '/assets/tryon/avatars/avatar-amara.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-amara.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-amara.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 0.983,
    license: 'CC0-1.0',
  },
  {
    id: 'avatar-noa',
    name: 'Noa',
    originNote: 'Androgynous Studio Model',
    appearancePreset: 'Mixed Heritage · Short Locs',
    skinTone: 'Warm Caramel',
    skinToneHex: '#9A6B4A',
    genderPresentation: 'androgynous',
    bodyShape: 'athletic',
    heightCm: 176,
    modelUrl: '/assets/tryon/avatars/avatar-noa.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-noa.lod.glb',
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-noa.svg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.011,
    license: 'CC0-1.0',
  },
];

interface WearableSpecSeed {
  id: string;
  productId: string;
  garmentSlot: WearableGarment['garmentSlot'];
  fitType: WearableGarment['fitType'];
  layerPriority: number;
  wearableModelUrl: string;
  lodWearableModelUrl: string;
  supportsFootwearFocus?: boolean;
  defaultSize: string;
  availableSizes: readonly string[];
}

const WEARABLE_SPECS: readonly WearableSpecSeed[] = [
  {
    id: 'garment-shemma-overcoat',
    productId: 'prod-shemma-coat',
    garmentSlot: 'outerwear',
    fitType: 'relaxed',
    layerPriority: 30,
    wearableModelUrl: '/assets/tryon/garments/wearable-shemma-overcoat.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-shemma-overcoat.lod.glb',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-obsidian-blazer',
    productId: 'prod-obsidian-blazer',
    garmentSlot: 'outerwear',
    fitType: 'tailored',
    layerPriority: 28,
    wearableModelUrl: '/assets/tryon/garments/wearable-obsidian-blazer.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-obsidian-blazer.lod.glb',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-linen-tunic-shirt',
    productId: 'prod-addis-linen-shirt',
    garmentSlot: 'top',
    fitType: 'tailored',
    layerPriority: 15,
    wearableModelUrl: '/assets/tryon/garments/wearable-linen-tunic-shirt.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-linen-tunic-shirt.lod.glb',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-pleated-trousers',
    productId: 'prod-entoto-trousers',
    garmentSlot: 'bottom',
    fitType: 'tailored',
    layerPriority: 14,
    wearableModelUrl: '/assets/tryon/garments/wearable-pleated-trousers.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-pleated-trousers.lod.glb',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-habesha-midi-dress',
    productId: 'prod-axum-column-dress',
    garmentSlot: 'dress',
    fitType: 'tailored',
    layerPriority: 20,
    wearableModelUrl: '/assets/tryon/garments/wearable-habesha-midi-dress.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-habesha-midi-dress.lod.glb',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-chelsea-boots',
    productId: 'prod-chelsea-boot',
    garmentSlot: 'footwear',
    fitType: 'structured',
    layerPriority: 12,
    wearableModelUrl: '/assets/tryon/garments/wearable-chelsea-boots.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-chelsea-boots.lod.glb',
    supportsFootwearFocus: true,
    defaultSize: 'EU 41',
    availableSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
  },
  {
    id: 'garment-court-sneakers',
    productId: 'prod-alabaster-sneaker',
    garmentSlot: 'footwear',
    fitType: 'structured',
    layerPriority: 12,
    wearableModelUrl: '/assets/tryon/garments/wearable-court-sneakers.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-court-sneakers.lod.glb',
    supportsFootwearFocus: true,
    defaultSize: 'EU 41',
    availableSizes: ['EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
  },
  {
    id: 'garment-horizon-sunglasses',
    productId: 'prod-horizon-sunglasses',
    garmentSlot: 'accessory',
    fitType: 'structured',
    layerPriority: 40,
    wearableModelUrl: '/assets/tryon/garments/wearable-horizon-sunglasses.glb',
    lodWearableModelUrl: '/assets/tryon/garments/wearable-horizon-sunglasses.lod.glb',
    defaultSize: '49-21-145',
    availableSizes: ['49-21-145', '52-21-145'],
  },
];

/**
 * Builds the verified list of rigged wearable garments bound to real catalog products.
 * Products without a dedicated rigged wearable GLB are intentionally excluded.
 */
export function buildWearableGarmentCatalog(products: readonly Product[]): WearableGarment[] {
  const byId = new Map<string, Product>();
  for (const p of products) {
    byId.set(p.id, p);
  }

  const wearables: WearableGarment[] = [];
  for (const spec of WEARABLE_SPECS) {
    const product = byId.get(spec.productId);
    if (!product) continue;
    wearables.push({
      id: spec.id,
      productId: product.id,
      productSlug: product.slug,
      vendorId: product.vendorId,
      name: product.name,
      categorySlug: product.categorySlug,
      garmentSlot: spec.garmentSlot,
      wearableModelUrl: spec.wearableModelUrl,
      lodWearableModelUrl: spec.lodWearableModelUrl,
      compatibleSkeletonId: CANONICAL_SKELETON_ID,
      compatibleRigVersion: CANONICAL_RIG_VERSION,
      fitType: spec.fitType,
      layerPriority: spec.layerPriority,
      defaultVariantId: product.variants[0]?.id ?? '',
      defaultSize: spec.defaultSize,
      availableSizes: spec.availableSizes,
      supportsFootwearFocus: Boolean(spec.supportsFootwearFocus),
      license: 'CC0-1.0',
    });
  }
  return wearables;
}
