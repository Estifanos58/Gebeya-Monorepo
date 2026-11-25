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

export function isFixedViewPreset(preset: TryOnViewPreset): boolean {
  return preset !== 'threeSixty';
}

export type FitPreference = 'tailored' | 'regular' | 'relaxed';

export interface UserBodyMeasurements {
  heightCm: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  footLengthCm: number;
  fitPreference: FitPreference;
}

export const DEFAULT_BODY_MEASUREMENTS: UserBodyMeasurements = {
  heightCm: 174,
  chestCm: 96,
  waistCm: 80,
  hipCm: 102,
  footLengthCm: 26.0,
  fitPreference: 'regular',
};

export interface BodyMeasurementRecommendation {
  apparelSize: string;
  shoeSizeEu: string;
  recommendedAvatarId: string;
  recommendedAvatarName: string;
}

const APPAREL_SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL'] as const;

/**
 * Recommends an apparel size (XS–XL) from user chest/waist/hip measurements (cm)
 * and fit preference using the standard Gebeya atelier size chart.
 */
export function recommendApparelSize(measurements: UserBodyMeasurements): string {
  const chest = Number.isFinite(measurements.chestCm) ? measurements.chestCm : 96;
  const waist = Number.isFinite(measurements.waistCm) ? measurements.waistCm : 80;
  const hip = Number.isFinite(measurements.hipCm) ? measurements.hipCm : 102;

  const scoreIdx = (val: number, thresholds: readonly [number, number, number, number]): number => {
    if (val <= thresholds[0]) return 0; // XS
    if (val <= thresholds[1]) return 1; // S
    if (val <= thresholds[2]) return 2; // M
    if (val <= thresholds[3]) return 3; // L
    return 4; // XL
  };

  const chestIdx = scoreIdx(chest, [87, 93, 100, 108]);
  const waistIdx = scoreIdx(waist, [71, 77, 84, 92]);
  const hipIdx = scoreIdx(hip, [93, 99, 106, 114]);

  let idx = Math.max(chestIdx, waistIdx, hipIdx);
  if (measurements.fitPreference === 'relaxed') {
    idx = Math.min(APPAREL_SIZE_ORDER.length - 1, idx + 1);
  } else if (measurements.fitPreference === 'tailored' && idx > 0) {
    // Only size down if the tightest dimension is within 2 cm of the lower bracket
    const weightedAvg = (chestIdx + waistIdx + hipIdx) / 3;
    if (weightedAvg <= idx - 0.35) {
      idx = Math.max(0, idx - 1);
    }
  }
  return APPAREL_SIZE_ORDER[idx];
}

/**
 * Recommends an EU shoe size string (e.g. 'EU 41') from foot length in cm.
 */
export function recommendShoeSizeEu(footLengthCm: number): string {
  const safe = Number.isFinite(footLengthCm) ? footLengthCm : 26.0;
  for (const row of SHOE_SIZE_CHART) {
    if (safe <= row.footLengthCm + 0.25) {
      return `EU ${row.eu}`;
    }
  }
  const largest = SHOE_SIZE_CHART[SHOE_SIZE_CHART.length - 1];
  return `EU ${largest.eu}`;
}

/**
 * Selects the closest avatar from the catalog based on height and waist-to-hip/chest proportion.
 */
export function recommendClosestAvatar(
  avatars: readonly AvatarDefinition[],
  measurements: UserBodyMeasurements,
): AvatarDefinition {
  if (avatars.length === 0) {
    throw new Error('Avatar catalog is empty.');
  }
  const targetHeight = Number.isFinite(measurements.heightCm) ? measurements.heightCm : 174;
  const hipToWaist =
    measurements.waistCm > 0 ? measurements.hipCm / measurements.waistCm : 1.25;
  const chestToWaist =
    measurements.waistCm > 0 ? measurements.chestCm / measurements.waistCm : 1.2;

  let best = avatars[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (const av of avatars) {
    let score = Math.abs(av.heightCm - targetHeight) * 1.4;
    if (av.bodyShape === 'curvy' && hipToWaist >= 1.32) score -= 4;
    if (av.bodyShape === 'broad' && chestToWaist >= 1.25) score -= 4;
    if (av.bodyShape === 'lean' && measurements.chestCm <= 94) score -= 3;
    if (av.bodyShape === 'athletic' && chestToWaist >= 1.18 && hipToWaist < 1.32) score -= 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = av;
    }
  }
  return best;
}

export type TryOnPoseMode = 'editorial' | 'walk' | 'turn' | 'neutral';

export type FitZoneStatus = 'snug' | 'tailored' | 'ideal' | 'relaxed';

export interface ZoneFitItem {
  zone: 'chest' | 'waist' | 'hips' | 'footwear';
  status: FitZoneStatus;
  deltaCm: number;
}

export interface ZoneFitAssessment {
  apparelSize: string;
  shoeSizeEu: string;
  zones: readonly ZoneFitItem[];
}

export interface AvatarCoverageMask {
  tuckTorsoMeters: number;
  tuckArmMeters: number;
  tuckLegMeters: number;
  tuckFootMeters: number;
  torsoMinY: number;
  torsoMaxY: number;
  legMinY: number;
  legMaxY: number;
  footMaxY: number;
}

export interface BodyProportionMultipliers {
  heightScale: number;
  torsoScaleXZ: number;
  waistScaleXZ: number;
  hipScaleXZ: number;
  shoulderScaleX: number;
  footLengthScale: number;
}

/**
 * Computes anatomical body-zone tucking parameters for the active outfit so baked-in
 * avatar base clothing (shirt, pants, sneakers) tucks smoothly inside worn 3D garments
 * without exposing cut seams at collars, cuffs, hems, or ankles.
 */
export function computeAvatarCoverageMask(
  activeSlots: ReadonlySet<GarmentSlot>,
  wornGarmentIds?: ReadonlySet<string>,
): AvatarCoverageMask {
  const hasOuterwear = activeSlots.has('outerwear');
  const hasTop = activeSlots.has('top');
  const hasBottom = activeSlots.has('bottom');
  const hasDress = activeSlots.has('dress');
  const hasFootwear = activeSlots.has('footwear');

  const hasOvercoat = Boolean(wornGarmentIds?.has('garment-shemma-overcoat'));
  const hasBlazer = Boolean(wornGarmentIds?.has('garment-obsidian-blazer'));
  const hasBoots = Boolean(wornGarmentIds?.has('garment-chelsea-boots'));

  const coverTorso = hasOuterwear || hasTop || hasDress;
  const coverArms = hasOuterwear || hasTop;
  const coverLegs = hasBottom || hasDress || hasOvercoat;

  let torsoMinY = 0.90;
  if (hasDress) {
    torsoMinY = 0.42;
  } else if (hasOvercoat) {
    torsoMinY = 0.62;
  } else if (hasBlazer || hasTop) {
    torsoMinY = 0.91;
  }

  const torsoMaxY = hasDress && !hasOuterwear && !hasTop ? 1.38 : 1.43;

  let legMinY = 0.14;
  let legMaxY = 1.03;
  if (hasBottom) {
    legMinY = 0.12;
    legMaxY = 1.03;
  } else if (hasDress) {
    legMinY = 0.42;
    legMaxY = 0.98;
  } else if (hasOvercoat) {
    legMinY = 0.62;
    legMaxY = 0.98;
  }

  return {
    tuckTorsoMeters: coverTorso ? (hasOuterwear && hasTop ? 0.022 : 0.017) : 0,
    tuckArmMeters: coverArms ? (hasOuterwear ? 0.020 : 0.015) : 0,
    tuckLegMeters: coverLegs ? (hasBottom ? 0.018 : 0.014) : 0,
    tuckFootMeters: hasFootwear ? (hasBoots ? 0.028 : 0.024) : 0,
    torsoMinY,
    torsoMaxY,
    legMinY,
    legMaxY,
    footMaxY: hasBoots ? 0.195 : 0.128,
  };
}

/**
 * Computes bounded proportional avatar/garment body-shape multipliers from user measurements
 * relative to the active avatar's baseline height so body sliders visibly reshape fit cleanly.
 */
export function computeBodyProportionMultipliers(
  measurements: UserBodyMeasurements | undefined,
  avatarBaselineHeightCm = 174,
): BodyProportionMultipliers {
  if (!measurements) {
    return {
      heightScale: 1,
      torsoScaleXZ: 1,
      waistScaleXZ: 1,
      hipScaleXZ: 1,
      shoulderScaleX: 1,
      footLengthScale: 1,
    };
  }
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const safeBaseH = Math.max(150, avatarBaselineHeightCm);
  const heightScale = clamp(measurements.heightCm / safeBaseH, 0.92, 1.09);
  const torsoScaleXZ = clamp(1 + (measurements.chestCm - 96) / 360, 0.92, 1.12);
  const waistScaleXZ = clamp(1 + (measurements.waistCm - 80) / 340, 0.91, 1.13);
  const hipScaleXZ = clamp(1 + (measurements.hipCm - 102) / 360, 0.92, 1.12);
  const shoulderScaleX = clamp(1 + (measurements.chestCm - 96) / 480, 0.94, 1.08);
  const footLengthScale = clamp(1 + (measurements.footLengthCm - 26.0) / 38, 0.92, 1.1);

  return {
    heightScale,
    torsoScaleXZ,
    waistScaleXZ,
    hipScaleXZ,
    shoulderScaleX,
    footLengthScale,
  };
}

const SIZE_MIDPOINTS: Record<string, { chest: number; waist: number; hip: number }> = {
  XS: { chest: 84.5, waist: 68.5, hip: 90.5 },
  S: { chest: 90.5, waist: 74.5, hip: 96.5 },
  M: { chest: 97.0, waist: 81.0, hip: 103.0 },
  L: { chest: 104.5, waist: 88.5, hip: 110.5 },
  XL: { chest: 113.0, waist: 97.0, hip: 119.0 },
};

function classifyZoneDelta(deltaCm: number, pref: FitPreference): FitZoneStatus {
  const prefBias = pref === 'relaxed' ? -2.0 : pref === 'tailored' ? 1.5 : 0;
  const effective = deltaCm + prefBias;
  if (effective < -3.5) return 'snug';
  if (effective < -0.5) return 'tailored';
  if (effective <= 4.5) return 'ideal';
  return 'relaxed';
}

/**
 * Evaluates zone-by-zone comfort (Chest, Waist, Hips, Footwear) comparing the user's
 * body measurements against the currently worn (or recommended) garment and shoe sizes.
 */
export function computeZoneFitAssessment(
  measurements: UserBodyMeasurements,
  wornApparelSize?: string,
  wornShoeSizeEu?: string,
): ZoneFitAssessment {
  const apparelSize =
    wornApparelSize && SIZE_MIDPOINTS[wornApparelSize]
      ? wornApparelSize
      : recommendApparelSize(measurements);
  const target = SIZE_MIDPOINTS[apparelSize] ?? SIZE_MIDPOINTS['M'];

  const shoeSizeEu = wornShoeSizeEu ?? recommendShoeSizeEu(measurements.footLengthCm);
  const shoeNum = Number.parseFloat(shoeSizeEu.replace(/[^0-9.]/g, ''));
  const shoeRow =
    SHOE_SIZE_CHART.find((r) => r.eu === shoeNum) ??
    SHOE_SIZE_CHART.find((r) => r.eu === 41) ??
    SHOE_SIZE_CHART[0];

  const chestDelta = Number((target.chest - measurements.chestCm).toFixed(1));
  const waistDelta = Number((target.waist - measurements.waistCm).toFixed(1));
  const hipDelta = Number((target.hip - measurements.hipCm).toFixed(1));
  const footDelta = Number((shoeRow.footLengthCm - measurements.footLengthCm).toFixed(1));

  const footStatus: FitZoneStatus =
    footDelta < -0.45
      ? 'snug'
      : footDelta < -0.1
        ? 'tailored'
        : footDelta <= 0.65
          ? 'ideal'
          : 'relaxed';

  return {
    apparelSize,
    shoeSizeEu,
    zones: [
      {
        zone: 'chest',
        status: classifyZoneDelta(chestDelta, measurements.fitPreference),
        deltaCm: chestDelta,
      },
      {
        zone: 'waist',
        status: classifyZoneDelta(waistDelta, measurements.fitPreference),
        deltaCm: waistDelta,
      },
      {
        zone: 'hips',
        status: classifyZoneDelta(hipDelta, measurements.fitPreference),
        deltaCm: hipDelta,
      },
      {
        zone: 'footwear',
        status: footStatus,
        deltaCm: footDelta,
      },
    ],
  };
}

/**
 * Computes bounded subtle visual proportion ease deltas from user body measurements
 * relative to canonical reference dimensions (clearly a visual ease preview only).
 */
export function computeMeasurementEaseDelta(measurements?: UserBodyMeasurements): {
  torsoEase: number;
  hipEase: number;
  prefEase: number;
} {
  if (!measurements) {
    return { torsoEase: 0, hipEase: 0, prefEase: 0 };
  }
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const torsoEase = clamp((measurements.chestCm - 96) / 420, -0.04, 0.05);
  const hipEase = clamp((measurements.hipCm - 102) / 420, -0.04, 0.05);
  const prefEase =
    measurements.fitPreference === 'relaxed'
      ? 0.025
      : measurements.fitPreference === 'tailored'
        ? -0.015
        : 0;
  return { torsoEase, hipEase, prefEase };
}


