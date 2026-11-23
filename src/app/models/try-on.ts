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

export type GenderPresentation = 'feminine' | 'masculine' | 'androgynous';

export type AvatarBodyShape = 'athletic' | 'classic' | 'curvy' | 'lean' | 'broad';

export type GarmentSlot =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'accessory';

export type GarmentFilterCategory =
  | 'all'
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'accessory';

export type TryOnViewPreset =
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'threeSixty'
  | 'shoeFront'
  | 'shoeBack'
  | 'shoeSide'
  | 'shoeTop'
  | 'shoeSole';

export type ShoeSizeSystem = 'EU' | 'UK' | 'US';

export type ShoeWidth = 'narrow' | 'standard' | 'wide';

export interface ShoeSizeRow {
  eu: number;
  uk: number;
  us: number;
  footLengthCm: number;
}

export interface AvatarDefinition {
  id: string;
  name: string;
  originNote: string;
  thumbnailUrl: string;
  modelUrl: string;
  lodModelUrl?: string | null;
  /** Explicit flag indicating whether a verified simplified LOD GLB is available */
  hasLod?: boolean;
  appearancePreset: string;
  skinTone: string;
  skinToneHex: string;
  hairStyle?: string;
  genderPresentation: GenderPresentation;
  bodyShape: AvatarBodyShape;
  heightCm: number;
  skeletonId: string;
  rigVersion: string;
  supportedAnimationIds: readonly string[];
  defaultScale: number;
  license: string;
  creator?: string;
  source?: string;
  licenseUrl?: string;
}

export interface WearableGarment {
  id: string;
  productId: string;
  productSlug: string;
  vendorId: string;
  name: string;
  categorySlug: string;
  garmentSlot: GarmentSlot;
  wearableModelUrl: string;
  lodWearableModelUrl: string;
  compatibleSkeletonId: string;
  compatibleRigVersion: string;
  fitType: 'tailored' | 'relaxed' | 'structured';
  layerPriority: number;
  defaultVariantId: string;
  defaultSize: string;
  availableSizes: readonly string[];
  supportsFootwearFocus: boolean;
  /** Distinguishes seller-provided exact 3D garment scans from illustrative representative previews */
  modelRepresentation: 'exact' | 'illustrative';
  license: string;
  creator?: string;
  source?: string;
  licenseUrl?: string;
  supportedBodyShapes?: readonly AvatarBodyShape[];
  supportedAvatarIds?: readonly string[];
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
  avatarId: string;
  wornGarments: Partial<Record<GarmentSlot, WornGarmentEntry>>;
  activeViewPreset: TryOnViewPreset;
  footwearFocusMode: boolean;
  autoRotate: boolean;
  shoeSizeSystem: ShoeSizeSystem;
}

export interface SavedOutfitLook {
  id: string;
  name: string;
  savedAt: string;
  avatarId: string;
  wornGarments: Partial<Record<GarmentSlot, WornGarmentEntry>>;
}

export const GARMENT_SLOT_LABELS: Record<GarmentSlot, string> = {
  outerwear: 'Coats & Jackets',
  top: 'Shirts & Tops',
  bottom: 'Trousers',
  dress: 'Dresses',
  footwear: 'Footwear',
  accessory: 'Accessories',
};

export const GENDER_PRESENTATION_LABELS: Record<GenderPresentation, string> = {
  feminine: 'Feminine',
  masculine: 'Masculine',
  androgynous: 'Androgynous',
};

export const BODY_SHAPE_LABELS: Record<AvatarBodyShape, string> = {
  athletic: 'Athletic',
  classic: 'Classic',
  curvy: 'Curvy',
  lean: 'Lean Tall',
  broad: 'Broad Tailored',
};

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
  fitEase: number;
}[] = [
  { size: 'XS', chestCm: '82–87', waistCm: '66–71', hipCm: '88–93', fitEase: 0.0 },
  { size: 'S', chestCm: '88–93', waistCm: '72–77', hipCm: '94–99', fitEase: 0.15 },
  { size: 'M', chestCm: '94–100', waistCm: '78–84', hipCm: '100–106', fitEase: 0.35 },
  { size: 'L', chestCm: '101–108', waistCm: '85–92', hipCm: '107–114', fitEase: 0.65 },
  { size: 'XL', chestCm: '109–117', waistCm: '93–101', hipCm: '115–123', fitEase: 1.0 },
];

export function formatShoeSizeLabel(
  euSize: string,
  system: ShoeSizeSystem,
): string {
  const numeric = Number.parseFloat(euSize.replace(/[^0-9.]/g, ''));
  const row = SHOE_SIZE_CHART.find((r) => r.eu === numeric);
  if (!row) return euSize;
  if (system === 'UK') return `UK ${row.uk}`;
  if (system === 'US') return `US ${row.us}`;
  return `EU ${row.eu}`;
}

export function isGarmentCompatibleWithAvatar(
  garment: WearableGarment,
  avatar: AvatarDefinition,
): boolean {
  if (garment.compatibleSkeletonId !== avatar.skeletonId) return false;
  if (garment.compatibleRigVersion !== avatar.rigVersion) return false;
  const shapeOk =
    !garment.supportedBodyShapes ||
    garment.supportedBodyShapes.length === 0 ||
    garment.supportedBodyShapes.includes(avatar.bodyShape);
  const avatarOk =
    !garment.supportedAvatarIds ||
    garment.supportedAvatarIds.length === 0 ||
    garment.supportedAvatarIds.includes(avatar.id);
  return shapeOk && avatarOk;
}
