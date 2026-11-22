import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { CartStore } from './services/cart-store';
import { CatalogRepository } from './services/catalog';
import { ShowroomStore } from './services/showroom-store';

describe('Gebeya 3D Scalable Multi-Vendor Marketplace', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the root marketplace shell', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should support 50+ mock vendors, 5+ categories, and multi-category vendors without hardcoding', () => {
    const catalog = TestBed.inject(CatalogRepository);

    const vendors = catalog.getVendors();
    const categories = catalog.getCategories();
    const products = catalog.getProducts();

    expect(vendors.length).toBeGreaterThanOrEqual(50);
    expect(categories.length).toBeGreaterThanOrEqual(5);
    expect(products.length).toBeGreaterThanOrEqual(30);

    // Every major category has at least 3 resident vendors
    for (const summary of catalog.getCategorySummaries()) {
      expect(summary.vendorCount).toBeGreaterThanOrEqual(3);
      expect(summary.productCount).toBeGreaterThanOrEqual(3);
    }

    // Multiple vendors span more than one category
    const multiCategoryVendors = vendors.filter((v) => v.categories.length > 1);
    expect(multiCategoryVendors.length).toBeGreaterThanOrEqual(10);

    // Featured 3D displays per vendor stay bounded (never loading all marketplace products)
    const sampleVendor = vendors[0];
    const vendor3DProducts = catalog.getFeatured3DProductsForVendor(sampleVendor);
    expect(vendor3DProducts.length).toBeGreaterThan(0);
    expect(vendor3DProducts.length).toBeLessThanOrEqual(4);
  });

  it('should preserve shopping cart state across vendor and showroom navigation changes', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const showroom = TestBed.inject(ShowroomStore);

    const vendorA = catalog.getVendors()[0];
    const vendorB = catalog.getVendors()[1];
    const productA = catalog.getProductsByVendor(vendorA.id)[0];
    const productB = catalog.getProductsByVendor(vendorB.id)[0];

    expect(productA).toBeTruthy();
    expect(productB).toBeTruthy();

    // Add item from Vendor A showroom
    cart.addItem(productA.id, productA.variants[0].id, productA.sizes[0], 1);
    expect(cart.totalCount()).toBe(1);

    // Simulate leaving Vendor A's 3D showroom and disposing the scene
    showroom.clearSceneOverlays();
    showroom.recordSceneDisposed();
    expect(showroom.disposedSceneCount()).toBe(1);

    // Add item from Vendor B showroom
    cart.addItem(productB.id, productB.variants[0].id, productB.sizes[0], 2);
    expect(cart.totalCount()).toBe(3);
    expect(cart.groupedByVendor().length).toBe(2);

    // Simulate switching back to Grand Atrium & disposing Vendor B scene
    showroom.clearSceneOverlays();
    showroom.recordSceneDisposed();
    expect(showroom.disposedSceneCount()).toBe(2);

    // Cart state remains intact
    expect(cart.totalCount()).toBe(3);
    expect(cart.subtotal()).toBeGreaterThan(0);
  });

  it('should complete simulated multi-vendor checkout and generate order receipt', () => {
    const catalog = TestBed.inject(CatalogRepository);
    const cart = TestBed.inject(CartStore);
    const product = catalog.getProducts()[0];

    cart.addItem(product.id, product.variants[0].id, product.sizes[0], 1);
    const order = cart.placeMockOrder({
      fullName: 'Selamawit Bekele',
      email: 'selam@example.com',
      city: 'Addis Ababa',
      address: 'Bole Medhanialem 42',
    });

    expect(order).not.toBeNull();
    expect(order?.orderNumber).toMatch(/^GBY-\d{4}$/);
    expect(order?.vendorCount).toBe(1);
    expect(cart.totalCount()).toBe(0);
  });

  it('should mount and stabilize ShowroomViewport without triggering an effect loop', async () => {
    const { ShowroomViewport } = await import('./showroom/showroom-viewport');
    const fixture = TestBed.createComponent(ShowroomViewport);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    fixture.destroy();
  });
});
