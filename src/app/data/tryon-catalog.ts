import { Product } from '../models/marketplace';
import { GarmentSlot, WearableGarment } from '../models/try-on';

interface StudioPieceSpec {
  id: string;
  productId: string;
  garmentSlot: GarmentSlot;
  defaultSize: string;
  availableSizes: readonly string[];
}

const STUDIO_PIECE_SPECS: readonly StudioPieceSpec[] = [
  {
    id: 'garment-shemma-overcoat',
    productId: 'prod-shemma-coat',
    garmentSlot: 'outerwear',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-obsidian-blazer',
    productId: 'prod-obsidian-blazer',
    garmentSlot: 'outerwear',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-linen-tunic-shirt',
    productId: 'prod-addis-linen-shirt',
    garmentSlot: 'top',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-pleated-trousers',
    productId: 'prod-entoto-trousers',
    garmentSlot: 'bottom',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-habesha-midi-dress',
    productId: 'prod-axum-column-dress',
    garmentSlot: 'dress',
    defaultSize: 'M',
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'garment-chelsea-boots',
    productId: 'prod-chelsea-boot',
    garmentSlot: 'footwear',
    defaultSize: 'EU 41',
    availableSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
  },
  {
    id: 'garment-court-sneakers',
    productId: 'prod-alabaster-sneaker',
    garmentSlot: 'footwear',
    defaultSize: 'EU 41',
    availableSizes: ['EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
  },
  {
    id: 'garment-saddle-tote',
    productId: 'prod-saddle-tote',
    garmentSlot: 'bags',
    defaultSize: 'Medium',
    availableSizes: ['Medium', 'Large'],
  },
  {
    id: 'garment-leather-weekender',
    productId: 'prod-espresso-weekender',
    garmentSlot: 'bags',
    defaultSize: '48L Cabin',
    availableSizes: ['48L Cabin', '55L Extended'],
  },
  {
    id: 'garment-solstice-cuff',
    productId: 'prod-solstice-cuff',
    garmentSlot: 'jewelry',
    defaultSize: 'S/M',
    availableSizes: ['S/M', 'M/L'],
  },
  {
    id: 'garment-signet-ring',
    productId: 'prod-signet-ring',
    garmentSlot: 'jewelry',
    defaultSize: 'US 8',
    availableSizes: ['US 6', 'US 7', 'US 8', 'US 9', 'US 10'],
  },
  {
    id: 'garment-ceramic-amphora',
    productId: 'prod-rift-vessel',
    garmentSlot: 'home',
    defaultSize: '28 cm',
    availableSizes: ['28 cm', '36 cm'],
  },
  {
    id: 'garment-travertine-bowl',
    productId: 'prod-travertine-bowl-set',
    garmentSlot: 'home',
    defaultSize: '26 cm Bowl',
    availableSizes: ['26 cm Bowl', '32 cm Gallery Bowl'],
  },
  {
    id: 'garment-kaffa-jebena',
    productId: 'prod-kaffa-jebena',
    garmentSlot: 'home',
    defaultSize: 'Standard (950 ml)',
    availableSizes: ['Standard (950 ml)', 'Ceremonial (1.4 L)'],
  },
  {
    id: 'garment-entoto-lamp',
    productId: 'prod-entoto-lamp',
    garmentSlot: 'home',
    defaultSize: 'Table (54 cm)',
    availableSizes: ['Table (54 cm)', 'Console (66 cm)'],
  },
  {
    id: 'garment-jimma-stool',
    productId: 'prod-jimma-stool',
    garmentSlot: 'home',
    defaultSize: 'Low Stool (44 cm)',
    availableSizes: ['Low Stool (44 cm)', 'Side Table (50 cm)'],
  },
  {
    id: 'garment-atelier-timepiece',
    productId: 'prod-merkato-watch',
    garmentSlot: 'timepiece',
    defaultSize: '40 mm',
    availableSizes: ['38 mm', '40 mm'],
  },
  {
    id: 'garment-horizon-sunglasses',
    productId: 'prod-horizon-sunglasses',
    garmentSlot: 'accessory',
    defaultSize: '49-21-145',
    availableSizes: ['49-21-145', '52-21-145'],
  },
];

const TEMPLATE_SPEC_BY_DISPLAY_URL = new Map<string, StudioPieceSpec>([
  ['/assets/models/shemma-overcoat.glb', STUDIO_PIECE_SPECS[0]],
  ['/assets/models/obsidian-blazer.glb', STUDIO_PIECE_SPECS[1]],
  ['/assets/models/linen-tunic-shirt.glb', STUDIO_PIECE_SPECS[2]],
  ['/assets/models/pleated-trousers.glb', STUDIO_PIECE_SPECS[3]],
  ['/assets/models/habesha-midi-dress.glb', STUDIO_PIECE_SPECS[4]],
  ['/assets/models/chelsea-boot.glb', STUDIO_PIECE_SPECS[5]],
  ['/assets/models/court-sneaker.glb', STUDIO_PIECE_SPECS[6]],
  ['/assets/models/saddle-tote.glb', STUDIO_PIECE_SPECS[7]],
  ['/assets/models/travel-weekender.glb', STUDIO_PIECE_SPECS[8]],
  ['/assets/models/solstice-cuff.glb', STUDIO_PIECE_SPECS[9]],
  ['/assets/models/onyx-signet-ring.glb', STUDIO_PIECE_SPECS[10]],
  ['/assets/models/ceramic-amphora.glb', STUDIO_PIECE_SPECS[11]],
  ['/assets/models/travertine-bowl-set.glb', STUDIO_PIECE_SPECS[12]],
  ['/assets/models/atelier-timepiece.glb', STUDIO_PIECE_SPECS[16]],
  ['/assets/models/horizon-sunglasses.glb', STUDIO_PIECE_SPECS[17]],
]);

export function inferStudioSlotForProduct(product: Product): GarmentSlot {
  const displayUrl = product.displayModelUrl ?? product.modelUrl;
  if (displayUrl) {
    const matched = TEMPLATE_SPEC_BY_DISPLAY_URL.get(displayUrl);
    if (matched) return matched.garmentSlot;
  }
  switch (product.categorySlug) {
    case 'leather-goods':
      return 'bags';
    case 'fine-jewelry':
      return 'jewelry';
    case 'home-objects':
      return 'home';
    case 'footwear':
      return 'footwear';
    case 'accessories':
      return product.proceduralType === 'atelier-timepiece' ? 'timepiece' : 'accessory';
    case 'fashion':
    default:
      return 'outerwear';
  }
}

export function createStudioPieceForProduct(
  product: Product,
  customId?: string,
): WearableGarment {
  const displayUrl = product.displayModelUrl ?? product.modelUrl;
  const spec = displayUrl ? TEMPLATE_SPEC_BY_DISPLAY_URL.get(displayUrl) : undefined;
  const slot = spec?.garmentSlot ?? inferStudioSlotForProduct(product);
  const sizes =
    product.sizes.length > 0
      ? product.sizes
      : (spec?.availableSizes ?? ['Standard']);
  const defaultSize =
    spec && sizes.includes(spec.defaultSize) ? spec.defaultSize : sizes[0];

  return {
    id: customId ?? `garment-${product.slug}`,
    productId: product.id,
    productSlug: product.slug,
    vendorId: product.vendorId,
    name: product.name,
    categorySlug: product.categorySlug,
    garmentSlot: slot,
    defaultVariantId: product.variants[0]?.id ?? '',
    defaultSize,
    availableSizes: sizes,
  };
}

/**
 * Builds the 3D Model View Studio catalog spanning all 15 marketplace GLB objects
 * plus 3 sculpted 3D studio living objects (Kaffa Jebena, Entoto Lamp, Jimma Stool),
 * along with curated partner-house editions across every slot.
 */
export function buildWearableGarmentCatalog(products: readonly Product[]): WearableGarment[] {
  const byId = new Map<string, Product>();
  for (const p of products) {
    byId.set(p.id, p);
  }

  const wearables: WearableGarment[] = [];
  const includedProductIds = new Set<string>();

  const pushPiece = (product: Product, spec: StudioPieceSpec, customId?: string) => {
    includedProductIds.add(product.id);
    const sizes = product.sizes.length > 0 ? product.sizes : spec.availableSizes;
    const defaultSize = sizes.includes(spec.defaultSize) ? spec.defaultSize : sizes[0];

    wearables.push({
      id: customId ?? spec.id,
      productId: product.id,
      productSlug: product.slug,
      vendorId: product.vendorId,
      name: product.name,
      categorySlug: product.categorySlug,
      garmentSlot: spec.garmentSlot,
      defaultVariantId: product.variants[0]?.id ?? '',
      defaultSize,
      availableSizes: sizes,
    });
  };

  // 1. All 18 flagship 3D objects (15 real GLBs + 3 sculpted studio objects)
  for (const spec of STUDIO_PIECE_SPECS) {
    const product = byId.get(spec.productId);
    if (!product) continue;
    pushPiece(product, spec);
  }

  // 2. Curated partner-house pieces (1 additional house edition per studio slot)
  const extraBySlot = new Set<GarmentSlot>();
  for (const product of products) {
    if (includedProductIds.has(product.id)) continue;
    const displayUrl = product.displayModelUrl ?? product.modelUrl;
    if (!displayUrl) continue;
    const templateSpec = TEMPLATE_SPEC_BY_DISPLAY_URL.get(displayUrl);
    if (!templateSpec) continue;
    if (extraBySlot.has(templateSpec.garmentSlot)) continue;
    extraBySlot.add(templateSpec.garmentSlot);
    pushPiece(product, templateSpec, `garment-${product.slug}`);
  }

  return wearables;
}
