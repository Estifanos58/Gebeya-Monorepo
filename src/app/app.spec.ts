import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import * as THREE from 'three';
import { App } from './app';
import { routes } from './app.routes';
import { Product3dViewer } from './components/product-3d-viewer';
import { SELLER_ASSET_UPLOAD_SPEC } from './models/asset-management';
import {
  CANONICAL_BONE_NAMES,
  computeAvatarCoverageMask,
  computeBodyProportionMultipliers,
  computeMeasurementEaseDelta,
  computeZoneFitAssessment,
  DEFAULT_BODY_MEASUREMENTS,
  formatShoeSizeLabel,
  GarmentSlot,
  isFixedViewPreset,
  isGarmentCompatibleWithAvatar,
  recommendApparelSize,
  recommendClosestAvatar,
  recommendShoeSizeEu,
} from './models/try-on';
import { AssetLoader, buildVersionedAssetUrl } from './services/asset-loader';
import { Card3dPreviewPool } from './services/card-3d-preview-pool';
import { CartStore } from './services/cart-store';
import { CatalogRepository } from './services/catalog';
import { GlbValidatorService, validateGlbArrayBuffer } from './services/glb-validator';
import { CATALOG_API, INVENTORY_API, ORDER_API } from './services/marketplace-api';
import { PreferencesService, TRANSLATIONS } from './services/preferences';
import { ShowroomStore } from './services/showroom-store';
import { TryOnStore } from './services/tryon-store';
import { UserActivityStore } from './services/user-activity';
import { buildProductDisplayRig } from './showroom/three/product-displays';
import { recommendQualityProfile, resolveQualitySettings } from './showroom/three/render-quality';
import { sharedRenderResourceCache } from './showroom/three/resource-cache';
import {
  bindGarmentToAvatarSkeleton,
  buildValidPoseClip,
  buildValidRunwayIdleClip,
  captureAvatarRestPose,
  GarmentSkeletonBindingError,
  resolveAvatarModelUrl,
  resolveGarmentFitProfile,
  selectPrimaryAvatarSkeleton,
  TRYON_VIEW_PRESETS,
} from './showroom/three/tryon-studio-engine';

/**
 * Builds a standards-compliant glTF 2.0 binary (.glb) ArrayBuffer in memory
 * containing two meshes: a primary leather body (`primary_tint_leather`)
 * and a brass clasp (`accent_brass`). Used to exercise real GLTFLoader parsing,
 * ref-counted geometry sharing, material cloning, tint isolation, and disposal.
 */
function buildTestGlbArrayBuffer(): ArrayBuffer {
  const positions = new Float32Array([
    -0.25, 0.0, 0.0, 0.25, 0.0, 0.0, 0.0, 0.4, 0.0,
  ]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const indices = new Uint16Array([0, 1, 2]);

  const posBytes = new Uint8Array(positions.buffer);
  const normBytes = new Uint8Array(normals.buffer);
  const idxBytes = new Uint8Array(indices.buffer);
  const idxPaddedLen = Math.ceil(idxBytes.byteLength / 4) * 4;

  const binLength = posBytes.byteLength + normBytes.byteLength + idxPaddedLen;
  const binBuf = new Uint8Array(binLength);
  binBuf.set(posBytes, 0);
  binBuf.set(normBytes, posBytes.byteLength);
  binBuf.set(idxBytes, posBytes.byteLength + normBytes.byteLength);

  const gltfJson = {
    asset: { version: '2.0', generator: 'gebeya-test-fixture' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'BodyMesh', mesh: 0 },
      { name: 'ClaspMesh', mesh: 1, translation: [0, 0.2, 0.05] },
    ],
    materials: [
      {
        name: 'primary_tint_leather',
        pbrMetallicRoughness: {
          baseColorFactor: [0.55, 0.34, 0.2, 1.0],
          metallicFactor: 0.05,
          roughnessFactor: 0.45,
        },
      },
      {
        name: 'accent_brass',
        pbrMetallicRoughness: {
          baseColorFactor: [0.8, 0.65, 0.35, 1.0],
          metallicFactor: 0.9,
          roughnessFactor: 0.25,
        },
      },
    ],
    meshes: [
      {
        name: 'Body',
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 },
        ],
      },
      {
        name: 'Clasp',
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 1 },
        ],
      },
    ],
    buffers: [{ byteLength: binLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength, target: 34962 },
      {
        buffer: 0,
        byteOffset: posBytes.byteLength,
        byteLength: normBytes.byteLength,
        target: 34962,
      },
      {
        buffer: 0,
        byteOffset: posBytes.byteLength + normBytes.byteLength,
        byteLength: idxBytes.byteLength,
        target: 34963,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-0.25, 0, 0],
        max: [0.25, 0.4, 0],
      },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
  };

  const encoder = new TextEncoder();
  const rawJson = encoder.encode(JSON.stringify(gltfJson));
  const jsonPad = (4 - (rawJson.byteLength % 4)) % 4;
  const jsonBytes = new Uint8Array(rawJson.byteLength + jsonPad);
  jsonBytes.set(rawJson);
  for (let i = rawJson.byteLength; i < jsonBytes.byteLength; i++) {
    jsonBytes[i] = 0x20; // space padding per glTF 2.0 spec
  }

  const totalLength = 12 + 8 + jsonBytes.byteLength + 8 + binBuf.byteLength;
  const glb = new ArrayBuffer(totalLength);
  const view = new DataView(glb);
  const out = new Uint8Array(glb);

  // Header: magic 'glTF', version 2, totalLength
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);

  // JSON chunk
  view.setUint32(12, jsonBytes.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);

  // BIN chunk
  const binHeaderOffset = 20 + jsonBytes.byteLength;
  view.setUint32(binHeaderOffset, binBuf.byteLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true);
  out.set(binBuf, binHeaderOffset + 8);

  return glb;
}

describe('Gebeya 3D Marketplace — Performance, Assets & UX Suite', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    sharedRenderResourceCache.disposeAll();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  afterEach(() => {
    const loader = TestBed.inject(AssetLoader);
    loader.clearCache();
    sharedRenderResourceCache.disposeAll();
  });

  it('should create the root marketplace shell and navigate across core routes including 404', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(await router.navigateByUrl('/stores')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/stores');

    expect(await router.navigateByUrl('/stores/addis-atelier')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/stores/addis-atelier');

    expect(await router.navigateByUrl('/categories/fashion')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/categories/fashion');

    expect(await router.navigateByUrl('/products/shemma-tailored-overcoat')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/products/shemma-tailored-overcoat');

    expect(await router.navigateByUrl('/cart')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/cart');

    expect(await router.navigateByUrl('/checkout')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/checkout');

    // Unknown route renders dedicated Not Found page
    expect(await router.navigateByUrl('/nonexistent-gallery-wing')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('404');
    expect(text).toContain('Gallery Wing Not Found');

    fixture.destroy();
  });

  it('should index 52+ vendors, 6 categories, 15 unique real-world GLB URLs, and grouped search suggestions', () => {
    const catalog = TestBed.inject(CatalogRepository);

    const stats = catalog.getIndexStats();
    expect(stats.categories).toBe(6);
    expect(stats.vendors).toBeGreaterThanOrEqual(52);
    expect(stats.products).toBeGreaterThanOrEqual(115);
    expect(stats.uniqueModelUrls).toBe(15);

    // Dedicated real-world display GLBs for shirt, trousers, and midi dress (no shared overcoat fallback)
    expect(catalog.getProductById('prod-addis-linen-shirt')?.displayModelUrl).toBe(
      '/assets/models/linen-tunic-shirt.glb',
    );
    expect(catalog.getProductById('prod-entoto-trousers')?.displayModelUrl).toBe(
      '/assets/models/pleated-trousers.glb',
    );
    expect(catalog.getProductById('prod-axum-column-dress')?.displayModelUrl).toBe(
      '/assets/models/habesha-midi-dress.glb',
    );

    // O(1) Map lookups match array records
    const addis = catalog.getVendorBySlug('addis-atelier');
    expect(addis).toBeTruthy();
    expect(catalog.getVendorById(addis!.id)).toBe(addis);

    // Every vendor carries mock verification metadata & every product carries GLB/material metadata
    for (const vendor of catalog.getVendors()) {
      expect(typeof vendor.verified).toBe('boolean');
      expect(vendor.verificationNote.length).toBeGreaterThan(5);
    }
    for (const product of catalog.getProducts()) {
      expect(product.modelUrl).toMatch(/^\/assets\/models\/.+\.glb$/);
      expect(product.lodModelUrl).toMatch(/^\/assets\/models\/.+\.lod\.glb$/);
      expect(product.targetDimensionsM).toBeDefined();
      expect(product.targetDimensionsM?.y).toBeGreaterThan(0);
      expect(product.primaryMaterial).toBeTruthy();
      expect(product.colorFamily).toBeTruthy();
      expect(
        product.modelRepresentation === 'illustrative' ||
          product.modelRepresentation === 'exact',
      ).toBe(true);
      expect(product.sellerAssetMetadata).toBeDefined();
    }

    // Grouped autocomplete search & filter facets
    const searchLeather = catalog.searchSuggestions('leather');
    expect(searchLeather.categories.length).toBeGreaterThan(0);
    expect(searchLeather.vendors.length).toBeGreaterThan(0);
    expect(searchLeather.products.length).toBeGreaterThan(0);

    expect(catalog.getAvailableMaterials().length).toBeGreaterThanOrEqual(5);
    expect(catalog.getAvailableColorFamilies().length).toBeGreaterThanOrEqual(5);
  });

  it('should enforce reference-counted AssetLoader sharing, safe eviction, AbortSignal, and actual GPU .dispose()', async () => {
    const loader = TestBed.inject(AssetLoader);
    const glbBuffer = buildTestGlbArrayBuffer();
    const cacheKey = '/assets/models/test-saddle-tote.glb';

    // Acquire two independent instances referencing the same cached GLB geometries
    const handleA = await loader.parseGlbBuffer(glbBuffer, cacheKey, {
      targetDimensionsM: { x: 0.56, y: 0.62, z: 0.24 },
    });
    const handleB = await loader.parseGlbBuffer(glbBuffer, cacheKey, {
      targetDimensionsM: { x: 0.56, y: 0.62, z: 0.24 },
    });

    const statsDuringUse = loader.getCacheStats();
    expect(statsDuringUse.cachedUrls).toBe(1);
    expect(statsDuringUse.activeRefCount).toBe(2);
    expect(statsDuringUse.entries[0].geometries).toBeGreaterThan(0);

    // Spy on actual shared geometries and instance-A cloned materials
    const sharedGeos = new Set<THREE.BufferGeometry>();
    const instanceAMats = new Set<THREE.Material>();
    handleA.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        sharedGeos.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => instanceAMats.add(m));
      }
    });
    const geoDisposeSpies = Array.from(sharedGeos).map((g) => vi.spyOn(g, 'dispose'));
    const matADisposeSpies = Array.from(instanceAMats).map((m) => vi.spyOn(m, 'dispose'));

    // Evicting while refCount === 2 MUST NOT dispose shared geometries
    expect(loader.evictUnused(true)).toBe(0);
    for (const spy of geoDisposeSpies) {
      expect(spy).not.toHaveBeenCalled();
    }

    // Releasing handleA disposes handleA's cloned materials, keeps shared geometries alive for handleB
    handleA.release();
    expect(loader.getCacheStats().activeRefCount).toBe(1);
    for (const spy of matADisposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
    expect(loader.evictUnused(true)).toBe(0);
    for (const spy of geoDisposeSpies) {
      expect(spy).not.toHaveBeenCalled();
    }

    // Releasing handleB drops refCount to 0; eviction now disposes shared geometries cleanly
    handleB.release();
    expect(loader.getCacheStats().activeRefCount).toBe(0);
    expect(loader.evictUnused(true)).toBe(1);
    expect(loader.getCacheStats().cachedUrls).toBe(0);
    for (const spy of geoDisposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    // Aborted signal rejects cleanly without leaking cache references
    const controller = new AbortController();
    controller.abort();
    await expect(
      loader.parseGlbBuffer(glbBuffer, '/assets/models/aborted.glb', {
        signal: controller.signal,
      }),
    ).rejects.toThrow();
    expect(loader.getCacheStats().activeRefCount).toBe(0);
  });

  it('should isolate GLB variant tinting across instances while preserving accent hardware materials', async () => {
    const loader = TestBed.inject(AssetLoader);
    const glbBuffer = buildTestGlbArrayBuffer();
    const cacheKey = '/assets/models/test-tint-isolation.glb';

    const handleA = await loader.parseGlbBuffer(glbBuffer, cacheKey);
    const handleB = await loader.parseGlbBuffer(glbBuffer, cacheKey);

    expect(handleA.tintMaterials.length).toBe(1);
    expect(handleB.tintMaterials.length).toBe(1);

    handleA.tintMaterials[0].color.set('#3B281E');
    handleB.tintMaterials[0].color.set('#DDD5C7');

    // Instance A and Instance B maintain completely independent tinted colors
    expect(handleA.tintMaterials[0].color.getHexString()).toBe('3b281e');
    expect(handleB.tintMaterials[0].color.getHexString()).toBe('ddd5c7');

    // Non-tintable accent_brass material remained unaffected by primary tinting
    let accentHexA = '';
    handleA.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        if (obj.material.name === 'accent_brass' && obj.material instanceof THREE.MeshStandardMaterial) {
          accentHexA = obj.material.color.getHexString();
        }
      }
    });
    expect(accentHexA).not.toBe('');
    expect(accentHexA).not.toBe('3b281e');

    handleA.release();
    handleB.release();
    loader.clearCache();
  });

  it('should dispose real 3D ProductDisplayRig resources, release GLB handles, and manage SharedRenderResourceCache', async () => {
    const catalog = TestBed.inject(CatalogRepository);
    const loader = TestBed.inject(AssetLoader);
    const product = catalog.getProducts()[0];

    // SharedRenderResourceCache reuses identical texture/material buckets across scenes
    const bucketA = sharedRenderResourceCache.acquire(4, false);
    const bucketB = sharedRenderResourceCache.acquire(4, false);
    expect(bucketA.textures).toBe(bucketB.textures);
    expect(bucketA.materials).toBe(bucketB.materials);
    expect(sharedRenderResourceCache.getStats()).toEqual({
      bucketCount: 1,
      activeRefCount: 2,
    });

    const rig = buildProductDisplayRig(
      product,
      {
        position: { x: 0, y: 0, z: 0 },
        rotationY: 0,
        plinthStyle: 'monolith',
        hotspotOffsetY: 1.5,
        inspectCameraPosition: { x: 0, y: 1.8, z: 3.2 },
        inspectCameraTarget: { x: 0, y: 1.1, z: 0 },
      },
      bucketA.materials,
      bucketA.textures,
    );

    const glbHandle = await loader.parseGlbBuffer(
      buildTestGlbArrayBuffer(),
      '/assets/models/test-rig-dispose.glb',
    );
    rig.setGlbModel(glbHandle);
    expect(rig.hasGlbLoaded()).toBe(true);
    expect(loader.getCacheStats().activeRefCount).toBe(1);

    // Live swatch tinting updates BOTH loaded GLB material and procedural fallback material
    rig.setTintHex('#5B3422');
    expect(glbHandle.tintMaterials[0].color.getHexString()).toBe('5b3422');
    expect(rig.tintableMaterials[0].color.getHexString()).toBe('5b3422');

    // Spy on actual BufferGeometry & Material dispose during rig teardown
    const geoDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const matDisposeSpy = vi.spyOn(THREE.Material.prototype, 'dispose');

    rig.dispose();

    expect(geoDisposeSpy.mock.calls.length).toBeGreaterThan(0);
    expect(matDisposeSpy.mock.calls.length).toBeGreaterThan(0);
    expect(rig.hasGlbLoaded()).toBe(false);
    expect(loader.getCacheStats().activeRefCount).toBe(0);

    // Shared bucket stays alive while bucketB is still held
    bucketA.release();
    expect(sharedRenderResourceCache.disposeIdleBuckets()).toBe(0);

    // Once bucketB releases, idle bucket disposes its procedural textures
    const texDisposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');
    bucketB.release();
    expect(sharedRenderResourceCache.disposeIdleBuckets()).toBe(1);
    expect(texDisposeSpy.mock.calls.length).toBeGreaterThan(0);

    geoDisposeSpy.mockRestore();
    matDisposeSpy.mockRestore();
    texDisposeSpy.mockRestore();
  });

  it('should resolve adaptive rendering quality profiles and recover from WebGL context loss', async () => {
    const showroom = TestBed.inject(ShowroomStore);

    const highDesktop = resolveQualitySettings('high', false, 2.5, false);
    expect(highDesktop.dpr).toBe(2);
    expect(highDesktop.shadowsEnabled).toBe(true);
    expect(highDesktop.shadowMapSize).toBe(2048);
    expect(highDesktop.preferLodModels).toBe(false);

    const balancedMobile = resolveQualitySettings('balanced', false, 3, true);
    expect(balancedMobile.dpr).toBe(1.25);
    expect(balancedMobile.shadowsEnabled).toBe(false);
    expect(balancedMobile.preferLodModels).toBe(true);

    const liteProfile = resolveQualitySettings('lite', false, 2, false);
    expect(liteProfile.dpr).toBe(1);
    expect(liteProfile.shadowsEnabled).toBe(false);
    expect(liteProfile.preferLodModels).toBe(true);

    const softwareGl = resolveQualitySettings('high', true, 2, false);
    expect(softwareGl.profile).toBe('lite');
    expect(softwareGl.shadowsEnabled).toBe(false);
    expect(softwareGl.preferLodModels).toBe(true);

    // Quality profile persistence + WebGL failure / context-loss / 2D recovery flow
    showroom.setQualityProfile('lite');
    expect(showroom.qualityProfile()).toBe('lite');
    expect(window.localStorage.getItem('gebeya3d_showroom_prefs_v3')).toContain('"lite"');

    showroom.markContextLost();
    expect(showroom.contextLost()).toBe(true);

    showroom.setBrowse2DMode(true);
    expect(showroom.browse2DMode()).toBe(true);

    const prevRetry = showroom.retryNonce();
    showroom.retryWebgl();
    expect(showroom.contextLost()).toBe(false);
    expect(showroom.webglUnavailable()).toBe(false);
    expect(showroom.browse2DMode()).toBe(false);
    expect(showroom.retryNonce()).toBe(prevRetry + 1);

    // Mount ShowroomViewport cleanly without effect loop
    const { ShowroomViewport } = await import('./showroom/showroom-viewport');
    const fixture = TestBed.createComponent(ShowroomViewport);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    fixture.destroy();
  });

  it('should persist multi-vendor cart, simulated checkout, wishlist, and recently viewed items', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const activity = TestBed.inject(UserActivityStore);

    const vendorA = catalog.getVendors()[0];
    const vendorB = catalog.getVendors()[1];
    const productA = catalog.getProductsByVendor(vendorA.id)[0];
    const productB = catalog.getProductsByVendor(vendorB.id)[0];

    // Wishlist & Recently Viewed persistence
    expect(activity.toggleWishlist(productA.id)).toBe(true);
    expect(activity.isWishlisted(productA.id)).toBe(true);
    expect(activity.wishlistCount()).toBe(1);
    expect(window.localStorage.getItem('gebeya3d_wishlist_v1')).toContain(productA.id);

    activity.recordViewed(productA.id);
    activity.recordViewed(productB.id);
    activity.recordViewed(productA.id); // deduplicates & moves to front
    expect(activity.recentlyViewedIds().slice(0, 2)).toEqual([productA.id, productB.id]);

    // Multi-vendor cart grouping + simulated checkout
    cart.addItem(productA.id, productA.variants[0].id, productA.sizes[0], 1);
    cart.addItem(productB.id, productB.variants[0].id, productB.sizes[0], 2);
    expect(cart.totalCount()).toBe(3);
    expect(cart.groupedByVendor().length).toBe(2);

    const order = cart.placeMockOrder({
      fullName: 'Selamawit Bekele',
      email: 'selam@example.com',
      city: 'Addis Ababa',
      address: 'Bole Medhanialem 42',
    });

    expect(order).not.toBeNull();
    expect(order?.orderNumber).toMatch(/^GBY-\d{4}$/);
    expect(order?.vendorCount).toBe(2);
    expect(cart.totalCount()).toBe(0);
  });

  it('should clone rigged SkinnedMesh models independently via SkeletonUtils and bind footwear to both LeftFoot and RightFoot bones', async () => {
    const loader = TestBed.inject(AssetLoader);

    // Build a real in-memory canonical 20-bone SkinnedMesh GLB using GLTFExporter?
    // Even faster & deterministic in JSDOM: construct a valid glTF 2.0 rigged binary with Root + LeftFoot + RightFoot bones
    const positions = new Float32Array([
      0.1, 0.02, 0.05, 0.14, 0.02, 0.05, 0.12, 0.12, 0.05,
      -0.1, 0.02, 0.05, -0.14, 0.02, 0.05, -0.12, 0.12, 0.05,
    ]);
    const normals = new Float32Array([
      0, 0, 1, 0, 0, 1, 0, 0, 1,
      0, 0, 1, 0, 0, 1, 0, 0, 1,
    ]);
    const joints = new Uint16Array([
      1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
      2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0,
    ]);
    const weights = new Float32Array([
      1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
      1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
    ]);
    const indices = new Uint16Array([0, 1, 2, 3, 4, 5]);
    const ibms = new Float32Array(3 * 16);
    for (let i = 0; i < 3; i++) {
      ibms[i * 16 + 0] = 1;
      ibms[i * 16 + 5] = 1;
      ibms[i * 16 + 10] = 1;
      ibms[i * 16 + 15] = 1;
    }

    const parts = [
      new Uint8Array(positions.buffer),
      new Uint8Array(normals.buffer),
      new Uint8Array(joints.buffer),
      new Uint8Array(weights.buffer),
      new Uint8Array(indices.buffer),
      new Uint8Array(ibms.buffer),
    ];
    const offsets: number[] = [];
    let cursor = 0;
    for (const p of parts) {
      offsets.push(cursor);
      cursor += Math.ceil(p.byteLength / 4) * 4;
    }
    const binBuf = new Uint8Array(cursor);
    parts.forEach((p, idx) => binBuf.set(p, offsets[idx]));

    const gltfJson = {
      asset: { version: '2.0', generator: 'gebeya-rigged-test' },
      scene: 0,
      scenes: [{ nodes: [0, 3] }],
      nodes: [
        { name: 'Root', children: [1, 2] },
        { name: 'LeftFoot', translation: [0.1, 0.04, 0.02] },
        { name: 'RightFoot', translation: [-0.1, 0.04, 0.02] },
        { name: 'FootwearPairMesh', mesh: 0, skin: 0 },
      ],
      skins: [{ inverseBindMatrices: 5, joints: [0, 1, 2], skeleton: 0 }],
      materials: [
        {
          name: 'primary_tint_leather',
          pbrMetallicRoughness: { baseColorFactor: [0.5, 0.3, 0.2, 1], roughnessFactor: 0.5 },
        },
      ],
      meshes: [
        {
          name: 'FootwearPair',
          primitives: [
            {
              attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 2, WEIGHTS_0: 3 },
              indices: 4,
              material: 0,
            },
          ],
        },
      ],
      buffers: [{ byteLength: cursor }],
      bufferViews: parts.map((p, idx) => ({
        buffer: 0,
        byteOffset: offsets[idx],
        byteLength: p.byteLength,
      })),
      accessors: [
        { bufferView: 0, componentType: 5126, count: 6, type: 'VEC3', min: [-0.14, 0.02, 0.05], max: [0.14, 0.12, 0.05] },
        { bufferView: 1, componentType: 5126, count: 6, type: 'VEC3' },
        { bufferView: 2, componentType: 5123, count: 6, type: 'VEC4' },
        { bufferView: 3, componentType: 5126, count: 6, type: 'VEC4' },
        { bufferView: 4, componentType: 5123, count: 6, type: 'SCALAR' },
        { bufferView: 5, componentType: 5126, count: 3, type: 'MAT4' },
      ],
    };

    const rawJson = new TextEncoder().encode(JSON.stringify(gltfJson));
    const jsonPad = (4 - (rawJson.byteLength % 4)) % 4;
    const jsonBytes = new Uint8Array(rawJson.byteLength + jsonPad);
    jsonBytes.set(rawJson);
    jsonBytes.fill(0x20, rawJson.byteLength);

    const totalLength = 12 + 8 + jsonBytes.byteLength + 8 + binBuf.byteLength;
    const riggedGlb = new ArrayBuffer(totalLength);
    const view = new DataView(riggedGlb);
    const out = new Uint8Array(riggedGlb);
    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, totalLength, true);
    view.setUint32(12, jsonBytes.byteLength, true);
    view.setUint32(16, 0x4e4f534a, true);
    out.set(jsonBytes, 20);
    const binOffset = 20 + jsonBytes.byteLength;
    view.setUint32(binOffset, binBuf.byteLength, true);
    view.setUint32(binOffset + 4, 0x004e4942, true);
    out.set(binBuf, binOffset + 8);

    const instA = await loader.parseGlbBuffer(riggedGlb, '/assets/tryon/test-rig.glb', {
      preserveRigSpace: true,
    });
    const instB = await loader.parseGlbBuffer(riggedGlb, '/assets/tryon/test-rig.glb', {
      preserveRigSpace: true,
    });

    expect(instA.isRigged).toBe(true);
    expect(instB.isRigged).toBe(true);
    expect(instA.skeletons.length).toBe(1);
    expect(instB.skeletons.length).toBe(1);
    // SkeletonUtils.clone produces independent skeletons & bone objects
    expect(instA.skeletons[0]).not.toBe(instB.skeletons[0]);
    expect(instA.skeletons[0].bones[1]).not.toBe(instB.skeletons[0].bones[1]);

    // Rebind footwear instance B directly onto avatar skeleton A (matching LeftFoot & RightFoot by name)
    const boundCount = bindGarmentToAvatarSkeleton(instB.scene, instA.skeletons[0]);
    expect(boundCount).toBe(1);

    let reboundSkinned: THREE.SkinnedMesh | null = null;
    instB.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        reboundSkinned = obj as THREE.SkinnedMesh;
      }
    });
    expect(reboundSkinned).not.toBeNull();
    const avatarLeftFoot = instA.skeletons[0].bones.find((b) => b.name === 'LeftFoot');
    const avatarRightFoot = instA.skeletons[0].bones.find((b) => b.name === 'RightFoot');
    expect(reboundSkinned!.skeleton.bones).toContain(avatarLeftFoot);
    expect(reboundSkinned!.skeleton.bones).toContain(avatarRightFoot);

    // Releasing disposes cloned skeleton & materials without errors
    const skelDisposeSpy = vi.spyOn(instA.skeletons[0], 'dispose');
    instA.release();
    instB.release();
    expect(skelDisposeSpy).toHaveBeenCalledTimes(1);
    loader.clearCache();
  });

  it('should enforce Try-On compatibility, garment slot exclusivity, avatar switching preserving outfits, footwear sizing, and saved looks', async () => {
    const tryOn = TestBed.inject(TryOnStore);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const router = TestBed.inject(Router);

    // 1. All 6 diverse VALID MIT avatars & expanded verified wearables share canonical valid-humanoid-v2
    expect(tryOn.avatars.length).toBe(6);
    expect(tryOn.wearables.length).toBeGreaterThanOrEqual(8);
    expect(CANONICAL_BONE_NAMES.length).toBe(22);

    for (const avatar of tryOn.avatars) {
      expect(avatar.license).toBe('MIT');
      expect(avatar.thumbnailUrl).toMatch(/\.jpg$/);
      expect(avatar.creator).toBeTruthy();
      for (const wearable of tryOn.wearables) {
        expect(wearable.license).toBeTruthy();
        expect(wearable.creator).toBeTruthy();
        expect((wearable.creator ?? '').toLowerCase()).not.toContain('gebeya');
        expect(wearable.source).toBeTruthy();
        expect(isGarmentCompatibleWithAvatar(wearable, avatar)).toBe(true);
      }
    }

    // Mismatched rig compatibility is cleanly rejected
    const incompatible = {
      ...tryOn.wearables[0],
      compatibleSkeletonId: 'legacy-unknown-rig' as typeof tryOn.wearables[0]['compatibleSkeletonId'],
    };
    expect(isGarmentCompatibleWithAvatar(incompatible, tryOn.avatars[0])).toBe(false);

    // 2. Strict separation: non-wearable products do NOT claim wearableModelUrl
    const tote = catalog.getProductById('prod-saddle-tote');
    const coat = catalog.getProductById('prod-shemma-coat');
    expect(tote?.displayModelUrl).toBeTruthy();
    expect(tote?.wearableModelUrl).toBeUndefined();
    expect(coat?.displayModelUrl).toBeTruthy();
    expect(coat?.wearableModelUrl).toMatch(/^\/assets\/tryon\/garments\/.+\.glb$/);

    // 3. Dress vs Top/Bottom exclusivity & removal
    tryOn.clearOutfit();
    expect(tryOn.wornCount()).toBe(0);

    expect(tryOn.wearGarment('garment-linen-tunic-shirt', { size: 'L' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-pleated-trousers', { size: 'M' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-chelsea-boots', { size: 'EU 42', shoeWidth: 'wide' }).ok).toBe(true);
    expect(tryOn.wornCount()).toBe(3);

    // Wearing a dress replaces top & bottom while keeping footwear
    expect(tryOn.wearGarment('garment-habesha-midi-dress').ok).toBe(true);
    expect(tryOn.wornGarments().dress?.garmentId).toBe('garment-habesha-midi-dress');
    expect(tryOn.wornGarments().top).toBeUndefined();
    expect(tryOn.wornGarments().bottom).toBeUndefined();
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-chelsea-boots');

    // 4. Switching avatars preserves the complete worn outfit, variants, sizes, and widths
    const prevWornSnapshot = { ...tryOn.wornGarments() };
    expect(tryOn.selectAvatar('avatar-dawit')).toBe(true);
    expect(tryOn.selectedAvatar().id).toBe('avatar-dawit');
    expect(tryOn.wornGarments()).toEqual(prevWornSnapshot);
    expect(tryOn.selectAvatar('avatar-amara')).toBe(true);
    expect(tryOn.wornGarments()).toEqual(prevWornSnapshot);

    // 5. Camera presets (Full-body + Footwear Sole Inspection) & auto-rotate pause/resume
    expect(TRYON_VIEW_PRESETS.front.turntableYaw).toBe(0);
    expect(TRYON_VIEW_PRESETS.back.turntableYaw).toBe(Math.PI);
    expect(TRYON_VIEW_PRESETS.shoeSole.soleInspectionPose).toBe(true);

    tryOn.setViewPreset('back');
    expect(tryOn.activeViewPreset()).toBe('back');
    expect(tryOn.footwearFocusMode()).toBe(false);

    tryOn.setViewPreset('shoeSole');
    expect(tryOn.footwearFocusMode()).toBe(true);
    expect(tryOn.autoRotate()).toBe(false);

    tryOn.setViewPreset('threeSixty');
    expect(tryOn.autoRotate()).toBe(true);
    tryOn.toggleAutoRotate();
    expect(tryOn.autoRotate()).toBe(false);

    // 6. Footwear EU / UK / US conversion & width updates
    expect(formatShoeSizeLabel('EU 41', 'EU')).toBe('EU 41');
    expect(formatShoeSizeLabel('EU 41', 'UK')).toBe('UK 7');
    expect(formatShoeSizeLabel('EU 41', 'US')).toBe('US 8');
    tryOn.setShoeSizeSystem('US');
    tryOn.setSlotWidth('footwear', 'narrow');
    expect(tryOn.wornGarments().footwear?.shoeWidth).toBe('narrow');

    // 7. Deep-linking wearable vs non-wearable slugs
    const bootLink = tryOn.openWithProductSlug('entoto-burnished-chelsea-boot');
    expect(bootLink.matched).toBe(true);
    expect(bootLink.isWearable).toBe(true);
    expect(tryOn.footwearFocusMode()).toBe(true);

    const toteLink = tryOn.openWithProductSlug('lalibela-architectural-tote');
    expect(toteLink.matched).toBe(true);
    expect(toteLink.isWearable).toBe(false);

    // 8. Save Look locally & Add Entire Outfit to multi-vendor Cart
    const saved = tryOn.saveCurrentLook('Addis Gala');
    expect(saved).not.toBeNull();
    expect(window.localStorage.getItem('gebeya3d_saved_looks_v1')).toContain('Addis Gala');

    cart.clearCart();
    const addedCount = tryOn.addEntireOutfitToCart();
    expect(addedCount).toBe(tryOn.wornCount());
    expect(cart.totalCount()).toBe(addedCount);

    // 9. Route navigation to /try-on works cleanly
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(await router.navigateByUrl('/try-on')).toBe(true);
    fixture.detectChanges();
    expect(router.url).toBe('/try-on');
    fixture.destroy();
  });

  it('should support versioned asset URLs, real AbortController download cancellation, and USD/ETB + EN/AM preferences', async () => {
    const loader = TestBed.inject(AssetLoader);
    const prefs = TestBed.inject(PreferencesService);

    // Versioned cache URLs
    expect(buildVersionedAssetUrl('/assets/models/shemma-overcoat.glb')).toContain('?v=2026.4');
    expect(buildVersionedAssetUrl('/assets/models/test.glb?foo=1')).toContain('&v=2026.4');

    // Real HTTP download cancellation via AbortController when all waiters abort
    let capturedSignal: AbortSignal | undefined;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      });

    const controller = new AbortController();
    const pendingPromise = loader.acquireModel('/assets/models/slow-test.glb', {
      signal: controller.signal,
    });
    // Allow ensureLoaders microtask to invoke fetch
    await new Promise((r) => setTimeout(r, 25));
    controller.abort();

    await expect(pendingPromise).rejects.toThrow();
    expect(capturedSignal?.aborted).toBe(true);
    expect(loader.getCacheStats().pendingDownloads).toBe(0);
    fetchSpy.mockRestore();

    // Currency & Localization preferences
    prefs.setCurrency('USD');
    expect(prefs.formatPrice(100)).toBe('$100');
    prefs.toggleCurrency();
    expect(prefs.currency()).toBe('ETB');
    expect(prefs.formatPrice(100)).toBe('ETB 12,800');

    prefs.setLocale('en');
    expect(prefs.t('tryOnStudio')).toBe('Try-On Studio');
    expect(prefs.t('assetCredits')).toBe('3D Asset Credits');
    expect(prefs.t('illustrativePreviewNotice')).toBe(
      'Illustrative 3D preview – actual product may differ.',
    );
    prefs.toggleLocale();
    expect(prefs.locale()).toBe('am');
    expect(prefs.t('tryOnStudio')).toBe('የልብስ ሙከራ');
    expect(prefs.t('assetCredits')).toBe('የ3D ንብረት ምስጋናዎች');
  });

  it('should calibrate VALID 0.01-scaled skeletons for garment & dual-foot binding and generate relaxed runway A-pose animation', () => {
    // Construct a realistic 0.01-scaled VALID-style avatar skeleton (matching Hips scale = 0.01)
    const avatarRoot = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(0, 1.01, -0.015);
    hips.scale.set(0.01, 0.01, 0.01);

    const spine2 = new THREE.Bone();
    spine2.name = 'Spine2';
    spine2.position.set(0, 22, 0);
    hips.add(spine2);

    const head = new THREE.Bone();
    head.name = 'Head';
    head.position.set(0, 38, 6);
    spine2.add(head);

    const leftArm = new THREE.Bone();
    leftArm.name = 'LeftArm';
    leftArm.position.set(19, 20, 0);
    spine2.add(leftArm);

    const rightArm = new THREE.Bone();
    rightArm.name = 'RightArm';
    rightArm.position.set(-19, 20, 0);
    spine2.add(rightArm);

    const leftFoot = new THREE.Bone();
    leftFoot.name = 'LeftFoot';
    leftFoot.position.set(8.1, -92, 4.5);
    hips.add(leftFoot);

    const rightFoot = new THREE.Bone();
    rightFoot.name = 'RightFoot';
    rightFoot.position.set(-8.1, -92, 4.5);
    hips.add(rightFoot);

    avatarRoot.add(hips);
    avatarRoot.updateMatrixWorld(true);
    const avatarSkel = new THREE.Skeleton([hips, spine2, head, leftArm, rightArm, leftFoot, rightFoot]);
    avatarSkel.calculateInverses();

    // 1. Capture rest pose and build relaxed runway A-pose clip
    const restPose = captureAvatarRestPose(avatarRoot, avatarSkel);
    expect(restPose.bonePositions.get('Head')!.y).toBeCloseTo(1.61, 2);

    const runwayClip = buildValidRunwayIdleClip(restPose);
    expect(runwayClip).not.toBeNull();
    expect(runwayClip!.name).toBe('valid_runway_idle');
    expect(runwayClip!.duration).toBe(4.5);
    const trackNames = runwayClip!.tracks.map((t) => t.name);
    expect(trackNames).toContain('LeftArm.quaternion');
    expect(trackNames).toContain('RightArm.quaternion');
    expect(trackNames).toContain('Spine2.quaternion');
    expect(trackNames).toContain('Head.quaternion');

    // 2. Build a meter-space (scale = 1) garment SkinnedMesh and verify scale-canceling binding
    const gRoot = new THREE.Group();
    const gHead = new THREE.Bone();
    gHead.name = 'Head';
    gHead.position.set(0, 1.55, 0.059);
    const gLeftFoot = new THREE.Bone();
    gLeftFoot.name = 'LeftFoot';
    gLeftFoot.position.set(0.08, 0.096, 0.03);
    gRoot.add(gHead, gLeftFoot);
    gRoot.updateMatrixWorld(true);

    const gSkel = new THREE.Skeleton([gHead, gLeftFoot]);
    gSkel.calculateInverses();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.58, 0.14], 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    mesh.bind(gSkel);
    gRoot.add(mesh);

    expect(bindGarmentToAvatarSkeleton(gRoot, avatarSkel, restPose)).toBe(1);

    // At rest pose, B_avatar_world * IBM_head * v_head must preserve meter scale (1.0, NOT 0.01!)
    // and shift vertex Y by (avatarHeadY - garmentHeadY) = +0.06m
    const headMatrix = new THREE.Matrix4().multiplyMatrices(
      head.matrixWorld,
      mesh.skeleton.boneInverses[0],
    );
    const transformedHeadVert = new THREE.Vector3(0, 1.58, 0.14).applyMatrix4(headMatrix);
    expect(transformedHeadVert.y).toBeCloseTo(1.64, 2);

    // And floor-locked LeftFoot bone keeps Y = 0.000 flush on the runway plinth!
    const footMatrix = new THREE.Matrix4().multiplyMatrices(
      leftFoot.matrixWorld,
      mesh.skeleton.boneInverses[1],
    );
    const transformedSoleVert = new THREE.Vector3(0.08, 0.0, 0.03).applyMatrix4(footMatrix);
    expect(transformedSoleVert.y).toBeCloseTo(0.0, 3);

    geo.dispose();
    (mesh.material as THREE.Material).dispose();
    mesh.skeleton.dispose();
    avatarSkel.dispose();
  });

  it('should render 3D previews and Try On actions on Fashion & Footwear category pages and navigate directly into Virtual Fashion Studio', async () => {
    const router = TestBed.inject(Router);
    const tryOn = TestBed.inject(TryOnStore);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    // 1. Footwear category renders live 3D preview cards and Try On CTAs for both Chelsea Boots & Court Sneakers
    expect(await router.navigateByUrl('/categories/footwear')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const previewHosts = host.querySelectorAll('app-product-card-3d-preview');
    expect(previewHosts.length).toBeGreaterThan(0);

    const tryOnLinks = Array.from(host.querySelectorAll('a[href*="/try-on/"]'));
    expect(tryOnLinks.length).toBeGreaterThanOrEqual(2);
    expect(host.textContent).toContain('Try On');
    expect(host.textContent).toContain('Virtual Try-On Studio');

    // 2. Fashion & Leather Goods categories also render live 3D preview cards
    expect(await router.navigateByUrl('/categories/fashion')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.querySelectorAll('app-product-card-3d-preview').length).toBeGreaterThan(0);

    expect(await router.navigateByUrl('/categories/leather-goods')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.querySelectorAll('app-product-card-3d-preview').length).toBeGreaterThan(0);

    // 3. Navigating from a footwear card into /try-on/alabaster-court-sneaker equips the Shopify Court Sneaker automatically
    tryOn.clearOutfit();
    expect(await router.navigateByUrl('/try-on/alabaster-court-sneaker')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/try-on/alabaster-court-sneaker');
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-court-sneakers');
    expect(tryOn.footwearFocusMode()).toBe(true);

    fixture.destroy();
  });

  it('should resolve genuine avatar LOD URLs safely and select primary humanoid skeleton by canonical bone coverage', () => {
    const tryOn = TestBed.inject(TryOnStore);
    const selam = tryOn.avatars[0];

    expect(selam.hasLod).toBe(true);
    expect(resolveAvatarModelUrl(selam, true)).toEqual({
      url: selam.lodModelUrl,
      isLod: true,
    });
    expect(resolveAvatarModelUrl(selam, false)).toEqual({
      url: selam.modelUrl,
      isLod: false,
    });

    // Explicit no-LOD fallback handling
    const noLodAvatar = { ...selam, hasLod: false, lodModelUrl: null };
    expect(resolveAvatarModelUrl(noLodAvatar, true)).toEqual({
      url: noLodAvatar.modelUrl,
      isLod: false,
    });

    // selectPrimaryAvatarSkeleton prefers skeleton covering canonical humanoid bones over an auxiliary prop skeleton
    const auxBones = [new THREE.Bone(), new THREE.Bone()];
    auxBones[0].name = 'HairStrandA';
    auxBones[1].name = 'HairStrandB';
    const auxSkel = new THREE.Skeleton(auxBones);

    const humanoidBones = CANONICAL_BONE_NAMES.slice(0, 12).map((name) => {
      const b = new THREE.Bone();
      b.name = name;
      return b;
    });
    const humanoidSkel = new THREE.Skeleton(humanoidBones);

    expect(selectPrimaryAvatarSkeleton([auxSkel, humanoidSkel])).toBe(humanoidSkel);
    expect(selectPrimaryAvatarSkeleton([])).toBeNull();
    auxSkel.dispose();
    humanoidSkel.dispose();
  });

  it('should enforce strict garment skeleton compatibility, remap optional unweighted bones, and prevent multi-avatar rebind drift', () => {
    const buildAvatarRig = (headY: number, shoulderX: number) => {
      const root = new THREE.Group();
      const hips = new THREE.Bone();
      hips.name = 'Hips';
      hips.position.set(0, 1.0, 0);
      hips.scale.set(0.01, 0.01, 0.01);

      const spine2 = new THREE.Bone();
      spine2.name = 'Spine2';
      spine2.position.set(0, 24, 0);
      hips.add(spine2);

      const head = new THREE.Bone();
      head.name = 'Head';
      head.position.set(0, (headY - 1.24) * 100, 0);
      spine2.add(head);

      const leftArm = new THREE.Bone();
      leftArm.name = 'LeftArm';
      leftArm.position.set(shoulderX * 100, 18, 0);
      spine2.add(leftArm);

      const rightArm = new THREE.Bone();
      rightArm.name = 'RightArm';
      rightArm.position.set(-shoulderX * 100, 18, 0);
      spine2.add(rightArm);

      root.add(hips);
      root.updateMatrixWorld(true);
      const skel = new THREE.Skeleton([hips, spine2, head, leftArm, rightArm]);
      skel.calculateInverses();
      const restPose = captureAvatarRestPose(root, skel);
      return { root, skel, restPose };
    };

    const avatarA = buildAvatarRig(1.62, 0.172);
    const avatarB = buildAvatarRig(1.72, 0.197);

    // 1. Garment with a WEIGHTED missing bone must throw GarmentSkeletonBindingError (no silent detached fallback)
    const badRoot = new THREE.Group();
    const badMissingBone = new THREE.Bone();
    badMissingBone.name = 'TailBoneMissing';
    badRoot.add(badMissingBone);
    badRoot.updateMatrixWorld(true);
    const badSkel = new THREE.Skeleton([badMissingBone]);
    badSkel.calculateInverses();
    const badGeo = new THREE.BufferGeometry();
    badGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0], 3));
    badGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4));
    badGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
    const badMesh = new THREE.SkinnedMesh(badGeo, new THREE.MeshStandardMaterial());
    badMesh.bind(badSkel);
    badRoot.add(badMesh);

    expect(() => bindGarmentToAvatarSkeleton(badRoot, avatarA.skel, avatarA.restPose)).toThrow(
      GarmentSkeletonBindingError,
    );
    badGeo.dispose();
    (badMesh.material as THREE.Material).dispose();
    badSkel.dispose();

    // 2. Garment with an UNWEIGHTED optional bone remaps cleanly to ancestor on avatarSkeleton & stays drift-free across avatar switches
    const gRoot = new THREE.Group();
    const gHips = new THREE.Bone();
    gHips.name = 'Hips';
    gHips.position.set(0, 1.0, 0);
    const gSpine2 = new THREE.Bone();
    gSpine2.name = 'Spine2';
    gSpine2.position.set(0, 0.24, 0);
    gHips.add(gSpine2);
    const gCollarAux = new THREE.Bone();
    gCollarAux.name = 'OptionalCollarAux';
    gCollarAux.position.set(0, 0.1, 0);
    gSpine2.add(gCollarAux);
    gRoot.add(gHips);
    gRoot.updateMatrixWorld(true);

    const gSkel = new THREE.Skeleton([gHips, gSpine2, gCollarAux]);
    gSkel.calculateInverses();
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.24, 0.08], 3));
    // Vertex is weighted ONLY to Spine2 (index 1); OptionalCollarAux (index 2) has weight 0
    gGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([1, 0, 0, 0], 4));
    gGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
    const gMesh = new THREE.SkinnedMesh(gGeo, new THREE.MeshStandardMaterial());
    gMesh.bind(gSkel);
    gRoot.add(gMesh);

    expect(bindGarmentToAvatarSkeleton(gRoot, avatarA.skel, avatarA.restPose)).toBe(1);
    // Optional unweighted bone remapped to avatarA's Spine2 (never kept detached garment bone!)
    expect(gMesh.skeleton.bones[2]).toBe(avatarA.skel.bones.find((b) => b.name === 'Spine2'));
    const firstBindIbm = gMesh.skeleton.boneInverses[1].clone();

    // Rebind onto Avatar B, then back onto Avatar A — IBM must match first bind exactly (zero drift)
    expect(bindGarmentToAvatarSkeleton(gRoot, avatarB.skel, avatarB.restPose)).toBe(1);
    expect(bindGarmentToAvatarSkeleton(gRoot, avatarA.skel, avatarA.restPose)).toBe(1);
    for (let k = 0; k < 16; k++) {
      expect(gMesh.skeleton.boneInverses[1].elements[k]).toBeCloseTo(firstBindIbm.elements[k], 5);
    }

    gGeo.dispose();
    (gMesh.material as THREE.Material).dispose();
    gMesh.skeleton.dispose();
    avatarA.skel.dispose();
    avatarB.skel.dispose();
  });

  it('should defer GLB downloads in Card3dPreviewPool until visible, cap concurrency, and clean up on unregister', async () => {
    const pool = TestBed.inject(Card3dPreviewPool);
    const loader = TestBed.inject(AssetLoader);

    const deferredResolvers: (() => void)[] = [];
    const acquireSpy = vi
      .spyOn(loader, 'acquireModel')
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            deferredResolvers.push(() => {
              resolve({
                sourceUrl: '/assets/models/test.lod.glb',
                isLod: true,
                scene: new THREE.Group(),
                tintMaterials: [],
                materialsByName: new Map(),
                skeletons: [],
                animations: [],
                isRigged: false,
                release: vi.fn(),
              });
            });
          }),
      );

    // Force pool into WebGL-supported mode with a stub renderer for deterministic JSDOM testing
    const poolInternal = pool as unknown as {
      webglChecked: boolean;
      webglSupported: boolean;
      renderer: { domElement: HTMLCanvasElement; render: () => void; dispose: () => void };
      onReducedMotionBound: (e: MediaQueryListEvent) => void;
    };
    poolInternal.webglChecked = true;
    poolInternal.webglSupported = true;
    poolInternal.renderer = {
      domElement: document.createElement('canvas'),
      render: vi.fn(),
      dispose: vi.fn(),
    };

    const makeCanvas = () => document.createElement('canvas');
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(
        pool.register({
          canvas: makeCanvas(),
          modelUrl: `/assets/models/item-${i}.lod.glb`,
          tintHex: '#D8CFC2',
        }),
      );
    }

    // Critical check: registering 5 cards MUST NOT eagerly download any GLB
    expect(acquireSpy).not.toHaveBeenCalled();
    expect(pool.getStats().registered).toBe(5);
    expect(pool.getStats().inFlight).toBe(0);
    expect(pool.getStats().queued).toBe(0);

    // Marking 5 cards visible caps simultaneous downloads at MAX_CONCURRENT_LOADS (3)
    for (const id of ids) {
      pool.setVisibility(id, true);
    }
    expect(acquireSpy).toHaveBeenCalledTimes(3);
    expect(pool.getStats().inFlight).toBe(3);
    expect(pool.getStats().queued).toBe(2);

    // Leaving viewport while queued cancels queued entry immediately
    pool.setVisibility(ids[4], false);
    expect(pool.getStats().queued).toBe(1);

    // Completing one download drains the next queued visible item
    deferredResolvers.shift()?.();
    await new Promise((r) => setTimeout(r, 10));
    expect(acquireSpy).toHaveBeenCalledTimes(4);

    // Dynamic prefers-reduced-motion updates pool state cleanly
    poolInternal.onReducedMotionBound({ matches: true } as MediaQueryListEvent);
    expect(pool.getStats().prefersReducedMotion).toBe(true);
    poolInternal.onReducedMotionBound({ matches: false } as MediaQueryListEvent);
    expect(pool.getStats().prefersReducedMotion).toBe(false);

    // Clean up all entries
    for (const id of ids) {
      pool.unregister(id);
    }
    expect(pool.getStats().registered).toBe(0);
    acquireSpy.mockRestore();
  });

  it('should render global SiteFooter link and navigate to /asset-credits', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('footer a[href="/asset-credits"]')).not.toBeNull();

    expect(await router.navigateByUrl('/asset-credits')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/asset-credits');
    expect(host.textContent).toContain('3D Asset Credits');
    expect(host.textContent).toContain('Illustrative 3D preview');

    fixture.destroy();
  });

  it('should map every catalog product 2D studio image 1-to-1 with its 3D GLB model slug', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const allProducts = catalog.getProducts();
    expect(allProducts.length).toBeGreaterThan(0);

    for (const product of allProducts) {
      expect(product.modelUrl).toMatch(/^\/assets\/models\/[a-z0-9-]+\.glb$/);
      const slug = product.modelUrl!.slice('/assets/models/'.length, -'.glb'.length);
      expect(product.imageUrl).toBe(`/assets/products/${slug}.jpg`);
      expect(product.modelRepresentation).toBe('illustrative');
    }
  });

  it('should disable auto-rotation on all fixed view presets and only resume on 360° or explicit toggle', () => {
    const tryOn = TestBed.inject(TryOnStore);

    // Default initial state is fixed front view with autoRotate disabled
    expect(tryOn.activeViewPreset()).toBe('front');
    expect(tryOn.autoRotate()).toBe(false);

    // 360° enables continuous rotation
    tryOn.setViewPreset('threeSixty');
    expect(tryOn.autoRotate()).toBe(true);
    expect(isFixedViewPreset('threeSixty')).toBe(false);

    const fixedPresets = [
      'front',
      'back',
      'left',
      'right',
      'shoeFront',
      'shoeBack',
      'shoeSide',
      'shoeTop',
      'shoeSole',
    ] as const;

    for (const preset of fixedPresets) {
      expect(isFixedViewPreset(preset)).toBe(true);
      tryOn.setViewPreset('threeSixty');
      expect(tryOn.autoRotate()).toBe(true);
      tryOn.setViewPreset(preset);
      expect(tryOn.activeViewPreset()).toBe(preset);
      expect(tryOn.autoRotate()).toBe(false);
    }

    // Footwear focus toggle stops spin cleanly
    tryOn.setViewPreset('threeSixty');
    expect(tryOn.autoRotate()).toBe(true);
    tryOn.setFootwearFocusMode(true);
    expect(tryOn.activeViewPreset()).toBe('shoeFront');
    expect(tryOn.autoRotate()).toBe(false);
  });

  it('should cover all 6 wearable slots across fashion, footwear, and eyewear while excluding non-wearable objects', () => {
    const tryOn = TestBed.inject(TryOnStore);
    const catalog = TestBed.inject(CatalogRepository);

    const slots = new Set(tryOn.wearables.map((w) => w.garmentSlot));
    expect(slots.has('outerwear')).toBe(true);
    expect(slots.has('top')).toBe(true);
    expect(slots.has('bottom')).toBe(true);
    expect(slots.has('dress')).toBe(true);
    expect(slots.has('footwear')).toBe(true);
    expect(slots.has('accessory')).toBe(true);

    // Every wearable has explicit illustrative representation and clean third-party attribution
    for (const w of tryOn.wearables) {
      expect(w.modelRepresentation).toBe('illustrative');
      expect(w.wearableModelUrl).toMatch(/^\/assets\/tryon\/garments\/.+\.glb$/);
      expect(w.lodWearableModelUrl).toMatch(/^\/assets\/tryon\/garments\/.+\.lod\.glb$/);
    }

    // Leather bags, jewelry, ceramics, and watches never expose wearableModelUrl
    const nonWearableCategories = new Set(['leather-goods', 'jewelry', 'ceramics', 'timepieces']);
    for (const product of catalog.getProducts()) {
      if (nonWearableCategories.has(product.categorySlug)) {
        expect(product.wearableModelUrl).toBeUndefined();
      }
    }
  });

  it('should compute body measurement size recommendations, avatar match, and bounded ease preview', () => {
    const tryOn = TestBed.inject(TryOnStore);

    expect(recommendApparelSize({ ...DEFAULT_BODY_MEASUREMENTS, chestCm: 84, waistCm: 66, hipCm: 90, fitPreference: 'regular' })).toBe('XS');
    expect(recommendApparelSize({ ...DEFAULT_BODY_MEASUREMENTS, chestCm: 108, waistCm: 94, hipCm: 112, fitPreference: 'regular' })).toBe('XL');
    expect(recommendApparelSize({ ...DEFAULT_BODY_MEASUREMENTS, chestCm: 95, waistCm: 79, hipCm: 99, fitPreference: 'relaxed' })).toBe('L');

    expect(recommendShoeSizeEu(24.0)).toBe('EU 38');
    expect(recommendShoeSizeEu(26.6)).toBe('EU 42');
    expect(recommendShoeSizeEu(27.0)).toBe('EU 43');
    expect(recommendShoeSizeEu(29.8)).toBe('EU 45');

    const closestTall = recommendClosestAvatar(tryOn.avatars, {
      ...DEFAULT_BODY_MEASUREMENTS,
      heightCm: 184,
      chestCm: 105,
      waistCm: 90,
    });
    expect(closestTall.heightCm).toBeGreaterThanOrEqual(179);

    const ease = computeMeasurementEaseDelta({
      ...DEFAULT_BODY_MEASUREMENTS,
      chestCm: 120,
      waistCm: 105,
      hipCm: 125,
      fitPreference: 'relaxed',
    });
    expect(ease.torsoEase).toBeLessThanOrEqual(0.05);
    expect(ease.torsoEase).toBeGreaterThanOrEqual(-0.04);
    expect(ease.hipEase).toBeLessThanOrEqual(0.05);
    expect(ease.prefEase).toBe(0.025);

    // Store updates measurements and applies recommended sizes across worn apparel & footwear
    tryOn.clearOutfit();
    tryOn.wearGarment('garment-shemma-overcoat', { size: 'S' });
    tryOn.wearGarment('garment-chelsea-boots', { size: 'EU 39' });
    tryOn.updateBodyMeasurements({ chestCm: 103, waistCm: 88, hipCm: 108, footLengthCm: 26.6 });
    const rec = tryOn.measurementRecommendation();
    expect(rec.apparelSize).toBe('L');
    expect(rec.shoeSizeEu).toBe('EU 42');

    tryOn.applyRecommendedSizesToOutfit();
    expect(tryOn.wornGarments().outerwear?.size).toBe('L');
    expect(tryOn.wornGarments().footwear?.size).toBe('EU 42');

    tryOn.resetBodyMeasurements();
    expect(tryOn.bodyMeasurements()).toEqual(DEFAULT_BODY_MEASUREMENTS);
  });

  it('should validate GLB 2.0 buffers for seller upload readiness and reject invalid or incomplete wearables', () => {
    const validator = TestBed.inject(GlbValidatorService);
    const displayBuf = buildTestGlbArrayBuffer();

    const validDisplay = validator.validateBuffer(displayBuf, { kind: 'display' });
    expect(validDisplay.valid).toBe(true);
    expect(validDisplay.metrics.hasPrimaryTintMaterial).toBe(true);
    expect(validDisplay.metrics.meshCount).toBe(2);
    expect(validDisplay.metrics.estimatedTriangles).toBe(2);

    // Display GLB submitted as a wearable must fail canonical rig & skin checks
    const invalidWearable = validator.validateBuffer(displayBuf, { kind: 'wearable' });
    expect(invalidWearable.valid).toBe(false);
    expect(invalidWearable.metrics.missingCanonicalBones.length).toBe(22);
    expect(invalidWearable.issues.some((i) => i.code === 'GLTF_MISSING_SKIN')).toBe(true);

    // Corrupt header rejected cleanly
    const badMagic = new Uint8Array(24).buffer;
    const badReport = validateGlbArrayBuffer(badMagic, { kind: 'display' });
    expect(badReport.valid).toBe(false);
    expect(badReport.issues.some((i) => i.code === 'GLB_INVALID_MAGIC')).toBe(true);

    // Oversized file budget rejected
    const oversized = validateGlbArrayBuffer(displayBuf, {
      kind: 'display',
      maxBytes: 64,
    });
    expect(oversized.valid).toBe(false);
    expect(oversized.issues.some((i) => i.code === 'GLB_SIZE_EXCEEDED')).toBe(true);

    // Synthetic rigged wearable with all 22 canonical bones passes wearable validation
    const boneNodes = CANONICAL_BONE_NAMES.map((name) => ({ name }));
    const meshNodeIndex = boneNodes.length;
    const wearableJson = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0, meshNodeIndex] }],
      nodes: [...boneNodes, { name: 'CoatSkinned', mesh: 0, skin: 0 }],
      skins: [{ joints: CANONICAL_BONE_NAMES.map((_, i) => i) }],
      materials: [{ name: 'primary_tint_wool' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 4 }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
      buffers: [{ byteLength: 36 }],
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(wearableJson));
    const jsonPadded = new Uint8Array(Math.ceil(jsonBytes.byteLength / 4) * 4);
    jsonPadded.fill(0x20);
    jsonPadded.set(jsonBytes);
    const binPadded = new Uint8Array(36);
    const totalLen = 12 + 8 + jsonPadded.byteLength + 8 + binPadded.byteLength;
    const riggedBuf = new ArrayBuffer(totalLen);
    const dv = new DataView(riggedBuf);
    dv.setUint32(0, 0x46546c67, true);
    dv.setUint32(4, 2, true);
    dv.setUint32(8, totalLen, true);
    dv.setUint32(12, jsonPadded.byteLength, true);
    dv.setUint32(16, 0x4e4f534a, true);
    new Uint8Array(riggedBuf, 20, jsonPadded.byteLength).set(jsonPadded);
    const binOff = 20 + jsonPadded.byteLength;
    dv.setUint32(binOff, binPadded.byteLength, true);
    dv.setUint32(binOff + 4, 0x004e4942, true);

    const validWearable = validator.validateBuffer(riggedBuf, { kind: 'wearable' });
    expect(validWearable.valid).toBe(true);
    expect(validWearable.metrics.skinCount).toBe(1);
    expect(validWearable.metrics.missingCanonicalBones.length).toBe(0);
    expect(SELLER_ASSET_UPLOAD_SPEC.requiredWearableBones.length).toBe(22);
  });

  it('should recommend appropriate graphics quality profiles across mobile, low-memory, software GL, and desktop GPUs', () => {
    expect(
      recommendQualityProfile({
        isMobileViewport: false,
        isTouchMobileUa: false,
        deviceMemoryGb: 16,
        hardwareConcurrency: 12,
        devicePixelRatio: 2,
        saveData: false,
        isSoftwareGl: true,
      }),
    ).toBe('lite');

    expect(
      recommendQualityProfile({
        isMobileViewport: true,
        isTouchMobileUa: true,
        deviceMemoryGb: 3,
        hardwareConcurrency: 4,
        devicePixelRatio: 3,
        saveData: false,
        isSoftwareGl: false,
      }),
    ).toBe('lite');

    expect(
      recommendQualityProfile({
        isMobileViewport: false,
        isTouchMobileUa: false,
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        devicePixelRatio: 1,
        saveData: true,
        isSoftwareGl: false,
      }),
    ).toBe('lite');

    expect(
      recommendQualityProfile({
        isMobileViewport: true,
        isTouchMobileUa: true,
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        devicePixelRatio: 3,
        saveData: false,
        isSoftwareGl: false,
      }),
    ).toBe('balanced');

    expect(
      recommendQualityProfile({
        isMobileViewport: false,
        isTouchMobileUa: false,
        deviceMemoryGb: 16,
        hardwareConcurrency: 12,
        devicePixelRatio: 2,
        saveData: false,
        isSoftwareGl: false,
      }),
    ).toBe('high');
  });

  it('should separate marketplace API gateways, clamp cart quantities to variant stock, and mark simulated orders explicitly', () => {
    const catalogApi = TestBed.inject(CATALOG_API);
    const inventoryApi = TestBed.inject(INVENTORY_API);
    const orderApi = TestBed.inject(ORDER_API);
    const cart = TestBed.inject(CartStore);
    const catalog = TestBed.inject(CatalogRepository);

    expect(catalogApi.getProducts().length).toBeGreaterThan(0);
    expect(orderApi.isSimulated).toBe(true);

    const product = catalog.getProducts()[0];
    const variant = product.variants[0];
    const stock = inventoryApi.getVariantStock(product, variant.id);
    expect(stock.inStock).toBe(true);
    expect(stock.availableQuantity).toBeGreaterThan(0);

    // Adding more than available stock clamps cleanly and surfaces a stockNotice
    cart.clearCart();
    cart.addItem(product.id, variant.id, product.sizes[0] ?? 'M', 99);
    expect(cart.totalCount()).toBeLessThanOrEqual(stock.availableQuantity);
    expect(cart.stockNotice()).toBeTruthy();

    // Placing a simulated order marks it unambiguously as non-payment
    const order = cart.placeMockOrder({
      fullName: 'Selamawit Bekele',
      email: 'selam@example.com',
      city: 'Addis Ababa',
      address: 'Bole Medhanialem 14',
    });
    expect(order).not.toBeNull();
    expect(order!.isSimulated).toBe(true);
    expect(order!.paymentStatus).toBe('simulated_no_charge');
    expect(order!.orderNumber).toMatch(/^GBY-\d{4}$/);
    expect(cart.orderHistory().length).toBeGreaterThanOrEqual(1);
  });

  it('should maintain 100% English/Amharic translation key parity and configurable currency rates', () => {
    const prefs = TestBed.inject(PreferencesService);

    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const amKeys = Object.keys(TRANSLATIONS.am).sort();
    expect(amKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(TRANSLATIONS.en[key].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.am[key].trim().length).toBeGreaterThan(0);
    }

    prefs.setLocale('am');
    expect(prefs.t('simulatedCheckoutTitle')).toBe(TRANSLATIONS.am['simulatedCheckoutTitle']);
    prefs.setLocale('en');

    // Configurable runtime ETB conversion rate updates formatting deterministically
    prefs.setCurrencyRate('ETB', 150);
    expect(prefs.formatPrice(100, 'ETB')).toBe('ETB 15,000');
    prefs.setCurrencyRate('ETB', 128);
  });

  it('should track AssetLoader cached byte footprint and synchronize Product3dViewer fullscreen state with document events', async () => {
    const loader = TestBed.inject(AssetLoader);
    loader.clearCache();

    const glbBuf = buildTestGlbArrayBuffer();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(glbBuf.slice(0), {
          status: 200,
          headers: { 'Content-Type': 'model/gltf-binary' },
        }),
    );

    const inst = await loader.acquireModel('/assets/models/test-bytes.glb');
    expect(loader.getCacheStats().totalCachedBytes).toBe(glbBuf.byteLength);
    inst.release();
    loader.clearCache();
    expect(loader.getCacheStats().totalCachedBytes).toBe(0);
    fetchSpy.mockRestore();

    // Product3dViewer fullscreen state sync on browser fullscreenchange event
    const catalog = TestBed.inject(CatalogRepository);
    const fixture = TestBed.createComponent(Product3dViewer);
    fixture.componentRef.setInput('product', catalog.getProducts()[0]);
    fixture.componentRef.setInput('tintHex', '#D8CFC2');
    fixture.detectChanges();

    const viewer = fixture.componentInstance as unknown as {
      isFullscreen: () => boolean;
      viewerShell: () => { nativeElement: HTMLElement } | undefined;
    };
    expect(viewer.isFullscreen()).toBe(false);

    const shellEl = viewer.viewerShell()?.nativeElement;
    expect(shellEl).toBeTruthy();

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => shellEl,
    });
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(viewer.isFullscreen()).toBe(true);

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => null,
    });
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(viewer.isFullscreen()).toBe(false);

    fixture.destroy();
  });

  it('should compute anatomical base-body coverage masks, body proportion multipliers, and zone-by-zone fit assessment', () => {
    // 1. Empty outfit yields zero base-body tucking
    const emptyMask = computeAvatarCoverageMask(new Set<GarmentSlot>());
    expect(emptyMask.tuckTorsoMeters).toBe(0);
    expect(emptyMask.tuckArmMeters).toBe(0);
    expect(emptyMask.tuckLegMeters).toBe(0);
    expect(emptyMask.tuckFootMeters).toBe(0);

    // 2. Layered outerwear + top + bottom + boots activates full anatomical coverage with higher boot collar
    const layeredMask = computeAvatarCoverageMask(
      new Set<GarmentSlot>(['outerwear', 'top', 'bottom', 'footwear']),
      new Set(['garment-shemma-overcoat', 'garment-chelsea-boots']),
    );
    expect(layeredMask.tuckTorsoMeters).toBeGreaterThan(0.015);
    expect(layeredMask.tuckArmMeters).toBeGreaterThan(0.015);
    expect(layeredMask.tuckLegMeters).toBeGreaterThan(0.015);
    expect(layeredMask.tuckFootMeters).toBeGreaterThan(0.02);
    expect(layeredMask.footMaxY).toBeGreaterThan(0.18);

    // 3. Low sneakers keep foot tuck below the ankle
    const sneakerMask = computeAvatarCoverageMask(
      new Set<GarmentSlot>(['footwear']),
      new Set(['garment-court-sneakers']),
    );
    expect(sneakerMask.footMaxY).toBeLessThan(0.15);

    // 4. Body proportion multipliers stay cleanly bounded across extremes
    const tallBroad = computeBodyProportionMultipliers(
      { ...DEFAULT_BODY_MEASUREMENTS, heightCm: 205, chestCm: 130, waistCm: 118, hipCm: 136, footLengthCm: 31 },
      174,
    );
    expect(tallBroad.heightScale).toBeLessThanOrEqual(1.09);
    expect(tallBroad.torsoScaleXZ).toBeLessThanOrEqual(1.12);
    expect(tallBroad.hipScaleXZ).toBeLessThanOrEqual(1.12);

    // 5. Zone fit assessment classifies snug vs ideal vs relaxed accurately and updates via TryOnStore
    const snugAssessment = computeZoneFitAssessment(
      { ...DEFAULT_BODY_MEASUREMENTS, chestCm: 108, waistCm: 92, hipCm: 112, footLengthCm: 27.5 },
      'S',
      'EU 39',
    );
    expect(snugAssessment.zones.find((z) => z.zone === 'chest')?.status).toBe('snug');
    expect(snugAssessment.zones.find((z) => z.zone === 'footwear')?.status).toBe('snug');

    const tryOn = TestBed.inject(TryOnStore);
    tryOn.setPoseMode('walk');
    expect(tryOn.activePose()).toBe('walk');
    tryOn.setPoseMode('neutral');
    expect(tryOn.activePose()).toBe('neutral');
    expect(tryOn.zoneFitAssessment().zones.length).toBe(4);
    tryOn.setPoseMode('editorial');
  });

  it('should build all four studio pose clips and calibrate multi-layer clearance, segment lengths, and sleeve lift', () => {
    const buildFullRig = (torsoHeight: number, armLen: number) => {
      const root = new THREE.Group();
      const hips = new THREE.Bone();
      hips.name = 'Hips';
      hips.position.set(0, 0.96, 0);
      const spine1 = new THREE.Bone();
      spine1.name = 'Spine1';
      spine1.position.set(0, torsoHeight * 0.5, 0);
      const spine2 = new THREE.Bone();
      spine2.name = 'Spine2';
      spine2.position.set(0, torsoHeight * 0.5, 0);
      const head = new THREE.Bone();
      head.name = 'Head';
      head.position.set(0, 0.28, 0);
      const lShoulder = new THREE.Bone();
      lShoulder.name = 'LeftShoulder';
      lShoulder.position.set(0.08, 0.04, 0);
      const lArm = new THREE.Bone();
      lArm.name = 'LeftArm';
      lArm.position.set(0.09, 0, 0);
      const lForeArm = new THREE.Bone();
      lForeArm.name = 'LeftForeArm';
      lForeArm.position.set(armLen, 0, 0);
      const rShoulder = new THREE.Bone();
      rShoulder.name = 'RightShoulder';
      rShoulder.position.set(-0.08, 0.04, 0);
      const rArm = new THREE.Bone();
      rArm.name = 'RightArm';
      rArm.position.set(-0.09, 0, 0);
      const rForeArm = new THREE.Bone();
      rForeArm.name = 'RightForeArm';
      rForeArm.position.set(-armLen, 0, 0);
      const lUpLeg = new THREE.Bone();
      lUpLeg.name = 'LeftUpLeg';
      lUpLeg.position.set(0.09, -0.04, 0);
      const lLeg = new THREE.Bone();
      lLeg.name = 'LeftLeg';
      lLeg.position.set(0, -0.44, 0);
      const lFoot = new THREE.Bone();
      lFoot.name = 'LeftFoot';
      lFoot.position.set(0, -0.44, 0);
      const rUpLeg = new THREE.Bone();
      rUpLeg.name = 'RightUpLeg';
      rUpLeg.position.set(-0.09, -0.04, 0);
      const rLeg = new THREE.Bone();
      rLeg.name = 'RightLeg';
      rLeg.position.set(0, -0.44, 0);
      const rFoot = new THREE.Bone();
      rFoot.name = 'RightFoot';
      rFoot.position.set(0, -0.44, 0);

      hips.add(spine1, lUpLeg, rUpLeg);
      spine1.add(spine2);
      spine2.add(head, lShoulder, rShoulder);
      lShoulder.add(lArm);
      lArm.add(lForeArm);
      rShoulder.add(rArm);
      rArm.add(rForeArm);
      lUpLeg.add(lLeg);
      lLeg.add(lFoot);
      rUpLeg.add(rLeg);
      rLeg.add(rFoot);
      root.add(hips);
      root.updateMatrixWorld(true);

      const skel = new THREE.Skeleton([
        hips,
        spine1,
        spine2,
        head,
        lShoulder,
        lArm,
        lForeArm,
        rShoulder,
        rArm,
        rForeArm,
        lUpLeg,
        lLeg,
        lFoot,
        rUpLeg,
        rLeg,
        rFoot,
      ]);
      skel.calculateInverses();
      const restPose = captureAvatarRestPose(root, skel);
      return { root, skel, restPose };
    };

    const shortRig = buildFullRig(0.36, 0.26);
    const tallRig = buildFullRig(0.42, 0.3);

    // 1. All 4 pose clips build cleanly with distinct names and valid tracks
    for (const mode of ['editorial', 'walk', 'turn', 'neutral'] as const) {
      const clip = buildValidPoseClip(shortRig.restPose, mode);
      expect(clip).not.toBeNull();
      expect(clip!.duration).toBeGreaterThan(0);
      expect(clip!.tracks.length).toBeGreaterThanOrEqual(8);
    }
    const walkClip = buildValidPoseClip(shortRig.restPose, 'walk')!;
    expect(walkClip.tracks.some((t) => t.name === 'LeftUpLeg.quaternion')).toBe(true);
    expect(walkClip.tracks.some((t) => t.name === 'RightUpLeg.quaternion')).toBe(true);

    // 2. Fit profiles map overcoat double-sided lining, cloth sway, and zero runtime sleeve bend (GLB is pre-aligned to T-pose)
    const coatProfile = resolveGarmentFitProfile({
      id: 'garment-shemma-overcoat',
      wearableModelUrl: '/assets/tryon/garments/wearable-shemma-overcoat.glb',
      garmentSlot: 'outerwear',
    });
    expect(coatProfile.sleeveLiftCorrectionRad).toBe(0);
    expect(coatProfile.doubleSided).toBe(true);
    expect(coatProfile.clothMaxSwayM).toBeGreaterThan(0.015);

    // 3. Multi-layer outerwear-over-top clearance expands chest & sleeve radius outward compared to solo outerwear
    const gRoot = new THREE.Group();
    const gHips = new THREE.Bone();
    gHips.name = 'Hips';
    gHips.position.set(0, 0.96, 0);
    const gSpine2 = new THREE.Bone();
    gSpine2.name = 'Spine2';
    gSpine2.position.set(0, 0.36, 0);
    const gLArm = new THREE.Bone();
    gLArm.name = 'LeftArm';
    gLArm.position.set(0.17, 0.04, 0);
    const gLForeArm = new THREE.Bone();
    gLForeArm.name = 'LeftForeArm';
    gLForeArm.position.set(0.26, 0, 0);
    gHips.add(gSpine2);
    gSpine2.add(gLArm);
    gLArm.add(gLForeArm);
    gRoot.add(gHips);
    gRoot.updateMatrixWorld(true);

    const gSkel = new THREE.Skeleton([gHips, gSpine2, gLArm, gLForeArm]);
    gSkel.calculateInverses();
    const gGeo = new THREE.BufferGeometry();
    // Vertex 0: front chest (+0.14m in Z from Spine2); Vertex 1: left sleeve midpoint (+0.13m out from LeftArm)
    gGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 1.32, 0.14, 0.3, 1.36, 0], 3),
    );
    gGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([1, 0, 0, 0, 2, 0, 0, 0], 4));
    gGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0], 4));
    const gMesh = new THREE.SkinnedMesh(gGeo, new THREE.MeshStandardMaterial());
    gMesh.bind(gSkel);
    gRoot.add(gMesh);

    const evalBoundVertex = (boneIndex: number, v: THREE.Vector3) => {
      const m = shortRig.restPose.boneMatrices
        .get(gMesh.skeleton.bones[boneIndex].name)!
        .clone()
        .multiply(gMesh.skeleton.boneInverses[boneIndex]);
      return v.clone().applyMatrix4(m);
    };

    const chestVert = new THREE.Vector3(0, 1.32, 0.14);
    const sleeveVert = new THREE.Vector3(0.3, 1.36, 0);

    // Solo outerwear
    bindGarmentToAvatarSkeleton(gRoot, shortRig.skel, shortRig.restPose, {
      garmentSlot: 'outerwear',
      activeSlots: new Set<GarmentSlot>(['outerwear']),
      sleeveLiftCorrectionRad: 0,
    });
    const soloChest = evalBoundVertex(1, chestVert);
    const flatSleeve = evalBoundVertex(2, sleeveVert);

    // Layered outerwear over top + sleeve lift correction
    bindGarmentToAvatarSkeleton(gRoot, shortRig.skel, shortRig.restPose, {
      garmentSlot: 'outerwear',
      activeSlots: new Set<GarmentSlot>(['outerwear', 'top']),
      sleeveLiftCorrectionRad: 0.34,
    });
    const layeredChest = evalBoundVertex(1, chestVert);
    const liftedSleeve = evalBoundVertex(2, sleeveVert);

    expect(layeredChest.z).toBeGreaterThan(soloChest.z + 0.008);
    expect(liftedSleeve.y).toBeGreaterThan(flatSleeve.y + 0.03);

    // Segment-length scaling lengthens torso cleanly on taller avatar
    bindGarmentToAvatarSkeleton(gRoot, tallRig.skel, tallRig.restPose, {
      garmentSlot: 'outerwear',
      activeSlots: new Set<GarmentSlot>(['outerwear']),
    });
    const tallChestMat = tallRig.restPose.boneMatrices
      .get('Spine2')!
      .clone()
      .multiply(gMesh.skeleton.boneInverses[1]);
    const tallUpper = new THREE.Vector3(0, 1.42, 0).applyMatrix4(tallChestMat);
    const tallLower = new THREE.Vector3(0, 1.22, 0).applyMatrix4(tallChestMat);
    expect(tallUpper.y - tallLower.y).toBeGreaterThan(0.215);

    gGeo.dispose();
    (gMesh.material as THREE.Material).dispose();
    gMesh.skeleton.dispose();
    shortRig.skel.dispose();
    tallRig.skel.dispose();
  });
});
