# Gebeya Multi-Vendor Marketplace — Backend API

NestJS 11 + PostgreSQL + TypeORM 0.3 backend powering the Gebeya 3D multi-vendor marketplace (`frontend/`).

---

## Table of Contents

- [Key Capabilities](#key-capabilities)
- [Module & Component Architecture](#module--component-architecture)
- [Authentication & Authorization](#authentication--authorization)
- [Database ER Diagram (27 TypeORM Entities)](#database-er-diagram-27-typeorm-entities)
- [Core Workflows](#core-workflows)
  - [Authentication & Vendor Onboarding](#1-authentication--vendor-onboarding)
  - [Product Publishing & SKU Inventory Locking](#2-product-publishing--sku-inventory-locking)
  - [Multi-Vendor Checkout, Order Splitting & Payment](#3-multi-vendor-checkout-order-splitting--payment)
  - [3D Asset Upload & Delivery](#4-3d-asset-upload--delivery)
- [Environment Variables](#environment-variables)
- [Database Migrations](#database-migrations)
- [Demo Data Seeding](#demo-data-seeding)
- [Testing & Verification](#testing--verification)
- [Deployment Checklist (Render + Neon + Cloudinary)](#deployment-checklist-render--neon--cloudinary)
- [Documentation Links](#documentation-links)

---

## Key Capabilities

- **Authentication & Accounts**: JWT access tokens (`1h`) + SHA-256 hashed rotating refresh tokens (`15d`) via HTTP-only cookies and `Authorization: Bearer` headers, logout, password recovery, email OTP verification, saved delivery addresses, and role enforcement (`customer`, `vendor`, `admin`, `delivery`). Public signup only permits `customer` or `vendor`.
- **Vendor Onboarding**: Vendor application workflow (`pending_review` → `approved` / `changes_requested` / `rejected`). Storefronts (`Store`) are provisioned transactionally only upon admin approval.
- **Public Catalog & 3D Metadata**: Unauthenticated access to categories (with 3D atrium gateway/camera coordinates), vendor storefronts, published products, variants, SKUs, GLB/LOD asset references, model photography metadata, and curated wearable garments.
- **SKU-Level Inventory & Concurrency**: Pessimistic row-level locking (`pessimistic_write`) in sorted SKU ID order during multi-vendor checkout and inventory adjustments, full `InventoryLog` audit trail, and automatic low-stock `VendorNotification` alerts.
- **Multi-Vendor Checkout & Fulfillment**: Parent `CustomerOrder` split into per-vendor `VendorOrder` fulfillment slices with `OrderItem`s, courier assignment (`assignedDeliveryUser`), and status timelines.
- **Payments & Webhooks**: Server-computed totals, composite `(user, customerOrder, idempotencyKey)` deduplication, HMAC-SHA256 Chapa webhook signature verification (`CHAPA_WEBHOOK_SECRET`) over raw request body, Stripe support, and non-production mock checkout fallback.
- **Engagement & Try-On**: Server-computed `verifiedPurchase` reviews, product Q&A (owning-vendor answer enforcement), wishlists, recently viewed items, and saved try-on outfits.
- **Vendor Studio & 3D Storage**: Inventory logs, notifications, customer activity events, glTF 2.0 binary `.glb` validation, and pluggable storage (`STORAGE_PROVIDER=local|cloudinary`).

---

## Module & Component Architecture

```mermaid
flowchart TB
  subgraph Edge["HTTP Edge & Global Pipeline"]
    MW["AuthenticateMiddleware<br/>(Bearer / Cookie JWT Extraction)"]
    Guards["Global Guards:<br/>ThrottlerGuard -> JwtAuthGuard -> RoleGuard"]
    Pipes["ValidationPipe + Swagger (/api-docs)"]
  end

  subgraph Modules["NestJS Domain Modules"]
    AuthM["AuthModule<br/>(/auth)"]
    AdminM["AdminModule<br/>(/admin)"]
    StoreM["StoreModule<br/>(/store, /vendors)"]
    CatM["CategoryModule<br/>(/categories)"]
    ProdM["ProductModule<br/>(/product, /products)"]
    CartM["CartModule<br/>(/cart)"]
    OrderM["OrderModule<br/>(/order, /orders)"]
    PayM["PaymentModule<br/>(/payment)"]
    EngM["EngagementModule<br/>(/engagement)"]
    StudioM["VendorStudioModule<br/>(/vendor-studio)"]
    CommentM["CommentModule<br/>(/comment)"]
  end

  subgraph SharedInfra["Shared & Infrastructure Modules"]
    EntityM["EntityModule<br/>(27 TypeORM Entities)"]
    StorageM["StorageModule<br/>(LocalStorageProvider | CloudinaryStorageProvider)"]
    MailM["MailModule<br/>(Nodemailer SMTP)"]
    ActM["ActivityLogModule"]
  end

  MW --> Guards --> Modules
  Modules --> EntityM
  StudioM --> StorageM
  AuthM --> MailM
  AdminM --> ActM
```

---

## Authentication & Authorization

1. **Middleware (`AuthenticateMiddleware`)**: Applied to all routes (`*`). Extracts JWT from `Authorization: Bearer <token>` first, then `req.cookies.accessToken`. Verifies with `JWT_SECRET`, loads `User` + `Store`, and attaches `req.user`, `req.userId`, and `req.userRole` if `!user.banned && user.isActive`.
2. **Global Guards (`APP_GUARD`)**:
   - `ThrottlerGuard`: Rate limits requests (`20 req/1s`, `200 req/60s`).
   - `JwtAuthGuard`: Bypasses routes decorated with `@Public()`; otherwise requires an active, non-banned `req.user`.
   - `RoleGuard`: Checks `@Roles([...])` metadata (normalizing legacy `merchant` → `vendor`).
3. **Refresh Token Rotation**: `Credentials.refreshToken` stores the SHA-256 hash of the refresh token. `POST /auth/refresh-token` validates `tokenType === 'refresh'`, matches the hash in PostgreSQL, and rotates both access and refresh tokens.

---

## Database ER Diagram (27 TypeORM Entities)

```mermaid
erDiagram
  User ||--|| Credentials : "has"
  User ||--o| Store : "owns"
  User ||--o{ SavedAddress : "saves"
  User ||--o{ VendorApplication : "submits"
  User ||--o{ Cart : "owns"
  User ||--o{ CustomerOrder : "places"
  User ||--o{ Payment : "initiates"
  User ||--o{ WishlistItem : "saves"
  User ||--o{ RecentlyViewedItem : "views"
  User ||--o{ SavedTryOnOutfit : "saves"
  User ||--o{ ProductReview : "writes"
  User ||--o{ ProductQuestion : "asks"
  User ||--o{ Comment : "posts"

  Store ||--o{ Product : "lists"
  Store ||--o{ VendorOrder : "fulfills"
  Store ||--o{ Vendor3dAsset : "uploads"
  Store ||--o{ WearableGarment : "offers"
  Store ||--o{ InventoryLog : "audits"
  Store ||--o{ VendorNotification : "receives"
  Store ||--o{ CustomerActivityEvent : "tracks"
  Store ||--o{ VendorApplication : "provisioned_from"

  Category ||--o{ Product : "categorizes"

  Product ||--o{ ProductVariant : "has"
  Product ||--o{ ProductSkus : "stocks"
  Product ||--o{ WearableGarment : "maps_to"
  Product ||--o{ ProductReview : "receives"
  Product ||--o{ ProductQuestion : "receives"
  Product ||--o{ WishlistItem : "in"
  Product ||--o{ RecentlyViewedItem : "in"

  ProductVariant ||--o{ ProductSkus : "defines"

  Cart ||--o{ CartItem : "contains"
  ProductSkus ||--o{ CartItem : "referenced_by"

  CustomerOrder ||--o{ VendorOrder : "splits_into"
  CustomerOrder ||--o{ Payment : "paid_via"
  VendorOrder ||--o{ OrderItem : "contains"
  User ||--o{ VendorOrder : "delivers (assignedDeliveryUser)"
  ProductSkus ||--o{ OrderItem : "purchased_sku"
```

> `ActivityLog` (`activity_log`) is a standalone audit table for system/admin events (`info | warning | error`).

---

## Core Workflows

### 1. Authentication & Vendor Onboarding

```mermaid
sequenceDiagram
  actor U as User
  participant FE as Angular Frontend
  participant Auth as AuthController / Handler
  participant Store as StoreController
  participant Admin as AdminController
  participant DB as PostgreSQL

  U->>FE: Sign up (customer or vendor)
  FE->>Auth: POST /auth/signup
  Auth->>DB: Create User + bcrypt Credentials
  Auth-->>FE: Set HTTP-only cookies + accessToken
  U->>FE: Submit Store Application
  FE->>Store: POST /vendors/applications
  Store->>DB: Insert VendorApplication (pending_review)
  U->>FE: Admin reviews application
  FE->>Admin: POST /admin/vendor-applications/:id/review (approved)
  Admin->>DB: Tx: Update Application + Create/Verify Store + Upgrade User role -> vendor
```

### 2. Product Publishing & SKU Inventory Locking

```mermaid
flowchart LR
  V["Vendor Studio"] -->|"POST /product"| Tx1["DB Transaction"]
  Tx1 --> Verify["Verify Store isVerified & !banned"]
  Verify --> Create["Insert Product + ProductVariants + ProductSkus"]
  Create --> Sync["Link Vendor3dAsset & WearableGarment (if wearable)"]

  V -->|"POST /product/:id/inventory/adjust"| Tx2["DB Transaction"]
  Tx2 --> Lock["SELECT ... FOR UPDATE (pessimistic_write on ProductSkus)"]
  Lock --> Guard{"newQty >= 0?"}
  Guard -- No --> Reject["400 Bad Request"]
  Guard -- Yes --> Update["Update ProductSkus + Recalc ProductVariant stock"]
  Update --> Log["Write InventoryLog"]
  Log --> Low{"newQty <= lowStockThreshold?"}
  Low -- Yes --> Notif["Create LOW_STOCK VendorNotification"]
```

### 3. Multi-Vendor Checkout, Order Splitting & Payment

```mermaid
sequenceDiagram
  actor C as Customer
  participant Order as OrderService
  participant DB as PostgreSQL
  participant Pay as PaymentService
  participant GW as Chapa / Stripe

  C->>Order: POST /order
  Order->>DB: Tx: Lock Cart SKUs (sorted IDs, pessimistic_write)
  Order->>DB: Validate stock & store status, deduct SKU qty, write InventoryLog
  Order->>DB: Create CustomerOrder + split into per-store VendorOrder & OrderItems
  Order->>DB: Create VendorNotification (ORDER) + CustomerActivityEvent, clear Cart
  C->>Pay: POST /payment/chapa/initialize (orderId, idempotencyKey)
  Pay->>DB: Compute total server-side, deduplicate (user, order, idempotencyKey)
  Pay->>GW: Initialize Checkout
  GW-->>C: Redirect to checkout_url
  GW->>Pay: POST /payment/chapa/webhook (HMAC-SHA256 signature)
  Pay->>DB: Verify signature over rawBody, lock Payment, mark PAID idempotently
```

### 4. 3D Asset Upload & Delivery

```mermaid
flowchart LR
  Upload["POST /vendor-studio/assets-3d/upload<br/>(multipart .glb)"] --> Validate["Check .glb ext, <= UPLOAD_MAX_GLB_BYTES,<br/>glTF 2.0 magic (0x46546C67) & JSON chunk"]
  Validate --> Switch{"STORAGE_PROVIDER"}
  Switch -- local --> Local["LocalStorageProvider<br/>Write UPLOADS_DIR/models/uuid.glb"]
  Switch -- cloudinary --> Cloud["CloudinaryStorageProvider<br/>Upload resource_type: 'raw' to CLOUDINARY_FOLDER"]
  Local --> Persist["Save Vendor3dAsset<br/>(storageProvider, publicId, assetUrl, validationReport)"]
  Cloud --> Persist
```

> **Note:** In `StoreController`, `DELETE /vendors/:id` dispatches `DeleteStoreCommand` via CQRS, which currently has no registered command handler. See [REPORT.md](../REPORT.md) for current integration audit notes.

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

- `NODE_ENV` (`development` | `test` | `production`)
- `PORT` (default `3000`)
- `PUBLIC_URL`, `BASE_URL`, `FRONTEND_URL`, `CORS_ORIGINS`
- **Database (Neon PostgreSQL or Local PostgreSQL)**:
  - `DATABASE_URL`: Pooled connection string (e.g. Neon `-pooler` host) used for normal application traffic.
  - `DATABASE_DIRECT_URL`: Direct (non-pooled) connection string used by TypeORM CLI migrations (`migration:run`, `migration:revert`, `migration:show`) and `seed:demo`. Falls back to `DATABASE_URL` when unset.
  - `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`: Discrete fallback variables for local PostgreSQL.
  - `DATABASE_SSL` (`true` | `false`): Enables PostgreSQL SSL/TLS (auto-detected for `.neon.tech` or `sslmode=require`).
- **File Storage (Local or Cloudinary)**:
  - `STORAGE_PROVIDER` (`local` | `cloudinary`, default `local`): Use `local` in development and `cloudinary` in deployed environments. When `cloudinary` is configured, failures never silently fall back to local disk.
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Required when `STORAGE_PROVIDER=cloudinary`.
  - `CLOUDINARY_FOLDER` (default `gebeya/models`): Target Cloudinary folder for uploaded `.glb` 3D assets (`resource_type: 'raw'`).
  - `UPLOAD_MAX_GLB_BYTES` (default `15728640` / 15 MB): Maximum `.glb` upload size in bytes.
- **Auth & Email**: `JWT_SECRET`, `JWT_REFRESH_SECRET` (minimum 16 characters), `GMAIL_HOST`, `GMAIL_PORT`, `GMAIL_USER`, `GMAIL_PASSWORD`
- **Payments**: `CHAPA_INITIALIZER`, `CHAPA_VERIFY_URL`, `CHAPA_PUBLIC_KEY`, `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- **Seeding**: `DEMO_SEED_ENABLED` (`true` only in development/demo when running `seed:demo`), `DEMO_SEED_PASSWORD`

---

## Database Migrations

`synchronize` is **disabled (`false`)** in all environments.

```bash
# Run all pending migrations against PostgreSQL
npm run migration:run

# Check migration status
npm run migration:show

# Revert the most recent migration
npm run migration:revert
```

Current migrations under `src/database/migrations/`:
1. `1764300000000-ModernizeGebeyaMarketplaceSchema.ts`
2. `1764400000000-AlignmentAndDeliveryAuth.ts`
3. `1764500000000-Add3dAssetStorageProviderAndPublicId.ts`

---

## Demo Data Seeding

Export the latest frontend catalog snapshot (optional; snapshot is committed under `src/database/seeds/fixtures/`):

```bash
npm run seed:export-fixtures
```

Run the idempotent demo seeder (requires `NODE_ENV !== 'production'` and `DEMO_SEED_ENABLED=true`):

```bash
DEMO_SEED_ENABLED=true npm run seed:demo
```

Safety guarantees:
- Deterministic UUIDs + upserts make repeated runs idempotent without duplicates.
- All seeded demo passwords are hashed with bcrypt (never stored in plaintext).
- No default admin account is created.
- Seeded accounts, orders, reviews, and notifications are explicitly flagged (`isSimulatedDemo` / `isSimulated`).
- Production startup never runs demo seeding automatically.

---

## Testing & Verification

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Lint & Production build
npm run lint
npm run build
```

---

## Deployment Checklist (Render + Neon + Cloudinary)

1. Set `NODE_ENV=production`, `DATABASE_URL` (Neon pooled), `DATABASE_DIRECT_URL` (Neon direct), `DATABASE_SSL=true`, `STORAGE_PROVIDER=cloudinary`, and all `CLOUDINARY_*`, `JWT_*`, `CORS_ORIGINS`, and `CHAPA_*` / `STRIPE_*` secrets.
2. Keep `DEMO_SEED_ENABLED=false` (demo seeding is blocked in `NODE_ENV=production`).
3. Run `npm run migration:run` before starting the server (`synchronize` is always `false`).
4. Build and start: `npm run build && npm run start:prod`.

---

## Documentation Links

- [API Contracts](docs/API_CONTRACTS.md) — Complete REST endpoint reference.
- [Frontend-to-Backend Data Mapping](docs/DATA_MAPPING.md) — TypeORM entity mapping & deterministic UUID strategy.
- Swagger/OpenAPI UI: `GET /api-docs` when running the server.
