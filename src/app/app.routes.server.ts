import { RenderMode, ServerRoute } from '@angular/ssr';
import { MARKETPLACE_CATEGORIES } from './data/mock-catalog';

/**
 * Angular hybrid rendering configuration:
 * - Landing, directory, and category discovery pages are prerendered at build time.
 * - High-cardinality parameterized vendor/product detail pages render on-demand via SSR.
 * - Interactive WebGL 3D showrooms, Virtual Try-On, cart/checkout, and fallback stay client-rendered.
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
    path: 'asset-credits',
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
    renderMode: RenderMode.Server,
  },
  {
    path: 'products/:productSlug',
    renderMode: RenderMode.Server,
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
