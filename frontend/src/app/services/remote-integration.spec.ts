import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Product, Vendor } from '../models/marketplace';
import { CustomerAccountPage } from '../pages/account/customer-account';
import { ApiClientService } from './api-client.service';
import { CartStore } from './cart-store';
import { CatalogRepository } from './catalog';
import { MARKETPLACE_API_CONFIG } from './marketplace-api';
import { ShowroomStore } from './showroom-store';
import { UserActivityStore } from './user-activity';
import { VendorStudioStore } from './vendor-studio-store';

const API_URL = 'http://localhost:3000';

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

function flushInitialCatalog(
  httpMock: HttpTestingController,
  vendors: Vendor[] = [],
  products: Product[] = [],
): void {
  httpMock.expectOne(`${API_URL}/categories`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendors?page=1&limit=100`).flush({
    items: vendors,
    meta: { total: vendors.length, page: 1, limit: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  });
  httpMock.expectOne(`${API_URL}/product?page=1&limit=100`).flush({
    items: products,
    meta: { total: products.length, page: 1, limit: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  });
}

function flushInitialStudioAndOrders(httpMock: HttpTestingController): void {
  httpMock.expectOne(`${API_URL}/order`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/order/vendor/my-orders`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/inventory-logs`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/notifications`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/activity`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/assets-3d`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/analytics`).flush({ data: null });
  httpMock.expectOne(`${API_URL}/vendor-studio/analytics/trends?months=6`).flush({ data: [] });
  httpMock.expectOne(`${API_URL}/vendor-studio/analytics/trends?months=12`).flush({ data: [] });
}

describe('Remote Frontend–Backend Integration Contracts', () => {
  let httpMock: HttpTestingController;
  let apiClient: ApiClientService;

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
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
    // Strictly verify zero unexpected/unhandled HTTP requests remain
    httpMock.verify();
  });

  it('CatalogRepository paginates all vendors/products and replaces mock data even when remote returns empty arrays', async () => {
    const catalog = TestBed.inject(CatalogRepository);

    flushInitialCatalog(httpMock, [], []);
    await Promise.resolve();
    await Promise.resolve();

    expect(catalog.getProducts().length).toBe(0);
    expect(catalog.getVendors().length).toBe(0);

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

  it('adjustVariantStockAsync sends exactly ONE request, avoids duplicate local notifications, and marks backend notification read by real ID', async () => {
    apiClient.setAccessToken('test-jwt');
    const studio = TestBed.inject(VendorStudioStore);
    flushInitialCatalog(httpMock);
    flushInitialStudioAndOrders(httpMock);

    const product = makeProduct();
    const backendNotifUuid = '99999999-9999-4999-8999-999999999999';

    // Adjust from 10 -> 2 (below lowStockThreshold=3)
    const adjustPromise = studio.adjustVariantStockAsync({
      vendorId: product.vendorId,
      product,
      variantId: 'var-ivory',
      skuId: 'sku-remote-s',
      size: 'S',
      newQuantity: 2,
      reason: 'manual_adjustment',
      note: 'Low stock test',
    });

    const adjustReqs = httpMock.match(`${API_URL}/product/${product.uuid}/inventory/adjust`);
    expect(adjustReqs.length).toBe(1);
    expect(adjustReqs[0].request.method).toBe('POST');
    expect(adjustReqs[0].request.body).toEqual({
      skuId: 'sku-remote-s',
      delta: -8,
      reason: 'manual_adjustment',
      note: 'Low stock test',
    });

    adjustReqs[0].flush({
      message: 'Inventory adjusted successfully',
      data: {
        skuId: 'sku-remote-s',
        quantity: 2,
        log: {
          id: 'invlog-backend-1',
          vendorId: product.vendorId,
          productId: product.id,
          productName: product.name,
          variantId: 'var-ivory',
          variantName: 'Raw Ivory',
          sku: 'REM-IVORY-S',
          previousQty: 10,
          delta: -8,
          newQty: 2,
          reason: 'manual_adjustment',
          note: 'Low stock test',
          timestamp: '2026-12-05T10:00:00.000Z',
        },
        notification: {
          id: backendNotifUuid,
          uuid: backendNotifUuid,
          vendorId: product.vendorId,
          type: 'low_stock',
          title: 'Low Stock Alert: Remote Shemma Coat',
          message: 'Raw Ivory (S) has 2 units remaining.',
          read: false,
          createdAt: '2026-12-05T10:00:00.000Z',
          routeTarget: '/vendor/dashboard/inventory',
        },
      },
    });

    const entry = await adjustPromise;
    flushInitialCatalog(httpMock);

    expect(entry).not.toBeNull();
    expect(entry?.id).toBe('invlog-backend-1');

    // Exactly ONE notification from backend, NO fake local `notif-...` duplicate
    const vendorNotifs = studio.getNotificationsForVendor(product.vendorId);
    expect(vendorNotifs.length).toBe(1);
    expect(vendorNotifs[0].uuid).toBe(backendNotifUuid);
    expect(vendorNotifs[0].id).toBe(backendNotifUuid);

    // Marking read sends PATCH using the actual backend UUID
    const markPromise = studio.toggleNotificationReadAsync(vendorNotifs[0].id);
    const patchReq = httpMock.expectOne(
      `${API_URL}/vendor-studio/notifications/${backendNotifUuid}/read`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ read: true });
    patchReq.flush({
      data: { ...vendorNotifs[0], read: true },
    });

    const markRes = await markPromise;
    expect(markRes.ok).toBe(true);
    expect(markRes.read).toBe(true);
    expect(studio.getNotificationsForVendor(product.vendorId)[0].read).toBe(true);
  });

  it('adjustVariantStockAsync rolls back stock, threshold, and log on backend failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const studio = TestBed.inject(VendorStudioStore);
    flushInitialCatalog(httpMock);
    flushInitialStudioAndOrders(httpMock);

    const product = makeProduct();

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
    expect(studio.getInventoryLogsForVendor(product.vendorId).length).toBe(0);
    expect(studio.getNotificationsForVendor(product.vendorId).length).toBe(0);
  });

  it('CustomerAccountPage removes wishlist items asynchronously, awaits backend confirmation, and rolls back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const catalog = TestBed.inject(CatalogRepository);
    const activity = TestBed.inject(UserActivityStore);
    const showroom = TestBed.inject(ShowroomStore);

    const vendor = makeVendor();
    const product = makeProduct();
    flushInitialCatalog(httpMock, [vendor], [product]);
    httpMock.expectOne(`${API_URL}/engagement/wishlist`).flush({ data: [product] });
    httpMock.expectOne(`${API_URL}/engagement/recently-viewed`).flush({ data: [] });
    await Promise.resolve();
    await Promise.resolve();

    expect(activity.isWishlisted(product.id)).toBe(true);

    const fixture = TestBed.createComponent(CustomerAccountPage);
    const component = fixture.componentInstance as unknown as {
      removeFromWishlist(productId: string, productName: string): Promise<void>;
    };
    // Drain VendorStudioStore initial sync triggered by CustomerAccountPage injection
    flushInitialStudioAndOrders(httpMock);

    // 1) Failure scenario: rolls back wishlistIds and displays backend error notice
    const notifySpy = vi.spyOn(showroom, 'notify');
    const failPromise = component.removeFromWishlist(product.id, product.name);
    const delFailReq = httpMock.expectOne(`${API_URL}/engagement/wishlist/${product.uuid}`);
    expect(delFailReq.request.method).toBe('DELETE');
    delFailReq.flush(
      { message: 'Database unavailable' },
      { status: 500, statusText: 'Internal Server Error' },
    );

    await failPromise;
    expect(activity.isWishlisted(product.id)).toBe(true);
    expect(notifySpy).toHaveBeenCalledWith(expect.stringContaining('Database unavailable'));

    // 2) Success scenario: awaits backend confirmation before notifying success
    notifySpy.mockClear();
    const okPromise = component.removeFromWishlist(product.id, product.name);
    expect(notifySpy).not.toHaveBeenCalled();

    const delOkReq = httpMock.expectOne(`${API_URL}/engagement/wishlist/${product.uuid}`);
    expect(delOkReq.request.method).toBe('DELETE');
    delOkReq.flush({ message: 'Removed from wishlist' });

    await okPromise;
    expect(activity.isWishlisted(product.id)).toBe(false);
    expect(notifySpy).toHaveBeenCalledWith(`Removed ${product.name} from wishlist.`);
  });

  it('CartStore.addItemAsync sends expected payload once and rolls back on failure', async () => {
    apiClient.setAccessToken('test-jwt');
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);

    const vendor = makeVendor();
    const product = makeProduct();
    flushInitialCatalog(httpMock, [vendor], [product]);
    httpMock.expectOne(`${API_URL}/cart`).flush({
      data: { id: null, items: [], subtotal: 0, itemCount: 0 },
    });
    flushInitialStudioAndOrders(httpMock);
    await Promise.resolve();
    await Promise.resolve();

    const failPromise = cart.addItemAsync(product.id, 'var-ivory', 'S', 2);
    const addReqs = httpMock.match(`${API_URL}/cart/add`);
    expect(addReqs.length).toBe(1);
    expect(addReqs[0].request.method).toBe('POST');
    expect(addReqs[0].request.body).toEqual({
      productSkuId: 'sku-remote-s',
      productId: product.uuid,
      variantId: 'var-ivory',
      size: 'S',
      quantity: 2,
    });
    addReqs[0].flush({ message: 'Insufficient stock' }, { status: 400, statusText: 'Bad Request' });

    const ok = await failPromise;
    expect(ok).toBe(false);
    expect(cart.totalCount()).toBe(0);
    expect(cart.stockNotice()).toContain('Insufficient stock');
  });
});
