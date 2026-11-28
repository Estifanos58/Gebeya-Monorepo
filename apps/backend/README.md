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
- `DATABASE_URL` or `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`, `DATABASE_SSL`
- `JWT_SECRET`, `JWT_REFRESH_SECRET` (minimum 16 characters)
- `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`
- `DEMO_SEED_ENABLED` (`true` only in development/demo when running `seed:demo`)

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
