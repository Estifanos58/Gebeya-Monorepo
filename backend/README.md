# Gebeya Multi-Vendor Marketplace — Backend API

NestJS + PostgreSQL + TypeORM backend modernized to match the full Gebeya 3D marketplace domain (`apps/frontend`).

## Key Capabilities

- **Authentication & Accounts**: JWT access + rotated hashed refresh tokens (HTTP-only cookies and Bearer header), logout, password recovery, OTP verification, saved delivery addresses, and strict role enforcement (`customer`, `vendor`, `admin`, `delivery`). Public signup only permits `customer` or `vendor`.
- **Vendor Onboarding**: Vendor application workflow (`pending_review` -> `approved` / `changes_requested` / `rejected`). Storefronts are only provisioned upon admin approval.
- **Public Catalog & 3D Metadata**: Unauthenticated access to categories (with 3D atrium gateway/camera coordinates), vendor storefronts, published products, variants, SKUs, GLB/LOD asset references, model photography metadata, and curated wearable garments.
- **SKU-Level Inventory & Concurrency**: Pessimistic row-level locking (`pessimistic_write`) during multi-vendor checkout and inventory adjustments, full `InventoryLog` audit trail, and automatic low-stock `VendorNotification` alerts.
- **Multi-Vendor Checkout & Fulfillment**: Parent `CustomerOrder` split into per-vendor `VendorOrder` fulfillment slices with `OrderItem`s and status timelines.
- **Payments & Webhooks**: Server-computed totals, `idempotencyKey` support, HMAC-SHA256 Chapa webhook signature verification (`CHAPA_WEBHOOK_SECRET`), and idempotent processing.
- **Engagement & Try-On**: Server-verified-purchase reviews, product Q&A (with owning-vendor answer enforcement), wishlists, recently viewed items, and saved try-on outfits.
- **Vendor Studio**: Inventory logs, notifications, customer activity events, 3D asset metadata registry (rejecting transient `blob:`/`indexeddb:` URLs), and analytics separating real order-derived metrics from simulated baselines.

## Documentation

- [Frontend-to-Backend Data Mapping](docs/DATA_MAPPING.md)
- Swagger/OpenAPI UI: `GET /api-docs` when running the server.

## Environment Variables

Copy `.env.example` to `.env` and configure:

- `NODE_ENV` (`development` | `test` | `production`)
- `PORT` (default `3000`)
- **Database (Neon PostgreSQL or Local PostgreSQL)**:
  - `DATABASE_URL`: Pooled connection string (e.g. Neon `-pooler` host) used for normal application traffic.
  - `DATABASE_DIRECT_URL`: Direct (non-pooled) connection string used by TypeORM CLI migrations (`migration:run`, `migration:revert`, `migration:show`) and `seed:demo`. Falls back to `DATABASE_URL` when unset (e.g. local PostgreSQL).
  - `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`: Discrete fallback variables for local PostgreSQL.
  - `DATABASE_SSL` (`true` | `false`): Enables PostgreSQL SSL/TLS (also auto-detected for `.neon.tech` or `sslmode=require`).
- **File Storage (Local or Cloudinary)**:
  - `STORAGE_PROVIDER` (`local` | `cloudinary`, default `local`): Use `local` in development and `cloudinary` in deployed environments. When `cloudinary` is configured, failures never silently fall back to local disk.
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Required when `STORAGE_PROVIDER=cloudinary` (kept strictly on the backend).
  - `CLOUDINARY_FOLDER` (default `gebeya/models`): Target Cloudinary folder for uploaded `.glb` 3D assets (`resource_type: 'raw'`).
  - `UPLOAD_MAX_GLB_BYTES` (default `15728640` / 15 MB): Configurable maximum `.glb` upload size in bytes.
- `JWT_SECRET`, `JWT_REFRESH_SECRET` (minimum 16 characters)
- `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`
- `DEMO_SEED_ENABLED` (`true` only in development/demo when running `seed:demo`)

## Deployment Checklist (Neon + Cloudinary)

1. Set `NODE_ENV=production`, `DATABASE_URL` (Neon pooled), `DATABASE_DIRECT_URL` (Neon direct), `DATABASE_SSL=true`, `STORAGE_PROVIDER=cloudinary`, and all `CLOUDINARY_*`, `JWT_*`, and `CHAPA_*` secrets.
2. Keep `DEMO_SEED_ENABLED=false` (demo seeding is blocked in `NODE_ENV=production`).
3. Run `npm run migration:run` before starting the server (`synchronize` is always `false`).
4. Build and start: `npm run build && npm run start:prod` (compiled entry is `dist/backend/src/main.js` or `dist/main.js` depending on `tsconfig`).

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

## Demo Data Seeding

Export the latest frontend catalog snapshot (optional, snapshot is committed under `src/database/seeds/fixtures/`):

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

## Testing & Verification

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Production build
npm run build
```
