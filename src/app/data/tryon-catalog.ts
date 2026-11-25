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
  ['/assets/models/horizon-sunglasses.glb', STUDIO_PIECE_SPECS[7]],
]);

/**
 * Builds the catalog of apparel, footwear, and eyewear items available in the
 * Gebeya Model View & Outfit Studio, preserving stable garment IDs for saved looks
 * and deep links while excluding non-apparel display objects (bags, ceramics, jewelry, watches).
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

  // 1. Flagship studio pieces (exact stable IDs)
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
