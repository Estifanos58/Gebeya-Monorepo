import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROOT = process.cwd();
const REGISTER_PATH = path.join(ROOT, 'public/assets/models/asset-register.json');

const DECODER_FILES = [
  'public/assets/decoders/draco/draco_decoder.js',
  'public/assets/decoders/draco/draco_decoder.wasm',
  'public/assets/decoders/draco/draco_wasm_wrapper.js',
  'public/assets/decoders/basis/basis_transcoder.js',
  'public/assets/decoders/basis/basis_transcoder.wasm',
];

async function main() {
  const register = JSON.parse(readFileSync(REGISTER_PATH, 'utf8'));
  const loader = new GLTFLoader();

  let failures = 0;

  // 1. Verify local compression decoders exist
  for (const rel of DECODER_FILES) {
    const abs = path.join(ROOT, rel);
    if (!existsSync(abs) || statSync(abs).size === 0) {
      console.error(`MISSING DECODER: ${rel}`);
      failures++;
    }
  }

  // 2. Verify all 12 GLB + 12 LOD GLB files on disk and parse via real GLTFLoader
  const results = [];
  let totalFullBytes = 0;
  let totalLodBytes = 0;
  let totalParseMs = 0;

  for (const entry of register.assets) {
    const fullPath = path.join(ROOT, 'public', entry.url);
    const lodPath = path.join(ROOT, 'public', entry.lodUrl);

    for (const [label, filePath] of [
      ['full', fullPath],
      ['lod', lodPath],
    ]) {
      if (!existsSync(filePath)) {
        console.error(`MISSING GLB (${label}): ${filePath}`);
        failures++;
        continue;
      }
      const raw = readFileSync(filePath);
      const magic = raw.readUInt32LE(0);
      const version = raw.readUInt32LE(4);
      if (magic !== 0x46546c67 || version !== 2) {
        console.error(`INVALID GLB HEADER (${label}): ${filePath}`);
        failures++;
      }
    }

    const fullBuf = readFileSync(fullPath);
    const lodBuf = readFileSync(lodPath);
    totalFullBytes += fullBuf.byteLength;
    totalLodBytes += lodBuf.byteLength;

    const ab = fullBuf.buffer.slice(fullBuf.byteOffset, fullBuf.byteOffset + fullBuf.byteLength);
    const t0 = performance.now();
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(ab, '', resolve, reject);
    });
    const parseMs = performance.now() - t0;
    totalParseMs += parseMs;

    let tintMatCount = 0;
    let meshCount = 0;
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        meshCount++;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m?.name?.toLowerCase().includes('primary_tint')) {
            tintMatCount++;
          }
        }
      }
    });

    if (tintMatCount === 0 || meshCount === 0) {
      console.error(`MISSING MESH OR TINT MATERIAL: ${entry.filename}`);
      failures++;
    }
    if (fullBuf.byteLength > 100 * 1024) {
      console.error(`SIZE BUDGET EXCEEDED (>100KB): ${entry.filename} (${fullBuf.byteLength}B)`);
      failures++;
    }

    results.push({
      file: entry.filename,
      category: entry.category,
      fullKB: +(fullBuf.byteLength / 1024).toFixed(1),
      lodKB: +(lodBuf.byteLength / 1024).toFixed(1),
      tris: entry.triangleCount,
      lodTris: entry.lodTriangleCount,
      parseMs: +parseMs.toFixed(2),
      tintMeshes: tintMatCount,
    });
  }

  console.log(
    JSON.stringify(
      {
        verifiedAssets: results.length,
        verifiedDecoders: DECODER_FILES.length,
        totalFullKB: +(totalFullBytes / 1024).toFixed(1),
        totalLodKB: +(totalLodBytes / 1024).toFixed(1),
        avgParseMs: +(totalParseMs / Math.max(1, results.length)).toFixed(2),
        failures,
        results,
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
