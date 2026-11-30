# Gebeya — Second-Pass Frontend/Backend Integration Audit

**Audit Date:** 2026-11-29  
**Scope:** Fresh, read-only end-to-end audit of `frontend/` (Angular 21) and `backend/` (NestJS 11 + TypeORM + PostgreSQL) following Pass 1 remediation.

---

## 1. Executive Summary

Pass 1 closed the foundational integration gaps: JWT authentication with refresh/logout/password-reset/OTP, role-based access (`customer`, `vendor`, `admin`, `delivery`), persistent cart/order/Chapa payment endpoints, atomic SKU inventory deduction/restoration, multipart 3D `.glb` upload, engagement APIs (reviews, Q&A, wishlist, recently viewed, wearables, outfits), and dedicated Admin and Delivery portals.

However, tracing complete end-to-end workflows in this second pass revealed **confirmed remaining and newly discovered integration gaps**:
- **Critical:** Payment initialization failure after `POST /order` leaves an orphaned `pending` order with deducted stock and an empty cart; `CheckoutPage` displays an "Order Confirmed" receipt even when `paymentStatus === 'failed'`; and `CustomerAccountPage` provides no **Retry Payment** or **Cancel Order** action.
- **High:** `VendorOverviewPage` and `VendorAnalyticsPage` still render synthetic client-side curves, hardcoded deltas, and fabricated traffic/conversion metrics instead of consuming `/vendor-studio/analytics` and `/vendor-studio/analytics/trends` as the primary source of truth.
- **High:** 3D asset-to-product relationships are broken across reloads: `Vendor3dAsset.linkedProductIds` is never updated in PostgreSQL when products are created, updated, or attached; `VendorProductEditorPage` discards the uploaded asset's ID and never sets `vendorAssetId`; and `delete3dAsset` unlinks `.glb` files from disk without updating or guarding linked products.
- **High / Medium:** Multiple mutation paths (`CartStore` item mutations, `VendorInventoryPage` stock adjustments, `TryOnStore` saved outfits) execute backend calls fire-and-forget and show optimistic success toasts before server confirmation.
- **Medium / Low:** `CommentController` remains unused by the frontend; `AdminConsolePage` category editor omits `shortLabel`, `description`, and `accentHex`; and `WearableGarment` rows are only seeded/static rather than dynamically linked when vendors create wearable products.

---

## 2. Confirmed Remaining & Newly Discovered Issues

### Critical Priority

#### C1. Orphaned Orders, Missing Retry Payment, and Misleading Receipt on Payment Failure
- **Feature:** Checkout & Chapa Payment Failure Handling
- **Evidence:**
  - Frontend checkout flow: `frontend/src/app/services/cart-store.ts` (`placeOrderAsync` L358-L450, `verifyPayment` L452-L520)
  - Checkout UI: `frontend/src/app/pages/checkout-page.ts` (L73-L162, L458-L486)
  - Customer Order History UI: `frontend/src/app/pages/account/customer-account.ts` (L353-L455)
  - Backend: `backend/src/order/order.service.ts` (creates `CustomerOrder` + `VendorOrder`, deducts SKU stock, deletes cart items) and `backend/src/payment/payment.service.ts` (`initializeChapa`, `verifyPayment`)
- **Actual Behavior:**
  1. In `CartStore.placeOrderAsync` (L402-L413), `POST /order` executes first—creating the `CustomerOrder` (`paymentStatus: 'pending'`), deducting SKU stock, and clearing the backend cart—and **then** calls `POST /payment/chapa/initialize`. If `/payment/chapa/initialize` fails (network error, Chapa API error, or timeout), `placeOrderAsync` catches the error (L443-L446) and returns `{ order: null, error: msg }`. Meanwhile, the order already exists in PostgreSQL, stock was deducted, and the backend cart is already empty, leaving the user stuck on an empty checkout page with no `paymentUrl` or way to pay for the created order.
  2. When a user fails payment on the gateway (e.g., clicks **Simulate Failure** on `/payment/chapa/mock-checkout` and returns to `/checkout?tx_ref=...&status=failed`), `CheckoutPage.ngOnInit` calls `verifyPayment(txRef)`, which sets `lastOrder.paymentStatus = 'failed'`. However, `checkout-page.ts` (L73-L135) unconditionally renders the confirmation block with a `check_circle` icon and `{{ prefs.t('simulatedOrderConfirmed') }}`—and only renders the "Complete Payment" button when `receipt.paymentStatus === 'pending'` (L122), **not** `'failed'`.
  3. In `CustomerAccountPage` (`customer-account.ts` L370-L453), order cards do not show `paymentStatus`, do not offer a **Complete / Retry Payment** button for `pending` or `failed` orders, and do not provide a customer **Cancel Order** action.
- **Expected Behavior:**
  - If `POST /payment/chapa/initialize` fails, `CheckoutPage` should still surface the created order with a **"Retry Payment Initialization"** action (or re-initialize via `POST /payment/chapa/initialize` with a fresh idempotency key) instead of leaving the user stranded.
  - When `receipt.paymentStatus === 'failed'`, `CheckoutPage` must render a clear **Payment Failed** state (error icon/banner, failure guidance, and a **Retry Payment** button) rather than an "Order Confirmed" checkmark.
  - `CustomerAccountPage` Order History should display `paymentStatus` and allow retrying payment for `pending`/`failed` orders (and cancelling unpaid `pending` orders if supported).
- **Recommended Fix:**
  1. Add a `retryOrderPayment(orderKey: string)` method in `CartStore` that calls `POST /payment/chapa/initialize` with a retry idempotency key (e.g., `retry-${orderKey}-${Date.now()}`) and redirects/returns the new `paymentUrl`.
  2. Update `CheckoutPage` to branch on `receipt.paymentStatus` (`'paid'` vs `'pending'` vs `'failed'`) with distinct visual states and a Retry Payment button for `'failed'`/`'pending'`.
  3. Handle partial failure in `placeOrderAsync`: if `POST /order` succeeded but `chapa/initialize` failed, populate `lastOrder` with `paymentStatus: 'pending'` and `paymentUrl: undefined` so `CheckoutPage` can offer immediate payment retry without losing the order reference.
  4. Display `paymentStatus` and a Retry Payment button in `CustomerAccountPage` (`orders` tab).
- **Practical Reproduction Steps:**
  1. Add an item to cart and submit checkout while Chapa initialization fails (or click **Simulate Failure** in `mock-checkout`).
  2. Observe `/checkout?tx_ref=...`: the UI displays a green/dark `check_circle` "Order Confirmed" header despite `Payment Status: FAILED`, with no Retry Payment button.
  3. Navigate to `/account` → **Orders**: the order appears with no payment status badge and no option to retry payment.

---

### High Priority

#### H1. Vendor Analytics & Overview Still Use Client-Side Synthetic Baselines Instead of Backend Metrics
- **Feature:** Vendor Studio Overview & Analytics Dashboards
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-analytics.ts` (L79-L92, L731-L781, L854-L890)
  - `frontend/src/app/pages/vendor/vendor-overview.ts` (L733-L736, L790-L819, L929-L932)
  - `frontend/src/app/services/vendor-studio-store.ts` (`getSalesSeries` L1297-L1361, `getPeriodDeltaSummary` L1363-L1410, `getConversionFunnel`, `getProductPerformance`)
  - `frontend/src/app/services/vendor-analytics-generator.ts` (`getMonthlyTrends` L242-L265)
  - Backend: `backend/src/vendor-studio/vendor-studio.service.ts` (`getAnalytics` L247-L285, `getMonthlyOrderTrends` L287-L340)
- **Actual Behavior:**
  1. `VendorAnalyticsPage` and `VendorOverviewPage` call `this.studio.getSalesSeries(v.id, period)`, `this.studio.getPeriodDeltaSummary(...)`, `this.studio.getConversionFunnel(...)`, `this.studio.getProductPerformance(...)`, and `this.studio.getCategoryRevenueBreakdown(...)`. All of these compute **client-side hardcoded/synthetic baselines** (e.g., `baseTotal = Math.round(4400 * baseFactor)` in `vendor-studio-store.ts` L1311, hardcoded `visitorCurve`, hardcoded delta percentages in `getPeriodDeltaSummary`), rather than using `/vendor-studio/analytics` (`remoteAnalytics`) or `/vendor-studio/analytics/trends` (`remoteMonthlyTrends`).
  2. `VendorAnalyticsPage` (L84-L86) still displays the notice: *"Historical curves include a deterministic demo baseline blended with your real local session orders."*
  3. Even in `VendorAnalyticsGenerator.getMonthlyTrends()` (L242-L256), when `remoteMonthlyTrends` is present, it still fabricates `traffic = pt.orders * 22`, `studio3dTraffic = Math.round(traffic * 0.42)`, `returningTraffic = Math.round(traffic * 0.24)`, and `conversionRatePct` client-side because the backend does not track or return storefront visitor/3D-view counts per period.
- **Expected Behavior:**
  - Vendor Studio KPIs (revenue, order count, AOV, product performance, category breakdown, period series) in `VendorOverviewPage` and `VendorAnalyticsPage` should be derived from persisted backend orders/analytics (`/vendor-studio/analytics` and `/vendor-studio/analytics/trends`), with any unavailable telemetry (e.g., visitor traffic if not tracked) either tracked via `CustomerActivityEvent` or explicitly omitted/marked unavailable rather than fabricated.
- **Recommended Fix:**
  1. Extend `GET /vendor-studio/analytics` (or add a period query `?period=7d|30d|90d`) on the backend to return real aggregated `salesSeries`, `periodDeltas`, `categoryBreakdown`, `productPerformance`, and `activityEvent` counts (e.g. `viewed_3d`, `added_to_bag`, `wishlisted`, `purchased` from `CustomerActivityEvent`).
  2. Update `VendorOverviewPage` and `VendorAnalyticsPage` to read those backend-computed series/breakdowns when `apiConfig.isRemoteEnabled` is true, and remove the hardcoded `4400 * baseFactor` synthetic fallback in remote mode.
- **Practical Reproduction Steps:**
  1. Sign in as a newly approved vendor with 0 real orders and open `/vendor/dashboard/analytics`.
  2. Observe `Gross Revenue`, `Period Revenue`, `Conversion Funnel`, and `Product Performance` showing thousands of dollars of synthetic revenue and hardcoded delta percentages despite 0 backend orders.

---

#### H2. 3D Asset Relationships (`linkedProductIds`, `vendorAssetId`, and Orphaned Deletes) Are Not Synchronized
- **Feature:** 3D Asset Management & Product 3D Attachment
- **Evidence:**
  - `backend/src/product/product.service.ts` (`create` L273, `update` L405)
  - `backend/src/vendor-studio/vendor-studio.service.ts` (`get3dAssets` L106-L114, `register3dAsset` L116-L155, `delete3dAsset` L214-L245)
  - `frontend/src/app/pages/vendor/vendor-product-editor.ts` (`onInlineGlbUpload` L813-L827, `saveProduct` L829-L926)
  - `frontend/src/app/services/vendor-studio-store.ts` (`attachAssetToProduct` L1168-L1205, `deleteUploadedAsset` L1207-L1224)
  - `frontend/src/app/pages/vendor/vendor-3d-assets.ts` (L66, L413-L417)
- **Actual Behavior:**
  1. `Vendor3dAsset.linkedProductIds` is only populated at `register3dAsset` creation time (`payload.linkedProductIds ?? []`). Neither `ProductService.create` / `ProductService.update` nor `VendorStudioService` ever updates `Vendor3dAsset.linkedProductIds` in PostgreSQL when a product sets `vendorAssetId` or when `VendorStudioStore.attachAssetToProduct` runs. On page reload, `GET /vendor-studio/assets-3d` returns `linkedProductIds: []` for backend-persisted uploaded assets.
  2. In `VendorProductEditorPage.onInlineGlbUpload` (L818-L819), uploading a `.glb` file sets `productForm.controls.modelUrl.setValue(asset.assetUrl)`, **but discards `asset.id` / `asset.uuid`**. Consequently, `saveProduct` (L875-L910) never sets `vendorAssetId` on the created/updated `Product`.
  3. `VendorStudioService.delete3dAsset` (L214-L245) deletes the `.glb` file from disk (`fs.unlinkSync`) and removes the `Vendor3dAsset` row **without** checking or clearing `Product.vendorAssetId` / `displayModelUrl` on any product still referencing it, leaving those products with broken 404 `/uploads/3d/...glb` URLs.
  4. `Vendor3dAssetsPage` (L66) still shows stale UI copy (*"Validated uploads persist locally in browser IndexedDB across reloads"*) even when backed by remote server storage.
- **Expected Behavior:**
  - Creating/updating a product with `vendorAssetId` (or attaching an asset via `attachAssetToProduct`) should keep `Vendor3dAsset.linkedProductIds` synchronized in PostgreSQL.
  - `VendorProductEditorPage` should track and submit `vendorAssetId` when an inline-uploaded or studio-selected 3D asset is attached.
  - Deleting a `Vendor3dAsset` should either block deletion when linked to active products or clear/reset `vendorAssetId` and `displayModelUrl` on affected products.
- **Recommended Fix:**
  1. In `ProductService.create` and `ProductService.update`, when `dto.vendorAssetId` is set or changed, update `Vendor3dAsset.linkedProductIds` inside the same database transaction (and remove the product ID from any previously linked `Vendor3dAsset`).
  2. In `VendorProductEditorPage`, store `selectedVendorAssetId` in `onInlineGlbUpload` (and clear it if a built-in preset is chosen) and include `vendorAssetId` in the `Product` payload.
  3. In `VendorStudioService.delete3dAsset`, clear `vendorAssetId` / `displayModelUrl` / `lodDisplayModelUrl` on products referencing the deleted asset (or throw `BadRequestException` if still linked).
  4. Update `Vendor3dAssetsPage` copy to reflect server-backed persistence in remote mode.
- **Practical Reproduction Steps:**
  1. Upload a `.glb` in `/vendor/dashboard/assets-3d` and attach it to a product (or upload inline in `/vendor/dashboard/products/new`).
  2. Hard-refresh the browser: `linkedProductIds` on the asset resets to `[]` (and inline-uploaded products have `vendorAssetId: null`).
  3. Delete the uploaded asset in `/vendor/dashboard/assets-3d`, then open the linked product page: the 3D viewer requests the deleted `/uploads/3d/...glb` file and fails with 404.

---

#### H3. Fire-and-Forget Cart Mutations & Premature "Added to Bag" Confirmation
- **Feature:** Shopping Cart & Bag Synchronization
- **Evidence:**
  - `frontend/src/app/services/cart-store.ts` (`addItem` L168-L245, `updateQuantity` L247-L318, `removeItem` L319-L341, `clearCart` L342-L357)
  - `frontend/src/app/pages/product-detail.ts` (`addToCart` L1214-L1220)
- **Actual Behavior:**
  - `CartStore.addItem` (L225), `updateQuantity`, `removeItem`, and `clearCart` mutate `rawItems` optimistically and trigger `void this.apiClient.post/patch/delete(...)` without returning a `Promise` or awaiting completion.
  - `ProductDetailPage.addToCart` (L1218-L1219) calls `this.cart.addItem(...)` and immediately shows `Added ${p.name} (${v.name}) to bag`. If `/cart/add` fails (e.g., 400 insufficient stock, 401 expired session, or 500 server error), `CartStore` rolls back `rawItems` and sets `stockNotice`, **after** the user already received a success toast and may have navigated away.
- **Expected Behavior:**
  - Cart mutations in remote mode should provide an `async` path (or awaitable promise) so callers like `ProductDetailPage` only display the success toast after server confirmation, and surface errors cleanly when rejected.
- **Recommended Fix:**
  - Add `addItemAsync` (or make `addItem` / `updateQuantity` / `removeItem` return `Promise<boolean>`) and await it in `ProductDetailPage.addToCart()`, `CartPage`, and `CartDrawer` before showing success feedback.
- **Practical Reproduction Steps:**
  1. Simulate a 400/500 response on `POST /cart/add` (e.g., stale client stock or network failure).
  2. Click **Add to Bag** on `/products/:slug`: the toast immediately says `"Added ... to bag"` while the item is silently rolled back from the bag.

---

### Medium Priority

#### M1. Vendor Inventory Adjustments Do Not Await Backend Persistence Before Confirming
- **Feature:** Vendor Inventory Stock Control
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-inventory.ts` (`quickDelta` L461-L476, `submitAdjustment` L488-L506)
  - `frontend/src/app/services/vendor-studio-store.ts` (`adjustVariantStock` L863-L980)
- **Actual Behavior:**
  - `VendorInventoryPage.quickDelta` and `submitAdjustment` call `this.studio.adjustVariantStock(...)` synchronously and immediately call `this.showroom.notify('Updated ...')` / close the modal. Inside `adjustVariantStock`, the `PATCH /products/:id/inventory` request is fired asynchronously without `await`, and errors are only caught/stored in `studioError` rather than reverting optimistic state or preventing the success toast.
- **Expected Behavior:**
  - Stock adjustments should await `PATCH /products/:id/inventory` (with loading/disabled state and rollback on failure) before notifying success.
- **Recommended Fix:**
  - Convert `adjustVariantStock` to `async` (or expose `adjustVariantStockAsync`), await the API call in `VendorInventoryPage`, roll back local SKU/log state on failure, and display the extracted HTTP error message.

---

#### M2. Try-On Saved Outfits Fire-and-Forget Sync & Misleading "Saved Locally" Feedback
- **Feature:** 3D Try-On Studio Outfit Persistence
- **Evidence:**
  - `frontend/src/app/services/tryon-store.ts` (`saveCurrentLook` L685-L723, `deleteSavedLook` L766-L774)
  - `frontend/src/app/components/outfit-look-panel.ts` (`saveLook` L370-L377)
- **Actual Behavior:**
  - `TryOnStore.saveCurrentLook` and `deleteSavedLook` update local state and fire `void this.apiClient.post('/engagement/outfits', ...)` / `.delete(...)` with `.catch(() => undefined)`, silently swallowing any backend failure.
  - `OutfitLookPanel.saveLook` (L375) still toasts `Saved "${saved.name}" locally` even when authenticated against the remote backend.
  - Note: Active currently-worn garments (`wornGarments` signal) remain `localStorage`-only across devices, while `savedLooks` and `wearables` are backend-backed.
- **Expected Behavior:**
  - When authenticated in remote mode, saving/deleting outfits should await the API response, surface errors instead of `.catch(() => undefined)`, and display accurate confirmation copy.
- **Recommended Fix:**
  - Add async `saveCurrentLookAsync` and `deleteSavedLookAsync` in `TryOnStore`, await them in `OutfitLookPanel`, and handle failures visibly.

---

#### M3. Admin Category Form Omits `shortLabel`, `description`, and `accentHex`
- **Feature:** Admin Console — Category Management
- **Evidence:**
  - `frontend/src/app/pages/admin/admin-console.ts` (`categoryForm` L366-L370, `editCategory` L435-L442, `saveCategory` L449-L466)
  - `backend/src/category/category.controller.ts` (`UpsertCategoryDto` L13-L62, `create` L97-L118, `update` L120-L132)
- **Actual Behavior:**
  - `AdminConsolePage.categoryForm` only exposes `slug`, `name`, and `tagline`. Creating a category defaults `shortLabel` to `name` and leaves `description` and `accentHex` `null`, which weakens category discovery headers and Atrium gateway styling for newly created categories.
- **Expected Behavior:**
  - Admin category creation/editing should expose `shortLabel`, `description`, and `accentHex` fields supported by `UpsertCategoryDto`.
- **Recommended Fix:**
  - Add `shortLabel`, `description`, and `accentHex` controls to `categoryForm` in `AdminConsolePage`.

---

#### M4. Vendor-Created Wearable Products Do Not Dynamically Register in `wearable_garments`
- **Feature:** 3D Try-On Studio Wearable Catalog
- **Evidence:**
  - `backend/src/database/seeds/seed-demo.ts` (L498-L515)
  - `backend/src/engagement/engagement.controller.ts` & `engagement.service.ts` (`getWearables`)
  - `backend/src/product/product.service.ts` (`create`, `update`)
  - `frontend/src/app/services/tryon-store.ts` (`loadWearablesFromBackend` L303+)
- **Actual Behavior:**
  - `wearable_garments` rows are only populated during `seed-demo.ts`. When a vendor creates or updates a product with a `wearableModelUrl` (or attaches a `wearable` 3D asset), no `WearableGarment` record is created/updated in PostgreSQL, so the new piece will not appear in `GET /engagement/wearables` for the Try-On Studio.
- **Expected Behavior:**
  - Products with a wearable 3D model (`wearableModelUrl` or linked `AssetKind.WEARABLE` asset) should be exposed in `/engagement/wearables` (either by upserting `WearableGarment` on product create/update or querying wearable products directly).
- **Recommended Fix:**
  - Upsert/sync a `WearableGarment` record in `ProductService.create`/`update` whenever `wearableModelUrl` is provided (or when an `AssetKind.WEARABLE` asset is attached).

---

### Low Priority / Unused Backend Functionality

#### L1. `CommentController` Remains Unused by Frontend
- **Feature:** Product & Store Comments
- **Evidence:**
  - `backend/src/comment/comment.controller.ts` (L1-L84)
  - `frontend/src/app/` (no references to `/comment` or `/comments`)
- **Actual Behavior:**
  - `CommentController` exposes `GET/POST/DELETE` comment endpoints for products and stores, while the frontend uses `EngagementController` (`/engagement/reviews` and `/engagement/questions`) on `ProductDetailPage`.
- **Recommended Fix:**
  - Either integrate store-level comments on `VendorProfilePage`/`VendorShowroomPage` or deprecate/remove `CommentController` if superseded by `EngagementController`.

---

## 3. Potential Risks (Unverified at Runtime)

1. **No Local `backend/.env` / Live PostgreSQL Connection Verified:**
   - `Test-Path backend/.env` returned `False` during this audit. Live database migrations (`1764300000000-ModernizeGebeyaMarketplaceSchema.ts` and `1764400000000-AlignmentAndDeliveryAuth.ts`), seed execution (`seed-demo.ts`), Chapa sandbox HTTP calls, and runtime E2E browser flows against PostgreSQL could not be executed in this read-only environment.
2. **TypeORM `synchronize: false` Requires Manual Migration Run:**
   - Verified in `backend/src/app.module.ts` (L37) and `backend/src/database/data-source.ts` (L23) that `synchronize: false`. Any deployment without running `migration:run` first will fail on new columns (`contact_info`, `assigned_delivery_user_id`, etc.).

---

## 4. Previous Pass 1 Findings Verified as Resolved

The following Pass 1 findings were independently re-verified across frontend and backend source files:
- **Authentication & RBAC:** `AuthController` (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/profile`, `/auth/password`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-otp`, `/auth/resend-otp`) and `AuthStore` are aligned; `RoleGuard` enforces `UserRole` (`customer`, `vendor`, `merchant`, `admin`, `delivery`); `delivery` and `admin` signup self-escalation is blocked in `AuthService`.
- **Saved Addresses:** `AuthController` (`/auth/addresses`, `PATCH /auth/addresses/:id`, `PATCH /auth/addresses/:id/default`, `DELETE /auth/addresses/:id`) is wired to `AuthStore` and `CustomerAccountPage`.
- **Cart & Orders Core Flow:** `CartController` (`/cart`, `/cart/add`, `/cart/item/:id`, `/cart/clear`) and `OrderController` (`/order`, `/orders/my`, `/orders/:idOrNumber`, `/orders/vendor/:sliceId/status`, `/orders/delivery/shipments`, `/orders/delivery/personnel`, `/orders/vendor/:sliceId/assign-delivery`) are implemented with transactional SKU stock deduction and cancellation stock restoration.
- **Vendor Orders Courier Assignment:** `VendorOrdersPage` (`vendor-orders.ts` L342-L363) fetches `/orders/delivery/personnel` and calls `assignDeliveryToSlice` (`PATCH /order/vendor/:sliceId/assign-delivery`), and `DeliveryPortalPage` (`delivery-portal.ts`) loads `/orders/delivery/shipments` and updates status via `PATCH /orders/vendor/:id/status`.
- **Chapa Payment Initialization & Verification:** `PaymentService.initializeChapa` sends `return_url` pointing to `${frontendUrl}/checkout?tx_ref=...`, `CheckoutPage.ngOnInit` verifies `tx_ref` via `POST /payment/chapa/verify`, and `/payment/chapa/mock-checkout` handles development simulation.
- **Multipart 3D `.glb` Upload:** `VendorStudioController` (`POST /vendor-studio/assets-3d/upload`) validates binary glTF 2.0 headers via `validateGlbBuffer`, stores files under `uploads/3d/`, and `VendorStudioStore.uploadGlbFile` uploads via `FormData`.
- **Engagement Endpoints:** Product reviews, Q&A + vendor answers, wishlist sync, and recently viewed sync are wired between `EngagementController` and `MarketplaceEngagementStore` / `UserActivityStore`.
- **Admin Console:** `AdminConsolePage` is wired to `/admin/vendor-applications`, `/admin/users`, `/admin/store`, `/admin/activities`, and `/categories`.

---

## 5. Tests & Static Checks Performed

| Check | Command | Outcome | Notes |
|---|---|---|---|
| Frontend Typecheck | `cd frontend; npx tsc -p tsconfig.app.json --noEmit` | **Passed** (exit code 0) | Verified after second-pass implementation |
| Frontend Production Build | `cd frontend; npm run build` | **Passed** (exit code 0) | Browser & SSR bundles built cleanly |
| Frontend Unit Tests | `cd frontend; npm test -- --watch=false` | **Passed** (2 files, 39/39 tests) | `alignment-contracts.spec.ts` (6/6) and `app.spec.ts` (33/33) |
| Backend Typecheck | `cd backend; npx tsc --noEmit` | **Passed** (exit code 0) | Verified after second-pass implementation |
| Backend Build | `cd backend; npm run build` | **Passed** (exit code 0) | `nest build` succeeded |
| Backend Unit Tests | `cd backend; npm test -- --passWithNoTests` | **Passed** (10 suites, 33/33 tests) | All Jest unit & security suites passed |
| Live DB / Chapa E2E | — | **Not Verified** | `backend/.env` is not present locally; no running PostgreSQL instance |

---

## 6. Second-Pass Implementation Status

| ID | Finding | Status | Summary of Changes |
|---|---|---|---|
| **C1** | Checkout & Payment Recovery | ✅ **Completed** | Preserved created order when `chapa/initialize` fails, added `retryOrderPayment()` reusing the existing order, added failed/pending payment UI & retry on `CheckoutPage` and `CustomerAccountPage`, and prevented returning failed idempotent payments or charging cancelled orders in `PaymentService`. |
| **H1** | Real Backend Vendor Analytics | ✅ **Completed** | Added `activityCounts` to `GET /vendor-studio/analytics`, removed synthetic baselines/hardcoded deltas in `VendorStudioStore` when authenticated in remote mode, removed `pt.orders * 22` traffic fabrication in `VendorAnalyticsGenerator`, and updated `VendorAnalyticsPage` telemetry notice. |
| **H2** | 3D Asset & Product Relationships | ✅ **Completed** | Synced `Vendor3dAsset.linkedProductIds` in `ProductService.create`/`update`, captured `vendorAssetId` on inline GLB upload in `VendorProductEditorPage`, cleared orphaned product references on `delete3dAsset` + refreshed catalog, and updated `Vendor3dAssetsPage` persistence copy. |
| **H3** | Awaitable Cart Synchronization | ✅ **Completed** | Added `CartStore.addItemAsync()` and awaited server confirmation in `ProductDetailPage.addToCart()` and `CustomerAccountPage.quickAddToBag()` before showing success toasts. |
| **M1** | Awaitable Inventory Adjustments | ✅ **Completed** | Added `VendorStudioStore.adjustVariantStockAsync()` with error rollback and awaited it in `VendorInventoryPage` before showing success notifications. |
| **M2** | Awaitable Try-On Outfit Persistence | ✅ **Completed** | Added `TryOnStore.saveCurrentLookAsync()` with rollback on failure and awaited it in `OutfitLookPanel.saveLook()` with accurate confirmation/error feedback. |
| **M3** | Admin Category Form Completeness | ✅ **Completed** | Added `shortLabel`, `description`, and `accentHex` controls to `AdminConsolePage`. |
| **M4** | Dynamic Wearable Registration | ✅ **Completed** | Added `ProductService.syncWearableGarment()` to upsert `WearableGarment` rows on product create/update when `wearableModelUrl` or `wearableGarmentId` is present. |
| **L1** | `CommentController` Justification | ✅ **Justified** | `EngagementController` (`/engagement/reviews`, `/engagement/questions`) serves product reviews and Q&A on `ProductDetailPage`; `CommentController` (`/comment`) is intentionally preserved for backward API compatibility without duplicating UI. |

---

## 7. Neon PostgreSQL & Cloudinary Integration Status

### Implemented Architecture
- **Neon PostgreSQL Dual-Connection & SSL (`backend/src/database/data-source.ts`, `backend/src/app.module.ts`, `backend/src/config/env.validation.ts`):**
  - Application traffic uses `DATABASE_URL` (Neon pooled connection string) with `synchronize: false`.
  - TypeORM CLI migrations (`migration:run`, `migration:revert`, `migration:show`) and `seed:demo` use `DATABASE_DIRECT_URL` (falling back to `DATABASE_URL` for local PostgreSQL).
  - SSL/TLS is enabled for `DATABASE_SSL=true`, `.neon.tech` hosts, or `sslmode=require`, while preserving local PostgreSQL (`DATABASE_SSL=false`).
  - Added startup environment validation (`validateEnv`) for database, JWT, and Cloudinary credentials.
- **Provider-Based 3D Storage (`backend/src/storage/`):**
  - Integrated official `cloudinary` Node.js SDK (`CloudinaryStorageProvider`) alongside `LocalStorageProvider`, coordinated by `StorageService`.
  - `POST /vendor-studio/assets-3d/upload` validates binary glTF 2.0 `.glb` buffers and configurable `UPLOAD_MAX_GLB_BYTES` limits, uploads to Cloudinary (`resource_type: 'raw'`), and stores `secure_url`, `public_id`, and `storageProvider` in `vendor_3d_assets` (migration `1764500000000-Add3dAssetStorageProviderAndPublicId.ts`).
  - Failed Cloudinary uploads never fall back silently to local disk and never create orphaned DB records; failed DB writes clean up the uploaded asset.
  - `DELETE /vendor-studio/assets-3d/:id` performs provider-aware deletion before removing DB metadata or clearing linked product/wearable references.
- **Remaining Review Issues Fixed:**
  - **Vendor Analytics (`VendorStudioService.getAnalytics` / `getMonthlyOrderTrends`):** Only `PAID`, non-simulated, non-cancelled orders count toward realized `revenueUsd` and `orderCount`; `PENDING` and `FAILED`/`REFUNDED` orders are tracked separately (`pendingOrderCount`, `pendingRevenueUsd`, `failedOrderCount`).
  - **Awaitable Cart & Try-On Mutations:** `CartStore.updateQuantity()`, `CartStore.removeItem()`, `CartStore.clearCart()`, and `TryOnStore.deleteSavedLook()` now return `Promise<boolean>`, await backend responses, and roll back local state on error (`CartPage.saveForLater` and `OutfitLookPanel.deleteLook` await completion).
  - **Product 3D Asset Ownership & Wearable Sync (`ProductService`):** Removed duplicate `syncWearableGarment()` call in `create()`, removed stale `WearableGarment` rows when wearable models are cleared on `update()`, and enforced `assertOwnedVendorAsset()` so products cannot reference nonexistent or foreign-vendor 3D assets.
  - **Deterministic Seed SKU Uniqueness (`seed-demo.ts`):** Added a deterministic hash suffix to `buildSkuCode()` to prevent `UQ_product_skus_sku_code` collisions across products sharing a store/variant prefix.

### Live Verification Summary (Neon + Cloudinary)
- **Neon Migrations:** All 3 migrations (`1764300000000`, `1764400000000`, `1764500000000`) executed cleanly via `DATABASE_DIRECT_URL`.
- **Neon Demo Seeding:** `DEMO_SEED_ENABLED=true npm run seed:demo` populated 6 categories, 53 vendors, 130 products, 390 variants, 1,323 SKUs, 28 wearable garments, 3 users, and 4 orders.
- **Live E2E Persistence & Cloudinary Flow:** Verified Guest `GET /categories` and `GET /product`, Vendor login, multipart upload of `ceramic-amphora.glb` (224,276 bytes) to Cloudinary (`secure_url` + `public_id`), HTTP 200 retrieval of the `glTF` binary from Cloudinary, product attachment, persistence across backend restart, and provider-aware deletion (returning HTTP 404 from Cloudinary and clearing product links).
