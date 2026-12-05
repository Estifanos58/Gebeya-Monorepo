import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Product, Vendor } from '../models/marketplace';
import { ApiClientService } from './api-client.service';
import { CartStore } from './cart-store';
import { CatalogRepository } from './catalog';
import { MARKETPLACE_API_CONFIG } from './marketplace-api';
import { UserActivityStore } from './user-activity';
import { VendorStudioStore } from './vendor-studio-store';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-remote-1',
    uuid: '11111111-1111-4111-8111-111111111111',
    slug: 'remote-coat',
    name: 'Remote Shemma Coat',
    vendorId: 'vendor-remote-1',
    categorySlug: 'fashion',
    price: 420,
    currency: 'USD',
    tagline: 'Tailored',
    description: 'Handwoven coat',
    materials: 'Cotton',
    primaryMaterial: 'cotton-linen',
    colorFamily: 'ivory-sand',
    dimensions: '100cm',
    editionNote: 'Limited',
    imageUrl: '/assets/products/shemma-overcoat.jpg',
    fallbackTone: '#E5DEC9',
    proceduralType: 'overcoat-mannequin',
    featuredIn3D: true,
    isNewArrival: true,
    isFeaturedInAtrium: true,
    status: 'published',
    sizes: ['S', 'M'],
    variants: [
      {
        id: 'var-ivory',
        name: 'Raw Ivory',
        swatchHex: '#EAE3D2',
        threeTintHex: '#EAE3D2',
        priceDelta: 0,
        inStock: true,
        stockQuantity: 10,
      },
    ],
    skus: [
      {
        id: 'sku-remote-s',
        size: 'S',
        color: 'Raw Ivory',
        price: 420,
        quantity: 10,
        reservedQuantity: 0,
        availableQuantity: 10,
        lowStockThreshold: 3,
        isActive: true,
        variantId: 'var-ivory',
        skuCode: 'REM-IVORY-S',
      },
    ],
    ...overrides,
  };
}

function makeVendor(overrides: Partial<Vendor> = {}): Vendor {
  return {
    id: 'vendor-remote-1',
    slug: 'remote-atelier',
    name: 'Remote Atelier',
    description: 'Remote house',
    tagline: 'Tagline',
    origin: 'Addis Ababa',
    founded: '2020',
    logoUrl: '/assets/products/shemma-overcoat.jpg',
    bannerUrl: '/assets/products/shemma-overcoat.jpg',
    categories: ['fashion'],
    primaryColor: '#25211E',
    secondaryColor: '#C5A265',
    showroomEnabled: true,
    showroomTemplate: 'fashion',
    featuredProductIds: [],
    isFeaturedInAtrium: true,
    rating: 4.9,
    verified: true,
    verificationNote: 'Verified',
    createdAt: '2026-01-01',
    ...overrides,
  };
}

describe('Remote Frontend–Backend Integration Contracts', () => {
  let httpMock: HttpTestingController;
  let apiClient: ApiClientService;

  const API_URL = 'http://localhost:3000';

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MARKETPLACE_API_CONFIG,
          useValue: { mode: 'remote-api', apiBaseUrl: API_URL },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    apiClient = TestBed.inject(ApiClientService);
  });

  afterEach(() => {
    // Drain any background catalog refresh calls before verifying
    httpMock.match(() => true);
    httpMock.verify();
  });

  it('CatalogRepository paginates all vendors/products and replaces mock data even when remote returns empty arrays', async () => {
    const catalog = TestBed.inject(CatalogRepository);

    // Constructor triggers initial refreshFromBackend; flush it with empty results first
    httpMock.expectOne(`${API_URL}/categories`).flush({ data: [] });
    httpMock.expectOne(`${API_URL}/vendors?page=1&limit=100`).flush({
      items: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
    httpMock.expectOne(`${API_URL}/product?page=1&limit=100`).flush({
      items: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
    await Promise.resolve();
    await Promise.resolve();

    // Must NOT fall back to nonexistent mock products
    expect(catalog.getProducts().length).toBe(0);
    expect(catalog.getVendors().length).toBe(0);

    // Now test multi-page pagination
    const refreshPromise = catalog.refreshFromBackend();

    httpMock.expectOne(`${API_URL}/categories`).flush({
      data: [{ id: 'cat-1', slug: 'fashion', name: 'Fashion', shortLabel: 'Fashion', tagline: '' }],
    });

    httpMock.expectOne(`${API_URL}/vendors?page=1&limit=100`).flush({
      items: [makeVendor({ id: 'v-1', slug: 'v-1', name: 'Vendor 1' })],
      meta: { total: 2, page: 1, limit: 100, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
    });
    httpMock.expectOne(`${API_URL}/product?page=1&limit=100`).flush({
      items: [makeProduct({ id: 'p-1', slug: 'p-1', vendorId: 'v-1' })],
      meta: { total: 2, page: 1, limit: 100, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
    });

    // Wait microtasks so page 2 requests are dispatched
    await Promise.resolve();
    await Promise.resolve();

    httpMock.expectOne(`${API_URL}/vendors?page=2&limit=100`).flush({
      items: [makeVendor({ id: 'v-2', slug: 'v-2', name: 'Vendor 2' })],
      meta: { total: 2, page: 2, limit: 100, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    });
    httpMock.expectOne(`${API_URL}/product?page=2&limit=100`).flush({
      items: [makeProduct({ id: 'p-2', slug: 'p-2', vendorId: 'v-2' })],
      meta: { total: 2, page: 2, limit: 100, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    });

    await refreshPromise;

    expect(catalog.getVendors().map((v) => v.id)).toEqual(['v-1', 'v-2']);
    expect(catalog.getProducts().map((p) => p.id)).toEqual(['p-1', 'p-2']);
  });

  it('adjustVariantStockAsync sends exactly ONE backend request and rolls back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const studio = TestBed.inject(VendorStudioStore);
    const product = makeProduct();

    // Success case: exactly 1 POST /product/:id/inventory/adjust
    const successPromise = studio.adjustVariantStockAsync({
      vendorId: product.vendorId,
      product,
      variantId: 'var-ivory',
      skuId: 'sku-remote-s',
      size: 'S',
      newQuantity: 14,
      reason: 'restock',
      note: 'Restock batch',
    });

    const adjustReqs = httpMock.match(`${API_URL}/product/${product.uuid}/inventory/adjust`);
    expect(adjustReqs.length).toBe(1);
    expect(adjustReqs[0].request.method).toBe('POST');
    expect(adjustReqs[0].request.body).toEqual({
      skuId: 'sku-remote-s',
      delta: 4,
      reason: 'restock',
      note: 'Restock batch',
    });
    adjustReqs[0].flush({
      message: 'Inventory adjusted successfully',
      data: { skuId: 'sku-remote-s', quantity: 14 },
    });

    const entry = await successPromise;
    expect(entry).not.toBeNull();
    expect(entry?.newQty).toBe(14);
    expect(studio.getInventoryLogsForVendor(product.vendorId).length).toBe(1);

    // Failure case: rolls back stock and removes optimistic log entry
    const failPromise = studio.adjustVariantStockAsync({
      vendorId: product.vendorId,
      product,
      variantId: 'var-ivory',
      skuId: 'sku-remote-s',
      size: 'S',
      newQuantity: 2,
      reason: 'manual_adjustment',
    });

    const failReqs = httpMock.match(`${API_URL}/product/${product.uuid}/inventory/adjust`);
    expect(failReqs.length).toBe(1);
    failReqs[0].flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    const failedEntry = await failPromise;
    expect(failedEntry).toBeNull();
    expect(studio.studioError()).toContain('Forbidden');
    expect(studio.getInventoryLogsForVendor(product.vendorId).length).toBe(1);
  });

  it('UserActivityStore.toggleWishlistAsync awaits backend and rolls back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const activity = TestBed.inject(UserActivityStore);

    const failPromise = activity.toggleWishlistAsync('prod-remote-1');
    const req = httpMock.expectOne(`${API_URL}/engagement/wishlist/prod-remote-1`);
    expect(req.request.method).toBe('POST');
    req.flush({ message: 'Server error' }, { status: 500, statusText: 'Internal Server Error' });

    const res = await failPromise;
    expect(res.ok).toBe(false);
    expect(res.added).toBe(false);
    expect(activity.isWishlisted('prod-remote-1')).toBe(false);
    expect(activity.wishlistError()).toContain('Server error');
  });

  it('VendorStudioStore notification mutations await backend and roll back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const studio = TestBed.inject(VendorStudioStore);
    const notif = studio.pushNotification({
      vendorId: 'vendor-remote-1',
      type: 'order',
      title: 'New Order',
      message: 'Order #1001 placed',
    });

    const togglePromise = studio.toggleNotificationReadAsync(notif.id);
    const patchReq = httpMock.expectOne(
      `${API_URL}/vendor-studio/notifications/${notif.id}/read`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });

    const toggleRes = await togglePromise;
    expect(toggleRes.ok).toBe(false);
    expect(studio.getNotificationsForVendor('vendor-remote-1')[0].read).toBe(false);
    expect(studio.studioError()).toContain('Not found');

    const markAllPromise = studio.markAllNotificationsReadAsync('vendor-remote-1');
    const postReq = httpMock.expectOne(`${API_URL}/vendor-studio/notifications/read-all`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush({ message: 'All notifications marked as read' });

    const markAllRes = await markAllPromise;
    expect(markAllRes.ok).toBe(true);
    expect(studio.getUnreadNotificationCount('vendor-remote-1')).toBe(0);
  });

  it('CartStore.addItemAsync awaits POST /cart/add and rolls back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);

    const vendor = makeVendor();
    const product = makeProduct();
    catalog.upsertVendor(vendor);
    catalog.upsertProduct(product);

    const failPromise = cart.addItemAsync(product.id, 'var-ivory', 'S', 2);
    const req = httpMock.expectOne(`${API_URL}/cart/add`);
    expect(req.request.method).toBe('POST');
    req.flush({ message: 'Insufficient stock' }, { status: 400, statusText: 'Bad Request' });

    const ok = await failPromise;
    expect(ok).toBe(false);
    expect(cart.totalCount()).toBe(0);
    expect(cart.stockNotice()).toContain('Insufficient stock');
  });
});
