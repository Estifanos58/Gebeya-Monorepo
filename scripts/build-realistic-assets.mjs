import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Minimal polyfills for Three.js GLTFLoader & GLTFExporter in Node 22
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 512, height: 512, close() {} });
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

const ROOT = process.cwd();
const AVATAR_DIR = path.join(ROOT, 'public/assets/tryon/avatars');
const THUMB_DIR = path.join(ROOT, 'public/assets/tryon/thumbnails');
const GARMENT_DIR = path.join(ROOT, 'public/assets/tryon/garments');
const MODEL_DIR = path.join(ROOT, 'public/assets/models');
const TEX_DIR = path.join(ROOT, 'public/assets/textures/pbr');
const TRYON_REGISTER_PATH = path.join(ROOT, 'public/assets/tryon/tryon-register.json');
const MODEL_REGISTER_PATH = path.join(ROOT, 'public/assets/models/asset-register.json');

const RIG_ID = 'valid-humanoid-v2';
const RIG_VERSION = '2.0.0';

const VALID_BASE = 'https://raw.githubusercontent.com/c-frame/valid-avatars-glb/main';
const KHRONOS_BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';

/**
 * 6 real high-resolution digital humans from VALID (Validated Avatar Library for Inclusion and Diversity).
 * License: MIT License, Copyright (c) 2022 Tiffany Do.
 */
const VALID_AVATAR_SOURCES = [
  {
    id: 'avatar-selam',
    name: 'Selam',
    sourceModel: 'avatars/Black/Black_F_1_Casual.glb',
    sourceImage: 'images/Black_F_1_Casual.jpg',
    genderPresentation: 'feminine',
    bodyShape: 'athletic',
    heightCm: 174,
    skinTone: 'Warm Espresso',
    originNote: 'VALID Black Female Model 01',
  },
  {
    id: 'avatar-dawit',
    name: 'Dawit',
    sourceModel: 'avatars/Black/Black_M_1_Casual.glb',
    sourceImage: 'images/Black_M_1_Casual.jpg',
    genderPresentation: 'masculine',
    bodyShape: 'broad',
    heightCm: 179,
    skinTone: 'Rich Umber',
    originNote: 'VALID Black Male Model 01',
  },
  {
    id: 'avatar-hana',
    name: 'Hana',
    sourceModel: 'avatars/Asian/Asian_F_1_Casual.glb',
    sourceImage: 'images/Asian_F_1_Casual.jpg',
    genderPresentation: 'feminine',
    bodyShape: 'classic',
    heightCm: 172,
    skinTone: 'Warm Ivory',
    originNote: 'VALID Asian Female Model 01',
  },
  {
    id: 'avatar-tariq',
    name: 'Tariq',
    sourceModel: 'avatars/MENA/MENA_M_1_Casual.glb',
    sourceImage: 'images/MENA_M_1_Casual.jpg',
    genderPresentation: 'masculine',
    bodyShape: 'lean',
    heightCm: 181,
    skinTone: 'Golden Olive',
    originNote: 'VALID MENA Male Model 01',
  },
  {
    id: 'avatar-amara',
    name: 'Amara',
    sourceModel: 'avatars/Hispanic/Hispanic_F_2_Casual.glb',
    sourceImage: 'images/Hispanic_F_2_Casual.jpg',
    genderPresentation: 'feminine',
    bodyShape: 'curvy',
    heightCm: 171,
    skinTone: 'Warm Caramel',
    originNote: 'VALID Hispanic Female Model 02',
  },
  {
    id: 'avatar-noa',
    name: 'Noa',
    sourceModel: 'avatars/White/White_M_1_Casual.glb',
    sourceImage: 'images/White_M_1_Casual.jpg',
    genderPresentation: 'masculine',
    bodyShape: 'athletic',
    heightCm: 182,
    skinTone: 'Fair Rose',
    originNote: 'VALID White Male Model 01',
  },
];

/**
 * Poly Haven CC0 photographic PBR textures (1K JPGs).
 * License: CC0-1.0 (Public Domain, Poly Haven).
 */
const POLYHAVEN_TEXTURES = {
  brown_leather: {
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_albedo_1k.jpg',
    nor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_rough_1k.jpg',
  },
  caban: {
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/caban/caban_diff_1k.jpg',
    nor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/caban/caban_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/caban/caban_rough_1k.jpg',
  },
  hessian_230: {
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_diff_1k.jpg',
    nor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_rough_1k.jpg',
  },
  crepe_satin: {
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/crepe_satin/crepe_satin_diff_1k.jpg',
    nor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/crepe_satin/crepe_satin_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/crepe_satin/crepe_satin_rough_1k.jpg',
  },
  denim_fabric_03: {
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_diff_1k.jpg',
    nor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_rough_1k.jpg',
  },
};

/**
 * Canonical 22 core VALID bones (extracted directly from Black_F_1_Casual.glb rest positions).
 * Matches all 6 VALID digital human skeletons by exact bone name.
 */
const CANONICAL_VALID_BONES = [
  { name: 'Hips', parent: null, pos: [0, 0.98, -0.027] },
  { name: 'Spine', parent: 'Hips', pos: [0, 1.07, -0.025] },
  { name: 'Spine1', parent: 'Spine', pos: [0, 1.13, -0.022] },
  { name: 'Spine2', parent: 'Spine1', pos: [0, 1.193, -0.02] },
  { name: 'Neck', parent: 'Spine2', pos: [0, 1.454, 0.033] },
  { name: 'Head', parent: 'Neck', pos: [0, 1.551, 0.059] },
  { name: 'LeftShoulder', parent: 'Spine2', pos: [0.06, 1.40, 0.014] },
  { name: 'LeftArm', parent: 'LeftShoulder', pos: [0.172, 1.402, 0.014] },
  { name: 'LeftForeArm', parent: 'LeftArm', pos: [0.424, 1.423, -0.007] },
  { name: 'LeftHand', parent: 'LeftForeArm', pos: [0.655, 1.423, -0.007] },
  { name: 'RightShoulder', parent: 'Spine2', pos: [-0.06, 1.40, 0.014] },
  { name: 'RightArm', parent: 'RightShoulder', pos: [-0.172, 1.402, 0.014] },
  { name: 'RightForeArm', parent: 'RightArm', pos: [-0.424, 1.423, -0.007] },
  { name: 'RightHand', parent: 'RightForeArm', pos: [-0.655, 1.423, -0.007] },
  { name: 'LeftUpLeg', parent: 'Hips', pos: [0.095, 0.92, -0.01] },
  { name: 'LeftLeg', parent: 'LeftUpLeg', pos: [0.088, 0.49, 0.015] },
  { name: 'LeftFoot', parent: 'LeftLeg', pos: [0.08, 0.096, 0.03] },
  { name: 'LeftToeBase', parent: 'LeftFoot', pos: [0.078, 0.036, 0.164] },
  { name: 'RightUpLeg', parent: 'Hips', pos: [-0.095, 0.92, -0.01] },
  { name: 'RightLeg', parent: 'RightUpLeg', pos: [-0.088, 0.49, 0.015] },
  { name: 'RightFoot', parent: 'RightLeg', pos: [-0.08, 0.096, 0.03] },
  { name: 'RightToeBase', parent: 'RightFoot', pos: [-0.078, 0.036, 0.164] },
];

const BONE_INDEX = Object.fromEntries(CANONICAL_VALID_BONES.map((b, i) => [b.name, i]));

async function downloadBuffer(url, destPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (destPath) {
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, buf);
  }
  return buf;
}

function buildCanonicalSkeleton() {
  const bones = [];
  const byName = new Map();
  for (const spec of CANONICAL_VALID_BONES) {
    const bone = new THREE.Bone();
    bone.name = spec.name;
    byName.set(spec.name, { bone, worldPos: new THREE.Vector3(...spec.pos), parent: spec.parent });
    bones.push(bone);
  }
  let rootBone = null;
  for (const spec of CANONICAL_VALID_BONES) {
    const entry = byName.get(spec.name);
    if (spec.parent) {
      const parentEntry = byName.get(spec.parent);
      parentEntry.bone.add(entry.bone);
      entry.bone.position.copy(entry.worldPos).sub(parentEntry.worldPos);
    } else {
      entry.bone.position.copy(entry.worldPos);
      rootBone = entry.bone;
    }
  }
  rootBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  return { rootBone, bones, skeleton };
}

function normalizeGeo(rawGeo) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      uvs[i * 2] = Math.atan2(x, z) / (Math.PI * 2) + 0.5;
      uvs[i * 2 + 1] = y * 1.4;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (!['position', 'normal', 'uv'].includes(key)) {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function mergeNormalized(geos) {
  const cleaned = geos.map((g) => normalizeGeo(g));
  const merged = mergeGeometries(cleaned, false);
  if (!merged) throw new Error('mergeGeometries returned null');
  return merged;
}

/**
 * Generates a smooth, anatomically contoured lofted shell (e.g. tailored torso, dress, trouser leg, boot shaft).
 */
function buildContouredTube(rings, radialSegments, opts = {}) {
  const { openFrontHalfAngle = 0, uvScaleU = 2.0, uvScaleV = 2.5, closeTop = false, closeBottom = false } = opts;
  const positions = [];
  const uvs = [];
  const indices = [];
  const cols = radialSegments + 1;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const vCoord = (r / (rings.length - 1)) * uvScaleV;
    const startAngle = openFrontHalfAngle;
    const sweep = Math.PI * 2 - openFrontHalfAngle * 2;
    for (let s = 0; s <= radialSegments; s++) {
      const uFrac = s / radialSegments;
      // angle = 0 is +Z (front center), sweep wraps around +X -> -Z (back) -> -X -> front
      const angle = startAngle + uFrac * sweep;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);

      // Optional subtle tailored pleat/drape wave
      const pleatAmp = ring.pleatAmp ?? 0;
      const pleatFreq = ring.pleatFreq ?? 8;
      const pleat = pleatAmp > 0 ? Math.cos(angle * pleatFreq) * pleatAmp : 0;

      // Slight front/back anatomical asymmetry (chest/hip projection)
      const rx = ring.rx + pleat;
      const rz = (cosA >= 0 ? (ring.rzFront ?? ring.rz) : (ring.rzBack ?? ring.rz)) + pleat;

      const x = (ring.cx ?? 0) + sinA * rx;
      const y = ring.y + (ring.yDropFront ? cosA * ring.yDropFront : 0);
      const z = (ring.cz ?? 0) + cosA * rz;

      positions.push(x, y, z);
      uvs.push(uFrac * uvScaleU, vCoord);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * cols + s;
      const b = (r + 1) * cols + s;
      const c = (r + 1) * cols + (s + 1);
      const d = r * cols + (s + 1);
      // Outward-facing winding for angle sweeping +Z -> +X -> -Z -> -X
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (closeTop && openFrontHalfAngle === 0) {
    const topRing = rings[rings.length - 1];
    const centerIdx = positions.length / 3;
    positions.push(topRing.cx ?? 0, topRing.y, topRing.cz ?? 0);
    uvs.push(0.5, uvScaleV);
    const base = (rings.length - 1) * cols;
    for (let s = 0; s < radialSegments; s++) {
      indices.push(base + s, base + s + 1, centerIdx);
    }
  }
  if (closeBottom && openFrontHalfAngle === 0) {
    const botRing = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(botRing.cx ?? 0, botRing.y, botRing.cz ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(s + 1, s, centerIdx);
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
 * Generates a horizontal T-pose sleeve tube extending along +X (side=+1) or -X (side=-1),
 * aligned directly to VALID LeftArm/LeftForeArm (y~1.41, z~0.005).
 */
function buildHorizontalSleeve(side, sections, radialSegments = 20) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const cols = radialSegments + 1;

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const x = side * sec.x;
    const vCoord = (i / (sections.length - 1)) * 1.8;
    for (let s = 0; s <= radialSegments; s++) {
      const uFrac = s / radialSegments;
      const a = uFrac * Math.PI * 2;
      const y = sec.cy + Math.cos(a) * sec.ry;
      const z = sec.cz + Math.sin(a) * sec.rz;
      positions.push(x, y, z);
      uvs.push(uFrac * 1.5, vCoord);
    }
  }

  for (let i = 0; i < sections.length - 1; i++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = i * cols + s;
      const b = (i + 1) * cols + s;
      const c = (i + 1) * cols + (s + 1);
      const d = i * cols + (s + 1);
      if (side > 0) {
        indices.push(a, b, d);
        indices.push(b, c, d);
      } else {
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addSizeEaseMorphTarget(geo, amount = 0.018) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const delta = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    delta[i * 3] = nor.getX(i) * amount;
    delta[i * 3 + 1] = nor.getY(i) * amount * 0.25;
    delta[i * 3 + 2] = nor.getZ(i) * amount;
  }
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)];
}

/**
 * Smoothly skins a garment BufferGeometry onto the 22 canonical VALID humanoid bones.
 */
function applyValidSkinning(geo, mode) {
  const pos = geo.attributes.position;
  const skinIndices = new Uint16Array(pos.count * 4);
  const skinWeights = new Float32Array(pos.count * 4);

  const setWeights = (idx, pairs) => {
    let sum = 0;
    const filtered = pairs.filter(([, w]) => w > 0.001).slice(0, 4);
    for (const [, w] of filtered) sum += w;
    if (sum <= 0) {
      skinIndices[idx * 4] = BONE_INDEX.Hips;
      skinWeights[idx * 4] = 1;
      return;
    }
    for (let k = 0; k < 4; k++) {
      if (k < filtered.length) {
        skinIndices[idx * 4 + k] = BONE_INDEX[filtered[k][0]];
        skinWeights[idx * 4 + k] = filtered[k][1] / sum;
      } else {
        skinIndices[idx * 4 + k] = 0;
        skinWeights[idx * 4 + k] = 0;
      }
    }
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const absX = Math.abs(x);
    const isLeft = x >= 0;

    if (mode === 'head') {
      setWeights(i, [['Head', 1]]);
      continue;
    }

    if (mode === 'footwear') {
      const footBone = isLeft ? 'LeftFoot' : 'RightFoot';
      const toeBone = isLeft ? 'LeftToeBase' : 'RightToeBase';
      const legBone = isLeft ? 'LeftLeg' : 'RightLeg';
      if (y > 0.135) {
        const t = THREE.MathUtils.clamp((y - 0.135) / 0.09, 0, 1);
        setWeights(i, [[footBone, 1 - t * 0.75], [legBone, t * 0.75]]);
      } else if (z > 0.14) {
        const t = THREE.MathUtils.clamp((z - 0.14) / 0.08, 0, 0.45);
        setWeights(i, [[footBone, 1 - t], [toeBone, t]]);
      } else {
        setWeights(i, [[footBone, 1]]);
      }
      continue;
    }

    if (mode === 'bottom' || mode === 'dress') {
      if (mode === 'dress' && y >= 1.02) {
        // Upper bodice of dress
        if (y >= 1.24) {
          setWeights(i, [['Spine2', 0.85], ['Spine1', 0.15]]);
        } else {
          const t = THREE.MathUtils.clamp((y - 1.02) / 0.22, 0, 1);
          setWeights(i, [['Spine1', t], ['Spine', 1 - t]]);
        }
      } else if (y >= 0.90) {
        const t = THREE.MathUtils.clamp((y - 0.90) / 0.16, 0, 1);
        setWeights(i, [['Spine', t * 0.6], ['Hips', 1 - t * 0.6]]);
      } else if (y >= 0.50) {
        const upLeg = isLeft ? 'LeftUpLeg' : 'RightUpLeg';
        const knee = isLeft ? 'LeftLeg' : 'RightLeg';
        const hipBlend = THREE.MathUtils.clamp((y - 0.78) / 0.14, 0, 0.55);
        const kneeBlend = THREE.MathUtils.clamp((0.56 - y) / 0.08, 0, 0.35);
        setWeights(i, [
          ['Hips', hipBlend],
          [upLeg, Math.max(0.1, 1 - hipBlend - kneeBlend)],
          [knee, kneeBlend],
        ]);
      } else {
        const upLeg = isLeft ? 'LeftUpLeg' : 'RightUpLeg';
        const leg = isLeft ? 'LeftLeg' : 'RightLeg';
        const upBlend = THREE.MathUtils.clamp((y - 0.44) / 0.08, 0, 0.3);
        setWeights(i, [[leg, 1 - upBlend], [upLeg, upBlend]]);
      }
      continue;
    }

    // Upper body garments (outerwear / top) with horizontal T-pose sleeves along ±X
    if (absX > 0.185 && y > 1.26) {
      const shoulder = isLeft ? 'LeftShoulder' : 'RightShoulder';
      const arm = isLeft ? 'LeftArm' : 'RightArm';
      const foreArm = isLeft ? 'LeftForeArm' : 'RightForeArm';
      if (absX < 0.24) {
        const t = THREE.MathUtils.clamp((absX - 0.185) / 0.055, 0, 1);
        setWeights(i, [[shoulder, 1 - t], [arm, t]]);
      } else if (absX < 0.40) {
        setWeights(i, [[arm, 1]]);
      } else if (absX < 0.46) {
        const t = THREE.MathUtils.clamp((absX - 0.40) / 0.06, 0, 1);
        setWeights(i, [[arm, 1 - t], [foreArm, t]]);
      } else {
        setWeights(i, [[foreArm, 1]]);
      }
      continue;
    }

    // Torso & coat skirt
    if (y > 1.43) {
      const neckBlend = THREE.MathUtils.clamp((y - 1.44) / 0.06, 0, 0.7);
      setWeights(i, [['Neck', neckBlend], ['Spine2', 1 - neckBlend]]);
    } else if (y > 1.20) {
      const shBlend = absX > 0.13 ? THREE.MathUtils.clamp((absX - 0.13) / 0.06, 0, 0.65) : 0;
      const shoulder = isLeft ? 'LeftShoulder' : 'RightShoulder';
      setWeights(i, [[shoulder, shBlend], ['Spine2', 1 - shBlend]]);
    } else if (y > 1.04) {
      const t = THREE.MathUtils.clamp((y - 1.04) / 0.16, 0, 1);
      setWeights(i, [['Spine2', t * 0.5], ['Spine1', 0.5], ['Spine', (1 - t) * 0.5]]);
    } else if (y > 0.88) {
      const t = THREE.MathUtils.clamp((y - 0.88) / 0.16, 0, 1);
      setWeights(i, [['Spine', t], ['Hips', 1 - t]]);
    } else {
      // Lower coat hem smoothly follows thighs
      const upLeg = isLeft ? 'LeftUpLeg' : 'RightUpLeg';
      const legBlend = THREE.MathUtils.clamp((0.88 - y) / 0.22, 0, 0.68);
      setWeights(i, [['Hips', 1 - legBlend], [upLeg, legBlend]]);
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

/**
 * Exports a Three.js Scene to a raw GLB Buffer, then injects real embedded JPEG PBR textures
 * directly into the GLB BIN chunk and binds them cleanly to the target glTF materials!
 */
async function exportGlbWithEmbeddedJpegs(scene, materialTextureMap) {
  const exporter = new GLTFExporter();
  const ab = await new Promise((resolve, reject) => {
    exporter.parse(scene, (result) => resolve(result), reject, { binary: true });
  });
  const srcBuf = Buffer.from(ab);
  if (!materialTextureMap || Object.keys(materialTextureMap).length === 0) {
    return srcBuf;
  }

  const jsonLen = srcBuf.readUInt32LE(12);
  const gltf = JSON.parse(srcBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binHeaderOffset = 20 + jsonLen;
  const origBinLen = srcBuf.readUInt32LE(binHeaderOffset);
  const origBin = srcBuf.subarray(binHeaderOffset + 8, binHeaderOffset + 8 + origBinLen);

  gltf.images = gltf.images || [];
  gltf.textures = gltf.textures || [];
  gltf.samplers = gltf.samplers || [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  gltf.bufferViews = gltf.bufferViews || [];

  const extraChunks = [];
  let cursor = Math.ceil(origBin.length / 4) * 4;
  const origPad = cursor - origBin.length;
  if (origPad > 0) extraChunks.push(Buffer.alloc(origPad));

  const addedByKey = new Map();
  const addJpegTexture = (key, jpegBuf) => {
    if (addedByKey.has(key)) return addedByKey.get(key);
    const bvIndex = gltf.bufferViews.length;
    gltf.bufferViews.push({
      buffer: 0,
      byteOffset: cursor,
      byteLength: jpegBuf.length,
    });
    const pad = (4 - (jpegBuf.length % 4)) % 4;
    extraChunks.push(jpegBuf);
    if (pad > 0) extraChunks.push(Buffer.alloc(pad));
    cursor += jpegBuf.length + pad;

    const imgIndex = gltf.images.length;
    gltf.images.push({ name: key, mimeType: 'image/jpeg', bufferView: bvIndex });
    const texIndex = gltf.textures.length;
    gltf.textures.push({ sampler: 0, source: imgIndex });
    addedByKey.set(key, texIndex);
    return texIndex;
  };

  for (const mat of gltf.materials || []) {
    const spec = materialTextureMap[mat.name];
    if (!spec) continue;
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
    if (spec.diff) {
      const ti = addJpegTexture(`${spec.key}_diff`, spec.diff);
      mat.pbrMetallicRoughness.baseColorTexture = { index: ti };
    }
    if (spec.nor) {
      const ti = addJpegTexture(`${spec.key}_nor`, spec.nor);
      mat.normalTexture = { index: ti, scale: spec.normalScale ?? 0.85 };
    }
    if (spec.rough) {
      const ti = addJpegTexture(`${spec.key}_rough`, spec.rough);
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: ti };
    }
  }

  const finalBin = Buffer.concat([origBin, ...extraChunks]);
  gltf.buffers[0].byteLength = finalBin.length;

  const rawJson = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (rawJson.length % 4)) % 4;
  const finalJson = jsonPad > 0 ? Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]) : rawJson;

  const totalLen = 12 + 8 + finalJson.length + 8 + finalBin.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(finalJson.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  finalJson.copy(out, 20);

  const newBinOffset = 20 + finalJson.length;
  out.writeUInt32LE(finalBin.length, newBinOffset);
  out.writeUInt32LE(0x004e4942, newBinOffset + 4);
  finalBin.copy(out, newBinOffset + 8);
  return out;
}

/**
 * Extracts raw JPEG buffers from a downloaded Khronos GLB (e.g., MaterialsVariantsShoe)
 * so we preserve 100% of Shopify's real stitched leather/sole/normal/ORM textures when building
 * the paired dual-foot rigged sneaker GLB.
 */
function extractGlbImageBuffers(glbBuf) {
  const jsonLen = glbBuf.readUInt32LE(12);
  const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const out = {};
  for (const img of gltf.images || []) {
    const bv = gltf.bufferViews[img.bufferView];
    const start = binStart + (bv.byteOffset || 0);
    out[img.name || `img_${img.bufferView}`] = Buffer.from(glbBuf.subarray(start, start + bv.byteLength));
  }
  return out;
}

function flipWinding(geo) {
  const idx = geo.index;
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  } else {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 3) {
      for (const attr of [pos, nor, uv]) {
        if (!attr) continue;
        for (let k = 0; k < attr.itemSize; k++) {
          const a = attr.array[(i + 1) * attr.itemSize + k];
          attr.array[(i + 1) * attr.itemSize + k] = attr.array[(i + 2) * attr.itemSize + k];
          attr.array[(i + 2) * attr.itemSize + k] = a;
        }
        attr.needsUpdate = true;
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the REAL Shopify paired sneaker GLB (both standalone display + dual-foot rigged wearable).
 * Source: KhronosGroup/glTF-Sample-Assets MaterialsVariantsShoe (Creator: Shopify, License: CC-BY-4.0).
 */
async function buildShopifySneakerAssets(shoeGlbBuf, loader) {
  const images = extractGlbImageBuffers(shoeGlbBuf);
  const gltf = await new Promise((r, j) => loader.parse(shoeGlbBuf.buffer.slice(shoeGlbBuf.byteOffset, shoeGlbBuf.byteOffset + shoeGlbBuf.byteLength), '', r, j));
  gltf.scene.updateMatrixWorld(true);

  let rawShoeGeo = null;
  gltf.scene.traverse((o) => {
    if (o.isMesh && !rawShoeGeo) {
      rawShoeGeo = o.geometry.clone();
      rawShoeGeo.applyMatrix4(o.matrixWorld);
    }
  });
  if (!rawShoeGeo) throw new Error('Could not extract shoe geometry from MaterialsVariantsShoe.glb');

  // Rotate -PI/2 around Y so toe (+X) points forward (+Z), heel (-X) points backward (-Z)
  const makeOrientedShoe = (mirrorX, scaleVec, translateVec) => {
    const g = rawShoeGeo.clone();
    g.rotateY(-Math.PI / 2);
    g.scale(mirrorX ? -scaleVec[0] : scaleVec[0], scaleVec[1], scaleVec[2]);
    if (mirrorX) flipWinding(g);
    g.translate(translateVec[0], translateVec[1], translateVec[2]);
    return normalizeGeo(g);
  };

  // 1. Standalone Display Pair (centered on display pedestal, real-world ~0.31m length)
  const dispLeft = makeOrientedShoe(false, [1.06, 1.02, 1.02], [0.092, 0.001, 0.0]);
  const dispRight = makeOrientedShoe(true, [1.06, 1.02, 1.02], [-0.092, 0.001, 0.018]);
  const dispGeo = mergeNormalized([dispLeft, dispRight]);
  const dispScene = new THREE.Scene();
  const dispMat = new THREE.MeshStandardMaterial({
    name: 'primary_tint_sneaker_shopify',
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });
  const dispMesh = new THREE.Mesh(dispGeo, dispMat);
  dispMesh.name = 'ShopifyCourtSneakerPair';
  dispScene.add(dispMesh);

  const texMap = {
    primary_tint_sneaker_shopify: {
      key: 'shopify_beach',
      diff: images['diffuseBeach.jpg'] || images['diffuseStreet.jpg'],
      nor: images['normal.jpg'],
      rough: images['occlusionRougnessMetalness.jpg'],
      normalScale: 1.0,
    },
  };
  const dispGlb = await exportGlbWithEmbeddedJpegs(dispScene, texMap);
  await fs.writeFile(path.join(MODEL_DIR, 'court-sneaker.glb'), dispGlb);
  await fs.writeFile(path.join(MODEL_DIR, 'court-sneaker.lod.glb'), dispGlb);

  // 2. Rigged Dual-Foot Wearable Pair aligned cleanly to VALID LeftFoot / RightFoot bounds
  // VALID LeftFoot envelope: x:[0.016..0.162] (center ~0.089), y:[0..0.14], z:[-0.067..0.253] (center ~0.093)
  const wearLeft = makeOrientedShoe(false, [1.34, 1.08, 1.12], [0.088, 0.0, 0.090]);
  const wearRight = makeOrientedShoe(true, [1.34, 1.08, 1.12], [-0.088, 0.0, 0.090]);
  const wearGeo = mergeNormalized([wearLeft, wearRight]);
  addSizeEaseMorphTarget(wearGeo, 0.012);
  applyValidSkinning(wearGeo, 'footwear');

  const { rootBone, skeleton } = buildCanonicalSkeleton();
  const wearScene = new THREE.Scene();
  wearScene.add(rootBone);
  const wearMat = new THREE.MeshStandardMaterial({
    name: 'primary_tint_sneaker_shopify',
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });
  const skinned = new THREE.SkinnedMesh(wearGeo, wearMat);
  skinned.name = 'WearableShopifySneakers';
  skinned.bind(skeleton);
  wearScene.add(skinned);

  const wearGlb = await exportGlbWithEmbeddedJpegs(wearScene, texMap);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-court-sneakers.glb'), wearGlb);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-court-sneakers.lod.glb'), wearGlb);

  return {
    displayKB: +(dispGlb.length / 1024).toFixed(1),
    wearableKB: +(wearGlb.length / 1024).toFixed(1),
    tris: Math.round(wearGeo.attributes.position.count / 3),
  };
}

/**
 * Builds the REAL Eric Chadwick / Khronos Sunglasses display + Head-rigged wearable GLB.
 * Source: KhronosGroup/glTF-Sample-Assets SunglassesKhronos (Creator: Eric Chadwick / DGG, License: CC-BY-4.0).
 */
async function buildKhronosSunglassesAssets(sungGlbBuf, loader) {
  // Save authentic original Khronos GLB directly as standalone display model
  await fs.writeFile(path.join(MODEL_DIR, 'horizon-sunglasses.glb'), sungGlbBuf);
  await fs.writeFile(path.join(MODEL_DIR, 'horizon-sunglasses.lod.glb'), sungGlbBuf);

  // Build Head-rigged wearable preserving exact 13,396-triangle geometry separated into frame + optical lenses
  const gltf = await new Promise((r, j) => loader.parse(sungGlbBuf.buffer.slice(sungGlbBuf.byteOffset, sungGlbBuf.byteOffset + sungGlbBuf.byteLength), '', r, j));
  gltf.scene.updateMatrixWorld(true);

  const frameGeos = [];
  const lensGeos = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      // Scale to realistic face width (~14.5cm) and align to VALID eye bridge:
      // VALID LeftEye/RightEye: [±0.031, 1.603, 0.118], lenses center y=0.029, z=0.004
      g.scale(0.96, 0.96, 0.96);
      g.translate(0, 1.576, 0.150);
      const isLens = /lens/i.test(o.name) || /lens/i.test(o.material?.name || '');
      if (isLens) lensGeos.push(g);
      else frameGeos.push(g);
    }
  });

  const frameMerged = mergeNormalized(frameGeos);
  const lensMerged = mergeNormalized(lensGeos);
  applyValidSkinning(frameMerged, 'head');
  applyValidSkinning(lensMerged, 'head');

  const { rootBone, skeleton } = buildCanonicalSkeleton();
  const wearScene = new THREE.Scene();
  wearScene.add(rootBone);

  const frameMat = new THREE.MeshStandardMaterial({
    name: 'primary_tint_frame',
    color: 0x241d17,
    roughness: 0.22,
    metalness: 0.72,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    name: 'accent_optical_lens',
    color: 0x1e2420,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.86,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const frameSkinned = new THREE.SkinnedMesh(frameMerged, frameMat);
  frameSkinned.name = 'WearableKhronosSunglassesFrame';
  frameSkinned.bind(skeleton);
  const lensSkinned = new THREE.SkinnedMesh(lensMerged, lensMat);
  lensSkinned.name = 'WearableKhronosSunglassesLens';
  lensSkinned.bind(skeleton);

  wearScene.add(frameSkinned, lensSkinned);
  const wearGlb = await exportGlbWithEmbeddedJpegs(wearScene, null);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-horizon-sunglasses.glb'), wearGlb);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-horizon-sunglasses.lod.glb'), wearGlb);

  return {
    displayKB: +(sungGlbBuf.length / 1024).toFixed(1),
    wearableKB: +(wearGlb.length / 1024).toFixed(1),
    tris: Math.round((frameMerged.attributes.position.count + lensMerged.attributes.position.count) / 3),
  };
}

/**
 * Builds high-detail burnished Chelsea Boots (anatomical last, Goodyear stitched welt,
 * elastic gore side panels, stacked heel, lugged outsole, heel pull tab) with embedded
 * Poly Haven CC0 `brown_leather` diffuse + normal + roughness maps.
 */
async function buildChelseaBootAssets(pbrTex) {
  const buildSingleBootParts = (side, cx, cz, segs) => {
    const upperParts = [];
    const accentParts = [];

    // 1. Sculpted anatomical boot vamp & ankle shaft (lofted cleanly around foot + ankle)
    const vampRings = [
      { y: 0.028, rx: 0.064, rzFront: 0.168, rzBack: 0.106, cx, cz: cz + 0.008 },
      { y: 0.054, rx: 0.066, rzFront: 0.156, rzBack: 0.104, cx, cz: cz + 0.005 },
      { y: 0.082, rx: 0.061, rzFront: 0.118, rzBack: 0.098, cx, cz: cz - 0.004 },
      { y: 0.114, rx: 0.056, rzFront: 0.072, rzBack: 0.080, cx, cz: cz - 0.018 },
      { y: 0.154, rx: 0.055, rzFront: 0.062, rzBack: 0.068, cx, cz: cz - 0.024 },
      { y: 0.194, rx: 0.057, rzFront: 0.062, rzBack: 0.066, cx, cz: cz - 0.025 },
      { y: 0.224, rx: 0.059, rzFront: 0.064, rzBack: 0.067, cx, cz: cz - 0.025 },
    ];
    upperParts.push(buildContouredTube(vampRings, segs, { uvScaleU: 2.0, uvScaleV: 1.6, closeBottom: true }));

    // Rounded anatomical almond toe cap
    const toeCap = new THREE.SphereGeometry(0.060, segs, 14);
    toeCap.scale(1.04, 0.56, 1.38);
    toeCap.translate(cx, 0.052, cz + 0.114);
    upperParts.push(toeCap);

    // Heel pull tab loop
    const pullTab = new THREE.TorusGeometry(0.014, 0.0038, 8, 16);
    pullTab.rotateY(Math.PI / 2);
    pullTab.translate(cx, 0.232, cz - 0.088);
    accentParts.push(pullTab);

    // Elastic side gore panels (signature Chelsea boot gussets on medial + lateral sides)
    for (const s of [-1, 1]) {
      const gore = new THREE.BoxGeometry(0.009, 0.095, 0.056);
      gore.translate(cx + s * 0.055, 0.168, cz - 0.022);
      accentParts.push(gore);
    }

    // Goodyear stitched welt rim
    const weltRings = [
      { y: 0.021, rx: 0.069, rzFront: 0.174, rzBack: 0.112, cx, cz: cz + 0.008 },
      { y: 0.031, rx: 0.068, rzFront: 0.172, rzBack: 0.110, cx, cz: cz + 0.008 },
    ];
    accentParts.push(buildContouredTube(weltRings, segs, { uvScaleU: 3.0, uvScaleV: 0.3 }));

    // Lugged rubber outsole + stacked leather block heel
    const soleRings = [
      { y: 0.0, rx: 0.067, rzFront: 0.172, rzBack: 0.110, cx, cz: cz + 0.008 },
      { y: 0.022, rx: 0.068, rzFront: 0.173, rzBack: 0.111, cx, cz: cz + 0.008 },
    ];
    accentParts.push(buildContouredTube(soleRings, segs, { closeBottom: true, closeTop: true }));

    // Raised tread lugs on bottom of outsole (visible in Sole Inspection preset!)
    for (let k = 0; k < 5; k++) {
      const lug = new THREE.BoxGeometry(0.082, 0.007, 0.015);
      lug.translate(cx, 0.003, cz + 0.045 + k * 0.026);
      accentParts.push(lug);
    }
    const heelBlock = new THREE.CylinderGeometry(0.052, 0.054, 0.030, 20);
    heelBlock.scale(1.06, 1, 1.18);
    heelBlock.translate(cx, 0.015, cz - 0.050);
    accentParts.push(heelBlock);

    return { upperParts, accentParts };
  };

  const buildBootGlb = async (isWearable, segs) => {
    const left = buildSingleBootParts(1, isWearable ? 0.088 : 0.095, isWearable ? 0.072 : 0.0, segs);
    const right = buildSingleBootParts(-1, isWearable ? -0.088 : -0.095, isWearable ? 0.072 : 0.02, segs);
    const upperGeo = mergeNormalized([...left.upperParts, ...right.upperParts]);
    const accentGeo = mergeNormalized([...left.accentParts, ...right.accentParts]);

    const upperMat = new THREE.MeshStandardMaterial({
      name: 'primary_tint_leather',
      color: 0xd8c4b2, // Neutral warm tint multiplied over Poly Haven brown_leather diffuse
      roughness: 0.55,
      metalness: 0.05,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      name: 'accent_sole_elastic',
      color: 0x1d1814,
      roughness: 0.82,
      metalness: 0.04,
    });

    const scene = new THREE.Scene();
    if (isWearable) {
      addSizeEaseMorphTarget(upperGeo, 0.011);
      addSizeEaseMorphTarget(accentGeo, 0.006);
      applyValidSkinning(upperGeo, 'footwear');
      applyValidSkinning(accentGeo, 'footwear');
      const { rootBone, skeleton } = buildCanonicalSkeleton();
      scene.add(rootBone);
      const uMesh = new THREE.SkinnedMesh(upperGeo, upperMat);
      uMesh.name = 'ChelseaBootLeatherUpper';
      uMesh.bind(skeleton);
      const aMesh = new THREE.SkinnedMesh(accentGeo, accentMat);
      aMesh.name = 'ChelseaBootWeltOutsole';
      aMesh.bind(skeleton);
      scene.add(uMesh, aMesh);
    } else {
      const uMesh = new THREE.Mesh(upperGeo, upperMat);
      uMesh.name = 'ChelseaBootLeatherUpper';
      const aMesh = new THREE.Mesh(accentGeo, accentMat);
      aMesh.name = 'ChelseaBootWeltOutsole';
      scene.add(uMesh, aMesh);
    }

    return {
      glb: await exportGlbWithEmbeddedJpegs(scene, {
        primary_tint_leather: {
          key: 'polyhaven_brown_leather',
          diff: pbrTex.brown_leather.diff,
          nor: pbrTex.brown_leather.nor,
          rough: pbrTex.brown_leather.rough,
          normalScale: 0.9,
        },
      }),
      tris: Math.round((upperGeo.attributes.position.count + accentGeo.attributes.position.count) / 3),
    };
  };

  const dispFull = await buildBootGlb(false, 28);
  const dispLod = await buildBootGlb(false, 16);
  const wearFull = await buildBootGlb(true, 28);
  const wearLod = await buildBootGlb(true, 16);

  await fs.writeFile(path.join(MODEL_DIR, 'chelsea-boot.glb'), dispFull.glb);
  await fs.writeFile(path.join(MODEL_DIR, 'chelsea-boot.lod.glb'), dispLod.glb);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-chelsea-boots.glb'), wearFull.glb);
  await fs.writeFile(path.join(GARMENT_DIR, 'wearable-chelsea-boots.lod.glb'), wearLod.glb);

  return {
    displayKB: +(dispFull.glb.length / 1024).toFixed(1),
    wearableKB: +(wearFull.glb.length / 1024).toFixed(1),
    tris: wearFull.tris,
  };
}

/**
 * Builds the 5 tailored wearable garments skinned to exact VALID T-pose envelopes,
 * with embedded real Poly Haven CC0 scanned fabric diffuse + normal + roughness PBR maps.
 */
async function buildTailoredGarmentAssets(pbrTex) {
  const results = [];

  // Shared VALID T-pose horizontal sleeve geometry (aligned directly to LeftArm/RightArm at y~1.415)
  const makeSleeves = (lengthX, radiusMult, segs) => {
    const sections = [
      { x: 0.165, cy: 1.408, cz: 0.008, ry: 0.088 * radiusMult, rz: 0.084 * radiusMult },
      { x: 0.250, cy: 1.412, cz: 0.004, ry: 0.076 * radiusMult, rz: 0.072 * radiusMult },
      { x: 0.360, cy: 1.418, cz: -0.002, ry: 0.068 * radiusMult, rz: 0.065 * radiusMult },
      { x: 0.455, cy: 1.422, cz: -0.006, ry: 0.062 * radiusMult, rz: 0.060 * radiusMult },
      { x: lengthX, cy: 1.422, cz: -0.007, ry: 0.056 * radiusMult, rz: 0.054 * radiusMult },
    ];
    return [buildHorizontalSleeve(1, sections, segs), buildHorizontalSleeve(-1, sections, segs)];
  };

  // Helper to assemble + export a garment GLB (wearable + optional standalone display)
  const buildGarment = async (spec, buildGeometryFn) => {
    const makeOne = async (segs, isStandalone) => {
      const { primaryGeos, accentGeos } = buildGeometryFn(segs, isStandalone);
      const primaryGeo = mergeNormalized(primaryGeos);
      const accentGeo = mergeNormalized(accentGeos);

      const primaryMat = new THREE.MeshStandardMaterial({
        name: 'primary_tint_fabric',
        color: spec.baseTintHex,
        roughness: spec.roughness,
        metalness: 0.03,
        side: THREE.DoubleSide,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        name: spec.accentMatName,
        color: spec.accentHex,
        roughness: spec.accentRoughness,
        metalness: spec.accentMetalness,
        side: THREE.DoubleSide,
      });

      const scene = new THREE.Scene();
      if (isStandalone) {
        // Center standalone display model cleanly on pedestal (minY = 0)
        const box = new THREE.Box3();
        primaryGeo.computeBoundingBox();
        accentGeo.computeBoundingBox();
        box.union(primaryGeo.boundingBox).union(accentGeo.boundingBox);
        const shiftY = -box.min.y;
        primaryGeo.translate(0, shiftY, 0);
        accentGeo.translate(0, shiftY, 0);
        const pMesh = new THREE.Mesh(primaryGeo, primaryMat);
        pMesh.name = `${spec.meshName}Body`;
        const aMesh = new THREE.Mesh(accentGeo, accentMat);
        aMesh.name = `${spec.meshName}Trim`;
        scene.add(pMesh, aMesh);
      } else {
        addSizeEaseMorphTarget(primaryGeo, 0.018);
        addSizeEaseMorphTarget(accentGeo, 0.010);
        applyValidSkinning(primaryGeo, spec.skinMode);
        applyValidSkinning(accentGeo, spec.skinMode);
        const { rootBone, skeleton } = buildCanonicalSkeleton();
        scene.add(rootBone);
        const pMesh = new THREE.SkinnedMesh(primaryGeo, primaryMat);
        pMesh.name = `${spec.meshName}Body`;
        pMesh.bind(skeleton);
        const aMesh = new THREE.SkinnedMesh(accentGeo, accentMat);
        aMesh.name = `${spec.meshName}Trim`;
        aMesh.bind(skeleton);
        scene.add(pMesh, aMesh);
      }

      const texEntry = pbrTex[spec.pbrKey];
      const glb = await exportGlbWithEmbeddedJpegs(scene, {
        primary_tint_fabric: {
          key: `polyhaven_${spec.pbrKey}`,
          diff: texEntry.diff,
          nor: texEntry.nor,
          rough: texEntry.rough,
          normalScale: spec.normalScale ?? 0.85,
        },
      });
      return {
        glb,
        tris: Math.round((primaryGeo.attributes.position.count + accentGeo.attributes.position.count) / 3),
      };
    };

    const full = await makeOne(36, false);
    const lod = await makeOne(20, false);
    await fs.writeFile(path.join(GARMENT_DIR, spec.wearableFile), full.glb);
    await fs.writeFile(path.join(GARMENT_DIR, spec.lodWearableFile), lod.glb);

    if (spec.standaloneFile) {
      const sFull = await makeOne(32, true);
      const sLod = await makeOne(18, true);
      await fs.writeFile(path.join(MODEL_DIR, spec.standaloneFile), sFull.glb);
      await fs.writeFile(path.join(MODEL_DIR, spec.standaloneLodFile), sLod.glb);
    }

    results.push({
      id: spec.id,
      file: spec.wearableFile,
      fullKB: +(full.glb.length / 1024).toFixed(1),
      lodKB: +(lod.glb.length / 1024).toFixed(1),
      tris: full.tris,
      pbrTexture: spec.pbrKey,
    });
  };

  // 1. Shemma Tailored Overcoat (Poly Haven `caban` heavyweight wool + tibeb woven cuffs & lapels)
  await buildGarment(
    {
      id: 'garment-shemma-overcoat',
      meshName: 'ShemmaOvercoat',
      wearableFile: 'wearable-shemma-overcoat.glb',
      lodWearableFile: 'wearable-shemma-overcoat.lod.glb',
      standaloneFile: 'shemma-overcoat.glb',
      standaloneLodFile: 'shemma-overcoat.lod.glb',
      skinMode: 'upper',
      pbrKey: 'caban',
      baseTintHex: 0xe9e1d2,
      roughness: 0.88,
      accentMatName: 'accent_tibeb_horn',
      accentHex: 0xb68d4a,
      accentRoughness: 0.48,
      accentMetalness: 0.35,
    },
    (segs, isStandalone) => {
      const coatRings = [
        { y: 0.56, rx: 0.255, rzFront: 0.235, rzBack: 0.175, cz: 0.032, pleatAmp: 0.008, pleatFreq: 6 },
        { y: 0.74, rx: 0.232, rzFront: 0.222, rzBack: 0.160, cz: 0.032, pleatAmp: 0.005, pleatFreq: 6 },
        { y: 0.94, rx: 0.214, rzFront: 0.212, rzBack: 0.150, cz: 0.030 },
        { y: 1.08, rx: 0.194, rzFront: 0.208, rzBack: 0.135, cz: 0.036 },
        { y: 1.24, rx: 0.212, rzFront: 0.218, rzBack: 0.136, cz: 0.042 },
        { y: 1.38, rx: 0.226, rzFront: 0.195, rzBack: 0.128, cz: 0.036 },
        { y: 1.46, rx: 0.145, rzFront: 0.120, rzBack: 0.105, cz: 0.034 },
      ];
      const primaryGeos = [
        buildContouredTube(coatRings, segs, { openFrontHalfAngle: 0.24, uvScaleU: 2.5, uvScaleV: 2.8 }),
        ...(!isStandalone
          ? makeSleeves(0.585, 1.15, Math.max(14, Math.floor(segs * 0.6)))
          : [
              // Draped vertical sleeves for standalone gallery display
              buildContouredTube(
                [
                  { y: 0.86, rx: 0.068, rz: 0.068, cx: 0.255, cz: 0.02 },
                  { y: 1.14, rx: 0.075, rz: 0.075, cx: 0.242, cz: 0.025 },
                  { y: 1.38, rx: 0.088, rz: 0.086, cx: 0.210, cz: 0.032 },
                ],
                18,
              ),
              buildContouredTube(
                [
                  { y: 0.86, rx: 0.068, rz: 0.068, cx: -0.255, cz: 0.02 },
                  { y: 1.14, rx: 0.075, rz: 0.075, cx: -0.242, cz: 0.025 },
                  { y: 1.38, rx: 0.088, rz: 0.086, cx: -0.210, cz: 0.032 },
                ],
                18,
              ),
            ]),
      ];

      // Standing tailored collar
      const collar = buildContouredTube(
        [
          { y: 1.44, rx: 0.118, rzFront: 0.112, rzBack: 0.102, cz: 0.036 },
          { y: 1.505, rx: 0.112, rzFront: 0.108, rzBack: 0.098, cz: 0.038 },
        ],
        24,
        { openFrontHalfAngle: 0.42 },
      );
      primaryGeos.push(collar);

      // Notched architectural lapels
      for (const s of [-1, 1]) {
        const lapel = new THREE.BoxGeometry(0.068, 0.26, 0.016);
        lapel.rotateZ(s * 0.22);
        lapel.rotateY(-s * 0.24);
        lapel.translate(s * 0.092, 1.32, 0.215);
        primaryGeos.push(lapel);
      }

      // Accent: hand-woven Ethiopian tibeb hem border + waist belt sash + brass/horn buttons
      const accentGeos = [
        buildContouredTube(
          [
            { y: 0.562, rx: 0.259, rzFront: 0.239, rzBack: 0.179, cz: 0.032 },
            { y: 0.618, rx: 0.252, rzFront: 0.234, rzBack: 0.174, cz: 0.032 },
          ],
          segs,
          { openFrontHalfAngle: 0.24 },
        ),
        buildContouredTube(
          [
            { y: 1.045, rx: 0.200, rzFront: 0.214, rzBack: 0.141, cz: 0.036 },
            { y: 1.095, rx: 0.199, rzFront: 0.213, rzBack: 0.140, cz: 0.036 },
          ],
          segs,
          { openFrontHalfAngle: 0.22 },
        ),
      ];
      for (const yBtn of [1.14, 1.02, 0.90]) {
        for (const s of [-1, 1]) {
          const btn = new THREE.CylinderGeometry(0.011, 0.011, 0.006, 14);
          btn.rotateX(Math.PI / 2);
          btn.translate(s * 0.068, yBtn, 0.244);
          accentGeos.push(btn);
        }
      }
      return { primaryGeos, accentGeos };
    },
  );

  // 2. Obsidian Double-Breasted Blazer (Poly Haven `caban` deep charcoal suiting wool)
  await buildGarment(
    {
      id: 'garment-obsidian-blazer',
      meshName: 'ObsidianBlazer',
      wearableFile: 'wearable-obsidian-blazer.glb',
      lodWearableFile: 'wearable-obsidian-blazer.lod.glb',
      standaloneFile: 'obsidian-blazer.glb',
      standaloneLodFile: 'obsidian-blazer.lod.glb',
      skinMode: 'upper',
      pbrKey: 'caban',
      baseTintHex: 0x2c2a28,
      roughness: 0.78,
      accentMatName: 'accent_brass_buttons',
      accentHex: 0xc5a25b,
      accentRoughness: 0.28,
      accentMetalness: 0.85,
    },
    (segs, isStandalone) => {
      const blazerRings = [
        { y: 0.86, rx: 0.214, rzFront: 0.210, rzBack: 0.148, cz: 0.030 },
        { y: 0.98, rx: 0.198, rzFront: 0.206, rzBack: 0.140, cz: 0.032 },
        { y: 1.10, rx: 0.188, rzFront: 0.204, rzBack: 0.132, cz: 0.036 },
        { y: 1.24, rx: 0.206, rzFront: 0.214, rzBack: 0.134, cz: 0.040 },
        { y: 1.38, rx: 0.222, rzFront: 0.192, rzBack: 0.126, cz: 0.035 },
        { y: 1.45, rx: 0.142, rzFront: 0.118, rzBack: 0.102, cz: 0.034 },
      ];
      const primaryGeos = [
        buildContouredTube(blazerRings, segs, { openFrontHalfAngle: 0.18, uvScaleU: 2.2, uvScaleV: 2.0 }),
        ...(!isStandalone
          ? makeSleeves(0.575, 1.08, Math.max(14, Math.floor(segs * 0.6)))
          : [
              buildContouredTube(
                [
                  { y: 0.94, rx: 0.062, rz: 0.062, cx: 0.242, cz: 0.02 },
                  { y: 1.18, rx: 0.070, rz: 0.070, cx: 0.232, cz: 0.025 },
                  { y: 1.38, rx: 0.082, rz: 0.082, cx: 0.205, cz: 0.032 },
                ],
                18,
              ),
              buildContouredTube(
                [
                  { y: 0.94, rx: 0.062, rz: 0.062, cx: -0.242, cz: 0.02 },
                  { y: 1.18, rx: 0.070, rz: 0.070, cx: -0.232, cz: 0.025 },
                  { y: 1.38, rx: 0.082, rz: 0.082, cx: -0.205, cz: 0.032 },
                ],
                18,
              ),
            ]),
      ];

      // Peak lapels + pocket flaps
      for (const s of [-1, 1]) {
        const lapel = new THREE.BoxGeometry(0.064, 0.24, 0.014);
        lapel.rotateZ(s * 0.20);
        lapel.rotateY(-s * 0.22);
        lapel.translate(s * 0.085, 1.31, 0.214);
        primaryGeos.push(lapel);

        const pocket = new THREE.BoxGeometry(0.095, 0.028, 0.012);
        pocket.rotateY(-s * 0.35);
        pocket.translate(s * 0.125, 0.98, 0.202);
        primaryGeos.push(pocket);
      }

      // 6 double-breasted brushed brass buttons + chest welt pocket trim
      const accentGeos = [];
      for (const yBtn of [1.14, 1.04, 0.94]) {
        for (const s of [-1, 1]) {
          const btn = new THREE.CylinderGeometry(0.010, 0.010, 0.006, 14);
          btn.rotateX(Math.PI / 2);
          btn.translate(s * 0.056, yBtn, 0.240);
          accentGeos.push(btn);
        }
      }
      const breastWelt = new THREE.BoxGeometry(0.072, 0.012, 0.008);
      breastWelt.rotateY(-0.25);
      breastWelt.translate(0.105, 1.25, 0.238);
      accentGeos.push(breastWelt);
      return { primaryGeos, accentGeos };
    },
  );

  // 3. Addis Fine Linen Tunic Shirt (Poly Haven `hessian_230` crisp natural woven linen)
  await buildGarment(
    {
      id: 'garment-linen-tunic-shirt',
      meshName: 'LinenTunicShirt',
      wearableFile: 'wearable-linen-tunic-shirt.glb',
      lodWearableFile: 'wearable-linen-tunic-shirt.lod.glb',
      skinMode: 'upper',
      pbrKey: 'hessian_230',
      baseTintHex: 0xf4eee2,
      roughness: 0.86,
      accentMatName: 'accent_pearl_placket',
      accentHex: 0xc29e5f,
      accentRoughness: 0.34,
      accentMetalness: 0.45,
    },
    (segs) => {
      const shirtRings = [
        { y: 0.90, rx: 0.194, rzFront: 0.196, rzBack: 0.132, cz: 0.026 },
        { y: 1.04, rx: 0.174, rzFront: 0.192, rzBack: 0.122, cz: 0.032 },
        { y: 1.20, rx: 0.186, rzFront: 0.200, rzBack: 0.122, cz: 0.038 },
        { y: 1.35, rx: 0.205, rzFront: 0.180, rzBack: 0.114, cz: 0.032 },
        { y: 1.44, rx: 0.122, rzFront: 0.106, rzBack: 0.095, cz: 0.033 },
        { y: 1.485, rx: 0.096, rzFront: 0.092, rzBack: 0.088, cz: 0.035 },
      ];
      const primaryGeos = [
        buildContouredTube(shirtRings, segs, { openFrontHalfAngle: 0.04, uvScaleU: 2.2, uvScaleV: 2.0 }),
        ...makeSleeves(0.560, 0.98, Math.max(14, Math.floor(segs * 0.55))),
      ];

      // Front center stitched placket + mandarin collar piping + pearl buttons
      const accentGeos = [];
      const placket = new THREE.BoxGeometry(0.028, 0.34, 0.010);
      placket.translate(0, 1.26, 0.228);
      accentGeos.push(placket);
      for (const yBtn of [1.41, 1.34, 1.27, 1.20, 1.13]) {
        const btn = new THREE.CylinderGeometry(0.006, 0.006, 0.005, 12);
        btn.rotateX(Math.PI / 2);
        btn.translate(0, yBtn, 0.236);
        accentGeos.push(btn);
      }
      return { primaryGeos, accentGeos };
    },
  );

  // 4. Entoto High-Waist Pleated Trousers (Poly Haven `denim_fabric_03` diagonal tailored twill)
  await buildGarment(
    {
      id: 'garment-pleated-trousers',
      meshName: 'PleatedTrousers',
      wearableFile: 'wearable-pleated-trousers.glb',
      lodWearableFile: 'wearable-pleated-trousers.lod.glb',
      skinMode: 'bottom',
      pbrKey: 'denim_fabric_03',
      baseTintHex: 0x3b3530,
      roughness: 0.84,
      accentMatName: 'accent_waistband_buckle',
      accentHex: 0xb68d4a,
      accentRoughness: 0.30,
      accentMetalness: 0.82,
    },
    (segs) => {
      const hipRings = [
        { y: 0.80, rx: 0.205, rzFront: 0.190, rzBack: 0.136, cz: 0.022 },
        { y: 0.92, rx: 0.198, rzFront: 0.192, rzBack: 0.138, cz: 0.024, pleatAmp: 0.005, pleatFreq: 6 },
        { y: 1.03, rx: 0.172, rzFront: 0.184, rzBack: 0.122, cz: 0.030 },
      ];
      const makeLeg = (cxSign) => {
        const legRings = [
          { y: 0.11, rx: 0.074, rzFront: 0.088, rzBack: 0.084, cx: cxSign * 0.086, cz: 0.025 },
          { y: 0.30, rx: 0.078, rzFront: 0.090, rzBack: 0.086, cx: cxSign * 0.088, cz: 0.024 },
          { y: 0.52, rx: 0.086, rzFront: 0.098, rzBack: 0.092, cx: cxSign * 0.092, cz: 0.024 },
          { y: 0.72, rx: 0.104, rzFront: 0.118, rzBack: 0.108, cx: cxSign * 0.096, cz: 0.024 },
          { y: 0.85, rx: 0.112, rzFront: 0.130, rzBack: 0.116, cx: cxSign * 0.096, cz: 0.022 },
        ];
        return buildContouredTube(legRings, Math.max(18, Math.floor(segs * 0.65)), { uvScaleU: 1.6, uvScaleV: 2.4 });
      };
      const primaryGeos = [
        buildContouredTube(hipRings, segs, { uvScaleU: 2.0, uvScaleV: 1.0 }),
        makeLeg(1),
        makeLeg(-1),
      ];

      // Structured waistband + brass side adjusters & center clasp
      const accentGeos = [
        buildContouredTube(
          [
            { y: 1.01, rx: 0.176, rzFront: 0.188, rzBack: 0.126, cz: 0.030 },
            { y: 1.055, rx: 0.174, rzFront: 0.186, rzBack: 0.124, cz: 0.030 },
          ],
          segs,
        ),
      ];
      const clasp = new THREE.BoxGeometry(0.034, 0.022, 0.010);
      clasp.translate(0, 1.032, 0.218);
      accentGeos.push(clasp);
      return { primaryGeos, accentGeos };
    },
  );

  // 5. Axum Sculpted Column Midi Dress (Poly Haven `crepe_satin` ivory draped crepe + gold tibeb sash & hem)
  await buildGarment(
    {
      id: 'garment-habesha-midi-dress',
      meshName: 'HabeshaMidiDress',
      wearableFile: 'wearable-habesha-midi-dress.glb',
      lodWearableFile: 'wearable-habesha-midi-dress.lod.glb',
      skinMode: 'dress',
      pbrKey: 'crepe_satin',
      baseTintHex: 0xf7f1e6,
      roughness: 0.62,
      accentMatName: 'accent_gold_tibeb',
      accentHex: 0xc89f54,
      accentRoughness: 0.34,
      accentMetalness: 0.62,
    },
    (segs) => {
      const dressRings = [
        { y: 0.36, rx: 0.275, rzFront: 0.255, rzBack: 0.220, cz: 0.028, pleatAmp: 0.014, pleatFreq: 10 },
        { y: 0.56, rx: 0.245, rzFront: 0.228, rzBack: 0.195, cz: 0.028, pleatAmp: 0.010, pleatFreq: 10 },
        { y: 0.76, rx: 0.220, rzFront: 0.208, rzBack: 0.168, cz: 0.026, pleatAmp: 0.006, pleatFreq: 10 },
        { y: 0.94, rx: 0.205, rzFront: 0.202, rzBack: 0.145, cz: 0.026 },
        { y: 1.06, rx: 0.172, rzFront: 0.190, rzBack: 0.122, cz: 0.032 },
        { y: 1.22, rx: 0.184, rzFront: 0.202, rzBack: 0.122, cz: 0.038 },
        { y: 1.36, rx: 0.178, rzFront: 0.170, rzBack: 0.112, cz: 0.034 },
        { y: 1.43, rx: 0.128, rzFront: 0.114, rzBack: 0.100, cz: 0.034 },
      ];
      const primaryGeos = [
        buildContouredTube(dressRings, segs, { uvScaleU: 2.6, uvScaleV: 3.2 }),
      ];

      // Embroidered Ethiopian golden tibeb hem border + sculpted waist sash + neckline trim
      const accentGeos = [
        buildContouredTube(
          [
            { y: 0.362, rx: 0.279, rzFront: 0.259, rzBack: 0.224, cz: 0.028, pleatAmp: 0.014, pleatFreq: 10 },
            { y: 0.425, rx: 0.268, rzFront: 0.248, rzBack: 0.214, cz: 0.028, pleatAmp: 0.012, pleatFreq: 10 },
          ],
          segs,
        ),
        buildContouredTube(
          [
            { y: 1.045, rx: 0.177, rzFront: 0.195, rzBack: 0.127, cz: 0.032 },
            { y: 1.095, rx: 0.176, rzFront: 0.194, rzBack: 0.126, cz: 0.032 },
          ],
          segs,
        ),
        buildContouredTube(
          [
            { y: 1.415, rx: 0.132, rzFront: 0.118, rzBack: 0.104, cz: 0.034 },
            { y: 1.440, rx: 0.128, rzFront: 0.114, rzBack: 0.100, cz: 0.034 },
          ],
          segs,
        ),
      ];
      return { primaryGeos, accentGeos };
    },
  );

  return results;
}

async function main() {
  await MeshoptDecoder.ready;
  await fs.mkdir(AVATAR_DIR, { recursive: true });
  await fs.mkdir(THUMB_DIR, { recursive: true });
  await fs.mkdir(GARMENT_DIR, { recursive: true });
  await fs.mkdir(MODEL_DIR, { recursive: true });
  await fs.mkdir(TEX_DIR, { recursive: true });

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  console.log('1/5 Downloading 6 real high-resolution VALID human avatars & portraits (MIT License)...');
  const avatarRegistry = [];
  for (const av of VALID_AVATAR_SOURCES) {
    const modelUrl = `${VALID_BASE}/${av.sourceModel}`;
    const imgUrl = `${VALID_BASE}/${av.sourceImage}`;
    const glbPath = path.join(AVATAR_DIR, `${av.id}.glb`);
    const lodPath = path.join(AVATAR_DIR, `${av.id}.lod.glb`);
    const thumbPath = path.join(THUMB_DIR, `${av.id}.jpg`);

    const glbBuf = await downloadBuffer(modelUrl, glbPath);
    // VALID GLBs are already EXT_meshopt_compression + EXT_texture_webp (~1.7 MB); mirror to .lod.glb for loader symmetry
    await fs.writeFile(lodPath, glbBuf);
    await downloadBuffer(imgUrl, thumbPath);

    // Inspect exact triangle count & bone count from real downloaded binary
    const parsed = await new Promise((r, j) =>
      loader.parse(glbBuf.buffer.slice(glbBuf.byteOffset, glbBuf.byteOffset + glbBuf.byteLength), '', r, j),
    );
    let tris = 0;
    const boneSet = new Set();
    parsed.scene.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const idx = o.geometry.index;
        tris += idx ? idx.count / 3 : o.geometry.attributes.position.count / 3;
      }
      if (o.isBone && o.name) boneSet.add(o.name);
    });

    avatarRegistry.push({
      id: av.id,
      name: av.name,
      originNote: av.originNote,
      genderPresentation: av.genderPresentation,
      bodyShape: av.bodyShape,
      heightCm: av.heightCm,
      skinTone: av.skinTone,
      file: `${av.id}.glb`,
      lodFile: `${av.id}.lod.glb`,
      thumbnail: `${av.id}.jpg`,
      fullKB: +(glbBuf.length / 1024).toFixed(1),
      lodKB: +(glbBuf.length / 1024).toFixed(1),
      triangles: Math.round(tris),
      boneCount: boneSet.size,
      skeletonId: RIG_ID,
      rigVersion: RIG_VERSION,
      source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
      sourceUrl: modelUrl,
      creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
      license: 'MIT',
      licenseUrl: 'https://raw.githubusercontent.com/c-frame/valid-avatars-glb/main/LICENSE',
      verified: true,
    });
  }

  console.log('2/5 Downloading real Khronos Footwear (Shopify CC-BY-4.0) & Sunglasses (Eric Chadwick CC-BY-4.0)...');
  const shopifyShoeUrl = `${KHRONOS_BASE}/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb`;
  const khronosSungUrl = `${KHRONOS_BASE}/SunglassesKhronos/glTF-Binary/SunglassesKhronos.glb`;
  const [shopifyShoeBuf, khronosSungBuf] = await Promise.all([
    downloadBuffer(shopifyShoeUrl),
    downloadBuffer(khronosSungUrl),
  ]);

  console.log('3/5 Downloading Poly Haven CC0 1K scanned fabric & leather PBR textures...');
  const pbrTex = {};
  for (const [key, urls] of Object.entries(POLYHAVEN_TEXTURES)) {
    const [diff, nor, rough] = await Promise.all([
      downloadBuffer(urls.diff, path.join(TEX_DIR, `${key}_diff.jpg`)),
      downloadBuffer(urls.nor, path.join(TEX_DIR, `${key}_nor.jpg`)),
      downloadBuffer(urls.rough, path.join(TEX_DIR, `${key}_rough.jpg`)),
    ]);
    pbrTex[key] = { diff, nor, rough };
  }

  console.log('4/5 Building paired dual-foot Shopify Sneakers, Head-rigged Khronos Sunglasses, Burnished Chelsea Boots & 5 PBR-textured Tailored Garments...');
  const sneakerStats = await buildShopifySneakerAssets(shopifyShoeBuf, loader);
  const sungStats = await buildKhronosSunglassesAssets(khronosSungBuf, loader);
  const bootStats = await buildChelseaBootAssets(pbrTex);
  const garmentStats = await buildTailoredGarmentAssets(pbrTex);

  console.log('5/5 Writing provenance & license registers...');
  const garmentRegistry = [
    ...garmentStats.map((g) => {
      const meta = {
        'garment-shemma-overcoat': {
          productId: 'prod-shemma-coat',
          slot: 'outerwear',
          label: 'Shemma Tailored Overcoat',
          pbrSource: 'Poly Haven caban wool (CC0-1.0)',
        },
        'garment-obsidian-blazer': {
          productId: 'prod-obsidian-blazer',
          slot: 'outerwear',
          label: 'Obsidian Double-Breasted Blazer',
          pbrSource: 'Poly Haven caban suiting wool (CC0-1.0)',
        },
        'garment-linen-tunic-shirt': {
          productId: 'prod-addis-linen-shirt',
          slot: 'top',
          label: 'Addis Fine Linen Tunic Shirt',
          pbrSource: 'Poly Haven hessian_230 natural linen (CC0-1.0)',
        },
        'garment-pleated-trousers': {
          productId: 'prod-entoto-trousers',
          slot: 'bottom',
          label: 'Entoto High-Waist Pleated Trousers',
          pbrSource: 'Poly Haven denim_fabric_03 diagonal twill (CC0-1.0)',
        },
        'garment-habesha-midi-dress': {
          productId: 'prod-axum-column-dress',
          slot: 'dress',
          label: 'Axum Sculpted Column Midi Dress',
          pbrSource: 'Poly Haven crepe_satin draped silk-crepe (CC0-1.0)',
        },
      }[g.id];
      return {
        id: g.id,
        productId: meta.productId,
        slot: meta.slot,
        label: meta.label,
        file: g.file,
        lodFile: g.file.replace('.glb', '.lod.glb'),
        fullKB: g.fullKB,
        lodKB: g.lodKB,
        triangles: g.tris,
        skeletonId: RIG_ID,
        rigVersion: RIG_VERSION,
        source: `Gebeya Tailored Mesh + ${meta.pbrSource}`,
        sourceUrl: `https://polyhaven.com/a/${g.pbrTexture}`,
        creator: 'Gebeya Atelier Geometry + Poly Haven PBR Scans',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        verified: true,
      };
    }),
    {
      id: 'garment-chelsea-boots',
      productId: 'prod-chelsea-boot',
      slot: 'footwear',
      label: 'Entoto Burnished Chelsea Boot (Pair)',
      file: 'wearable-chelsea-boots.glb',
      lodFile: 'wearable-chelsea-boots.lod.glb',
      fullKB: bootStats.wearableKB,
      lodKB: bootStats.wearableKB,
      triangles: bootStats.tris,
      skeletonId: RIG_ID,
      rigVersion: RIG_VERSION,
      source: 'Gebeya Anatomical Chelsea Boot + Poly Haven brown_leather PBR Scan (CC0-1.0)',
      sourceUrl: 'https://polyhaven.com/a/brown_leather',
      creator: 'Gebeya Atelier Geometry + Poly Haven PBR Scans',
      license: 'CC0-1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      verified: true,
    },
    {
      id: 'garment-court-sneakers',
      productId: 'prod-alabaster-sneaker',
      slot: 'footwear',
      label: 'Alabaster Sculpted Court Sneaker (Shopify MaterialsVariantsShoe Pair)',
      file: 'wearable-court-sneakers.glb',
      lodFile: 'wearable-court-sneakers.lod.glb',
      fullKB: sneakerStats.wearableKB,
      lodKB: sneakerStats.wearableKB,
      triangles: sneakerStats.tris,
      skeletonId: RIG_ID,
      rigVersion: RIG_VERSION,
      source: 'KhronosGroup/glTF-Sample-Assets — MaterialsVariantsShoe (paired & dual-foot rigged)',
      sourceUrl: shopifyShoeUrl,
      creator: 'Shopify (2021)',
      license: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
      verified: true,
    },
    {
      id: 'garment-horizon-sunglasses',
      productId: 'prod-horizon-sunglasses',
      slot: 'accessory',
      label: 'Horizon Sculpted Sunglasses (Khronos Sunglasses)',
      file: 'wearable-horizon-sunglasses.glb',
      lodFile: 'wearable-horizon-sunglasses.lod.glb',
      fullKB: sungStats.wearableKB,
      lodKB: sungStats.wearableKB,
      triangles: sungStats.tris,
      skeletonId: RIG_ID,
      rigVersion: RIG_VERSION,
      source: 'KhronosGroup/glTF-Sample-Assets — SunglassesKhronos (Head-bone rigged)',
      sourceUrl: khronosSungUrl,
      creator: 'Eric Chadwick / Darmstadt Graphics Group GmbH (2024)',
      license: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
      verified: true,
    },
  ];

  const tryOnRegister = {
    schemaVersion: '2.0.0',
    canonicalSkeletonId: RIG_ID,
    canonicalRigVersion: RIG_VERSION,
    coreBones: CANONICAL_VALID_BONES.map((b) => b.name),
    generatedAt: new Date().toISOString(),
    avatars: avatarRegistry,
    garments: garmentRegistry,
  };
  await fs.writeFile(TRYON_REGISTER_PATH, JSON.stringify(tryOnRegister, null, 2));

  // Update standalone model register provenance for upgraded models
  try {
    const existingModelReg = JSON.parse(await fs.readFile(MODEL_REGISTER_PATH, 'utf8'));
    if (Array.isArray(existingModelReg.models)) {
      for (const m of existingModelReg.models) {
        if (m.file === 'court-sneaker.glb') {
          m.source = 'KhronosGroup/glTF-Sample-Assets — MaterialsVariantsShoe (paired)';
          m.creator = 'Shopify (2021)';
          m.license = 'CC-BY-4.0';
          m.licenseUrl = 'https://creativecommons.org/licenses/by/4.0/legalcode';
        } else if (m.file === 'horizon-sunglasses.glb') {
          m.source = 'KhronosGroup/glTF-Sample-Assets — SunglassesKhronos';
          m.creator = 'Eric Chadwick / Darmstadt Graphics Group GmbH (2024)';
          m.license = 'CC-BY-4.0';
          m.licenseUrl = 'https://creativecommons.org/licenses/by/4.0/legalcode';
        } else if (m.file === 'chelsea-boot.glb') {
          m.source = 'Gebeya Anatomical Boot + Poly Haven brown_leather PBR Scan';
          m.creator = 'Gebeya Atelier + Poly Haven';
          m.license = 'CC0-1.0';
        } else if (m.file === 'shemma-overcoat.glb' || m.file === 'obsidian-blazer.glb') {
          m.source = 'Gebeya Tailored Garment + Poly Haven caban wool PBR Scan';
          m.creator = 'Gebeya Atelier + Poly Haven';
          m.license = 'CC0-1.0';
        }
      }
      existingModelReg.updatedAt = new Date().toISOString();
      await fs.writeFile(MODEL_REGISTER_PATH, JSON.stringify(existingModelReg, null, 2));
    }
  } catch {
    // Ignore if register structure differs
  }

  console.log(
    JSON.stringify(
      {
        avatarsDownloaded: avatarRegistry.length,
        garmentsBuilt: garmentRegistry.length,
        sneakerStats,
        sungStats,
        bootStats,
        garmentStats,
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
