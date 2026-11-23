import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  APPAREL_SIZE_CHART,
  AvatarBodyShape,
  AvatarDefinition,
  CANONICAL_BONE_NAMES,
  GarmentSlot,
  ShoeWidth,
  TryOnViewPreset,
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

const FOOT_FLOOR_LOCKED_BONES = new Set([
  'LeftFoot',
  'RightFoot',
  'LeftToeBase',
  'RightToeBase',
]);

const TORSO_BONES = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']);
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
  avatarBodyShape?: AvatarBodyShape;
  garmentSlot?: GarmentSlot;
  /** Visual proportion ease (0..1) applied smoothly to torso/hip fullness or shoe width */
  fitEase?: number;
  shoeWidth?: ShoeWidth;
}

interface StoredOriginalGarmentRestPose {
  boneNames: string[];
  restPositions: THREE.Vector3[];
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
  const restPositions = skel.boneInverses.map((inv) => {
    const restMat = inv.clone().invert();
    return new THREE.Vector3().setFromMatrixPosition(restMat);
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
    originalInverses,
    requiredBoneIndices,
    parentNames,
  };
  skinned.userData['gebeyaOriginalRestPose'] = snapshot;
  return snapshot;
}

function computeRegionalFitScale(
  boneName: string,
  avatarRestPose: AvatarRestPoseSnapshot,
  options?: GarmentBindingOptions,
): { sx: number; sy: number; sz: number; offsetZ: number } {
  const slot = options?.garmentSlot;
  const bodyShape = options?.avatarBodyShape ?? 'athletic';
  const fitEase = options?.fitEase ?? 0.35;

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
  const easeDelta = (fitEase - 0.35) * 0.085;

  if (slot === 'footwear' || FOOT_FLOOR_LOCKED_BONES.has(boneName)) {
    const widthFactor =
      options?.shoeWidth === 'wide'
        ? 1.07
        : options?.shoeWidth === 'narrow'
          ? 0.94
          : 1.0;
    return { sx: widthFactor, sy: 1.0, sz: 1.0, offsetZ: 0 };
  }

  if (slot === 'accessory' || boneName === 'Head') {
    return { sx: 1.0, sy: 1.0, sz: 1.0, offsetZ: 0 };
  }

  if (TORSO_BONES.has(boneName)) {
    const isUpperTorso = boneName === 'Spine2' || boneName === 'Spine1' || boneName === 'Neck';
    const isHips = boneName === 'Hips';
    const baseX = isUpperTorso
      ? THREE.MathUtils.lerp(1.0, shoulderRatio, 0.72) * shapeRadialBoost
      : isHips && bodyShape === 'curvy'
        ? 1.08
        : shapeRadialBoost;
    const baseZ = (isHips && bodyShape === 'curvy' ? 1.08 : shapeRadialBoost) * 1.02;
    return {
      sx: THREE.MathUtils.clamp(baseX + easeDelta, 0.92, 1.24),
      sy: 1.0,
      sz: THREE.MathUtils.clamp(baseZ + easeDelta, 0.92, 1.24),
      offsetZ: 0,
    };
  }

  if (ARM_BONES.has(boneName)) {
    const armRadial = THREE.MathUtils.clamp(shapeRadialBoost + easeDelta * 0.6, 0.94, 1.18);
    return { sx: 1.0, sy: armRadial, sz: armRadial, offsetZ: 0 };
  }

  if (LEG_BONES.has(boneName)) {
    const legRadial = THREE.MathUtils.clamp(
      (bodyShape === 'curvy' ? 1.05 : shapeRadialBoost) + easeDelta * 0.65,
      0.94,
      1.18,
    );
    return { sx: legRadial, sy: 1.0, sz: legRadial, offsetZ: 0 };
  }

  return { sx: 1.0, sy: 1.0, sz: 1.0, offsetZ: 0 };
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

/**
 * Generates a smooth, realistic relaxed runway A-pose & breathing AnimationClip
 * calibrated directly to the VALID avatar's exact rest-pose bone axes.
 * Transforms raw VALID T-pose avatars into a natural studio fashion stance.
 */
export function buildValidRunwayIdleClip(
  restPose: AvatarRestPoseSnapshot,
): THREE.AnimationClip | null {
  const tracks: THREE.KeyframeTrack[] = [];
  const times = [0, 2.25, 4.5];

  const pushQuatTrack = (
    boneName: string,
    axisA: THREE.Vector3,
    angleA: number,
    axisB?: THREE.Vector3,
    angleB?: number,
    breatheAxis?: THREE.Vector3,
    breatheAmp = 0,
  ) => {
    const restLocal = restPose.boneLocalQuaternions.get(boneName);
    const parentWorld = restPose.boneParentWorldQuaternions.get(boneName);
    if (!restLocal || !parentWorld) return;

    const baseQuat = computeWorldAxisLocalQuaternion(restLocal, parentWorld, axisA, angleA);
    let posedQuat = baseQuat;
    if (axisB && angleB) {
      const qWorldB = new THREE.Quaternion().setFromAxisAngle(
        axisB.clone().normalize(),
        angleB,
      );
      const qLocalB = parentWorld
        .clone()
        .invert()
        .multiply(qWorldB)
        .multiply(parentWorld);
      posedQuat = qLocalB.multiply(baseQuat.clone()).normalize();
    }

    let midQuat = posedQuat;
    if (breatheAxis && breatheAmp !== 0) {
      const qWorldBr = new THREE.Quaternion().setFromAxisAngle(
        breatheAxis.clone().normalize(),
        breatheAmp,
      );
      const qLocalBr = parentWorld
        .clone()
        .invert()
        .multiply(qWorldBr)
        .multiply(parentWorld);
      midQuat = qLocalBr.multiply(posedQuat.clone()).normalize();
    }

    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${boneName}.quaternion`,
        times,
        [
          posedQuat.x,
          posedQuat.y,
          posedQuat.z,
          posedQuat.w,
          midQuat.x,
          midQuat.y,
          midQuat.z,
          midQuat.w,
          posedQuat.x,
          posedQuat.y,
          posedQuat.z,
          posedQuat.w,
        ],
      ),
    );
  };

  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  // Relaxed runway A-pose: lower arms ~64° from horizontal T-pose with subtle breathing sway
  pushQuatTrack('LeftShoulder', axisZ, -0.08, undefined, 0, axisZ, -0.012);
  pushQuatTrack('RightShoulder', axisZ, 0.08, undefined, 0, axisZ, 0.012);
  pushQuatTrack('LeftArm', axisZ, -1.12, axisY, 0.06, axisZ, -0.018);
  pushQuatTrack('RightArm', axisZ, 1.12, axisY, -0.06, axisZ, 0.018);

  // Soft natural elbow bend so hands hang gracefully near outer thighs
  pushQuatTrack('LeftForeArm', axisX, -0.14, axisZ, 0.08, axisX, -0.015);
  pushQuatTrack('RightForeArm', axisX, -0.14, axisZ, -0.08, axisX, -0.015);

  // Gentle studio chest breathing & poised head micro-motion
  pushQuatTrack('Spine1', axisX, 0.0, undefined, 0, axisX, -0.014);
  pushQuatTrack('Spine2', axisX, -0.015, undefined, 0, axisX, -0.018);
  pushQuatTrack('Head', axisX, 0.02, undefined, 0, axisX, 0.014);

  if (tracks.length === 0) return null;
  return new THREE.AnimationClip('valid_runway_idle', 4.5, tracks);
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
 * - Applies per-avatar anatomical shoulder/body-shape clearance & visual fit ease while
 *   keeping footwear soles locked flush on y = 0.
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
        const { sx, sy, sz, offsetZ } = computeRegionalFitScale(
          targetBoneName,
          avatarRestPose,
          options,
        );

        const isFloorLocked = FOOT_FLOOR_LOCKED_BONES.has(targetBoneName);
        const anchorGarmentY = isFloorLocked ? 0 : garmentRestPos.y;
        const anchorAvatarY = isFloorLocked ? 0 : avatarRestPos.y;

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
        const alignMat = tToAvatar.multiply(scaleMat).multiply(tToOrigin);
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

export interface WornGarmentRenderSpec {
  slot: GarmentSlot;
  garment: WearableGarment;
  tintHex: string;
  size: string;
  shoeWidth?: ShoeWidth;
}

interface MountedGarment {
  garmentId: string;
  handle: ModelInstanceHandle;
  tintHex: string;
  size: string;
  shoeWidth?: ShoeWidth;
}

/**
 * Interactive 3D Virtual Fashion Studio Engine.
 * Renders a realistic VALID rigged digital human standing on a honed limestone runway turntable
 * with real-time garment, eyewear & dual-foot footwear skeletal binding, relaxed A-pose breathing,
 * unified 360° turntable rotation, Footwear Sole Inspection pose, and full GPU disposal.
 */
export class TryOnStudioEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly envRT: THREE.WebGLRenderTarget;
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
  private autoRotate = true;
  private soleInspectionActive = false;
  private solePoseBlend = 0;

  // Avatar state & race-condition protection
  private activeAvatarDef: AvatarDefinition | null = null;
  private avatarHandle: ModelInstanceHandle | null = null;
  private avatarSkeleton: THREE.Skeleton | null = null;
  private avatarRestPose: AvatarRestPoseSnapshot | null = null;
  private avatarMixer: THREE.AnimationMixer | null = null;
  private avatarLoadToken = 0;
  private avatarAbortController: AbortController | null = null;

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

  // Reusable scratch objects to keep render loop allocation-free
  private readonly worldAxisX = new THREE.Vector3(1, 0, 0);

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

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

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
    this.keyLight.shadow.bias = -0.0005;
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
   * captures its exact rest T-pose skeleton, activates a relaxed runway A-pose breathing clip,
   * and automatically rebinds all currently worn garments & footwear onto the new avatar's skeleton.
   */
  async setAvatar(avatar: AvatarDefinition): Promise<void> {
    if (this.isDisposed) return;
    if (this.activeAvatarDef?.id === avatar.id && this.avatarHandle) return;

    this.activeAvatarDef = avatar;
    const token = ++this.avatarLoadToken;
    this.avatarAbortController?.abort();
    const controller = new AbortController();
    this.avatarAbortController = controller;

    const preferLod =
      resolveQualitySettings(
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

      // Select primary canonical humanoid skeleton robustly across multi-mesh avatars
      this.avatarSkeleton = selectPrimaryAvatarSkeleton(handle.skeletons);

      // Capture exact rest T-pose BEFORE starting the runway A-pose animation
      this.avatarRestPose = this.avatarSkeleton
        ? captureAvatarRestPose(handle.scene, this.avatarSkeleton)
        : null;

      // Start gentle relaxed runway A-pose & breathing animation clip
      this.avatarMixer = new THREE.AnimationMixer(handle.scene);
      if (handle.animations.length > 0) {
        const idleClip =
          handle.animations.find((c) => c.name === 'idle_runway') ??
          handle.animations[0];
        this.avatarMixer.clipAction(idleClip).play();
      } else if (this.avatarRestPose) {
        const runwayClip = buildValidRunwayIdleClip(this.avatarRestPose);
        if (runwayClip) {
          const action = this.avatarMixer.clipAction(runwayClip);
          action.play();
          // Evaluate frame 0 immediately so avatar opens in natural A-pose (never flashes T-pose)
          this.avatarMixer.update(0);
        }
      }

      // Strictly rebind every already-mounted garment onto the new avatar's skeleton & proportions
      for (const [slot, mounted] of Array.from(this.mountedGarments.entries())) {
        mounted.handle.scene.scale.setScalar(avatar.defaultScale);
        const spec = this.desiredSpecs.get(slot);
        if (this.avatarSkeleton) {
          try {
            bindGarmentToAvatarSkeleton(
              mounted.handle.scene,
              this.avatarSkeleton,
              this.avatarRestPose ?? undefined,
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
        }
        if (spec) {
          this.applyGarmentStyling(mounted.handle, spec, false);
        }
      }

      this.emitTelemetry(true);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (token === this.avatarLoadToken && !this.isDisposed) {
        this.callbacks.onAssetError?.(
          `Could not load avatar model ${avatar.name}.`,
        );
      }
    }
  }

  /**
   * Synchronizes the complete set of worn garments on the avatar.
   * Reuses already-mounted garments when only color/size changed; loads new GLBs with
   * per-slot request tokens & AbortController cancellation when garments are swapped.
   */
  syncOutfit(specs: readonly WornGarmentRenderSpec[]): void {
    if (this.isDisposed) return;

    const nextSlots = new Set<GarmentSlot>();
    for (const spec of specs) {
      nextSlots.add(spec.slot);
      this.desiredSpecs.set(spec.slot, spec);
    }

    // Remove slots no longer worn and abort any in-flight downloads for removed slots
    for (const slot of Array.from(this.desiredSpecs.keys())) {
      if (!nextSlots.has(slot)) {
        this.desiredSpecs.delete(slot);
        this.slotLoadTokens.set(slot, (this.slotLoadTokens.get(slot) ?? 0) + 1);
        this.slotAbortControllers.get(slot)?.abort();
        this.slotAbortControllers.delete(slot);
        this.unmountSlot(slot);
      }
    }

    // Mount or update each active slot
    for (const spec of specs) {
      const existing = this.mountedGarments.get(spec.slot);
      if (existing && existing.garmentId === spec.garment.id) {
        existing.tintHex = spec.tintHex;
        existing.size = spec.size;
        existing.shoeWidth = spec.shoeWidth;
        this.applyGarmentStyling(existing.handle, spec);
      } else {
        void this.loadGarmentForSlot(spec);
      }
    }
  }

  private async loadGarmentForSlot(spec: WornGarmentRenderSpec): Promise<void> {
    const slot = spec.slot;
    const token = (this.slotLoadTokens.get(slot) ?? 0) + 1;
    this.slotLoadTokens.set(slot, token);
    this.slotAbortControllers.get(slot)?.abort();
    const controller = new AbortController();
    this.slotAbortControllers.set(slot, controller);

    const useLod =
      resolveQualitySettings(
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

      if (this.isDisposed || this.slotLoadTokens.get(slot) !== token) {
        handle.release();
        return;
      }

      // Unmount previous garment in this slot
      this.unmountSlot(slot);

      const scale = this.activeAvatarDef?.defaultScale ?? 1.0;
      handle.scene.scale.setScalar(scale);
      handle.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
        }
      });

      // Strictly bind garment SkinnedMesh bones onto the live avatar skeleton
      if (this.avatarSkeleton) {
        try {
          bindGarmentToAvatarSkeleton(
            handle.scene,
            this.avatarSkeleton,
            this.avatarRestPose ?? undefined,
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
      }

      this.applyGarmentStyling(handle, spec, false);
      this.turntableGroup.add(handle.scene);

      this.mountedGarments.set(slot, {
        garmentId: spec.garment.id,
        handle,
        tintHex: spec.tintHex,
        size: spec.size,
        shoeWidth: spec.shoeWidth,
      });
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
    return {
      avatarBodyShape: this.activeAvatarDef?.bodyShape,
      garmentSlot: spec?.slot,
      fitEase,
      shoeWidth: spec?.shoeWidth,
    };
  }

  private applyGarmentStyling(
    handle: ModelInstanceHandle,
    spec: WornGarmentRenderSpec,
    recalibrateSkeleton = true,
  ): void {
    // 1. Apply variant color to primary_tint materials while preserving rich real-world PBR textures
    applyPhotorealisticVariantTint(handle.tintMaterials, spec.tintHex, false);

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
    avatarBoneCount: number;
    loadingSlots: number;
    mountedSlots: string[];
    turntableYawRad: number;
    autoRotate: boolean;
    soleInspectionActive: boolean;
    triangles: number;
    drawCalls: number;
    cameraPosition: [number, number, number];
  } {
    return {
      avatarId: this.activeAvatarDef?.id ?? null,
      avatarReady: this.avatarHandle !== null,
      avatarBoneCount: this.avatarSkeleton?.bones.length ?? 0,
      loadingSlots: this.pendingSlotLoads,
      mountedSlots: Array.from(this.mountedGarments.keys()).sort(),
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
    this.targetCamPos.set(...pose.cameraPos);
    this.targetLookAt.set(...pose.target);
    this.targetTurntableYaw = pose.turntableYaw;
    this.soleInspectionActive = pose.soleInspectionPose;
    this.transitionActive = true;
    if (preset === 'threeSixty') {
      this.autoRotate = true;
      this.targetTurntableYaw = null;
    } else if (preset === 'shoeSole') {
      this.autoRotate = false;
    }
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    if (enabled) {
      this.targetTurntableYaw = null;
    }
  }

  zoomBy(scaleFactor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextDist = THREE.MathUtils.clamp(
      offset.length() * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    offset.setLength(nextDist);
    this.targetCamPos.copy(this.controls.target).add(offset);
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

    // Reload avatar & wearables at matching LOD tier when toggling Lite vs Balanced/High
    if (this.activeAvatarDef) {
      const def = this.activeAvatarDef;
      this.activeAvatarDef = null;
      void this.setAvatar(def);
    }
    for (const spec of this.desiredSpecs.values()) {
      void this.loadGarmentForSlot(spec);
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

  private applySoleInspectionPose(blend: number): void {
    if (!this.avatarSkeleton) return;
    const rightLeg = this.avatarSkeleton.bones.find(
      (b) => b.name === 'RightLeg' || b.name === 'RightLowerLeg',
    );
    const rightFoot = this.avatarSkeleton.bones.find((b) => b.name === 'RightFoot');

    if (this.avatarRestPose) {
      if (rightLeg) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(rightLeg.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(rightLeg.name);
        if (restLocal && parentWorld) {
          if (blend > 0.002) {
            rightLeg.quaternion.copy(
              computeWorldAxisLocalQuaternion(
                restLocal,
                parentWorld,
                this.worldAxisX,
                0.76 * blend,
              ),
            );
          } else {
            rightLeg.quaternion.copy(restLocal);
          }
        }
      }
      if (rightFoot) {
        const restLocal = this.avatarRestPose.boneLocalQuaternions.get(rightFoot.name);
        const parentWorld = this.avatarRestPose.boneParentWorldQuaternions.get(rightFoot.name);
        if (restLocal && parentWorld) {
          if (blend > 0.002) {
            rightFoot.quaternion.copy(
              computeWorldAxisLocalQuaternion(
                restLocal,
                parentWorld,
                this.worldAxisX,
                0.32 * blend,
              ),
            );
          } else {
            rightFoot.quaternion.copy(restLocal);
          }
        }
      }
    } else {
      if (rightLeg) rightLeg.rotation.x = blend > 0.002 ? 0.72 * blend : 0;
      if (rightFoot) rightFoot.rotation.x = blend > 0.002 ? 0.35 * blend : 0;
    }
  }

  private readonly tick = (): void => {
    this.rafId = null;
    if (this.isDisposed) return;
    if (this.isTabHidden || !this.isInViewport || this.contextLost) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);

    // 1. Update skeletal idle animation (relaxed runway A-pose + gentle breathing)
    if (this.avatarMixer) {
      this.avatarMixer.update(dt);
    }

    // 2. Smoothly blend Footwear Sole Inspection pose on RightLeg + RightFoot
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

    // 4. Smooth camera transition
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

    this.envRT.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
