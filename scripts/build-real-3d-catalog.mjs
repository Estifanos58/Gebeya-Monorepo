import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO, Accessor } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  dequantize,
  flatten,
  getBounds,
  meshopt,
  prune,
  simplify,
  textureCompress,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const ROOT = process.cwd();
const CACHE_DIR = '/tmp/gebeya-3d-sources';
const MODEL_DIR = path.join(ROOT, 'public/assets/models');
const GARMENT_DIR = path.join(ROOT, 'public/assets/tryon/garments');
const AVATAR_DIR = path.join(ROOT, 'public/assets/tryon/avatars');
const THUMB_DIR = path.join(ROOT, 'public/assets/tryon/thumbnails');
const TEX_DIR = path.join(ROOT, 'public/assets/textures/pbr');
const DISPLAY_REGISTER_PATH = path.join(MODEL_DIR, 'asset-register.json');
const TRYON_REGISTER_PATH = path.join(ROOT, 'public/assets/tryon/tryon-register.json');

const PIPELINE_VERSION = '4.0.0';
const RIG_ID = 'valid-humanoid-v2';
const RIG_VERSION = '2.0.0';

const OBJ_BASE = 'https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main';
const GSO_BASE = 'https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main';
const KHR_BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
const VALID_BASE = 'https://raw.githubusercontent.com/c-frame/valid-avatars-glb/main/avatars';
const VALID_LICENSE_URL = 'https://raw.githubusercontent.com/c-frame/valid-avatars-glb/main/LICENSE';

const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
const CC_BY_4_URL = 'https://creativecommons.org/licenses/by/4.0/';

/**
 * Authoritative 6 MIT-licensed VALID digital human avatars.
 * Full avatars remain high-detail (58k tris, 2K WebP); companion LODs are generated
 * via skin-aware Meshopt simplification + 1K WebP texture compression preserving all bones.
 */
const VALID_AVATAR_SPECS = [
  {
    id: 'avatar-selam',
    name: 'Selam',
    originNote: 'VALID Black Female Model 01',
    genderPresentation: 'feminine',
    bodyShape: 'athletic',
    heightCm: 174,
    skinTone: 'Warm Espresso',
    file: 'avatar-selam.glb',
    lodFile: 'avatar-selam.lod.glb',
    thumbnail: 'avatar-selam.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/Black/Black_F_1_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/Black/Black_F_1_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-dawit',
    name: 'Dawit',
    originNote: 'VALID Black Male Model 01',
    genderPresentation: 'masculine',
    bodyShape: 'broad',
    heightCm: 179,
    skinTone: 'Rich Umber',
    file: 'avatar-dawit.glb',
    lodFile: 'avatar-dawit.lod.glb',
    thumbnail: 'avatar-dawit.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/Black/Black_M_1_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/Black/Black_M_1_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-hana',
    name: 'Hana',
    originNote: 'VALID Asian Female Model 01',
    genderPresentation: 'feminine',
    bodyShape: 'classic',
    heightCm: 172,
    skinTone: 'Warm Ivory',
    file: 'avatar-hana.glb',
    lodFile: 'avatar-hana.lod.glb',
    thumbnail: 'avatar-hana.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/Asian/Asian_F_1_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/Asian/Asian_F_1_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-tariq',
    name: 'Tariq',
    originNote: 'VALID MENA Male Model 01',
    genderPresentation: 'masculine',
    bodyShape: 'lean',
    heightCm: 181,
    skinTone: 'Golden Olive',
    file: 'avatar-tariq.glb',
    lodFile: 'avatar-tariq.lod.glb',
    thumbnail: 'avatar-tariq.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/MENA/MENA_M_1_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/MENA/MENA_M_1_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-amara',
    name: 'Amara',
    originNote: 'VALID Hispanic Female Model 02',
    genderPresentation: 'feminine',
    bodyShape: 'curvy',
    heightCm: 171,
    skinTone: 'Warm Caramel',
    file: 'avatar-amara.glb',
    lodFile: 'avatar-amara.lod.glb',
    thumbnail: 'avatar-amara.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/Hispanic/Hispanic_F_2_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/Hispanic/Hispanic_F_2_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
  {
    id: 'avatar-noa',
    name: 'Noa',
    originNote: 'VALID White Male Model 01',
    genderPresentation: 'masculine',
    bodyShape: 'athletic',
    heightCm: 182,
    skinTone: 'Fair Rose',
    file: 'avatar-noa.glb',
    lodFile: 'avatar-noa.lod.glb',
    thumbnail: 'avatar-noa.jpg',
    source: 'VALID — Validated Avatar Library for Inclusion and Diversity (c-frame/valid-avatars-glb)',
    sourceUrl: `${VALID_BASE}/White/White_M_1_Casual.glb`,
    sourcePageUrl: 'https://github.com/c-frame/valid-avatars-glb/blob/main/avatars/White/White_M_1_Casual.glb',
    creator: 'Tiffany Do / Google Research & UCF VALID Dataset',
    license: 'MIT',
    licenseUrl: VALID_LICENSE_URL,
  },
];

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function getDisplayModifications(spec) {
  const mods = [
    'Baked world transforms and normalized metric scale/origin',
    `WebP texture compression (max ${spec.maxTextureSize || 1024}px full, 512px LOD)`,
    `Meshopt geometry compression + simplified LOD (ratio ${spec.lodRatio || 0.45})`,
  ];
  if (spec.sourceType === 'glb-pair') {
    mods.push('Mirrored single scanned shoe with corrected triangle winding into a left/right pair');
  }
  if (spec.applyWoolPbrIfMissingUv) {
    mods.push('Generated cylindrical UVs and applied Poly Haven CC0 wool PBR textures');
  }
  return mods;
}

function getWearableModifications(cfg) {
  const mods = [
    `Re-rigged onto canonical ${RIG_ID} (22 core humanoid bones) with smooth skin weights`,
    'WebP texture compression (max 1024px full, 512px LOD) + non-quantizing EXT_meshopt_compression',
    `Simplified wearable LOD (ratio ${cfg.lodRatio || 0.5}) preserving skin weights`,
  ];
  if (cfg.mode === 'footwear') {
    mods.push('Mirrored into anatomical Left/Right pair bound to LeftFoot/RightFoot and toe bones');
  } else if (cfg.sleeveLift) {
    mods.push('Aligned garment sleeves into T-pose rest envelope for relaxed A-pose animation');
  }
  if (cfg.sourceSpec?.applyWoolPbrIfMissingUv) {
    mods.push('Generated cylindrical UVs and applied Poly Haven CC0 wool PBR textures');
  }
  return mods;
}

/**
 * Canonical 22 core VALID bones matching all 6 MIT-licensed VALID digital human avatars.
 * Units: meters, Y-up, facing +Z.
 */
const CANONICAL_VALID_BONES = [
  { name: 'Hips', parent: null, pos: [0, 0.98, -0.027] },
  { name: 'Spine', parent: 'Hips', pos: [0, 1.07, -0.025] },
  { name: 'Spine1', parent: 'Spine', pos: [0, 1.13, -0.022] },
  { name: 'Spine2', parent: 'Spine1', pos: [0, 1.193, -0.02] },
  { name: 'Neck', parent: 'Spine2', pos: [0, 1.454, 0.033] },
  { name: 'Head', parent: 'Neck', pos: [0, 1.551, 0.059] },
  { name: 'LeftShoulder', parent: 'Spine2', pos: [0.06, 1.4, 0.014] },
  { name: 'LeftArm', parent: 'LeftShoulder', pos: [0.172, 1.402, 0.014] },
  { name: 'LeftForeArm', parent: 'LeftArm', pos: [0.424, 1.423, -0.007] },
  { name: 'LeftHand', parent: 'LeftForeArm', pos: [0.655, 1.423, -0.007] },
  { name: 'RightShoulder', parent: 'Spine2', pos: [-0.06, 1.4, 0.014] },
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

const BONE_IDX = Object.fromEntries(CANONICAL_VALID_BONES.map((b, i) => [b.name, i]));

/**
 * Complete verified real-world online 3D asset catalog (15 display models + 8 wearables).
 */
const REAL_DISPLAY_SPECS = [
  {
    key: 'shemma-overcoat',
    filename: 'shemma-overcoat.glb',
    lodFilename: 'shemma-overcoat.lod.glb',
    category: 'fashion',
    title: 'Double-Breasted Tailored Cream Overcoat',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/tan-woman-s-coat-e31287fe/tan-woman-s-coat-e31287fe.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/e31287fefdfb444aaae36ce68fa5ce16',
    creator: 'nicoletabb (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 1.18,
    rotY: 0,
    lodRatio: 0.5,
  },
  {
    key: 'obsidian-blazer',
    filename: 'obsidian-blazer.glb',
    lodFilename: 'obsidian-blazer.lod.glb',
    category: 'fashion',
    title: 'Sculpted Atelier Leather Jacket',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/leather-jacket-21733633/leather-jacket-21733633.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/217336332f5841d29bf2172f2983b127',
    creator: 'KendellRummage (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.72,
    rotY: 0,
    lodRatio: 0.45,
  },
  {
    key: 'linen-tunic-shirt',
    filename: 'linen-tunic-shirt.glb',
    lodFilename: 'linen-tunic-shirt.lod.glb',
    category: 'fashion',
    title: 'Tailored Button-Down Cotton Shirt',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/shirt-745d0d18/shirt-745d0d18.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/745d0d18ef6b40118987113b8fcbf4cb',
    creator: 'eigenscene (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.78,
    rotY: 0,
    lodRatio: 0.38,
  },
  {
    key: 'pleated-trousers',
    filename: 'pleated-trousers.glb',
    lodFilename: 'pleated-trousers.lod.glb',
    category: 'fashion',
    title: 'Super 120s Tailored Trousers (CLO3D)',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/jeans-ef545e62/jeans-ef545e62.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/ef545e6268cd463fb5c23b277242cf69',
    creator: 'Ali Şahan Yalçın (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 1.02,
    rotY: 0,
    lodRatio: 0.55,
  },
  {
    key: 'habesha-midi-dress',
    filename: 'habesha-midi-dress.glb',
    lodFilename: 'habesha-midi-dress.lod.glb',
    category: 'fashion',
    title: 'Sculpted Atelier Midi Dress (CLO3D)',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/woman-dress-7f36459d/woman-dress-7f36459d.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/7f36459d7f7b43548d56e63d899d7354',
    creator: 'Ali Şahan Yalçın (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 1.08,
    rotY: 0,
    lodRatio: 0.45,
  },
  {
    key: 'saddle-tote',
    filename: 'saddle-tote.glb',
    lodFilename: 'saddle-tote.lod.glb',
    category: 'leather-goods',
    title: 'Heritage Leather Satchel Bag',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/old-leather-bag-45fccda8/old-leather-bag-45fccda8.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/45fccda8e74a4127b6a5c660dd1a86dd',
    creator: 'irs1182 (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.54,
    rotY: 0,
    lodRatio: 0.55,
  },
  {
    key: 'travel-weekender',
    filename: 'travel-weekender.glb',
    lodFilename: 'travel-weekender.lod.glb',
    category: 'leather-goods',
    title: 'Vintage Leather Travel Suitcase',
    sourceType: 'polyhaven',
    polyhavenId: 'vintage_suitcase',
    sourceUrl: 'https://polyhaven.com/a/vintage_suitcase',
    creator: 'Poly Haven Studio',
    license: 'CC0-1.0',
    licenseUrl: CC0_URL,
    targetHeightM: 0.52,
    rotY: 0,
    lodRatio: 0.45,
  },
  {
    key: 'chelsea-boot',
    filename: 'chelsea-boot.glb',
    lodFilename: 'chelsea-boot.lod.glb',
    category: 'footwear',
    title: 'Highland 6-Inch Leather Boot Pair (Google Scanned Objects)',
    sourceType: 'glb-pair',
    url: `${GSO_BASE}/objects/Timberland_Mens_Earthkeepers_Newmarket_6Inch_Cupsole_Boot/Timberland_Mens_Earthkeepers_Newmarket_6Inch_Cupsole_Boot.glb`,
    sourceUrl: 'https://huggingface.co/datasets/codepawl/scanned-objects-glb',
    creator: 'Google Research Scanned Objects',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.24,
    rotY: 0,
    pairOffsetX: 0.115,
    lodRatio: 0.45,
  },
  {
    key: 'court-sneaker',
    filename: 'court-sneaker.glb',
    lodFilename: 'court-sneaker.lod.glb',
    category: 'footwear',
    title: 'Alabaster Court Sneaker Pair (MaterialsVariantsShoe)',
    sourceType: 'glb-pair',
    url: `${KHR_BASE}/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb`,
    sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe',
    creator: 'Shopify (2021) via KhronosGroup glTF Sample Assets',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.17,
    rotY: -Math.PI / 2,
    pairOffsetX: 0.115,
    lodRatio: 0.42,
  },
  {
    key: 'solstice-cuff',
    filename: 'solstice-cuff.glb',
    lodFilename: 'solstice-cuff.lod.glb',
    category: 'fine-jewelry',
    title: 'Sculpted Heritage Loop Bracelet (The British Museum)',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/a-bronze-age-sussex-loop-bracelet-5b2d3257/a-bronze-age-sussex-loop-bracelet-5b2d3257.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/5b2d32574a574074a3a4612388fce020',
    creator: 'The British Museum (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.34,
    rotY: 0,
    lodRatio: 0.3,
  },
  {
    key: 'onyx-signet-ring',
    filename: 'onyx-signet-ring.glb',
    lodFilename: 'onyx-signet-ring.lod.glb',
    category: 'fine-jewelry',
    title: 'Faceted Gemstone Atelier Ring',
    sourceType: 'glb',
    url: `${OBJ_BASE}/objects/high-detailed-ring-type-1871cd11/high-detailed-ring-type-1871cd11.glb`,
    sourceUrl: 'https://sketchfab.com/3d-models/1871cd1133a64c32a0ad228dce5794fa',
    creator: 'abdillaamy (Sketchfab / Objaverse Clean)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.32,
    rotY: 0,
    lodRatio: 0.45,
  },
  {
    key: 'ceramic-amphora',
    filename: 'ceramic-amphora.glb',
    lodFilename: 'ceramic-amphora.lod.glb',
    category: 'home-objects',
    title: 'Antique Ceramic Amphora Vase',
    sourceType: 'polyhaven',
    polyhavenId: 'antique_ceramic_vase_01',
    sourceUrl: 'https://polyhaven.com/a/antique_ceramic_vase_01',
    creator: 'Poly Haven Studio',
    license: 'CC0-1.0',
    licenseUrl: CC0_URL,
    targetHeightM: 0.58,
    rotY: 0,
    lodRatio: 0.45,
  },
  {
    key: 'travertine-bowl-set',
    filename: 'travertine-bowl-set.glb',
    lodFilename: 'travertine-bowl-set.lod.glb',
    category: 'home-objects',
    title: 'Honed Sandstone Footed Bowl (Google Scanned Objects)',
    sourceType: 'glb',
    url: `${GSO_BASE}/objects/Footed_Bowl_Sand/Footed_Bowl_Sand.glb`,
    sourceUrl: 'https://huggingface.co/datasets/codepawl/scanned-objects-glb',
    creator: 'Google Research Scanned Objects',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.28,
    rotY: 0,
    lodRatio: 0.5,
  },
  {
    key: 'atelier-timepiece',
    filename: 'atelier-timepiece.glb',
    lodFilename: 'atelier-timepiece.lod.glb',
    category: 'accessories',
    title: 'Mechanical Chronograph Watch (KhronosGroup)',
    sourceType: 'glb',
    url: `${KHR_BASE}/ChronographWatch/glTF-Binary/ChronographWatch.glb`,
    sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ChronographWatch',
    creator: 'Eric Chadwick / Darmstadt Graphics Group GmbH (2025)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.36,
    rotY: 0,
    lodRatio: 0.35,
    maxTextureSize: 1024,
  },
  {
    key: 'horizon-sunglasses',
    filename: 'horizon-sunglasses.glb',
    lodFilename: 'horizon-sunglasses.lod.glb',
    category: 'accessories',
    title: 'Horizon Architectural Sunglasses (SunglassesKhronos)',
    sourceType: 'glb',
    url: `${KHR_BASE}/SunglassesKhronos/glTF-Binary/SunglassesKhronos.glb`,
    sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SunglassesKhronos',
    creator: 'Eric Chadwick / Darmstadt Graphics Group GmbH (2024)',
    license: 'CC-BY-4.0',
    licenseUrl: CC_BY_4_URL,
    targetHeightM: 0.2,
    rotY: 0,
    lodRatio: 0.5,
  },
];

async function downloadFile(url, dest) {
  try {
    const st = await fs.stat(dest);
    if (st.size > 0) return dest;
  } catch {
    // not cached yet
  }
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
  return dest;
}

async function downloadPolyHaven1kGltf(assetId) {
  const dir = path.join(CACHE_DIR, 'polyhaven', assetId);
  const gltfPath = path.join(dir, `${assetId}_1k.gltf`);
  try {
    const st = await fs.stat(gltfPath);
    if (st.size > 0) return gltfPath;
  } catch {
    // fetch from Poly Haven API
  }
  const apiRes = await fetch(`https://api.polyhaven.com/files/${assetId}`);
  if (!apiRes.ok) throw new Error(`Poly Haven API ${apiRes.status} for ${assetId}`);
  const manifest = await apiRes.json();
  const entry = manifest?.gltf?.['1k']?.gltf;
  if (!entry?.url) throw new Error(`No 1K glTF found for Poly Haven asset ${assetId}`);

  await downloadFile(entry.url, gltfPath);
  for (const [relPath, info] of Object.entries(entry.include || {})) {
    if (info?.url) {
      await downloadFile(info.url, path.join(dir, relPath));
    }
  }
  return gltfPath;
}

function createIO() {
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });
}

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += idx ? Math.floor(idx.getCount() / 3) : pos ? Math.floor(pos.getCount() / 3) : 0;
    }
  }
  return tris;
}

/**
 * Bakes all node world transforms directly into vertex positions/normals,
 * removes nested transforms, and returns a clean flat Document in world space.
 */
async function bakeWorldTransforms(doc) {
  await doc.transform(dequantize());
  const root = doc.getRoot();
  const scene = root.listScenes()[0] || root.createScene('Scene');

  const bakedMeshes = [];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    // Compute 3x3 normal matrix (inverse-transpose of upper-left 3x3)
    const det3 =
      m[0] * (m[5] * m[10] - m[6] * m[9]) -
      m[4] * (m[1] * m[10] - m[2] * m[9]) +
      m[8] * (m[1] * m[6] - m[2] * m[5]);
    const flipped = det3 < 0;

    // Clone mesh per node instance so shared meshes don't double-bake
    const newMesh = doc.createMesh(mesh.getName() || 'Mesh');
    for (const prim of mesh.listPrimitives()) {
      const newPrim = doc.createPrimitive();
      newPrim.setMode(prim.getMode());
      if (prim.getMaterial()) newPrim.setMaterial(prim.getMaterial());

      const posAttr = prim.getAttribute('POSITION');
      if (!posAttr) continue;
      const count = posAttr.getCount();
      const newPos = new Float32Array(count * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        posAttr.getElement(i, v);
        newPos[i * 3] = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12];
        newPos[i * 3 + 1] = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
        newPos[i * 3 + 2] = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
      }
      newPrim.setAttribute(
        'POSITION',
        doc.createAccessor().setType(Accessor.Type.VEC3).setArray(newPos),
      );

      const norAttr = prim.getAttribute('NORMAL');
      if (norAttr) {
        const newNor = new Float32Array(count * 3);
        // Compute inverse-transpose of upper 3x3
        const a00 = m[0], a01 = m[4], a02 = m[8];
        const a10 = m[1], a11 = m[5], a12 = m[9];
        const a20 = m[2], a21 = m[6], a22 = m[10];
        const invDet = Math.abs(det3) > 1e-12 ? 1 / det3 : 1;
        const n00 = (a11 * a22 - a12 * a21) * invDet;
        const n01 = (a12 * a20 - a10 * a22) * invDet;
        const n02 = (a10 * a21 - a11 * a20) * invDet;
        const n10 = (a02 * a21 - a01 * a22) * invDet;
        const n11 = (a00 * a22 - a02 * a20) * invDet;
        const n12 = (a01 * a20 - a00 * a21) * invDet;
        const n20 = (a01 * a12 - a02 * a11) * invDet;
        const n21 = (a02 * a10 - a00 * a12) * invDet;
        const n22 = (a00 * a11 - a01 * a10) * invDet;

        for (let i = 0; i < count; i++) {
          norAttr.getElement(i, v);
          let nx = n00 * v[0] + n01 * v[1] + n02 * v[2];
          let ny = n10 * v[0] + n11 * v[1] + n12 * v[2];
          let nz = n20 * v[0] + n21 * v[1] + n22 * v[2];
          const len = Math.hypot(nx, ny, nz) || 1;
          newNor[i * 3] = nx / len;
          newNor[i * 3 + 1] = ny / len;
          newNor[i * 3 + 2] = nz / len;
        }
        newPrim.setAttribute(
          'NORMAL',
          doc.createAccessor().setType(Accessor.Type.VEC3).setArray(newNor),
        );
      }

      const uv0 = prim.getAttribute('TEXCOORD_0');
      if (uv0) {
        const uvArr = new Float32Array(uv0.getCount() * 2);
        const t = [0, 0];
        for (let i = 0; i < uv0.getCount(); i++) {
          uv0.getElement(i, t);
          uvArr[i * 2] = t[0];
          uvArr[i * 2 + 1] = t[1];
        }
        newPrim.setAttribute(
          'TEXCOORD_0',
          doc.createAccessor().setType(Accessor.Type.VEC2).setArray(uvArr),
        );
      }

      const uv1 = prim.getAttribute('TEXCOORD_1');
      if (uv1) {
        const uvArr = new Float32Array(uv1.getCount() * 2);
        const t = [0, 0];
        for (let i = 0; i < uv1.getCount(); i++) {
          uv1.getElement(i, t);
          uvArr[i * 2] = t[0];
          uvArr[i * 2 + 1] = t[1];
        }
        newPrim.setAttribute(
          'TEXCOORD_1',
          doc.createAccessor().setType(Accessor.Type.VEC2).setArray(uvArr),
        );
      }

      const idxAttr = prim.getIndices();
      if (idxAttr) {
        const idxCount = idxAttr.getCount();
        const useUint32 = count > 65535;
        const newIdx = useUint32 ? new Uint32Array(idxCount) : new Uint16Array(idxCount);
        for (let i = 0; i < idxCount; i++) {
          newIdx[i] = idxAttr.getScalar(i);
        }
        if (flipped) {
          for (let i = 0; i + 2 < idxCount; i += 3) {
            const tmp = newIdx[i + 1];
            newIdx[i + 1] = newIdx[i + 2];
            newIdx[i + 2] = tmp;
          }
        }
        newPrim.setIndices(
          doc.createAccessor().setType(Accessor.Type.SCALAR).setArray(newIdx),
        );
      }
      newMesh.addPrimitive(newPrim);
    }
    if (newMesh.listPrimitives().length > 0) {
      bakedMeshes.push(newMesh);
    }
  }

  // Clear old nodes/skins/animations and attach fresh baked mesh nodes
  for (const anim of root.listAnimations()) anim.dispose();
  for (const skin of root.listSkins()) skin.dispose();
  for (const node of root.listNodes()) node.dispose();
  for (const s of root.listScenes()) {
    if (s !== scene) s.dispose();
  }

  bakedMeshes.forEach((m, idx) => {
    const n = doc.createNode(`Part_${idx}`).setMesh(m);
    scene.addChild(n);
  });

  await doc.transform(prune());
  return doc;
}

/**
 * Applies a uniform transform callback (pos, nor) -> void to every mesh primitive in a baked Document.
 */
function transformAllVertices(doc, fn) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const nor = prim.getAttribute('NORMAL');
      if (!pos) continue;
      const pArr = pos.getArray();
      const nArr = nor ? nor.getArray() : null;
      const p = [0, 0, 0];
      const n = [0, 1, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        p[0] = pArr[i * 3];
        p[1] = pArr[i * 3 + 1];
        p[2] = pArr[i * 3 + 2];
        if (nArr) {
          n[0] = nArr[i * 3];
          n[1] = nArr[i * 3 + 1];
          n[2] = nArr[i * 3 + 2];
        }
        fn(p, n);
        pArr[i * 3] = p[0];
        pArr[i * 3 + 1] = p[1];
        pArr[i * 3 + 2] = p[2];
        if (nArr) {
          const len = Math.hypot(n[0], n[1], n[2]) || 1;
          nArr[i * 3] = n[0] / len;
          nArr[i * 3 + 1] = n[1] / len;
          nArr[i * 3 + 2] = n[2] / len;
        }
      }
      pos.setArray(pArr);
      if (nor && nArr) nor.setArray(nArr);
    }
  }
}

function computeDocBounds(doc) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const arr = pos.getArray();
      for (let i = 0; i < pos.getCount(); i++) {
        const x = arr[i * 3];
        const y = arr[i * 3 + 1];
        const z = arr[i * 3 + 2];
        if (x < min[0]) min[0] = x;
        if (y < min[1]) min[1] = y;
        if (z < min[2]) min[2] = z;
        if (x > max[0]) max[0] = x;
        if (y > max[1]) max[1] = y;
        if (z > max[2]) max[2] = z;
      }
    }
  }
  return {
    min,
    max,
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center: [(min[0] + max[0]) * 0.5, (min[1] + max[1]) * 0.5, (min[2] + max[2]) * 0.5],
  };
}

/**
 * Ensures at least one material contains `primary_tint` in its name so Gebeya's
 * variant tinting & asset verification recognize the primary finish cleanly.
 */
function tagPrimaryTintMaterial(doc) {
  const mats = doc.getRoot().listMaterials();
  if (mats.length === 0) {
    const mat = doc.createMaterial('primary_tint_default').setRoughnessFactor(0.72).setMetallicFactor(0.05);
    for (const m of doc.getRoot().listMeshes()) {
      for (const p of m.listPrimitives()) {
        if (!p.getMaterial()) p.setMaterial(mat);
      }
    }
    return;
  }
  const hasTint = mats.some((m) => (m.getName() || '').toLowerCase().includes('primary_tint'));
  if (!hasTint) {
    const target = mats.find((m) => Boolean(m.getBaseColorTexture())) || mats[0];
    const baseName = target.getName() || 'surface';
    target.setName(`primary_tint_${baseName}`);
  }
}

/**
 * For sculpted coats missing UV coordinates (e.g. ZBrush sculpts), generates smooth
 * cylindrical UVs and attaches Poly Haven CC0 1K wool PBR textures.
 */
async function attachWoolPbrIfMissingUv(doc) {
  let missingUv = false;
  const b = computeDocBounds(doc);
  const cx = b.center[0];
  const cz = b.center[2];
  const h = Math.max(b.size[1], 0.01);

  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (!prim.getAttribute('TEXCOORD_0')) {
        missingUv = true;
        const pos = prim.getAttribute('POSITION');
        if (!pos) continue;
        const pArr = pos.getArray();
        const uvs = new Float32Array(pos.getCount() * 2);
        for (let i = 0; i < pos.getCount(); i++) {
          const dx = pArr[i * 3] - cx;
          const dy = pArr[i * 3 + 1] - b.min[1];
          const dz = pArr[i * 3 + 2] - cz;
          const u = (Math.atan2(dx, dz) / (Math.PI * 2) + 0.5) * 3.0;
          const v = (dy / h) * 3.0;
          uvs[i * 2] = u;
          uvs[i * 2 + 1] = v;
        }
        prim.setAttribute(
          'TEXCOORD_0',
          doc.createAccessor().setType(Accessor.Type.VEC2).setArray(uvs),
        );
      }
    }
  }

  if (!missingUv) return;

  const diffPath = path.join(TEX_DIR, 'caban_diff.jpg');
  const norPath = path.join(TEX_DIR, 'caban_nor.jpg');
  const roughPath = path.join(TEX_DIR, 'caban_rough.jpg');

  const diffBuf = await sharp(diffPath).resize(1024, 1024, { fit: 'inside' }).webp({ quality: 84 }).toBuffer();
  const norBuf = await sharp(norPath).resize(1024, 1024, { fit: 'inside' }).webp({ quality: 84 }).toBuffer();
  const roughBuf = await sharp(roughPath).resize(1024, 1024, { fit: 'inside' }).webp({ quality: 84 }).toBuffer();

  const diffTex = doc.createTexture('wool_albedo').setImage(diffBuf).setMimeType('image/webp');
  const norTex = doc.createTexture('wool_normal').setImage(norBuf).setMimeType('image/webp');
  const roughTex = doc.createTexture('wool_roughness').setImage(roughBuf).setMimeType('image/webp');

  let mat = doc.getRoot().listMaterials()[0];
  if (!mat) {
    mat = doc.createMaterial('primary_tint_highland_wool');
  } else {
    mat.setName('primary_tint_highland_wool');
  }
  mat
    .setBaseColorFactor([0.92, 0.89, 0.84, 1.0])
    .setBaseColorTexture(diffTex)
    .setNormalTexture(norTex)
    .setNormalScale(0.65)
    .setMetallicRoughnessTexture(roughTex)
    .setMetallicFactor(0.0)
    .setRoughnessFactor(0.88)
    .setDoubleSided(true);

  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      prim.setMaterial(mat);
    }
  }
}

/**
 * Duplicates a single shoe/boot mesh into an anatomical Left (+X) + Right (-X, mirrored with fixed winding) pair.
 */
function buildFootwearPairInDoc(doc, { rotY = 0, targetHeightM = 0.2, pairOffsetX = 0.115 }) {
  // 1. Rotate around Y if needed so toe points +Z
  if (Math.abs(rotY) > 1e-4) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    transformAllVertices(doc, (p, n) => {
      const x = p[0], z = p[2];
      p[0] = x * c + z * s;
      p[2] = -x * s + z * c;
      const nx = n[0], nz = n[2];
      n[0] = nx * c + nz * s;
      n[2] = -nx * s + nz * c;
    });
  }

  // 2. Center X/Z, sit sole flush at Y=0, scale to targetHeightM
  const b = computeDocBounds(doc);
  const scale = targetHeightM / Math.max(b.size[1], 0.001);
  transformAllVertices(doc, (p) => {
    p[0] = (p[0] - b.center[0]) * scale;
    p[1] = (p[1] - b.min[1]) * scale;
    p[2] = (p[2] - b.center[2]) * scale;
  });

  // 3. Create Right (+X or -X mirrored) copy & Left copy
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const origNodes = scene.listChildren().filter((n) => n.getMesh());

  // Shift original nodes to Left foot (+pairOffsetX)
  for (const node of origNodes) {
    const mesh = node.getMesh();
    const rightMesh = doc.createMesh(`${mesh.getName() || 'Shoe'}_Right`);

    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const nor = prim.getAttribute('NORMAL');
      const uv0 = prim.getAttribute('TEXCOORD_0');
      const uv1 = prim.getAttribute('TEXCOORD_1');
      const idx = prim.getIndices();
      if (!pos) continue;

      const count = pos.getCount();
      const leftPosArr = pos.getArray();
      const rightPosArr = new Float32Array(count * 3);

      // Copy & mirror X for right shoe, shift left shoe to +pairOffsetX, right shoe to -pairOffsetX
      for (let i = 0; i < count; i++) {
        const lx = leftPosArr[i * 3];
        const ly = leftPosArr[i * 3 + 1];
        const lz = leftPosArr[i * 3 + 2];
        leftPosArr[i * 3] = lx + pairOffsetX;
        rightPosArr[i * 3] = -lx - pairOffsetX;
        rightPosArr[i * 3 + 1] = ly;
        rightPosArr[i * 3 + 2] = lz;
      }
      pos.setArray(leftPosArr);

      const rPrim = doc.createPrimitive();
      rPrim.setMode(prim.getMode());
      if (prim.getMaterial()) rPrim.setMaterial(prim.getMaterial());
      rPrim.setAttribute(
        'POSITION',
        doc.createAccessor().setType(Accessor.Type.VEC3).setArray(rightPosArr),
      );

      if (nor) {
        const nArr = nor.getArray();
        const rNorArr = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          rNorArr[i * 3] = -nArr[i * 3];
          rNorArr[i * 3 + 1] = nArr[i * 3 + 1];
          rNorArr[i * 3 + 2] = nArr[i * 3 + 2];
        }
        rPrim.setAttribute(
          'NORMAL',
          doc.createAccessor().setType(Accessor.Type.VEC3).setArray(rNorArr),
        );
      }

      if (uv0) {
        rPrim.setAttribute(
          'TEXCOORD_0',
          doc.createAccessor().setType(Accessor.Type.VEC2).setArray(new Float32Array(uv0.getArray())),
        );
      }
      if (uv1) {
        rPrim.setAttribute(
          'TEXCOORD_1',
          doc.createAccessor().setType(Accessor.Type.VEC2).setArray(new Float32Array(uv1.getArray())),
        );
      }

      // Flip triangle winding for mirrored X so normals face outward
      if (idx) {
        const iArr = idx.getArray();
        const rIdx = count > 65535 ? new Uint32Array(iArr.length) : new Uint16Array(iArr.length);
        for (let i = 0; i + 2 < iArr.length; i += 3) {
          rIdx[i] = iArr[i];
          rIdx[i + 1] = iArr[i + 2];
          rIdx[i + 2] = iArr[i + 1];
        }
        rPrim.setIndices(doc.createAccessor().setType(Accessor.Type.SCALAR).setArray(rIdx));
      } else {
        const rIdx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i + 2 < count; i += 3) {
          rIdx[i] = i;
          rIdx[i + 1] = i + 2;
          rIdx[i + 2] = i + 1;
        }
        rPrim.setIndices(doc.createAccessor().setType(Accessor.Type.SCALAR).setArray(rIdx));
      }

      rightMesh.addPrimitive(rPrim);
    }

    const rNode = doc.createNode(`${node.getName()}_Right`).setMesh(rightMesh);
    scene.addChild(rNode);
  }
}

/**
 * Optimizes a Document with 1K WebP textures, deduplication, welding, and Meshopt compression.
 */
async function optimizeDocument(doc, { maxTex = 1024, simplifyRatio = null, isSkinned = false } = {}) {
  await doc.transform(dedup());
  if (!isSkinned) {
    await doc.transform(weld({ tolerance: 0.0001 }));
  }

  if (simplifyRatio && simplifyRatio < 0.99) {
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: simplifyRatio,
        error: isSkinned ? 0.015 : 0.01,
      }),
    );
  }

  // Compress textures to max 1K WebP (or 512px for LODs)
  if (doc.getRoot().listTextures().length > 0) {
    await doc.transform(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [maxTex, maxTex],
        quality: maxTex <= 512 ? 75 : 84,
      }),
    );
  }

  await doc.transform(prune());

  if (!isSkinned) {
    // Apply full Meshopt quantization + compression for static display GLBs
    await doc.transform(
      meshopt({
        encoder: MeshoptEncoder,
        level: 'medium',
      }),
    );
  } else {
    // Preserve exact real-world meter-space POSITION & pure-translation inverseBindMatrices
    // for skinned wearables (quantize() rescales vertices into [-1, 1] and breaks meter-space IBMs)
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  }

  return doc;
}

/**
 * Attaches the canonical 22-bone `valid-humanoid-v2` skeleton and computes smooth
 * `JOINTS_0` / `WEIGHTS_0` skin weights for every vertex in `doc`.
 */
function attachCanonicalSkinToDoc(doc, computeWeightsFn) {
  const root = doc.getRoot();
  const scene = root.listScenes()[0];

  // 1. Build 22 canonical bone nodes in exact hierarchy
  const boneNodes = [];
  const byName = new Map();
  for (const spec of CANONICAL_VALID_BONES) {
    const boneNode = doc.createNode(spec.name);
    byName.set(spec.name, { node: boneNode, pos: spec.pos, parent: spec.parent });
    boneNodes.push(boneNode);
  }

  let rootBoneNode = null;
  for (const spec of CANONICAL_VALID_BONES) {
    const entry = byName.get(spec.name);
    if (spec.parent) {
      const parentEntry = byName.get(spec.parent);
      parentEntry.node.addChild(entry.node);
      entry.node.setTranslation([
        entry.pos[0] - parentEntry.pos[0],
        entry.pos[1] - parentEntry.pos[1],
        entry.pos[2] - parentEntry.pos[2],
      ]);
    } else {
      entry.node.setTranslation([...entry.pos]);
      rootBoneNode = entry.node;
    }
  }

  // Add skeleton root directly to scene
  scene.addChild(rootBoneNode);

  // 2. Build inverseBindMatrices (column-major translation inverse for each pure-translation bone)
  const ibmData = new Float32Array(CANONICAL_VALID_BONES.length * 16);
  for (let i = 0; i < CANONICAL_VALID_BONES.length; i++) {
    const [px, py, pz] = CANONICAL_VALID_BONES[i].pos;
    const o = i * 16;
    ibmData[o + 0] = 1;
    ibmData[o + 5] = 1;
    ibmData[o + 10] = 1;
    ibmData[o + 12] = -px;
    ibmData[o + 13] = -py;
    ibmData[o + 14] = -pz;
    ibmData[o + 15] = 1;
  }
  const ibmAccessor = doc
    .createAccessor('valid_humanoid_v2_ibm')
    .setType(Accessor.Type.MAT4)
    .setArray(ibmData);

  const skin = doc.createSkin('valid_humanoid_v2_skin');
  skin.setInverseBindMatrices(ibmAccessor);
  skin.setSkeleton(rootBoneNode);
  for (const bn of boneNodes) {
    skin.addJoint(bn);
  }

  // 3. Assign JOINTS_0 + WEIGHTS_0 to every primitive & attach skin to every mesh node
  for (const node of scene.listChildren()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const count = pos.getCount();
      const arr = pos.getArray();
      const joints = new Uint16Array(count * 4);
      const weights = new Float32Array(count * 4);

      for (let i = 0; i < count; i++) {
        const x = arr[i * 3];
        const y = arr[i * 3 + 1];
        const z = arr[i * 3 + 2];
        const inf = computeWeightsFn(x, y, z); // array of [boneIdx, weight]
        // Keep top 4 weights and normalize sum to 1.0
        inf.sort((a, b) => b[1] - a[1]);
        const top = inf.slice(0, 4);
        let sum = 0;
        for (const pair of top) sum += pair[1];
        if (sum <= 1e-6) {
          top[0] = [BONE_IDX.Spine1, 1.0];
          sum = 1.0;
        }
        for (let k = 0; k < 4; k++) {
          if (k < top.length) {
            joints[i * 4 + k] = top[k][0];
            weights[i * 4 + k] = top[k][1] / sum;
          } else {
            joints[i * 4 + k] = 0;
            weights[i * 4 + k] = 0;
          }
        }
      }

      prim.setAttribute(
        'JOINTS_0',
        doc.createAccessor().setType(Accessor.Type.VEC4).setArray(joints),
      );
      prim.setAttribute(
        'WEIGHTS_0',
        doc.createAccessor().setType(Accessor.Type.VEC4).setArray(weights),
      );
    }
    node.setSkin(skin);
  }

  return doc;
}

/**
 * Smoothly rotates A-pose sleeves upward into VALID's horizontal T-pose arm axis
 * so that when VALID's `buildValidRunwayIdleClip` rotates arms down into relaxed A-pose,
 * the garment's real sleeves move naturally alongside the avatar's arms.
 */
function liftSleevesToTPose(doc, { shoulderX = 0.165, shoulderY = 1.39, liftAngleRad = 0.95 }) {
  transformAllVertices(doc, (p, n) => {
    const absX = Math.abs(p[0]);
    if (absX <= shoulderX - 0.02) return;
    // Only lift arm region (above lower ribs)
    if (p[1] < shoulderY - 0.48) return;

    const side = p[0] >= 0 ? 1 : -1;
    const t = Math.min(1, Math.max(0, (absX - (shoulderX - 0.02)) / 0.085));
    const smoothT = t * t * (3 - 2 * t);
    const angle = side * liftAngleRad * smoothT;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    const pivX = side * shoulderX;
    const pivY = shoulderY;
    const dx = p[0] - pivX;
    const dy = p[1] - pivY;
    p[0] = pivX + dx * c - dy * s;
    p[1] = pivY + dx * s + dy * c;

    const nx = n[0];
    const ny = n[1];
    n[0] = nx * c - ny * s;
    n[1] = nx * s + ny * c;
  });
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth upper-body + sleeve skinning weights across VALID's torso & arm bones.
 */
function computeTorsoArmWeights(x, y, z, includeHips = true) {
  const absX = Math.abs(x);
  const isLeft = x >= 0;

  // Arm weight ramps smoothly from shoulder joint outward along +/-X
  const armMask = y > 1.2 ? smoothstep(0.14, 0.22, absX) : 0;
  const weights = [];

  if (armMask > 0.01) {
    const shIdx = isLeft ? BONE_IDX.LeftShoulder : BONE_IDX.RightShoulder;
    const upperIdx = isLeft ? BONE_IDX.LeftArm : BONE_IDX.RightArm;
    const foreIdx = isLeft ? BONE_IDX.LeftForeArm : BONE_IDX.RightForeArm;

    const wFore = smoothstep(0.36, 0.48, absX);
    const wUpper = (1 - wFore) * smoothstep(0.15, 0.23, absX);
    const wSh = Math.max(0, 1 - wFore - wUpper);
    if (wSh > 0.005) weights.push([shIdx, wSh * armMask]);
    if (wUpper > 0.005) weights.push([upperIdx, wUpper * armMask]);
    if (wFore > 0.005) weights.push([foreIdx, wFore * armMask]);
  }

  const torsoMask = 1 - armMask;
  if (torsoMask > 0.01) {
    if (includeHips && y < 0.92) {
      // Coat hem splits gently between Hips and Left/Right thighs so walking/breathing stays natural
      const legBlend = smoothstep(0.92, 0.65, y);
      const sideBlend = smoothstep(0.02, 0.11, absX);
      const legIdx = isLeft ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
      const wLeg = legBlend * sideBlend * 0.65;
      weights.push([BONE_IDX.Hips, (1 - wLeg) * torsoMask]);
      if (wLeg > 0.01) weights.push([legIdx, wLeg * torsoMask]);
    } else if (y < 1.07) {
      const t = smoothstep(0.94, 1.07, y);
      weights.push([BONE_IDX.Hips, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine, t * torsoMask]);
    } else if (y < 1.18) {
      const t = smoothstep(1.07, 1.18, y);
      weights.push([BONE_IDX.Spine, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine1, t * torsoMask]);
    } else if (y < 1.38) {
      const t = smoothstep(1.18, 1.34, y);
      weights.push([BONE_IDX.Spine1, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine2, t * torsoMask]);
    } else {
      const t = smoothstep(1.38, 1.48, y) * (1 - smoothstep(0.06, 0.13, absX));
      weights.push([BONE_IDX.Spine2, (1 - t) * torsoMask]);
      if (t > 0.01) weights.push([BONE_IDX.Neck, t * torsoMask]);
    }
  }
  return weights;
}

/**
 * Smooth trouser/lower-body skinning weights across Hips, Left/Right Thigh, Calf, and Foot.
 */
function computeTrouserWeights(x, y) {
  const isLeft = x >= 0;
  const upLeg = isLeft ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
  const leg = isLeft ? BONE_IDX.LeftLeg : BONE_IDX.RightLeg;

  if (y >= 0.94) {
    const t = smoothstep(0.94, 1.04, y);
    return [
      [BONE_IDX.Hips, 1 - t * 0.45],
      [BONE_IDX.Spine, t * 0.45],
    ];
  }
  if (y >= 0.82) {
    const t = smoothstep(0.82, 0.94, y);
    return [
      [upLeg, 1 - t],
      [BONE_IDX.Hips, t],
    ];
  }
  if (y >= 0.44) {
    const t = smoothstep(0.44, 0.56, y);
    return [
      [leg, 1 - t],
      [upLeg, t],
    ];
  }
  return [[leg, 1.0]];
}

/**
 * Smooth full-length dress skinning weights across Spine2, Spine1, Spine, Hips, and upper thighs.
 */
function computeDressWeights(x, y) {
  const isLeft = x >= 0;
  const upLeg = isLeft ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
  if (y > 1.2) {
    const t = smoothstep(1.2, 1.34, y);
    return [
      [BONE_IDX.Spine1, 1 - t],
      [BONE_IDX.Spine2, t],
    ];
  }
  if (y > 1.06) {
    const t = smoothstep(1.06, 1.2, y);
    return [
      [BONE_IDX.Spine, 1 - t],
      [BONE_IDX.Spine1, t],
    ];
  }
  if (y > 0.93) {
    const t = smoothstep(0.93, 1.06, y);
    return [
      [BONE_IDX.Hips, 1 - t],
      [BONE_IDX.Spine, t],
    ];
  }
  const side = smoothstep(0.03, 0.14, Math.abs(x));
  const skirtLeg = smoothstep(0.92, 0.55, y) * side * 0.55;
  return [
    [BONE_IDX.Hips, 1 - skirtLeg],
    [upLeg, skirtLeg],
  ];
}

/**
 * Paired footwear weights: Left (+X) bound to LeftFoot/LeftToeBase, Right (-X) bound to RightFoot/RightToeBase.
 * Enables VALID's Sole Inspection pose (lifting RightLeg + RightFoot) cleanly!
 */
function computeFootwearWeights(x, y, z) {
  const isLeft = x >= 0;
  const foot = isLeft ? BONE_IDX.LeftFoot : BONE_IDX.RightFoot;
  const toe = isLeft ? BONE_IDX.LeftToeBase : BONE_IDX.RightToeBase;
  const toeBlend = smoothstep(0.11, 0.17, z) * (1 - smoothstep(0.07, 0.13, y));
  if (toeBlend > 0.02) {
    return [
      [foot, 1 - toeBlend],
      [toe, toeBlend],
    ];
  }
  return [[foot, 1.0]];
}

async function loadSourceDocument(io, spec) {
  if (spec.sourceType === 'polyhaven') {
    const gltfPath = await downloadPolyHaven1kGltf(spec.polyhavenId);
    const doc = await io.read(gltfPath);
    return bakeWorldTransforms(doc);
  }
  const cachedPath = path.join(CACHE_DIR, `${spec.key}.glb`);
  await downloadFile(spec.url, cachedPath);
  const doc = await io.read(cachedPath);
  return bakeWorldTransforms(doc);
}

/**
 * Builds one standalone display GLB + companion LOD GLB from a real online 3D model.
 */
async function buildDisplayAsset(io, spec) {
  const doc = await loadSourceDocument(io, spec);

  if (spec.sourceType === 'glb-pair') {
    buildFootwearPairInDoc(doc, {
      rotY: spec.rotY || 0,
      targetHeightM: spec.targetHeightM,
      pairOffsetX: spec.pairOffsetX || 0.115,
    });
  } else {
    if (spec.rotY && Math.abs(spec.rotY) > 1e-4) {
      const c = Math.cos(spec.rotY);
      const s = Math.sin(spec.rotY);
      transformAllVertices(doc, (p, n) => {
        const x = p[0], z = p[2];
        p[0] = x * c + z * s;
        p[2] = -x * s + z * c;
        const nx = n[0], nz = n[2];
        n[0] = nx * c + nz * s;
        n[2] = -nx * s + nz * c;
      });
    }
    const b = computeDocBounds(doc);
    const maxDim = Math.max(b.size[0], b.size[1], b.size[2], 0.001);
    const scale = spec.targetHeightM / Math.max(b.size[1], maxDim * 0.45);
    transformAllVertices(doc, (p) => {
      p[0] = (p[0] - b.center[0]) * scale;
      p[1] = (p[1] - b.min[1]) * scale;
      p[2] = (p[2] - b.center[2]) * scale;
    });
  }

  if (spec.applyWoolPbrIfMissingUv) {
    await attachWoolPbrIfMissingUv(doc);
  }
  tagPrimaryTintMaterial(doc);

  // Clone raw baked document before compression for clean LOD generation
  const rawBuf = await io.writeBinary(doc);

  // Full Display GLB (1K textures + Meshopt)
  const fullDoc = await io.readBinary(rawBuf);
  await optimizeDocument(fullDoc, {
    maxTex: spec.maxTextureSize || 1024,
    simplifyRatio: null,
    isSkinned: false,
  });
  const fullPath = path.join(MODEL_DIR, spec.filename);
  const fullBytes = await io.writeBinary(fullDoc);
  await fs.writeFile(fullPath, fullBytes);

  // Companion LOD GLB (512px textures + simplified geometry + Meshopt)
  const lodDoc = await io.readBinary(rawBuf);
  await optimizeDocument(lodDoc, {
    maxTex: 512,
    simplifyRatio: spec.lodRatio || 0.45,
    isSkinned: false,
  });
  const lodPath = path.join(MODEL_DIR, spec.lodFilename);
  const lodBytes = await io.writeBinary(lodDoc);
  await fs.writeFile(lodPath, lodBytes);

  const fullHash = sha256Hex(fullBytes);
  const lodHash = sha256Hex(lodBytes);
  const tris = countTriangles(fullDoc);
  const lodTris = countTriangles(lodDoc);
  console.log(
    `[DISPLAY] ${spec.filename.padEnd(26)} | full=${(fullBytes.byteLength / 1024).toFixed(1).padStart(7)} KB (${tris} tris) | lod=${(lodBytes.byteLength / 1024).toFixed(1).padStart(6)} KB (${lodTris} tris)`,
  );

  return {
    filename: spec.filename,
    lodFilename: spec.lodFilename,
    url: `/assets/models/${spec.filename}`,
    lodUrl: `/assets/models/${spec.lodFilename}`,
    hasLod: true,
    category: spec.category,
    title: spec.title,
    creator: spec.creator,
    sourceUrl: spec.sourceUrl,
    license: spec.license,
    spdxId: spec.license,
    licenseUrl: spec.licenseUrl,
    modelRepresentation: 'illustrative',
    modifications: getDisplayModifications(spec),
    version: PIPELINE_VERSION,
    isRealWorldAsset: true,
    proceduralFallback: false,
    triangles: tris,
    lodTriangles: lodTris,
    fullBytes: fullBytes.byteLength,
    lodBytes: lodBytes.byteLength,
    sha256: fullHash,
    lodSha256: lodHash,
  };
}

/**
 * Re-rigs a real online 3D garment, footwear pair, or sunglasses onto the canonical
 * 22-bone `valid-humanoid-v2` skeleton and writes both full and LOD wearable GLBs.
 */
async function buildWearableAsset(io, cfg) {
  const doc = await loadSourceDocument(io, cfg.sourceSpec);

  if (cfg.mode === 'footwear') {
    buildFootwearPairInDoc(doc, {
      rotY: cfg.sourceSpec.rotY || 0,
      targetHeightM: cfg.targetHeightM,
      pairOffsetX: cfg.footOffsetX,
    });
    // Align heel/ball cleanly under VALID LeftFoot/RightFoot (x=±0.080, z_ankle=0.030, z_toe=0.164)
    transformAllVertices(doc, (p) => {
      p[2] += cfg.footShiftZ;
    });
  } else if (cfg.mode === 'eyewear') {
    const b = computeDocBounds(doc);
    const targetWidth = 0.148;
    const scale = targetWidth / Math.max(b.size[0], 0.001);
    transformAllVertices(doc, (p) => {
      p[0] = (p[0] - b.center[0]) * scale;
      p[1] = (p[1] - b.center[1]) * scale + 1.592;
      p[2] = (p[2] - b.center[2]) * scale + 0.118;
    });
  } else {
    // Apparel garment: align into VALID anatomical bounding envelope in meters
    const b = computeDocBounds(doc);
    const scaleX = cfg.targetWidthX / Math.max(b.size[0], 0.001);
    const scaleY = (cfg.targetTopY - cfg.targetBottomY) / Math.max(b.size[1], 0.001);
    const scaleZ = cfg.targetDepthZ / Math.max(b.size[2], 0.001);
    transformAllVertices(doc, (p) => {
      p[0] = (p[0] - b.center[0]) * scaleX;
      p[1] = cfg.targetBottomY + (p[1] - b.min[1]) * scaleY;
      p[2] = (p[2] - b.center[2]) * scaleZ + cfg.centerZ;
    });

    // Lift A-pose sleeves smoothly into VALID horizontal T-pose before skinning
    if (cfg.sleeveLift) {
      liftSleevesToTPose(doc, cfg.sleeveLift);
    }
  }

  if (cfg.sourceSpec.applyWoolPbrIfMissingUv) {
    await attachWoolPbrIfMissingUv(doc);
  }
  tagPrimaryTintMaterial(doc);

  // Attach real 22-bone VALID skeleton + smooth skin weights
  attachCanonicalSkinToDoc(doc, cfg.weightFn);

  const rawBuf = await io.writeBinary(doc);

  // Full wearable GLB (1K textures + Meshopt, preserving skinning)
  const fullDoc = await io.readBinary(rawBuf);
  await optimizeDocument(fullDoc, {
    maxTex: 1024,
    simplifyRatio: null,
    isSkinned: true,
  });
  const fullPath = path.join(GARMENT_DIR, cfg.filename);
  const fullBytes = await io.writeBinary(fullDoc);
  await fs.writeFile(fullPath, fullBytes);

  // Wearable LOD GLB (512px textures + simplified geometry + Meshopt)
  const lodDoc = await io.readBinary(rawBuf);
  await optimizeDocument(lodDoc, {
    maxTex: 512,
    simplifyRatio: cfg.lodRatio || 0.5,
    isSkinned: true,
  });
  const lodPath = path.join(GARMENT_DIR, cfg.lodFilename);
  const lodBytes = await io.writeBinary(lodDoc);
  await fs.writeFile(lodPath, lodBytes);

  const fullHash = sha256Hex(fullBytes);
  const lodHash = sha256Hex(lodBytes);
  const tris = countTriangles(fullDoc);
  const lodTris = countTriangles(lodDoc);
  console.log(
    `[WEARABLE] ${cfg.filename.padEnd(32)} | full=${(fullBytes.byteLength / 1024).toFixed(1).padStart(7)} KB (${tris} tris) | lod=${(lodBytes.byteLength / 1024).toFixed(1).padStart(6)} KB (${lodTris} tris)`,
  );

  return {
    id: cfg.id,
    slot: cfg.slot,
    filename: cfg.filename,
    lodFilename: cfg.lodFilename,
    url: `/assets/tryon/garments/${cfg.filename}`,
    lodUrl: `/assets/tryon/garments/${cfg.lodFilename}`,
    hasLod: true,
    skeletonId: RIG_ID,
    rigVersion: RIG_VERSION,
    title: cfg.sourceSpec.title,
    creator: cfg.sourceSpec.creator,
    sourceUrl: cfg.sourceSpec.sourceUrl,
    license: cfg.sourceSpec.license,
    licenseUrl: cfg.sourceSpec.licenseUrl,
    modelRepresentation: 'illustrative',
    modifications: getWearableModifications(cfg),
    version: PIPELINE_VERSION,
    isRealWorldAsset: true,
    proceduralFallback: false,
    triangles: tris,
    lodTriangles: lodTris,
    fullBytes: fullBytes.byteLength,
    lodBytes: lodBytes.byteLength,
    sha256: fullHash,
    lodSha256: lodHash,
  };
}

/**
 * Generates a genuine skin-aware simplified + texture-downscaled LOD GLB for a VALID digital human avatar.
 * Preserves all skins, bone hierarchy, skin weights (JOINTS_0 / WEIGHTS_0), UVs, and materials.
 * Rejects & marks `hasLod: false` if integrity or meaningful reduction thresholds are not satisfied.
 */
async function buildAvatarAsset(io, spec, { redownload = false } = {}) {
  const fullPath = path.join(AVATAR_DIR, spec.file);
  const lodPath = path.join(AVATAR_DIR, spec.lodFile);

  let hasLocalFull = false;
  try {
    const st = await fs.stat(fullPath);
    hasLocalFull = st.size > 100_000;
  } catch {
    hasLocalFull = false;
  }

  if (!hasLocalFull || redownload) {
    await downloadFile(spec.sourceUrl, fullPath);
  }

  const fullRaw = await fs.readFile(fullPath);
  const fullHash = sha256Hex(fullRaw);
  const fullDoc = await io.readBinary(new Uint8Array(fullRaw));
  const fullTris = countTriangles(fullDoc);
  const boneNames = new Set();
  for (const skin of fullDoc.getRoot().listSkins()) {
    for (const joint of skin.listJoints()) {
      if (joint.getName()) boneNames.add(joint.getName());
    }
  }
  const boneCount = boneNames.size;

  // Build genuine skin-aware simplified LOD
  const lodDoc = await io.readBinary(new Uint8Array(fullRaw));
  await lodDoc.transform(
    weld({ tolerance: 0.0001 }),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: 0.42,
      error: 0.002,
      lockBorder: true,
    }),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [1024, 1024],
      quality: 78,
    }),
    dedup(),
    prune(),
  );

  lodDoc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });

  const lodBytes = await io.writeBinary(lodDoc);
  const lodHash = sha256Hex(lodBytes);
  const verifyDoc = await io.readBinary(lodBytes);
  const lodTris = countTriangles(verifyDoc);

  // Verify skinning, canonical bones, UVs, and meaningful size & polygon reduction
  const lodBones = new Set();
  for (const skin of verifyDoc.getRoot().listSkins()) {
    for (const joint of skin.listJoints()) {
      if (joint.getName()) lodBones.add(joint.getName());
    }
  }
  const missingCanonical = CANONICAL_VALID_BONES.filter((b) => !lodBones.has(b.name));
  const allPrimsValid = verifyDoc
    .getRoot()
    .listMeshes()
    .every((m) =>
      m
        .listPrimitives()
        .every(
          (p) =>
            p.getAttribute('POSITION') &&
            p.getAttribute('NORMAL') &&
            p.getAttribute('TEXCOORD_0') &&
            p.getAttribute('JOINTS_0') &&
            p.getAttribute('WEIGHTS_0'),
        ),
    );
  const sizeReduced = lodBytes.byteLength <= fullRaw.byteLength * 0.75;
  const trisReduced = lodTris <= fullTris * 0.7;
  const lodValid =
    missingCanonical.length === 0 &&
    allPrimsValid &&
    sizeReduced &&
    trisReduced &&
    lodHash !== fullHash;

  if (lodValid) {
    await fs.writeFile(lodPath, lodBytes);
    const sizePct = ((1 - lodBytes.byteLength / fullRaw.byteLength) * 100).toFixed(1);
    const triPct = ((1 - lodTris / fullTris) * 100).toFixed(1);
    console.log(
      `[AVATAR]   ${spec.file.padEnd(20)} | full=${(fullRaw.byteLength / 1024).toFixed(1).padStart(6)} KB (${fullTris} tris) | lod=${(lodBytes.byteLength / 1024).toFixed(1).padStart(6)} KB (${lodTris} tris) | -${sizePct}% bytes, -${triPct}% tris`,
    );
  } else {
    try {
      await fs.unlink(lodPath);
    } catch {
      // ignore if absent
    }
    console.warn(
      `[AVATAR]   ${spec.file}: LOD failed integrity/reduction check (missing=${missingCanonical.length}, prims=${allPrimsValid}, sizeReduced=${sizeReduced}, trisReduced=${trisReduced}); marked hasLod=false.`,
    );
  }

  return {
    id: spec.id,
    name: spec.name,
    originNote: spec.originNote,
    genderPresentation: spec.genderPresentation,
    bodyShape: spec.bodyShape,
    heightCm: spec.heightCm,
    skinTone: spec.skinTone,
    file: spec.file,
    lodFile: lodValid ? spec.lodFile : null,
    url: `/assets/tryon/avatars/${spec.file}`,
    lodUrl: lodValid ? `/assets/tryon/avatars/${spec.lodFile}` : null,
    hasLod: lodValid,
    thumbnail: spec.thumbnail,
    thumbnailUrl: `/assets/tryon/thumbnails/${spec.thumbnail}`,
    fullBytes: fullRaw.byteLength,
    lodBytes: lodValid ? lodBytes.byteLength : null,
    fullKB: +(fullRaw.byteLength / 1024).toFixed(1),
    lodKB: lodValid ? +(lodBytes.byteLength / 1024).toFixed(1) : null,
    triangles: fullTris,
    lodTriangles: lodValid ? lodTris : null,
    sha256: fullHash,
    lodSha256: lodValid ? lodHash : null,
    boneCount,
    skeletonId: RIG_ID,
    rigVersion: RIG_VERSION,
    source: spec.source,
    sourceUrl: spec.sourcePageUrl || spec.sourceUrl,
    downloadUrl: spec.sourceUrl,
    creator: spec.creator,
    license: spec.license,
    licenseUrl: spec.licenseUrl,
    modelRepresentation: 'digital-human',
    modifications: lodValid
      ? [
          'Preserved original high-resolution VALID digital human GLB unmodified for full-detail studio mode',
          'Generated companion LOD via skin-aware Meshopt simplification (ratio 0.42, border-locked) and 1024px WebP textures preserving all skeleton bones and skin weights',
        ]
      : ['Preserved original high-resolution VALID digital human GLB unmodified (no separate LOD generated)'],
    version: PIPELINE_VERSION,
    verified: true,
  };
}

/**
 * Syncs manifest hashes, exact file sizes, triangle counts, and modification metadata
 * from existing GLB files on disk without re-downloading source models.
 */
async function syncExistingManifestMetadata(io, wearableConfigs) {
  const prevDisplay = JSON.parse(await fs.readFile(DISPLAY_REGISTER_PATH, 'utf8'));
  const specByFilename = new Map(REAL_DISPLAY_SPECS.map((s) => [s.filename, s]));
  const updatedDisplay = [];
  for (const item of prevDisplay.assets) {
    const spec = specByFilename.get(item.filename);
    const fullPath = path.join(ROOT, 'public', item.url);
    const lodPath = path.join(ROOT, 'public', item.lodUrl);
    const fullBuf = await fs.readFile(fullPath);
    const lodBuf = await fs.readFile(lodPath);
    const fullDoc = await io.readBinary(new Uint8Array(fullBuf));
    const lodDoc = await io.readBinary(new Uint8Array(lodBuf));
    updatedDisplay.push({
      ...item,
      hasLod: true,
      modelRepresentation: 'illustrative',
      modifications: spec ? getDisplayModifications(spec) : item.modifications || [],
      version: PIPELINE_VERSION,
      triangles: countTriangles(fullDoc),
      lodTriangles: countTriangles(lodDoc),
      fullBytes: fullBuf.byteLength,
      lodBytes: lodBuf.byteLength,
      sha256: sha256Hex(fullBuf),
      lodSha256: sha256Hex(lodBuf),
    });
  }

  const prevTryOn = JSON.parse(await fs.readFile(TRYON_REGISTER_PATH, 'utf8'));
  const cfgById = new Map(wearableConfigs.map((c) => [c.id, c]));
  const updatedGarments = [];
  for (const item of prevTryOn.garments) {
    const cfg = cfgById.get(item.id);
    const fullPath = path.join(ROOT, 'public', item.url);
    const lodPath = path.join(ROOT, 'public', item.lodUrl);
    const fullBuf = await fs.readFile(fullPath);
    const lodBuf = await fs.readFile(lodPath);
    const fullDoc = await io.readBinary(new Uint8Array(fullBuf));
    const lodDoc = await io.readBinary(new Uint8Array(lodBuf));
    updatedGarments.push({
      ...item,
      hasLod: true,
      modelRepresentation: 'illustrative',
      modifications: cfg ? getWearableModifications(cfg) : item.modifications || [],
      version: PIPELINE_VERSION,
      triangles: countTriangles(fullDoc),
      lodTriangles: countTriangles(lodDoc),
      fullBytes: fullBuf.byteLength,
      lodBytes: lodBuf.byteLength,
      sha256: sha256Hex(fullBuf),
      lodSha256: sha256Hex(lodBuf),
    });
  }

  return { updatedDisplay, updatedGarments, prevTryOn };
}

function getWearableConfigs(specByKey) {
  return [
    {
      id: 'garment-shemma-overcoat',
      slot: 'outerwear',
      filename: 'wearable-shemma-overcoat.glb',
      lodFilename: 'wearable-shemma-overcoat.lod.glb',
      sourceSpec: specByKey.get('shemma-overcoat'),
      mode: 'apparel',
      targetBottomY: 0.56,
      targetTopY: 1.48,
      targetWidthX: 1.18,
      targetDepthZ: 0.34,
      centerZ: -0.005,
      sleeveLift: { shoulderX: 0.175, shoulderY: 1.39, liftAngleRad: 0.58 },
      weightFn: (x, y, z) => computeTorsoArmWeights(x, y, z, true),
      lodRatio: 0.5,
    },
    {
      id: 'garment-obsidian-blazer',
      slot: 'outerwear',
      filename: 'wearable-obsidian-blazer.glb',
      lodFilename: 'wearable-obsidian-blazer.lod.glb',
      sourceSpec: specByKey.get('obsidian-blazer'),
      mode: 'apparel',
      targetBottomY: 0.9,
      targetTopY: 1.49,
      targetWidthX: 1.12,
      targetDepthZ: 0.31,
      centerZ: -0.005,
      sleeveLift: { shoulderX: 0.175, shoulderY: 1.39, liftAngleRad: 0.62 },
      weightFn: (x, y, z) => computeTorsoArmWeights(x, y, z, false),
      lodRatio: 0.5,
    },
    {
      id: 'garment-linen-tunic-shirt',
      slot: 'top',
      filename: 'wearable-linen-tunic-shirt.glb',
      lodFilename: 'wearable-linen-tunic-shirt.lod.glb',
      sourceSpec: specByKey.get('linen-tunic-shirt'),
      mode: 'apparel',
      targetBottomY: 0.88,
      targetTopY: 1.48,
      targetWidthX: 0.88,
      targetDepthZ: 0.27,
      centerZ: -0.008,
      sleeveLift: { shoulderX: 0.17, shoulderY: 1.39, liftAngleRad: 0.88 },
      weightFn: (x, y, z) => computeTorsoArmWeights(x, y, z, false),
      lodRatio: 0.42,
    },
    {
      id: 'garment-pleated-trousers',
      slot: 'bottom',
      filename: 'wearable-pleated-trousers.glb',
      lodFilename: 'wearable-pleated-trousers.lod.glb',
      sourceSpec: specByKey.get('pleated-trousers'),
      mode: 'apparel',
      targetBottomY: 0.09,
      targetTopY: 1.05,
      targetWidthX: 0.39,
      targetDepthZ: 0.255,
      centerZ: -0.014,
      sleeveLift: null,
      weightFn: (x, y) => computeTrouserWeights(x, y),
      lodRatio: 0.55,
    },
    {
      id: 'garment-habesha-midi-dress',
      slot: 'dress',
      filename: 'wearable-habesha-midi-dress.glb',
      lodFilename: 'wearable-habesha-midi-dress.lod.glb',
      sourceSpec: specByKey.get('habesha-midi-dress'),
      mode: 'apparel',
      targetBottomY: 0.36,
      targetTopY: 1.44,
      targetWidthX: 0.64,
      targetDepthZ: 0.34,
      centerZ: -0.01,
      sleeveLift: null,
      weightFn: (x, y) => computeDressWeights(x, y),
      lodRatio: 0.5,
    },
    {
      id: 'garment-chelsea-boots',
      slot: 'footwear',
      filename: 'wearable-chelsea-boots.glb',
      lodFilename: 'wearable-chelsea-boots.lod.glb',
      sourceSpec: specByKey.get('chelsea-boot'),
      mode: 'footwear',
      targetHeightM: 0.215,
      footOffsetX: 0.084,
      footShiftZ: 0.072,
      weightFn: (x, y, z) => computeFootwearWeights(x, y, z),
      lodRatio: 0.48,
    },
    {
      id: 'garment-court-sneakers',
      slot: 'footwear',
      filename: 'wearable-court-sneakers.glb',
      lodFilename: 'wearable-court-sneakers.lod.glb',
      sourceSpec: specByKey.get('court-sneaker'),
      mode: 'footwear',
      targetHeightM: 0.148,
      footOffsetX: 0.084,
      footShiftZ: 0.075,
      weightFn: (x, y, z) => computeFootwearWeights(x, y, z),
      lodRatio: 0.45,
    },
    {
      id: 'garment-horizon-sunglasses',
      slot: 'accessory',
      filename: 'wearable-horizon-sunglasses.glb',
      lodFilename: 'wearable-horizon-sunglasses.lod.glb',
      sourceSpec: specByKey.get('horizon-sunglasses'),
      mode: 'eyewear',
      weightFn: () => [[BONE_IDX.Head, 1.0]],
      lodRatio: 0.5,
    },
  ];
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const args = new Set(rawArgs);
  const avatarsOnly = args.has('--avatars-only');
  const catalogOnly = args.has('--catalog-only');
  const syncManifests = args.has('--sync-manifests');
  const redownloadAvatars = args.has('--redownload-avatars');
  const onlyArg = rawArgs.find((a) => a.startsWith('--only='));
  const onlyKey = onlyArg ? onlyArg.slice('--only='.length) : null;

  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(MODEL_DIR, { recursive: true });
  await fs.mkdir(GARMENT_DIR, { recursive: true });
  await fs.mkdir(AVATAR_DIR, { recursive: true });
  await fs.mkdir(THUMB_DIR, { recursive: true });

  const io = createIO();
  const specByKey = new Map(REAL_DISPLAY_SPECS.map((s) => [s.key, s]));
  const wearableConfigs = getWearableConfigs(specByKey);

  let avatarAssets;
  let displayAssets;
  let garmentAssets;

  if (onlyKey) {
    const spec = specByKey.get(onlyKey);
    if (!spec) throw new Error(`Unknown asset key for --only: ${onlyKey}`);
    console.log(`=== Rebuilding targeted asset: ${onlyKey} ===`);
    await fs.rm(path.join(CACHE_DIR, `${onlyKey}.glb`), { force: true });
    const rebuiltDisplay = await buildDisplayAsset(io, spec);
    const prevDisplay = JSON.parse(await fs.readFile(DISPLAY_REGISTER_PATH, 'utf8'));
    displayAssets = prevDisplay.assets.map((a) =>
      a.filename === spec.filename ? rebuiltDisplay : a,
    );

    const prevTryOn = JSON.parse(await fs.readFile(TRYON_REGISTER_PATH, 'utf8'));
    avatarAssets = prevTryOn.avatars;
    garmentAssets = [...prevTryOn.garments];
    const matchingWearable = wearableConfigs.find((c) => c.sourceSpec?.key === onlyKey);
    if (matchingWearable) {
      const rebuiltWearable = await buildWearableAsset(io, matchingWearable);
      garmentAssets = garmentAssets.map((g) => (g.id === matchingWearable.id ? rebuiltWearable : g));
    }
  } else if (avatarsOnly) {
    console.log('=== Building Genuine Skin-Aware LODs for 6 VALID Avatars ===');
    avatarAssets = [];
    for (const spec of VALID_AVATAR_SPECS) {
      avatarAssets.push(await buildAvatarAsset(io, spec, { redownload: redownloadAvatars }));
    }
    const synced = await syncExistingManifestMetadata(io, wearableConfigs);
    displayAssets = synced.updatedDisplay;
    garmentAssets = synced.updatedGarments;
  } else if (syncManifests) {
    console.log('=== Syncing Manifest Hashes & Provenance from Existing GLBs ===');
    const synced = await syncExistingManifestMetadata(io, wearableConfigs);
    displayAssets = synced.updatedDisplay;
    garmentAssets = synced.updatedGarments;
    avatarAssets = [];
    for (const spec of VALID_AVATAR_SPECS) {
      const fullPath = path.join(AVATAR_DIR, spec.file);
      const lodPath = path.join(AVATAR_DIR, spec.lodFile);
      const fullBuf = await fs.readFile(fullPath);
      const fullDoc = await io.readBinary(new Uint8Array(fullBuf));
      let hasLod = false;
      let lodBuf = null;
      let lodTris = null;
      try {
        lodBuf = await fs.readFile(lodPath);
        const lodDoc = await io.readBinary(new Uint8Array(lodBuf));
        lodTris = countTriangles(lodDoc);
        hasLod = sha256Hex(lodBuf) !== sha256Hex(fullBuf);
      } catch {
        hasLod = false;
      }
      const prev = synced.prevTryOn.avatars.find((a) => a.id === spec.id) || {};
      avatarAssets.push({
        ...prev,
        ...spec,
        url: `/assets/tryon/avatars/${spec.file}`,
        lodUrl: hasLod ? `/assets/tryon/avatars/${spec.lodFile}` : null,
        lodFile: hasLod ? spec.lodFile : null,
        hasLod,
        thumbnailUrl: `/assets/tryon/thumbnails/${spec.thumbnail}`,
        fullBytes: fullBuf.byteLength,
        lodBytes: hasLod && lodBuf ? lodBuf.byteLength : null,
        fullKB: +(fullBuf.byteLength / 1024).toFixed(1),
        lodKB: hasLod && lodBuf ? +(lodBuf.byteLength / 1024).toFixed(1) : null,
        triangles: countTriangles(fullDoc),
        lodTriangles: hasLod ? lodTris : null,
        sha256: sha256Hex(fullBuf),
        lodSha256: hasLod && lodBuf ? sha256Hex(lodBuf) : null,
        sourceUrl: spec.sourcePageUrl,
        downloadUrl: spec.sourceUrl,
        modelRepresentation: 'digital-human',
        version: PIPELINE_VERSION,
        verified: true,
      });
    }
  } else {
    if (!catalogOnly) {
      console.log('=== Building Genuine Skin-Aware LODs for 6 VALID Avatars ===');
      avatarAssets = [];
      for (const spec of VALID_AVATAR_SPECS) {
        avatarAssets.push(await buildAvatarAsset(io, spec, { redownload: redownloadAvatars }));
      }
    } else {
      const prevTryOn = JSON.parse(await fs.readFile(TRYON_REGISTER_PATH, 'utf8'));
      avatarAssets = prevTryOn.avatars;
    }

    console.log('\n=== Building 15 Real-World Display Assets + LODs ===');
    displayAssets = [];
    for (const spec of REAL_DISPLAY_SPECS) {
      displayAssets.push(await buildDisplayAsset(io, spec));
    }

    console.log('\n=== Re-Rigging 8 Real-World Wearables to valid-humanoid-v2 ===');
    garmentAssets = [];
    for (const cfg of wearableConfigs) {
      garmentAssets.push(await buildWearableAsset(io, cfg));
    }
  }

  // Write canonical Display Asset Register
  const displayRegister = {
    schemaVersion: PIPELINE_VERSION,
    pipeline: 'scripts/build-real-3d-catalog.mjs',
    generatedAt: new Date().toISOString(),
    description:
      '15 real-world open-licensed 3D display assets (Poly Haven CC0, KhronosGroup CC-BY-4.0, Google Scanned Objects CC-BY-4.0, Objaverse Clean CC-BY-4.0) with compressed 1K WebP textures, Meshopt geometry, companion LODs, and SHA-256 integrity hashes.',
    assets: displayAssets,
  };
  await fs.writeFile(DISPLAY_REGISTER_PATH, JSON.stringify(displayRegister, null, 2) + '\n');

  // Write canonical Try-On Asset Register
  const nextTryOnRegister = {
    schemaVersion: PIPELINE_VERSION,
    pipeline: 'scripts/build-real-3d-catalog.mjs',
    canonicalSkeletonId: RIG_ID,
    canonicalRigVersion: RIG_VERSION,
    coreBones: CANONICAL_VALID_BONES.map((b) => b.name),
    generatedAt: new Date().toISOString(),
    description:
      '6 MIT-licensed VALID digital human avatars (with genuine skin-aware simplified LODs) + 8 real-world open-licensed 3D garments, footwear, and eyewear re-rigged to valid-humanoid-v2 with WebP textures, Meshopt compression, companion LODs, and SHA-256 integrity hashes.',
    avatars: avatarAssets,
    garments: garmentAssets,
  };
  await fs.writeFile(TRYON_REGISTER_PATH, JSON.stringify(nextTryOnRegister, null, 2) + '\n');

  console.log('\nDONE: Canonical 3D asset build & registry sync completed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
