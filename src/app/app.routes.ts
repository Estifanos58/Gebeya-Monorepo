import { Routes } from '@angular/router';
import {
  adminGuard,
  authGuard,
  deliveryGuard,
  vendorApprovedGuard,
  vendorOnboardingGuard,
} from './guards/role-guards';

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
    path: 'compare',
    loadComponent: () =>
      import('./pages/compare-page').then((m) => m.ComparePage),
  },
  {
    path: 'asset-credits',
    loadComponent: () =>
      import('./pages/asset-credits').then((m) => m.AssetCreditsPage),
  },
  // ── Authentication Hub ──
  {
    path: 'auth/login',
    data: { authMode: 'login' },
    loadComponent: () =>
      import('./pages/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'auth/signup',
    data: { authMode: 'signup' },
    loadComponent: () =>
      import('./pages/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'auth/forgot-password',
    data: { authMode: 'forgot' },
    loadComponent: () =>
      import('./pages/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'auth',
    redirectTo: 'auth/login',
    pathMatch: 'full',
  },
  // ── Customer Account Portal ──
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/account/customer-account').then((m) => m.CustomerAccountPage),
  },
  // ── Vendor Onboarding & Application Status ──
  {
    path: 'vendor/onboarding',
    canActivate: [vendorOnboardingGuard],
    loadComponent: () =>
      import('./pages/vendor/vendor-onboarding').then((m) => m.VendorOnboardingPage),
  },
  // ── Vendor Studio Dashboard (Obsidian Sidebar + Warm Alabaster Workspace) ──
  {
    path: 'vendor/dashboard',
    canActivate: [vendorApprovedGuard],
    loadComponent: () =>
      import('./pages/vendor/vendor-dashboard-shell').then((m) => m.VendorDashboardShell),
    children: [
      {
        path: '',
        redirectTo: 'overview',
        pathMatch: 'full',
      },
      {
        path: 'overview',
        loadComponent: () =>
          import('./pages/vendor/vendor-overview').then((m) => m.VendorOverviewPage),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./pages/vendor/vendor-products').then((m) => m.VendorProductsPage),
      },
      {
        path: 'products/new',
        loadComponent: () =>
          import('./pages/vendor/vendor-product-editor').then((m) => m.VendorProductEditorPage),
      },
      {
        path: 'products/:productId/edit',
        loadComponent: () =>
          import('./pages/vendor/vendor-product-editor').then((m) => m.VendorProductEditorPage),
      },
      {
        path: 'assets-3d',
        loadComponent: () =>
          import('./pages/vendor/vendor-3d-assets').then((m) => m.Vendor3dAssetsPage),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./pages/vendor/vendor-inventory').then((m) => m.VendorInventoryPage),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./pages/vendor/vendor-orders').then((m) => m.VendorOrdersPage),
      },
      {
        path: 'store',
        loadComponent: () =>
          import('./pages/vendor/vendor-store-settings').then((m) => m.VendorStoreSettingsPage),
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./pages/vendor/vendor-analytics').then((m) => m.VendorAnalyticsPage),
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./pages/vendor/vendor-notifications').then((m) => m.VendorNotificationsPage),
      },
    ],
  },
  // ── Admin Console ──
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/admin/admin-console').then((m) => m.AdminConsolePage),
  },
  // ── Delivery Courier Portal ──
  {
    path: 'delivery',
    canActivate: [deliveryGuard],
    loadComponent: () =>
      import('./pages/delivery/delivery-portal').then((m) => m.DeliveryPortalPage),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./pages/not-found').then((m) => m.NotFoundPage),
  },
];
