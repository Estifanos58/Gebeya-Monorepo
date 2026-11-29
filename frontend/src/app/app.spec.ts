import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import * as THREE from 'three';

vi.setConfig({ testTimeout: 20000 });
import { App } from './app';
import { routes } from './app.routes';
import { ModelPhotoGallery } from './components/model-photo-gallery';
import { PhotoSequence360 } from './components/photo-sequence-360';
import { Product3dViewer } from './components/product-3d-viewer';
import { SELLER_ASSET_UPLOAD_SPEC } from './models/asset-management';
import { ProductModelPhotoSet, ProductPhotoSequence360 } from './models/marketplace';
import {
  isSafeMediaUrl,
  validateModelPhotoManifest,
  validateModelPhotoSet,
} from './models/model-photo-validator';
import {
  CANONICAL_BONE_NAMES,
  formatShoeSizeLabel,
  getAvailablePhotoAngles,
  getPhotoViewForAngle,
  resolveModelPhotoSet,
  resolveProductSizeChart,
} from './models/try-on';
import { AssetLoader, buildVersionedAssetUrl } from './services/asset-loader';
import { AuthStore } from './services/auth-store';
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
import { VendorStudioStore } from './services/vendor-studio-store';
import { buildProductDisplayRig } from './showroom/three/product-displays';
import { recommendQualityProfile, resolveQualitySettings } from './showroom/three/render-quality';
import { sharedRenderResourceCache } from './showroom/three/resource-cache';
import { GrowthKpiCard } from './components/charts/growth-kpi-card';
import { MonthlyOrdersTrafficRechart } from './components/charts/monthly-orders-traffic-rechart';
import { MonthlyRevenueAreaRechart } from './components/charts/monthly-revenue-area-rechart';
import { MonthlyTrafficBarRechart } from './components/charts/monthly-traffic-bar-rechart';
import { MarketplaceEngagementStore } from './services/marketplace-engagement';
import { VendorAnalyticsGenerator } from './services/vendor-analytics-generator';
import {
  buildAxisTicks,
  buildSmoothAreaPath,
  buildSmoothSplinePath,
  buildSparklinePath,
  computeNiceCeiling,
  formatCompactMetric,
} from './utils/chart-geometry';
import {
  buildStudioProceduralObject,
  tintStudioProceduralObject,
} from './showroom/three/studio-3d-objects';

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

  it('should enforce 3D Model View Studio across all 3D objects, slot exclusivity, variant/size sync, deep links, saved looks, and default 3D viewer stage', async () => {
    const tryOn = TestBed.inject(TryOnStore);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const router = TestBed.inject(Router);

    // 1. Studio catalog covers all 15 marketplace GLB objects + 3 sculpted 3D studio objects
    expect(tryOn.wearables.length).toBeGreaterThanOrEqual(18);
    expect(CANONICAL_BONE_NAMES.length).toBe(22);

    const tote = catalog.getProductById('prod-saddle-tote');
    const coat = catalog.getProductById('prod-shemma-coat');
    const jebena = catalog.getProductById('prod-kaffa-jebena');
    const lamp = catalog.getProductById('prod-entoto-lamp');
    const stool = catalog.getProductById('prod-jimma-stool');
    expect(tote?.displayModelUrl).toBeTruthy();
    expect(tryOn.isProductWearable('prod-saddle-tote')).toBe(true);
    expect(coat?.displayModelUrl).toBeTruthy();
    expect(tryOn.isProductWearable('prod-shemma-coat')).toBe(true);
    expect(jebena?.proceduralStudioModel).toBe('jebena-carafe');
    expect(lamp?.proceduralStudioModel).toBe('travertine-lamp');
    expect(stool?.proceduralStudioModel).toBe('sculpted-stool');

    // Verify all 3 sculpted 3D studio objects build valid resting geometry, tint live, and dispose cleanly
    for (const modelType of ['jebena-carafe', 'travertine-lamp', 'sculpted-stool'] as const) {
      const handle = buildStudioProceduralObject(modelType, '#3A2B22');
      const box = new THREE.Box3().setFromObject(handle.scene);
      expect(box.isEmpty()).toBe(false);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(handle.tintMaterials.length).toBeGreaterThan(0);

      tintStudioProceduralObject(handle, '#9C5439');
      expect(handle.tintMaterials[0].color.getHexString()).toBe('9c5439');

      const geoSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
      const matSpy = vi.spyOn(THREE.Material.prototype, 'dispose');
      handle.dispose();
      expect(geoSpy.mock.calls.length).toBeGreaterThan(0);
      expect(matSpy.mock.calls.length).toBeGreaterThan(0);
      geoSpy.mockRestore();
      matSpy.mockRestore();
    }

    // 2. Dress vs Top/Bottom exclusivity while keeping footwear & other 3D object slots
    tryOn.clearOutfit();
    expect(tryOn.wornCount()).toBe(0);

    expect(tryOn.wearGarment('garment-linen-tunic-shirt', { size: 'L' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-pleated-trousers', { size: 'M' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-chelsea-boots', { size: 'EU 42', shoeWidth: 'wide' }).ok).toBe(true);
    expect(tryOn.wearGarment('garment-saddle-tote').ok).toBe(true);
    expect(tryOn.wearGarment('garment-kaffa-jebena').ok).toBe(true);
    expect(tryOn.wornCount()).toBe(5);

    // Selecting a dress replaces top & bottom while keeping footwear, bags, and home objects
    expect(tryOn.wearGarment('garment-habesha-midi-dress').ok).toBe(true);
    expect(tryOn.wornGarments().dress?.garmentId).toBe('garment-habesha-midi-dress');
    expect(tryOn.wornGarments().top).toBeUndefined();
    expect(tryOn.wornGarments().bottom).toBeUndefined();
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-chelsea-boots');
    expect(tryOn.wornGarments().bags?.garmentId).toBe('garment-saddle-tote');
    expect(tryOn.wornGarments().home?.garmentId).toBe('garment-kaffa-jebena');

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

    // 5. Deep-linking apparel, footwear, leather goods, jewelry, ceramics, timepieces & sculpted objects
    const bootLink = tryOn.openWithProductSlug('entoto-burnished-chelsea-boot');
    expect(bootLink.matched).toBe(true);
    expect(bootLink.isWearable).toBe(true);
    expect(tryOn.activeGarmentId()).toBe('garment-chelsea-boots');

    const toteLink = tryOn.openWithProductSlug('lalibela-architectural-tote');
    expect(toteLink.matched).toBe(true);
    expect(toteLink.isWearable).toBe(true);
    expect(toteLink.garmentSlot).toBe('bags');
    expect(tryOn.activeGarmentId()).toBe('garment-saddle-tote');

    const lampLink = tryOn.openWithProductSlug('entoto-travertine-table-lamp');
    expect(lampLink.matched).toBe(true);
    expect(lampLink.isWearable).toBe(true);
    expect(lampLink.garmentSlot).toBe('home');
    expect(tryOn.activeGarmentId()).toBe('garment-entoto-lamp');

    const watchLink = tryOn.openWithProductSlug('aurelius-brass-automatic-watch');
    expect(watchLink.matched).toBe(true);
    expect(watchLink.isWearable).toBe(true);
    expect(watchLink.garmentSlot).toBe('timepiece');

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

    // 7. Route navigation to /try-on renders the interactive 3D Product3dViewer by default
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(await router.navigateByUrl('/try-on')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/try-on');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="product-3d-viewer"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="filter-slot-bags"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="filter-slot-jewelry"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="filter-slot-home"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="filter-slot-timepiece"]')).not.toBeNull();

    // Optional Photo Gallery tab mounts ModelPhotoGallery on demand
    host.querySelector<HTMLButtonElement>('[data-testid="studio-stage-photo-tab"]')?.click();
    fixture.detectChanges();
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

  it('should enforce strict structural, provenance, and vendor-approval validation for model photography and resolve product size charts', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const modelPhotos = TestBed.inject(ModelPhotoCatalogService);
    const coat = catalog.getProductById('prod-shemma-coat')!;
    const boot = catalog.getProductById('prod-chelsea-boot')!;
    const coatVariantA = coat.variants[0];
    const coatVariantB = coat.variants[1];
    const productsById = new Map(catalog.getProducts().map((p) => [p.id, p]));

    const validTurntable: ProductPhotoSequence360 = {
      sequenceId: 'SEQ-SHEMMA-01',
      frameCount: 8,
      direction: 'clockwise',
      altPrefix: 'Shemma Tailored Overcoat Ivory',
      frames: Array.from({ length: 8 }, (_, idx) => ({
        url: `/assets/model-photos/test/shemma-360-${idx + 1}.jpg`,
        alt: `Shemma Tailored Overcoat Ivory 360 frame ${idx + 1}`,
      })),
    };

    const validSetA: ProductModelPhotoSet = {
      photoSetId: 'SET-SHEMMA-01',
      productId: coat.id,
      variantId: coatVariantA.id,
      modelId: 'MDL-AA-01',
      shootId: 'SHOOT-ADDIS-2026-A',
      shootStudio: 'Addis Atelier Studio',
      modelHeightCm: 179,
      modelWearingSize: 'M',
      provenance: {
        approvalStatus: 'vendor_approved',
        approvedBy: 'Addis Atelier Creative Desk',
        approvedAt: '2026-04-15T10:00:00Z',
        sourceType: 'vendor_studio',
      },
      front: {
        url: '/assets/products/shemma-overcoat.jpg',
        srcSet: '/assets/products/shemma-overcoat.jpg 800w',
        sizes: '(min-width: 1024px) 56vw, 100vw',
        width: 800,
        height: 1000,
        alt: 'Shemma Tailored Overcoat Ivory front view on model',
      },
      back: {
        url: '/assets/products/shemma-overcoat.jpg#back',
        alt: 'Shemma Tailored Overcoat Ivory back view on model',
      },
      detail: {
        url: '/assets/products/shemma-overcoat.jpg#detail',
        alt: 'Shemma Tailored Overcoat woven cotton lapel detail',
      },
      video: {
        url: '/assets/model-photos/test/shemma-turn.mp4',
        posterUrl: '/assets/products/shemma-overcoat.jpg',
        alt: 'Shemma Tailored Overcoat studio runway clip',
        durationSec: 12,
      },
      turntable360: validTurntable,
    };

    // 1. Valid vendor-approved set passes strict validation and resolves exact match
    const validCheck = validateModelPhotoSet(validSetA, { productsById });
    expect(validCheck.valid).toBe(true);
    expect(validCheck.issues.length).toBe(0);

    const resolvedA = resolveModelPhotoSet(coat, coatVariantA.id, [validSetA]);
    expect(resolvedA?.photoSetId).toBe('SET-SHEMMA-01');
    expect(getAvailablePhotoAngles(resolvedA)).toEqual(['front', 'back', 'detail']);
    expect(getPhotoViewForAngle(resolvedA, 'back')?.url).toBe(
      '/assets/products/shemma-overcoat.jpg#back',
    );
    expect(getPhotoViewForAngle(resolvedA, 'side')).toBeNull();

    // 2. Different variant or different product MUST return null
    expect(resolveModelPhotoSet(coat, coatVariantB.id, [validSetA])).toBeNull();
    expect(resolveModelPhotoSet(boot, coatVariantA.id, [validSetA])).toBeNull();

    // 3. URL presence alone is NEVER verification — missing provenance or unapproved statuses are rejected
    const missingProvenance = { ...validSetA, provenance: undefined } as unknown as ProductModelPhotoSet;
    expect(
      validateModelPhotoSet(missingProvenance, { productsById }).issues.some(
        (i) => i.code === 'MISSING_PROVENANCE',
      ),
    ).toBe(true);
    expect(resolveModelPhotoSet(coat, coatVariantA.id, [missingProvenance])).toBeNull();

    for (const status of ['pending_review', 'rejected', 'unverified'] as const) {
      const unapproved: ProductModelPhotoSet = {
        ...validSetA,
        provenance: { ...validSetA.provenance, approvalStatus: status },
      };
      const res = validateModelPhotoSet(unapproved, { productsById });
      expect(res.valid).toBe(false);
      expect(res.issues.some((i) => i.code === 'UNAPPROVED_PHOTO_SET')).toBe(true);
    }

    // 4. Missing modelId, shootId, unknown product/variant, duplicate front/back, bad height, unsafe URLs rejected
    expect(
      validateModelPhotoSet({ ...validSetA, modelId: '' }, { productsById }).issues.some(
        (i) => i.code === 'MISSING_MODEL_ID',
      ),
    ).toBe(true);
    expect(
      validateModelPhotoSet({ ...validSetA, shootId: '  ' }, { productsById }).issues.some(
        (i) => i.code === 'MISSING_SHOOT_ID',
      ),
    ).toBe(true);
    expect(
      validateModelPhotoSet({ ...validSetA, productId: 'prod-does-not-exist' }, { productsById }).issues.some(
        (i) => i.code === 'UNKNOWN_PRODUCT_ID',
      ),
    ).toBe(true);
    expect(
      validateModelPhotoSet({ ...validSetA, variantId: 'var-wrong-color' }, { productsById }).issues.some(
        (i) => i.code === 'UNKNOWN_VARIANT_ID',
      ),
    ).toBe(true);
    expect(
      validateModelPhotoSet(
        { ...validSetA, back: { url: validSetA.front.url, alt: 'Duplicate back photo' } },
        { productsById },
      ).issues.some((i) => i.code === 'DUPLICATE_FRONT_BACK_URL'),
    ).toBe(true);
    expect(
      validateModelPhotoSet({ ...validSetA, modelHeightCm: 80 }, { productsById }).issues.some(
        (i) => i.code === 'INVALID_MODEL_HEIGHT',
      ),
    ).toBe(true);

    // 5. Unsafe URLs & default data: URL blocking
    expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeMediaUrl('/assets/../etc/passwd')).toBe(false);
    expect(isSafeMediaUrl('data:image/svg+xml,<svg/>')).toBe(false);
    expect(isSafeMediaUrl('data:image/svg+xml,<svg/>', { allowDataUrls: true })).toBe(true);
    expect(isSafeMediaUrl('/assets/model-photos/coat-front.webp')).toBe(true);
    expect(isSafeMediaUrl('https://cdn.example.com/photos/coat.webp')).toBe(true);

    // 6. 360-degree sequence structural checks (<8 frames, mismatched frameCount, duplicate URLs)
    const tooFewFrames = validateModelPhotoSet(
      {
        ...validSetA,
        turntable360: {
          sequenceId: 'SEQ-SHORT',
          frameCount: 3,
          frames: validTurntable.frames.slice(0, 3),
        },
      },
      { productsById },
    );
    expect(tooFewFrames.valid).toBe(false);
    expect(tooFewFrames.issues.some((i) => i.code === 'INSUFFICIENT_360_FRAMES')).toBe(true);

    const mismatchedCount = validateModelPhotoSet(
      {
        ...validSetA,
        turntable360: { ...validTurntable, frameCount: 12 },
      },
      { productsById },
    );
    expect(mismatchedCount.issues.some((i) => i.code === 'MISMATCHED_360_FRAME_COUNT')).toBe(true);

    // 7. Manifest validation rejects duplicates and separates approved vs rejected entries cleanly
    const manifestReport = validateModelPhotoManifest(
      {
        schemaVersion: '2.0.0',
        sets: [
          validSetA,
          { ...validSetA, photoSetId: 'SET-SHEMMA-DUP' }, // duplicate product+variant pair
          {
            ...validSetA,
            photoSetId: 'SET-PENDING',
            variantId: coatVariantB.id,
            provenance: { ...validSetA.provenance, approvalStatus: 'pending_review' },
          },
        ],
      },
      { productsById },
    );
    expect(manifestReport.validSets.length).toBe(1);
    expect(manifestReport.rejectedSets.length).toBe(2);

    // 8. Service hydration & resolution
    modelPhotos.setExternalPhotoSets([validSetA]);
    expect(modelPhotos.resolvePhotoSet(coat, coatVariantA.id)?.photoSetId).toBe('SET-SHEMMA-01');
    expect(modelPhotos.resolvePhotoSet(coat, coatVariantB.id)).toBeNull();
    modelPhotos.setExternalPhotoSets([]);

    // 9. Reference size chart resolution for apparel vs footwear vs eyewear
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

    // 3. Navigating from a footwear card into /try-on/alabaster-court-sneaker focuses and equips the sneaker in 3D Model View Studio
    tryOn.clearOutfit();
    expect(await router.navigateByUrl('/try-on/alabaster-court-sneaker')).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/try-on/alabaster-court-sneaker');
    expect(tryOn.activeGarmentId()).toBe('garment-court-sneakers');
    expect(tryOn.wornGarments().footwear?.garmentId).toBe('garment-court-sneakers');
    expect(host.querySelector('[data-testid="product-3d-viewer"]')).not.toBeNull();

    fixture.destroy();
  });

  it('should render advanced ModelPhotoGallery with thumbnail rail, lightbox, wheel/pinch zoom, pan, keyboard nav, video, 360 sequence, error recovery, and zero visible photoSetId', () => {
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

    // 2. Providing a verified vendor-approved set enables thumbnails, Back/Side/Detail/Video/360, and NEVER leaks raw photoSetId
    const verifiedSet: ProductModelPhotoSet = {
      photoSetId: 'INTERNAL-RAW-SET-999',
      productId: coat.id,
      variantId: variant.id,
      modelId: 'MDL-ADDIS-09',
      shootId: 'SHOOT-2026-05',
      shootStudio: 'Addis Atelier Studio',
      modelHeightCm: 180,
      modelWearingSize: 'M',
      provenance: {
        approvalStatus: 'vendor_approved',
        approvedBy: 'Addis Atelier Creative Desk',
        sourceType: 'vendor_studio',
      },
      front: {
        url: '/assets/products/shemma-overcoat.jpg',
        srcSet: '/assets/products/shemma-overcoat.jpg 900w',
        alt: 'Shemma Overcoat Ivory front view',
      },
      back: {
        url: '/assets/products/shemma-overcoat.jpg#back',
        alt: 'Shemma Overcoat Ivory back view',
      },
      side: {
        url: '/assets/products/shemma-overcoat.jpg#side',
        alt: 'Shemma Overcoat Ivory side view',
      },
      detail: {
        url: '/assets/products/shemma-overcoat.jpg#detail',
        alt: 'Shemma Overcoat Ivory fabric detail',
      },
      video: {
        url: '/assets/model-photos/test/coat-turn.mp4',
        posterUrl: '/assets/products/shemma-overcoat.jpg',
        alt: 'Shemma Overcoat studio movement clip',
        durationSec: 10,
      },
      turntable360: {
        sequenceId: 'SEQ-COAT-8F',
        frameCount: 8,
        frames: Array.from({ length: 8 }, (_, idx) => ({
          url: `/assets/products/shemma-overcoat.jpg#360-${idx}`,
          alt: `Shemma Overcoat 360 degree photograph ${idx + 1} of 8`,
        })),
      },
    };
    fixture.componentRef.setInput('photoSet', verifiedSet);
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="model-photo-unavailable-notice"]')).toBeNull();
    expect(host.querySelector('[data-testid="model-height-info"]')?.textContent).toContain('180 cm');
    expect(host.querySelector('[data-testid="model-wearing-size-info"]')?.textContent).toContain('M');
    expect(host.querySelector('[data-testid="photo-provenance-label"]')?.textContent).toContain(
      'Addis Atelier Studio',
    );
    // Raw internal photoSetId MUST NOT appear in customer-facing text
    expect(host.textContent).not.toContain('INTERNAL-RAW-SET-999');
    expect(host.querySelector('[data-testid="photo-set-id"]')).toBeNull();
    expect(host.querySelector('[data-testid="gallery-thumbnail-rail"]')).not.toBeNull();
    expect(backBtn?.disabled).toBe(false);

    // 3. Switching angles via button and keyboard navigation
    const emittedAngles: string[] = [];
    fixture.componentInstance.angleChange.subscribe((a) => emittedAngles.push(a));
    backBtn?.click();
    fixture.detectChanges();
    expect(emittedAngles).toEqual(['back']);
    const backImg = host.querySelector<HTMLImageElement>('[data-testid="active-model-image"]');
    expect(backImg?.getAttribute('data-photo-angle')).toBe('back');
    expect(backImg?.getAttribute('alt')).toBe('Shemma Overcoat Ivory back view');

    // Keyboard ArrowRight advances from Back -> Side
    const galleryEl = host.querySelector<HTMLElement>('[data-testid="model-photo-gallery"]')!;
    galleryEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="active-model-image"]')?.getAttribute('data-photo-angle')).toBe('side');

    // 4. Mouse-wheel zoom, toolbar zoom, pan transform, and reset
    const stageEl = host.querySelector<HTMLElement>('[data-testid="photo-stage"]')!;
    stageEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, cancelable: true }));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('125%');

    const zoomInBtn = host.querySelector<HTMLButtonElement>('[data-testid="zoom-in-btn"]');
    zoomInBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('175%');

    // Drag-to-pan updates translate3d while zoomed
    const makePointerEvent = (type: string, clientX: number, clientY: number) => {
      const evt = new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY });
      Object.defineProperty(evt, 'pointerId', { value: 1 });
      Object.defineProperty(evt, 'pointerType', { value: 'mouse' });
      return evt;
    };
    stageEl.dispatchEvent(makePointerEvent('pointerdown', 200, 200));
    stageEl.dispatchEvent(makePointerEvent('pointermove', 245, 170));
    stageEl.dispatchEvent(makePointerEvent('pointerup', 245, 170));
    fixture.detectChanges();
    const pannedTransform =
      host.querySelector<HTMLImageElement>('[data-testid="active-model-image"]')?.style.transform ?? '';
    expect(pannedTransform).toContain('translate3d(45px, -30px, 0)');

    const resetBtn = host.querySelector<HTMLButtonElement>('[data-testid="zoom-reset-btn"]');
    resetBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('100%');

    // 4b. Mobile pinch-to-zoom scales smoothly and horizontal swipe navigates next view when unzoomed
    const makeTouchEvent = (
      type: string,
      touches: { clientX: number; clientY: number }[],
      changedTouches: { clientX: number; clientY: number }[] = touches,
    ) => {
      const evt = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(evt, 'touches', { value: touches });
      Object.defineProperty(evt, 'changedTouches', { value: changedTouches });
      return evt;
    };

    // Two-finger pinch out doubles zoom (100px -> 200px => 200%)
    stageEl.dispatchEvent(
      makeTouchEvent('touchstart', [
        { clientX: 100, clientY: 200 },
        { clientX: 200, clientY: 200 },
      ]),
    );
    stageEl.dispatchEvent(
      makeTouchEvent('touchmove', [
        { clientX: 50, clientY: 200 },
        { clientX: 250, clientY: 200 },
      ]),
    );
    stageEl.dispatchEvent(makeTouchEvent('touchend', [], [{ clientX: 250, clientY: 200 }]));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="zoom-level-readout"]')?.textContent?.trim()).toBe('200%');

    // Reset zoom back to 100%, then swipe left (Side -> Detail)
    host.querySelector<HTMLButtonElement>('[data-testid="zoom-reset-btn"]')?.click();
    fixture.detectChanges();
    stageEl.dispatchEvent(makeTouchEvent('touchstart', [{ clientX: 280, clientY: 220 }]));
    stageEl.dispatchEvent(makeTouchEvent('touchend', [], [{ clientX: 160, clientY: 225 }]));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="active-model-image"]')?.getAttribute('data-photo-angle')).toBe('detail');

    // 5. Fullscreen lightbox opens via button and closes cleanly on Escape
    host.querySelector<HTMLButtonElement>('[data-testid="fullscreen-open-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="gallery-lightbox"]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="gallery-lightbox"]')).toBeNull();

    // 6. Switching to Video & 360° photographic sequence views (zero <canvas> elements)
    host.querySelector<HTMLButtonElement>('[data-testid="media-video-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="active-model-video"]')).not.toBeNull();

    host.querySelector<HTMLButtonElement>('[data-testid="media-360-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="photo-sequence-360"]')).not.toBeNull();
    expect(host.querySelectorAll('canvas').length).toBe(0);
    expect(host.querySelector('[data-testid="sequence-360-readout"]')?.textContent).toContain('1 / 8');

    host.querySelector<HTMLButtonElement>('[data-testid="sequence-360-next-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="sequence-360-readout"]')?.textContent).toContain('2 / 8');

    // 7. Return to Front photo and verify image load error renders clear error state with working retry
    host.querySelector<HTMLButtonElement>('[data-testid="angle-front-btn"]')?.click();
    fixture.detectChanges();
    const frontImg = host.querySelector<HTMLImageElement>('[data-testid="active-model-image"]');
    frontImg?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="photo-error-state"]')).not.toBeNull();
    const retryBtn = host.querySelector<HTMLButtonElement>('[data-testid="photo-retry-btn"]');
    expect(retryBtn).not.toBeNull();
    retryBtn?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="photo-error-state"]')).toBeNull();

    fixture.destroy();
  });

  it('should scrub and step ordered frames in PhotoSequence360 using slider, buttons, and keyboard without WebGL', () => {
    const seq: ProductPhotoSequence360 = {
      sequenceId: 'SEQ-UNIT-12F',
      frameCount: 12,
      direction: 'clockwise',
      frames: Array.from({ length: 12 }, (_, idx) => ({
        url: `/assets/model-photos/test/frame-${idx}.jpg`,
        alt: `Test coat frame ${idx + 1} of 12`,
      })),
    };

    const fixture = TestBed.createComponent(PhotoSequence360);
    fixture.componentRef.setInput('sequence', seq);
    fixture.componentRef.setInput('reducedMotion', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('canvas').length).toBe(0);
    expect(host.querySelector('[data-testid="sequence-360-image"]')?.getAttribute('data-frame-index')).toBe('0');

    // Prev wraps cleanly from frame 0 -> frame 11
    host.querySelector<HTMLButtonElement>('[data-testid="sequence-360-prev-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="sequence-360-image"]')?.getAttribute('data-frame-index')).toBe('11');

    // Range slider jumps directly to frame 5
    const slider = host.querySelector<HTMLInputElement>('[data-testid="sequence-360-slider"]')!;
    slider.value = '5';
    slider.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="sequence-360-image"]')?.getAttribute('data-frame-index')).toBe('5');

    // Keyboard Home resets cleanly to frame 0
    const stage = host.querySelector<HTMLElement>('[data-testid="sequence-360-stage"]')!;
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="sequence-360-image"]')?.getAttribute('data-frame-index')).toBe('0');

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

  it('should cover all 10 3D studio slots across fashion, footwear, eyewear, bags, jewelry, home objects, and timepieces while resetting photo angle on product/variant switch', () => {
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
    expect(slots.has('bags')).toBe(true);
    expect(slots.has('jewelry')).toBe(true);
    expect(slots.has('home')).toBe(true);
    expect(slots.has('timepiece')).toBe(true);

    // Leather goods, fine jewelry, home objects, and timepieces are now first-class 3D Studio objects
    const expanded3dCategories = new Set(['leather-goods', 'fine-jewelry', 'home-objects', 'timepieces']);
    for (const product of catalog.getProducts()) {
      if (expanded3dCategories.has(product.categorySlug)) {
        expect(tryOn.isProductWearable(product.id)).toBe(true);
      }
    }

    // Switching active variant or active garment always resets angle cleanly back to Front
    const coat = catalog.getProductById('prod-shemma-coat')!;
    modelPhotos.setExternalPhotoSets([
      {
        photoSetId: 'SET-RESET-TEST',
        productId: coat.id,
        variantId: coat.variants[0].id,
        modelId: 'MDL-RESET-01',
        shootId: 'SHOOT-RESET-01',
        provenance: {
          approvalStatus: 'vendor_approved',
          approvedBy: 'Addis Atelier Creative Desk',
          sourceType: 'vendor_studio',
        },
        front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Overcoat front photograph' },
        back: { url: '/assets/products/shemma-overcoat.jpg#back', alt: 'Overcoat back photograph' },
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

  it('should load and strictly validate v2.0.0 manifest entries in ModelPhotoCatalogService, rejecting unapproved or malformed sets', async () => {
    const service = TestBed.inject(ModelPhotoCatalogService);
    const catalog = TestBed.inject(CatalogRepository);
    const coat = catalog.getProductById('prod-shemma-coat')!;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          schemaVersion: '2.0.0',
          sets: [
            {
              photoSetId: 'SET-MANIFEST-01',
              productId: coat.id,
              variantId: coat.variants[0].id,
              modelId: 'MDL-MANIFEST-01',
              shootId: 'SHOOT-MANIFEST-01',
              modelHeightCm: 177,
              modelWearingSize: 'S',
              provenance: {
                approvalStatus: 'vendor_approved',
                approvedBy: 'Addis Atelier Studio',
                sourceType: 'vendor_studio',
              },
              front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Manifest coat front view' },
              back: { url: '/assets/products/shemma-overcoat.jpg#back', alt: 'Manifest coat back view' },
            },
            // Unapproved pending_review entry MUST be rejected even with valid URLs
            {
              photoSetId: 'SET-PENDING-REJECTED',
              productId: coat.id,
              variantId: coat.variants[1].id,
              modelId: 'MDL-MANIFEST-02',
              shootId: 'SHOOT-MANIFEST-02',
              provenance: {
                approvalStatus: 'pending_review',
                approvedBy: 'Pending Reviewer',
                sourceType: 'vendor_studio',
              },
              front: { url: '/assets/products/shemma-overcoat.jpg', alt: 'Pending front view' },
            },
            // Malformed entry missing provenance & front URL MUST be rejected
            { photoSetId: 'BAD-SET', productId: coat.id, variantId: coat.variants[2]?.id ?? 'var-x' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await service.reloadManifest();
    expect(service.manifestSets().length).toBe(1);
    expect(service.rejectedSetCount()).toBe(2);
    expect(service.resolvePhotoSet(coat, coat.variants[0].id)?.photoSetId).toBe('SET-MANIFEST-01');
    expect(service.resolvePhotoSet(coat, coat.variants[1].id)).toBeNull();
    expect(service.loadError()).toBeNull();

    // Non-OK manifest response clears sets and records loadError cleanly without throwing
    fetchSpy.mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
    await service.reloadManifest();
    expect(service.manifestSets().length).toBe(0);
    expect(service.loadError()).toContain('HTTP 404');

    fetchSpy.mockRestore();
  });

  it('should support AuthStore demo accounts, signup, password reset, profile updates, and saved address CRUD', () => {
    const auth = TestBed.inject(AuthStore);

    // 1. One-click demo customer sign-in
    const demoCust = auth.signInAsDemo('customer');
    expect(demoCust.ok).toBe(true);
    expect(auth.isCustomer()).toBe(true);
    expect(auth.currentUser()?.savedAddresses.length).toBeGreaterThanOrEqual(2);

    // 2. Saved address add, default switch, and delete
    const createdAddr = auth.saveAddress({
      label: 'Hawassa Villa',
      recipient: 'Selamawit Bekele',
      phone: '+251 911 555 222',
      city: 'Hawassa',
      subCity: 'Tabor',
      streetAddress: 'Lakeside Drive 11',
      isDefault: true,
    });
    expect(createdAddr).not.toBeNull();
    expect(auth.defaultAddress()?.id).toBe(createdAddr?.id);
    auth.deleteAddress(createdAddr!.id);
    expect(auth.currentUser()?.savedAddresses.some((a) => a.id === createdAddr!.id)).toBe(false);

    // 3. Profile update
    const updated = auth.updateProfile({
      name: 'Selamawit B. Tadesse',
      phone: '+251 911 999 000',
    });
    expect(updated.ok).toBe(true);
    expect(auth.currentUser()?.name).toBe('Selamawit B. Tadesse');

    // 4. Sign out & new signup + duplicate guard + password reset
    auth.signOut();
    expect(auth.isAuthenticated()).toBe(false);

    const signup = auth.signUp({
      name: 'Abebe Bikila',
      email: 'abebe.new@gebeya.demo',
      password: 'password123',
      phone: '+251 911 222 333',
      role: 'customer',
    });
    expect(signup.ok).toBe(true);

    const dup = auth.signUp({
      name: 'Duplicate',
      email: 'abebe.new@gebeya.demo',
      password: 'password123',
      phone: '+251 911 000 000',
      role: 'customer',
    });
    expect(dup.ok).toBe(false);

    const reqReset = auth.requestPasswordReset('abebe.new@gebeya.demo');
    expect(reqReset.ok).toBe(true);
    expect(reqReset.resetCode).toMatch(/^GBY-[A-Z0-9]{4}$/);

    // Wrong verification code is rejected
    const badReset = auth.completePasswordReset('abebe.new@gebeya.demo', 'newpass2026', 'GBY-0000');
    expect(badReset.ok).toBe(false);

    // Issued verification code succeeds
    const doneReset = auth.completePasswordReset(
      'abebe.new@gebeya.demo',
      'newpass2026',
      reqReset.resetCode!,
    );
    expect(doneReset.ok).toBe(true);
    auth.signOut();
    expect(auth.signIn('abebe.new@gebeya.demo', 'newpass2026').ok).toBe(true);

    // Authenticated password change rejects wrong current password & accepts valid one
    expect(auth.changePassword('wrong-pass', 'updated2026').ok).toBe(false);
    expect(auth.changePassword('newpass2026', 'updated2026').ok).toBe(true);
    auth.signOut();
    expect(auth.signIn('abebe.new@gebeya.demo', 'updated2026').ok).toBe(true);
  });

  it('should onboard a new vendor application and provision a live storefront on instant Demo Approve', () => {
    const auth = TestBed.inject(AuthStore);
    const catalog = TestBed.inject(CatalogRepository);

    const initialCount = catalog.getVendorCount();
    const res = auth.signInAsDemo('pending-vendor');
    expect(res.ok).toBe(true);
    expect(auth.hasPendingApplication()).toBe(true);
    expect(auth.isApprovedVendor()).toBe(false);

    const liveVendor = auth.approveCurrentApplicationDemo();
    expect(liveVendor).not.toBeNull();
    expect(auth.isApprovedVendor()).toBe(true);
    expect(catalog.getVendorCount()).toBe(initialCount + 1);
    expect(catalog.getVendorBySlug(liveVendor!.slug)?.name).toBe(liveVendor!.name);
  });

  it('should manage vendor product lifecycle, variant inventory ledger, and GLB 3D asset validation + attachment', async () => {
    const auth = TestBed.inject(AuthStore);
    const catalog = TestBed.inject(CatalogRepository);
    const studio = TestBed.inject(VendorStudioStore);

    auth.signInAsDemo('vendor');
    const vendor = auth.activeVendor()!;
    expect(vendor.id).toBe('vendor-addis-atelier');

    // 1. Create a new live product
    const created = catalog.upsertProduct({
      id: 'prod-unit-test-cape',
      slug: 'highland-wool-cape-test',
      name: 'Highland Wool Cape',
      vendorId: vendor.id,
      categorySlug: 'fashion',
      price: 540,
      currency: 'USD',
      tagline: 'Sculpted highland wool outerwear',
      description: 'Woven in Addis Ababa for crisp highland evenings.',
      materials: '100% Ethiopian Highland Wool',
      primaryMaterial: 'wool-silk',
      colorFamily: 'obsidian-charcoal',
      dimensions: '112 cm cape drape',
      editionNote: 'Limited Run of 25',
      imageUrl: '/assets/products/shemma-overcoat.jpg',
      galleryImages: ['/assets/products/shemma-overcoat.jpg', '/assets/products/obsidian-blazer.jpg'],
      fallbackTone: '#25211E',
      modelUrl: '/assets/models/shemma-overcoat.glb',
      displayModelUrl: '/assets/models/shemma-overcoat.glb',
      proceduralType: 'overcoat-mannequin',
      featuredIn3D: true,
      isNewArrival: true,
      isFeaturedInAtrium: false,
      sizes: ['S', 'M', 'L'],
      status: 'published',
      variants: [
        {
          id: 'var-cape-obsidian',
          name: 'Obsidian',
          swatchHex: '#1D1B1A',
          threeTintHex: '#252220',
          priceDelta: 0,
          inStock: true,
          stockQuantity: 5,
          sku: 'GBY-CAPE-OBSD',
          lowStockThreshold: 3,
        },
      ],
    });
    expect(catalog.getProductBySlug('highland-wool-cape-test')?.id).toBe(created.id);

    // 2. Duplicate as draft & delete duplicate
    const copy = catalog.duplicateProduct(created.id);
    expect(copy?.status).toBe('draft');
    expect(catalog.getProducts().some((p) => p.id === copy?.id)).toBe(false);
    expect(catalog.deleteProduct(copy!.id)).toBe(true);

    // 3. Variant stock adjustment triggers audit log & low-stock notification
    const log = studio.adjustVariantStock({
      vendorId: vendor.id,
      product: created,
      variantId: 'var-cape-obsidian',
      newQuantity: 2,
      reason: 'manual_adjustment',
      note: 'Studio showroom audit',
    });
    expect(log?.delta).toBe(-3);
    expect(catalog.getVariantStock(created.id, 'var-cape-obsidian').availableQuantity).toBe(2);
    expect(catalog.getVariantStock(created.id, 'var-cape-obsidian').lowStock).toBe(true);
    expect(
      studio
        .getNotificationsForVendor(vendor.id)
        .some((n) => n.type === 'low_stock' && n.title.includes('Highland Wool Cape')),
    ).toBe(true);

    // 4. Validate real GLB buffer & attach directly to product
    const glbBuffer = buildTestGlbArrayBuffer();
    const asset = studio.registerValidatedAssetFromBuffer(
      vendor.id,
      'highland-cape-custom.glb',
      glbBuffer,
      'display',
      '/assets/models/obsidian-blazer.glb',
    );
    expect(asset.report.valid).toBe(true);
    expect(asset.report.metrics.hasPrimaryTintMaterial).toBe(true);
    expect(await studio.attachAssetToProduct(vendor.id, asset.id, created.id)).toBe(true);
    expect(catalog.getProductById(created.id)?.displayModelUrl).toBe('/assets/models/obsidian-blazer.glb');
  });

  it('should synchronize checkout orders into Vendor Orders, fulfillment updates, and Customer Order History', async () => {
    const auth = TestBed.inject(AuthStore);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const studio = TestBed.inject(VendorStudioStore);

    auth.signInAsDemo('customer');
    const customer = auth.currentUser()!;
    const prod = catalog.getProductsByVendor('vendor-addis-atelier')[0];

    cart.addItem(prod.id, prod.variants[0].id, prod.sizes[0], 1);
    const order = cart.placeMockOrder({
      fullName: customer.name,
      email: customer.email,
      city: 'Addis Ababa',
      address: 'Bole Medhanialem 14B',
    });
    expect(order).not.toBeNull();

    const vendorOrders = studio.getOrdersForVendor('vendor-addis-atelier');
    const matchingSlice = vendorOrders.find((s) => s.orderNumber === order!.orderNumber);
    expect(matchingSlice).toBeDefined();
    expect(matchingSlice?.status).toBe('pending');

    // Vendor ships the order with tracking number
    const updated = await studio.updateOrderSliceStatus(
      matchingSlice!.sliceId,
      'shipped',
      'ET-TEST-9910',
      'Handed to Bole courier',
    );
    expect(updated?.status).toBe('shipped');
    expect(updated?.trackingNumber).toBe('ET-TEST-9910');

    // Customer Order History reflects the live shipped status & tracking number
    const history = studio.getOrdersForCustomer(customer.id, customer.email);
    const custOrder = history.find((h) => h.order.orderNumber === order!.orderNumber);
    expect(custOrder?.slices[0]?.status).toBe('shipped');
    expect(custOrder?.slices[0]?.trackingNumber).toBe('ET-TEST-9910');
  });

  it('should compute smooth spline paths, nice ceilings, axis ticks, and sparklines cleanly', () => {
    const pts = [
      { x: 0, y: 120 },
      { x: 50, y: 40 },
      { x: 100, y: 95 },
      { x: 150, y: 20 },
    ];
    const spline = buildSmoothSplinePath(pts, 10, 140);
    expect(spline.startsWith('M 0 120')).toBe(true);
    expect(spline).toContain(' C ');
    expect(spline.endsWith('150 20')).toBe(true);

    const area = buildSmoothAreaPath(pts, 140, 10);
    expect(area.endsWith('L 150 140 L 0 140 Z')).toBe(true);

    expect(computeNiceCeiling(0)).toBe(10);
    expect(computeNiceCeiling(4200)).toBeGreaterThanOrEqual(4200);
    expect(formatCompactMetric(12500, true)).toBe('$13k');
    expect(formatCompactMetric(2400, true)).toBe('$2.4k');
    expect(formatCompactMetric(85, false)).toBe('85');

    const ticks = buildAxisTicks(4000, 20, 180, 4, true);
    expect(ticks.length).toBe(5);
    expect(ticks[0]).toEqual({ value: 0, y: 180, label: '$0' });
    expect(ticks[4]).toEqual({ value: 4000, y: 20, label: '$4k' });

    const spark = buildSparklinePath([10, 18, 14, 24, 30], 72, 24);
    expect(spark.line.startsWith('M ')).toBe(true);
    expect(spark.area.endsWith('Z')).toBe(true);
  });

  it('should isolate cart and wishlist per account, merge guest items on login, and clamp cart quantities to live stock', () => {
    const auth = TestBed.inject(AuthStore);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const activity = TestBed.inject(UserActivityStore);

    const productA = catalog.getProductById('prod-shemma-coat')!;
    const productB = catalog.getProductById('prod-chelsea-boot')!;

    // Guest adds an item to cart and wishlist before signing in
    cart.addItem(productA.id, productA.variants[0].id, productA.sizes[0], 1);
    activity.addToWishlist(productA.id);
    expect(cart.totalCount()).toBe(1);
    expect(activity.isWishlisted(productA.id)).toBe(true);

    // Signing in as demo customer merges guest cart & wishlist into customer scope
    auth.signInAsDemo('customer');
    TestBed.flushEffects();
    expect(cart.totalCount()).toBe(1);
    expect(activity.isWishlisted(productA.id)).toBe(true);

    // Customer adds a second product and signs out -> guest scope is clean
    cart.addItem(productB.id, productB.variants[0].id, productB.sizes[0], 1);
    activity.addToWishlist(productB.id);
    expect(cart.totalCount()).toBe(2);

    auth.signOut();
    TestBed.flushEffects();
    expect(cart.totalCount()).toBe(0);
    expect(activity.wishlistCount()).toBe(0);

    // Signing back in restores customer's 2-item bag & wishlist
    auth.signInAsDemo('customer');
    TestBed.flushEffects();
    expect(cart.totalCount()).toBe(2);
    expect(activity.isWishlisted(productB.id)).toBe(true);

    // Stock clamping prevents requesting more than live available stock
    const liveStock = catalog.getVariantStock(productA.id, productA.variants[0].id).availableQuantity;
    const key = cart.items().find((i) => i.productId === productA.id)!.key;
    cart.updateQuantity(key, liveStock + 50);
    const clampedItem = cart.items().find((i) => i.key === key)!;
    expect(clampedItem.quantity).toBe(liveStock);
  });

  it('should live-sync newly published vendor products into Model View Studio and encode/restore shareable collection links', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const tryOn = TestBed.inject(TryOnStore);

    const initialCount = tryOn.allHydratedPieces().length;
    const created = catalog.upsertProduct({
      id: 'prod-live-studio-sync-jacket',
      slug: 'simien-evening-cape-live',
      name: 'Simien Evening Cape',
      vendorId: 'vendor-addis-atelier',
      categorySlug: 'fashion',
      price: 620,
      currency: 'USD',
      tagline: 'Hand-finished wool evening cape',
      description: 'Live-synced vendor piece for Model View Studio testing.',
      materials: 'Ethiopian highland wool',
      primaryMaterial: 'wool-silk',
      colorFamily: 'obsidian-charcoal',
      dimensions: '110 cm drape',
      editionNote: 'Run of 15',
      imageUrl: '/assets/products/shemma-overcoat.jpg',
      fallbackTone: '#1F1D1B',
      modelUrl: '/assets/models/shemma-overcoat.glb',
      displayModelUrl: '/assets/models/shemma-overcoat.glb',
      proceduralType: 'overcoat-mannequin',
      featuredIn3D: true,
      isNewArrival: true,
      isFeaturedInAtrium: false,
      sizes: ['S', 'M', 'L'],
      status: 'published',
      variants: [
        {
          id: 'var-simien-ink',
          name: 'Obsidian Ink',
          swatchHex: '#1F1D1B',
          threeTintHex: '#252220',
          priceDelta: 0,
          inStock: true,
          stockQuantity: 6,
          sku: 'GBY-SIMIEN-01',
        },
      ],
    });

    // Newly published product immediately appears in Model View Studio catalog and search
    expect(tryOn.allHydratedPieces().length).toBeGreaterThan(initialCount);
    expect(tryOn.isProductWearable(created.id)).toBe(true);
    tryOn.setSearchQuery('Simien Evening');
    expect(tryOn.filteredWearables().some((g) => g.product.id === created.id)).toBe(true);
    tryOn.setSearchQuery('');

    // Shareable collection link encodes & restores exact worn outfit
    tryOn.clearOutfit();
    tryOn.wearGarment('garment-shemma-overcoat', { size: 'L' });
    tryOn.wearGarment('garment-chelsea-boots', { size: 'EU 42' });
    const param = tryOn.encodeCurrentLookParam();
    expect(param.length).toBeGreaterThan(4);

    tryOn.clearOutfit();
    expect(tryOn.wornCount()).toBe(0);
    expect(tryOn.applySharedLookParam(param)).toBe(2);
    expect(tryOn.wornCount()).toBe(2);
    expect(tryOn.wornGarments().outerwear?.size).toBe('L');
    expect(tryOn.wornGarments().footwear?.size).toBe('EU 42');
  });

  it('should enforce product comparison limits, reviews, Q&A, and enriched vendor analytics metrics', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const engagement = TestBed.inject(MarketplaceEngagementStore);
    const studio = TestBed.inject(VendorStudioStore);

    // 1. Comparison list enforces max 4 items
    const sampleProducts = catalog.getProducts().slice(0, 5);
    for (let i = 0; i < 4; i++) {
      expect(engagement.toggleCompare(sampleProducts[i].id).added).toBe(true);
    }
    expect(engagement.compareCount()).toBe(4);
    const fifth = engagement.toggleCompare(sampleProducts[4].id);
    expect(fifth.added).toBe(false);
    expect(fifth.limitReached).toBe(true);

    // 2. Seeded demo reviews & live review / Q&A submissions
    const initialCoatReviews = engagement.getReviewsForProduct('prod-shemma-coat').length;
    expect(initialCoatReviews).toBeGreaterThanOrEqual(2);
    engagement.addReview({
      productId: 'prod-shemma-coat',
      authorName: 'Tewodros M.',
      rating: 4,
      title: 'Refined drape for cool evenings',
      comment: 'Excellent cotton weight and tailored lapel proportions.',
    });
    expect(engagement.getReviewsForProduct('prod-shemma-coat').length).toBe(initialCoatReviews + 1);
    expect(engagement.getAverageRating('prod-shemma-coat').count).toBe(initialCoatReviews + 1);

    const q = engagement.addQuestion({
      productId: 'prod-shemma-coat',
      authorName: 'Lulit A.',
      question: 'Does the coat include an interior pocket?',
    });
    engagement.answerQuestion(q.id, 'Yes, two welt interior pockets.', 'Addis Atelier');
    const storedQ = engagement.getQuestionsForProduct('prod-shemma-coat').find((x) => x.id === q.id);
    expect(storedQ?.answer).toContain('interior pockets');

    // 3. Enriched Vendor Analytics (deltas, category mix, conversion funnel, live order summary)
    const deltas = studio.getPeriodDeltaSummary('vendor-addis-atelier', '30d');
    expect(typeof deltas.revenueDeltaPct).toBe('number');
    expect(typeof deltas.aovDeltaPct).toBe('number');

    const mix = studio.getCategoryRevenueBreakdown('vendor-addis-atelier');
    expect(mix.length).toBeGreaterThan(0);
    expect(mix.reduce((s, x) => s + x.sharePct, 0)).toBeGreaterThanOrEqual(98);

    const funnel = studio.getConversionFunnel('vendor-addis-atelier', '30d');
    expect(funnel.length).toBe(4);
    expect(funnel[0].ratePct).toBe(100);
    expect(funnel[3].count).toBeLessThanOrEqual(funnel[0].count);

    const liveSummary = studio.getLiveOrderSummary('vendor-addis-atelier');
    expect(liveSummary.liveOrderCount).toBeGreaterThanOrEqual(0);
  });

  it('should generate deterministic monthly revenue, orders, and traffic trends, blend live checkout orders, and render monthly chart components', () => {
    const generator = TestBed.inject(VendorAnalyticsGenerator);
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const auth = TestBed.inject(AuthStore);

    const trends12 = generator.getMonthlyTrends('vendor-addis-atelier', 12);
    const trends6 = generator.getMonthlyTrends('vendor-addis-atelier', 6);
    expect(trends12.length).toBe(12);
    expect(trends6.length).toBe(6);

    for (const pt of trends12) {
      expect(pt.revenue).toBeGreaterThan(0);
      expect(pt.orders).toBeGreaterThan(0);
      expect(pt.traffic).toBeGreaterThan(pt.orders);
      expect(pt.studio3dTraffic + pt.organicTraffic + pt.returningTraffic).toBe(pt.traffic);
    }

    const summary = generator.getMonthlyTrendSummary('vendor-addis-atelier', 12);
    expect(summary.totalRevenue).toBeGreaterThan(0);
    expect(summary.totalOrders).toBeGreaterThan(0);
    expect(summary.totalTraffic).toBeGreaterThan(0);
    expect(summary.peakMonthRevenue).toBeGreaterThanOrEqual(summary.avgMonthlyRevenue);

    // Live checkout order blends directly into the latest month
    const baselineLatestRev = trends12[trends12.length - 1].revenue;
    auth.signInAsDemo('customer');
    const prod = catalog.getProductsByVendor('vendor-addis-atelier')[0];
    cart.addItem(prod.id, prod.variants[0].id, prod.sizes[0], 1);
    const order = cart.placeMockOrder({
      fullName: 'Selamawit Bekele',
      email: 'selam.customer@gebeya.demo',
      city: 'Addis Ababa',
      address: 'Bole Road 12',
    });
    expect(order).not.toBeNull();

    const afterCheckout = generator.getMonthlyTrends('vendor-addis-atelier', 12);
    const latestAfter = afterCheckout[afterCheckout.length - 1];
    expect(latestAfter.includesLiveSessionOrders).toBe(true);
    expect(latestAfter.revenue).toBeGreaterThan(baselineLatestRev);

    // Render all three Recharts-style Angular components cleanly
    const revFixture = TestBed.createComponent(MonthlyRevenueAreaRechart);
    revFixture.componentRef.setInput('data', afterCheckout);
    revFixture.detectChanges();
    expect((revFixture.nativeElement as HTMLElement).querySelector('svg path')).not.toBeNull();
    revFixture.destroy();

    const comboFixture = TestBed.createComponent(MonthlyOrdersTrafficRechart);
    comboFixture.componentRef.setInput('data', afterCheckout);
    comboFixture.detectChanges();
    expect((comboFixture.nativeElement as HTMLElement).querySelectorAll('svg rect').length).toBeGreaterThan(0);
    comboFixture.destroy();

    const trafficFixture = TestBed.createComponent(MonthlyTrafficBarRechart);
    trafficFixture.componentRef.setInput('data', afterCheckout);
    trafficFixture.detectChanges();
    expect((trafficFixture.nativeElement as HTMLElement).querySelectorAll('svg g').length).toBe(12);
    trafficFixture.destroy();

    const growthFixture = TestBed.createComponent(GrowthKpiCard);
    growthFixture.componentRef.setInput('data', afterCheckout);
    growthFixture.componentRef.setInput('windowLabel', '12M');
    growthFixture.detectChanges();
    const growthEl = growthFixture.nativeElement as HTMLElement;
    expect(growthEl.querySelector('[data-testid="growth-kpi-headline-pct"]')?.textContent).toMatch(
      /[+-]\d+\.\d%/,
    );
    expect(growthEl.querySelector('[data-testid="growth-kpi-line-chart"] path')).not.toBeNull();
    expect(growthEl.textContent).toContain('0%');
    growthFixture.destroy();
  });
});
