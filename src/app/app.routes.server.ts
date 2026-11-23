import { RenderMode, ServerRoute } from '@angular/ssr';
import {
  MARKETPLACE_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
} from './data/mock-catalog';

/**
 * Angular hybrid rendering configuration:
 * - Static & parameterized discovery pages are prerendered at build time from local mock data.
 * - Interactive WebGL 3D vendor showrooms, stateful cart/checkout, and 404 fallback stay client-rendered.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Prerender,
  },
  {
    path: 'stores',
    renderMode: RenderMode.Prerender,
  },
  {
    path: 'categories/:categorySlug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () =>
      MARKETPLACE_CATEGORIES.map((category) => ({ categorySlug: category.slug })),
  },
  {
    path: 'stores/:vendorSlug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () =>
      MOCK_VENDORS.map((vendor) => ({ vendorSlug: vendor.slug })),
  },
  {
    path: 'products/:productSlug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () =>
      MOCK_PRODUCTS.map((product) => ({ productSlug: product.slug })),
  },
  {
    path: 'stores/:vendorSlug/showroom',
    renderMode: RenderMode.Client,
  },
  {
    path: 'try-on',
    renderMode: RenderMode.Client,
  },
  {
    path: 'try-on/:productSlug',
    renderMode: RenderMode.Client,
  },
  {
    path: 'cart',
    renderMode: RenderMode.Client,
  },
  {
    path: 'checkout',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
