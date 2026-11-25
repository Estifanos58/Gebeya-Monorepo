import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Node.js polyfills for parsing GLBs with embedded WebP/JPEG textures via GLTFLoader
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 512, height: 512, close() {} });

const ROOT = process.cwd();
const DISPLAY_REGISTER_PATH = path.join(ROOT, 'public/assets/models/asset-register.json');
const TRYON_REGISTER_PATH = path.join(ROOT, 'public/assets/tryon/tryon-register.json');

const DECODER_FILES = [
  'public/assets/decoders/draco/draco_decoder.js',
  'public/assets/decoders/draco/draco_decoder.wasm',
  'public/assets/decoders/draco/draco_wasm_wrapper.js',
  'public/assets/decoders/basis/basis_transcoder.js',
  'public/assets/decoders/basis/basis_transcoder.wasm',
];

/**
 * Canonical 22 core VALID humanoid bones shared identically by all 6 realistic
 * VALID digital human avatars and all 8 rigged wearable garments/footwear/eyewear.
 */
const CANONICAL_BONES = [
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
];

// Meaningful LOD reduction thresholds (rejects duplicate copies or negligible optimization)
const AVATAR_LOD_MAX_BYTE_RATIO = 0.75; // LOD must be at least 25% smaller in bytes
const AVATAR_LOD_MAX_TRI_RATIO = 0.7; // LOD must have at least 30% fewer triangles
const CATALOG_LOD_MAX_BYTE_RATIO = 0.92; // Display/wearable LOD must be smaller than full
const CATALOG_LOD_MAX_TRI_RATIO = 0.8; // Display/wearable LOD must reduce polygons by >=20%

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function checkGlbHeader(filePath) {
  if (!existsSync(filePath)) {
    return { ok: false, error: `MISSING GLB: ${filePath}` };
  }
  const raw = readFileSync(filePath);
  if (raw.byteLength < 20) {
    return { ok: false, error: `CORRUPT/TRUNCATED GLB: ${filePath}` };
  }
  const magic = raw.readUInt32LE(0);
  const version = raw.readUInt32LE(4);
  if (magic !== 0x46546c67 || version !== 2) {
    return { ok: false, error: `INVALID GLB HEADER: ${filePath}` };
  }
  return { ok: true, buffer: raw, sha256: sha256Hex(raw) };
}

async function parseGlb(loader, rawBuffer) {
  const ab = rawBuffer.buffer.slice(
    rawBuffer.byteOffset,
    rawBuffer.byteOffset + rawBuffer.byteLength,
  );
  const t0 = performance.now();
  const gltf = await new Promise((resolve, reject) => {
    loader.parse(ab, '', resolve, reject);
  });
  const parseMs = performance.now() - t0;
  return { gltf, parseMs };
}

function inspectScene(gltf) {
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let tintMatCount = 0;
  let textureCount = 0;
  let triangleCount = 0;
  const boneNames = new Set();
  const usedSkinBoneNames = new Set();
  const seenTextures = new Set();

  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tempBox = new THREE.Box3();

  gltf.scene.traverse((obj) => {
    if (obj.isBone && obj.name) {
      boneNames.add(obj.name);
    }
    if (obj.isMesh) {
      meshCount++;
      const geo = obj.geometry;
      if (geo) {
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (geo.attributes?.position) {
          triangleCount += Math.floor(geo.attributes.position.count / 3);
        }
        geo.computeBoundingBox();
        if (geo.boundingBox && !geo.boundingBox.isEmpty()) {
          tempBox.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
          box.union(tempBox);
        }
      }
      if (obj.isSkinnedMesh) {
        skinnedMeshCount++;
        const skel = obj.skeleton;
        if (skel && Array.isArray(skel.bones)) {
          for (const b of skel.bones) {
            if (b?.name) boneNames.add(b.name);
          }
          const skinIdx = geo?.attributes?.skinIndex;
          const skinWt = geo?.attributes?.skinWeight;
          if (skinIdx && skinWt) {
            for (let i = 0; i < skinIdx.count; i++) {
              for (let k = 0; k < 4; k++) {
                const w =
                  k === 0
                    ? skinWt.getX(i)
                    : k === 1
                      ? skinWt.getY(i)
                      : k === 2
                        ? skinWt.getZ(i)
                        : skinWt.getW(i);
                if (w > 0.01) {
                  const bi =
                    k === 0
                      ? skinIdx.getX(i)
                      : k === 1
                        ? skinIdx.getY(i)
                        : k === 2
                          ? skinIdx.getZ(i)
                          : skinIdx.getW(i);
                  const bone = skel.bones[bi];
                  if (bone?.name) usedSkinBoneNames.add(bone.name);
                }
              }
            }
          }
        }
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.name?.toLowerCase().includes('primary_tint')) {
          tintMatCount++;
        }
        for (const prop of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
          if (m[prop] && m[prop].isTexture) {
            seenTextures.add(m[prop]);
          }
        }
      }
    }
  });

  textureCount = seenTextures.size;
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }
  const hasValidBounds =
    !box.isEmpty() &&
    Number.isFinite(size.x) &&
    Number.isFinite(size.y) &&
    Number.isFinite(size.z) &&
    size.x > 0.005 &&
    size.y > 0.005 &&
    size.z > 0.005;

  const animationNames = (gltf.animations || []).map((clip) => clip.name);

  return {
    meshCount,
    skinnedMeshCount,
    tintMatCount,
    textureCount,
    triangleCount,
    boneNames,
    usedSkinBoneNames,
    animationNames,
    hasValidBounds,
    bounds: {
      x: +size.x.toFixed(3),
      y: +size.y.toFixed(3),
      z: +size.z.toFixed(3),
    },
  };
}

async function main() {
  const displayRegister = JSON.parse(readFileSync(DISPLAY_REGISTER_PATH, 'utf8'));
  const tryOnRegister = JSON.parse(readFileSync(TRYON_REGISTER_PATH, 'utf8'));

  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  let failures = 0;

  // 1. Verify local compression decoders
  for (const rel of DECODER_FILES) {
    const abs = path.join(ROOT, rel);
    if (!existsSync(abs) || statSync(abs).size === 0) {
      console.error(`MISSING DECODER: ${rel}`);
      failures++;
    }
  }

  // 2. Verify all standalone display GLBs + LOD GLBs
  const displayResults = [];
  let displayFullBytes = 0;
  let displayLodBytes = 0;
  let totalParseMs = 0;
  let parsedGlbCount = 0;

  if (displayRegister.assets.length !== 15) {
    console.error(
      `EXPECTED 15 REAL-WORLD DISPLAY ASSETS, FOUND ${displayRegister.assets.length}`,
    );
    failures++;
  }
  if (tryOnRegister.avatars.length !== 6) {
    console.error(`EXPECTED 6 REALISTIC AVATARS, FOUND ${tryOnRegister.avatars.length}`);
    failures++;
  }
  if (tryOnRegister.garments.length !== 8) {
    console.error(`EXPECTED 8 REAL-WORLD WEARABLES, FOUND ${tryOnRegister.garments.length}`);
    failures++;
  }

  for (const entry of displayRegister.assets) {
    if (
      !entry.isRealWorldAsset ||
      entry.proceduralFallback !== false ||
      !entry.creator ||
      !entry.license ||
      !entry.licenseUrl ||
      !entry.sourceUrl ||
      (entry.modelRepresentation !== 'illustrative' && entry.modelRepresentation !== 'exact') ||
      !Array.isArray(entry.modifications) ||
      entry.modifications.length === 0 ||
      String(entry.creator).toLowerCase().includes('gebeya')
    ) {
      console.error(`MISSING OR PROCEDURAL DISPLAY PROVENANCE/REPRESENTATION: ${entry.filename}`);
      failures++;
    }
    const fullPath = path.join(ROOT, 'public', entry.url);
    const lodPath = path.join(ROOT, 'public', entry.lodUrl);
    const photoSlug = entry.filename.replace(/\.glb$/i, '');
    const photoPath = path.join(ROOT, 'public/assets/products', `${photoSlug}.jpg`);
    if (!existsSync(photoPath) || statSync(photoPath).size < 2048) {
      console.error(`MISSING OR EMPTY 1-TO-1 STUDIO PRODUCT PHOTO: ${photoPath}`);
      failures++;
    }

    const fullCheck = checkGlbHeader(fullPath);
    const lodCheck = checkGlbHeader(lodPath);
    if (!fullCheck.ok) {
      console.error(fullCheck.error);
      failures++;
      continue;
    }
    if (!lodCheck.ok) {
      console.error(lodCheck.error);
      failures++;
      continue;
    }

    // Verify SHA-256 registry integrity & reject duplicate full/LOD copies
    if (entry.sha256 && entry.sha256 !== fullCheck.sha256) {
      console.error(`DISPLAY SHA-256 MISMATCH: ${entry.filename}`);
      failures++;
    }
    if (entry.lodSha256 && entry.lodSha256 !== lodCheck.sha256) {
      console.error(`DISPLAY LOD SHA-256 MISMATCH: ${entry.lodFilename}`);
      failures++;
    }
    if (fullCheck.sha256 === lodCheck.sha256) {
      console.error(`DUPLICATE DISPLAY FULL & LOD FILE: ${entry.filename}`);
      failures++;
    }

    displayFullBytes += fullCheck.buffer.byteLength;
    displayLodBytes += lodCheck.buffer.byteLength;

    const fullParsed = await parseGlb(loader, fullCheck.buffer);
    const lodParsed = await parseGlb(loader, lodCheck.buffer);
    totalParseMs += fullParsed.parseMs + lodParsed.parseMs;
    parsedGlbCount += 2;

    const fullInfo = inspectScene(fullParsed.gltf);
    const lodInfo = inspectScene(lodParsed.gltf);

    const isThirdPartyOriginal = entry.filename === 'horizon-sunglasses.glb';
    if (
      fullInfo.meshCount === 0 ||
      (!isThirdPartyOriginal && fullInfo.tintMatCount === 0) ||
      !fullInfo.hasValidBounds
    ) {
      console.error(`INVALID DISPLAY FULL GLB: ${entry.filename}`);
      failures++;
    }
    if (
      lodInfo.meshCount === 0 ||
      (!isThirdPartyOriginal && lodInfo.tintMatCount === 0) ||
      !lodInfo.hasValidBounds
    ) {
      console.error(`INVALID DISPLAY LOD GLB: ${entry.lodFilename}`);
      failures++;
    }
    if (lodCheck.buffer.byteLength >= fullCheck.buffer.byteLength * CATALOG_LOD_MAX_BYTE_RATIO) {
      console.error(
        `DISPLAY LOD NOT MEANINGFULLY SMALLER: ${entry.lodFilename} (${lodCheck.buffer.byteLength}B vs ${fullCheck.buffer.byteLength}B)`,
      );
      failures++;
    }
    if (lodInfo.triangleCount > fullInfo.triangleCount * CATALOG_LOD_MAX_TRI_RATIO) {
      console.error(
        `DISPLAY LOD INSUFFICIENT TRIANGLE REDUCTION: ${entry.lodFilename} (${lodInfo.triangleCount} vs ${fullInfo.triangleCount})`,
      );
      failures++;
    }

    const maxDisplayBytes = 3 * 1024 * 1024;
    if (fullCheck.buffer.byteLength > maxDisplayBytes) {
      console.error(
        `DISPLAY SIZE BUDGET EXCEEDED (>3MB): ${entry.filename} (${fullCheck.buffer.byteLength}B)`,
      );
      failures++;
    }

    displayResults.push({
      file: entry.filename,
      category: entry.category,
      license: entry.spdxId || entry.license,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB: +(lodCheck.buffer.byteLength / 1024).toFixed(1),
      tris: fullInfo.triangleCount,
      lodTris: lodInfo.triangleCount,
      textures: fullInfo.textureCount,
      parseMs: +fullParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  // 3. Verify all 6 realistic VALID rigged avatars + genuine LODs + portraits + MIT provenance
  const avatarResults = [];
  const avatarBoneSets = new Map();
  let avatarFullBytes = 0;
  let avatarLodBytes = 0;

  for (const avatar of tryOnRegister.avatars) {
    const file = avatar.file || avatar.filename;
    const lodFile = avatar.lodFile || avatar.lodFilename;
    const thumbFile = avatar.thumbnail;
    const fullPath = avatar.url
      ? path.join(ROOT, 'public', avatar.url)
      : path.join(ROOT, 'public/assets/tryon/avatars', file);
    const thumbPath = avatar.thumbnailUrl
      ? path.join(ROOT, 'public', avatar.thumbnailUrl)
      : path.join(ROOT, 'public/assets/tryon/thumbnails', thumbFile);

    if (!existsSync(thumbPath) || statSync(thumbPath).size === 0) {
      console.error(`MISSING AVATAR THUMBNAIL: ${thumbPath}`);
      failures++;
    }
    if (
      !avatar.license ||
      !avatar.licenseUrl ||
      !avatar.creator ||
      !avatar.sourceUrl ||
      !Array.isArray(avatar.modifications) ||
      avatar.modifications.length === 0
    ) {
      console.error(`MISSING AVATAR LICENSE/PROVENANCE/MODIFICATIONS: ${avatar.id}`);
      failures++;
    }

    const fullCheck = checkGlbHeader(fullPath);
    if (!fullCheck.ok) {
      console.error(fullCheck.error);
      failures++;
      continue;
    }

    if (avatar.sha256 && avatar.sha256 !== fullCheck.sha256) {
      console.error(`AVATAR SHA-256 MISMATCH: ${file}`);
      failures++;
    }

    avatarFullBytes += fullCheck.buffer.byteLength;
    const fullParsed = await parseGlb(loader, fullCheck.buffer);
    totalParseMs += fullParsed.parseMs;
    parsedGlbCount += 1;
    const fullInfo = inspectScene(fullParsed.gltf);
    avatarBoneSets.set(`${avatar.id}:full`, fullInfo.boneNames);

    const missingBones = CANONICAL_BONES.filter((b) => !fullInfo.boneNames.has(b));
    if (
      fullInfo.skinnedMeshCount === 0 ||
      fullInfo.triangleCount < 40000 ||
      fullInfo.textureCount === 0 ||
      missingBones.length > 0 ||
      !fullInfo.hasValidBounds
    ) {
      console.error(
        `INVALID REALISTIC AVATAR GLB: ${file} (tris=${fullInfo.triangleCount}, skinned=${fullInfo.skinnedMeshCount}, textures=${fullInfo.textureCount}, missingBones=${missingBones.join(',')})`,
      );
      failures++;
    }
    if (fullCheck.buffer.byteLength > 3 * 1024 * 1024) {
      console.error(`AVATAR SIZE BUDGET EXCEEDED (>3MB): ${file}`);
      failures++;
    }

    let lodKB = null;
    let lodTris = null;
    let sizeReductionPct = null;
    let triReductionPct = null;

    if (avatar.hasLod !== false) {
      if (!lodFile && !avatar.lodUrl) {
        console.error(`AVATAR MARKED hasLod=true BUT MISSING lodUrl: ${avatar.id}`);
        failures++;
      } else {
        const lodPath = avatar.lodUrl
          ? path.join(ROOT, 'public', avatar.lodUrl)
          : path.join(ROOT, 'public/assets/tryon/avatars', lodFile);
        const lodCheck = checkGlbHeader(lodPath);
        if (!lodCheck.ok) {
          console.error(lodCheck.error);
          failures++;
        } else {
          if (avatar.lodSha256 && avatar.lodSha256 !== lodCheck.sha256) {
            console.error(`AVATAR LOD SHA-256 MISMATCH: ${lodFile}`);
            failures++;
          }
          // CRITICAL: Reject duplicate / copied avatar LODs
          if (lodCheck.sha256 === fullCheck.sha256) {
            console.error(
              `DUPLICATE AVATAR FULL & LOD GLB DETECTED (identical SHA-256): ${file} === ${lodFile}`,
            );
            failures++;
          }

          avatarLodBytes += lodCheck.buffer.byteLength;
          const lodParsed = await parseGlb(loader, lodCheck.buffer);
          totalParseMs += lodParsed.parseMs;
          parsedGlbCount += 1;
          const lodInfo = inspectScene(lodParsed.gltf);
          avatarBoneSets.set(`${avatar.id}:lod`, lodInfo.boneNames);

          const missingLodBones = CANONICAL_BONES.filter((b) => !lodInfo.boneNames.has(b));
          if (
            lodInfo.skinnedMeshCount === 0 ||
            lodInfo.textureCount === 0 ||
            missingLodBones.length > 0 ||
            !lodInfo.hasValidBounds
          ) {
            console.error(
              `INVALID AVATAR LOD GLB: ${lodFile} (skinned=${lodInfo.skinnedMeshCount}, textures=${lodInfo.textureCount}, missingBones=${missingLodBones.join(',')})`,
            );
            failures++;
          }

          // Enforce meaningful size & polygon reduction thresholds
          if (lodCheck.buffer.byteLength > fullCheck.buffer.byteLength * AVATAR_LOD_MAX_BYTE_RATIO) {
            console.error(
              `AVATAR LOD FAILED SIZE REDUCTION THRESHOLD (<=75%): ${lodFile} (${(lodCheck.buffer.byteLength / 1024).toFixed(1)}KB vs ${(fullCheck.buffer.byteLength / 1024).toFixed(1)}KB)`,
            );
            failures++;
          }
          if (lodInfo.triangleCount > fullInfo.triangleCount * AVATAR_LOD_MAX_TRI_RATIO) {
            console.error(
              `AVATAR LOD FAILED TRIANGLE REDUCTION THRESHOLD (<=70%): ${lodFile} (${lodInfo.triangleCount} vs ${fullInfo.triangleCount})`,
            );
            failures++;
          }

          // Registry accuracy checks
          if (avatar.lodBytes && avatar.lodBytes !== lodCheck.buffer.byteLength) {
            console.error(
              `AVATAR LOD BYTE COUNT MISMATCH IN REGISTRY: ${avatar.id} (${avatar.lodBytes} vs ${lodCheck.buffer.byteLength})`,
            );
            failures++;
          }
          if (avatar.lodTriangles && avatar.lodTriangles !== lodInfo.triangleCount) {
            console.error(
              `AVATAR LOD TRIANGLE COUNT MISMATCH IN REGISTRY: ${avatar.id} (${avatar.lodTriangles} vs ${lodInfo.triangleCount})`,
            );
            failures++;
          }

          lodKB = +(lodCheck.buffer.byteLength / 1024).toFixed(1);
          lodTris = lodInfo.triangleCount;
          sizeReductionPct = +((1 - lodCheck.buffer.byteLength / fullCheck.buffer.byteLength) * 100).toFixed(1);
          triReductionPct = +((1 - lodInfo.triangleCount / fullInfo.triangleCount) * 100).toFixed(1);
        }
      }
    }

    avatarResults.push({
      id: avatar.id,
      file,
      hasLod: avatar.hasLod !== false,
      license: avatar.license,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB,
      sizeReductionPct,
      tris: fullInfo.triangleCount,
      lodTris,
      triReductionPct,
      bones: fullInfo.boneNames.size,
      textures: fullInfo.textureCount,
      skinnedMeshes: fullInfo.skinnedMeshCount,
      parseMs: +fullParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  // 4. Verify all 8 rigged wearable garments / footwear / eyewear + LODs + cross-avatar compatibility
  const garmentResults = [];
  let garmentFullBytes = 0;
  let garmentLodBytes = 0;
  let verifiedCrossAvatarPairs = 0;

  for (const garment of tryOnRegister.garments) {
    const file = garment.file || garment.filename;
    const lodFile = garment.lodFile || garment.lodFilename;
    const slot = garment.slot || garment.garmentSlot;
    const fullPath = garment.url
      ? path.join(ROOT, 'public', garment.url)
      : path.join(ROOT, 'public/assets/tryon/garments', file);
    const lodPath = garment.lodUrl
      ? path.join(ROOT, 'public', garment.lodUrl)
      : path.join(ROOT, 'public/assets/tryon/garments', lodFile);

    if (
      !garment.isRealWorldAsset ||
      garment.proceduralFallback !== false ||
      !garment.license ||
      !garment.licenseUrl ||
      !garment.creator ||
      !garment.sourceUrl ||
      (garment.modelRepresentation !== 'illustrative' && garment.modelRepresentation !== 'exact') ||
      !Array.isArray(garment.modifications) ||
      garment.modifications.length === 0 ||
      String(garment.creator).toLowerCase().includes('gebeya')
    ) {
      console.error(`MISSING OR PROCEDURAL WEARABLE PROVENANCE/REPRESENTATION: ${garment.id}`);
      failures++;
    }

    const fullCheck = checkGlbHeader(fullPath);
    const lodCheck = checkGlbHeader(lodPath);
    if (!fullCheck.ok || !lodCheck.ok) {
      console.error(fullCheck.error || lodCheck.error);
      failures++;
      continue;
    }

    if (garment.sha256 && garment.sha256 !== fullCheck.sha256) {
      console.error(`WEARABLE SHA-256 MISMATCH: ${file}`);
      failures++;
    }
    if (garment.lodSha256 && garment.lodSha256 !== lodCheck.sha256) {
      console.error(`WEARABLE LOD SHA-256 MISMATCH: ${lodFile}`);
      failures++;
    }
    if (fullCheck.sha256 === lodCheck.sha256) {
      console.error(`DUPLICATE WEARABLE FULL & LOD FILE: ${file}`);
      failures++;
    }

    garmentFullBytes += fullCheck.buffer.byteLength;
    garmentLodBytes += lodCheck.buffer.byteLength;

    const fullParsed = await parseGlb(loader, fullCheck.buffer);
    const lodParsed = await parseGlb(loader, lodCheck.buffer);
    totalParseMs += fullParsed.parseMs + lodParsed.parseMs;
    parsedGlbCount += 2;

    const fullInfo = inspectScene(fullParsed.gltf);
    const lodInfo = inspectScene(lodParsed.gltf);

    const missingBones = CANONICAL_BONES.filter((b) => !fullInfo.boneNames.has(b));
    const missingLodBones = CANONICAL_BONES.filter((b) => !lodInfo.boneNames.has(b));

    if (
      fullInfo.skinnedMeshCount === 0 ||
      fullInfo.tintMatCount === 0 ||
      missingBones.length > 0 ||
      !fullInfo.hasValidBounds
    ) {
      console.error(
        `INVALID WEARABLE FULL GLB: ${file} (skinned=${fullInfo.skinnedMeshCount}, tint=${fullInfo.tintMatCount}, missingBones=${missingBones.join(',')})`,
      );
      failures++;
    }

    if (
      lodInfo.skinnedMeshCount === 0 ||
      lodInfo.tintMatCount === 0 ||
      missingLodBones.length > 0 ||
      !lodInfo.hasValidBounds
    ) {
      console.error(`INVALID WEARABLE LOD GLB: ${lodFile}`);
      failures++;
    }

    if (lodCheck.buffer.byteLength >= fullCheck.buffer.byteLength * CATALOG_LOD_MAX_BYTE_RATIO) {
      console.error(`WEARABLE LOD NOT MEANINGFULLY SMALLER: ${lodFile}`);
      failures++;
    }
    if (lodInfo.triangleCount > fullInfo.triangleCount * CATALOG_LOD_MAX_TRI_RATIO) {
      console.error(`WEARABLE LOD INSUFFICIENT TRIANGLE REDUCTION: ${lodFile}`);
      failures++;
    }

    // Strict cross-avatar required-bone compatibility check across all 6 avatars (full + LOD)
    for (const [avatarKey, boneSet] of avatarBoneSets.entries()) {
      const missingReq = [...fullInfo.usedSkinBoneNames].filter((b) => !boneSet.has(b));
      if (missingReq.length > 0) {
        console.error(
          `SKELETON BINDING FAILURE: ${garment.id} requires [${missingReq.join(',')}] missing from ${avatarKey}`,
        );
        failures++;
      } else if (avatarKey.endsWith(':full')) {
        verifiedCrossAvatarPairs++;
      }
    }

    if (slot === 'footwear') {
      if (
        !fullInfo.usedSkinBoneNames.has('LeftFoot') ||
        !fullInfo.usedSkinBoneNames.has('RightFoot')
      ) {
        console.error(
          `FOOTWEAR NOT WEIGHTED TO BOTH FEET: ${file} (used=${[...fullInfo.usedSkinBoneNames].join(',')})`,
        );
        failures++;
      }
      if (fullInfo.bounds.x > 0.45 || fullInfo.bounds.y > 0.35 || fullInfo.bounds.z > 0.45) {
        console.error(
          `FOOTWEAR BOUNDS OUT OF ANATOMICAL METER SPACE: ${file} (${JSON.stringify(fullInfo.bounds)})`,
        );
        failures++;
      }
    }

    if (slot === 'accessory') {
      if (!fullInfo.usedSkinBoneNames.has('Head')) {
        console.error(
          `EYEWEAR NOT WEIGHTED TO HEAD BONE: ${file} (used=${[...fullInfo.usedSkinBoneNames].join(',')})`,
        );
        failures++;
      }
      if (fullInfo.bounds.x > 0.25 || fullInfo.bounds.y > 0.15) {
        console.error(
          `EYEWEAR BOUNDS OUT OF ANATOMICAL METER SPACE: ${file} (${JSON.stringify(fullInfo.bounds)})`,
        );
        failures++;
      }
    }

    if (slot === 'outerwear' || slot === 'top' || slot === 'bottom' || slot === 'dress') {
      if (fullInfo.bounds.x > 1.65 || fullInfo.bounds.y > 1.45 || fullInfo.bounds.z > 0.65) {
        console.error(
          `APPAREL BOUNDS OUT OF ANATOMICAL METER SPACE: ${file} (${JSON.stringify(fullInfo.bounds)})`,
        );
        failures++;
      }
    }

    const maxWearableBytes = 3 * 1024 * 1024;
    if (fullCheck.buffer.byteLength > maxWearableBytes) {
      console.error(`WEARABLE SIZE BUDGET EXCEEDED (>3MB): ${file}`);
      failures++;
    }

    garmentResults.push({
      id: garment.id,
      slot,
      file,
      license: garment.license,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB: +(lodCheck.buffer.byteLength / 1024).toFixed(1),
      tris: fullInfo.triangleCount,
      lodTris: lodInfo.triangleCount,
      textures: fullInfo.textureCount,
      bones: fullInfo.boneNames.size,
      usedBones: [...fullInfo.usedSkinBoneNames].sort(),
      parseMs: +fullParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  console.log(
    JSON.stringify(
      {
        summary: {
          pipelineVersion: tryOnRegister.schemaVersion,
          canonicalSkeletonId: tryOnRegister.canonicalSkeletonId,
          canonicalRigVersion: tryOnRegister.canonicalRigVersion,
          verifiedDisplayModels: displayResults.length,
          verifiedAvatars: avatarResults.length,
          verifiedWearables: garmentResults.length,
          verifiedRepresentations:
            displayRegister.assets.filter(
              (a) => a.modelRepresentation === 'illustrative' || a.modelRepresentation === 'exact',
            ).length +
            tryOnRegister.garments.filter(
              (g) => g.modelRepresentation === 'illustrative' || g.modelRepresentation === 'exact',
            ).length,
          verifiedCrossAvatarBindings: verifiedCrossAvatarPairs,
          totalParsedGlbs: parsedGlbCount,
          verifiedDecoders: DECODER_FILES.length,
          displayTotalFullKB: +(displayFullBytes / 1024).toFixed(1),
          displayTotalLodKB: +(displayLodBytes / 1024).toFixed(1),
          avatarTotalFullKB: +(avatarFullBytes / 1024).toFixed(1),
          avatarTotalLodKB: +(avatarLodBytes / 1024).toFixed(1),
          garmentTotalFullKB: +(garmentFullBytes / 1024).toFixed(1),
          garmentTotalLodKB: +(garmentLodBytes / 1024).toFixed(1),
          avgParseMsPerGlb: +(totalParseMs / Math.max(1, parsedGlbCount)).toFixed(2),
          failures,
        },
        displayResults,
        avatarResults,
        garmentResults,
      },
      null,
      2,
    ),
  );

  if (failures > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
