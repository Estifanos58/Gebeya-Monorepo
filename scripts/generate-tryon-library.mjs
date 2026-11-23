import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Node 20 FileReader shim for GLTFExporter binary mode
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    result = null;
    onloadend = null;
    onload = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
  };
}

const ROOT_DIR = process.cwd();
const AVATAR_DIR = path.join(ROOT_DIR, 'public/assets/tryon/avatars');
const GARMENT_DIR = path.join(ROOT_DIR, 'public/assets/tryon/garments');
const THUMB_DIR = path.join(ROOT_DIR, 'public/assets/tryon/thumbnails');
const REGISTER_PATH = path.join(ROOT_DIR, 'public/assets/tryon/tryon-register.json');

mkdirSync(AVATAR_DIR, { recursive: true });
mkdirSync(GARMENT_DIR, { recursive: true });
mkdirSync(THUMB_DIR, { recursive: true });

const SKELETON_ID = 'gebeya-humanoid-v1';
const RIG_VERSION = '1.0.0';

/**
 * Canonical 20-bone humanoid rig (gebeya-humanoid-v1).
 * Standing grounded at y = 0, facing +Z, natural runway A-pose.
 */
const BONE_SPEC = [
  { name: 'Root', parent: -1, pos: [0, 0, 0] },
  { name: 'Hips', parent: 0, pos: [0, 0.96, 0] },
  { name: 'Spine', parent: 1, pos: [0, 0.16, 0] },
  { name: 'Chest', parent: 2, pos: [0, 0.22, 0] },
  { name: 'Neck', parent: 3, pos: [0, 0.16, 0] },
  { name: 'Head', parent: 4, pos: [0, 0.1, 0] },
  { name: 'LeftShoulder', parent: 3, pos: [0.1, 0.1, 0] },
  { name: 'LeftUpperArm', parent: 6, pos: [0.09, -0.02, 0] },
  { name: 'LeftLowerArm', parent: 7, pos: [0.05, -0.27, 0] },
  { name: 'LeftHand', parent: 8, pos: [0.03, -0.24, 0] },
  { name: 'RightShoulder', parent: 3, pos: [-0.1, 0.1, 0] },
  { name: 'RightUpperArm', parent: 10, pos: [-0.09, -0.02, 0] },
  { name: 'RightLowerArm', parent: 11, pos: [-0.05, -0.27, 0] },
  { name: 'RightHand', parent: 12, pos: [-0.03, -0.24, 0] },
  { name: 'LeftUpperLeg', parent: 1, pos: [0.1, -0.04, 0] },
  { name: 'LeftLowerLeg', parent: 14, pos: [0.0, -0.43, 0] },
  { name: 'LeftFoot', parent: 15, pos: [0.0, -0.41, 0.02] },
  { name: 'RightUpperLeg', parent: 1, pos: [-0.1, -0.04, 0] },
  { name: 'RightLowerLeg', parent: 17, pos: [0.0, -0.43, 0] },
  { name: 'RightFoot', parent: 18, pos: [0.0, -0.41, 0.02] },
];

const BONE_INDEX = Object.fromEntries(BONE_SPEC.map((b, i) => [b.name, i]));

function createCanonicalSkeleton() {
  const bones = BONE_SPEC.map((spec) => {
    const bone = new THREE.Bone();
    bone.name = spec.name;
    bone.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    return bone;
  });
  BONE_SPEC.forEach((spec, idx) => {
    if (spec.parent >= 0) {
      bones[spec.parent].add(bones[idx]);
    }
  });
  bones[0].updateMatrixWorld(true);
  const worldPositions = bones.map((b) => {
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    return v;
  });
  const skeleton = new THREE.Skeleton(bones);
  return { rootBone: bones[0], bones, skeleton, worldPositions };
}

/**
 * Bone segments for smooth anatomical automatic skin weighting.
 */
const BONE_SEGMENTS = [
  { bone: BONE_INDEX.Hips, a: [0, 0.88, 0], b: [0, 1.04, 0] },
  { bone: BONE_INDEX.Spine, a: [0, 1.04, 0], b: [0, 1.24, 0] },
  { bone: BONE_INDEX.Chest, a: [0, 1.24, 0], b: [0, 1.48, 0] },
  { bone: BONE_INDEX.Neck, a: [0, 1.48, 0], b: [0, 1.58, 0] },
  { bone: BONE_INDEX.Head, a: [0, 1.58, 0], b: [0, 1.76, 0] },
  { bone: BONE_INDEX.LeftShoulder, a: [0.08, 1.42, 0], b: [0.19, 1.42, 0] },
  { bone: BONE_INDEX.LeftUpperArm, a: [0.19, 1.42, 0], b: [0.24, 1.15, 0] },
  { bone: BONE_INDEX.LeftLowerArm, a: [0.24, 1.15, 0], b: [0.27, 0.91, 0] },
  { bone: BONE_INDEX.LeftHand, a: [0.27, 0.91, 0], b: [0.29, 0.78, 0] },
  { bone: BONE_INDEX.RightShoulder, a: [-0.08, 1.42, 0], b: [-0.19, 1.42, 0] },
  { bone: BONE_INDEX.RightUpperArm, a: [-0.19, 1.42, 0], b: [-0.24, 1.15, 0] },
  { bone: BONE_INDEX.RightLowerArm, a: [-0.24, 1.15, 0], b: [-0.27, 0.91, 0] },
  { bone: BONE_INDEX.RightHand, a: [-0.27, 0.91, 0], b: [-0.29, 0.78, 0] },
  { bone: BONE_INDEX.LeftUpperLeg, a: [0.1, 0.92, 0], b: [0.1, 0.49, 0] },
  { bone: BONE_INDEX.LeftLowerLeg, a: [0.1, 0.49, 0], b: [0.1, 0.08, 0.01] },
  { bone: BONE_INDEX.LeftFoot, a: [0.1, 0.06, -0.04], b: [0.1, 0.04, 0.16] },
  { bone: BONE_INDEX.RightUpperLeg, a: [-0.1, 0.92, 0], b: [-0.1, 0.49, 0] },
  { bone: BONE_INDEX.RightLowerLeg, a: [-0.1, 0.49, 0], b: [-0.1, 0.08, 0.01] },
  { bone: BONE_INDEX.RightFoot, a: [-0.1, 0.06, -0.04], b: [-0.1, 0.04, 0.16] },
];

function pointToSegmentDistSq(px, py, pz, a, b) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const apx = px - a[0];
  const apy = py - a[1];
  const apz = pz - a[2];
  const lenSq = abx * abx + aby * aby + abz * abz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq)) : 0;
  const cx = a[0] + t * abx;
  const cy = a[1] + t * aby;
  const cz = a[2] + t * abz;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Assigns normalized 4-bone skinIndex and skinWeight attributes to a geometry.
 * Optionally restricts vertices to a subset of allowed bones (e.g. footwear -> LeftFoot/RightFoot, eyewear -> Head).
 */
function applySkinWeights(geometry, allowedBones = null, fixedBone = null) {
  const pos = geometry.attributes.position;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  if (fixedBone !== null) {
    for (let i = 0; i < count; i++) {
      skinIndices[i * 4] = fixedBone;
      skinWeights[i * 4] = 1.0;
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    return geometry;
  }

  const candidateSegments = allowedBones
    ? BONE_SEGMENTS.filter((seg) => allowedBones.includes(seg.bone))
    : BONE_SEGMENTS;

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);

    const scored = [];
    for (const seg of candidateSegments) {
      // Prevent left/right cross-limb bleeding on legs & arms
      if (seg.bone === BONE_INDEX.LeftUpperLeg || seg.bone === BONE_INDEX.LeftLowerLeg || seg.bone === BONE_INDEX.LeftFoot) {
        if (px < -0.01) continue;
      }
      if (seg.bone === BONE_INDEX.RightUpperLeg || seg.bone === BONE_INDEX.RightLowerLeg || seg.bone === BONE_INDEX.RightFoot) {
        if (px > 0.01) continue;
      }
      if (seg.bone === BONE_INDEX.LeftUpperArm || seg.bone === BONE_INDEX.LeftLowerArm || seg.bone === BONE_INDEX.LeftHand) {
        if (px < 0.06) continue;
      }
      if (seg.bone === BONE_INDEX.RightUpperArm || seg.bone === BONE_INDEX.RightLowerArm || seg.bone === BONE_INDEX.RightHand) {
        if (px > -0.06) continue;
      }

      const d2 = pointToSegmentDistSq(px, py, pz, seg.a, seg.b);
      const w = 1 / Math.pow(d2 + 0.0025, 2.2);
      scored.push({ bone: seg.bone, w });
    }

    scored.sort((a, b) => b.w - a.w);
    const top = scored.slice(0, 4);
    let sum = 0;
    for (const item of top) sum += item.w;
    if (sum <= 0) {
      skinIndices[i * 4] = BONE_INDEX.Hips;
      skinWeights[i * 4] = 1;
    } else {
      for (let k = 0; k < top.length; k++) {
        skinIndices[i * 4 + k] = top[k].bone;
        skinWeights[i * 4 + k] = top[k].w / sum;
      }
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geometry;
}

/**
 * Normalizes geometries for clean merging (indexed, matching attributes).
 */
function normalizeGeo(rawGeo) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  // Remove UV mismatches cleanly
  const uv = g.attributes.uv;
  if (!uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function mergeParts(parts) {
  const normalized = parts.map(normalizeGeo);
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds a smooth elliptical lofted tube across vertical profile slices:
 * slices = [{ y, rx, rz, cx?, cz? }, ...]
 */
function createLoftGeometry(slices, radialSegs = 20, capBottom = false, capTop = false) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const ringStride = radialSegs + 1;

  for (let s = 0; s < slices.length; s++) {
    const { y, rx, rz, cx = 0, cz = 0 } = slices[s];
    const v = s / Math.max(1, slices.length - 1);
    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      const x = cx + Math.cos(theta) * rx;
      const z = cz + Math.sin(theta) * rz;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let s = 0; s < slices.length - 1; s++) {
    for (let r = 0; r < radialSegs; r++) {
      const a = s * ringStride + r;
      const b = a + ringStride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  if (capBottom && slices.length > 0) {
    const first = slices[0];
    const centerIdx = positions.length / 3;
    positions.push(first.cx ?? 0, first.y, first.cz ?? 0);
    uvs.push(0.5, 0);
    for (let r = 0; r < radialSegs; r++) {
      indices.push(centerIdx, r, r + 1);
    }
  }

  if (capTop && slices.length > 0) {
    const last = slices[slices.length - 1];
    const base = (slices.length - 1) * ringStride;
    const centerIdx = positions.length / 3;
    positions.push(last.cx ?? 0, last.y, last.cz ?? 0);
    uvs.push(0.5, 1);
    for (let r = 0; r < radialSegs; r++) {
      indices.push(centerIdx, base + r + 1, base + r);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered limb tube along a 3D spine path with elliptical cross sections.
 */
function createLimbTube(points, radialSegs = 14) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = radialSegs + 1;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const v = i / Math.max(1, points.length - 1);
    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs;
      const theta = u * Math.PI * 2;
      positions.push(
        p.x + Math.cos(theta) * p.rx,
        p.y,
        p.z + Math.sin(theta) * p.rz,
      );
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < points.length - 1; i++) {
    for (let r = 0; r < radialSegs; r++) {
      const a = i * stride + r;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds body-shape morph targets (`body_athletic`, `body_curvy`, `body_slim`) to a geometry.
 */
function addBodyShapeMorphTargets(geometry) {
  const pos = geometry.attributes.position;
  const count = pos.count;
  const athletic = new Float32Array(count * 3);
  const curvy = new Float32Array(count * 3);
  const slim = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let dxA = 0, dzA = 0;
    let dxC = 0, dzC = 0;
    let dxS = 0, dzS = 0;

    // Upper torso / shoulders zone
    if (y >= 1.18 && y <= 1.48) {
      dxA = x * 0.08;
      dzA = z * 0.06;
      dxS = -x * 0.06;
      dzS = -z * 0.05;
    }
    // Waist / hips zone
    if (y >= 0.78 && y <= 1.15) {
      const hipBell = Math.exp(-Math.pow((y - 0.94) / 0.14, 2));
      dxC = x * 0.14 * hipBell;
      dzC = z * 0.12 * hipBell;
      dxS = -x * 0.07 * hipBell;
      dzS = -z * 0.06 * hipBell;
    }

    athletic[i * 3] = dxA;
    athletic[i * 3 + 1] = 0;
    athletic[i * 3 + 2] = dzA;

    curvy[i * 3] = dxC;
    curvy[i * 3 + 1] = 0;
    curvy[i * 3 + 2] = dzC;

    slim[i * 3] = dxS;
    slim[i * 3 + 1] = 0;
    slim[i * 3 + 2] = dzS;
  }

  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [
    new THREE.Float32BufferAttribute(athletic, 3),
    new THREE.Float32BufferAttribute(curvy, 3),
    new THREE.Float32BufferAttribute(slim, 3),
  ];
  return { body_athletic: 0, body_curvy: 1, body_slim: 2 };
}

/**
 * Adds a `size_ease` morph target to wearable garment geometry along outward vertex normals.
 */
function addSizeEaseMorphTarget(geometry, easeMeters = 0.018) {
  geometry.computeVertexNormals();
  const norm = geometry.attributes.normal;
  const count = norm.count;
  const delta = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    delta[i * 3] = norm.getX(i) * easeMeters;
    delta[i * 3 + 1] = norm.getY(i) * (easeMeters * 0.25);
    delta[i * 3 + 2] = norm.getZ(i) * easeMeters;
  }
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(delta, 3)];
  return { size_ease: 0 };
}

/**
 * Creates a smooth 6-second runway breathing & subtle poise skeletal animation clip.
 */
function createIdleRunwayClip() {
  const times = [0, 1.5, 3.0, 4.5, 6.0];

  const qChest0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const qChest1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.028, 0.015, 0));
  const qChest2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.015, 0));

  const qHead0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const qHead1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.015, 0.045, 0.01));
  const qHead2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.01, -0.04, -0.01));

  const qArmL0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const qArmL1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, 0, 0.025));

  const qArmR0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const qArmR1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, 0, -0.025));

  const packQ = (qs) => qs.flatMap((q) => [q.x, q.y, q.z, q.w]);

  const tracks = [
    new THREE.QuaternionKeyframeTrack(
      'Chest.quaternion',
      times,
      packQ([qChest0, qChest1, qChest0, qChest2, qChest0]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Head.quaternion',
      times,
      packQ([qHead0, qHead1, qHead0, qHead2, qHead0]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'LeftUpperArm.quaternion',
      times,
      packQ([qArmL0, qArmL1, qArmL0, qArmL1, qArmL0]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'RightUpperArm.quaternion',
      times,
      packQ([qArmR0, qArmR1, qArmR0, qArmR1, qArmR0]),
    ),
  ];

  return new THREE.AnimationClip('idle_runway', 6.0, tracks);
}

/**
 * Avatar Catalog Spec — 6 diverse virtual fashion models sharing gebeya-humanoid-v1.
 */
const AVATAR_SPECS = [
  {
    id: 'avatar-selam',
    name: 'Selam',
    originNote: 'Addis Editorial Model',
    filename: 'avatar-selam.glb',
    lodFilename: 'avatar-selam.lod.glb',
    thumbFilename: 'avatar-selam.svg',
    appearancePreset: 'East African · Braided Crown',
    skinTone: 'Warm Espresso',
    skinToneHex: '#5A3624',
    hairHex: '#181412',
    hairStyle: 'braided-crown',
    genderPresentation: 'feminine',
    bodyShape: 'athletic',
    heightCm: 174,
    shoulderMult: 0.96,
    waistMult: 0.86,
    hipMult: 1.03,
  },
  {
    id: 'avatar-dawit',
    name: 'Dawit',
    originNote: 'Men’s Tailoring Model',
    filename: 'avatar-dawit.glb',
    lodFilename: 'avatar-dawit.lod.glb',
    thumbFilename: 'avatar-dawit.svg',
    appearancePreset: 'East African · Tapered Fade',
    skinTone: 'Rich Umber',
    skinToneHex: '#6B422C',
    hairHex: '#161311',
    hairStyle: 'tapered-fade',
    genderPresentation: 'masculine',
    bodyShape: 'broad',
    heightCm: 184,
    shoulderMult: 1.1,
    waistMult: 1.02,
    hipMult: 0.95,
  },
  {
    id: 'avatar-hana',
    name: 'Hana',
    originNote: 'Runway Classic Model',
    filename: 'avatar-hana.glb',
    lodFilename: 'avatar-hana.lod.glb',
    thumbFilename: 'avatar-hana.svg',
    appearancePreset: 'East Asian · Sleek Bob',
    skinTone: 'Warm Ivory',
    skinToneHex: '#E2BEA2',
    hairHex: '#1B1817',
    hairStyle: 'sleek-bob',
    genderPresentation: 'feminine',
    bodyShape: 'classic',
    heightCm: 166,
    shoulderMult: 0.92,
    waistMult: 0.85,
    hipMult: 0.98,
  },
  {
    id: 'avatar-tariq',
    name: 'Tariq',
    originNote: 'Contemporary Menswear Model',
    filename: 'avatar-tariq.glb',
    lodFilename: 'avatar-tariq.lod.glb',
    thumbFilename: 'avatar-tariq.svg',
    appearancePreset: 'Mediterranean · Wavy Crop',
    skinTone: 'Golden Olive',
    skinToneHex: '#BA8B64',
    hairHex: '#2A1F18',
    hairStyle: 'wavy-crop',
    genderPresentation: 'masculine',
    bodyShape: 'lean',
    heightCm: 180,
    shoulderMult: 1.04,
    waistMult: 0.96,
    hipMult: 0.93,
  },
  {
    id: 'avatar-amara',
    name: 'Amara',
    originNote: 'Atelier Curve Model',
    filename: 'avatar-amara.glb',
    lodFilename: 'avatar-amara.lod.glb',
    thumbFilename: 'avatar-amara.svg',
    appearancePreset: 'West African · Sculpted Afro',
    skinTone: 'Deep Mahogany',
    skinToneHex: '#432619',
    hairHex: '#141110',
    hairStyle: 'sculpted-afro',
    genderPresentation: 'feminine',
    bodyShape: 'curvy',
    heightCm: 171,
    shoulderMult: 0.96,
    waistMult: 0.9,
    hipMult: 1.11,
  },
  {
    id: 'avatar-noa',
    name: 'Noa',
    originNote: 'Androgynous Studio Model',
    filename: 'avatar-noa.glb',
    lodFilename: 'avatar-noa.lod.glb',
    thumbFilename: 'avatar-noa.svg',
    appearancePreset: 'Mixed Heritage · Short Locs',
    skinTone: 'Warm Caramel',
    skinToneHex: '#9A6B4A',
    hairHex: '#231A14',
    hairStyle: 'short-locs',
    genderPresentation: 'androgynous',
    bodyShape: 'athletic',
    heightCm: 176,
    shoulderMult: 1.0,
    waistMult: 0.93,
    hipMult: 0.97,
  },
];

function buildHairGeometry(style, segs) {
  const parts = [];
  const headY = 1.65;
  if (style === 'braided-crown') {
    const cap = new THREE.SphereGeometry(0.104, segs, Math.max(8, Math.floor(segs * 0.7)), 0, Math.PI * 2, 0, Math.PI * 0.62);
    cap.scale(0.95, 1.06, 1.04);
    cap.translate(0, headY + 0.012, -0.008);
    parts.push(cap);

    const crown = new THREE.TorusGeometry(0.088, 0.024, Math.max(6, Math.floor(segs * 0.5)), segs);
    crown.rotateX(Math.PI / 2 - 0.2);
    crown.translate(0, headY + 0.072, -0.02);
    parts.push(crown);

    const bun = new THREE.SphereGeometry(0.052, Math.max(8, Math.floor(segs * 0.6)), Math.max(6, Math.floor(segs * 0.5)));
    bun.translate(0, headY + 0.055, -0.095);
    parts.push(bun);
  } else if (style === 'tapered-fade') {
    const top = new THREE.SphereGeometry(0.102, segs, Math.max(8, Math.floor(segs * 0.6)), 0, Math.PI * 2, 0, Math.PI * 0.5);
    top.scale(0.95, 1.02, 1.04);
    top.translate(0, headY + 0.022, -0.005);
    parts.push(top);

    const ridge = new THREE.CylinderGeometry(0.094, 0.098, 0.042, segs);
    ridge.scale(0.94, 1, 1.04);
    ridge.translate(0, headY + 0.068, -0.006);
    parts.push(ridge);
  } else if (style === 'sleek-bob') {
    const dome = new THREE.SphereGeometry(0.108, segs, Math.max(8, Math.floor(segs * 0.7)), 0, Math.PI * 2, 0, Math.PI * 0.6);
    dome.scale(0.98, 1.06, 1.06);
    dome.translate(0, headY + 0.015, -0.008);
    parts.push(dome);

    const drape = new THREE.CylinderGeometry(0.105, 0.114, 0.17, segs, 1, false, Math.PI * 0.16, Math.PI * 1.68);
    drape.rotateY(Math.PI);
    drape.scale(1.0, 1, 1.06);
    drape.translate(0, headY - 0.065, -0.012);
    parts.push(drape);
  } else if (style === 'wavy-crop') {
    const cap = new THREE.SphereGeometry(0.106, segs, Math.max(8, Math.floor(segs * 0.6)), 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(0.98, 1.08, 1.06);
    cap.translate(0, headY + 0.02, -0.006);
    parts.push(cap);
    const wave = new THREE.SphereGeometry(0.065, Math.max(8, Math.floor(segs * 0.6)), Math.max(6, Math.floor(segs * 0.5)));
    wave.scale(1.3, 0.65, 1.1);
    wave.translate(0.015, headY + 0.088, 0.025);
    parts.push(wave);
  } else if (style === 'sculpted-afro') {
    const halo = new THREE.SphereGeometry(0.155, segs, Math.max(10, Math.floor(segs * 0.75)));
    halo.scale(1.04, 1.0, 1.02);
    halo.translate(0, headY + 0.06, -0.025);
    parts.push(halo);
  } else {
    // short-locs
    const base = new THREE.SphereGeometry(0.105, segs, Math.max(8, Math.floor(segs * 0.6)), 0, Math.PI * 2, 0, Math.PI * 0.56);
    base.scale(0.98, 1.05, 1.05);
    base.translate(0, headY + 0.018, -0.008);
    parts.push(base);
    const locCount = Math.min(10, Math.max(6, Math.floor(segs * 0.6)));
    for (let i = 0; i < locCount; i++) {
      const ang = (i / locCount) * Math.PI * 1.55 + Math.PI * 0.72;
      const loc = new THREE.CapsuleGeometry(0.016, 0.075, 4, 6);
      loc.rotateZ(Math.cos(ang) * 0.25);
      loc.translate(Math.cos(ang) * 0.098, headY + 0.025, Math.sin(ang) * 0.095 - 0.01);
      parts.push(loc);
    }
  }
  return mergeParts(parts);
}

function buildAvatarScene(spec, isLod) {
  const segs = isLod ? 8 : 14;
  const limbSegs = isLod ? 6 : 10;
  const { rootBone, skeleton } = createCanonicalSkeleton();

  const sW = spec.shoulderMult;
  const wW = spec.waistMult;
  const hW = spec.hipMult;

  const skinParts = [];

  // 1. Sculpted Head & Neck
  const neck = createLoftGeometry(
    [
      { y: 1.46, rx: 0.062, rz: 0.058 },
      { y: 1.52, rx: 0.052, rz: 0.05 },
      { y: 1.57, rx: 0.053, rz: 0.052 },
    ],
    limbSegs,
  );
  skinParts.push(neck);

  const head = new THREE.SphereGeometry(0.098, segs, Math.max(8, Math.floor(segs * 0.8)));
  head.scale(0.88, 1.12, 0.96);
  head.translate(0, 1.655, 0.006);
  skinParts.push(head);

  // Subtle nose bridge & jaw contour for realistic studio profile
  const nose = new THREE.ConeGeometry(0.016, 0.042, 6);
  nose.rotateX(Math.PI * 0.42);
  nose.translate(0, 1.64, 0.102);
  skinParts.push(nose);

  // 2. Sculpted Torso (pelvis -> waist -> ribcage -> shoulders)
  const torso = createLoftGeometry(
    [
      { y: 0.84, rx: 0.145 * hW, rz: 0.105 * hW },
      { y: 0.94, rx: 0.168 * hW, rz: 0.118 * hW },
      { y: 1.06, rx: 0.132 * wW, rz: 0.096 * wW },
      { y: 1.18, rx: 0.142 * wW, rz: 0.104 * wW },
      { y: 1.32, rx: 0.166 * sW, rz: 0.115 * sW },
      { y: 1.43, rx: 0.188 * sW, rz: 0.096 * sW },
      { y: 1.48, rx: 0.088 * sW, rz: 0.068 },
    ],
    segs,
    true,
    true,
  );
  skinParts.push(torso);

  // 3. Left & Right Arms (A-pose aligned to canonical arm bones)
  for (const side of [1, -1]) {
    const shoulderCap = new THREE.SphereGeometry(0.054 * sW, limbSegs, Math.max(6, Math.floor(limbSegs * 0.7)));
    shoulderCap.translate(side * 0.185 * sW, 1.41, 0);
    skinParts.push(shoulderCap);

    const arm = createLimbTube(
      [
        { x: side * 0.185 * sW, y: 1.41, z: 0, rx: 0.046, rz: 0.046 },
        { x: side * 0.215, y: 1.28, z: -0.005, rx: 0.041, rz: 0.041 },
        { x: side * 0.24, y: 1.15, z: -0.005, rx: 0.036, rz: 0.036 },
        { x: side * 0.258, y: 1.02, z: 0.005, rx: 0.032, rz: 0.032 },
        { x: side * 0.272, y: 0.91, z: 0.012, rx: 0.025, rz: 0.024 },
      ],
      limbSegs,
    );
    skinParts.push(arm);

    const hand = new THREE.SphereGeometry(0.036, Math.max(6, Math.floor(limbSegs * 0.6)), Math.max(6, Math.floor(limbSegs * 0.6)));
    hand.scale(0.68, 1.55, 0.95);
    hand.translate(side * 0.28, 0.85, 0.016);
    skinParts.push(hand);
  }

  // 4. Left & Right Legs + Bare Feet (grounded cleanly at y = 0)
  for (const side of [1, -1]) {
    const leg = createLimbTube(
      [
        { x: side * 0.098, y: 0.92, z: 0, rx: 0.074 * hW, rz: 0.076 * hW },
        { x: side * 0.1, y: 0.72, z: 0.004, rx: 0.062 * hW, rz: 0.064 * hW },
        { x: side * 0.1, y: 0.50, z: 0.006, rx: 0.048, rz: 0.05 },
        { x: side * 0.1, y: 0.34, z: -0.005, rx: 0.052, rz: 0.054 },
        { x: side * 0.1, y: 0.12, z: 0.0, rx: 0.035, rz: 0.038 },
        { x: side * 0.1, y: 0.05, z: 0.008, rx: 0.034, rz: 0.042 },
      ],
      limbSegs,
    );
    skinParts.push(leg);

    const foot = new THREE.CapsuleGeometry(0.034, 0.135, 6, limbSegs);
    foot.rotateX(Math.PI / 2);
    foot.scale(1.06, 0.68, 1.0);
    foot.translate(side * 0.1, 0.026, 0.052);
    skinParts.push(foot);
  }

  const bodyGeo = mergeParts(skinParts);
  applySkinWeights(bodyGeo);
  const morphDict = addBodyShapeMorphTargets(bodyGeo);

  const skinMat = new THREE.MeshStandardMaterial({
    name: 'avatar_skin',
    color: new THREE.Color(spec.skinToneHex),
    roughness: 0.56,
    metalness: 0.02,
  });

  const bodyMesh = new THREE.SkinnedMesh(bodyGeo, skinMat);
  bodyMesh.name = 'AvatarBody';
  bodyMesh.morphTargetDictionary = morphDict;
  bodyMesh.morphTargetInfluences = [0, 0, 0];
  bodyMesh.add(rootBone);
  bodyMesh.bind(skeleton);

  // 5. Minimal studio basewear tank & fitted shorts (sits snugly underneath garments)
  const basewearTop = createLoftGeometry(
    [
      { y: 1.04, rx: 0.135 * wW, rz: 0.099 * wW },
      { y: 1.18, rx: 0.146 * wW, rz: 0.108 * wW },
      { y: 1.32, rx: 0.17 * sW, rz: 0.119 * sW },
      { y: 1.42, rx: 0.165 * sW, rz: 0.098 * sW },
    ],
    segs,
  );
  const basewearShorts = mergeParts([
    createLoftGeometry(
      [
        { y: 0.84, rx: 0.15 * hW, rz: 0.11 * hW },
        { y: 0.94, rx: 0.172 * hW, rz: 0.122 * hW },
        { y: 1.03, rx: 0.138 * wW, rz: 0.102 * wW },
      ],
      segs,
    ),
    createLimbTube(
      [
        { x: 0.098, y: 0.9, z: 0, rx: 0.077 * hW, rz: 0.079 * hW },
        { x: 0.1, y: 0.75, z: 0.004, rx: 0.067 * hW, rz: 0.069 * hW },
      ],
      limbSegs,
    ),
    createLimbTube(
      [
        { x: -0.098, y: 0.9, z: 0, rx: 0.077 * hW, rz: 0.079 * hW },
        { x: -0.1, y: 0.75, z: 0.004, rx: 0.067 * hW, rz: 0.069 * hW },
      ],
      limbSegs,
    ),
  ]);
  const basewearGeo = mergeParts([basewearTop, basewearShorts]);
  applySkinWeights(basewearGeo);
  const basewearMat = new THREE.MeshStandardMaterial({
    name: 'neutral_basewear',
    color: 0x262422,
    roughness: 0.82,
    metalness: 0.02,
  });
  const basewearMesh = new THREE.SkinnedMesh(basewearGeo, basewearMat);
  basewearMesh.name = 'AvatarBasewear';
  basewearMesh.bind(skeleton);

  // 6. Distinct Sculpted Hairstyle bound to Head
  const hairGeo = buildHairGeometry(spec.hairStyle, segs);
  applySkinWeights(hairGeo, null, BONE_INDEX.Head);
  const hairMat = new THREE.MeshStandardMaterial({
    name: 'avatar_hair',
    color: new THREE.Color(spec.hairHex),
    roughness: 0.74,
    metalness: 0.04,
  });
  const hairMesh = new THREE.SkinnedMesh(hairGeo, hairMat);
  hairMesh.name = 'AvatarHair';
  hairMesh.bind(skeleton);

  // 7. Minimal stylized eyes bound to Head
  const eyeParts = [];
  for (const side of [1, -1]) {
    const eye = new THREE.SphereGeometry(0.011, 8, 6);
    eye.translate(side * 0.032, 1.665, 0.086);
    eyeParts.push(eye);
  }
  const eyesGeo = mergeParts(eyeParts);
  applySkinWeights(eyesGeo, null, BONE_INDEX.Head);
  const eyesMat = new THREE.MeshStandardMaterial({
    name: 'avatar_eyes',
    color: 0x161210,
    roughness: 0.22,
    metalness: 0.05,
  });
  const eyesMesh = new THREE.SkinnedMesh(eyesGeo, eyesMat);
  eyesMesh.name = 'AvatarEyes';
  eyesMesh.bind(skeleton);

  const rootGroup = new THREE.Group();
  rootGroup.name = `Avatar_${spec.id}`;
  rootGroup.userData = {
    skeletonId: SKELETON_ID,
    rigVersion: RIG_VERSION,
    avatarId: spec.id,
  };
  rootGroup.add(bodyMesh, basewearMesh, hairMesh, eyesMesh);

  const clip = createIdleRunwayClip();
  return { scene: rootGroup, animations: [clip] };
}

/**
 * 8 Wearable SkinnedMesh Garment, Footwear & Eyewear Specs
 * Every wearable is rigged directly to gebeya-humanoid-v1 with ZERO pedestals/mannequin poles.
 */
const GARMENT_SPECS = [
  {
    id: 'garment-shemma-overcoat',
    productId: 'prod-shemma-coat',
    name: 'Shemma Tailored Overcoat (Wearable)',
    filename: 'wearable-shemma-overcoat.glb',
    lodFilename: 'wearable-shemma-overcoat.lod.glb',
    slot: 'outerwear',
    category: 'fashion',
    defaultColor: '#EAE3D4',
    accentColor: '#C9A259',
    build: (segs, limbSegs) => {
      const mainParts = [];
      // Draped full-length coat body (thigh-to-shoulder shell clearing torso & hips)
      mainParts.push(
        createLoftGeometry(
          [
            { y: 0.48, rx: 0.275, rz: 0.205 },
            { y: 0.72, rx: 0.245, rz: 0.18 },
            { y: 0.94, rx: 0.215, rz: 0.158 },
            { y: 1.08, rx: 0.175, rz: 0.135 },
            { y: 1.24, rx: 0.198, rz: 0.145 },
            { y: 1.38, rx: 0.222, rz: 0.135 },
            { y: 1.47, rx: 0.115, rz: 0.09 },
          ],
          segs,
        ),
      );
      // Tailored coat sleeves following A-pose arms
      for (const side of [1, -1]) {
        mainParts.push(
          createLimbTube(
            [
              { x: side * 0.195, y: 1.42, z: 0, rx: 0.068, rz: 0.068 },
              { x: side * 0.225, y: 1.27, z: -0.004, rx: 0.058, rz: 0.058 },
              { x: side * 0.248, y: 1.13, z: -0.002, rx: 0.053, rz: 0.053 },
              { x: side * 0.268, y: 0.96, z: 0.008, rx: 0.048, rz: 0.048 },
            ],
            limbSegs,
          ),
        );
        // Sculpted peak lapel
        const lapel = new THREE.BoxGeometry(0.065, 0.34, 0.022);
        lapel.rotateZ(side * -0.18);
        lapel.rotateY(side * 0.22);
        lapel.translate(side * 0.062, 1.31, 0.142);
        mainParts.push(lapel);
      }
      // Waist sash belt
      const belt = new THREE.TorusGeometry(0.178, 0.018, 8, segs);
      belt.rotateX(Math.PI / 2);
      belt.scale(1.02, 0.8, 1);
      belt.translate(0, 1.07, 0);
      mainParts.push(belt);

      // Woven gold Tibeb border hem trim
      const hemTrim = new THREE.TorusGeometry(0.272, 0.014, 8, segs);
      hemTrim.rotateX(Math.PI / 2);
      hemTrim.scale(1.0, 0.75, 1);
      hemTrim.translate(0, 0.495, 0);

      return {
        primaryGeo: mergeParts(mainParts),
        accentGeo: hemTrim,
        allowedBones: [
          BONE_INDEX.Hips,
          BONE_INDEX.Spine,
          BONE_INDEX.Chest,
          BONE_INDEX.LeftShoulder,
          BONE_INDEX.LeftUpperArm,
          BONE_INDEX.LeftLowerArm,
          BONE_INDEX.RightShoulder,
          BONE_INDEX.RightUpperArm,
          BONE_INDEX.RightLowerArm,
          BONE_INDEX.LeftUpperLeg,
          BONE_INDEX.RightUpperLeg,
        ],
        roughness: 0.84,
        metalness: 0.02,
      };
    },
  },
  {
    id: 'garment-obsidian-blazer',
    productId: 'prod-obsidian-blazer',
    name: 'Obsidian Architectural Blazer (Wearable)',
    filename: 'wearable-obsidian-blazer.glb',
    lodFilename: 'wearable-obsidian-blazer.lod.glb',
    slot: 'outerwear',
    category: 'fashion',
    defaultColor: '#1E1D1B',
    accentColor: '#C9A259',
    build: (segs, limbSegs) => {
      const mainParts = [];
      mainParts.push(
        createLoftGeometry(
          [
            { y: 0.82, rx: 0.205, rz: 0.15 },
            { y: 0.96, rx: 0.195, rz: 0.145 },
            { y: 1.08, rx: 0.165, rz: 0.128 },
            { y: 1.24, rx: 0.192, rz: 0.14 },
            { y: 1.4, rx: 0.226, rz: 0.132 },
            { y: 1.47, rx: 0.11, rz: 0.088 },
          ],
          segs,
        ),
      );
      for (const side of [1, -1]) {
        mainParts.push(
          createLimbTube(
            [
              { x: side * 0.195, y: 1.42, z: 0, rx: 0.065, rz: 0.065 },
              { x: side * 0.225, y: 1.27, z: -0.004, rx: 0.055, rz: 0.055 },
              { x: side * 0.248, y: 1.13, z: -0.002, rx: 0.05, rz: 0.05 },
              { x: side * 0.266, y: 0.97, z: 0.008, rx: 0.044, rz: 0.044 },
            ],
            limbSegs,
          ),
        );
        const lapel = new THREE.BoxGeometry(0.06, 0.3, 0.02);
        lapel.rotateZ(side * -0.2);
        lapel.rotateY(side * 0.2);
        lapel.translate(side * 0.058, 1.3, 0.138);
        mainParts.push(lapel);
      }

      const btnParts = [];
      for (let r = 0; r < 3; r++) {
        for (const side of [-1, 1]) {
          const btn = new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10);
          btn.rotateX(Math.PI / 2);
          btn.translate(side * 0.05, 1.14 - r * 0.085, 0.142);
          btnParts.push(btn);
        }
      }

      return {
        primaryGeo: mergeParts(mainParts),
        accentGeo: mergeParts(btnParts),
        allowedBones: [
          BONE_INDEX.Hips,
          BONE_INDEX.Spine,
          BONE_INDEX.Chest,
          BONE_INDEX.LeftShoulder,
          BONE_INDEX.LeftUpperArm,
          BONE_INDEX.LeftLowerArm,
          BONE_INDEX.RightShoulder,
          BONE_INDEX.RightUpperArm,
          BONE_INDEX.RightLowerArm,
        ],
        roughness: 0.68,
        metalness: 0.04,
      };
    },
  },
  {
    id: 'garment-linen-tunic-shirt',
    productId: 'prod-addis-linen-shirt',
    name: 'Addis Mandarin Linen Shirt (Wearable)',
    filename: 'wearable-linen-tunic-shirt.glb',
    lodFilename: 'wearable-linen-tunic-shirt.lod.glb',
    slot: 'top',
    category: 'fashion',
    defaultColor: '#F3EDE2',
    accentColor: '#B8934E',
    build: (segs, limbSegs) => {
      const mainParts = [];
      // Crisp shirt torso sitting inside outerwear layer
      mainParts.push(
        createLoftGeometry(
          [
            { y: 0.92, rx: 0.184, rz: 0.134 },
            { y: 1.07, rx: 0.154, rz: 0.118 },
            { y: 1.24, rx: 0.178, rz: 0.128 },
            { y: 1.4, rx: 0.205, rz: 0.118 },
            { y: 1.48, rx: 0.078, rz: 0.072 },
            { y: 1.52, rx: 0.068, rz: 0.066 },
          ],
          segs,
        ),
      );
      for (const side of [1, -1]) {
        mainParts.push(
          createLimbTube(
            [
              { x: side * 0.192, y: 1.41, z: 0, rx: 0.058, rz: 0.058 },
              { x: side * 0.222, y: 1.27, z: -0.004, rx: 0.05, rz: 0.05 },
              { x: side * 0.246, y: 1.14, z: -0.002, rx: 0.045, rz: 0.045 },
              { x: side * 0.264, y: 0.99, z: 0.008, rx: 0.038, rz: 0.038 },
            ],
            limbSegs,
          ),
        );
      }

      const placket = new THREE.BoxGeometry(0.026, 0.28, 0.012);
      placket.translate(0, 1.33, 0.128);

      return {
        primaryGeo: mergeParts(mainParts),
        accentGeo: placket,
        allowedBones: [
          BONE_INDEX.Hips,
          BONE_INDEX.Spine,
          BONE_INDEX.Chest,
          BONE_INDEX.Neck,
          BONE_INDEX.LeftShoulder,
          BONE_INDEX.LeftUpperArm,
          BONE_INDEX.LeftLowerArm,
          BONE_INDEX.RightShoulder,
          BONE_INDEX.RightUpperArm,
          BONE_INDEX.RightLowerArm,
        ],
        roughness: 0.86,
        metalness: 0.01,
      };
    },
  },
  {
    id: 'garment-pleated-trousers',
    productId: 'prod-entoto-trousers',
    name: 'Entoto Pleated Wool Trousers (Wearable)',
    filename: 'wearable-pleated-trousers.glb',
    lodFilename: 'wearable-pleated-trousers.lod.glb',
    slot: 'bottom',
    category: 'fashion',
    defaultColor: '#3B3632',
    accentColor: '#A88244',
    build: (segs, limbSegs) => {
      const mainParts = [];
      // High-waisted pelvic waistband block
      mainParts.push(
        createLoftGeometry(
          [
            { y: 0.84, rx: 0.186, rz: 0.136 },
            { y: 0.95, rx: 0.188, rz: 0.138 },
            { y: 1.05, rx: 0.156, rz: 0.12 },
          ],
          segs,
        ),
      );
      // Left & Right tailored tapered legs down to ankles
      for (const side of [1, -1]) {
        mainParts.push(
          createLimbTube(
            [
              { x: side * 0.098, y: 0.92, z: 0, rx: 0.092, rz: 0.096 },
              { x: side * 0.1, y: 0.72, z: 0.004, rx: 0.082, rz: 0.086 },
              { x: side * 0.1, y: 0.49, z: 0.005, rx: 0.072, rz: 0.076 },
              { x: side * 0.1, y: 0.28, z: 0.002, rx: 0.068, rz: 0.07 },
              { x: side * 0.1, y: 0.11, z: 0.005, rx: 0.062, rz: 0.064 },
            ],
            limbSegs,
          ),
        );
      }

      const buckle = new THREE.BoxGeometry(0.044, 0.032, 0.016);
      buckle.translate(0, 1.03, 0.126);

      return {
        primaryGeo: mergeParts(mainParts),
        accentGeo: buckle,
        allowedBones: [
          BONE_INDEX.Hips,
          BONE_INDEX.LeftUpperLeg,
          BONE_INDEX.LeftLowerLeg,
          BONE_INDEX.RightUpperLeg,
          BONE_INDEX.RightLowerLeg,
        ],
        roughness: 0.78,
        metalness: 0.02,
      };
    },
  },
  {
    id: 'garment-habesha-midi-dress',
    productId: 'prod-axum-column-dress',
    name: 'Axum Woven Column Dress (Wearable)',
    filename: 'wearable-habesha-midi-dress.glb',
    lodFilename: 'wearable-habesha-midi-dress.lod.glb',
    slot: 'dress',
    category: 'fashion',
    defaultColor: '#EFE7D8',
    accentColor: '#C9A259',
    build: (segs, limbSegs) => {
      const mainParts = [];
      // Architectural sleeveless column midi dress with sculpted flare
      mainParts.push(
        createLoftGeometry(
          [
            { y: 0.34, rx: 0.245, rz: 0.19 },
            { y: 0.62, rx: 0.215, rz: 0.162 },
            { y: 0.88, rx: 0.194, rz: 0.142 },
            { y: 1.06, rx: 0.154, rz: 0.118 },
            { y: 1.26, rx: 0.18, rz: 0.132 },
            { y: 1.4, rx: 0.175, rz: 0.112 },
            { y: 1.46, rx: 0.1, rz: 0.082 },
          ],
          segs,
        ),
      );
      // Cap sleeves
      for (const side of [1, -1]) {
        mainParts.push(
          createLimbTube(
            [
              { x: side * 0.188, y: 1.41, z: 0, rx: 0.056, rz: 0.056 },
              { x: side * 0.21, y: 1.32, z: -0.002, rx: 0.05, rz: 0.05 },
            ],
            limbSegs,
          ),
        );
      }

      // Gold geometric Tibeb woven border at hem & waist
      const hemBand = new THREE.TorusGeometry(0.242, 0.015, 8, segs);
      hemBand.rotateX(Math.PI / 2);
      hemBand.scale(1, 0.78, 1);
      hemBand.translate(0, 0.36, 0);

      const waistBand = new THREE.TorusGeometry(0.158, 0.012, 8, segs);
      waistBand.rotateX(Math.PI / 2);
      waistBand.scale(1, 0.77, 1);
      waistBand.translate(0, 1.06, 0);

      return {
        primaryGeo: mergeParts(mainParts),
        accentGeo: mergeParts([hemBand, waistBand]),
        allowedBones: [
          BONE_INDEX.Hips,
          BONE_INDEX.Spine,
          BONE_INDEX.Chest,
          BONE_INDEX.LeftUpperLeg,
          BONE_INDEX.LeftLowerLeg,
          BONE_INDEX.RightUpperLeg,
          BONE_INDEX.RightLowerLeg,
        ],
        roughness: 0.82,
        metalness: 0.02,
      };
    },
  },
  {
    id: 'garment-chelsea-boots',
    productId: 'prod-chelsea-boot',
    name: 'Entoto Burnished Chelsea Boots (Wearable Pair)',
    filename: 'wearable-chelsea-boots.glb',
    lodFilename: 'wearable-chelsea-boots.lod.glb',
    slot: 'footwear',
    category: 'footwear',
    defaultColor: '#5B3422',
    accentColor: '#1B1816',
    build: (segs, limbSegs) => {
      const upperParts = [];
      const soleParts = [];

      for (const side of [1, -1]) {
        const cx = side * 0.1;
        // Ankle shaft
        const shaft = new THREE.CylinderGeometry(0.048, 0.045, 0.175, limbSegs);
        shaft.translate(cx, 0.125, -0.006);
        upperParts.push(shaft);

        // Burnished vamp
        const vamp = new THREE.CapsuleGeometry(0.044, 0.135, 6, limbSegs);
        vamp.rotateX(Math.PI / 2);
        vamp.scale(1.06, 0.78, 1.0);
        vamp.translate(cx, 0.058, 0.068);
        upperParts.push(vamp);

        // Stacked Goodyear-welted sole & heel + outsole tread blocks for sole inspection
        const sole = new THREE.BoxGeometry(0.094, 0.018, 0.265);
        sole.translate(cx, 0.02, 0.052);
        soleParts.push(sole);

        const heel = new THREE.BoxGeometry(0.088, 0.028, 0.082);
        heel.translate(cx, 0.014, -0.036);
        soleParts.push(heel);

        // Elastic side gore panels
        for (const gSide of [-1, 1]) {
          const gore = new THREE.BoxGeometry(0.008, 0.11, 0.042);
          gore.translate(cx + gSide * 0.046, 0.13, -0.006);
          soleParts.push(gore);
        }

        // Tread ridges underneath sole (clearly visible in Sole Inspection view)
        for (let t = 0; t < 5; t++) {
          const lug = new THREE.BoxGeometry(0.078, 0.007, 0.018);
          lug.translate(cx, 0.006, 0.025 + t * 0.032);
          soleParts.push(lug);
        }
      }

      return {
        primaryGeo: mergeParts(upperParts),
        accentGeo: mergeParts(soleParts),
        allowedBones: [
          BONE_INDEX.LeftLowerLeg,
          BONE_INDEX.LeftFoot,
          BONE_INDEX.RightLowerLeg,
          BONE_INDEX.RightFoot,
        ],
        roughness: 0.34,
        metalness: 0.06,
      };
    },
  },
  {
    id: 'garment-court-sneakers',
    productId: 'prod-alabaster-sneaker',
    name: 'Alabaster Court Sneakers (Wearable Pair)',
    filename: 'wearable-court-sneakers.glb',
    lodFilename: 'wearable-court-sneakers.lod.glb',
    slot: 'footwear',
    category: 'footwear',
    defaultColor: '#F3EFE6',
    accentColor: '#C29B6B',
    build: (segs, limbSegs) => {
      const upperParts = [];
      const soleParts = [];

      for (const side of [1, -1]) {
        const cx = side * 0.1;
        // Low-top padded collar & vamp
        const upper = new THREE.CapsuleGeometry(0.046, 0.145, 6, limbSegs);
        upper.rotateX(Math.PI / 2);
        upper.scale(1.08, 0.74, 1.0);
        upper.translate(cx, 0.056, 0.064);
        upperParts.push(upper);

        const collar = new THREE.CylinderGeometry(0.048, 0.05, 0.078, limbSegs);
        collar.translate(cx, 0.076, -0.012);
        upperParts.push(collar);

        const tongue = new THREE.BoxGeometry(0.054, 0.068, 0.016);
        tongue.rotateX(0.36);
        tongue.translate(cx, 0.095, 0.036);
        upperParts.push(tongue);

        // Sculpted gum cupsole + herringbone sole tread bars
        const cupsole = new THREE.BoxGeometry(0.102, 0.028, 0.27);
        cupsole.translate(cx, 0.018, 0.055);
        soleParts.push(cupsole);

        for (let t = 0; t < 6; t++) {
          const bar = new THREE.BoxGeometry(0.084, 0.006, 0.016);
          bar.rotateY(t % 2 === 0 ? 0.16 : -0.16);
          bar.translate(cx, 0.003, -0.04 + t * 0.038);
          soleParts.push(bar);
        }
      }

      return {
        primaryGeo: mergeParts(upperParts),
        accentGeo: mergeParts(soleParts),
        allowedBones: [BONE_INDEX.LeftFoot, BONE_INDEX.RightFoot],
        roughness: 0.44,
        metalness: 0.02,
      };
    },
  },
  {
    id: 'garment-horizon-sunglasses',
    productId: 'prod-horizon-sunglasses',
    name: 'Horizon Acetate Sunglasses (Wearable)',
    filename: 'wearable-horizon-sunglasses.glb',
    lodFilename: 'wearable-horizon-sunglasses.lod.glb',
    slot: 'accessory',
    category: 'accessories',
    defaultColor: '#231D19',
    accentColor: '#B8934E',
    build: () => {
      const frameParts = [];
      const accentParts = [];
      const eyeY = 1.662;
      const frontZ = 0.106;

      // Left & Right sculpted rims + temples
      for (const side of [1, -1]) {
        const rim = new THREE.TorusGeometry(0.028, 0.0065, 8, 18);
        rim.scale(1.18, 0.85, 0.8);
        rim.translate(side * 0.038, eyeY, frontZ);
        frameParts.push(rim);

        const temple = new THREE.BoxGeometry(0.007, 0.01, 0.125);
        temple.translate(side * 0.072, eyeY + 0.002, frontZ - 0.062);
        frameParts.push(temple);

        const lens = new THREE.CircleGeometry(0.025, 16);
        lens.scale(1.15, 0.82, 1);
        lens.translate(side * 0.038, eyeY, frontZ + 0.002);
        accentParts.push(lens);
      }

      const bridge = new THREE.BoxGeometry(0.028, 0.008, 0.008);
      bridge.translate(0, eyeY + 0.006, frontZ + 0.002);
      frameParts.push(bridge);

      return {
        primaryGeo: mergeParts(frameParts),
        accentGeo: mergeParts(accentParts),
        fixedBone: BONE_INDEX.Head,
        roughness: 0.24,
        metalness: 0.08,
      };
    },
  },
];

function buildGarmentScene(spec, isLod) {
  const segs = isLod ? 12 : 20;
  const limbSegs = isLod ? 8 : 14;
  const { rootBone, skeleton } = createCanonicalSkeleton();
  const built = spec.build(segs, limbSegs);

  const primaryGeo = built.primaryGeo;
  applySkinWeights(primaryGeo, built.allowedBones ?? null, built.fixedBone ?? null);
  const morphDict = addSizeEaseMorphTarget(
    primaryGeo,
    spec.slot === 'footwear' || spec.slot === 'accessory' ? 0.006 : 0.02,
  );

  const primaryMat = new THREE.MeshStandardMaterial({
    name: `primary_tint_${spec.slot}`,
    color: new THREE.Color(spec.defaultColor),
    roughness: built.roughness,
    metalness: built.metalness,
    side: THREE.DoubleSide,
  });

  const primaryMesh = new THREE.SkinnedMesh(primaryGeo, primaryMat);
  primaryMesh.name = `Wearable_${spec.id}_Primary`;
  primaryMesh.morphTargetDictionary = morphDict;
  primaryMesh.morphTargetInfluences = [0.35];
  primaryMesh.add(rootBone);
  primaryMesh.bind(skeleton);

  const rootGroup = new THREE.Group();
  rootGroup.name = `WearableGroup_${spec.id}`;
  rootGroup.userData = {
    skeletonId: SKELETON_ID,
    rigVersion: RIG_VERSION,
    garmentId: spec.id,
    garmentSlot: spec.slot,
  };
  rootGroup.add(primaryMesh);

  if (built.accentGeo) {
    const accentGeo = built.accentGeo;
    applySkinWeights(accentGeo, built.allowedBones ?? null, built.fixedBone ?? null);
    const accentMat = new THREE.MeshStandardMaterial({
      name: spec.slot === 'footwear' ? 'accent_sole' : 'accent_trim',
      color: new THREE.Color(spec.accentColor),
      roughness: spec.slot === 'footwear' ? 0.65 : 0.28,
      metalness: spec.slot === 'footwear' ? 0.04 : 0.82,
      side: THREE.DoubleSide,
    });
    const accentMesh = new THREE.SkinnedMesh(accentGeo, accentMat);
    accentMesh.name = `Wearable_${spec.id}_Accent`;
    accentMesh.bind(skeleton);
    rootGroup.add(accentMesh);
  }

  return { scene: rootGroup, animations: [] };
}

function countTriangles(root) {
  let tris = 0;
  let meshes = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshes++;
      const geo = obj.geometry;
      if (geo.index) {
        tris += geo.index.count / 3;
      } else if (geo.attributes.position) {
        tris += geo.attributes.position.count / 3;
      }
    }
  });
  return { tris: Math.round(tris), meshes };
}

async function exportGlb(exporter, scene, animations, outPath) {
  const glbBuffer = await exporter.parseAsync(scene, {
    binary: true,
    animations,
  });
  const nodeBuf = Buffer.from(glbBuffer);
  writeFileSync(outPath, nodeBuf);
  return nodeBuf.byteLength;
}

/**
 * Generates clean editorial studio portrait SVG thumbnails for each virtual avatar.
 */
function writeAvatarThumbnailSvg(spec, outPath) {
  const hairPath =
    spec.hairStyle === 'sculpted-afro'
      ? `<circle cx="120" cy="84" r="52" fill="${spec.hairHex}" />`
      : spec.hairStyle === 'sleek-bob'
        ? `<path d="M74 96 C74 52 166 52 166 96 L168 156 C168 164 156 168 148 164 L148 122 L92 122 L92 164 C84 168 72 164 72 156 Z" fill="${spec.hairHex}" />`
        : spec.hairStyle === 'braided-crown'
          ? `<ellipse cx="120" cy="64" rx="44" ry="20" fill="${spec.hairHex}" /><circle cx="120" cy="88" r="38" fill="${spec.hairHex}" />`
          : `<path d="M82 92 C82 54 158 54 158 92 C158 78 82 78 82 92 Z" fill="${spec.hairHex}" />`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280" width="240" height="280">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F2ECE2"/>
      <stop offset="100%" stop-color="#E2D8C8"/>
    </linearGradient>
    <radialGradient id="halo" cx="50%" cy="38%" r="46%">
      <stop offset="0%" stop-color="#FAF6EF" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#E2D8C8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="240" height="280" fill="url(#bg)"/>
  <rect width="240" height="280" fill="url(#halo)"/>
  <circle cx="120" cy="108" r="76" fill="none" stroke="#B08948" stroke-opacity="0.22" stroke-width="1"/>
  <!-- Shoulders & Studio Basewear -->
  <path d="M46 280 C52 216 80 198 120 198 C160 198 188 216 194 280 Z" fill="#23201E"/>
  <path d="M96 196 L144 196 L136 226 L104 226 Z" fill="${spec.skinToneHex}"/>
  <!-- Neck -->
  <rect x="106" y="148" width="28" height="54" rx="12" fill="${spec.skinToneHex}"/>
  <!-- Hair Back / Silhouette -->
  ${hairPath}
  <!-- Face -->
  <ellipse cx="120" cy="112" rx="34" ry="44" fill="${spec.skinToneHex}"/>
  <!-- Subtle Facial Features -->
  <ellipse cx="107" cy="109" rx="3.4" ry="2.2" fill="#171412"/>
  <ellipse cx="133" cy="109" rx="3.4" ry="2.2" fill="#171412"/>
  <path d="M120 112 L117 125 L123 125" fill="none" stroke="#171412" stroke-opacity="0.25" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M111 135 Q120 140 129 135" fill="none" stroke="#171412" stroke-opacity="0.32" stroke-width="1.8" stroke-linecap="round"/>
  <!-- Subtle Framing Label -->
  <rect x="0" y="246" width="240" height="34" fill="#171513" fill-opacity="0.72"/>
  <text x="16" y="267" font-family="Georgia, serif" font-size="15" fill="#FAF8F5" letter-spacing="1.2">${spec.name}</text>
  <text x="224" y="267" text-anchor="end" font-family="sans-serif" font-size="10" fill="#E4C992" letter-spacing="1.4">${spec.heightCm} CM</text>
</svg>`;
  writeFileSync(outPath, svg, 'utf8');
}

async function main() {
  const exporter = new GLTFExporter();
  const avatarEntries = [];
  const garmentEntries = [];

  for (const spec of AVATAR_SPECS) {
    const fullBuilt = buildAvatarScene(spec, false);
    const lodBuilt = buildAvatarScene(spec, true);

    const fullPath = path.join(AVATAR_DIR, spec.filename);
    const lodPath = path.join(AVATAR_DIR, spec.lodFilename);
    const thumbPath = path.join(THUMB_DIR, spec.thumbFilename);

    const fullBytes = await exportGlb(exporter, fullBuilt.scene, fullBuilt.animations, fullPath);
    const lodBytes = await exportGlb(exporter, lodBuilt.scene, lodBuilt.animations, lodPath);
    writeAvatarThumbnailSvg(spec, thumbPath);

    const fullStats = countTriangles(fullBuilt.scene);
    const lodStats = countTriangles(lodBuilt.scene);

    avatarEntries.push({
      id: spec.id,
      assetName: `${spec.name} (${spec.appearancePreset})`,
      assetType: 'avatar',
      filename: spec.filename,
      lodFilename: spec.lodFilename,
      url: `/assets/tryon/avatars/${spec.filename}`,
      lodUrl: `/assets/tryon/avatars/${spec.lodFilename}`,
      thumbnailUrl: `/assets/tryon/thumbnails/${spec.thumbFilename}`,
      skeletonId: SKELETON_ID,
      rigVersion: RIG_VERSION,
      boneCount: BONE_SPEC.length,
      supportedAnimationIds: ['idle_runway'],
      sourceUrl: 'local://scripts/generate-tryon-library.mjs',
      creator: 'Gebeya 3D Studio (Canonical gebeya-humanoid-v1 Parametric Rig)',
      license: 'CC0 1.0 Universal (Public Domain Dedication)',
      spdxId: 'CC0-1.0',
      attributionRequirements: 'None required (CC0-1.0 public domain dedication)',
      fileSizeBytes: fullBytes,
      lodFileSizeBytes: lodBytes,
      triangleCount: fullStats.tris,
      lodTriangleCount: lodStats.tris,
      meshCount: fullStats.meshes,
    });
  }

  for (const spec of GARMENT_SPECS) {
    const fullBuilt = buildGarmentScene(spec, false);
    const lodBuilt = buildGarmentScene(spec, true);

    const fullPath = path.join(GARMENT_DIR, spec.filename);
    const lodPath = path.join(GARMENT_DIR, spec.lodFilename);

    const fullBytes = await exportGlb(exporter, fullBuilt.scene, fullBuilt.animations, fullPath);
    const lodBytes = await exportGlb(exporter, lodBuilt.scene, lodBuilt.animations, lodPath);

    const fullStats = countTriangles(fullBuilt.scene);
    const lodStats = countTriangles(lodBuilt.scene);

    garmentEntries.push({
      id: spec.id,
      productId: spec.productId,
      assetName: spec.name,
      assetType: 'wearable-garment',
      garmentSlot: spec.slot,
      category: spec.category,
      filename: spec.filename,
      lodFilename: spec.lodFilename,
      url: `/assets/tryon/garments/${spec.filename}`,
      lodUrl: `/assets/tryon/garments/${spec.lodFilename}`,
      skeletonId: SKELETON_ID,
      rigVersion: RIG_VERSION,
      boneCount: BONE_SPEC.length,
      sourceUrl: 'local://scripts/generate-tryon-library.mjs',
      creator: 'Gebeya 3D Studio (Canonical gebeya-humanoid-v1 Wearable Rig)',
      license: 'CC0 1.0 Universal (Public Domain Dedication)',
      spdxId: 'CC0-1.0',
      attributionRequirements: 'None required (CC0-1.0 public domain dedication)',
      fileSizeBytes: fullBytes,
      lodFileSizeBytes: lodBytes,
      triangleCount: fullStats.tris,
      lodTriangleCount: lodStats.tris,
      meshCount: fullStats.meshes,
    });
  }

  const register = {
    schemaVersion: '1.0.0',
    generatedAt: '2026-11-22',
    skeletonId: SKELETON_ID,
    rigVersion: RIG_VERSION,
    canonicalBones: BONE_SPEC.map((b) => b.name),
    totalAvatars: avatarEntries.length,
    totalWearableGarments: garmentEntries.length,
    avatars: avatarEntries,
    garments: garmentEntries,
  };

  writeFileSync(REGISTER_PATH, JSON.stringify(register, null, 2), 'utf8');

  console.log(
    JSON.stringify(
      {
        avatarsGenerated: avatarEntries.length,
        garmentsGenerated: garmentEntries.length,
        totalAvatarFullKB: +(
          avatarEntries.reduce((s, a) => s + a.fileSizeBytes, 0) / 1024
        ).toFixed(1),
        totalGarmentFullKB: +(
          garmentEntries.reduce((s, g) => s + g.fileSizeBytes, 0) / 1024
        ).toFixed(1),
        registerPath: 'public/assets/tryon/tryon-register.json',
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
