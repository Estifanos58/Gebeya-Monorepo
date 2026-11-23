import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

const CANONICAL_BONES = [
  'Root',
  'Hips',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftLowerArm',
  'LeftHand',
  'RightShoulder',
  'RightUpperArm',
  'RightLowerArm',
  'RightHand',
  'LeftUpperLeg',
  'LeftLowerLeg',
  'LeftFoot',
  'RightUpperLeg',
  'RightLowerLeg',
  'RightFoot',
];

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
  return { ok: true, buffer: raw };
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
  let triangleCount = 0;
  const boneNames = new Set();
  const usedSkinBoneNames = new Set();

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
                if (w > 0.05) {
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
        if (m?.name?.toLowerCase().includes('primary_tint')) {
          tintMatCount++;
        }
      }
    }
  });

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
  const loader = new GLTFLoader();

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

  for (const entry of displayRegister.assets) {
    const fullPath = path.join(ROOT, 'public', entry.url);
    const lodPath = path.join(ROOT, 'public', entry.lodUrl);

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

    displayFullBytes += fullCheck.buffer.byteLength;
    displayLodBytes += lodCheck.buffer.byteLength;

    const fullParsed = await parseGlb(loader, fullCheck.buffer);
    const lodParsed = await parseGlb(loader, lodCheck.buffer);
    totalParseMs += fullParsed.parseMs + lodParsed.parseMs;
    parsedGlbCount += 2;

    const fullInfo = inspectScene(fullParsed.gltf);
    const lodInfo = inspectScene(lodParsed.gltf);

    if (fullInfo.meshCount === 0 || fullInfo.tintMatCount === 0 || !fullInfo.hasValidBounds) {
      console.error(`INVALID DISPLAY FULL GLB: ${entry.filename}`);
      failures++;
    }
    if (lodInfo.meshCount === 0 || lodInfo.tintMatCount === 0 || !lodInfo.hasValidBounds) {
      console.error(`INVALID DISPLAY LOD GLB: ${entry.lodFilename}`);
      failures++;
    }
    if (fullCheck.buffer.byteLength > 150 * 1024) {
      console.error(
        `DISPLAY SIZE BUDGET EXCEEDED (>150KB): ${entry.filename} (${fullCheck.buffer.byteLength}B)`,
      );
      failures++;
    }

    displayResults.push({
      file: entry.filename,
      category: entry.category,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB: +(lodCheck.buffer.byteLength / 1024).toFixed(1),
      tris: fullInfo.triangleCount,
      lodTris: lodInfo.triangleCount,
      parseMs: +fullParsed.parseMs.toFixed(2),
      lodParseMs: +lodParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  // 3. Verify all 6 rigged avatars + LODs + thumbnails
  const avatarResults = [];
  let avatarFullBytes = 0;
  let avatarLodBytes = 0;

  for (const avatar of tryOnRegister.avatars) {
    const fullPath = path.join(ROOT, 'public', avatar.url);
    const lodPath = path.join(ROOT, 'public', avatar.lodUrl);
    const thumbPath = path.join(ROOT, 'public', avatar.thumbnailUrl);

    if (!existsSync(thumbPath) || statSync(thumbPath).size === 0) {
      console.error(`MISSING AVATAR THUMBNAIL: ${avatar.thumbnailUrl}`);
      failures++;
    }

    const fullCheck = checkGlbHeader(fullPath);
    const lodCheck = checkGlbHeader(lodPath);
    if (!fullCheck.ok || !lodCheck.ok) {
      console.error(fullCheck.error || lodCheck.error);
      failures++;
      continue;
    }

    avatarFullBytes += fullCheck.buffer.byteLength;
    avatarLodBytes += lodCheck.buffer.byteLength;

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
      missingBones.length > 0 ||
      !fullInfo.animationNames.includes('idle_runway') ||
      !fullInfo.hasValidBounds
    ) {
      console.error(
        `INVALID AVATAR FULL GLB: ${avatar.filename} (skinned=${fullInfo.skinnedMeshCount}, missingBones=${missingBones.join(',')}, anims=${fullInfo.animationNames.join(',')})`,
      );
      failures++;
    }

    if (lodInfo.skinnedMeshCount === 0 || missingLodBones.length > 0 || !lodInfo.hasValidBounds) {
      console.error(`INVALID AVATAR LOD GLB: ${avatar.lodFilename}`);
      failures++;
    }

    if (fullCheck.buffer.byteLength > 1500 * 1024) {
      console.error(`AVATAR SIZE BUDGET EXCEEDED (>1.5MB): ${avatar.filename}`);
      failures++;
    }

    avatarResults.push({
      id: avatar.id,
      file: avatar.filename,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB: +(lodCheck.buffer.byteLength / 1024).toFixed(1),
      tris: fullInfo.triangleCount,
      lodTris: lodInfo.triangleCount,
      bones: fullInfo.boneNames.size,
      skinnedMeshes: fullInfo.skinnedMeshCount,
      animations: fullInfo.animationNames,
      parseMs: +fullParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  // 4. Verify all 8 rigged wearable garments / footwear / eyewear + LODs
  const garmentResults = [];
  let garmentFullBytes = 0;
  let garmentLodBytes = 0;

  for (const garment of tryOnRegister.garments) {
    const fullPath = path.join(ROOT, 'public', garment.url);
    const lodPath = path.join(ROOT, 'public', garment.lodUrl);

    const fullCheck = checkGlbHeader(fullPath);
    const lodCheck = checkGlbHeader(lodPath);
    if (!fullCheck.ok || !lodCheck.ok) {
      console.error(fullCheck.error || lodCheck.error);
      failures++;
      continue;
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
        `INVALID WEARABLE FULL GLB: ${garment.filename} (skinned=${fullInfo.skinnedMeshCount}, tint=${fullInfo.tintMatCount}, missingBones=${missingBones.join(',')})`,
      );
      failures++;
    }

    if (
      lodInfo.skinnedMeshCount === 0 ||
      lodInfo.tintMatCount === 0 ||
      missingLodBones.length > 0 ||
      !lodInfo.hasValidBounds
    ) {
      console.error(`INVALID WEARABLE LOD GLB: ${garment.lodFilename}`);
      failures++;
    }

    if (garment.garmentSlot === 'footwear') {
      if (
        !fullInfo.usedSkinBoneNames.has('LeftFoot') ||
        !fullInfo.usedSkinBoneNames.has('RightFoot')
      ) {
        console.error(
          `FOOTWEAR NOT WEIGHTED TO BOTH FEET: ${garment.filename} (used=${[...fullInfo.usedSkinBoneNames].join(',')})`,
        );
        failures++;
      }
    }

    if (fullCheck.buffer.byteLength > 400 * 1024) {
      console.error(`WEARABLE SIZE BUDGET EXCEEDED (>400KB): ${garment.filename}`);
      failures++;
    }

    garmentResults.push({
      id: garment.id,
      slot: garment.garmentSlot,
      file: garment.filename,
      fullKB: +(fullCheck.buffer.byteLength / 1024).toFixed(1),
      lodKB: +(lodCheck.buffer.byteLength / 1024).toFixed(1),
      tris: fullInfo.triangleCount,
      lodTris: lodInfo.triangleCount,
      bones: fullInfo.boneNames.size,
      skinnedMeshes: fullInfo.skinnedMeshCount,
      usedBones: [...fullInfo.usedSkinBoneNames].sort(),
      parseMs: +fullParsed.parseMs.toFixed(2),
      boundsM: fullInfo.bounds,
    });
  }

  console.log(
    JSON.stringify(
      {
        summary: {
          verifiedDisplayModels: displayResults.length,
          verifiedAvatars: avatarResults.length,
          verifiedWearables: garmentResults.length,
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
