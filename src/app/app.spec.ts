import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import * as THREE from 'three';
import { App } from './app';
import { routes } from './app.routes';
import { ModelPhotoGallery } from './components/model-photo-gallery';
import { Product3dViewer } from './components/product-3d-viewer';
import { SELLER_ASSET_UPLOAD_SPEC } from './models/asset-management';
import { ProductModelPhotoSet } from './models/marketplace';
import {
  CANONICAL_BONE_NAMES,
  formatShoeSizeLabel,
  getAvailablePhotoAngles,
  getPhotoViewForAngle,
  resolveModelPhotoSet,
  resolveProductSizeChart,
} from './models/try-on';
import { AssetLoader, buildVersionedAssetUrl } from './services/asset-loader';
import { Card3dPreviewPool } from './services/card-3d-preview-pool';
import { CartStore } from './services/cart-store';
import { CatalogRepository } from './services/catalog';
import { GlbValidatorService, validateGlbArrayBuffer } from './services/glb-validator';
import { CATALOG_API, INVENTORY_API, ORDER_API } from './services/marketplace-api';
import { ModelPhotoCatalogService } from './services/model-photo-catalog';
import { PreferencesService, TRANSLATIONS } from './services/preferences';
import { ShowroomStore } from './services/showroom-store';
import { TryOnStore } from './services/tryon-store';
import { UserActivityStore } from './services/user-activity';
import { buildProductDisplayRig } from './showroom/three/product-displays';
import { recommendQualityProfile, resolveQualitySettings } from './showroom/three/render-quality';
import { sharedRenderResourceCache } from './showroom/three/resource-cache';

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
    expect(instA.skeletons[0].bones.map((b) => b.name)).toContain('LeftFoot');
    expect(instA.skeletons[0].bones.map((b) => b.name)).toContain('RightFoot');

    // Releasing disposes cloned skeleton & materials without errors
    const skelDisposeSpy = vi.spyOn(instA.skeletons[0], 'dispose');
    instA.release();
    instB.release();
    expect(skelDisposeSpy).toHaveBeenCalledTimes(1);
    loader.clearCache();
  });

  it('should enforce Model View Studio slot exclusivity, variant/size sync, footwear conversions, deep links, saved looks, and zero-canvas rendering', async () => {
    const tryOn = TestBed.inject(TryOnStore);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const router = TestBed.inject(Router);

    // 1. Studio catalog covers apparel, footwear, and eyewear while excluding non-apparel display objects
    expect(tryOn.wearables.length).toBeGreaterThanOrEqual(8);
    expect(CANONICAL_BONE_NAMES.length).toBe(22);

    const tote = catalog.getProductById('prod-saddle-tote');
    const coat = catalog.getProductById('prod-shemma-coat');
    expect(tote?.displayModelUrl).toBeTruthy();
    expect(tryOn.isProductWearable('prod-saddle-tote')).toBe(false);
    expect(coat?.displayModelUrl).toBeTruthy();
    expect(tryOn.isProductWearable('prod-shemma-coat')).toBe(true);

    // 2. Dress vs Top/Bottom exclusivity & removal
    tryOn.clearOutfit();
    expect(tryOn.wornCount()).toBe(0);

    expect(tryOn.wearGarment('garment-linen-tunic-shirt', { size: 'L' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-pleated-trousers', { size: 'M' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-chelsea-boots', { size: 'EU 42', shoeWidth: 'wide' }).ok).toBe(true);
    expect(tryOn.wornCount()).toBe(3);

    // Selecting a dress replaces top & bottom while keeping footwear
    expect(tryOn.wearGarment('garment-habesha-midi-dress').ok).toBe(true);
    expect(tryOn.wornGarments().dress?.garmentId).toBe('garment-habesha-midi-dress');
    expect(tryOn.wornGarments().top).toBeUndefined();
    expect(tryOn.wornGarments().bottom).toBeUndefined();
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-chelsea-boots');

    // 3. Variant & size changes synchronize active selection and equipped outfit slot
    const coatProduct = catalog.getProductById('prod-shemma-coat')!;
    const secondCoatVariant = coatProduct.variants[1];
    expect(secondCoatVariant).toBeTruthy();
    tryOn.wearGarment('garment-shemma-overcoat');
    tryOn.selectVariantForGarment('garment-shemma-overcoat', secondCoatVariant.id);
    tryOn.selectSizeForGarment('garment-shemma-overcoat', 'L');
    expect(tryOn.activeVariant()?.id).toBe(secondCoatVariant.id);
    expect(tryOn.activeSize()).toBe('L');
    expect(tryOn.wornGarments().outerwear?.variantId).toBe(secondCoatVariant.id);
    expect(tryOn.wornGarments().outerwear?.size).toBe('L');

    // 4. Footwear EU / UK / US conversion & width updates
    expect(formatShoeSizeLabel('EU 41', 'EU')).toBe('EU 41');
    expect(formatShoeSizeLabel('EU 41', 'UK')).toBe('UK 7');
    expect(formatShoeSizeLabel('EU 41', 'US')).toBe('US 8');
    tryOn.setShoeSizeSystem('US');
    tryOn.setSlotWidth('footwear', 'narrow');
    expect(tryOn.wornGarments().footwear?.shoeWidth).toBe('narrow');

    // 5. Deep-linking studio-supported vs non-apparel slugs
    const bootLink = tryOn.openWithProductSlug('entoto-burnished-chelsea-boot');
    expect(bootLink.matched).toBe(true);
    expect(bootLink.isWearable).toBe(true);
    expect(tryOn.activeGarmentId()).toBe('garment-chelsea-boots');
    expect(tryOn.activeAngle()).toBe('front');

    const toteLink = tryOn.openWithProductSlug('lalibela-architectural-tote');
    expect(toteLink.matched).toBe(true);
    expect(toteLink.isWearable).toBe(false);

    // 6. Save Look locally, restore, & Add Entire Outfit to multi-vendor Cart
    const saved = tryOn.saveCurrentLook('Addis Gala');
    expect(saved).not.toBeNull();
    expect(window.localStorage.getItem('gebeya3d_saved_looks_v1')).toContain('Addis Gala');

    const expectedCount = tryOn.wornCount();
    tryOn.clearOutfit();
    expect(tryOn.wornCount()).toBe(0);
    expect(tryOn.applySavedLook(saved!.id)).toBe(true);
    expect(tryOn.wornCount()).toBe(expectedCount);

    cart.clearCart();
    const addedCount = tryOn.addEntireOutfitToCart();
    expect(addedCount).toBe(tryOn.wornCount());
    expect(cart.totalCount()).toBe(addedCount);

    // 7. Route navigation to /try-on renders Model View Studio with ZERO <canvas> elements
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(await router.navigateByUrl('/try-on')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/try-on');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('canvas').length).toBe(0);
    expect(host.querySelector('[data-testid="model-photo-gallery"]')).not.toBeNull();
    fixture.destroy();
  });

  it('should support versioned asset URLs, real AbortController download cancellation, and USD/ETB + EN/AM preferences', async () => {
    const loader = TestBed.inject(AssetLoader);
    const prefs = TestBed.inject(PreferencesService);

    // Versioned cache URLs
    expect(buildVersionedAssetUrl('/assets/models/shemma-overcoat.glb')).toMatch(/\?v=2026\.\d+/);
    expect(buildVersionedAssetUrl('/assets/models/test.glb?foo=1')).toMatch(/&v=2026\.\d+/);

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
    expect(prefs.t('tryOnStudio')).toBe('Model View');
    expect(prefs.t('assetCredits')).toBe('3D Asset Credits');
    expect(prefs.t('illustrativePreviewNotice')).toBe(
      'Illustrative 3D preview – actual product may differ.',
    );
    prefs.toggleLocale();
    expect(prefs.locale()).toBe('am');
    expect(prefs.t('tryOnStudio')).toBe('የሞዴል እይታ');
    expect(prefs.t('assetCredits')).toBe('የ3D ንብረት ምስጋናዎች');
  });

  it('should enforce strict product, variant, and photoSetId matching for model photography and resolve product size charts', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const modelPhotos = TestBed.inject(ModelPhotoCatalogService);
    const coat = catalog.getProductById('prod-shemma-coat')!;
    const boot = catalog.getProductById('prod-chelsea-boot')!;
    const coatVariantA = coat.variants[0];
    const coatVariantB = coat.variants[1];

    const validSetA: ProductModelPhotoSet = {
      photoSetId: 'SET-SHEMMA-01',
      productId: coat.id,
      variantId: coatVariantA.id,
      modelHeightCm: 179,
      modelWearingSize: 'M',
      front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Coat front view' },
      back: { url: '/assets/products/shemma-overcoat.jpg#back', alt: 'Coat back view' },
      detail: { url: '/assets/products/shemma-overcoat.jpg#detail', alt: 'Coat weave detail' },
    };

    // Exact match returns the set and its verified angles
    const resolvedA = resolveModelPhotoSet(coat, coatVariantA.id, [validSetA]);
    expect(resolvedA?.photoSetId).toBe('SET-SHEMMA-01');
    expect(getAvailablePhotoAngles(resolvedA)).toEqual(['front', 'back', 'detail']);
    expect(getPhotoViewForAngle(resolvedA, 'back')?.url).toBe('/assets/products/shemma-overcoat.jpg#back');
    expect(getPhotoViewForAngle(resolvedA, 'side')).toBeNull();

    // Different variant MUST return null (never substitute another colorway's model photo)
    expect(resolveModelPhotoSet(coat, coatVariantB.id, [validSetA])).toBeNull();
    // Different product MUST return null
    expect(resolveModelPhotoSet(boot, coatVariantA.id, [validSetA])).toBeNull();

    // Set missing photoSetId or front URL is rejected cleanly
    const malformedSet = { ...validSetA, photoSetId: '' };
    expect(resolveModelPhotoSet(coat, coatVariantA.id, [malformedSet])).toBeNull();

    // Service hydration & resolution
    modelPhotos.setExternalPhotoSets([validSetA]);
    expect(modelPhotos.resolvePhotoSet(coat, coatVariantA.id)?.photoSetId).toBe('SET-SHEMMA-01');
    expect(modelPhotos.resolvePhotoSet(coat, coatVariantB.id)).toBeNull();
    modelPhotos.setExternalPhotoSets([]);

    // Reference size chart resolution for apparel vs footwear vs eyewear
    const coatChart = resolveProductSizeChart(coat, 'outerwear');
    expect(coatChart?.rows.length).toBeGreaterThanOrEqual(5);
    const bootChart = resolveProductSizeChart(boot, 'footwear');
    expect(bootChart?.columns.map((c) => c.key)).toContain('footLengthCm');
    expect(resolveProductSizeChart(coat, 'accessory')).toBeNull();
  });

  it('should render 3D previews and Model View actions on Fashion & Footwear category pages and deep-link into Model View Studio', async () => {
    const router = TestBed.inject(Router);
    const tryOn = TestBed.inject(TryOnStore);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    // 1. Footwear category renders live 3D preview cards and Model View CTAs
    expect(await router.navigateByUrl('/categories/footwear')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const previewHosts = host.querySelectorAll('app-product-card-3d-preview');
    expect(previewHosts.length).toBeGreaterThan(0);

    const tryOnLinks = Array.from(host.querySelectorAll('a[href*="/try-on/"]'));
    expect(tryOnLinks.length).toBeGreaterThanOrEqual(2);
    expect(host.textContent).toContain('Model View');
    expect(host.textContent).toContain('Model View Studio');

    // 2. Fashion & Leather Goods categories also preserve live 3D preview cards
    expect(await router.navigateByUrl('/categories/fashion')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.querySelectorAll('app-product-card-3d-preview').length).toBeGreaterThan(0);

    expect(await router.navigateByUrl('/categories/leather-goods')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.querySelectorAll('app-product-card-3d-preview').length).toBeGreaterThan(0);

    // 3. Navigating from a footwear card into /try-on/alabaster-court-sneaker focuses and equips the sneaker in 2D Model View Studio
    tryOn.clearOutfit();
    expect(await router.navigateByUrl('/try-on/alabaster-court-sneaker')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/try-on/alabaster-court-sneaker');
    expect(tryOn.activeGarmentId()).toBe('garment-court-sneakers');
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-court-sneakers');
    expect(host.querySelectorAll('canvas').length).toBe(0);

    fixture.destroy();
  });

  it('should render ModelPhotoGallery fallback notice when model photos are unavailable, switch Front/Back when supplied, zoom, and recover on image error', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const coat = catalog.getProductById('prod-shemma-coat')!;
    const variant = coat.variants[0];

    const fixture = TestBed.createComponent(ModelPhotoGallery);
    fixture.componentRef.setInput('product', coat);
    fixture.componentRef.setInput('variant', variant);
    fixture.componentRef.setInput('selectedSize', 'M');
    fixture.componentRef.setInput('photoSet', null);
    fixture.componentRef.setInput('activeAngle', 'front');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    // 1. Missing model photography shows ordinary product image + clear unavailable notice, and disables Back button
    const img = host.querySelector<HTMLImageElement>('[data-testid="active-model-image"]');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe(coat.imageUrl);
    expect(img!.getAttribute('data-photo-source')).toBe('product-fallback');
    expect(host.querySelector('[data-testid="model-photo-unavailable-notice"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="model-height-info"]')).toBeNull();
    const backBtn = host.querySelector<HTMLButtonElement>('[data-testid="angle-back-btn"]');
    expect(backBtn?.disabled).toBe(true);

    // 2. Providing a verified same-set model photo set enables Back switching and renders model metadata
    const verifiedSet: ProductModelPhotoSet = {
      photoSetId: 'SET-COAT-TEST-01',
      productId: coat.id,
      variantId: variant.id,
      modelHeightCm: 180,
      modelWearingSize: 'M',
      front: { url: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', alt: 'Coat front' },
      back: { url: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" id="back"/>', alt: 'Coat back' },
    };
    fixture.componentRef.setInput('photoSet', verifiedSet);
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="model-photo-unavailable-notice"]')).toBeNull();
    expect(host.querySelector('[data-testid="model-height-info"]')?.textContent).toContain('180 cm');
    expect(host.querySelector('[data-testid="model-wearing-size-info"]')?.textContent).toContain('M');
    expect(backBtn?.disabled).toBe(false);

    const emittedAngles: string[] = [];
    fixture.componentInstance.angleChange.subscribe((a) => emittedAngles.push(a));
    backBtn?.click();
    expect(emittedAngles).toEqual(['back']);

    fixture.componentRef.setInput('activeAngle', 'back');
    fixture.detectChanges();
    const backImg = host.querySelector<HTMLImageElement>('[data-testid="active-model-image"]');
    expect(backImg?.getAttribute('data-photo-angle')).toBe('back');
    expect(backImg?.getAttribute('alt')).toBe('Coat back');

    // 3. Zoom controls scale up and reset cleanly
    const zoomInBtn = host.querySelector<HTMLButtonElement>('[data-testid="zoom-in-btn"]');
    zoomInBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('175%');
    const resetBtn = host.querySelector<HTMLButtonElement>('[data-testid="zoom-reset-btn"]');
    resetBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('100%');

    // 4. Image load error renders clear error state with working retry button
    backImg?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="photo-error-state"]')).not.toBeNull();
    const retryBtn = host.querySelector<HTMLButtonElement>('[data-testid="photo-retry-btn"]');
    expect(retryBtn).not.toBeNull();
    retryBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="photo-error-state"]')).toBeNull();

    fixture.destroy();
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

  it('should cover all 6 studio slots across fashion, footwear, and eyewear while excluding non-apparel objects and resetting photo angle on product/variant switch', () => {
    const tryOn = TestBed.inject(TryOnStore);
    const catalog = TestBed.inject(CatalogRepository);
    const modelPhotos = TestBed.inject(ModelPhotoCatalogService);

    const slots = new Set(tryOn.wearables.map((w) => w.garmentSlot));
    expect(slots.has('outerwear')).toBe(true);
    expect(slots.has('top')).toBe(true);
    expect(slots.has('bottom')).toBe(true);
    expect(slots.has('dress')).toBe(true);
    expect(slots.has('footwear')).toBe(true);
    expect(slots.has('accessory')).toBe(true);

    // Non-apparel categories are never included in the Model View Studio catalog
    const nonStudioCategories = new Set(['leather-goods', 'fine-jewelry', 'home-objects']);
    for (const product of catalog.getProducts()) {
      if (nonStudioCategories.has(product.categorySlug)) {
        expect(tryOn.isProductWearable(product.id)).toBe(false);
      }
    }

    // Switching active variant or active garment always resets angle cleanly back to Front
    const coat = catalog.getProductById('prod-shemma-coat')!;
    modelPhotos.setExternalPhotoSets([
      {
        photoSetId: 'SET-RESET-TEST',
        productId: coat.id,
        variantId: coat.variants[0].id,
        front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Front' },
        back: { url: '/assets/products/shemma-overcoat.jpg#back', alt: 'Back' },
      },
    ]);

    tryOn.focusGarment('garment-shemma-overcoat');
    tryOn.selectVariantForGarment('garment-shemma-overcoat', coat.variants[0].id);
    tryOn.setActiveAngle('back');
    expect(tryOn.activeAngle()).toBe('back');

    // Switching variant resets angle to 'front' and no longer exposes variant 0's back angle
    tryOn.selectVariantForGarment('garment-shemma-overcoat', coat.variants[1].id);
    expect(tryOn.activeAngle()).toBe('front');
    expect(tryOn.activePhotoSet()).toBeNull();

    // Switching back to variant 0, selecting back, then switching garment resets to 'front'
    tryOn.selectVariantForGarment('garment-shemma-overcoat', coat.variants[0].id);
    tryOn.setActiveAngle('back');
    expect(tryOn.activeAngle()).toBe('back');
    tryOn.focusGarment('garment-chelsea-boots');
    expect(tryOn.activeAngle()).toBe('front');

    modelPhotos.setExternalPhotoSets([]);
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

  it('should load and validate manifest entries cleanly in ModelPhotoCatalogService without failing on unavailable manifest', async () => {
    const service = TestBed.inject(ModelPhotoCatalogService);
    const catalog = TestBed.inject(CatalogRepository);
    const coat = catalog.getProductById('prod-shemma-coat')!;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          schemaVersion: '1.0.0',
          sets: [
            {
              photoSetId: 'SET-MANIFEST-01',
              productId: coat.id,
              variantId: coat.variants[0].id,
              modelHeightCm: 177,
              modelWearingSize: 'S',
              front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Manifest front' },
              back: { url: '/assets/products/shemma-overcoat.jpg#back', alt: 'Manifest back' },
            },
            // Malformed entry missing front URL should be filtered out silently
            { photoSetId: 'BAD-SET', productId: coat.id, variantId: coat.variants[1].id },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await service.reloadManifest();
    expect(service.manifestSets().length).toBe(1);
    expect(service.resolvePhotoSet(coat, coat.variants[0].id)?.photoSetId).toBe('SET-MANIFEST-01');
    expect(service.loadError()).toBeNull();

    // Non-OK manifest response clears sets and records loadError cleanly without throwing
    fetchSpy.mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
    await service.reloadManifest();
    expect(service.manifestSets().length).toBe(0);
    expect(service.loadError()).toContain('HTTP 404');

    fetchSpy.mockRestore();
  });
});
