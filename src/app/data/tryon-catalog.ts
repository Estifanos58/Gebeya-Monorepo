import { Product } from '../models/marketplace';
import {
  AvatarDefinition,
  CANONICAL_RIG_VERSION,
  CANONICAL_SKELETON_ID,
  WearableGarment,
} from '../models/try-on';

const VALID_CREATOR = 'Tiffany Do / Google Research & UCF VALID Dataset';
const VALID_SOURCE = 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)';
const VALID_LICENSE_URL = 'https://raw.githubusercontent.com/c-frame/valid-avatars-glb/main/LICENSE';
const CC_BY_4_URL = 'https://creativecommons.org/licenses/by/4.0/legalcode';

/**
 * Curated Virtual Fashion Model Collection — 6 realistic, high-resolution (58,724-triangle)
 * digital humans from the MIT-licensed VALID dataset sharing the canonical
 * `valid-humanoid-v2` 22-bone core rig.
 */
export const AVATAR_CATALOG: readonly AvatarDefinition[] = [
  {
    id: 'avatar-selam',
    name: 'Selam',
    originNote: 'VALID Black Female Model',
    appearancePreset: 'East African · Natural Waves',
    skinTone: 'Warm Espresso',
    skinToneHex: '#5A3624',
    genderPresentation: 'feminine',
    bodyShape: 'athletic',
    heightCm: 174,
    modelUrl: '/assets/tryon/avatars/avatar-selam.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-selam.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-selam.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-dawit',
    name: 'Dawit',
    originNote: 'VALID Black Male Model',
    appearancePreset: 'East African · Close Crop',
    skinTone: 'Rich Umber',
    skinToneHex: '#6B422C',
    genderPresentation: 'masculine',
    bodyShape: 'broad',
    heightCm: 179,
    modelUrl: '/assets/tryon/avatars/avatar-dawit.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-dawit.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-dawit.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-hana',
    name: 'Hana',
    originNote: 'VALID Asian Female Model',
    appearancePreset: 'East Asian · Shoulder Length',
    skinTone: 'Warm Ivory',
    skinToneHex: '#E2BEA2',
    genderPresentation: 'feminine',
    bodyShape: 'classic',
    heightCm: 172,
    modelUrl: '/assets/tryon/avatars/avatar-hana.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-hana.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-hana.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-tariq',
    name: 'Tariq',
    originNote: 'VALID MENA Male Model',
    appearancePreset: 'Middle Eastern · Sculpted Crop',
    skinTone: 'Golden Olive',
    skinToneHex: '#BA8B64',
    genderPresentation: 'masculine',
    bodyShape: 'lean',
    heightCm: 181,
    modelUrl: '/assets/tryon/avatars/avatar-tariq.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-tariq.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-tariq.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-amara',
    name: 'Amara',
    originNote: 'VALID Hispanic Female Model',
    appearancePreset: 'Latina · Editorial Silhouette',
    skinTone: 'Warm Caramel',
    skinToneHex: '#9A6B4A',
    genderPresentation: 'feminine',
    bodyShape: 'curvy',
    heightCm: 171,
    modelUrl: '/assets/tryon/avatars/avatar-amara.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-amara.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-amara.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-noa',
    name: 'Noa',
    originNote: 'VALID White Male Model',
    appearancePreset: 'European · Tailored Studio',
    skinTone: 'Fair Rose',
    skinToneHex: '#E8C5B0',
    genderPresentation: 'masculine',
    bodyShape: 'athletic',
    heightCm: 182,
    modelUrl: '/assets/tryon/avatars/avatar-noa.glb',
    lodModelUrl: '/assets/tryon/avatars/avatar-noa.lod.glb',
    hasLod: true,
    thumbnailUrl: '/assets/tryon/thumbnails/avatar-noa.jpg',
    skeletonId: CANONICAL_SKELETON_ID,
    rigVersion: CANONICAL_RIG_VERSION,
    supportedAnimationIds: ['idle_runway'],
    defaultScale: 1.0,
    license: 'MIT',
    creator: VALID_CREATOR,
    source: VALID_SOURCE,
    licenseUrl: VALID_LICENSE_URL,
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
  license: string;
  creator: string;
  source: string;
  licenseUrl: string;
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
    license: 'CC-BY-4.0',
    creator: 'nicoletabb (Objaverse / Sketchfab) + Poly Haven CC0 Wool PBR',
    source: 'Objaverse Clean — tan-woman-s-coat-e31287fe (re-rigged to valid-humanoid-v2)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'KendellRummage (Objaverse / Sketchfab)',
    source: 'Objaverse Clean — leather-jacket (re-rigged to valid-humanoid-v2)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'eigenscene (Objaverse / Sketchfab)',
    source: 'Objaverse Clean — CLO3D tailored shirt (re-rigged to valid-humanoid-v2)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'Ali Şahan Yalçın (Objaverse / Sketchfab)',
    source: 'Objaverse Clean — CLO3D Super 120s Wool Trousers (re-rigged to valid-humanoid-v2)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'Ali Şahan Yalçın (Objaverse / Sketchfab)',
    source: 'Objaverse Clean — CLO3D Woven Midi Dress (re-rigged to valid-humanoid-v2)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'Google Research (Google Scanned Objects)',
    source: 'Google Scanned Objects — Timberland 6-Inch Leather Boot (paired & re-rigged)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'Shopify (2021)',
    source: 'KhronosGroup/glTF-Sample-Assets — MaterialsVariantsShoe (paired & re-rigged)',
    licenseUrl: CC_BY_4_URL,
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
    license: 'CC-BY-4.0',
    creator: 'Eric Chadwick / Darmstadt Graphics Group GmbH (2024)',
    source: 'KhronosGroup/glTF-Sample-Assets — SunglassesKhronos (re-rigged to Head)',
    licenseUrl: CC_BY_4_URL,
  },
];

const TEMPLATE_SPEC_BY_DISPLAY_URL = new Map<string, WearableSpecSeed>([
  ['/assets/models/shemma-overcoat.glb', WEARABLE_SPECS[0]],
  ['/assets/models/obsidian-blazer.glb', WEARABLE_SPECS[1]],
  ['/assets/models/linen-tunic-shirt.glb', WEARABLE_SPECS[2]],
  ['/assets/models/pleated-trousers.glb', WEARABLE_SPECS[3]],
  ['/assets/models/habesha-midi-dress.glb', WEARABLE_SPECS[4]],
  ['/assets/models/chelsea-boot.glb', WEARABLE_SPECS[5]],
  ['/assets/models/court-sneaker.glb', WEARABLE_SPECS[6]],
  ['/assets/models/horizon-sunglasses.glb', WEARABLE_SPECS[7]],
]);

/**
 * Builds the verified list of rigged wearable garments bound to real catalog products.
 * Includes the 8 flagship wearables plus curated independent-house pieces across fashion,
 * footwear, and eyewear accessories that map directly to a verified rigged wearable GLB.
 * Non-wearable products (leather bags, jewelry, ceramics, watches) are strictly excluded.
 */
export function buildWearableGarmentCatalog(products: readonly Product[]): WearableGarment[] {
  const byId = new Map<string, Product>();
  for (const p of products) {
    byId.set(p.id, p);
  }

  const wearables: WearableGarment[] = [];
  const includedProductIds = new Set<string>();

  const pushWearable = (product: Product, spec: WearableSpecSeed, customId?: string) => {
    includedProductIds.add(product.id);
    wearables.push({
      id: customId ?? spec.id,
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
      modelRepresentation: product.modelRepresentation ?? 'illustrative',
      license: spec.license,
      creator: spec.creator,
      source: spec.source,
      licenseUrl: spec.licenseUrl,
    });
  };

  // 1. Flagship wearables (exact stable IDs)
  for (const spec of WEARABLE_SPECS) {
    const product = byId.get(spec.productId);
    if (!product) continue;
    pushWearable(product, spec);
  }

  // 2. Curated partner-house wearables (1 additional house edition per wearable slot)
  const extraBySlot = new Set<WearableGarment['garmentSlot']>();
  for (const product of products) {
    if (includedProductIds.has(product.id)) continue;
    const displayUrl = product.displayModelUrl ?? product.modelUrl;
    if (!displayUrl) continue;
    const templateSpec = TEMPLATE_SPEC_BY_DISPLAY_URL.get(displayUrl);
    if (!templateSpec) continue;
    if (extraBySlot.has(templateSpec.garmentSlot)) continue;
    extraBySlot.add(templateSpec.garmentSlot);
    pushWearable(product, templateSpec, `garment-${product.slug}`);
  }

  return wearables;
}
