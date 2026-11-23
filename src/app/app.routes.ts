import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/home-atrium').then((m) => m.HomeAtriumPage),
  },
  {
    path: 'stores',
    loadComponent: () =>
      import('./pages/stores-directory').then((m) => m.StoresDirectoryPage),
  },
  {
    path: 'stores/:vendorSlug',
    loadComponent: () =>
      import('./pages/vendor-profile').then((m) => m.VendorProfilePage),
  },
  {
    path: 'stores/:vendorSlug/showroom',
    loadComponent: () =>
      import('./pages/vendor-showroom').then((m) => m.VendorShowroomPage),
  },
  {
    path: 'categories/:categorySlug',
    loadComponent: () =>
      import('./pages/category-discovery').then((m) => m.CategoryDiscoveryPage),
  },
  {
    path: 'products/:productSlug',
    loadComponent: () =>
      import('./pages/product-detail').then((m) => m.ProductDetailPage),
  },
  {
    path: 'try-on',
    loadComponent: () =>
      import('./pages/try-on-studio').then((m) => m.TryOnStudioPage),
  },
  {
    path: 'try-on/:productSlug',
    loadComponent: () =>
      import('./pages/try-on-studio').then((m) => m.TryOnStudioPage),
  },
  {
    path: 'cart',
    loadComponent: () =>
      import('./pages/cart-page').then((m) => m.CartPage),
  },
  {
    path: 'checkout',
    loadComponent: () =>
      import('./pages/checkout-page').then((m) => m.CheckoutPage),
  },
  {
    path: 'asset-credits',
    loadComponent: () =>
      import('./pages/asset-credits').then((m) => m.AssetCreditsPage),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./pages/not-found').then((m) => m.NotFoundPage),
  },
];
