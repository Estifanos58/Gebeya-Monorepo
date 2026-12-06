# Gebeya 3D — Multi-Vendor Interactive Luxury Marketplace

**Gebeya 3D** is a full-stack, multi-vendor e-commerce marketplace that pairs a luxury editorial storefront with interactive **Three.js 3D showrooms**, a **3D Virtual Try-On Studio**, and a **NestJS + PostgreSQL** commerce engine.

Shoppers explore curated architectural 3D wings, inspect products as real-time glTF 2.0 models (with Draco & KTX2 compression), try wearables on 3D avatars, and check out across multiple independent vendors in a single cart—while vendors manage products, SKU-level inventory, 3D `.glb` assets, analytics, and order fulfillment from a dedicated **Vendor Studio**.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Local Development Setup](#local-development-setup)
- [Environment Configuration](#environment-configuration)
- [Deployment Architecture](#deployment-architecture)
- [Documentation Index](#documentation-index)

---

## Architecture Overview

```mermaid
flowchart TB
  subgraph Client["Browser / Search Crawlers"]
    UI["Angular 21 App<br/>(Signals, Tailwind CSS, Angular Material)"]
    Three["Three.js WebGL Engine<br/>(GLTFLoader, DRACOLoader, KTX2Loader)"]
  end

  subgraph FrontendSSR["Frontend Server (Angular SSR / Express 5)"]
    SSR["AngularNodeAppEngine<br/>(Prerender + On-Demand SSR)"]
    SEO["Dynamic /sitemap.xml & /robots.txt<br/>+ Runtime GEBEYA_API_URL Injection"]
  end

  subgraph BackendAPI["Backend API (NestJS 11)"]
    Auth["Auth & RBAC<br/>(JWT + Rotated Refresh Tokens)"]
    Catalog["Catalog, Categories & Stores"]
    Orders["Cart, Multi-Vendor Order Splitting & Inventory Locking"]
    Payments["Payments & HMAC Webhook Verification"]
    Studio["Vendor Studio, 3D Asset Validation & Engagement"]
  end

  subgraph DataAndExternal["Data, Storage & External Services"]
    PG[("PostgreSQL / Neon<br/>(TypeORM, 27 Entities)")]
    Cloud["Cloudinary / Local Disk<br/>(.glb 3D Models, resource_type: raw)"]
    Chapa["Chapa / Stripe<br/>Payment Gateways"]
    SMTP["Nodemailer / SMTP<br/>(OTP & Password Reset)"]
  end

  Client <-->|HTTPS / Hydration| FrontendSSR
  UI <-->|REST + Credentials| BackendAPI
  Three -->|Fetch .glb / Draco / KTX2| Cloud
  Three -->|Static Assets| FrontendSSR
  BackendAPI <-->|TypeORM / Pooled & Direct| PG
  Studio -->|Upload / Delete .glb| Cloud
  Payments <-->|Initialize / Verify / Webhooks| Chapa
  Auth -->|Transactional Email| SMTP
```

---

## Key Features

### Shopper Experience
- **Grand Atrium & Vendor 3D Showrooms**: Interactive Three.js environments (`HomeAtriumPage`, `VendorShowroomPage`) with quality tiers (`high`, `balanced`, `lite`), hotspot navigation, and automatic 2D fallback when WebGL is unavailable.
- **Product Discovery & 3D Inspection**: Category discovery, vendor directory, side-by-side product comparison, model photography angles, variant swatch tinting, and interactive 3D inspection (`ProductDetailPage`).
- **3D Virtual Try-On Studio**: Mix and match curated wearable garments across slots (`outerwear`, `dress`, `top`, `bottom`, `footwear`, `bags`, `jewelry`, `timepiece`, `accessory`) on 3D avatars and save outfit looks (`TryOnStudioPage`).
- **Multi-Vendor Cart & Checkout**: Persistent cart across guest and authenticated sessions (`CartStore`), atomic SKU stock checks, multi-vendor order splitting (`CustomerOrder` → per-vendor `VendorOrder` slices), and Chapa/Stripe payment integration.
- **Community & Engagement**: Verified-purchase product reviews, product Q&A (answered by owning vendors), wishlists, and recently viewed history.

### Role-Based Portals
- **Customer Portal (`/account`)**: Profile management, saved delivery addresses, order tracking, and wishlist management.
- **Vendor Onboarding & Studio (`/vendor/onboarding`, `/vendor/dashboard/*`)**: Application review workflow, product & variant/SKU editor, `.glb` 3D asset upload and glTF 2.0 binary validation, SKU inventory adjustments with audit logs, order fulfillment status updates, and notifications.
- **Admin Console (`/admin`)**: Vendor application review (`approved`, `changes_requested`, `rejected`), user/store moderation (ban/unban), category management, and system activity logs.
- **Delivery Courier Portal (`/delivery`)**: Assigned shipment queue and fulfillment status transitions (`shipped` → `delivered`).

> **Note on Current Limitations:** See [REPORT.md](REPORT.md) for the latest frontend/backend integration audit, including known items such as payment-initialization retry UX, client-side synthetic baselines in parts of Vendor Analytics, and `Vendor3dAsset.linkedProductIds` synchronization.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Angular 21 (`@angular/ssr`, `@angular/material`, `@angular/cdk`), TypeScript 5.9, Tailwind CSS 4, Three.js 0.187, `gltf-transform`, Vitest, Playwright |
| **Backend** | NestJS 11, TypeScript 5.7, TypeORM 0.3.25, PostgreSQL (`pg`), `class-validator`, `@nestjs/cqrs`, `@nestjs/throttler`, `@nestjs/swagger`, Jest, Supertest |
| **3D & Media** | glTF 2.0 (`.glb`), Draco & Basis/KTX2 decoders, Cloudinary (`resource_type: 'raw'`), Sharp |
| **Payments & Auth** | Chapa (HMAC-SHA256 webhooks), Stripe, JWT access tokens + SHA-256 hashed rotating refresh tokens, bcrypt, Nodemailer |

---

## Project Structure

```text
Gebeya-Monorepo/
├── backend/                     # NestJS 11 REST API + TypeORM + PostgreSQL
│   ├── docs/                    # API_CONTRACTS.md & DATA_MAPPING.md
│   ├── src/
│   │   ├── admin/               # Admin moderation & vendor application review
│   │   ├── auth/                # Signup, login, JWT/refresh rotation, OTP, addresses
│   │   ├── cart/                # Persistent multi-vendor cart
│   │   ├── category/            # Marketplace categories & 3D gateway metadata
│   │   ├── common/              # Guards, decorators, mappers, env validation
│   │   ├── database/            # TypeORM data-source, 3 migrations, demo seeder
│   │   ├── engagement/          # Reviews, Q&A, wishlist, recently viewed, wearables/outfits
│   │   ├── entities/            # 27 TypeORM entities
│   │   ├── order/               # Multi-vendor checkout, SKU locking, delivery portal
│   │   ├── payment/             # Chapa/Stripe initialization, verification & webhooks
│   │   ├── product/             # Product, variant & SKU CRUD + inventory adjustments
│   │   ├── storage/             # LocalStorageProvider & CloudinaryStorageProvider
│   │   ├── store/               # Public storefronts & vendor applications
│   │   └── vendor-studio/       # 3D asset upload/validation, logs, notifications, analytics
│   └── test/                    # Jest E2E tests
├── frontend/                    # Angular 21 SSR + Three.js application
│   ├── public/                  # Favicons, manifest, robots.txt, 3D models, decoders, PBR textures
│   ├── scripts/                 # 3D asset build, photo render & verification scripts
│   └── src/
│       ├── app/
│       │   ├── components/      # Shared UI, drawers, 3D product viewer, cards
│       │   ├── data/            # Seeded catalog & try-on fallback fixtures
│       │   ├── guards/          # Role-based route guards
│       │   ├── models/          # TypeScript interfaces & API contracts
│       │   ├── pages/           # 27 standalone page components (public, auth, account, vendor, admin, delivery)
│       │   ├── services/        # ApiClientService, AuthStore, CatalogRepository, CartStore, SeoService, TryOnStore
│       │   └── showroom/        # Three.js engines, materials, textures & resource cache
│       ├── index.html           # Base HTML shell with Gebeya branding & OG defaults
│       └── server.ts            # Express 5 SSR handler, dynamic /sitemap.xml & /robots.txt
├── docs/                        # Extended architecture & workflow documentation
├── README.md                    # Root monorepo documentation
└── REPORT.md                    # Second-pass frontend/backend integration audit
```

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 20.x`
- **npm** or **pnpm** (backend scripts reference `pnpm run typeorm` for TypeORM CLI helpers)
- **PostgreSQL** `>= 15` (local instance or Neon PostgreSQL)

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Configure `DATABASE_URL` (and `DATABASE_DIRECT_URL` if using Neon), `JWT_SECRET`, and `JWT_REFRESH_SECRET` in `backend/.env`, then run migrations and start the API:

```bash
# Run database migrations (synchronize is disabled in all environments)
npm run migration:run

# Optional: seed deterministic demo data (blocked in NODE_ENV=production)
DEMO_SEED_ENABLED=true npm run seed:demo

# Start NestJS in watch mode (http://localhost:3000, Swagger at /api-docs)
npm run start:dev
```

### 2. Frontend Setup

```bash
cd frontend
npm install

# Start Angular dev server (http://localhost:4200)
npm start
```

By default, `frontend` connects to `http://localhost:3000`. In SSR production mode (`npm run serve:ssr:app`), set `GEBEYA_API_URL` (or `PUBLIC_API_URL` / `API_URL`) to inject `window.__GEBEYA_API_URL__` at runtime.

---

## Environment Configuration

See [backend/README.md](backend/README.md#environment-variables) and `backend/.env.example` for the complete list of backend environment variables (`DATABASE_URL`, `DATABASE_DIRECT_URL`, `STORAGE_PROVIDER`, `CLOUDINARY_*`, `JWT_*`, `CHAPA_*`, `STRIPE_*`, `CORS_ORIGINS`, `DEMO_SEED_ENABLED`).

Frontend SSR runtime variables (`frontend/src/server.ts`):
- `GEBEYA_API_URL` (or `PUBLIC_API_URL` / `API_URL`): Backend API origin injected into SSR HTML and used by `/sitemap.xml`.
- `PUBLIC_SITE_URL` (or `SITE_URL`): Optional canonical site origin override for `/robots.txt` and `/sitemap.xml`.
- `PORT`: SSR Express server port (default `4000`).

---

## Deployment Architecture

```mermaid
flowchart LR
  User["Shopper / Vendor / Crawler"] --> Vercel["Vercel<br/>(Angular 21 SSR + Static Assets)"]
  Vercel -->|"REST API (HTTPS + Cookies/Bearer)"| Render["Render<br/>(NestJS 11 API)"]
  Vercel -->|"Dynamic /sitemap.xml Fetch"| Render
  Render -->|"DATABASE_URL (Pooled)"| NeonPool["Neon PostgreSQL<br/>PgBouncer Pooler"]
  CI["Migrations / Seeding"] -->|"DATABASE_DIRECT_URL (Direct)"| NeonDirect["Neon PostgreSQL<br/>Direct Connection"]
  Render -->|"Upload .glb (resource_type: raw)"| Cloudinary["Cloudinary CDN"]
  User -->|"Fetch .glb 3D Models"| Cloudinary
  Render <-->|"Checkout & Webhooks"| Chapa["Chapa / Stripe"]
```

- **Frontend (Vercel)**: Builds with `npm run build` (`@angular/build:application` with `outputMode: "server"`), serving prerendered pages, on-demand SSR pages, dynamic `/sitemap.xml` & `/robots.txt`, and static 3D assets/icons.
- **Backend (Render)**: Runs `npm run migration:run` against `DATABASE_DIRECT_URL`, builds with `npm run build`, and serves `npm run start:prod` with `NODE_ENV=production`, `STORAGE_PROVIDER=cloudinary`, and `DEMO_SEED_ENABLED=false`.
- **Database (Neon PostgreSQL)**: Uses pooled `DATABASE_URL` for runtime queries and direct `DATABASE_DIRECT_URL` for TypeORM CLI migrations.
- **3D Storage (Cloudinary)**: Stores vendor-uploaded `.glb` models under `CLOUDINARY_FOLDER` (`gebeya/models`) with `resource_type: 'raw'`.

---

## Documentation Index

- [Backend Documentation](backend/README.md) — NestJS modules, RBAC, 27-entity ER diagram, workflows, migrations, Cloudinary, and Chapa webhooks.
- [Frontend Documentation](frontend/README.md) — Angular 21 SSR/hybrid rendering, Three.js showroom, Virtual Try-On, SEO, and branding.
- [API Contracts](backend/docs/API_CONTRACTS.md) — Endpoint reference across all controllers.
- [Frontend-to-Backend Data Mapping](backend/docs/DATA_MAPPING.md) — Entity-to-model mapping and deterministic UUID strategy.
- [Integration Audit Report](REPORT.md) — Second-pass end-to-end integration audit and known gaps.
