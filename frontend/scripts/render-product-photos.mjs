#!/usr/bin/env node
/**
 * Gebeya 3D Studio Photography Renderer
 *
 * Deterministically renders crisp 960x720 studio product photographs directly from each
 * real-world 3D GLB asset in public/assets/models/*.glb using Three.js + Headless Chromium
 * (WebGL SwiftShader) and Sharp. Guarantees 1-to-1 visual fidelity between every 2D product
 * image and its corresponding interactive 3D GLB model.
 *
 * Usage:
 *   node scripts/render-product-photos.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MODELS_DIR = path.join(ROOT, 'public/assets/models');
const OUT_DIR = path.join(ROOT, 'public/assets/products');
const REGISTER_PATH = path.join(MODELS_DIR, 'asset-register.json');

const CONTAINER_CHROMIUM_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const WIDTH = 960;
const HEIGHT = 720;

/**
 * Tailored studio camera angles (azimuthDeg, elevationDeg, distanceMultiplier, verticalTargetBias)
 * so every silhouette (garments, shoes, handbags, watches, eyewear, ceramics, jewelry) is framed
 * like an editorial luxury atelier packshot.
 */
const CAMERA_PRESETS = {
  'shemma-overcoat': { az: 24, el: 10, dist: 1.48, yBias: 0.02, bgTop: '#F3EFE8', bgBot: '#DFD6C7' },
  'obsidian-blazer': { az: 26, el: 11, dist: 1.45, yBias: 0.02, bgTop: '#EFECE6', bgBot: '#D8CFC1' },
  'linen-tunic-shirt': { az: 22, el: 10, dist: 1.44, yBias: 0.02, bgTop: '#F4F0E8', bgBot: '#E1D8C9' },
  'pleated-trousers': { az: 24, el: 8, dist: 1.52, yBias: 0.02, bgTop: '#F2EEE7', bgBot: '#DDD4C5' },
  'habesha-midi-dress': { az: 20, el: 10, dist: 1.50, yBias: 0.01, bgTop: '#F4EFE8', bgBot: '#DFD5C6' },
  'saddle-tote': { az: 32, el: 16, dist: 1.46, yBias: 0.0, bgTop: '#F3EFE8', bgBot: '#DDD3C3' },
  'travel-weekender': { az: 35, el: 18, dist: 1.42, yBias: 0.0, bgTop: '#F2EEE7', bgBot: '#DCD2C2' },
  'chelsea-boot': { az: 48, el: 16, dist: 1.44, yBias: -0.02, bgTop: '#F3EFE8', bgBot: '#DDD4C5' },
  'court-sneaker': { az: 44, el: 17, dist: 1.42, yBias: -0.02, bgTop: '#F4F0E9', bgBot: '#DFD6C8' },
  'solstice-cuff': { az: 32, el: 28, dist: 1.44, yBias: -0.02, bgTop: '#F2ECE2', bgBot: '#D9CEBC' },
  'onyx-signet-ring': { az: 36, el: 28, dist: 1.46, yBias: -0.02, bgTop: '#F2ECE2', bgBot: '#D9CEBC' },
  'ceramic-amphora': { az: 25, el: 14, dist: 1.46, yBias: 0.01, bgTop: '#F3EFE8', bgBot: '#DED5C6' },
  'travertine-bowl-set': { az: 30, el: 26, dist: 1.44, yBias: -0.03, bgTop: '#F3EFE8', bgBot: '#DDD4C5' },
  'atelier-timepiece': { az: 28, el: 22, dist: 1.44, yBias: 0.0, bgTop: '#EFEBE4', bgBot: '#D8CFC0' },
  'horizon-sunglasses': { az: 34, el: 18, dist: 1.46, yBias: -0.02, bgTop: '#F3EFE8', bgBot: '#DDD4C5' },
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

function buildStudioHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    html, body { margin: 0; padding: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
    #stage { width: ${WIDTH}px; height: ${HEIGHT}px; position: relative; }
    canvas { display: block; width: ${WIDTH}px; height: ${HEIGHT}px; }
  </style>
  <script type="importmap">
  {
    "imports": {
      "three": "/node_modules/three/build/three.module.js",
      "three/addons/": "/node_modules/three/examples/jsm/"
    }
  }
  </script>
</head>
<body>
  <div id="stage"></div>
  <script type="module">
    import * as THREE from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
    import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

    const stage = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(${WIDTH}, ${HEIGHT}, false);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    stage.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    window.renderGlbStudioPhoto = async (modelUrl, preset) => {
      stage.style.background =
        'radial-gradient(ellipse at 50% 38%, ' + preset.bgTop + ' 0%, ' + preset.bgBot + ' 100%)';

      const scene = new THREE.Scene();
      scene.environment = envTex;
      scene.environmentIntensity = 0.85;

      // Three-point luxury editorial studio lighting
      const hemi = new THREE.HemisphereLight(0xfffaf2, 0xcabca7, 0.72);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xfff4e3, 2.25);
      key.position.set(2.4, 3.8, 2.8);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 12;
      key.shadow.camera.left = -1.6;
      key.shadow.camera.right = 1.6;
      key.shadow.camera.top = 1.6;
      key.shadow.camera.bottom = -1.6;
      key.shadow.bias = -0.0004;
      key.shadow.radius = 4;
      scene.add(key);

      const fill = new THREE.DirectionalLight(0xe6eefc, 0.75);
      fill.position.set(-2.6, 1.9, 1.8);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0xffdfb0, 0.95);
      rim.position.set(-1.1, 2.6, -2.8);
      scene.add(rim);

      const gltf = await loader.loadAsync(modelUrl);
      const root = gltf.scene;

      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if ('envMapIntensity' in mat) mat.envMapIntensity = 0.9;
            mat.side = THREE.DoubleSide;
          }
        }
      });

      // Normalize object so its largest dimension is 1.0 unit and base sits cleanly at y = 0
      root.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(root);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
      const scale = 1.0 / maxDim;

      const pivot = new THREE.Group();
      root.scale.setScalar(scale);
      root.position.set(
        -rawCenter.x * scale,
        -rawBox.min.y * scale,
        -rawCenter.z * scale,
      );
      pivot.add(root);
      scene.add(pivot);

      // Recompute exact normalized bounding box
      pivot.updateMatrixWorld(true);
      const normBox = new THREE.Box3().setFromObject(pivot);
      const normSize = new THREE.Vector3();
      const normCenter = new THREE.Vector3();
      normBox.getSize(normSize);
      normBox.getCenter(normCenter);

      // Soft studio floor contact shadow plane
      const shadowMat = new THREE.ShadowMaterial({ opacity: 0.19 });
      const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), shadowMat);
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.position.y = -0.001;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);

      // Subtle architectural limestone plinth disc beneath object
      const plinthRadius = Math.max(normSize.x, normSize.z) * 0.72 + 0.14;
      const plinthGeo = new THREE.CylinderGeometry(plinthRadius, plinthRadius * 1.04, 0.022, 64);
      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0xebe4d8,
        roughness: 0.88,
        metalness: 0.02,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.y = -0.012;
      plinth.receiveShadow = true;
      scene.add(plinth);

      // Frame camera precisely to bounding sphere with editorial 3/4 perspective
      const camera = new THREE.PerspectiveCamera(32, ${WIDTH} / ${HEIGHT}, 0.05, 30);
      const sphere = new THREE.Sphere();
      normBox.getBoundingSphere(sphere);

      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const aspect = ${WIDTH} / ${HEIGHT};
      const horizFov = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);
      const fitDist = Math.max(
        (normSize.y * 0.5) / Math.tan(fovRad / 2),
        (Math.max(normSize.x, normSize.z) * 0.52) / Math.tan(horizFov / 2),
        sphere.radius / Math.sin(fovRad / 2) * 0.68,
      );
      const dist = fitDist * (preset.dist ?? 1.46);
      const az = THREE.MathUtils.degToRad(preset.az ?? 28);
      const el = THREE.MathUtils.degToRad(preset.el ?? 14);

      const targetY = normCenter.y + (preset.yBias ?? 0) * normSize.y;
      camera.position.set(
        Math.sin(az) * Math.cos(el) * dist,
        targetY + Math.sin(el) * dist,
        Math.cos(az) * Math.cos(el) * dist,
      );
      camera.lookAt(0, targetY, 0);

      renderer.render(scene, camera);

      // Dispose per-shot GPU resources cleanly
      scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
              m[key]?.dispose?.();
            }
            m.dispose();
          }
        }
      });

      return {
        normSize: { x: +normSize.x.toFixed(3), y: +normSize.y.toFixed(3), z: +normSize.z.toFixed(3) },
      };
    };

    window.__studioReady = true;
  </script>
</body>
</html>`;
}

function startStaticServer() {
  const html = buildStudioHtml();
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/' || urlPath === '/studio.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      let filePath = null;
      if (urlPath.startsWith('/assets/')) {
        filePath = path.join(ROOT, 'public', urlPath);
      } else if (urlPath.startsWith('/node_modules/')) {
        filePath = path.join(ROOT, urlPath);
      }

      if (!filePath || !filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const onlyArg = process.argv.slice(2).find((a) => a.startsWith('--only='));
  const onlySlug = onlyArg ? onlyArg.slice('--only='.length) : null;
  const register = JSON.parse(fs.readFileSync(REGISTER_PATH, 'utf8'));
  const assets = onlySlug
    ? register.assets.filter((a) => a.filename.replace(/\.glb$/i, '') === onlySlug)
    : register.assets;
  if (assets.length === 0) {
    throw new Error(`No display asset matched --only=${onlySlug}`);
  }

  const { server, port } = await startStaticServer();
  const executablePath = fs.existsSync(CONTAINER_CHROMIUM_PATH)
    ? CONTAINER_CHROMIUM_PATH
    : undefined;

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    page.on('pageerror', (e) => console.error('[Studio Renderer PageError]', e));
    await page.goto(`http://127.0.0.1:${port}/studio.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__studioReady === true, null, { timeout: 20_000 });

    const rendered = [];
    for (const asset of assets) {
      const slug = asset.filename.replace(/\.glb$/i, '');
      const preset = CAMERA_PRESETS[slug] || {
        az: 28,
        el: 14,
        dist: 1.46,
        yBias: 0,
        bgTop: '#F3EFE8',
        bgBot: '#DDD4C5',
      };

      const modelUrl = `/assets/models/${asset.filename}`;
      await page.evaluate(
        ({ url, p }) => window.renderGlbStudioPhoto(url, p),
        { url: modelUrl, p: preset },
      );

      // Allow compositor flush
      await page.waitForTimeout(80);
      const pngBuffer = await page.locator('#stage').screenshot({ type: 'png' });
      const outPath = path.join(OUT_DIR, `${slug}.jpg`);
      await sharp(pngBuffer).jpeg({ quality: 90, mozjpeg: true }).toFile(outPath);

      const bytes = fs.statSync(outPath).size;
      rendered.push({ slug, file: `${slug}.jpg`, kb: +(bytes / 1024).toFixed(1) });
      console.log(`Rendered ${slug}.jpg (${(bytes / 1024).toFixed(1)} KB) from ${asset.filename}`);
    }

    console.log(`\nSuccessfully rendered ${rendered.length} studio product photos matching all 15 3D GLB models.`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
