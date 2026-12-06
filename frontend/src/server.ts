import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, { Request } from 'express';
import {join} from 'node:path';
import {
  MARKETPLACE_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
} from './app/data/mock-catalog';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

function resolveConfiguredApiUrl(): string {
  return (
    process.env['GEBEYA_API_URL'] ||
    process.env['PUBLIC_API_URL'] ||
    process.env['API_URL'] ||
    ''
  ).replace(/\/+$/, '');
}

function resolveSiteOrigin(req: Request): string {
  const configuredSiteUrl = (
    process.env['PUBLIC_SITE_URL'] ||
    process.env['SITE_URL'] ||
    ''
  ).replace(/\/+$/, '');
  if (configuredSiteUrl) return configuredSiteUrl;
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.length > 0
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:4000';
  return `${proto}://${host}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchSlugs(url: string, extractor: (item: Record<string, unknown>) => string | null): Promise<string[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const payload = (await res.json()) as unknown;
    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray((payload as { data?: unknown[] })?.data)
        ? (payload as { data: unknown[] }).data
        : Array.isArray((payload as { items?: unknown[] })?.items)
          ? (payload as { items: unknown[] }).items
          : [];
    return rows
      .map((row) => (row && typeof row === 'object' ? extractor(row as Record<string, unknown>) : null))
      .filter((slug): slug is string => typeof slug === 'string' && slug.length > 0);
  } catch {
    return [];
  }
}

app.get('/robots.txt', (req, res) => {
  const origin = resolveSiteOrigin(req);
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /auth',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /compare',
    'Disallow: /delivery',
    'Disallow: /try-on',
    'Disallow: /vendor/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

  res.type('text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(body);
});

app.get('/sitemap.xml', async (req, res) => {
  const origin = resolveSiteOrigin(req);
  const apiUrl = resolveConfiguredApiUrl();

  let categorySlugs: string[] = [];
  let vendorSlugs: string[] = [];
  let productSlugs: string[] = [];

  if (apiUrl) {
    [categorySlugs, vendorSlugs, productSlugs] = await Promise.all([
      fetchSlugs(`${apiUrl}/categories`, (c) => (typeof c['slug'] === 'string' ? c['slug'] : null)),
      fetchSlugs(`${apiUrl}/vendors?limit=500`, (v) =>
        v['banned'] === true ? null : typeof v['slug'] === 'string' ? v['slug'] : null,
      ),
      fetchSlugs(`${apiUrl}/product?limit=1000&status=published`, (p) =>
        p['status'] && p['status'] !== 'published'
          ? null
          : typeof p['slug'] === 'string'
            ? p['slug']
            : null,
      ),
    ]);
  }

  if (categorySlugs.length === 0) {
    categorySlugs = MARKETPLACE_CATEGORIES.map((c) => c.slug);
  }
  if (vendorSlugs.length === 0) {
    vendorSlugs = MOCK_VENDORS.map((v) => v.slug);
  }
  if (productSlugs.length === 0) {
    productSlugs = MOCK_PRODUCTS.filter((p) => !p.status || p.status === 'published').map(
      (p) => p.slug,
    );
  }

  const urls: { loc: string; changefreq: string; priority: string }[] = [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/stores`, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/asset-credits`, changefreq: 'monthly', priority: '0.3' },
    ...Array.from(new Set(categorySlugs)).map((slug) => ({
      loc: `${origin}/categories/${encodeURIComponent(slug)}`,
      changefreq: 'weekly',
      priority: '0.8',
    })),
    ...Array.from(new Set(vendorSlugs)).map((slug) => ({
      loc: `${origin}/stores/${encodeURIComponent(slug)}`,
      changefreq: 'weekly',
      priority: '0.8',
    })),
    ...Array.from(new Set(productSlugs)).map((slug) => ({
      loc: `${origin}/products/${encodeURIComponent(slug)}`,
      changefreq: 'weekly',
      priority: '0.7',
    })),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      (u) =>
        `  <url><loc>${escapeXml(u.loc)}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
    ),
    '</urlset>',
  ].join('\n');

  res.type('application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(xml);
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 * Inject runtime `GEBEYA_API_URL` / `API_URL` into HTML when configured for deployment.
 */
app.use((req, res, next) => {
  const configuredApiUrl = resolveConfiguredApiUrl();

  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) return next();
      if (
        configuredApiUrl &&
        response.headers.get('content-type')?.includes('text/html')
      ) {
        const html = await response.text();
        const escaped = configuredApiUrl.replace(/"/g, '&quot;');
        const injected = html.replace(
          '</head>',
          `<script>window.__GEBEYA_API_URL__="${escaped}";</script></head>`,
        );
        const headers = new Headers(response.headers);
        headers.delete('content-length');
        const patched = new Response(injected, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
        return writeResponseToNodeResponse(patched, res);
      }
      return writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
