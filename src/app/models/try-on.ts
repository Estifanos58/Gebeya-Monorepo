import {
  ModelPhotoAngle,
  Product,
  ProductModelPhotoSet,
  ProductModelPhotoView,
  ProductModelVideoAsset,
  ProductPhotoSequence360,
  ProductSizeChart,
} from './marketplace';
import { ModelPhotoValidationOptions, validateModelPhotoSet } from './model-photo-validator';

/**
 * Shared 3D seller-asset validation schema constants retained for `GlbValidator`
 * and `SELLER_ASSET_UPLOAD_SPEC` (unrelated to the 2D Model View Studio).
 */
export const CANONICAL_SKELETON_ID = 'valid-humanoid-v2';
export const CANONICAL_RIG_VERSION = '2.0.0';

export const CANONICAL_BONE_NAMES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
] as const;

export type CanonicalBoneName = (typeof CANONICAL_BONE_NAMES)[number];

export type GarmentSlot =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'bags'
  | 'jewelry'
  | 'home'
  | 'timepiece'
  | 'accessory';

export type GarmentFilterCategory =
  | 'all'
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'bags'
  | 'jewelry'
  | 'home'
  | 'timepiece'
  | 'accessory';

export type ShoeSizeSystem = 'EU' | 'UK' | 'US';

export type ShoeWidth = 'narrow' | 'standard' | 'wide';

export interface ShoeSizeRow {
  eu: number;
  uk: number;
  us: number;
  footLengthCm: number;
}

export interface ModelPhotoManifest {
  schemaVersion: string;
  description?: string;
  sets: readonly ProductModelPhotoSet[];
}

export type GalleryMediaKind =
  | 'front'
  | 'back'
  | 'side'
  | 'detail'
  | 'extra-detail'
  | 'video'
  | 'turntable360';

export interface GalleryMediaItem {
  id: string;
  kind: GalleryMediaKind;
  angle?: ModelPhotoAngle;
  label: string;
  thumbnailUrl: string;
  alt: string;
  photoView?: ProductModelPhotoView;
  video?: ProductModelVideoAsset;
  turntable360?: ProductPhotoSequence360;
}

export interface WearableGarment {
  id: string;
  productId: string;
  productSlug: string;
  vendorId: string;
  name: string;
  categorySlug: string;
  garmentSlot: GarmentSlot;
  defaultVariantId: string;
  defaultSize: string;
  availableSizes: readonly string[];
}

export interface WornGarmentEntry {
  garmentId: string;
  productId: string;
  slot: GarmentSlot;
  variantId: string;
  size: string;
  shoeWidth?: ShoeWidth;
}

export interface OutfitState {
  activeGarmentId: string;
  activeAngle: ModelPhotoAngle;
  wornGarments: Partial<Record<GarmentSlot, WornGarmentEntry>>;
  shoeSizeSystem: ShoeSizeSystem;
}

export interface SavedOutfitLook {
  id: string;
  name: string;
  savedAt: string;
  wornGarments: Partial<Record<GarmentSlot, WornGarmentEntry>>;
}

export const GARMENT_SLOT_LABELS: Record<GarmentSlot, string> = {
  outerwear: 'Coats & Jackets',
  top: 'Shirts & Tops',
  bottom: 'Trousers',
  dress: 'Dresses',
  footwear: 'Footwear',
  bags: 'Bags & Leather',
  jewelry: 'Fine Jewelry',
  home: 'Home & Objects',
  timepiece: 'Timepieces',
  accessory: 'Eyewear',
};

export const MODEL_PHOTO_ANGLE_ORDER: readonly ModelPhotoAngle[] = [
  'front',
  'back',
  'side',
  'detail',
];

export const SHOE_SIZE_CHART: readonly ShoeSizeRow[] = [
  { eu: 38, uk: 5, us: 6, footLengthCm: 24.0 },
  { eu: 39, uk: 6, us: 7, footLengthCm: 24.7 },
  { eu: 40, uk: 6.5, us: 7.5, footLengthCm: 25.3 },
  { eu: 41, uk: 7, us: 8, footLengthCm: 26.0 },
  { eu: 42, uk: 8, us: 9, footLengthCm: 26.7 },
  { eu: 43, uk: 9, us: 10, footLengthCm: 27.3 },
  { eu: 44, uk: 9.5, us: 10.5, footLengthCm: 28.0 },
  { eu: 45, uk: 10.5, us: 11.5, footLengthCm: 28.7 },
];

export const APPAREL_SIZE_CHART: readonly {
  size: string;
  chestCm: string;
  waistCm: string;
  hipCm: string;
}[] = [
  { size: 'XS', chestCm: '82–87', waistCm: '66–71', hipCm: '88–93' },
  { size: 'S', chestCm: '88–93', waistCm: '72–77', hipCm: '94–99' },
  { size: 'M', chestCm: '94–100', waistCm: '78–84', hipCm: '100–106' },
  { size: 'L', chestCm: '101–108', waistCm: '85–92', hipCm: '107–114' },
  { size: 'XL', chestCm: '109–117', waistCm: '93–101', hipCm: '115–123' },
];

export function formatShoeSizeLabel(euSize: string, system: ShoeSizeSystem): string {
  const numeric = Number.parseFloat(euSize.replace(/[^0-9.]/g, ''));
  const row = SHOE_SIZE_CHART.find((r) => r.eu === numeric);
  if (!row) return euSize;
  if (system === 'UK') return `UK ${row.uk}`;
  if (system === 'US') return `US ${row.us}`;
  return `EU ${row.eu}`;
}

function isValidPhotoView(view: ProductModelPhotoView | undefined): view is ProductModelPhotoView {
  return Boolean(view && typeof view.url === 'string' && view.url.trim().length > 0);
}

/**
 * Resolves the verified, vendor-approved model photography set for an exact product + color
 * variant pair. Enforces strict structural & provenance validation (`modelId`, `shootId`,
 * `provenance.approvalStatus === 'vendor_approved'`, safe URLs, distinct angles) and never
 * substitutes photographs from another product, variant, or unapproved source.
 */
export function resolveModelPhotoSet(
  product: Product | undefined,
  variantId: string,
  externalSets: readonly ProductModelPhotoSet[] = [],
  options?: Pick<ModelPhotoValidationOptions, 'allowDataUrls'>,
): ProductModelPhotoSet | null {
  if (!product || !variantId) return null;
  if (!product.variants.some((v) => v.id === variantId)) return null;

  const productsById = new Map<string, Product>([[product.id, product]]);
  const validationOptions: ModelPhotoValidationOptions = {
    productsById,
    allowDataUrls: options?.allowDataUrls,
  };

  const tryMatch = (candidate: ProductModelPhotoSet | undefined): ProductModelPhotoSet | null => {
    if (!candidate || candidate.productId !== product.id || candidate.variantId !== variantId) {
      return null;
    }
    const result = validateModelPhotoSet(candidate, validationOptions);
    return result.valid ? result.photoSet : null;
  };

  // External manifest / CMS-supplied verified sets take precedence over inline product sets
  for (const candidate of externalSets) {
    const validated = tryMatch(candidate);
    if (validated) return validated;
  }

  if (product.modelPhotoSets) {
    for (const candidate of product.modelPhotoSets) {
      const validated = tryMatch(candidate);
      if (validated) return validated;
    }
  }

  return null;
}

/**
 * Returns the ordered list of viewing angles genuinely present in a photography set.
 */
export function getAvailablePhotoAngles(
  photoSet: ProductModelPhotoSet | null,
): readonly ModelPhotoAngle[] {
  if (!photoSet) return [];
  const angles: ModelPhotoAngle[] = [];
  if (isValidPhotoView(photoSet.front)) angles.push('front');
  if (isValidPhotoView(photoSet.back)) angles.push('back');
  if (isValidPhotoView(photoSet.side)) angles.push('side');
  if (isValidPhotoView(photoSet.detail)) angles.push('detail');
  return angles;
}

/**
 * Returns the photograph view for a specific angle within the active photography set.
 */
export function getPhotoViewForAngle(
  photoSet: ProductModelPhotoSet | null,
  angle: ModelPhotoAngle,
): ProductModelPhotoView | null {
  if (!photoSet) return null;
  const view = photoSet[angle];
  return isValidPhotoView(view) ? view : null;
}

/**
 * Builds the ordered list of gallery media items (front, back, side, detail,
 * additional close-ups, product video, and 360° photographic frame sequence)
 * from a verified `ProductModelPhotoSet`, or a single honest product fallback item.
 */
export function buildGalleryMediaItems(
  photoSet: ProductModelPhotoSet | null,
  fallbackImageUrl: string,
  fallbackAlt: string,
  labels: {
    front: string;
    back: string;
    side: string;
    detail: string;
    video: string;
    sequence360: string;
  },
): readonly GalleryMediaItem[] {
  if (!photoSet) {
    return [
      {
        id: 'fallback-product',
        kind: 'front',
        angle: 'front',
        label: labels.front,
        thumbnailUrl: fallbackImageUrl,
        alt: fallbackAlt,
        photoView: { url: fallbackImageUrl, alt: fallbackAlt },
      },
    ];
  }

  const items: GalleryMediaItem[] = [
    {
      id: 'angle-front',
      kind: 'front',
      angle: 'front',
      label: labels.front,
      thumbnailUrl: photoSet.front.thumbnailUrl ?? photoSet.front.url,
      alt: photoSet.front.alt,
      photoView: photoSet.front,
    },
  ];

  if (photoSet.back) {
    items.push({
      id: 'angle-back',
      kind: 'back',
      angle: 'back',
      label: labels.back,
      thumbnailUrl: photoSet.back.thumbnailUrl ?? photoSet.back.url,
      alt: photoSet.back.alt,
      photoView: photoSet.back,
    });
  }

  if (photoSet.side) {
    items.push({
      id: 'angle-side',
      kind: 'side',
      angle: 'side',
      label: labels.side,
      thumbnailUrl: photoSet.side.thumbnailUrl ?? photoSet.side.url,
      alt: photoSet.side.alt,
      photoView: photoSet.side,
    });
  }

  if (photoSet.detail) {
    items.push({
      id: 'angle-detail',
      kind: 'detail',
      angle: 'detail',
      label: labels.detail,
      thumbnailUrl: photoSet.detail.thumbnailUrl ?? photoSet.detail.url,
      alt: photoSet.detail.alt,
      photoView: photoSet.detail,
    });
  }

  if (photoSet.additionalDetails?.length) {
    photoSet.additionalDetails.forEach((extra, index) => {
      items.push({
        id: `extra-detail-${index + 1}`,
        kind: 'extra-detail',
        label: `${labels.detail} ${index + 2}`,
        thumbnailUrl: extra.thumbnailUrl ?? extra.url,
        alt: extra.alt,
        photoView: extra,
      });
    });
  }

  if (photoSet.video) {
    items.push({
      id: 'media-video',
      kind: 'video',
      label: labels.video,
      thumbnailUrl: photoSet.video.posterUrl,
      alt: photoSet.video.alt,
      video: photoSet.video,
    });
  }

  if (photoSet.turntable360 && photoSet.turntable360.frames.length >= 8) {
    const firstFrame = photoSet.turntable360.frames[0];
    items.push({
      id: 'media-360',
      kind: 'turntable360',
      label: labels.sequence360,
      thumbnailUrl: firstFrame.thumbnailUrl ?? firstFrame.url,
      alt: photoSet.turntable360.altPrefix
        ? `${photoSet.turntable360.altPrefix} — 360° photographic sequence`
        : firstFrame.alt,
      turntable360: photoSet.turntable360,
    });
  }

  return items;
}

/**
 * Returns a product's vendor-supplied size chart when available, or the standard
 * marketplace category reference chart clearly labeled as general reference sizing.
 */
export function resolveProductSizeChart(
  product: Product,
  slot: GarmentSlot,
): ProductSizeChart | null {
  if (product.sizeChart) {
    return product.sizeChart;
  }

  if (slot === 'footwear') {
    return {
      title: 'Standard Footwear Size Conversion',
      unit: 'cm',
      columns: [
        { key: 'eu', label: 'EU' },
        { key: 'uk', label: 'UK' },
        { key: 'us', label: 'US' },
        { key: 'footLengthCm', label: 'Foot Length (cm)' },
      ],
      rows: SHOE_SIZE_CHART.map((row) => ({
        size: `EU ${row.eu}`,
        measurements: {
          eu: `EU ${row.eu}`,
          uk: `UK ${row.uk}`,
          us: `US ${row.us}`,
          footLengthCm: `${row.footLengthCm} cm`,
        },
      })),
      sourceNote:
        'General EU/UK/US conversion reference. Individual shoe lasts vary by maker; no personalized fit is implied.',
    };
  }

  if (slot === 'outerwear' || slot === 'top' || slot === 'bottom' || slot === 'dress') {
    return {
      title: 'Standard Apparel Reference Chart',
      unit: 'cm',
      columns: [
        { key: 'size', label: 'Size' },
        { key: 'chestCm', label: 'Chest (cm)' },
        { key: 'waistCm', label: 'Waist (cm)' },
        { key: 'hipCm', label: 'Hip (cm)' },
      ],
      rows: APPAREL_SIZE_CHART.map((row) => ({
        size: row.size,
        measurements: {
          size: row.size,
          chestCm: row.chestCm,
          waistCm: row.waistCm,
          hipCm: row.hipCm,
        },
      })),
      sourceNote:
        'Standard atelier reference dimensions in cm. Exact garment measurements may vary by silhouette and fabric.',
    };
  }

  return null;
}
