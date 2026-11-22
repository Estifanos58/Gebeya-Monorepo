import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import * as THREE from 'three';
import { App } from './app';
import { routes } from './app.routes';
import { AssetLoader } from './services/asset-loader';
import { CartStore } from './services/cart-store';
import { CatalogRepository } from './services/catalog';
import { ShowroomStore } from './services/showroom-store';
import { UserActivityStore } from './services/user-activity';
import { buildProductDisplayRig } from './showroom/three/product-displays';
import { sharedRenderResourceCache } from './showroom/three/resource-cache';
import { resolveQualitySettings } from './showroom/three/showroom-engine';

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

  it('should index 52+ vendors, 6 categories, 12 unique GLB URLs, and grouped search suggestions', () => {
    const catalog = TestBed.inject(CatalogRepository);

    const stats = catalog.getIndexStats();
    expect(stats.categories).toBe(6);
    expect(stats.vendors).toBeGreaterThanOrEqual(52);
    expect(stats.products).toBeGreaterThanOrEqual(115);
    expect(stats.uniqueModelUrls).toBe(12);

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
});
