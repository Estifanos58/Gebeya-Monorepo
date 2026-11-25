import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  APPAREL_SIZE_CHART,
  AvatarBodyShape,
  AvatarCoverageMask,
  AvatarDefinition,
  CANONICAL_BONE_NAMES,
  computeAvatarCoverageMask,
  computeBodyProportionMultipliers,
  computeMeasurementEaseDelta,
  GarmentSlot,
  isFixedViewPreset,
  ShoeWidth,
  TryOnPoseMode,
  TryOnViewPreset,
  UserBodyMeasurements,
  WearableGarment,
} from '../../models/try-on';
import { QualityProfile } from '../../models/marketplace';
import { AssetLoader, ModelInstanceHandle } from '../../services/asset-loader';
import { applyPhotorealisticVariantTint } from './materials';
import { resolveQualitySettings } from './render-quality';

export interface TryOnEngineTelemetry {
  avatarReady: boolean;
  loadingSlots: number;
  triangles: number;
  drawCalls: number;
  webglContextLost: boolean;
}

export interface TryOnEngineCallbacks {
  onTelemetry?: (telemetry: TryOnEngineTelemetry) => void;
  onAssetError?: (message: string) => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

export interface TryOnPresetPose {
  /** Camera position in world space (turntable stays aligned so preset shows front/back/side cleanly) */
  cameraPos: [number, number, number];
  target: [number, number, number];
  /** Target turntable Y rotation in radians (0 = facing +Z camera) */
  turntableYaw: number;
  /** Optional sole inspection pose lift (lifts right heel smoothly to expose outsole tread) */
  soleInspectionPose: boolean;
}

/**
 * Pure camera & turntable preset table for both Full-Body Try-On and Footwear Inspection.
 * Exported for deterministic unit testing.
 */
export const TRYON_VIEW_PRESETS: Record<TryOnViewPreset, TryOnPresetPose> = {
  front: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  back: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: Math.PI,
    soleInspectionPose: false,
  },
  left: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: Math.PI / 2,
    soleInspectionPose: false,
  },
  right: {
    cameraPos: [0, 1.05, 3.05],
    target: [0, 0.94, 0],
    turntableYaw: -Math.PI / 2,
    soleInspectionPose: false,
  },
  threeSixty: {
    cameraPos: [0.25, 1.08, 3.1],
    target: [0, 0.94, 0],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeFront: {
    cameraPos: [0.0, 0.24, 0.96],
    target: [0, 0.12, 0.05],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeBack: {
    cameraPos: [0.0, 0.24, 0.96],
    target: [0, 0.12, 0.0],
    turntableYaw: Math.PI,
    soleInspectionPose: false,
  },
  shoeSide: {
    cameraPos: [0.0, 0.22, 0.98],
    target: [0, 0.12, 0.04],
    turntableYaw: -Math.PI / 2,
    soleInspectionPose: false,
  },
  shoeTop: {
    cameraPos: [0.0, 0.88, 0.48],
    target: [0, 0.08, 0.06],
    turntableYaw: 0,
    soleInspectionPose: false,
  },
  shoeSole: {
    cameraPos: [0.18, 0.16, 0.82],
    target: [-0.08, 0.14, 0.02],
    turntableYaw: Math.PI * 0.85,
    soleInspectionPose: true,
  },
};

/**
 * Snapshot of an avatar's rest-pose bone matrices in avatar-root local space.
 * Required to cancel FBX/VALID 0.01 centimeter bone scales and calibrate garment
 * fit cleanly across avatars of different heights (171cm–182cm).
 */
export interface AvatarRestPoseSnapshot {
  /** Bone local-to-avatar-root world matrices captured in rest T-pose */
  boneMatrices: Map<string, THREE.Matrix4>;
  /** Bone rest positions in meters relative to avatar root */
  bonePositions: Map<string, THREE.Vector3>;
  /** Bone rest local quaternions for clean runtime procedural offsets */
  boneLocalQuaternions: Map<string, THREE.Quaternion>;
  /** Bone parent rest world quaternions for axis-invariant world-space delta rotations */
  boneParentWorldQuaternions: Map<string, THREE.Quaternion>;
}

export type GarmentFabricKind = 'wool' | 'linen' | 'silk' | 'leather' | 'eyewear';

export interface GarmentFitProfile {
  templateId: string;
  /** Upward rest-pose sleeve lift (radians) to align drooping sleeves with horizontal T-pose arms */
  sleeveLiftCorrectionRad: number;
  fabricKind: GarmentFabricKind;
  doubleSided: boolean;
  /** Higher stiffness = less GPU hem sway (0.3 silk .. 1.0 rigid) */
  clothStiffness: number;
  /** Hem Y height (meters) where cloth sway peaks */
  clothHemY: number;
  /** Anchor Y height (meters) where cloth sway is pinned to 0 */
  clothAnchorY: number;
  /** Max horizontal hem sway amplitude (meters) */
  clothMaxSwayM: number;
}

const DEFAULT_GARMENT_FIT_PROFILE: GarmentFitProfile = {
  templateId: 'default',
  sleeveLiftCorrectionRad: 0,
  fabricKind: 'wool',
  doubleSided: false,
  clothStiffness: 0.65,
  clothHemY: 0.72,
  clothAnchorY: 1.32,
  clothMaxSwayM: 0.012,
};

const GARMENT_FIT_PROFILES: readonly { match: string; profile: GarmentFitProfile }[] = [
  {
    match: 'shemma-overcoat',
    profile: {
      templateId: 'garment-shemma-overcoat',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'wool',
      doubleSided: true,
      clothStiffness: 0.45,
      clothHemY: 0.50,
      clothAnchorY: 1.32,
      clothMaxSwayM: 0.026,
    },
  },
  {
    match: 'obsidian-blazer',
    profile: {
      templateId: 'garment-obsidian-blazer',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'leather',
      doubleSided: true,
      clothStiffness: 0.72,
      clothHemY: 0.89,
      clothAnchorY: 1.34,
      clothMaxSwayM: 0.011,
    },
  },
  {
    match: 'linen-tunic-shirt',
    profile: {
      templateId: 'garment-linen-tunic-shirt',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'linen',
      doubleSided: true,
      clothStiffness: 0.55,
      clothHemY: 0.86,
      clothAnchorY: 1.36,
      clothMaxSwayM: 0.014,
    },
  },
  {
    match: 'pleated-trousers',
    profile: {
      templateId: 'garment-pleated-trousers',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'wool',
      doubleSided: true,
      clothStiffness: 0.64,
      clothHemY: 0.08,
      clothAnchorY: 0.96,
      clothMaxSwayM: 0.011,
    },
  },
  {
    match: 'habesha-midi-dress',
    profile: {
      templateId: 'garment-habesha-midi-dress',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'silk',
      doubleSided: true,
      clothStiffness: 0.32,
      clothHemY: 0.34,
      clothAnchorY: 1.18,
      clothMaxSwayM: 0.032,
    },
  },
  {
    match: 'chelsea-boots',
    profile: {
      templateId: 'garment-chelsea-boots',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'leather',
      doubleSided: false,
      clothStiffness: 1.0,
      clothHemY: 0,
      clothAnchorY: 0.2,
      clothMaxSwayM: 0,
    },
  },
  {
    match: 'court-sneakers',
    profile: {
      templateId: 'garment-court-sneakers',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'leather',
      doubleSided: false,
      clothStiffness: 1.0,
      clothHemY: 0,
      clothAnchorY: 0.14,
      clothMaxSwayM: 0,
    },
  },
  {
    match: 'horizon-sunglasses',
    profile: {
      templateId: 'garment-horizon-sunglasses',
      sleeveLiftCorrectionRad: 0,
      fabricKind: 'eyewear',
      doubleSided: false,
      clothStiffness: 1.0,
      clothHemY: 0,
      clothAnchorY: 1.65,
      clothMaxSwayM: 0,
    },
  },
];

export function resolveGarmentFitProfile(
  garment?: Pick<WearableGarment, 'id' | 'wearableModelUrl' | 'garmentSlot'>,
): GarmentFitProfile {
  if (!garment) return DEFAULT_GARMENT_FIT_PROFILE;
  const hay = `${garment.id} ${garment.wearableModelUrl}`.toLowerCase();
  for (const entry of GARMENT_FIT_PROFILES) {
    if (hay.includes(entry.match)) {
      return entry.profile;
    }
  }
  if (garment.garmentSlot === 'footwear') {
    return {
      ...DEFAULT_GARMENT_FIT_PROFILE,
      fabricKind: 'leather',
      clothStiffness: 1,
      clothMaxSwayM: 0,
    };
  }
  if (garment.garmentSlot === 'accessory') {
    return {
      ...DEFAULT_GARMENT_FIT_PROFILE,
      fabricKind: 'eyewear',
      clothStiffness: 1,
      clothMaxSwayM: 0,
    };
  }
  return DEFAULT_GARMENT_FIT_PROFILE;
}

const AVATAR_EYEWEAR_CALIBRATION: Record<
  string,
  { scale: number; offsetY: number; offsetZ: number }
> = {
  'avatar-selam': { scale: 1.0, offsetY: 0.0, offsetZ: 0.0 },
  'avatar-dawit': { scale: 1.04, offsetY: 0.002, offsetZ: 0.004 },
  'avatar-hana': { scale: 0.99, offsetY: -0.001, offsetZ: 0.0 },
  'avatar-tariq': { scale: 1.03, offsetY: 0.002, offsetZ: 0.003 },
  'avatar-amara': { scale: 1.0, offsetY: -0.001, offsetZ: 0.001 },
  'avatar-noa': { scale: 1.04, offsetY: 0.002, offsetZ: 0.004 },
};

const FOOT_FLOOR_LOCKED_BONES = new Set([
  'LeftFoot',
  'RightFoot',
  'LeftToeBase',
  'RightToeBase',
]);

const TORSO_BONES = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']);
const SHOULDER_BONES = new Set(['LeftShoulder', 'RightShoulder']);
const LEFT_ARM_CHAIN = new Set(['LeftArm', 'LeftForeArm', 'LeftHand']);
const RIGHT_ARM_CHAIN = new Set(['RightArm', 'RightForeArm', 'RightHand']);
const ARM_BONES = new Set([
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
]);
const LEG_BONES = new Set(['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']);

/** Bones eligible for non-destructive avatar base-body zone tucking */
const TUCK_TORSO_BONES = new Set([
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'LeftShoulder',
  'RightShoulder',
]);
const TUCK_ARM_BONES = new Set(['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm']);
const TUCK_LEG_BONES = new Set(['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']);
const TUCK_FOOT_BONES = new Set(['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase']);

/** Canonical Selam shoulder span (meters) used when building wearables in build-real-3d-catalog.mjs */
const CANONICAL_SHOULDER_SPAN_M = 0.344;

const CANONICAL_BONE_SET = new Set<string>(CANONICAL_BONE_NAMES);

/**
 * Resolves the appropriate avatar model URL while safely respecting `hasLod === false`
 * or missing `lodModelUrl` so quality selection never requests an unavailable LOD file.
 */
export function resolveAvatarModelUrl(
  avatar: Pick<AvatarDefinition, 'modelUrl' | 'lodModelUrl' | 'hasLod'>,
  preferLod: boolean,
): { url: string; isLod: boolean } {
  if (preferLod && avatar.hasLod !== false && avatar.lodModelUrl) {
    return { url: avatar.lodModelUrl, isLod: true };
  }
  return { url: avatar.modelUrl, isLod: false };
}

/**
 * Selects the primary humanoid skeleton from a loaded avatar handle by maximizing
 * coverage of the 22 canonical VALID humanoid bones (avoiding fragile `skeletons[0]`
 * assumptions when avatars include hair/eyelash sub-skeletons).
 */
export function selectPrimaryAvatarSkeleton(
  skeletons: readonly THREE.Skeleton[],
): THREE.Skeleton | null {
  if (skeletons.length === 0) return null;
  let best: THREE.Skeleton | null = null;
  let bestCanonicalCount = -1;
  let bestTotalBones = -1;

  for (const skel of skeletons) {
    const uniqueCanonical = new Set<string>();
    for (const bone of skel.bones) {
      if (bone?.name && CANONICAL_BONE_SET.has(bone.name)) {
        uniqueCanonical.add(bone.name);
      }
    }
    const canonicalCount = uniqueCanonical.size;
    const totalBones = skel.bones.length;
    if (
      canonicalCount > bestCanonicalCount ||
      (canonicalCount === bestCanonicalCount && totalBones > bestTotalBones)
    ) {
      best = skel;
      bestCanonicalCount = canonicalCount;
      bestTotalBones = totalBones;
    }
  }
  return best;
}

/**
 * Structured error thrown when a wearable garment's weighted (required) bones
 * are missing from the active avatar skeleton, preventing silent fallback to
 * detached garment bones.
 */
export class GarmentSkeletonBindingError extends Error {
  constructor(
    public readonly missingRequiredBones: readonly string[],
    public readonly meshName: string,
  ) {
    super(
      `Garment mesh "${meshName}" cannot bind to active avatar skeleton: missing required weighted bone(s) [${missingRequiredBones.join(', ')}].`,
    );
    this.name = 'GarmentSkeletonBindingError';
  }
}

export interface GarmentBindingOptions {
  avatarId?: string;
  avatarBodyShape?: AvatarBodyShape;
  garmentSlot?: GarmentSlot;
  /** Visual proportion ease (0..1) applied smoothly to torso/hip fullness or shoe width */
  fitEase?: number;
  shoeWidth?: ShoeWidth;
  /** EU shoe size string (e.g. 'EU 42') for subtle calibrated sole length scaling */
  shoeSizeEu?: string;
  bodyMeasurements?: UserBodyMeasurements;
  /** Active outfit slots worn simultaneously for multi-layer clearance calibration */
  activeSlots?: ReadonlySet<GarmentSlot>;
  /** Rest-pose sleeve lift angle (radians) to match drooping sleeves to horizontal T-pose arms */
  sleeveLiftCorrectionRad?: number;
}

interface StoredOriginalGarmentRestPose {
  boneNames: string[];
  restPositions: THREE.Vector3[];
  restPositionsByName: Map<string, THREE.Vector3>;
  originalInverses: THREE.Matrix4[];
  requiredBoneIndices: Set<number>;
  parentNames: (string | null)[];
}

function captureOriginalGarmentRestPose(
  skinned: THREE.SkinnedMesh,
): StoredOriginalGarmentRestPose {
  const cached = skinned.userData['gebeyaOriginalRestPose'] as
    | StoredOriginalGarmentRestPose
    | undefined;
  if (cached) return cached;

  const skel = skinned.skeleton;
  const boneNames = skel.bones.map((b) => b.name);
  const parentNames = skel.bones.map((b) =>
    b.parent && (b.parent as THREE.Bone).isBone ? b.parent.name : null,
  );
  const originalInverses = skel.boneInverses.map((m) => m.clone());
  const restPositionsByName = new Map<string, THREE.Vector3>();
  const restPositions = skel.boneInverses.map((inv, idx) => {
    const restMat = inv.clone().invert();
    const pos = new THREE.Vector3().setFromMatrixPosition(restMat);
    if (boneNames[idx]) {
      restPositionsByName.set(boneNames[idx], pos);
    }
    return pos;
  });

  // Identify every bone index that carries meaningful skin weight (> 0.01) on this mesh
  const requiredBoneIndices = new Set<number>();
  const skinIdx = skinned.geometry?.attributes?.['skinIndex'];
  const skinWt = skinned.geometry?.attributes?.['skinWeight'];
  if (skinIdx && skinWt && skinIdx.count > 0) {
    for (let v = 0; v < skinIdx.count; v++) {
      for (let k = 0; k < 4; k++) {
        const w =
          k === 0
            ? skinWt.getX(v)
            : k === 1
              ? skinWt.getY(v)
              : k === 2
                ? skinWt.getZ(v)
                : skinWt.getW(v);
        if (w > 0.01) {
          const bi =
            k === 0
              ? skinIdx.getX(v)
              : k === 1
                ? skinIdx.getY(v)
                : k === 2
                  ? skinIdx.getZ(v)
                  : skinIdx.getW(v);
          if (bi >= 0 && bi < skel.bones.length) {
            requiredBoneIndices.add(bi);
          }
        }
      }
    }
  } else {
    for (let i = 0; i < skel.bones.length; i++) {
      requiredBoneIndices.add(i);
    }
  }

  const snapshot: StoredOriginalGarmentRestPose = {
    boneNames,
    restPositions,
    restPositionsByName,
    originalInverses,
    requiredBoneIndices,
    parentNames,
  };
  skinned.userData['gebeyaOriginalRestPose'] = snapshot;
  return snapshot;
}

interface SegmentSpanRatios {
  torsoSpanRatio: number;
  legSpanRatio: number;
  armSpanRatio: number;
}

function computeSegmentSpanRatios(
  avatarRestPose: AvatarRestPoseSnapshot,
  garmentRest: StoredOriginalGarmentRestPose,
): SegmentSpanRatios {
  const ratioBetween = (
    boneA: string,
    boneB: string,
    minClamp: number,
    maxClamp: number,
  ): number => {
    const aAv = avatarRestPose.bonePositions.get(boneA);
    const bAv = avatarRestPose.bonePositions.get(boneB);
    const aGa = garmentRest.restPositionsByName.get(boneA);
    const bGa = garmentRest.restPositionsByName.get(boneB);
    if (!aAv || !bAv || !aGa || !bGa) return 1.0;
    const dGa = aGa.distanceTo(bGa);
    if (dGa < 0.04) return 1.0;
    const dAv = aAv.distanceTo(bAv);
    return THREE.MathUtils.clamp(dAv / dGa, minClamp, maxClamp);
  };

  const torsoSpanRatio = ratioBetween('Hips', 'Spine2', 0.88, 1.16);
  const legSpanRatio = ratioBetween('LeftUpLeg', 'LeftFoot', 0.88, 1.16);
  const armSpanRatio = ratioBetween('LeftArm', 'LeftForeArm', 0.88, 1.16);

  return { torsoSpanRatio, legSpanRatio, armSpanRatio };
}

function computeRegionalFitScale(
  boneName: string,
  avatarRestPose: AvatarRestPoseSnapshot,
  segmentRatios: SegmentSpanRatios,
  options?: GarmentBindingOptions,
): { sx: number; sy: number; sz: number; offsetY: number; offsetZ: number } {
  const slot = options?.garmentSlot;
  const bodyShape = options?.avatarBodyShape ?? 'athletic';
  const fitEase = options?.fitEase ?? 0.35;
  const activeSlots = options?.activeSlots;

  // Measure active avatar's true shoulder span against canonical Selam (0.344 m)
  const lArm = avatarRestPose.bonePositions.get('LeftArm');
  const rArm = avatarRestPose.bonePositions.get('RightArm');
  const shoulderSpan =
    lArm && rArm ? Math.abs(lArm.x - rArm.x) : CANONICAL_SHOULDER_SPAN_M;
  const shoulderRatio = THREE.MathUtils.clamp(
    shoulderSpan / CANONICAL_SHOULDER_SPAN_M,
    0.92,
    1.16,
  );

  // Subtle body-shape clearance so broad/curvy silhouettes don't poke through garments
  const shapeRadialBoost =
    bodyShape === 'broad'
      ? 1.07
      : bodyShape === 'curvy'
        ? 1.06
        : bodyShape === 'athletic'
          ? 1.02
          : bodyShape === 'lean'
            ? 0.99
            : 1.01;

  // Visual fit preview scale delta from apparel size selector (-3% at XS to +5% at XL)
  // combined with subtle bounded body measurement proportion ease (visual preview only)
  const measDelta = computeMeasurementEaseDelta(options?.bodyMeasurements);
  const easeDelta = (fitEase - 0.35) * 0.085 + measDelta.prefEase;

  // Multi-layer clearance offsets when outerwear, tops, dresses, and bottoms stack
  let layerTorsoBoost = 0;
  let layerArmBoost = 0;
  let layerFrontOffsetZ = 0;
  if (activeSlots && slot) {
    const hasUnderLayer =
      activeSlots.has('top') || activeSlots.has('dress') || activeSlots.has('bottom');
    if (slot === 'outerwear' && hasUnderLayer) {
      layerTorsoBoost = activeSlots.has('top') || activeSlots.has('dress') ? 0.034 : 0.018;
      layerArmBoost = activeSlots.has('top') ? 0.026 : 0.012;
      layerFrontOffsetZ = 0.008;
    } else if (slot === 'top' && activeSlots.has('bottom') && !activeSlots.has('outerwear')) {
      layerTorsoBoost = 0.014;
      layerFrontOffsetZ = 0.004;
    }
  }

  if (slot === 'footwear' || FOOT_FLOOR_LOCKED_BONES.has(boneName)) {
    const widthFactor =
      options?.shoeWidth === 'wide'
        ? 1.07
        : options?.shoeWidth === 'narrow'
          ? 0.95
          : 1.0;
    let lengthFactor = 1.0;
    if (options?.shoeSizeEu) {
      const euNum = Number.parseFloat(options.shoeSizeEu.replace(/[^0-9.]/g, ''));
      if (Number.isFinite(euNum)) {
        lengthFactor = THREE.MathUtils.clamp(1 + (euNum - 41) * 0.016, 0.96, 1.08);
      }
    }
    return { sx: widthFactor, sy: 1.0, sz: lengthFactor, offsetY: 0, offsetZ: 0 };
  }

  if (slot === 'accessory') {
    // Dynamically calibrate eyewear directly to this avatar's real LeftEye/RightEye offset from Head
    const headPos = avatarRestPose.bonePositions.get('Head');
    const lEyePos = avatarRestPose.bonePositions.get('LeftEye');
    const rEyePos = avatarRestPose.bonePositions.get('RightEye');
    const cal =
      (options?.avatarId ? AVATAR_EYEWEAR_CALIBRATION[options.avatarId] : undefined) ?? {
        scale: 1.0,
        offsetY: 0,
        offsetZ: 0,
      };
    let dynamicOffsetY = cal.offsetY;
    let dynamicOffsetZ = cal.offsetZ;
    let dynamicScale = cal.scale;
    if (headPos && lEyePos && rEyePos) {
      const eyeMidY = (lEyePos.y + rEyePos.y) * 0.5 - headPos.y;
      const eyeMidZ = (lEyePos.z + rEyePos.z) * 0.5 - headPos.z;
      const eyeSpan = Math.abs(lEyePos.x - rEyePos.x);
      // Canonical Selam eye offsets relative to Head: dy=0.0524, dz=0.0591, span=0.0622
      dynamicOffsetY = THREE.MathUtils.clamp(eyeMidY - 0.0524, -0.025, 0.025);
      dynamicOffsetZ = THREE.MathUtils.clamp(eyeMidZ - 0.0591, -0.025, 0.025);
      if (eyeSpan > 0.03) {
        dynamicScale = THREE.MathUtils.clamp(eyeSpan / 0.0622, 0.94, 1.1);
      }
    }
    return {
      sx: dynamicScale,
      sy: dynamicScale,
      sz: dynamicScale,
      offsetY: dynamicOffsetY,
      offsetZ: dynamicOffsetZ,
    };
  }

  if (boneName === 'Head') {
    return { sx: 1.0, sy: 1.0, sz: 1.0, offsetY: 0, offsetZ: 0 };
  }

  if (TORSO_BONES.has(boneName)) {
    const isUpperTorso = boneName === 'Spine2' || boneName === 'Spine1' || boneName === 'Neck';
    const isHips = boneName === 'Hips';
    const regionMeas = isHips ? measDelta.hipEase : measDelta.torsoEase;
    const baseX = isUpperTorso
      ? THREE.MathUtils.lerp(1.0, shoulderRatio, 0.72) * shapeRadialBoost
      : isHips && bodyShape === 'curvy'
        ? 1.07
        : shapeRadialBoost;
    const baseZ = (isHips && bodyShape === 'curvy' ? 1.07 : shapeRadialBoost) * 1.015;
    const torsoSy =
      boneName === 'Neck'
        ? 1.0
        : THREE.MathUtils.lerp(1.0, segmentRatios.torsoSpanRatio, 0.85);
    const zClearance =
      boneName === 'Spine1' || boneName === 'Spine2'
        ? layerFrontOffsetZ
        : boneName === 'Hips' && slot === 'top'
          ? layerFrontOffsetZ
          : 0;
    return {
      sx: THREE.MathUtils.clamp(baseX + easeDelta + regionMeas + layerTorsoBoost, 0.98, 1.28),
      sy: torsoSy,
      sz: THREE.MathUtils.clamp(baseZ + easeDelta + regionMeas + layerTorsoBoost, 0.98, 1.28),
      offsetY: 0,
      offsetZ: zClearance,
    };
  }

  if (SHOULDER_BONES.has(boneName)) {
    const shoulderX = THREE.MathUtils.lerp(1.0, shoulderRatio, 0.65);
    const shoulderRadial = THREE.MathUtils.clamp(
      shapeRadialBoost + (easeDelta + measDelta.torsoEase) * 0.7 + layerTorsoBoost * 0.85,
      0.98,
      1.24,
    );
    return {
      sx: shoulderX,
      sy: shoulderRadial,
      sz: shoulderRadial,
      offsetY: 0,
      offsetZ: layerFrontOffsetZ * 0.5,
    };
  }

  if (ARM_BONES.has(boneName)) {
    const armRadial = THREE.MathUtils.clamp(
      shapeRadialBoost + (easeDelta + measDelta.torsoEase) * 0.55 + layerArmBoost,
      0.98,
      1.22,
    );
    const armLengthScale = THREE.MathUtils.lerp(1.0, segmentRatios.armSpanRatio, 0.82);
    return {
      sx: armLengthScale,
      sy: armRadial,
      sz: armRadial,
      offsetY: 0,
      offsetZ: 0,
    };
  }

  if (LEG_BONES.has(boneName)) {
    const legRadial = THREE.MathUtils.clamp(
      (bodyShape === 'curvy' ? 1.05 : shapeRadialBoost) +
        (easeDelta + measDelta.hipEase) * 0.6 +
        (slot === 'outerwear' ? layerTorsoBoost * 0.8 : 0),
      0.98,
      1.22,
    );
    const legLengthScale = THREE.MathUtils.lerp(1.0, segmentRatios.legSpanRatio, 0.88);
    return {
      sx: legRadial,
      sy: legLengthScale,
      sz: legRadial,
      offsetY: 0,
      offsetZ: 0,
    };
  }

  return { sx: 1.0, sy: 1.0, sz: 1.0, offsetY: 0, offsetZ: 0 };
}

/**
 * Captures the exact rest T-pose transforms of a cloned avatar BEFORE any
 * AnimationMixer or procedural pose modifies the skeleton.
 */
export function captureAvatarRestPose(
  avatarRoot: THREE.Object3D,
  avatarSkeleton: THREE.Skeleton,
): AvatarRestPoseSnapshot {
  avatarRoot.updateMatrixWorld(true);
  const invRoot = avatarRoot.matrixWorld.clone().invert();

  const boneMatrices = new Map<string, THREE.Matrix4>();
  const bonePositions = new Map<string, THREE.Vector3>();
  const boneLocalQuaternions = new Map<string, THREE.Quaternion>();
  const boneParentWorldQuaternions = new Map<string, THREE.Quaternion>();

  const rootWorldQuat = new THREE.Quaternion();
  avatarRoot.getWorldQuaternion(rootWorldQuat);
  const invRootWorldQuat = rootWorldQuat.clone().invert();

  for (const bone of avatarSkeleton.bones) {
    if (!bone.name) continue;
    const localToRoot = invRoot.clone().multiply(bone.matrixWorld);
    boneMatrices.set(bone.name, localToRoot);

    const pos = new THREE.Vector3().setFromMatrixPosition(localToRoot);
    bonePositions.set(bone.name, pos);
    boneLocalQuaternions.set(bone.name, bone.quaternion.clone());

    const parentWorldQuat = new THREE.Quaternion();
    if (bone.parent) {
      bone.parent.getWorldQuaternion(parentWorldQuat);
      parentWorldQuat.premultiply(invRootWorldQuat);
    }
    boneParentWorldQuaternions.set(bone.name, parentWorldQuat);
  }

  return {
    boneMatrices,
    bonePositions,
    boneLocalQuaternions,
    boneParentWorldQuaternions,
  };
}

/**
 * Computes the local quaternion corresponding to a world-space axis-angle rotation
 * applied on top of a bone's rest orientation, invariant to FBX/VALID bone axis conventions.
 */
export function computeWorldAxisLocalQuaternion(
  restLocalQuat: THREE.Quaternion,
  parentRestWorldQuat: THREE.Quaternion,
  worldAxis: THREE.Vector3,
  angleRad: number,
): THREE.Quaternion {
  const qWorldDelta = new THREE.Quaternion().setFromAxisAngle(
    worldAxis.clone().normalize(),
    angleRad,
  );
  const invParent = parentRestWorldQuat.clone().invert();
  const qLocalDelta = invParent.multiply(qWorldDelta).multiply(parentRestWorldQuat);
  return qLocalDelta.multiply(restLocalQuat.clone()).normalize();
}

function composeWorldRotations(
  restLocalQuat: THREE.Quaternion,
  parentRestWorldQuat: THREE.Quaternion,
  rotations: readonly [THREE.Vector3, number][],
): THREE.Quaternion {
  let result = restLocalQuat.clone();
  const invParent = parentRestWorldQuat.clone().invert();
  for (const [axis, angle] of rotations) {
    if (Math.abs(angle) < 1e-6) continue;
    const qWorld = new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), angle);
    const qLocal = invParent.clone().multiply(qWorld).multiply(parentRestWorldQuat);
    result = qLocal.multiply(result).normalize();
  }
  return result;
}

const FINGER_RELAX_SPECS: readonly {
  suffix: string;
  curlRad: number;
  isThumb?: boolean;
}[] = [
  { suffix: 'Index1', curlRad: 0.18 },
  { suffix: 'Index2', curlRad: 0.28 },
  { suffix: 'Index3', curlRad: 0.22 },
  { suffix: 'Middle1', curlRad: 0.22 },
  { suffix: 'Middle2', curlRad: 0.34 },
  { suffix: 'Middle3', curlRad: 0.26 },
  { suffix: 'Ring1', curlRad: 0.26 },
  { suffix: 'Ring2', curlRad: 0.38 },
  { suffix: 'Ring3', curlRad: 0.28 },
  { suffix: 'Pinky1', curlRad: 0.30 },
  { suffix: 'Pinky2', curlRad: 0.42 },
  { suffix: 'Pinky3', curlRad: 0.30 },
  { suffix: 'Thumb1', curlRad: 0.14, isThumb: true },
  { suffix: 'Thumb2', curlRad: 0.18, isThumb: true },
  { suffix: 'Thumb3', curlRad: 0.14, isThumb: true },
];

/**
 * Adds natural relaxed finger curl tracks on all articulated VALID finger bones so hands
 * hang softly like a real fashion model instead of stiff open mannequin paddles.
 */
function appendRelaxedFingerTracks(
  restPose: AvatarRestPoseSnapshot,
  times: readonly number[],
  tracks: THREE.KeyframeTrack[],
  relaxStrength = 1.0,
): void {
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  for (const side of ['Left', 'Right'] as const) {
    const sign = side === 'Left' ? 1 : -1;
    for (const spec of FINGER_RELAX_SPECS) {
      const boneName = `${side}Hand${spec.suffix}`;
      const restLocal = restPose.boneLocalQuaternions.get(boneName);
      const parentWorld = restPose.boneParentWorldQuaternions.get(boneName);
      if (!restLocal || !parentWorld) continue;

      const angle = spec.curlRad * relaxStrength;
      const rots: [THREE.Vector3, number][] = spec.isThumb
        ? [
            [axisZ, -sign * angle * 0.75],
            [axisY, sign * angle * 0.65],
          ]
        : [[axisZ, -sign * angle]];

      const q = composeWorldRotations(restLocal, parentWorld, rots);
      const values: number[] = [];
      for (let i = 0; i < times.length; i++) {
        values.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, [...times], values));
    }
  }
}

/**
 * Generates a smooth, realistic relaxed runway A-pose & breathing AnimationClip
 * calibrated directly to the VALID avatar's exact rest-pose bone axes.
 * Transforms raw VALID T-pose avatars into a natural poised studio fashion stance.
 */
export function buildValidRunwayIdleClip(
  restPose: AvatarRestPoseSnapshot,
): THREE.AnimationClip | null {
  const tracks: THREE.KeyframeTrack[] = [];
  const times = [0, 2.4, 4.8];

  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  const pushThreeKeyTrack = (
    boneName: string,
    baseRots: readonly [THREE.Vector3, number][],
    midDeltaRots: readonly [THREE.Vector3, number][],
  ) => {
    const restLocal = restPose.boneLocalQuaternions.get(boneName);
    const parentWorld = restPose.boneParentWorldQuaternions.get(boneName);
    if (!restLocal || !parentWorld) return;

    const q0 = composeWorldRotations(restLocal, parentWorld, baseRots);
    const q1 = composeWorldRotations(restLocal, parentWorld, [...baseRots, ...midDeltaRots]);
    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${boneName}.quaternion`,
        times,
        [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w, q0.x, q0.y, q0.z, q0.w],
      ),
    );
  };

  // Natural poised studio stance: gentle contrapposto hip shift & relaxed arms resting close to sides (~71°)
  pushThreeKeyTrack(
    'Hips',
    [
      [axisY, 0.045],
      [axisZ, 0.014],
    ],
    [
      [axisY, -0.022],
      [axisZ, -0.008],
    ],
  );
  pushThreeKeyTrack('LeftShoulder', [[axisZ, -0.09]], [[axisZ, -0.012]]);
  pushThreeKeyTrack('RightShoulder', [[axisZ, 0.09]], [[axisZ, 0.012]]);
  pushThreeKeyTrack(
    'LeftArm',
    [
      [axisZ, -1.22],
      [axisY, 0.07],
      [axisX, 0.04],
    ],
    [[axisZ, -0.016]],
  );
  pushThreeKeyTrack(
    'RightArm',
    [
      [axisZ, 1.22],
      [axisY, -0.07],
      [axisX, 0.03],
    ],
    [[axisZ, 0.016]],
  );

  // Natural soft elbow bend & relaxed wrist pronation so palms angle naturally inward toward thighs
  pushThreeKeyTrack(
    'LeftForeArm',
    [
      [axisX, -0.18],
      [axisZ, 0.06],
    ],
    [[axisX, -0.018]],
  );
  pushThreeKeyTrack(
    'RightForeArm',
    [
      [axisX, -0.17],
      [axisZ, -0.06],
    ],
    [[axisX, -0.018]],
  );
  pushThreeKeyTrack('LeftHand', [[axisZ, 0.06], [axisX, -0.04]], [[axisZ, 0.01]]);
  pushThreeKeyTrack('RightHand', [[axisZ, -0.06], [axisX, -0.04]], [[axisZ, -0.01]]);

  // Gentle thoracic breathing & poised studio head micro-motion
  pushThreeKeyTrack('Spine', [[axisZ, -0.008]], [[axisX, -0.008]]);
  pushThreeKeyTrack('Spine1', [[axisY, -0.02]], [[axisX, -0.014]]);
  pushThreeKeyTrack('Spine2', [[axisX, -0.014], [axisY, -0.018]], [[axisX, -0.018]]);
  pushThreeKeyTrack('Neck', [[axisY, 0.015]], [[axisX, 0.008]]);
  pushThreeKeyTrack('Head', [[axisX, 0.016], [axisY, -0.015]], [[axisX, 0.012], [axisY, 0.018]]);

  // Subtle grounded stance balance
  pushThreeKeyTrack('LeftUpLeg', [[axisZ, -0.018]], [[axisZ, 0.005]]);
  pushThreeKeyTrack('RightUpLeg', [[axisZ, 0.012], [axisX, -0.025]], [[axisZ, -0.004]]);
  pushThreeKeyTrack('RightLeg', [[axisX, 0.04]], [[axisX, -0.008]]);

  appendRelaxedFingerTracks(restPose, times, tracks, 1.0);

  if (tracks.length === 0) return null;
  return new THREE.AnimationClip('valid_runway_idle', 4.8, tracks);
}

/**
 * Generates one of four studio fashion motion clips calibrated directly to the
 * VALID avatar's exact rest-pose bone axes:
 * - 'editorial': relaxed runway stance with gentle breathing, contrapposto & relaxed fingers
 * - 'walk': grounded in-place catwalk stride showing skirt/coat drape, arm counter-swing & toe-off
 * - 'turn': graceful 3/4 lookbook pivot showing silhouette and lapel depth
 * - 'neutral': static fitting-room A-pose (zero breathing/sway; honors prefers-reduced-motion)
 */
export function buildValidPoseClip(
  restPose: AvatarRestPoseSnapshot,
  mode: TryOnPoseMode,
): THREE.AnimationClip | null {
  if (mode === 'editorial') {
    return buildValidRunwayIdleClip(restPose);
  }

  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const tracks: THREE.KeyframeTrack[] = [];

  const pushMultiKeyTrack = (
    boneName: string,
    times: readonly number[],
    keyframes: readonly (readonly [THREE.Vector3, number][])[],
  ) => {
    const restLocal = restPose.boneLocalQuaternions.get(boneName);
    const parentWorld = restPose.boneParentWorldQuaternions.get(boneName);
    if (!restLocal || !parentWorld) return;
    const values: number[] = [];
    for (const rots of keyframes) {
      const q = composeWorldRotations(restLocal, parentWorld, rots);
      values.push(q.x, q.y, q.z, q.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, [...times], values));
  };

  if (mode === 'neutral') {
    const times = [0, 2.0];
    const hold = (rots: readonly [THREE.Vector3, number][]) => [rots, rots];
    pushMultiKeyTrack('Hips', times, hold([]));
    pushMultiKeyTrack('Spine1', times, hold([]));
    pushMultiKeyTrack('Spine2', times, hold([]));
    pushMultiKeyTrack('Head', times, hold([[axisX, 0.015]]));
    pushMultiKeyTrack('LeftShoulder', times, hold([[axisZ, -0.07]]));
    pushMultiKeyTrack('RightShoulder', times, hold([[axisZ, 0.07]]));
    pushMultiKeyTrack(
      'LeftArm',
      times,
      hold([
        [axisZ, -1.08],
        [axisY, 0.05],
      ]),
    );
    pushMultiKeyTrack(
      'RightArm',
      times,
      hold([
        [axisZ, 1.08],
        [axisY, -0.05],
      ]),
    );
    pushMultiKeyTrack(
      'LeftForeArm',
      times,
      hold([
        [axisX, -0.12],
        [axisZ, 0.06],
      ]),
    );
    pushMultiKeyTrack(
      'RightForeArm',
      times,
      hold([
        [axisX, -0.12],
        [axisZ, -0.06],
      ]),
    );
    pushMultiKeyTrack('LeftUpLeg', times, hold([]));
    pushMultiKeyTrack('RightUpLeg', times, hold([]));
    pushMultiKeyTrack('LeftLeg', times, hold([]));
    pushMultiKeyTrack('RightLeg', times, hold([]));
    pushMultiKeyTrack('LeftFoot', times, hold([]));
    pushMultiKeyTrack('RightFoot', times, hold([]));
    appendRelaxedFingerTracks(restPose, times, tracks, 0.72);

    return tracks.length > 0 ? new THREE.AnimationClip('valid_pose_neutral', 2.0, tracks) : null;
  }

  if (mode === 'walk') {
    const times = [0, 0.45, 0.9, 1.35, 1.8];
    pushMultiKeyTrack('Hips', times, [
      [
        [axisY, 0.07],
        [axisZ, 0.02],
      ],
      [[axisY, 0.0]],
      [
        [axisY, -0.07],
        [axisZ, -0.02],
      ],
      [[axisY, 0.0]],
      [
        [axisY, 0.07],
        [axisZ, 0.02],
      ],
    ]);
    pushMultiKeyTrack('Spine1', times, [
      [[axisY, -0.045]],
      [[axisX, -0.012]],
      [[axisY, 0.045]],
      [[axisX, -0.012]],
      [[axisY, -0.045]],
    ]);
    pushMultiKeyTrack('Spine2', times, [
      [
        [axisY, -0.055],
        [axisX, -0.015],
      ],
      [[axisX, -0.02]],
      [
        [axisY, 0.055],
        [axisX, -0.015],
      ],
      [[axisX, -0.02]],
      [
        [axisY, -0.055],
        [axisX, -0.015],
      ],
    ]);
    pushMultiKeyTrack('Head', times, [
      [[axisX, 0.018]],
      [[axisX, 0.01]],
      [[axisX, 0.018]],
      [[axisX, 0.01]],
      [[axisX, 0.018]],
    ]);
    pushMultiKeyTrack('LeftShoulder', times, [
      [[axisZ, -0.085]],
      [[axisZ, -0.095]],
      [[axisZ, -0.075]],
      [[axisZ, -0.095]],
      [[axisZ, -0.085]],
    ]);
    pushMultiKeyTrack('RightShoulder', times, [
      [[axisZ, 0.075]],
      [[axisZ, 0.095]],
      [[axisZ, 0.085]],
      [[axisZ, 0.095]],
      [[axisZ, 0.075]],
    ]);
    pushMultiKeyTrack('LeftArm', times, [
      [
        [axisZ, -1.2],
        [axisX, 0.18],
      ],
      [[axisZ, -1.22]],
      [
        [axisZ, -1.2],
        [axisX, -0.2],
      ],
      [[axisZ, -1.22]],
      [
        [axisZ, -1.2],
        [axisX, 0.18],
      ],
    ]);
    pushMultiKeyTrack('RightArm', times, [
      [
        [axisZ, 1.2],
        [axisX, -0.2],
      ],
      [[axisZ, 1.22]],
      [
        [axisZ, 1.2],
        [axisX, 0.18],
      ],
      [[axisZ, 1.22]],
      [
        [axisZ, 1.2],
        [axisX, -0.2],
      ],
    ]);
    pushMultiKeyTrack('LeftForeArm', times, [
      [
        [axisX, -0.26],
        [axisZ, 0.07],
      ],
      [
        [axisX, -0.16],
        [axisZ, 0.06],
      ],
      [
        [axisX, -0.1],
        [axisZ, 0.06],
      ],
      [
        [axisX, -0.18],
        [axisZ, 0.06],
      ],
      [
        [axisX, -0.26],
        [axisZ, 0.07],
      ],
    ]);
    pushMultiKeyTrack('RightForeArm', times, [
      [
        [axisX, -0.1],
        [axisZ, -0.06],
      ],
      [
        [axisX, -0.18],
        [axisZ, -0.06],
      ],
      [
        [axisX, -0.26],
        [axisZ, -0.07],
      ],
      [
        [axisX, -0.16],
        [axisZ, -0.06],
      ],
      [
        [axisX, -0.1],
        [axisZ, -0.06],
      ],
    ]);
    // Grounded runway stride with natural knee clearance & heel-to-toe foot articulation
    pushMultiKeyTrack('LeftUpLeg', times, [
      [[axisX, -0.19]],
      [[axisX, 0.01]],
      [[axisX, 0.15]],
      [[axisX, -0.06]],
      [[axisX, -0.19]],
    ]);
    pushMultiKeyTrack('RightUpLeg', times, [
      [[axisX, 0.15]],
      [[axisX, -0.06]],
      [[axisX, -0.19]],
      [[axisX, 0.01]],
      [[axisX, 0.15]],
    ]);
    pushMultiKeyTrack('LeftLeg', times, [
      [[axisX, 0.05]],
      [[axisX, 0.14]],
      [[axisX, 0.28]],
      [[axisX, 0.12]],
      [[axisX, 0.05]],
    ]);
    pushMultiKeyTrack('RightLeg', times, [
      [[axisX, 0.28]],
      [[axisX, 0.12]],
      [[axisX, 0.05]],
      [[axisX, 0.14]],
      [[axisX, 0.28]],
    ]);
    pushMultiKeyTrack('LeftFoot', times, [
      [[axisX, 0.07]],
      [[axisX, -0.02]],
      [[axisX, -0.1]],
      [[axisX, 0.02]],
      [[axisX, 0.07]],
    ]);
    pushMultiKeyTrack('RightFoot', times, [
      [[axisX, -0.1]],
      [[axisX, 0.02]],
      [[axisX, 0.07]],
      [[axisX, -0.02]],
      [[axisX, -0.1]],
    ]);
    pushMultiKeyTrack('LeftToeBase', times, [
      [[axisX, -0.04]],
      [[axisX, 0.0]],
      [[axisX, 0.12]],
      [[axisX, 0.0]],
      [[axisX, -0.04]],
    ]);
    pushMultiKeyTrack('RightToeBase', times, [
      [[axisX, 0.12]],
      [[axisX, 0.0]],
      [[axisX, -0.04]],
      [[axisX, 0.0]],
      [[axisX, 0.12]],
    ]);
    appendRelaxedFingerTracks(restPose, times, tracks, 1.05);

    return tracks.length > 0 ? new THREE.AnimationClip('valid_pose_walk', 1.8, tracks) : null;
  }

  // 'turn': graceful editorial 3/4 lookbook shift
  const times = [0, 1.5, 3.0, 4.5, 6.0];
  pushMultiKeyTrack('Hips', times, [
    [[axisY, 0.0]],
    [
      [axisY, 0.24],
      [axisZ, 0.02],
    ],
    [[axisY, 0.0]],
    [
      [axisY, -0.24],
      [axisZ, -0.02],
    ],
    [[axisY, 0.0]],
  ]);
  pushMultiKeyTrack('Spine1', times, [
    [[axisY, 0.0]],
    [[axisY, 0.12]],
    [[axisX, -0.015]],
    [[axisY, -0.12]],
    [[axisY, 0.0]],
  ]);
  pushMultiKeyTrack('Spine2', times, [
    [[axisX, -0.012]],
    [
      [axisY, 0.1],
      [axisX, -0.02],
    ],
    [[axisX, -0.012]],
    [
      [axisY, -0.1],
      [axisX, -0.02],
    ],
    [[axisX, -0.012]],
  ]);
  pushMultiKeyTrack('Head', times, [
    [[axisX, 0.018]],
    [
      [axisY, -0.2],
      [axisX, 0.02],
    ],
    [[axisX, 0.018]],
    [
      [axisY, 0.2],
      [axisX, 0.02],
    ],
    [[axisX, 0.018]],
  ]);
  pushMultiKeyTrack('LeftShoulder', times, [
    [[axisZ, -0.085]],
    [[axisZ, -0.105]],
    [[axisZ, -0.085]],
    [[axisZ, -0.065]],
    [[axisZ, -0.085]],
  ]);
  pushMultiKeyTrack('RightShoulder', times, [
    [[axisZ, 0.085]],
    [[axisZ, 0.065]],
    [[axisZ, 0.085]],
    [[axisZ, 0.105]],
    [[axisZ, 0.085]],
  ]);
  pushMultiKeyTrack('LeftArm', times, [
    [
      [axisZ, -1.2],
      [axisY, 0.06],
    ],
    [
      [axisZ, -1.16],
      [axisX, -0.09],
    ],
    [
      [axisZ, -1.2],
      [axisY, 0.06],
    ],
    [
      [axisZ, -1.24],
      [axisX, 0.07],
    ],
    [
      [axisZ, -1.2],
      [axisY, 0.06],
    ],
  ]);
  pushMultiKeyTrack('RightArm', times, [
    [
      [axisZ, 1.2],
      [axisY, -0.06],
    ],
    [
      [axisZ, 1.24],
      [axisX, 0.07],
    ],
    [
      [axisZ, 1.2],
      [axisY, -0.06],
    ],
    [
      [axisZ, 1.16],
      [axisX, -0.09],
    ],
    [
      [axisZ, 1.2],
      [axisY, -0.06],
    ],
  ]);
  pushMultiKeyTrack('LeftForeArm', times, [
    [
      [axisX, -0.17],
      [axisZ, 0.07],
    ],
    [
      [axisX, -0.25],
      [axisZ, 0.09],
    ],
    [
      [axisX, -0.17],
      [axisZ, 0.07],
    ],
    [
      [axisX, -0.14],
      [axisZ, 0.06],
    ],
    [
      [axisX, -0.17],
      [axisZ, 0.07],
    ],
  ]);
  pushMultiKeyTrack('RightForeArm', times, [
    [
      [axisX, -0.17],
      [axisZ, -0.07],
    ],
    [
      [axisX, -0.14],
      [axisZ, -0.06],
    ],
    [
      [axisX, -0.17],
      [axisZ, -0.07],
    ],
    [
      [axisX, -0.25],
      [axisZ, -0.09],
    ],
    [
      [axisX, -0.17],
      [axisZ, -0.07],
    ],
  ]);
  appendRelaxedFingerTracks(restPose, times, tracks, 1.0);

  return tracks.length > 0 ? new THREE.AnimationClip('valid_pose_turn', 6.0, tracks) : null;
}

/**
 * Strictly rebinds every SkinnedMesh inside a cloned wearable garment to the live avatar's
 * cloned skeleton matching bones by exact canonical bone name.
 *
 * Strict compatibility guarantees:
 * - Every bone weighted in the garment's `skinIndex`/`skinWeight` attributes (weight > 0.01)
 *   is REQUIRED and MUST exist on `avatarSkeleton`; otherwise `GarmentSkeletonBindingError`
 *   is thrown (zero silent fallback to detached garment bones).
 * - Unweighted optional bones are explicitly remapped to the nearest matched ancestor bone
 *   (or `Hips`) on `avatarSkeleton` so no detached bones remain referenced.
 * - Original canonical garment rest positions are snapshotted once on first bind so switching
 *   across all 6 VALID avatars or updating size/width never accumulates matrix drift.
 * - Applies true bone-to-bone segment-length scaling, rest-pose sleeve lift calibration,
 *   multi-layer clearance stacking, per-avatar eyewear calibration, and floor-locked footwear.
 */
export function bindGarmentToAvatarSkeleton(
  garmentRoot: THREE.Object3D,
  avatarSkeleton: THREE.Skeleton,
  avatarRestPose?: AvatarRestPoseSnapshot,
  options?: GarmentBindingOptions,
): number {
  const avatarBonesByName = new Map<string, THREE.Bone>();
  for (const bone of avatarSkeleton.bones) {
    if (bone.name) {
      avatarBonesByName.set(bone.name, bone);
    }
  }

  const fallbackRootBone =
    avatarBonesByName.get('Hips') ?? avatarSkeleton.bones[0] ?? null;

  const sleeveLiftRad = options?.sleeveLiftCorrectionRad ?? 0;

  let boundCount = 0;
  garmentRoot.traverse((node) => {
    const skinned = node as THREE.SkinnedMesh;
    if (!skinned.isSkinnedMesh || !skinned.skeleton) return;

    const orig = captureOriginalGarmentRestPose(skinned);
    const missingRequired: string[] = [];

    for (const reqIdx of orig.requiredBoneIndices) {
      const name = orig.boneNames[reqIdx];
      if (!name || !avatarBonesByName.has(name)) {
        missingRequired.push(name || `bone#${reqIdx}`);
      }
    }

    if (missingRequired.length > 0) {
      throw new GarmentSkeletonBindingError(
        missingRequired.sort(),
        skinned.name || 'WearableMesh',
      );
    }

    const segmentRatios: SegmentSpanRatios = avatarRestPose
      ? computeSegmentSpanRatios(avatarRestPose, orig)
      : { torsoSpanRatio: 1, legSpanRatio: 1, armSpanRatio: 1 };

    const garmentLeftArmPos = orig.restPositionsByName.get('LeftArm');
    const garmentRightArmPos = orig.restPositionsByName.get('RightArm');

    const mappedBones: THREE.Bone[] = [];
    const inverses: THREE.Matrix4[] = [];

    for (let i = 0; i < orig.boneNames.length; i++) {
      const boneName = orig.boneNames[i];
      let targetBoneName = boneName;
      let avatarBone = avatarBonesByName.get(boneName);

      if (!avatarBone) {
        // Optional unweighted bone: walk parent chain in original garment skeleton until a matched ancestor is found
        let cursorIdx = i;
        const visited = new Set<number>([cursorIdx]);
        while (!avatarBone) {
          const parentName = orig.parentNames[cursorIdx];
          if (!parentName) break;
          const parentMatch = avatarBonesByName.get(parentName);
          if (parentMatch) {
            avatarBone = parentMatch;
            targetBoneName = parentName;
            break;
          }
          const nextIdx = orig.boneNames.indexOf(parentName);
          if (nextIdx < 0 || visited.has(nextIdx)) break;
          visited.add(nextIdx);
          cursorIdx = nextIdx;
        }
        if (!avatarBone && fallbackRootBone) {
          avatarBone = fallbackRootBone;
          targetBoneName = fallbackRootBone.name;
        }
      }

      if (!avatarBone) {
        throw new GarmentSkeletonBindingError(
          [boneName || `bone#${i}`],
          skinned.name || 'WearableMesh',
        );
      }

      mappedBones.push(avatarBone);

      const avatarRestMat = avatarRestPose?.boneMatrices.get(targetBoneName);
      const avatarRestPos = avatarRestPose?.bonePositions.get(targetBoneName);

      if (avatarRestPose && avatarRestMat && avatarRestPos) {
        const garmentRestPos = orig.restPositions[i];
        const { sx, sy, sz, offsetY, offsetZ } = computeRegionalFitScale(
          targetBoneName,
          avatarRestPose,
          segmentRatios,
          options,
        );

        const isFloorLocked = FOOT_FLOOR_LOCKED_BONES.has(targetBoneName);
        const anchorGarmentY = isFloorLocked ? 0 : garmentRestPos.y;
        const anchorAvatarY = isFloorLocked ? 0 : avatarRestPos.y + offsetY;

        const isLeftSleeve = sleeveLiftRad !== 0 && LEFT_ARM_CHAIN.has(targetBoneName);
        const isRightSleeve = sleeveLiftRad !== 0 && RIGHT_ARM_CHAIN.has(targetBoneName);

        let alignMat: THREE.Matrix4;
        if (isLeftSleeve || isRightSleeve) {
          // Lift drooping coat/blazer/shirt sleeves around the shoulder pivot into horizontal T-pose
          // before mapping to the avatar's arm/forearm bone so elbow seams remain seamless.
          const liftAngle = isLeftSleeve ? sleeveLiftRad : -sleeveLiftRad;
          const shoulderPivot =
            (isLeftSleeve ? garmentLeftArmPos : garmentRightArmPos) ?? garmentRestPos;
          const rotZ = new THREE.Matrix4().makeRotationZ(liftAngle);

          const rotatedGarmentJoint = garmentRestPos
            .clone()
            .sub(shoulderPivot)
            .applyMatrix4(rotZ)
            .add(shoulderPivot);

          const tToPivot = new THREE.Matrix4().makeTranslation(
            -shoulderPivot.x,
            -shoulderPivot.y,
            -shoulderPivot.z,
          );
          const tFromPivot = new THREE.Matrix4().makeTranslation(
            shoulderPivot.x,
            shoulderPivot.y,
            shoulderPivot.z,
          );
          const tToRotatedOrigin = new THREE.Matrix4().makeTranslation(
            -rotatedGarmentJoint.x,
            -rotatedGarmentJoint.y,
            -rotatedGarmentJoint.z,
          );
          const scaleMat = new THREE.Matrix4().makeScale(sx, sy, sz);
          const tToAvatar = new THREE.Matrix4().makeTranslation(
            avatarRestPos.x,
            anchorAvatarY,
            avatarRestPos.z + offsetZ,
          );

          alignMat = tToAvatar
            .multiply(scaleMat)
            .multiply(tToRotatedOrigin)
            .multiply(tFromPivot)
            .multiply(rotZ)
            .multiply(tToPivot);
        } else {
          // M_align = T(p_avatar) * S(sx, sy, sz) * T(-p_garment)
          // Guarantees v_avatarRest = p_avatar + S * (v - p_garment), locking shoe soles at y=0
          const tToOrigin = new THREE.Matrix4().makeTranslation(
            -garmentRestPos.x,
            -anchorGarmentY,
            -garmentRestPos.z,
          );
          const scaleMat = new THREE.Matrix4().makeScale(sx, sy, sz);
          const tToAvatar = new THREE.Matrix4().makeTranslation(
            avatarRestPos.x,
            anchorAvatarY,
            avatarRestPos.z + offsetZ,
          );
          alignMat = tToAvatar.multiply(scaleMat).multiply(tToOrigin);
        }

        const calibratedInverse = avatarRestMat.clone().invert().multiply(alignMat);
        inverses.push(calibratedInverse);
      } else {
        inverses.push(orig.originalInverses[i].clone());
      }
    }

    const oldSkeleton = skinned.skeleton;
    const remapped = new THREE.Skeleton(mappedBones, inverses);

    // Use identity bindMatrix when calibrated to avatarRestPose so turntable Y rotation cancels cleanly
    skinned.bind(
      remapped,
      avatarRestPose ? new THREE.Matrix4() : skinned.bindMatrix,
    );
    skinned.frustumCulled = false;
    oldSkeleton.dispose();
    boundCount++;
  });

  return boundCount;
}

interface AvatarTuckUniforms {
  uZoneTuck: { value: THREE.Vector4 };
  uZoneBounds: { value: THREE.Vector4 };
  uFootMaxY: { value: number };
  uMetersToLocal: { value: number };
}

interface ClothMotionUniforms {
  uClothTime: { value: number };
  uClothSpinVel: { value: number };
  uClothMotionAmp: { value: number };
  uClothAnchorY: { value: number };
  uClothHemY: { value: number };
  uClothMaxSwayM: { value: number };
  uClothStiffness: { value: number };
}

interface VariantDyeUniforms {
  uDyeColor: { value: THREE.Color };
  uDyeStrength: { value: number };
  uDyeBaseLuma: { value: number };
}

/**
 * Computes exact pose-invariant rest-pose meter coordinates (normalized to canonical 1.74m height)
 * and bone zone weights for a VALID avatar SkinnedMesh, and returns the exact scale ratio
 * converting real-world meters into the mesh's pre-skinning vertex `position` attribute units.
 */
function ensureAvatarZoneAttributes(
  skinned: THREE.SkinnedMesh,
  avatarRoot: THREE.Object3D,
): number {
  const geo = skinned.geometry;
  const cachedRatio = geo?.userData?.['gebeyaMetersToPosUnits'] as number | undefined;
  if (!geo) return 1.0;
  if (geo.getAttribute('aZoneWeights') && geo.getAttribute('aRestAbsX') && cachedRatio) {
    return cachedRatio;
  }
  const posAttr = geo.getAttribute('position');
  const skinIdx = geo.getAttribute('skinIndex');
  const skinWt = geo.getAttribute('skinWeight');
  if (!posAttr || !skinIdx || !skinWt || !skinned.skeleton) return 1.0;

  const bones = skinned.skeleton.bones;
  const boneZone = new Uint8Array(bones.length); // 0=none, 1=torso, 2=arm, 3=leg, 4=foot
  for (let i = 0; i < bones.length; i++) {
    const name = bones[i]?.name ?? '';
    if (TUCK_TORSO_BONES.has(name)) boneZone[i] = 1;
    else if (TUCK_ARM_BONES.has(name)) boneZone[i] = 2;
    else if (TUCK_LEG_BONES.has(name)) boneZone[i] = 3;
    else if (TUCK_FOOT_BONES.has(name)) boneZone[i] = 4;
  }

  avatarRoot.updateMatrixWorld(true);
  skinned.skeleton.update();
  const invRoot = avatarRoot.matrixWorld.clone().invert();
  const meshToRoot = invRoot.multiply(skinned.matrixWorld);

  const count = posAttr.count;
  const zoneWeights = new Float32Array(count * 4);
  const restHeights = new Float32Array(count);
  const restAbsX = new Float32Array(count);
  const tmpPos = new THREE.Vector3();

  let minMeterY = Infinity;
  let maxMeterY = -Infinity;
  let minRawY = Infinity;
  let maxRawY = -Infinity;

  // Pass 1: evaluate exact skinned rest-pose coordinates in avatar-root meters
  for (let v = 0; v < count; v++) {
    const rawY = posAttr.getY(v);
    if (rawY < minRawY) minRawY = rawY;
    if (rawY > maxRawY) maxRawY = rawY;

    skinned.getVertexPosition(v, tmpPos);
    tmpPos.applyMatrix4(meshToRoot);

    restHeights[v] = tmpPos.y;
    restAbsX[v] = Math.abs(tmpPos.x);
    if (tmpPos.y < minMeterY) minMeterY = tmpPos.y;
    if (tmpPos.y > maxMeterY) maxMeterY = tmpPos.y;

    let wTorso = 0;
    let wArm = 0;
    let wLeg = 0;
    let wFoot = 0;

    for (let k = 0; k < 4; k++) {
      const w =
        k === 0
          ? skinWt.getX(v)
          : k === 1
            ? skinWt.getY(v)
            : k === 2
              ? skinWt.getZ(v)
              : skinWt.getW(v);
      if (w <= 0.001) continue;
      const bi = Math.round(
        k === 0
          ? skinIdx.getX(v)
          : k === 1
            ? skinIdx.getY(v)
            : k === 2
              ? skinIdx.getZ(v)
              : skinIdx.getW(v),
      );
      const zone = bi >= 0 && bi < boneZone.length ? boneZone[bi] : 0;
      if (zone === 1) wTorso += w;
      else if (zone === 2) wArm += w;
      else if (zone === 3) wLeg += w;
      else if (zone === 4) wFoot += w;
    }

    const base = v * 4;
    zoneWeights[base] = Math.min(1, wTorso);
    zoneWeights[base + 1] = Math.min(1, wArm);
    zoneWeights[base + 2] = Math.min(1, wLeg);
    zoneWeights[base + 3] = Math.min(1, wFoot);
  }

  // Normalize restHeights to canonical 1.74m avatar height so zone bounds align across 171cm–182cm models
  const actualHeightM = Math.max(0.5, maxMeterY - minMeterY);
  const canonicalHeightScale = 1.74 / actualHeightM;
  for (let v = 0; v < count; v++) {
    restHeights[v] = (restHeights[v] - minMeterY) * canonicalHeightScale;
    restAbsX[v] = restAbsX[v] * canonicalHeightScale;
  }

  const rawHeightUnits = Math.max(0.1, maxRawY - minRawY);
  const metersToPosUnits = THREE.MathUtils.clamp(rawHeightUnits / actualHeightM, 0.2, 200);
  geo.userData['gebeyaMetersToPosUnits'] = metersToPosUnits;

  geo.setAttribute('aZoneWeights', new THREE.BufferAttribute(zoneWeights, 4));
  geo.setAttribute('aRestHeight', new THREE.BufferAttribute(restHeights, 1));
  geo.setAttribute('aRestAbsX', new THREE.BufferAttribute(restAbsX, 1));

  return metersToPosUnits;
}

function installAvatarZoneTuckShader(
  avatarRoot: THREE.Object3D,
  sharedUniforms: AvatarTuckUniforms,
): number {
  let patchedMaterials = 0;

  avatarRoot.traverse((node) => {
    const skinned = node as THREE.SkinnedMesh;
    if (!skinned.isSkinnedMesh || !skinned.geometry) return;
    const posAttr = skinned.geometry.getAttribute('position');
    const nameLower = (skinned.name || '').toLowerCase();
    const isBodyMesh =
      nameLower.includes('h_dds') ||
      nameLower.includes('body') ||
      (posAttr && posAttr.count > 4000);
    if (!isBodyMesh) return;

    const metersToPosUnits = ensureAvatarZoneAttributes(skinned, avatarRoot);
    sharedUniforms.uMetersToLocal.value = metersToPosUnits;

    const mats = Array.isArray(skinned.material) ? skinned.material : [skinned.material];
    for (const mat of mats) {
      if (!mat || mat.userData['gebeyaZoneTuckInstalled']) continue;
      mat.userData['gebeyaZoneTuckInstalled'] = true;
      mat.customProgramCacheKey = () => 'gebeya-avatar-zone-tuck-v2';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms['uZoneTuck'] = sharedUniforms.uZoneTuck;
        shader.uniforms['uZoneBounds'] = sharedUniforms.uZoneBounds;
        shader.uniforms['uFootMaxY'] = sharedUniforms.uFootMaxY;
        shader.uniforms['uMetersToLocal'] = sharedUniforms.uMetersToLocal;

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec4 aZoneWeights;
            attribute float aRestHeight;
            attribute float aRestAbsX;
            uniform vec4 uZoneTuck;
            uniform vec4 uZoneBounds;
            uniform float uFootMaxY;
            uniform float uMetersToLocal;`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            {
              float gTorsoMask = aZoneWeights.x
                * smoothstep(uZoneBounds.x - 0.035, uZoneBounds.x + 0.035, aRestHeight)
                * (1.0 - smoothstep(uZoneBounds.y - 0.035, uZoneBounds.y + 0.015, aRestHeight));
              float gArmMask = aZoneWeights.y
                * smoothstep(1.22, 1.32, aRestHeight)
                * (1.0 - smoothstep(0.50, 0.57, aRestAbsX));
              float gLegMask = aZoneWeights.z
                * smoothstep(uZoneBounds.z - 0.03, uZoneBounds.z + 0.03, aRestHeight)
                * (1.0 - smoothstep(uZoneBounds.w - 0.03, uZoneBounds.w + 0.03, aRestHeight));
              float gFootMask = aZoneWeights.w
                * (1.0 - smoothstep(uFootMaxY - 0.028, uFootMaxY + 0.02, aRestHeight));
              float gTuckMeters = min(
                0.032,
                gTorsoMask * uZoneTuck.x + gArmMask * uZoneTuck.y + gLegMask * uZoneTuck.z + gFootMask * uZoneTuck.w
              );
              if (gTuckMeters > 0.0001) {
                float gNLen = length(normal);
                if (gNLen > 0.0001) {
                  transformed -= (normal / gNLen) * (gTuckMeters * uMetersToLocal);
                }
              }
            }`,
          );
      };
      mat.needsUpdate = true;
      patchedMaterials++;
    }
  });

  return patchedMaterials;
}

/**
 * Installs a unified garment shader hook supporting BOTH lightweight GPU cloth hem sway
 * (vertex stage) and luminance-preserving fabric colorway dyeing (fragment stage) without
 * conflicting `onBeforeCompile` hooks.
 */
function installGarmentSurfaceShader(
  material: THREE.Material,
  clothUniforms: ClothMotionUniforms | null,
  dyeUniforms: VariantDyeUniforms | null,
): void {
  if (!clothUniforms && !dyeUniforms) return;
  if (material.userData['gebeyaGarmentShaderInstalled']) return;
  material.userData['gebeyaGarmentShaderInstalled'] = true;

  const cacheKey = `gebeya-garment-${clothUniforms ? 'cloth' : 'rigid'}-${dyeUniforms ? 'dye' : 'raw'}-v2`;
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    if (clothUniforms) {
      shader.uniforms['uClothTime'] = clothUniforms.uClothTime;
      shader.uniforms['uClothSpinVel'] = clothUniforms.uClothSpinVel;
      shader.uniforms['uClothMotionAmp'] = clothUniforms.uClothMotionAmp;
      shader.uniforms['uClothAnchorY'] = clothUniforms.uClothAnchorY;
      shader.uniforms['uClothHemY'] = clothUniforms.uClothHemY;
      shader.uniforms['uClothMaxSwayM'] = clothUniforms.uClothMaxSwayM;
      shader.uniforms['uClothStiffness'] = clothUniforms.uClothStiffness;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uClothTime;
          uniform float uClothSpinVel;
          uniform float uClothMotionAmp;
          uniform float uClothAnchorY;
          uniform float uClothHemY;
          uniform float uClothMaxSwayM;
          uniform float uClothStiffness;`,
        )
        .replace(
          '#include <skinning_vertex>',
          `#include <skinning_vertex>
          {
            float gHemT = clamp((uClothAnchorY - transformed.y) / max(0.08, uClothAnchorY - uClothHemY), 0.0, 1.0);
            float gWeight = gHemT * gHemT * (1.0 - uClothStiffness * 0.55);
            if (gWeight > 0.001 && uClothMaxSwayM > 0.0001) {
              float gPhase = uClothTime * 2.6 + transformed.x * 5.2 + transformed.z * 4.4;
              float gFlutter = sin(gPhase) * 0.55 + cos(gPhase * 1.37) * 0.45;
              float gLagX = -uClothSpinVel * 0.022 * transformed.z;
              float gLagZ = uClothSpinVel * 0.022 * transformed.x;
              float gWaveX = gFlutter * uClothMaxSwayM * uClothMotionAmp * 0.65;
              float gWaveZ = cos(gPhase * 0.92) * uClothMaxSwayM * uClothMotionAmp;
              transformed.x += clamp(gLagX + gWaveX, -0.036, 0.036) * gWeight;
              transformed.z += clamp(gLagZ + gWaveZ, -0.036, 0.036) * gWeight;
            }
          }`,
        );
    }

    if (dyeUniforms) {
      shader.uniforms['uDyeColor'] = dyeUniforms.uDyeColor;
      shader.uniforms['uDyeStrength'] = dyeUniforms.uDyeStrength;
      shader.uniforms['uDyeBaseLuma'] = dyeUniforms.uDyeBaseLuma;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uDyeColor;
          uniform float uDyeStrength;
          uniform float uDyeBaseLuma;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          if (uDyeStrength > 0.001) {
            float gTexLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            float gDetail = clamp(gTexLuma / max(0.22, uDyeBaseLuma), 0.42, 1.32);
            vec3 gDyed = uDyeColor * gDetail;
            diffuseColor.rgb = mix(diffuseColor.rgb, gDyed, uDyeStrength);
          }`,
        );
    }
  };
  material.needsUpdate = true;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.48,
  );
  grad.addColorStop(0.0, 'rgba(32, 24, 16, 0.36)');
  grad.addColorStop(0.38, 'rgba(32, 24, 16, 0.21)');
  grad.addColorStop(0.72, 'rgba(32, 24, 16, 0.06)');
  grad.addColorStop(1.0, 'rgba(32, 24, 16, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface WornGarmentRenderSpec {
  slot: GarmentSlot;
  garment: WearableGarment;
  tintHex: string;
  isDefaultVariant?: boolean;
  size: string;
  shoeWidth?: ShoeWidth;
}

interface MountedGarment {
  garmentId: string;
  profile: GarmentFitProfile;
  handle: ModelInstanceHandle;
  tintHex: string;
  isDefaultVariant: boolean;
  size: string;
  shoeWidth?: ShoeWidth;
  clothUniforms: ClothMotionUniforms | null;
  dyeUniforms: VariantDyeUniforms | null;
  extraDisposables: THREE.Material[];
}

interface AvatarFacialMorphRig {
  mesh: THREE.Mesh;
  leftEyeCloseIdx: number;
  rightEyeCloseIdx: number;
  leftSmileIdx: number;
  rightSmileIdx: number;
  leftBrowUpIdx: number;
  rightBrowUpIdx: number;
}

/**
 * Interactive 3D Virtual Fashion Studio Engine.
 * Renders a realistic VALID rigged digital human standing on a honed limestone runway turntable
 * with anatomical base-body zone tucking, segment-calibrated skeletal garment fitting,
 * rest-pose sleeve calibration, multi-layer clearance, four procedural studio motion poses,
 * GPU cloth hem sway, physically-based fabric sheen/clearcoat, grounded AO contact shadow,
 * unified 360° turntable rotation, Footwear Sole Inspection pose, and full GPU disposal.
 */
export class TryOnStudioEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private contactShadowTexture: THREE.CanvasTexture | null = null;
  private contactShadowMesh: THREE.Mesh | null = null;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly studioGroup = new THREE.Group();
  /**
   * Unified fashion turntable: holds BOTH the avatar AND all bound wearable garments
   * so manual or automatic 360° rotation turns the entire dressed model together.
   */
  readonly turntableGroup = new THREE.Group();

  private readonly clock = new THREE.Clock();
  private rafId: number | null = null;
  private isDisposed = false;
  private isTabHidden = false;
  private isInViewport = true;
  private contextLost = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  private qualityProfile: QualityProfile;
  private activePreset: TryOnViewPreset = 'front';
  private activePose: TryOnPoseMode = 'editorial';
  private autoRotate = false;
  private soleInspectionActive = false;
  private solePoseBlend = 0;
  private bodyMeasurements: UserBodyMeasurements | undefined;

  // Avatar state & race-condition protection
  private activeAvatarDef: AvatarDefinition | null = null;
  private avatarHandle: ModelInstanceHandle | null = null;
  private avatarSkeleton: THREE.Skeleton | null = null;
  private avatarRestPose: AvatarRestPoseSnapshot | null = null;
  private avatarMixer: THREE.AnimationMixer | null = null;
  private readonly poseActions = new Map<TryOnPoseMode, THREE.AnimationAction>();
  private currentPoseAction: THREE.AnimationAction | null = null;
  private appliedPoseMode: TryOnPoseMode | null = null;
  private avatarLoadToken = 0;
  private avatarAbortController: AbortController | null = null;

  // Anatomical base-body zone tucking uniforms shared across avatar body materials
  private readonly avatarTuckUniforms: AvatarTuckUniforms = {
    uZoneTuck: { value: new THREE.Vector4(0, 0, 0, 0) },
    uZoneBounds: { value: new THREE.Vector4(0.9, 1.43, 0.14, 1.03) },
    uFootMaxY: { value: 0.13 },
    uMetersToLocal: { value: 1.0 },
  };
  private lastCoverageMask: AvatarCoverageMask = computeAvatarCoverageMask(new Set());

  // Autonomous facial life (natural periodic blinking & subtle warm micro-expression)
  private facialMorphRig: AvatarFacialMorphRig | null = null;
  private blinkTimer = 0;
  private nextBlinkAt = 3.2;

  // Cloth motion timing & angular velocity tracking
  private clothElapsedTime = 0;
  private prevTurntableYaw = 0;
  private smoothedSpinVelocity = 0;

  // Mounted garments per slot + per-slot race-condition protection
  private readonly mountedGarments = new Map<GarmentSlot, MountedGarment>();
  private readonly desiredSpecs = new Map<GarmentSlot, WornGarmentRenderSpec>();
  private readonly slotLoadTokens = new Map<GarmentSlot, number>();
  private readonly slotAbortControllers = new Map<GarmentSlot, AbortController>();
  private pendingSlotLoads = 0;

  // Smooth camera & turntable transition state
  private transitionActive = false;
  private readonly targetCamPos = new THREE.Vector3(0, 1.05, 3.05);
  private readonly targetLookAt = new THREE.Vector3(0, 0.94, 0);
  private targetTurntableYaw: number | null = null;
  private userDragging = false;
  private lastTelemetryAt = 0;
  private lastRenderAtMs = 0;

  // Reusable scratch objects to keep render loop allocation-free
  private readonly worldAxisX = new THREE.Vector3(1, 0, 0);
  private readonly worldAxisZ = new THREE.Vector3(0, 0, 1);
  private readonly zoomOffset = new THREE.Vector3();

  // Event handler references for clean teardown
  private readonly onVisibilityChangeBound: () => void;
  private readonly onContextLostBound: (ev: Event) => void;
  private readonly onContextRestoredBound: () => void;

  private readonly isSoftwareGl: boolean;

  constructor(
    private readonly container: HTMLElement,
    private readonly assetLoader: AssetLoader,
    qualityProfile: QualityProfile,
    private readonly callbacks: TryOnEngineCallbacks = {},
    isSoftwareGl = false,
  ) {
    this.qualityProfile = qualityProfile;
    this.isSoftwareGl = isSoftwareGl;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    const settings = resolveQualitySettings(
      qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3eee6);
    this.scene.fog = new THREE.Fog(0xf3eee6, 8.5, 19);

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.08, 40);
    this.camera.position.set(0, 1.05, 3.05);

    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.enableAntialias,
      powerPreference: qualityProfile === 'lite' ? 'low-power' : 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(settings.dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.rebuildEnvironmentMap();

    // 3-point warm architectural fashion studio lighting
    const hemi = new THREE.HemisphereLight(0xfff9f0, 0xd8cec0, 0.92);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff5e6, 1.6);
    this.keyLight.position.set(2.4, 4.4, 3.1);
    this.keyLight.castShadow = settings.shadowsEnabled;
    this.keyLight.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 12;
    this.keyLight.shadow.camera.left = -1.6;
    this.keyLight.shadow.camera.right = 1.6;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -0.4;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.022;
    this.scene.add(this.keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef2f7, 0.62);
    fillLight.position.set(-2.8, 2.2, 1.6);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffeed4, 0.72);
    rimLight.position.set(0.4, 2.6, -2.8);
    this.scene.add(rimLight);

    this.buildStudioStage();
    this.scene.add(this.studioGroup);
    this.turntableGroup.name = 'GebeyaRunwayTurntable';
    this.scene.add(this.turntableGroup);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.94, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.58;
    this.controls.maxDistance = 5.4;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;
    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.transitionActive = false;
      this.targetTurntableYaw = null;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });
    this.controls.update();

    this.onVisibilityChangeBound = () => {
      this.isTabHidden = document.hidden;
      if (!this.isTabHidden) {
        this.clock.getDelta();
        this.ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    this.onContextLostBound = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.emitTelemetry(true);
      this.callbacks.onWebGLContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.rebuildEnvironmentMap();
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.clock.getDelta();
      this.emitTelemetry(true);
      this.callbacks.onWebGLContextRestored?.();
      this.ensureLoop();
    };
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isInViewport = entry ? entry.isIntersecting : true;
          if (this.isInViewport) {
            this.clock.getDelta();
            this.ensureLoop();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(container);
    }

    this.ensureLoop();
  }

  private rebuildEnvironmentMap(): void {
    try {
      this.envRT?.dispose();
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRT = null;
      this.scene.environment = null;
    }
  }

  /**
   * True only when an avatar is mounted AND its primary humanoid skeleton and rest pose
   * have been initialized cleanly. Garments MUST NEVER mount before this returns true.
   */
  isAvatarSkeletonReady(): boolean {
    return (
      this.avatarHandle !== null &&
      this.avatarSkeleton !== null &&
      this.avatarRestPose !== null
    );
  }

  private isHighFidelityShadingEnabled(): boolean {
    return !this.isSoftwareGl && this.qualityProfile !== 'lite';
  }

  private buildStudioStage(): void {
    // Seamless architectural studio floor
    const floorGeo = new THREE.CircleGeometry(7.5, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xefe9df,
      roughness: 0.88,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.045;
    floor.receiveShadow = true;
    this.studioGroup.add(floor);

    // Honed travertine runway turntable plinth (top sits at y = 0 where avatar feet rest)
    const plinthGeo = new THREE.CylinderGeometry(0.82, 0.88, 0.045, 56);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd3,
      roughness: 0.62,
      metalness: 0.04,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.0225;
    plinth.receiveShadow = true;
    this.studioGroup.add(plinth);

    // Soft radial ambient-occlusion contact shadow grounded directly beneath the feet
    this.contactShadowTexture = createContactShadowTexture();
    if (this.contactShadowTexture) {
      const shadowGeo = new THREE.PlaneGeometry(0.92, 0.72);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.contactShadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0, 0.002, 0.02);
      contactShadow.renderOrder = 1;
      this.contactShadowMesh = contactShadow;
      this.studioGroup.add(contactShadow);
    }

    // Subtle champagne brass trim ring
    const ringGeo = new THREE.TorusGeometry(0.825, 0.006, 12, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xb99655,
      roughness: 0.3,
      metalness: 0.82,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.002;
    this.studioGroup.add(ring);

    // Subtle curved cyclorama studio wall behind the model
    const cycGeo = new THREE.CylinderGeometry(
      5.6,
      5.6,
      5.0,
      40,
      1,
      true,
      Math.PI * 0.68,
      Math.PI * 0.64,
    );
    const cycMat = new THREE.MeshStandardMaterial({
      color: 0xede6da,
      roughness: 0.94,
      metalness: 0,
      side: THREE.BackSide,
    });
    const cyc = new THREE.Mesh(cycGeo, cycMat);
    cyc.position.set(0, 2.45, 0);
    this.studioGroup.add(cyc);
  }

  /**
   * Loads and mounts a canonical `valid-humanoid-v2` digital human avatar on the runway turntable,
   * captures its exact rest T-pose skeleton, installs non-destructive base-body zone tucking,
   * builds the four studio pose clips, and automatically rebinds or flushes all worn garments.
   */
  async setAvatar(avatar: AvatarDefinition, reloadMountedGarments = false): Promise<void> {
    if (this.isDisposed) return;
    if (!reloadMountedGarments && this.activeAvatarDef?.id === avatar.id && this.avatarHandle) {
      return;
    }

    this.activeAvatarDef = avatar;
    const token = ++this.avatarLoadToken;
    this.avatarAbortController?.abort();
    const controller = new AbortController();
    this.avatarAbortController = controller;

    const preferLod = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    ).preferLodModels;
    const { url, isLod } = resolveAvatarModelUrl(avatar, preferLod);

    try {
      const handle = await this.assetLoader.acquireModel(url, {
        preserveRigSpace: true,
        signal: controller.signal,
        renderer: this.renderer,
        isLod,
      });

      if (this.isDisposed || token !== this.avatarLoadToken) {
        handle.release();
        return;
      }

      // Select primary canonical humanoid skeleton robustly across multi-mesh avatars
      const primarySkeleton = selectPrimaryAvatarSkeleton(handle.skeletons);
      if (!primarySkeleton) {
        handle.release();
        this.callbacks.onAssetError?.(
          `Avatar ${avatar.name} is missing a valid humanoid skeleton; garments cannot be mounted.`,
        );
        this.emitTelemetry(true);
        return;
      }

      // Release previous avatar handle cleanly
      if (this.avatarHandle) {
        this.turntableGroup.remove(this.avatarHandle.scene);
        this.avatarHandle.release();
        this.avatarHandle = null;
      }
      if (this.avatarMixer) {
        this.avatarMixer.stopAllAction();
        this.avatarMixer = null;
      }
      this.poseActions.clear();
      this.currentPoseAction = null;
      this.appliedPoseMode = null;

      this.avatarHandle = handle;
      handle.scene.scale.setScalar(avatar.defaultScale);
      handle.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      this.turntableGroup.add(handle.scene);

      // Capture exact rest T-pose BEFORE starting any studio pose animation
      this.avatarSkeleton = primarySkeleton;
      this.avatarRestPose = captureAvatarRestPose(handle.scene, primarySkeleton);

      // Install non-destructive anatomical zone-tucking shader on avatar body mesh
      installAvatarZoneTuckShader(handle.scene, this.avatarTuckUniforms);

      // Locate VALID facial expression morph targets for realistic periodic blinking & subtle smile
      this.facialMorphRig = this.detectAvatarFacialMorphRig(handle.scene);
      this.blinkTimer = 0;
      this.nextBlinkAt = 2.8;

      // Build and start studio pose mixer
      this.avatarMixer = new THREE.AnimationMixer(handle.scene);
      if (handle.animations.length > 0) {
        const idleClip =
          handle.animations.find((c) => c.name === 'idle_runway') ?? handle.animations[0];
        const action = this.avatarMixer.clipAction(idleClip);
        this.poseActions.set('editorial', action);
        action.play();
        this.currentPoseAction = action;
        this.appliedPoseMode = 'editorial';
      } else if (this.avatarRestPose) {
        const modes: readonly TryOnPoseMode[] = ['editorial', 'walk', 'turn', 'neutral'];
        for (const mode of modes) {
          const clip = buildValidPoseClip(this.avatarRestPose, mode);
          if (clip) {
            this.poseActions.set(mode, this.avatarMixer.clipAction(clip));
          }
        }
        const initialMode: TryOnPoseMode = this.soleInspectionActive ? 'neutral' : this.activePose;
        const initialAction =
          this.poseActions.get(initialMode) ?? this.poseActions.get('editorial') ?? null;
        if (initialAction) {
          initialAction.reset().play();
          this.currentPoseAction = initialAction;
          this.appliedPoseMode = initialMode;
          // Evaluate frame 0 immediately so avatar opens in natural A-pose (never flashes T-pose)
          this.avatarMixer.update(0);
        }
      }

      if (reloadMountedGarments) {
        for (const slot of Array.from(this.mountedGarments.keys())) {
          this.unmountSlot(slot);
        }
      } else {
        // Strictly rebind every already-mounted garment onto the new avatar's skeleton & proportions
        for (const [slot, mounted] of Array.from(this.mountedGarments.entries())) {
          const spec = this.desiredSpecs.get(slot);
          try {
            bindGarmentToAvatarSkeleton(
              mounted.handle.scene,
              this.avatarSkeleton,
              this.avatarRestPose,
              this.buildBindingOptions(spec),
            );
          } catch (bindErr) {
            this.unmountSlot(slot);
            this.callbacks.onAssetError?.(
              bindErr instanceof Error
                ? bindErr.message
                : `Garment in ${slot} slot is incompatible with ${avatar.name}.`,
            );
            continue;
          }
          if (spec) {
            this.applyGarmentStyling(mounted.handle, spec, false, mounted.dyeUniforms);
          }
        }
      }

      // Apply coupled proportional body scale to avatar + mounted garments
      this.applyAvatarBodyProportions();

      // Update base-body coverage mask for currently worn outfit
      this.updateAvatarCoverageMask();

      // Flush any desired garments that were deferred while waiting for avatar skeleton initialization
      this.flushDesiredGarments();

      this.emitTelemetry(true);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (token === this.avatarLoadToken && !this.isDisposed) {
        this.callbacks.onAssetError?.(`Could not load avatar model ${avatar.name}.`);
      }
    }
  }

  /**
   * Switches between the four studio motion poses ('editorial', 'walk', 'turn', 'neutral')
   * using smooth 0.45s AnimationAction cross-fading.
   */
  setPoseMode(pose: TryOnPoseMode): void {
    this.activePose = pose;
    this.applyEffectivePoseMode(0.45);
  }

  private applyEffectivePoseMode(fadeDurationSec: number): void {
    if (!this.avatarMixer || this.poseActions.size === 0) return;
    const desiredMode: TryOnPoseMode = this.soleInspectionActive ? 'neutral' : this.activePose;
    if (this.appliedPoseMode === desiredMode && this.currentPoseAction) return;

    const nextAction =
      this.poseActions.get(desiredMode) ?? this.poseActions.get('editorial') ?? null;
    if (!nextAction) return;

    if (this.currentPoseAction && this.currentPoseAction !== nextAction) {
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setEffectiveWeight(1);
      nextAction.setEffectiveTimeScale(1);
      nextAction.play();
      this.currentPoseAction.crossFadeTo(nextAction, fadeDurationSec, true);
    } else {
      nextAction.reset().play();
    }

    this.currentPoseAction = nextAction;
    this.appliedPoseMode = desiredMode;
  }

  /**
   * Synchronizes the complete set of worn garments on the avatar.
   * Reuses already-mounted garments when only color/size changed; defers mounting until the
   * active avatar's skeleton and rest pose have initialized so unbound garments never appear.
   */
  syncOutfit(specs: readonly WornGarmentRenderSpec[]): void {
    if (this.isDisposed) return;

    const prevSlotCount = this.desiredSpecs.size;
    const prevSlotKey = Array.from(this.desiredSpecs.keys()).sort().join(',');

    const nextSlots = new Set<GarmentSlot>();
    for (const spec of specs) {
      nextSlots.add(spec.slot);
      this.desiredSpecs.set(spec.slot, spec);
    }

    let removedAny = false;
    // Remove slots no longer worn and abort any in-flight downloads for removed slots
    for (const slot of Array.from(this.desiredSpecs.keys())) {
      if (!nextSlots.has(slot)) {
        this.desiredSpecs.delete(slot);
        this.slotLoadTokens.set(slot, (this.slotLoadTokens.get(slot) ?? 0) + 1);
        this.slotAbortControllers.get(slot)?.abort();
        this.slotAbortControllers.delete(slot);
        this.unmountSlot(slot);
        removedAny = true;
      }
    }

    // Defer garment downloads/mounting until the avatar skeleton & rest pose are initialized
    if (!this.isAvatarSkeletonReady()) {
      return;
    }

    const nextSlotKey = Array.from(this.desiredSpecs.keys()).sort().join(',');
    const layerCompositionChanged = removedAny || prevSlotCount !== this.desiredSpecs.size || prevSlotKey !== nextSlotKey;

    this.updateAvatarCoverageMask();
    this.flushDesiredGarments(layerCompositionChanged);
  }

  private flushDesiredGarments(forceLayerRecalibration = false): void {
    if (this.isDisposed || !this.isAvatarSkeletonReady()) return;

    for (const spec of this.desiredSpecs.values()) {
      const existing = this.mountedGarments.get(spec.slot);
      if (existing && existing.garmentId === spec.garment.id) {
        const needsRebind =
          forceLayerRecalibration ||
          existing.size !== spec.size ||
          existing.shoeWidth !== spec.shoeWidth;
        existing.tintHex = spec.tintHex;
        existing.isDefaultVariant = spec.isDefaultVariant !== false;
        existing.size = spec.size;
        existing.shoeWidth = spec.shoeWidth;
        this.applyGarmentStyling(existing.handle, spec, needsRebind, existing.dyeUniforms);
      } else {
        void this.loadGarmentForSlot(spec);
      }
    }
  }

  private recalibrateMountedLayerStack(excludeSlot?: GarmentSlot): void {
    if (!this.isAvatarSkeletonReady() || !this.avatarSkeleton || !this.avatarRestPose) return;
    for (const [slot, mounted] of this.mountedGarments.entries()) {
      if (slot === excludeSlot) continue;
      if (slot === 'footwear' || slot === 'accessory') continue;
      const spec = this.desiredSpecs.get(slot);
      if (!spec) continue;
      try {
        bindGarmentToAvatarSkeleton(
          mounted.handle.scene,
          this.avatarSkeleton,
          this.avatarRestPose,
          this.buildBindingOptions(spec),
        );
      } catch {
        // Already validated on mount
      }
    }
  }

  private updateAvatarCoverageMask(): void {
    const activeSlots = new Set<GarmentSlot>();
    const wornTemplateIds = new Set<string>();
    for (const [slot, spec] of this.desiredSpecs.entries()) {
      activeSlots.add(slot);
      wornTemplateIds.add(spec.garment.id);
      const profile = resolveGarmentFitProfile(spec.garment);
      wornTemplateIds.add(profile.templateId);
    }

    const mask = computeAvatarCoverageMask(activeSlots, wornTemplateIds);
    this.lastCoverageMask = mask;
    this.avatarTuckUniforms.uZoneTuck.value.set(
      mask.tuckTorsoMeters,
      mask.tuckArmMeters,
      mask.tuckLegMeters,
      mask.tuckFootMeters,
    );
    this.avatarTuckUniforms.uZoneBounds.value.set(
      mask.torsoMinY,
      mask.torsoMaxY,
      mask.legMinY,
      mask.legMaxY,
    );
    this.avatarTuckUniforms.uFootMaxY.value = mask.footMaxY;
  }

  private applyAvatarBodyProportions(): void {
    const baseScale = this.activeAvatarDef?.defaultScale ?? 1.0;
    const mult = computeBodyProportionMultipliers(
      this.bodyMeasurements,
      this.activeAvatarDef?.heightCm ?? 174,
    );
    const sx = baseScale * THREE.MathUtils.lerp(1.0, (mult.torsoScaleXZ + mult.hipScaleXZ) * 0.5, 0.72);
    const sy = baseScale * mult.heightScale;
    const sz = baseScale * THREE.MathUtils.lerp(1.0, (mult.waistScaleXZ + mult.hipScaleXZ) * 0.5, 0.68);

    if (this.avatarHandle) {
      this.avatarHandle.scene.scale.set(sx, sy, sz);
    }
    for (const mounted of this.mountedGarments.values()) {
      mounted.handle.scene.scale.set(sx, sy, sz);
    }
    if (this.contactShadowMesh) {
      this.contactShadowMesh.scale.set(sx, 1, sz);
    }
  }

  private upgradeGarmentFabricMaterials(
    handle: ModelInstanceHandle,
    profile: GarmentFitProfile,
  ): {
    clothUniforms: ClothMotionUniforms | null;
    dyeUniforms: VariantDyeUniforms | null;
    extraDisposables: THREE.Material[];
  } {
    const extraDisposables: THREE.Material[] = [];
    const highFidelity = this.isHighFidelityShadingEnabled();
    const allowClothMotion = this.qualityProfile !== 'lite' && profile.clothMaxSwayM > 0;

    const clothUniforms: ClothMotionUniforms | null = allowClothMotion
      ? {
          uClothTime: { value: this.clothElapsedTime },
          uClothSpinVel: { value: 0 },
          uClothMotionAmp: { value: 0.35 },
          uClothAnchorY: { value: profile.clothAnchorY },
          uClothHemY: { value: profile.clothHemY },
          uClothMaxSwayM: { value: profile.clothMaxSwayM },
          uClothStiffness: { value: profile.clothStiffness },
        }
      : null;

    const dyeBaseLuma =
      profile.templateId === 'garment-obsidian-blazer' ||
      profile.templateId === 'garment-pleated-trousers'
        ? 0.24
        : profile.templateId === 'garment-shemma-overcoat'
          ? 0.72
          : 0.48;

    const dyeUniforms: VariantDyeUniforms | null =
      profile.fabricKind !== 'eyewear'
        ? {
            uDyeColor: { value: new THREE.Color(0xffffff) },
            uDyeStrength: { value: 0.0 },
            uDyeBaseLuma: { value: dyeBaseLuma },
          }
        : null;

    const primaryTintSet = new Set<THREE.Material>(handle.tintMaterials);
    const upgradedMap = new Map<THREE.Material, THREE.Material>();

    const upgradeOne = (src: THREE.Material): THREE.Material => {
      const existing = upgradedMap.get(src);
      if (existing) return existing;

      const isPrimaryTintMat = primaryTintSet.has(src);
      let target: THREE.Material = src;
      if (
        highFidelity &&
        profile.fabricKind !== 'eyewear' &&
        src instanceof THREE.MeshStandardMaterial &&
        !(src instanceof THREE.MeshPhysicalMaterial)
      ) {
        const phys = new THREE.MeshPhysicalMaterial({
          name: src.name,
          color: src.color.clone(),
          map: src.map,
          normalMap: src.normalMap,
          normalScale: src.normalScale.clone(),
          roughnessMap: src.roughnessMap,
          metalnessMap: src.metalnessMap,
          aoMap: src.aoMap,
          aoMapIntensity: src.aoMapIntensity,
          emissive: src.emissive.clone(),
          emissiveMap: src.emissiveMap,
          emissiveIntensity: src.emissiveIntensity,
          roughness: src.roughness,
          metalness: src.metalness,
          transparent: src.transparent,
          opacity: src.opacity,
          alphaTest: src.alphaTest,
          vertexColors: src.vertexColors,
          envMapIntensity: src.envMapIntensity,
          side: profile.doubleSided ? THREE.DoubleSide : src.side,
        });

        if (profile.fabricKind === 'wool') {
          phys.sheen = 0.42;
          phys.sheenRoughness = 0.78;
          phys.sheenColor = new THREE.Color(0xf2eadf);
          phys.roughness = Math.max(phys.roughness, 0.76);
        } else if (profile.fabricKind === 'linen') {
          phys.sheen = 0.28;
          phys.sheenRoughness = 0.84;
          phys.sheenColor = new THREE.Color(0xf6f1e8);
          phys.roughness = Math.max(phys.roughness, 0.72);
        } else if (profile.fabricKind === 'silk') {
          phys.sheen = 0.58;
          phys.sheenRoughness = 0.42;
          phys.sheenColor = new THREE.Color(0xfff7ec);
          phys.roughness = Math.min(phys.roughness, 0.46);
        } else if (profile.fabricKind === 'leather') {
          phys.clearcoat = 0.24;
          phys.clearcoatRoughness = 0.44;
          phys.roughness = THREE.MathUtils.clamp(phys.roughness, 0.34, 0.58);
        }

        const tintIdx = handle.tintMaterials.indexOf(src);
        if (tintIdx >= 0) {
          handle.tintMaterials[tintIdx] = phys;
        }
        if (src.name && handle.materialsByName.get(src.name) === src) {
          handle.materialsByName.set(src.name, phys);
        }

        extraDisposables.push(phys);
        target = phys;
      } else if (profile.doubleSided) {
        src.side = THREE.DoubleSide;
      }

      const matHasTexture = Boolean((target as THREE.MeshStandardMaterial).map);
      installGarmentSurfaceShader(
        target,
        clothUniforms,
        isPrimaryTintMat && matHasTexture ? dyeUniforms : null,
      );

      upgradedMap.set(src, target);
      return target;
    };

    handle.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(upgradeOne);
      } else {
        mesh.material = upgradeOne(mesh.material);
      }
    });

    return { clothUniforms, dyeUniforms, extraDisposables };
  }

  private async loadGarmentForSlot(spec: WornGarmentRenderSpec): Promise<void> {
    if (this.isDisposed || !this.isAvatarSkeletonReady()) {
      return;
    }

    const slot = spec.slot;
    const token = (this.slotLoadTokens.get(slot) ?? 0) + 1;
    this.slotLoadTokens.set(slot, token);
    this.slotAbortControllers.get(slot)?.abort();
    const controller = new AbortController();
    this.slotAbortControllers.set(slot, controller);

    const useLod = resolveQualitySettings(
      this.qualityProfile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    ).preferLodModels;
    const url =
      useLod && spec.garment.lodWearableModelUrl
        ? spec.garment.lodWearableModelUrl
        : spec.garment.wearableModelUrl;

    this.pendingSlotLoads++;
    this.emitTelemetry(true);

    try {
      const handle = await this.assetLoader.acquireModel(url, {
        preserveRigSpace: true,
        signal: controller.signal,
        renderer: this.renderer,
        isLod: useLod,
      });

      if (
        this.isDisposed ||
        this.slotLoadTokens.get(slot) !== token ||
        !this.isAvatarSkeletonReady() ||
        !this.avatarSkeleton ||
        !this.avatarRestPose
      ) {
        handle.release();
        return;
      }

      // Unmount previous garment in this slot
      this.unmountSlot(slot);

      const profile = resolveGarmentFitProfile(spec.garment);
      handle.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      // Strictly bind garment SkinnedMesh bones onto the live avatar skeleton (never mount unbound)
      try {
        bindGarmentToAvatarSkeleton(
          handle.scene,
          this.avatarSkeleton,
          this.avatarRestPose,
          this.buildBindingOptions(spec),
        );
      } catch (bindErr) {
        handle.release();
        this.callbacks.onAssetError?.(
          bindErr instanceof Error
            ? bindErr.message
            : `Could not bind ${spec.garment.name} to active avatar skeleton.`,
        );
        return;
      }

      const { clothUniforms, dyeUniforms, extraDisposables } = this.upgradeGarmentFabricMaterials(
        handle,
        profile,
      );

      this.applyGarmentStyling(handle, spec, false, dyeUniforms);
      this.turntableGroup.add(handle.scene);

      this.mountedGarments.set(slot, {
        garmentId: spec.garment.id,
        profile,
        handle,
        tintHex: spec.tintHex,
        isDefaultVariant: spec.isDefaultVariant !== false,
        size: spec.size,
        shoeWidth: spec.shoeWidth,
        clothUniforms,
        dyeUniforms,
        extraDisposables,
      });

      // Keep garment body proportions, base-body coverage mask, and stacked layer clearance in sync
      this.applyAvatarBodyProportions();
      this.updateAvatarCoverageMask();
      this.recalibrateMountedLayerStack(slot);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError' && !this.isDisposed) {
        this.callbacks.onAssetError?.(
          `Could not load wearable asset for ${spec.garment.name}.`,
        );
      }
    } finally {
      this.pendingSlotLoads = Math.max(0, this.pendingSlotLoads - 1);
      if (this.slotAbortControllers.get(slot) === controller) {
        this.slotAbortControllers.delete(slot);
      }
      this.emitTelemetry(true);
    }
  }

  private unmountSlot(slot: GarmentSlot): void {
    const mounted = this.mountedGarments.get(slot);
    if (!mounted) return;
    this.turntableGroup.remove(mounted.handle.scene);
    for (const extraMat of mounted.extraDisposables) {
      extraMat.dispose();
    }
    mounted.extraDisposables.length = 0;
    mounted.handle.release();
    this.mountedGarments.delete(slot);
  }

  private buildBindingOptions(spec?: WornGarmentRenderSpec): GarmentBindingOptions {
    let fitEase = 0.35;
    if (spec) {
      if (spec.slot === 'footwear') {
        fitEase = spec.shoeWidth === 'wide' ? 0.85 : spec.shoeWidth === 'narrow' ? 0.0 : 0.35;
      } else {
        const sizeRow = APPAREL_SIZE_CHART.find((row) => row.size === spec.size);
        fitEase = sizeRow ? sizeRow.fitEase : 0.35;
      }
    }
    const activeSlots = new Set<GarmentSlot>(this.desiredSpecs.keys());
    const profile = spec ? resolveGarmentFitProfile(spec.garment) : DEFAULT_GARMENT_FIT_PROFILE;
    return {
      avatarId: this.activeAvatarDef?.id,
      avatarBodyShape: this.activeAvatarDef?.bodyShape,
      garmentSlot: spec?.slot,
      fitEase,
      shoeWidth: spec?.shoeWidth,
      shoeSizeEu: spec?.slot === 'footwear' ? spec.size : undefined,
      bodyMeasurements: this.bodyMeasurements,
      activeSlots,
      sleeveLiftCorrectionRad: profile.sleeveLiftCorrectionRad,
    };
  }

  setBodyMeasurements(measurements: UserBodyMeasurements): void {
    this.bodyMeasurements = measurements;
    this.applyAvatarBodyProportions();
    if (!this.isAvatarSkeletonReady()) return;
    for (const [slot, mounted] of this.mountedGarments.entries()) {
      const spec = this.desiredSpecs.get(slot);
      if (spec) {
        this.applyGarmentStyling(mounted.handle, spec, true, mounted.dyeUniforms);
      }
    }
  }

  private applyGarmentStyling(
    handle: ModelInstanceHandle,
    spec: WornGarmentRenderSpec,
    recalibrateSkeleton = true,
    dyeUniforms: VariantDyeUniforms | null = null,
  ): void {
    const isDefault = spec.isDefaultVariant !== false;
    if (dyeUniforms) {
      if (isDefault) {
        dyeUniforms.uDyeStrength.value = 0.0;
        applyPhotorealisticVariantTint(handle.tintMaterials, spec.tintHex, true);
      } else {
        dyeUniforms.uDyeColor.value.set(spec.tintHex);
        dyeUniforms.uDyeStrength.value = 0.82;
        // Keep textured materials at #FFFFFF so luminance-preserving dye shader controls the exact swatch color
        for (const mat of handle.tintMaterials) {
          if (mat.map) {
            mat.color.setHex(0xffffff);
          } else {
            mat.color.set(spec.tintHex);
          }
          mat.needsUpdate = true;
        }
      }
    } else {
      applyPhotorealisticVariantTint(handle.tintMaterials, spec.tintHex, isDefault);
    }

    // 2. Apply visual proportion fit ease via morph targets (if present) or calibrated skeleton rebind
    const opts = this.buildBindingOptions(spec);
    let hasMorphTarget = false;
    handle.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
        const idx = mesh.morphTargetDictionary?.['size_ease'] ?? 0;
        if (idx >= 0 && idx < mesh.morphTargetInfluences.length) {
          mesh.morphTargetInfluences[idx] = opts.fitEase ?? 0.35;
          hasMorphTarget = true;
        }
      }
    });

    if (!hasMorphTarget && recalibrateSkeleton && this.avatarSkeleton && this.avatarRestPose) {
      try {
        bindGarmentToAvatarSkeleton(
          handle.scene,
          this.avatarSkeleton,
          this.avatarRestPose,
          opts,
        );
      } catch {
        // Already validated on initial mount
      }
    }
  }

  /**
   * Read-only diagnostic snapshot used by automated browser verification tests.
   */
  getDebugSnapshot(): {
    avatarId: string | null;
    avatarReady: boolean;
    avatarSkeletonReady: boolean;
    avatarBoneCount: number;
    loadingSlots: number;
    mountedSlots: string[];
    deferredSlots: string[];
    activePreset: TryOnViewPreset;
    activePose: TryOnPoseMode;
    coverageMask: AvatarCoverageMask;
    layerClearanceActive: boolean;
    clothMotionEnabled: boolean;
    turntableYawRad: number;
    autoRotate: boolean;
    soleInspectionActive: boolean;
    triangles: number;
    drawCalls: number;
    cameraPosition: [number, number, number];
  } {
    const deferredSlots = Array.from(this.desiredSpecs.keys())
      .filter((s) => !this.mountedGarments.has(s))
      .sort();
    const layerClearanceActive =
      this.desiredSpecs.has('outerwear') &&
      (this.desiredSpecs.has('top') ||
        this.desiredSpecs.has('dress') ||
        this.desiredSpecs.has('bottom'));
    return {
      avatarId: this.activeAvatarDef?.id ?? null,
      avatarReady: this.avatarHandle !== null,
      avatarSkeletonReady: this.isAvatarSkeletonReady(),
      avatarBoneCount: this.avatarSkeleton?.bones.length ?? 0,
      loadingSlots: this.pendingSlotLoads,
      mountedSlots: Array.from(this.mountedGarments.keys()).sort(),
      deferredSlots,
      activePreset: this.activePreset,
      activePose: this.activePose,
      coverageMask: this.lastCoverageMask,
      layerClearanceActive,
      clothMotionEnabled: this.isHighFidelityShadingEnabled(),
      turntableYawRad: Number(this.turntableGroup.rotation.y.toFixed(4)),
      autoRotate: this.autoRotate,
      soleInspectionActive: this.soleInspectionActive,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      cameraPosition: [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3)),
      ],
    };
  }

  setViewPreset(preset: TryOnViewPreset): void {
    const pose = TRYON_VIEW_PRESETS[preset];
    this.activePreset = preset;
    this.targetCamPos.set(...pose.cameraPos);
    this.targetLookAt.set(...pose.target);
    const soleChanged = this.soleInspectionActive !== pose.soleInspectionPose;
    this.soleInspectionActive = pose.soleInspectionPose;
    this.transitionActive = true;

    if (soleChanged) {
      this.applyEffectivePoseMode(0.35);
    }

    if (isFixedViewPreset(preset)) {
      this.autoRotate = false;
      this.targetTurntableYaw = pose.turntableYaw;
    } else {
      this.autoRotate = true;
      this.targetTurntableYaw = null;
    }
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    if (enabled) {
      this.targetTurntableYaw = null;
    }
  }

  zoomBy(scaleFactor: number): void {
    this.zoomOffset.copy(this.camera.position).sub(this.controls.target);
    const nextDist = THREE.MathUtils.clamp(
      this.zoomOffset.length() * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    this.zoomOffset.setLength(nextDist);
    this.targetCamPos.copy(this.controls.target).add(this.zoomOffset);
    this.targetLookAt.copy(this.controls.target);
    this.transitionActive = true;
  }

  resetView(footwearFocus = false): void {
    this.setViewPreset(footwearFocus ? 'shoeFront' : 'front');
  }

  setQualityProfile(profile: QualityProfile): void {
    if (this.qualityProfile === profile) return;
    this.qualityProfile = profile;
    const settings = resolveQualitySettings(
      profile,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
      window.innerWidth < 768,
    );
    this.renderer.setPixelRatio(settings.dpr);
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.keyLight.castShadow = settings.shadowsEnabled;
    this.handleResize();

    // Reload avatar first with reloadMountedGarments = true so garments re-mount cleanly
    // at the matching LOD tier strictly AFTER the new avatar skeleton is initialized.
    if (this.activeAvatarDef) {
      const def = this.activeAvatarDef;
      this.activeAvatarDef = null;
      void this.setAvatar(def, true);
    }
  }

  handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 360);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private ensureLoop(): void {
    if (this.isDisposed || this.rafId !== null) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private detectAvatarFacialMorphRig(avatarRoot: THREE.Object3D): AvatarFacialMorphRig | null {
    let found: AvatarFacialMorphRig | null = null;
    avatarRoot.traverse((obj) => {
      if (found) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
      const dict = mesh.morphTargetDictionary;
      const findIdx = (needle: string): number => {
        for (const [k, idx] of Object.entries(dict)) {
          if (k.toLowerCase().includes(needle)) return idx;
        }
        return -1;
      };
      const leftEyeCloseIdx = findIdx('leyeclose');
      const rightEyeCloseIdx = findIdx('reyeclose');
      if (leftEyeCloseIdx >= 0 || rightEyeCloseIdx >= 0) {
        found = {
          mesh,
          leftEyeCloseIdx,
          rightEyeCloseIdx,
          leftSmileIdx: findIdx('lsmileclose'),
          rightSmileIdx: findIdx('rsmileclose'),
          leftBrowUpIdx: findIdx('lbrowup'),
          rightBrowUpIdx: findIdx('rbrowup'),
        };
      }
    });
    return found;
  }

  private updateFacialExpressionLife(dt: number): void {
    const rig = this.facialMorphRig;
    if (!rig || !rig.mesh.morphTargetInfluences) return;
    const inf = rig.mesh.morphTargetInfluences;

    // Subtle poised studio expression (warm closed-lip micro-smile)
    const smileBase = this.activePose === 'neutral' ? 0.08 : 0.14 + Math.sin(this.clothElapsedTime * 0.65) * 0.03;
    if (rig.leftSmileIdx >= 0) inf[rig.leftSmileIdx] = smileBase;
    if (rig.rightSmileIdx >= 0) inf[rig.rightSmileIdx] = smileBase;

    const browBreath = this.activePose === 'neutral' ? 0 : Math.max(0, Math.sin(this.clothElapsedTime * 0.85)) * 0.04;
    if (rig.leftBrowUpIdx >= 0) inf[rig.leftBrowUpIdx] = browBreath;
    if (rig.rightBrowUpIdx >= 0) inf[rig.rightBrowUpIdx] = browBreath;

    // Natural autonomous periodic eye blink (fast 155ms asymmetric close/open every 3.0–5.4s)
    if (this.activePose === 'neutral') {
      if (rig.leftEyeCloseIdx >= 0) inf[rig.leftEyeCloseIdx] = 0;
      if (rig.rightEyeCloseIdx >= 0) inf[rig.rightEyeCloseIdx] = 0;
      return;
    }

    this.blinkTimer += dt;
    let blinkWeight = 0;
    const blinkDuration = 0.16;
    if (this.blinkTimer >= this.nextBlinkAt) {
      const localT = (this.blinkTimer - this.nextBlinkAt) / blinkDuration;
      if (localT >= 1.0) {
        this.blinkTimer = 0;
        // Deterministic pseudo-organic interval between 3.1s and 5.3s
        this.nextBlinkAt = 3.1 + ((Math.sin(this.clothElapsedTime * 12.9898) * 0.5 + 0.5) * 2.2);
      } else if (localT < 0.42) {
        blinkWeight = localT / 0.42;
      } else {
        blinkWeight = 1.0 - (localT - 0.42) / 0.58;
      }
      blinkWeight = blinkWeight * blinkWeight * (3 - 2 * blinkWeight);
    }

    if (rig.leftEyeCloseIdx >= 0) inf[rig.leftEyeCloseIdx] = blinkWeight;
    if (rig.rightEyeCloseIdx >= 0) inf[rig.rightEyeCloseIdx] = blinkWeight;
  }

  private applySoleInspectionPose(blend: number): void {
    if (!this.avatarSkeleton) return;
    if (blend <= 0.002) {
      if (this.contactShadowMesh) {
        this.contactShadowMesh.position.x = 0;
      }
      return;
    }

    const hips = this.avatarSkeleton.bones.find((b) => b.name === 'Hips');
    const rightUpLeg = this.avatarSkeleton.bones.find((b) => b.name === 'RightUpLeg');
    const rightLeg = this.avatarSkeleton.bones.find(
      (b) => b.name === 'RightLeg' || b.name === 'RightLowerLeg',
    );
    const rightFoot = this.avatarSkeleton.bones.find((b) => b.name === 'RightFoot');

    if (this.avatarRestPose) {
      if (hips) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(hips.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(hips.name);
        if (restLocal && parentWorld) {
          hips.quaternion.copy(
            computeWorldAxisLocalQuaternion(
              restLocal,
              parentWorld,
              this.worldAxisZ,
              -0.035 * blend,
            ),
          );
        }
      }
      if (rightUpLeg) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(rightUpLeg.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(rightUpLeg.name);
        if (restLocal && parentWorld) {
          rightUpLeg.quaternion.copy(
            computeWorldAxisLocalQuaternion(
              restLocal,
              parentWorld,
              this.worldAxisX,
              -0.16 * blend,
            ),
          );
        }
      }
      if (rightLeg) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(rightLeg.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(rightLeg.name);
        if (restLocal && parentWorld) {
          rightLeg.quaternion.copy(
            computeWorldAxisLocalQuaternion(
              restLocal,
              parentWorld,
              this.worldAxisX,
              1.05 * blend,
            ),
          );
        }
      }
      if (rightFoot) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(rightFoot.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(rightFoot.name);
        if (restLocal && parentWorld) {
          rightFoot.quaternion.copy(
            computeWorldAxisLocalQuaternion(
              restLocal,
              parentWorld,
              this.worldAxisX,
              0.24 * blend,
            ),
          );
        }
      }
    } else {
      if (rightLeg) rightLeg.rotation.x = 0.96 * blend;
      if (rightFoot) rightFoot.rotation.x = 0.28 * blend;
    }

    if (this.contactShadowMesh) {
      this.contactShadowMesh.position.x = 0.045 * blend;
    }
  }

  private readonly tick = (nowMs = performance.now()): void => {
    this.rafId = null;
    if (this.isDisposed) return;
    if (this.isTabHidden || !this.isInViewport || this.contextLost) return;

    // Frame-pace software WebGL (~20fps) to keep main thread responsive on low-end / software GPUs
    if (this.isSoftwareGl && this.lastRenderAtMs > 0 && nowMs - this.lastRenderAtMs < 48) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastRenderAtMs = nowMs;

    const dt = Math.min(this.clock.getDelta(), 0.05);

    // 1. Update skeletal studio pose animation & autonomous facial life (blinking/micro-smile)
    if (this.avatarMixer) {
      this.avatarMixer.update(dt);
    }
    this.updateFacialExpressionLife(dt);

    // 2. Smoothly blend Footwear Sole Inspection pose on Hips + RightUpLeg + RightLeg + RightFoot
    const soleTarget = this.soleInspectionActive ? 1 : 0;
    this.solePoseBlend = THREE.MathUtils.lerp(
      this.solePoseBlend,
      soleTarget,
      1 - Math.exp(-7 * dt),
    );
    this.applySoleInspectionPose(this.solePoseBlend);

    // 3. Unified turntable rotation (avatar + all worn garments rotate together as one unit)
    if (this.targetTurntableYaw !== null && !this.userDragging) {
      const diff = Math.atan2(
        Math.sin(this.targetTurntableYaw - this.turntableGroup.rotation.y),
        Math.cos(this.targetTurntableYaw - this.turntableGroup.rotation.y),
      );
      this.turntableGroup.rotation.y += diff * (1 - Math.exp(-8 * dt));
      if (Math.abs(diff) < 0.005) {
        this.turntableGroup.rotation.y = this.targetTurntableYaw;
        this.targetTurntableYaw = null;
      }
    } else if (this.autoRotate && !this.userDragging && !this.soleInspectionActive) {
      this.turntableGroup.rotation.y += dt * 0.38;
    }

    // 4. Update lightweight GPU secondary cloth motion uniforms
    if (dt > 0.0001) {
      this.clothElapsedTime += dt;
      const rawYawDelta = Math.atan2(
        Math.sin(this.turntableGroup.rotation.y - this.prevTurntableYaw),
        Math.cos(this.turntableGroup.rotation.y - this.prevTurntableYaw),
      );
      const instSpinVel = THREE.MathUtils.clamp(rawYawDelta / dt, -3.5, 3.5);
      this.smoothedSpinVelocity = THREE.MathUtils.lerp(
        this.smoothedSpinVelocity,
        instSpinVel,
        1 - Math.exp(-8 * dt),
      );
      this.prevTurntableYaw = this.turntableGroup.rotation.y;

      const motionAmp =
        this.soleInspectionActive || this.activePose === 'neutral'
          ? 0.0
          : this.activePose === 'walk'
            ? 1.0
            : this.activePose === 'turn'
              ? 0.72
              : 0.32;

      for (const mounted of this.mountedGarments.values()) {
        if (!mounted.clothUniforms) continue;
        mounted.clothUniforms.uClothTime.value = this.clothElapsedTime;
        mounted.clothUniforms.uClothSpinVel.value = this.smoothedSpinVelocity;
        mounted.clothUniforms.uClothMotionAmp.value = motionAmp;
      }
    }

    // 5. Smooth camera transition
    if (this.transitionActive && !this.userDragging) {
      const alpha = 1 - Math.exp(-7.5 * dt);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.008 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.008
      ) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookAt);
        this.transitionActive = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.emitTelemetry(false);

    this.rafId = requestAnimationFrame(this.tick);
  };

  private emitTelemetry(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryAt < 900) return;
    this.lastTelemetryAt = now;
    this.callbacks.onTelemetry?.({
      avatarReady: this.avatarHandle !== null,
      loadingSlots: this.pendingSlotLoads,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      webglContextLost: this.contextLost,
    });
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.avatarAbortController?.abort();
    this.avatarAbortController = null;
    for (const ctrl of this.slotAbortControllers.values()) {
      ctrl.abort();
    }
    this.slotAbortControllers.clear();

    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();

    if (this.avatarMixer) {
      this.avatarMixer.stopAllAction();
      this.avatarMixer = null;
    }
    this.poseActions.clear();
    this.currentPoseAction = null;

    for (const slot of Array.from(this.mountedGarments.keys())) {
      this.unmountSlot(slot);
    }

    if (this.avatarHandle) {
      this.turntableGroup.remove(this.avatarHandle.scene);
      this.avatarHandle.release();
      this.avatarHandle = null;
    }

    this.studioGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });

    this.contactShadowTexture?.dispose();
    this.contactShadowTexture = null;
    this.contactShadowMesh = null;

    this.envRT?.dispose();
    this.envRT = null;
    this.controls.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
