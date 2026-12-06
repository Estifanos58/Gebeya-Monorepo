# Gebeya 3D — Frontend Application (Angular 21 + SSR + Three.js)

The Gebeya frontend is an **Angular 21** standalone application using **signal-based state management**, **hybrid SSR/prerendering** (`@angular/ssr` + Express 5), **Tailwind CSS 4**, **Angular Material**, and **Three.js** for real-time 3D showrooms and virtual try-on.

---

## Architecture Overview

```mermaid
flowchart TB
  subgraph Browser["Client Browser"]
    Router["Angular Router (27 Standalone Pages)"]
    Stores["Signal Stores<br/>(CatalogRepository, AuthStore, CartStore, TryOnStore, ShowroomStore)"]
    Three["Three.js WebGL Engines<br/>(ShowroomEngine, ProductViewerEngine, Card3dPreviewPool)"]
    Loader["AssetLoader<br/>(GLTFLoader + DRACOLoader + KTX2Loader + LRU Cache)"]
  end

  subgraph SSR["Express 5 SSR Server (src/server.ts)"]
    Engine["AngularNodeAppEngine"]
    CrawlerEndpoints["GET /robots.txt & GET /sitemap.xml"]
    RuntimeEnv["Runtime Window Injection<br/>(window.__GEBEYA_API_URL__)"]
  end

  subgraph Backend["NestJS Backend API"]
    REST["REST Endpoints<br/>(/auth, /categories, /vendors, /product, /cart, /order, /payment, /engagement, /vendor-studio)"]
  end

  Router --> Stores
  Router --> Three
  Three --> Loader
  Stores -->|"ApiClientService + authInterceptor<br/>(Bearer + Cookies + Single-Flight Refresh)"| REST
  SSR --> Engine
  SSR --> CrawlerEndpoints
  SSR --> RuntimeEnv
  CrawlerEndpoints -->|"Live Catalog Fetch (3s timeout + Mock Fallback)"| REST
```

---

## Hybrid Rendering & Routes

Routing is defined in [`src/app/app.routes.ts`](src/app/app.routes.ts) and hybrid rendering modes are configured in [`src/app/app.routes.server.ts`](src/app/app.routes.server.ts):

| Route | Render Mode | Access / Guard | Indexable |
| --- | --- | --- | --- |
| `/` | `Prerender` | Public | Yes (`WebSite`, `Organization`) |
| `/stores` | `Prerender` | Public | Yes (`CollectionPage`, `BreadcrumbList`) |
| `/asset-credits` | `Prerender` | Public | Yes (`BreadcrumbList`) |
| `/categories/:categorySlug` | `Prerender` | Public (all category slugs) | Yes (`CollectionPage`, `BreadcrumbList`) |
| `/stores/:vendorSlug` | `Server` (SSR) | Public | Yes (`Store`, `BreadcrumbList`) |
| `/products/:productSlug` | `Server` (SSR) | Public | Yes (`Product`, `BreadcrumbList`) |
| `/stores/:vendorSlug/showroom` | `Client` | Public (WebGL 3D) | `noindex, follow` |
| `/try-on`, `/try-on/:productSlug` | `Client` | Public (WebGL 3D) | `noindex, follow` |
| `/compare` | `Client` | Public | `noindex, follow` |
| `/cart`, `/checkout` | `Client` | Public / Auth for checkout | `noindex, nofollow` |
| `/auth/login`, `/auth/signup`, `/auth/forgot-password` | `Client` | Public | `noindex, nofollow` |
| `/account` | `Client` | `authGuard` | `noindex, nofollow` |
| `/vendor/onboarding` | `Client` | `vendorOnboardingGuard` | `noindex, nofollow` |
| `/vendor/dashboard/*` | `Client` | `vendorApprovedGuard` | `noindex, nofollow` |
| `/admin` | `Client` | `adminGuard` | `noindex, nofollow` |
| `/delivery` | `Client` | `deliveryGuard` | `noindex, nofollow` |
| `**` | `Client` | Public 404 | `noindex, nofollow` |

---

## 3D Showroom, Product Catalog & Virtual Try-On

### 3D Showroom (`src/app/showroom/`)
- **Engines**: `ShowroomEngine` (multi-wing Grand Atrium & vendor showrooms), `ProductViewerEngine` (single-product orbital stage), and `Card3dPreviewPool` (pooled offscreen renderer for catalog cards).
- **Asset Pipeline (`AssetLoader`)**: Uses `GLTFLoader`, `DRACOLoader` (`/assets/decoders/draco/`), and `KTX2Loader` (`/assets/decoders/basis/`) with reference-counted LRU caching and abort-signal support.
- **Resilience**: `ShowroomStore` adapts quality (`high`, `balanced`, `lite` via `render-quality.ts`) and switches cleanly to a 2D browse fallback if WebGL context creation fails or is lost.

### Product Catalog (`CatalogRepository`)
- Hydrates `/categories`, paginated `/vendors`, and `/product` from the backend API, normalizes asset URLs via `ApiClientService.resolveAssetUrl`, and falls back to `MOCK_VENDORS` / `MOCK_PRODUCTS` (`src/app/data/mock-catalog.ts`) when the remote API is unreachable.

### Virtual Try-On (`TryOnStore`)
- Combines `/engagement/wearables` (with `buildWearableGarmentCatalog` fallback) and vendor 3D wearable products across garment slots.
- Supports `?look=` query-string serialization, shoe size system toggling, studio model photo angles (`ModelPhotoGallery`), and authenticated saved outfits (`/engagement/outfits`).

---

## SEO & Gebeya Branding

- **`SeoService` (`src/app/services/seo.service.ts`)**: Dynamically updates `<title>`, `<meta name="description">`, `<meta name="robots">`, `<link rel="canonical">` (stripping query params/hashes), Open Graph (`og:*`), Twitter Card (`twitter:*`), and Schema.org JSON-LD (`Organization`, `WebSite`, `Product`, `Store`, `CollectionPage`, `BreadcrumbList`) during both SSR and client navigation.
- **Dynamic Sitemap & Robots (`src/server.ts`)**:
  - `GET /robots.txt`: Disallows private/authenticated/utility routes and points to `<origin>/sitemap.xml` (with a static fallback at `public/robots.txt`).
  - `GET /sitemap.xml`: Fetches published products, non-banned vendors, and categories from the backend API (falling back to the built-in catalog if offline) and emits only public indexable URLs.
- **Gebeya Browser Icons (`public/` & `src/index.html`)**:
  - `favicon.svg`, `favicon.ico` (16/32/48), `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `og-image.png` (1200×630), and `manifest.webmanifest` using Gebeya's obsidian (`#171513`), travertine (`#F4F1EC`), and antique brass (`#B08948` / `#C9A259`) palette.

---

## Authentication & API Integration

- **Base URL Resolution (`ApiClientService`)**:
  1. `window.__GEBEYA_API_URL__` (injected by `src/server.ts` from `GEBEYA_API_URL`, `PUBLIC_API_URL`, or `API_URL`)
  2. `<meta name="gebeya-api-url" content="...">`
  3. `DEFAULT_MARKETPLACE_API_CONFIG.apiBaseUrl` (`http://localhost:3000`)
- **Token Refresh (`authInterceptor`)**: Attaches `withCredentials: true` and `Authorization: Bearer <token>`, performing single-flight `/auth/refresh-token` rotation on `401` responses.

---

## Scripts, Testing & Deployment

```bash
# Development server (http://localhost:4200)
npm start

# Production build (browser + SSR server bundles under dist/app/)
npm run build

# Serve production SSR bundle (default port 4000)
GEBEYA_API_URL=https://your-backend.onrender.com npm run serve:ssr:app

# Lint & Unit Tests (Vitest)
npm run lint
npm test

# End-to-End Tests (Playwright)
npm run test:e2e

# 3D Asset Verification
npm run assets:verify
```

### Vercel Deployment
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Environment Variables**: Set `GEBEYA_API_URL` (to your Render backend URL) and optionally `PUBLIC_SITE_URL` (to your production frontend origin).
