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
 * Canonical 22 core VALID bones measured directly from `avatar-selam.glb`
 * (matching all 6 MIT-licensed VALID digital human avatars).
 * Units: meters, Y-up, facing +Z.
 */
const CANONICAL_VALID_BONES = [
  { name: 'Hips', parent: null, pos: [0.0, 0.9801, -0.0274] },
  { name: 'Spine', parent: 'Hips', pos: [0.0, 1.0231, -0.0274] },
  { name: 'Spine1', parent: 'Spine', pos: [0.0, 1.1092, -0.0274] },
  { name: 'Spine2', parent: 'Spine1', pos: [0.0, 1.1927, -0.0205] },
  { name: 'Neck', parent: 'Spine2', pos: [0.0, 1.4541, 0.033] },
  { name: 'Head', parent: 'Neck', pos: [0.0, 1.5508, 0.0593] },
  { name: 'LeftShoulder', parent: 'Spine2', pos: [0.0332, 1.4187, 0.0064] },
  { name: 'LeftArm', parent: 'LeftShoulder', pos: [0.1718, 1.4024, 0.0135] },
  { name: 'LeftForeArm', parent: 'LeftArm', pos: [0.4236, 1.4229, -0.0069] },
  { name: 'LeftHand', parent: 'LeftForeArm', pos: [0.652, 1.4085, 0.0074] },
  { name: 'RightShoulder', parent: 'Spine2', pos: [-0.0332, 1.4187, 0.0064] },
  { name: 'RightArm', parent: 'RightShoulder', pos: [-0.1718, 1.4024, 0.0135] },
  { name: 'RightForeArm', parent: 'RightArm', pos: [-0.4236, 1.4229, -0.0069] },
  { name: 'RightHand', parent: 'RightForeArm', pos: [-0.652, 1.4085, 0.0074] },
  { name: 'LeftUpLeg', parent: 'Hips', pos: [0.0866, 0.9351, 0.0605] },
  { name: 'LeftLeg', parent: 'LeftUpLeg', pos: [0.089, 0.5148, 0.0447] },
  { name: 'LeftFoot', parent: 'LeftLeg', pos: [0.0798, 0.0962, 0.0299] },
  { name: 'LeftToeBase', parent: 'LeftFoot', pos: [0.0777, 0.0359, 0.1638] },
  { name: 'RightUpLeg', parent: 'Hips', pos: [-0.0866, 0.9351, 0.0605] },
  { name: 'RightLeg', parent: 'RightUpLeg', pos: [-0.089, 0.5148, 0.0447] },
  { name: 'RightFoot', parent: 'RightLeg', pos: [-0.0798, 0.0962, 0.0299] },
  { name: 'RightToeBase', parent: 'RightFoot', pos: [-0.0777, 0.0359, 0.1638] },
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

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

/**
 * Extracts exact skinned rest-pose body cross-sections from `avatar-selam.glb` so every
 * wearable garment conforms directly to VALID's true anatomical surface envelope.
 */
async function extractCanonicalAvatarProfile(io) {
  const avatarPath = path.join(AVATAR_DIR, 'avatar-selam.glb');
  const doc = await io.read(avatarPath);
  const root = doc.getRoot();
  const meshNode = root
    .listNodes()
    .find((n) => n.getMesh() && n.getMesh().getName().includes('H_DDS'));
  if (!meshNode) {
    throw new Error('Could not find H_DDS mesh in canonical avatar-selam.glb');
  }
  const skin = meshNode.getSkin();
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices().getArray();
  const skinMats = joints.map((j, idx) => mulMat4(j.getWorldMatrix(), ibm.subarray(idx * 16, idx * 16 + 16)));

  const pts = [];
  for (const p of meshNode.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    const jAttr = p.getAttribute('JOINTS_0');
    const wAttr = p.getAttribute('WEIGHTS_0');
    const v = [0, 0, 0];
    const jv = [0, 0, 0, 0];
    const wv = [0, 0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      jAttr.getElement(i, jv);
      wAttr.getElement(i, wv);
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 4; k++) {
        const w = wv[k];
        if (w <= 0) continue;
        const m = skinMats[jv[k]];
        sx += w * (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]);
        sy += w * (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]);
        sz += w * (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
      }
      pts.push([sx, sy, sz]);
    }
  }

  // 1. Torso slices (y = 0.84..1.48, step 0.02, excluding arms |x| > 0.215)
  const torsoSlices = [];
  for (let y = 0.84; y <= 1.485; y += 0.02) {
    const maxAbsX = y > 1.32 ? 0.215 : 0.205;
    const sl = pts.filter((p) => Math.abs(p[1] - y) <= 0.015 && Math.abs(p[0]) <= maxAbsX);
    if (sl.length < 8) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of sl) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    torsoSlices.push({
      y,
      cx: 0,
      cz: (minZ + maxZ) * 0.5,
      rx: Math.max(0.06, (maxX - minX) * 0.5),
      rz: Math.max(0.06, (maxZ - minZ) * 0.5),
      minZ,
      maxZ,
    });
  }

  // 2. Arm slices (absX = 0.18..0.66, step 0.02, y in 1.30..1.52)
  const armSlices = [];
  for (let ax = 0.18; ax <= 0.665; ax += 0.02) {
    const sl = pts.filter(
      (p) => Math.abs(Math.abs(p[0]) - ax) <= 0.015 && p[1] >= 1.30 && p[1] <= 1.52,
    );
    if (sl.length < 6) continue;
    let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of sl) {
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    armSlices.push({
      ax,
      cy: (minY + maxY) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      ry: Math.max(0.032, (maxY - minY) * 0.5),
      rz: Math.max(0.032, (maxZ - minZ) * 0.5),
    });
  }

  // 3. Leg slices (y = 0.06..0.92, step 0.02, +X side mirrored symmetrically)
  const legSlices = [];
  for (let y = 0.06; y <= 0.925; y += 0.02) {
    const sl = pts.filter((p) => p[0] > 0.002 && Math.abs(p[1] - y) <= 0.015);
    if (sl.length < 6) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of sl) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    legSlices.push({
      y,
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      rx: Math.max(0.042, (maxX - minX) * 0.5),
      rz: Math.max(0.048, (maxZ - minZ) * 0.5),
    });
  }

  function sampleLinear(arr, key, val) {
    if (val <= arr[0][key]) return arr[0];
    if (val >= arr[arr.length - 1][key]) return arr[arr.length - 1];
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i];
      const b = arr[i + 1];
      if (val >= a[key] && val <= b[key]) {
        const t = (val - a[key]) / Math.max(1e-6, b[key] - a[key]);
        const out = {};
        for (const k of Object.keys(a)) {
          out[k] = lerp(a[k], b[k], t);
        }
        return out;
      }
    }
    return arr[arr.length - 1];
  }

  return {
    sampleTorso: (y) => sampleLinear(torsoSlices, 'y', y),
    sampleArm: (ax) => sampleLinear(armSlices, 'ax', ax),
    sampleLeg: (y, side) => {
      const s = sampleLinear(legSlices, 'y', y);
      return { ...s, cx: s.cx * (side >= 0 ? 1 : -1) };
    },
    noseBridge: { y: 1.599, z: 0.1485 },
  };
}

/**
 * Computes radial push-out against an elliptical cross-section (cx, cz, rx + pad, rz + pad).
 */
function pushOutsideEllipseXZ(p, cx, cz, rx, rz, padX, padZ) {
  const dx = p[0] - cx;
  const dz = p[2] - cz;
  const ax = rx + padX;
  const az = rz + padZ;
  const norm = Math.hypot(dx / ax, dz / az);
  if (norm < 1.0) {
    if (norm < 1e-4) {
      p[2] = cz + az;
    } else {
      const s = 1.0 / norm;
      p[0] = cx + dx * s;
      p[2] = cz + dz * s;
    }
  }
}

function pushOutsideArmTubeYZ(p, cy, cz, ry, rz, pad) {
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  const ay = ry + pad;
  const az = rz + pad;
  const norm = Math.hypot(dy / ay, dz / az);
  if (norm < 1.0) {
    if (norm < 1e-4) {
      p[1] = cy + ay;
    } else {
      const s = 1.0 / norm;
      p[1] = cy + dy * s;
      p[2] = cz + dz * s;
    }
  }
}

/**
 * Recomputes smooth vertex normals after anatomical refitting so folds and cloth lighting remain crisp.
 */
function recomputeDocNormals(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const nor = prim.getAttribute('NORMAL');
      if (!pos || !nor) continue;
      const pArr = pos.getArray();
      const count = pos.getCount();
      const acc = new Float32Array(count * 3);
      const idx = prim.getIndices();

      const accumTri = (i0, i1, i2) => {
        const ax = pArr[i0 * 3], ay = pArr[i0 * 3 + 1], az = pArr[i0 * 3 + 2];
        const bx = pArr[i1 * 3], by = pArr[i1 * 3 + 1], bz = pArr[i1 * 3 + 2];
        const cx = pArr[i2 * 3], cy = pArr[i2 * 3 + 1], cz = pArr[i2 * 3 + 2];
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        acc[i0 * 3] += nx; acc[i0 * 3 + 1] += ny; acc[i0 * 3 + 2] += nz;
        acc[i1 * 3] += nx; acc[i1 * 3 + 1] += ny; acc[i1 * 3 + 2] += nz;
        acc[i2 * 3] += nx; acc[i2 * 3 + 1] += ny; acc[i2 * 3 + 2] += nz;
      };

      if (idx) {
        const iArr = idx.getArray();
        for (let i = 0; i + 2 < iArr.length; i += 3) {
          accumTri(iArr[i], iArr[i + 1], iArr[i + 2]);
        }
      } else {
        for (let i = 0; i + 2 < count; i += 3) {
          accumTri(i, i + 1, i + 2);
        }
      }

      const nArr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const nx = acc[i * 3], ny = acc[i * 3 + 1], nz = acc[i * 3 + 2];
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-8) {
          nArr[i * 3] = nx / len;
          nArr[i * 3 + 1] = ny / len;
          nArr[i * 3 + 2] = nz / len;
        } else {
          nArr[i * 3] = 0;
          nArr[i * 3 + 1] = 1;
          nArr[i * 3 + 2] = 0;
        }
      }
      nor.setArray(nArr);
    }
  }
}

function setAllMaterialsDoubleSided(doc) {
  for (const mat of doc.getRoot().listMaterials()) {
    mat.setDoubleSided(true);
  }
}

/**
 * Helper: transforms vertices of a subset of scene mesh nodes.
 */
function transformNodeVertices(nodes, fn) {
  for (const node of nodes) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const pArr = pos.getArray();
      const p = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        p[0] = pArr[i * 3];
        p[1] = pArr[i * 3 + 1];
        p[2] = pArr[i * 3 + 2];
        fn(p, node.getName());
        pArr[i * 3] = p[0];
        pArr[i * 3 + 1] = p[1];
        pArr[i * 3 + 2] = p[2];
      }
      pos.setArray(pArr);
    }
  }
}

function computeNodesBounds(nodes) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const node of nodes) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const arr = pos.getArray();
      for (let i = 0; i < pos.getCount(); i++) {
        const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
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
 * Fits `linen-tunic-shirt` (CLO3D button-down shirt with separate torso & sleeve meshes)
 * cleanly onto VALID's T-pose torso and horizontal arms with zero armhole tearing.
 */
function fitShirtWithSeparateSleeves(doc, profile) {
  const nodes = doc.getRoot().listScenes()[0].listChildren().filter((n) => n.getMesh());
  const leftSleeveNames = new Set(['Part_8', 'Part_2']);
  const rightSleeveNames = new Set(['Part_7', 'Part_3']);
  const torsoNodes = nodes.filter(
    (n) => !leftSleeveNames.has(n.getName()) && !rightSleeveNames.has(n.getName()),
  );
  const leftSleeveNodes = nodes.filter((n) => leftSleeveNames.has(n.getName()));
  const rightSleeveNodes = nodes.filter((n) => rightSleeveNames.has(n.getName()));

  // 1. Measure torso alone (excluding hanging sleeves!)
  const tb = computeNodesBounds(torsoNodes);
  const targetBottomY = 0.87;
  const targetTopY = 1.485;
  const scaleY = (targetTopY - targetBottomY) / Math.max(tb.size[1], 0.001);
  const scaleX = 0.425 / Math.max(tb.size[0], 0.001);
  const scaleZ = 0.29 / Math.max(tb.size[2], 0.001);

  // Measure torso Z center per Y slice so we align it directly to Selam's torso Z spine curve
  const torsoPts = [];
  for (const node of torsoNodes) {
    for (const prim of node.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const arr = pos.getArray();
      for (let i = 0; i < pos.getCount(); i++) {
        const y = targetBottomY + (arr[i * 3 + 1] - tb.min[1]) * scaleY;
        const z = (arr[i * 3 + 2] - tb.center[2]) * scaleZ;
        torsoPts.push([y, z]);
      }
    }
  }
  const torsoSliceCz = (y) => {
    const sl = torsoPts.filter((pt) => Math.abs(pt[0] - y) <= 0.025);
    if (sl.length < 4) return 0;
    let mn = Infinity, mx = -Infinity;
    for (const pt of sl) {
      if (pt[1] < mn) mn = pt[1];
      if (pt[1] > mx) mx = pt[1];
    }
    return (mn + mx) * 0.5;
  };

  transformNodeVertices(torsoNodes, (p) => {
    p[0] = (p[0] - tb.center[0]) * scaleX;
    p[1] = targetBottomY + (p[1] - tb.min[1]) * scaleY;
    p[2] = (p[2] - tb.center[2]) * scaleZ;
    const av = profile.sampleTorso(clamp(p[1], 0.86, 1.45));
    const gCz = torsoSliceCz(p[1]);
    p[2] += av.cz - gCz;
    // Guarantee clean clearance outside avatar torso (exclude collar above 1.43)
    if (p[1] <= 1.43) {
      pushOutsideEllipseXZ(p, 0, av.cz, av.rx, av.rz, 0.014, 0.015);
    }
  });

  // 2. Unfold each hanging sleeve cleanly onto VALID's horizontal T-pose arm axis
  const unfoldSleeveSide = (sleeveNodes, side) => {
    // Collect original sleeve vertices to trace its centerline (cx(y), cz(y))
    const rawPts = [];
    for (const node of sleeveNodes) {
      for (const prim of node.getMesh().listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        const arr = pos.getArray();
        for (let i = 0; i < pos.getCount(); i++) {
          rawPts.push([arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]]);
        }
      }
    }
    let minY = Infinity, maxY = -Infinity;
    for (const pt of rawPts) {
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
    // Build centerline bins from cuff (minY) to shoulder cap (maxY)
    const bins = [];
    const steps = 16;
    for (let s = 0; s <= steps; s++) {
      const y = lerp(minY + 0.01, maxY - 0.01, s / steps);
      const sl = rawPts.filter((pt) => Math.abs(pt[1] - y) <= 0.032);
      if (sl.length < 4) continue;
      let mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity;
      for (const pt of sl) {
        if (pt[0] < mnX) mnX = pt[0];
        if (pt[0] > mxX) mxX = pt[0];
        if (pt[2] < mnZ) mnZ = pt[2];
        if (pt[2] > mxZ) mxZ = pt[2];
      }
      bins.push({
        y,
        cx: (mnX + mxX) * 0.5,
        cz: (mnZ + mxZ) * 0.5,
      });
    }
    const sampleSleeveCenter = (y) => {
      if (y <= bins[0].y) return bins[0];
      if (y >= bins[bins.length - 1].y) return bins[bins.length - 1];
      for (let i = 0; i < bins.length - 1; i++) {
        if (y >= bins[i].y && y <= bins[i + 1].y) {
          const t = (y - bins[i].y) / Math.max(1e-6, bins[i + 1].y - bins[i].y);
          return {
            cx: lerp(bins[i].cx, bins[i + 1].cx, t),
            cz: lerp(bins[i].cz, bins[i + 1].cz, t),
          };
        }
      }
      return bins[bins.length - 1];
    };

    const armStartX = 0.162; // slight overlap inside torso armhole for seamless shoulder join
    const armEndX = 0.618;   // clean tailored cuff right above wrist (LeftHand=0.652)
    const sleeveH = Math.max(0.05, maxY - minY);

    transformNodeVertices(sleeveNodes, (p) => {
      // Progress t = 0 at shoulder cap (maxY) -> t = 1 at cuff (minY)
      const t = clamp((maxY - p[1]) / sleeveH, 0, 1);
      const sc = sampleSleeveCenter(p[1]);
      // Local cross-section offset around hanging sleeve tube:
      // localOut is pointing outward (+side in X), localZ is front/back
      const localOut = (p[0] - sc.cx) * side;
      const localZ = p[2] - sc.cz;

      // Map directly onto VALID's horizontal T-pose arm!
      // When arm lifts 90 deg from hanging down (-Y) to horizontal (+side X):
      // outer side of sleeve (+localOut) rotates to top of arm (+Y), inner side (-localOut) to bottom (-Y).
      const targetAbsX = lerp(armStartX, armEndX, t);
      const avArm = profile.sampleArm(clamp(targetAbsX, 0.19, 0.64));

      // Gentle radial scaling of sleeve cross-section so it looks tailored and clears arm cleanly
      const tubeScale = lerp(1.06, 0.92, t);
      const capPullIn = smoothstep(0.08, 0.0, t) * 0.028;

      p[0] = side * (targetAbsX - capPullIn);
      p[1] = avArm.cy + localOut * tubeScale * scaleY;
      p[2] = avArm.cz + localZ * tubeScale * scaleZ;

      // Guarantee full clearance outside avatar arm
      const pad = lerp(0.018, 0.014, t);
      pushOutsideArmTubeYZ(p, avArm.cy, avArm.cz, avArm.ry, avArm.rz, pad);
    });
  };

  unfoldSleeveSide(leftSleeveNodes, 1);
  unfoldSleeveSide(rightSleeveNodes, -1);
  recomputeDocNormals(doc);
  setAllMaterialsDoubleSided(doc);
}

/**
 * Fits outerwear garments whose sleeves are joined in the same mesh as the torso
 * (`obsidian-blazer` leather moto jacket and `shemma-overcoat` flared coat).
 * Measures torso width independently of sleeves, aligns torso & skirt to Selam's spine,
 * and smoothly unfolds ONLY the sleeve tubes onto VALID's horizontal T-pose arm axis.
 */
function fitOuterwearWithAngledSleeves(doc, profile, opts) {
  const {
    targetBottomY,
    targetTopY,
    targetTorsoWidthX,
    targetTorsoDepthZ,
    rawSleeveMinYRatio,
    rawSleeveStartAbsX,
    armEndAbsX,
    torsoPadX,
    torsoPadZ,
    skirtPad,
    armPad,
    hasSkirt,
  } = opts;

  // Gather all raw vertices to inspect torso-only bounds and sleeve centerline curve
  const allPts = [];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const arr = pos.getArray();
      for (let i = 0; i < pos.getCount(); i++) {
        allPts.push([arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]]);
      }
    }
  }
  const b = computeDocBounds(doc);
  const rawH = Math.max(b.size[1], 0.001);
  const rawSleeveMinY = b.min[1] + rawH * rawSleeveMinYRatio;

  // Measure torso-only bounds (upper torso chest zone excluding flared skirt & sleeves)
  const chestPts = allPts.filter(
    (pt) =>
      pt[1] >= b.min[1] + rawH * (hasSkirt ? 0.52 : 0.15) &&
      pt[1] <= b.min[1] + rawH * 0.85 &&
      Math.abs(pt[0] - b.center[0]) <= rawSleeveStartAbsX,
  );
  let cMinX = Infinity, cMaxX = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
  for (const pt of chestPts) {
    if (pt[0] < cMinX) cMinX = pt[0];
    if (pt[0] > cMaxX) cMaxX = pt[0];
    if (pt[2] < cMinZ) cMinZ = pt[2];
    if (pt[2] > cMaxZ) cMaxZ = pt[2];
  }
  const rawTorsoW = Math.max(0.15, cMaxX - cMinX);
  const rawTorsoD = Math.max(0.12, cMaxZ - cMinZ);
  const rawTorsoCx = (cMinX + cMaxX) * 0.5;
  const rawTorsoCz = (cMinZ + cMaxZ) * 0.5;

  const scaleY = (targetTopY - targetBottomY) / rawH;
  const scaleX = targetTorsoWidthX / rawTorsoW;
  const scaleZ = targetTorsoDepthZ / rawTorsoD;

  // Measure sleeve centerline curve (cy(absX), cz(absX)) for |x| >= rawSleeveStartAbsX
  const maxRawAbsX = Math.max(Math.abs(b.max[0] - rawTorsoCx), Math.abs(b.min[0] - rawTorsoCx));
  const sleeveBins = [];
  for (let ax = rawSleeveStartAbsX; ax <= maxRawAbsX; ax += 0.04) {
    const sl = allPts.filter(
      (pt) =>
        pt[1] >= rawSleeveMinY &&
        Math.abs(Math.abs(pt[0] - rawTorsoCx) - ax) <= 0.025,
    );
    if (sl.length < 4) continue;
    let mnY = Infinity, mxY = -Infinity, mnZ = Infinity, mxZ = -Infinity;
    for (const pt of sl) {
      if (pt[1] < mnY) mnY = pt[1];
      if (pt[1] > mxY) mxY = pt[1];
      if (pt[2] < mnZ) mnZ = pt[2];
      if (pt[2] > mxZ) mxZ = pt[2];
    }
    sleeveBins.push({
      ax,
      cy: (mnY + mxY) * 0.5,
      cz: (mnZ + mxZ) * 0.5,
    });
  }
  const sampleSleeveCurve = (ax) => {
    if (sleeveBins.length === 0) return { cy: b.min[1] + rawH * 0.72, cz: rawTorsoCz };
    if (ax <= sleeveBins[0].ax) return sleeveBins[0];
    if (ax >= sleeveBins[sleeveBins.length - 1].ax) return sleeveBins[sleeveBins.length - 1];
    for (let i = 0; i < sleeveBins.length - 1; i++) {
      if (ax >= sleeveBins[i].ax && ax <= sleeveBins[i + 1].ax) {
        const t = (ax - sleeveBins[i].ax) / Math.max(1e-6, sleeveBins[i + 1].ax - sleeveBins[i].ax);
        return {
          cy: lerp(sleeveBins[i].cy, sleeveBins[i + 1].cy, t),
          cz: lerp(sleeveBins[i].cz, sleeveBins[i + 1].cz, t),
        };
      }
    }
    return sleeveBins[sleeveBins.length - 1];
  };

  // Precompute torso Z center per scaled Y slice (excluding sleeves)
  const scaledTorsoPts = allPts
    .filter((pt) => Math.abs(pt[0] - rawTorsoCx) <= rawSleeveStartAbsX || pt[1] < rawSleeveMinY)
    .map((pt) => [
      targetBottomY + (pt[1] - b.min[1]) * scaleY,
      (pt[2] - rawTorsoCz) * scaleZ,
    ]);
  const sampleGarmentTorsoCz = (y) => {
    const sl = scaledTorsoPts.filter((pt) => Math.abs(pt[0] - y) <= 0.03);
    if (sl.length < 4) return 0;
    let mn = Infinity, mx = -Infinity;
    for (const pt of sl) {
      if (pt[1] < mn) mn = pt[1];
      if (pt[1] > mx) mx = pt[1];
    }
    return (mn + mx) * 0.5;
  };

  const scaledSleeveStartX = rawSleeveStartAbsX * scaleX;
  const scaledMaxAbsX = maxRawAbsX * scaleX;

  transformAllVertices(doc, (p) => {
    const rawDx = p[0] - rawTorsoCx;
    const rawAbsX = Math.abs(rawDx);
    const side = rawDx >= 0 ? 1 : -1;
    const rawY = p[1];
    const rawZ = p[2];

    // Smooth mask separating sleeves from torso/skirt
    const ySleeveMask = smoothstep(rawSleeveMinY - 0.03, rawSleeveMinY + 0.05, rawY);
    const xSleeveMask = smoothstep(rawSleeveStartAbsX - 0.035, rawSleeveStartAbsX + 0.045, rawAbsX);
    const sleeveMask = ySleeveMask * xSleeveMask;

    // 1. Torso-mapped coordinates
    const torsoX = rawDx * scaleX;
    const torsoY = targetBottomY + (rawY - b.min[1]) * scaleY;
    let torsoZ = (rawZ - rawTorsoCz) * scaleZ;
    const avTorso = profile.sampleTorso(clamp(torsoY, 0.85, 1.45));
    const gCz = sampleGarmentTorsoCz(torsoY);
    torsoZ += avTorso.cz - gCz;

    if (sleeveMask < 0.001) {
      p[0] = torsoX;
      p[1] = torsoY;
      p[2] = torsoZ;
      if (p[1] >= 0.84 && p[1] <= 1.44) {
        pushOutsideEllipseXZ(p, 0, avTorso.cz, avTorso.rx, avTorso.rz, torsoPadX, torsoPadZ);
      } else if (hasSkirt && p[1] < 0.84) {
        // Ensure coat skirt clears thighs/trousers cleanly
        const avLeg = profile.sampleLeg(clamp(p[1], 0.45, 0.84), side);
        const minRx = Math.abs(avLeg.cx) + avLeg.rx + skirtPad;
        const minRz = avLeg.rz + skirtPad;
        pushOutsideEllipseXZ(p, 0, avLeg.cz, minRx, minRz, 0, 0);
      }
      return;
    }

    // 2. Sleeve-mapped coordinates (aligned cleanly along horizontal T-pose arm axis)
    const sc = sampleSleeveCurve(rawAbsX);
    const localY = (rawY - sc.cy) * scaleY;
    const localZ = (rawZ - sc.cz) * scaleZ;

    // Map sleeve reach smoothly from shoulder socket (scaledSleeveStartX) to armEndAbsX
    const sleeveT = clamp(
      (rawAbsX - rawSleeveStartAbsX) / Math.max(0.05, maxRawAbsX - rawSleeveStartAbsX),
      0,
      1,
    );
    const sleeveAbsX = lerp(scaledSleeveStartX, armEndAbsX, sleeveT);
    const avArm = profile.sampleArm(clamp(sleeveAbsX, 0.19, 0.64));

    const sleeveX = side * sleeveAbsX;
    const sleeveY = avArm.cy + localY;
    const sleeveZ = avArm.cz + localZ;

    // Smooth armhole blend
    p[0] = lerp(torsoX, sleeveX, sleeveMask);
    p[1] = lerp(torsoY, sleeveY, sleeveMask);
    p[2] = lerp(torsoZ, sleeveZ, sleeveMask);

    if (sleeveMask > 0.35) {
      const avA = profile.sampleArm(clamp(Math.abs(p[0]), 0.19, 0.64));
      pushOutsideArmTubeYZ(p, avA.cy, avA.cz, avA.ry, avA.rz, armPad);
    } else if (p[1] >= 0.84 && p[1] <= 1.44) {
      pushOutsideEllipseXZ(p, 0, avTorso.cz, avTorso.rx, avTorso.rz, torsoPadX, torsoPadZ);
    }
  });

  recomputeDocNormals(doc);
  setAllMaterialsDoubleSided(doc);
}

/**
 * Fits `pleated-trousers` with per-Y-slice leg centerline alignment to Selam's exact
 * pelvis/thigh/knee/calf geometry so avatar legs never poke through the front or back.
 */
function fitTrousers(doc, profile) {
  const b = computeDocBounds(doc);
  const targetBottomY = 0.075;
  const targetTopY = 1.055;
  const scaleY = (targetTopY - targetBottomY) / Math.max(b.size[1], 0.001);
  const scaleX = 0.405 / Math.max(b.size[0], 0.001);
  const scaleZ = 0.295 / Math.max(b.size[2], 0.001);

  // First scale into meter height & collect slice centerlines per leg
  const scaledPts = [];
  transformAllVertices(doc, (p) => {
    p[0] = (p[0] - b.center[0]) * scaleX;
    p[1] = targetBottomY + (p[1] - b.min[1]) * scaleY;
    p[2] = (p[2] - b.center[2]) * scaleZ;
    scaledPts.push([p[0], p[1], p[2]]);
  });

  // Compute garment centerline bins for pelvis (y>=0.82) and Left/Right leg tubes (y<0.86)
  const pelvisBins = [];
  for (let y = 0.82; y <= 1.06; y += 0.025) {
    const sl = scaledPts.filter((pt) => Math.abs(pt[1] - y) <= 0.022);
    if (sl.length < 4) continue;
    let mnZ = Infinity, mxZ = -Infinity;
    for (const pt of sl) {
      if (pt[2] < mnZ) mnZ = pt[2];
      if (pt[2] > mxZ) mxZ = pt[2];
    }
    pelvisBins.push({ y, cz: (mnZ + mxZ) * 0.5 });
  }
  const legBinsPos = [];
  const legBinsNeg = [];
  for (let y = 0.07; y <= 0.86; y += 0.025) {
    for (const side of [1, -1]) {
      const sl = scaledPts.filter(
        (pt) => Math.abs(pt[1] - y) <= 0.025 && (side > 0 ? pt[0] > 0.004 : pt[0] < -0.004),
      );
      if (sl.length < 4) continue;
      let mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity;
      for (const pt of sl) {
        if (pt[0] < mnX) mnX = pt[0];
        if (pt[0] > mxX) mxX = pt[0];
        if (pt[2] < mnZ) mnZ = pt[2];
        if (pt[2] > mxZ) mxZ = pt[2];
      }
      (side > 0 ? legBinsPos : legBinsNeg).push({
        y,
        cx: (mnX + mxX) * 0.5,
        cz: (mnZ + mxZ) * 0.5,
      });
    }
  }
  const sampleBin = (bins, y) => {
    if (y <= bins[0].y) return bins[0];
    if (y >= bins[bins.length - 1].y) return bins[bins.length - 1];
    for (let i = 0; i < bins.length - 1; i++) {
      if (y >= bins[i].y && y <= bins[i + 1].y) {
        const t = (y - bins[i].y) / Math.max(1e-6, bins[i + 1].y - bins[i].y);
        return {
          cx: bins[i].cx !== undefined ? lerp(bins[i].cx, bins[i + 1].cx, t) : 0,
          cz: lerp(bins[i].cz, bins[i + 1].cz, t),
        };
      }
    }
    return bins[bins.length - 1];
  };

  transformAllVertices(doc, (p) => {
    const side = p[0] >= 0 ? 1 : -1;
    const pelvisBlend = smoothstep(0.79, 0.87, p[1]);

    const avPelvis = profile.sampleTorso(clamp(p[1], 0.84, 1.06));
    const gPelvis = sampleBin(pelvisBins, clamp(p[1], 0.82, 1.06));
    const dxPelvis = 0;
    const dzPelvis = avPelvis.cz - gPelvis.cz;

    const avLeg = profile.sampleLeg(clamp(p[1], 0.08, 0.88), side);
    const gLeg = sampleBin(side > 0 ? legBinsPos : legBinsNeg, clamp(p[1], 0.08, 0.86));
    const dxLeg = avLeg.cx - gLeg.cx;
    const dzLeg = avLeg.cz - gLeg.cz;

    p[0] += lerp(dxLeg, dxPelvis, pelvisBlend);
    p[2] += lerp(dzLeg, dzPelvis, pelvisBlend);

    // Guarantee clean outward radial clearance everywhere from ankle to waistband
    if (pelvisBlend > 0.55) {
      pushOutsideEllipseXZ(p, 0, avPelvis.cz, avPelvis.rx, avPelvis.rz, 0.015, 0.016);
    } else {
      pushOutsideEllipseXZ(p, avLeg.cx, avLeg.cz, avLeg.rx, avLeg.rz, 0.015, 0.016);
    }
  });

  recomputeDocNormals(doc);
  setAllMaterialsDoubleSided(doc);
}

/**
 * Fits `habesha-midi-dress` (sleeveless white bodice + dark pleated flared skirt)
 * cleanly onto Selam's bust, waist, and hips with zero chest sinking.
 */
function fitMidiDress(doc, profile) {
  const nodes = doc.getRoot().listScenes()[0].listChildren().filter((n) => n.getMesh());
  const bodiceNodes = nodes.filter((n) => n.getName() === 'Part_1');
  const bAll = computeDocBounds(doc);
  const bBodice = bodiceNodes.length > 0 ? computeNodesBounds(bodiceNodes) : bAll;

  const targetBottomY = 0.34;
  const targetTopY = 1.445;
  const scaleY = (targetTopY - targetBottomY) / Math.max(bAll.size[1], 0.001);
  // Compute horizontal scales from the BODICE (not the huge flared skirt!) so bodice fits bust cleanly
  const scaleX = 0.395 / Math.max(bBodice.size[0], 0.001);
  const scaleZ = 0.305 / Math.max(bBodice.size[2], 0.001);

  // Measure garment Z centerline per Y slice
  const scaledPts = [];
  transformAllVertices(doc, (p) => {
    p[0] = (p[0] - bBodice.center[0]) * scaleX;
    p[1] = targetBottomY + (p[1] - bAll.min[1]) * scaleY;
    p[2] = (p[2] - bBodice.center[2]) * scaleZ;
    scaledPts.push([p[0], p[1], p[2]]);
  });

  const sampleGarmentCz = (y) => {
    const sl = scaledPts.filter((pt) => Math.abs(pt[1] - y) <= 0.025);
    if (sl.length < 4) return 0;
    let mn = Infinity, mx = -Infinity;
    for (const pt of sl) {
      if (pt[2] < mn) mn = pt[2];
      if (pt[2] > mx) mx = pt[2];
    }
    return (mn + mx) * 0.5;
  };

  transformAllVertices(doc, (p) => {
    const yClamped = clamp(p[1], 0.85, 1.43);
    const av = profile.sampleTorso(yClamped);
    const gCz = sampleGarmentCz(clamp(p[1], 0.45, 1.42));
    // Smoothly align upper bodice/waist/hip Z to avatar torso Z
    const targetCz = p[1] >= 0.85 ? av.cz : profile.sampleLeg(clamp(p[1], 0.35, 0.85), 1).cz;
    p[2] += targetCz - gCz;

    if (p[1] >= 0.85 && p[1] <= 1.42) {
      pushOutsideEllipseXZ(p, 0, av.cz, av.rx, av.rz, 0.015, 0.016);
    } else if (p[1] < 0.85) {
      const avLeg = profile.sampleLeg(clamp(p[1], 0.35, 0.85), 1);
      const minRx = Math.abs(avLeg.cx) + avLeg.rx + 0.022;
      const minRz = avLeg.rz + 0.022;
      pushOutsideEllipseXZ(p, 0, avLeg.cz, minRx, minRz, 0, 0);
    }
  });

  recomputeDocNormals(doc);
  setAllMaterialsDoubleSided(doc);
}

/**
 * Fits paired footwear (`chelsea-boots` and `court-sneakers`) directly onto Selam's
 * measured foot bounds (`X[0.027..0.142]`, `Z[-0.047..0.231]`, flush at `Y=0.000`).
 */
function fitPairedFootwear(doc, opts) {
  const { targetHeightM, targetLengthZ, targetWidthX, footCenterX, footMinZ } = opts;
  const nodes = doc.getRoot().listScenes()[0].listChildren().filter((n) => n.getMesh());
  const leftNodes = nodes.filter((n) => !n.getName().endsWith('_Right'));
  const rightNodes = nodes.filter((n) => n.getName().endsWith('_Right'));

  const fitSide = (sideNodes, side) => {
    if (sideNodes.length === 0) return;
    const sb = computeNodesBounds(sideNodes);
    const sx = targetWidthX / Math.max(sb.size[0], 0.001);
    const sy = targetHeightM / Math.max(sb.size[1], 0.001);
    const sz = targetLengthZ / Math.max(sb.size[2], 0.001);
    transformNodeVertices(sideNodes, (p) => {
      p[0] = (p[0] - sb.center[0]) * sx + side * footCenterX;
      p[1] = (p[1] - sb.min[1]) * sy;
      p[2] = (p[2] - sb.min[2]) * sz + footMinZ;
    });
  };

  fitSide(leftNodes, 1);
  fitSide(rightNodes, -1);
}

/**
 * Fits `horizon-sunglasses` directly onto Selam's nose bridge & eye level (`y=1.600, z=0.151`).
 */
function fitSunglasses(doc, profile) {
  const b = computeDocBounds(doc);
  const targetWidth = 0.15;
  const scale = targetWidth / Math.max(b.size[0], 0.001);

  // Locate nosepads center in source coordinates so nosepads sit right on Selam's nose bridge
  const noseNode = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getMesh() && n.getMesh().getName().toLowerCase().includes('nose'));
  const nb = noseNode ? computeNodesBounds([noseNode]) : b;

  const targetNoseY = profile.noseBridge.y - 0.002;
  const targetNoseZ = profile.noseBridge.z + 0.004;

  transformAllVertices(doc, (p) => {
    p[0] = (p[0] - b.center[0]) * scale;
    p[1] = (p[1] - nb.center[1]) * scale + targetNoseY;
    p[2] = (p[2] - nb.center[2]) * scale + targetNoseZ;
  });
}

/**
 * Smooth upper-body + sleeve skinning weights across VALID's exact torso & arm bones.
 */
function computeTorsoArmWeights(x, y, z, includeHips = true) {
  const absX = Math.abs(x);
  const isLeft = x >= 0;

  // Arm weight ramps smoothly from shoulder joint (x=0.172) outward along +/-X
  const armMask = y > 1.24 ? smoothstep(0.145, 0.215, absX) : 0;
  const weights = [];

  if (armMask > 0.01) {
    const shIdx = isLeft ? BONE_IDX.LeftShoulder : BONE_IDX.RightShoulder;
    const upperIdx = isLeft ? BONE_IDX.LeftArm : BONE_IDX.RightArm;
    const foreIdx = isLeft ? BONE_IDX.LeftForeArm : BONE_IDX.RightForeArm;

    // Exact elbow is at x = ±0.4236
    const wFore = smoothstep(0.37, 0.47, absX);
    const wUpper = (1 - wFore) * smoothstep(0.155, 0.23, absX);
    const wSh = Math.max(0, 1 - wFore - wUpper);
    if (wSh > 0.005) weights.push([shIdx, wSh * armMask]);
    if (wUpper > 0.005) weights.push([upperIdx, wUpper * armMask]);
    if (wFore > 0.005) weights.push([foreIdx, wFore * armMask]);
  }

  const torsoMask = 1 - armMask;
  if (torsoMask > 0.01) {
    if (includeHips && y < 0.94) {
      const legBlend = smoothstep(0.94, 0.62, y);
      const sideBlend = smoothstep(0.02, 0.11, absX);
      const legIdx = isLeft ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
      const wLeg = legBlend * sideBlend * 0.55;
      weights.push([BONE_IDX.Hips, (1 - wLeg) * torsoMask]);
      if (wLeg > 0.01) weights.push([legIdx, wLeg * torsoMask]);
    } else if (y < 1.04) {
      const t = smoothstep(0.94, 1.04, y);
      weights.push([BONE_IDX.Hips, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine, t * torsoMask]);
    } else if (y < 1.15) {
      const t = smoothstep(1.04, 1.15, y);
      weights.push([BONE_IDX.Spine, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine1, t * torsoMask]);
    } else if (y < 1.38) {
      const t = smoothstep(1.15, 1.32, y);
      weights.push([BONE_IDX.Spine1, (1 - t) * torsoMask]);
      weights.push([BONE_IDX.Spine2, t * torsoMask]);
    } else {
      const t = smoothstep(1.4, 1.49, y) * (1 - smoothstep(0.06, 0.13, absX));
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

  if (y >= 0.96) {
    const t = smoothstep(0.96, 1.05, y);
    return [
      [BONE_IDX.Hips, 1 - t * 0.4],
      [BONE_IDX.Spine, t * 0.4],
    ];
  }
  if (y >= 0.84) {
    const t = smoothstep(0.84, 0.96, y);
    return [
      [upLeg, 1 - t],
      [BONE_IDX.Hips, t],
    ];
  }
  // Exact knee is at y = 0.5148
  if (y >= 0.45) {
    const t = smoothstep(0.45, 0.58, y);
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
  if (y > 1.18) {
    const t = smoothstep(1.18, 1.32, y);
    return [
      [BONE_IDX.Spine1, 1 - t],
      [BONE_IDX.Spine2, t],
    ];
  }
  if (y > 1.04) {
    const t = smoothstep(1.04, 1.18, y);
    return [
      [BONE_IDX.Spine, 1 - t],
      [BONE_IDX.Spine1, t],
    ];
  }
  if (y > 0.93) {
    const t = smoothstep(0.93, 1.04, y);
    return [
      [BONE_IDX.Hips, 1 - t],
      [BONE_IDX.Spine, t],
    ];
  }
  const side = smoothstep(0.03, 0.14, Math.abs(x));
  const skirtLeg = smoothstep(0.92, 0.52, y) * side * 0.5;
  return [
    [BONE_IDX.Hips, 1 - skirtLeg],
    [upLeg, skirtLeg],
  ];
}

/**
 * Paired footwear weights: Left (+X) bound to LeftFoot/LeftToeBase, Right (-X) bound to RightFoot/RightToeBase.
 * Exact LeftFoot = [0.080, 0.096, 0.030], LeftToeBase = [0.078, 0.036, 0.164].
 */
function computeFootwearWeights(x, y, z) {
  const isLeft = x >= 0;
  const foot = isLeft ? BONE_IDX.LeftFoot : BONE_IDX.RightFoot;
  const toe = isLeft ? BONE_IDX.LeftToeBase : BONE_IDX.RightToeBase;
  const leg = isLeft ? BONE_IDX.LeftLeg : BONE_IDX.RightLeg;
  const toeBlend = smoothstep(0.135, 0.195, z) * (1 - smoothstep(0.06, 0.11, y));
  const ankleBlend = smoothstep(0.14, 0.21, y) * 0.35;
  const out = [];
  const footW = Math.max(0, 1 - toeBlend - ankleBlend);
  if (footW > 0.01) out.push([foot, footW]);
  if (toeBlend > 0.01) out.push([toe, toeBlend]);
  if (ankleBlend > 0.01) out.push([leg, ankleBlend]);
  return out.length ? out : [[foot, 1.0]];
}

async function loadSourceDocument(io, spec, { preferLocalDisplay = false } = {}) {
  if (preferLocalDisplay) {
    const localDisplayPath = path.join(MODEL_DIR, spec.filename);
    try {
      await fs.access(localDisplayPath);
      const doc = await io.read(localDisplayPath);
      await doc.transform(dequantize());
      return bakeWorldTransforms(doc);
    } catch {
      // Fall back to remote source
    }
  }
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
async function buildWearableAsset(io, cfg, avatarProfile, { preferLocalDisplay = false } = {}) {
  const doc = await loadSourceDocument(io, cfg.sourceSpec, { preferLocalDisplay });

  if (cfg.fitStrategy === 'footwear') {
    const hasPairedNodes = doc
      .getRoot()
      .listScenes()[0]
      .listChildren()
      .some((n) => n.getName().endsWith('_Right'));
    if (!hasPairedNodes) {
      buildFootwearPairInDoc(doc, {
        rotY: cfg.sourceSpec.rotY || 0,
        targetHeightM: cfg.fitOpts.targetHeightM,
        pairOffsetX: cfg.fitOpts.footCenterX,
      });
    }
    fitPairedFootwear(doc, cfg.fitOpts);
  } else if (cfg.fitStrategy === 'eyewear') {
    fitSunglasses(doc, avatarProfile);
  } else if (cfg.fitStrategy === 'shirt-separate-sleeves') {
    fitShirtWithSeparateSleeves(doc, avatarProfile);
  } else if (cfg.fitStrategy === 'outerwear-angled-sleeves') {
    fitOuterwearWithAngledSleeves(doc, avatarProfile, cfg.fitOpts);
  } else if (cfg.fitStrategy === 'trousers') {
    fitTrousers(doc, avatarProfile);
  } else if (cfg.fitStrategy === 'midi-dress') {
    fitMidiDress(doc, avatarProfile);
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
      fitStrategy: 'outerwear-angled-sleeves',
      sleeveLift: true,
      fitOpts: {
        targetBottomY: 0.50,
        targetTopY: 1.50,
        targetTorsoWidthX: 0.45,
        targetTorsoDepthZ: 0.34,
        rawSleeveMinYRatio: 0.57,
        rawSleeveStartAbsX: 0.22,
        armEndAbsX: 0.575,
        torsoPadX: 0.028,
        torsoPadZ: 0.030,
        skirtPad: 0.034,
        armPad: 0.026,
        hasSkirt: true,
      },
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
      fitStrategy: 'outerwear-angled-sleeves',
      sleeveLift: true,
      fitOpts: {
        targetBottomY: 0.895,
        targetTopY: 1.495,
        targetTorsoWidthX: 0.435,
        targetTorsoDepthZ: 0.325,
        rawSleeveMinYRatio: 0.22,
        rawSleeveStartAbsX: 0.215,
        armEndAbsX: 0.625,
        torsoPadX: 0.025,
        torsoPadZ: 0.026,
        skirtPad: 0.024,
        armPad: 0.024,
        hasSkirt: false,
      },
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
      fitStrategy: 'shirt-separate-sleeves',
      sleeveLift: true,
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
      fitStrategy: 'trousers',
      sleeveLift: false,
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
      fitStrategy: 'midi-dress',
      sleeveLift: false,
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
      fitStrategy: 'footwear',
      fitOpts: {
        targetHeightM: 0.215,
        targetLengthZ: 0.304,
        targetWidthX: 0.128,
        footCenterX: 0.084,
        footMinZ: -0.06,
      },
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
      fitStrategy: 'footwear',
      fitOpts: {
        targetHeightM: 0.138,
        targetLengthZ: 0.304,
        targetWidthX: 0.132,
        footCenterX: 0.084,
        footMinZ: -0.06,
      },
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
      fitStrategy: 'eyewear',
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
  const wearablesOnly = args.has('--wearables-only');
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
  const avatarProfile = await extractCanonicalAvatarProfile(io);

  let avatarAssets;
  let displayAssets;
  let garmentAssets;

  if (wearablesOnly) {
    console.log('=== Re-Fitting & Re-Rigging 8 Wearables to Exact Canonical VALID Surface ===');
    const prevDisplay = JSON.parse(await fs.readFile(DISPLAY_REGISTER_PATH, 'utf8'));
    const prevTryOn = JSON.parse(await fs.readFile(TRYON_REGISTER_PATH, 'utf8'));
    displayAssets = prevDisplay.assets;
    avatarAssets = prevTryOn.avatars;
    garmentAssets = [];
    for (const cfg of wearableConfigs) {
      garmentAssets.push(
        await buildWearableAsset(io, cfg, avatarProfile, { preferLocalDisplay: true }),
      );
    }
  } else if (onlyKey) {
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
      const rebuiltWearable = await buildWearableAsset(io, matchingWearable, avatarProfile, {
        preferLocalDisplay: true,
      });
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
      garmentAssets.push(
        await buildWearableAsset(io, cfg, avatarProfile, { preferLocalDisplay: true }),
      );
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
