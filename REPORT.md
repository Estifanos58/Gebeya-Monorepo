# Gebeya — Frontend / Backend Integration Audit Report

> **Audit Scope:** Read-only review of `frontend/` (Angular 21) and `backend/` (NestJS 11 + TypeORM + PostgreSQL).  
> **Note on Repository Layout:** Both applications reside at the repository root (`frontend/` and `backend/`). All file paths, symbols, endpoints, and line numbers below were directly verified in the current source tree.

---

## Executive Summary

### 1. Fully Integrated Features
- **Public Catalog Read (Categories, Stores, Published Products):** `GET /categories`, `GET /vendors`, and `GET /product` are fetched by `CatalogRepository.refreshFromBackend()` (`frontend/src/app/services/catalog.ts:98-124`), including `/uploads/` asset URL resolution (`ApiClientService.resolveAssetUrl`).
- **Core Authentication:** `POST /auth/login`, `POST /auth/signup`, `POST /auth/refresh-token` (single-flight interceptor), `GET /auth/me`, `PATCH /auth/me`, and `POST /auth/change-password` are wired end-to-end (`AuthStore` + `AuthController`).
- **Shopping Cart & Guest Merge:** `GET /cart`, `POST /cart/add`, `POST /cart/merge`, `PATCH /cart/update`, `DELETE /cart/:id`, and `DELETE /cart/delete` are integrated in `CartStore` (`frontend/src/app/services/cart-store.ts`).
- **Multi-Vendor Order Creation & Customer Order History Read:** `POST /order` and `GET /order` are integrated in `CartStore.placeOrderAsync()` and `VendorStudioStore.syncCustomerOrdersFromBackend()`.
- **Vendor Storefront Settings:** `PATCH /vendors/my-store` is wired via `CatalogRepository.upsertVendorRemote()` in `VendorStoreSettingsPage` (`frontend/src/app/pages/vendor/vendor-store-settings.ts:396`).
- **Vendor 3D Asset Upload & Deletion:** `GET /vendor-studio/assets-3d`, `POST /vendor-studio/assets-3d/upload`, and `DELETE /vendor-studio/assets-3d/:id` are wired in `VendorStudioStore` (`frontend/src/app/services/vendor-studio-store.ts:999-1023, 1145-1151`).
- **Vendor Inventory Adjustments & Audit Logs:** `POST /product/:id/inventory/adjust` and `GET /vendor-studio/inventory-logs` are wired in `VendorStudioStore.adjustVariantStock()` (`frontend/src/app/services/vendor-studio-store.ts:889-918`).
- **Vendor Delivery Courier Assignment:** `GET /order/delivery/personnel` and `PATCH /order/vendor/:sliceId/assign-delivery` are wired in `VendorOrdersPage` (`frontend/src/app/pages/vendor/vendor-orders.ts:326-342`).
- **3D Try-On Saved Outfits:** `GET /engagement/outfits`, `POST /engagement/outfits`, and `DELETE /engagement/outfits/:id` are wired in `TryOnStore` (`frontend/src/app/services/tryon-store.ts:297-308, 687-703, 751-755`).

### 2. Partially Integrated Features
- **Checkout & Chapa Payment Return Flow:** Order creation and payment initialization work, but the post-payment redirect back to `/checkout?tx_ref=...` loses order context on full-page reload and shows an empty bag instead of a receipt.
- **Vendor Product Management (Create, Edit, Publish, Duplicate, Delete, Draft/Archived Sync):** `CatalogRepository` has remote methods, but `VendorProductEditorPage` and `VendorProductsPage` call local-only methods; draft/archived products are never fetched from the backend.
- **3D Asset-to-Product Attachment:** Uploading a `.glb` persists to the backend, but attaching it to a product only updates local state.
- **Vendor Orders & Studio Sync:** Status updates notify success optimistically before backend validation, allow invalid transitions in the UI dropdown, and `VendorStudioStore` does not re-sync when a user logs in after app startup.
- **Saved Addresses & Account Sign-Out:** Creating/updating addresses hits the backend (with silent local fallback), while setting default / deleting addresses in `CustomerAccountPage` and signing out in `VendorDashboardShell` call local-only synchronous methods.
- **Email OTP & Password Reset:** `POST /auth/resend-otp` is unused; password reset email lookup on the backend is case-sensitive.
- **Wishlist & Recently Viewed:** `toggleWishlist` and `recordViewed` sync to backend, while `removeFromWishlist` (used in `CustomerAccountPage`) and guest-to-user login merges are local-only.
- **Product Reviews & Q&A:** `loadProductEngagement` is never called on `ProductDetailPage`, unauthenticated submissions silently persist locally, `verifiedPurchase` is optimistically forged locally, and vendors have no UI to answer questions.
- **Vendor Onboarding:** Submitting an application calls the backend (with silent fallback), while `approveDemo()` is local-only and reverts on reload.
- **Vendor Notifications:** `toggleNotificationRead` can toggle a notification back to unread locally, while the backend only supports marking as read.
- **3D Try-On Studio:** `GET /engagement/wearables` is unused, and footwear size formatting (`EU 42 (wide)`) breaks backend SKU matching on `/cart/add`.

### 3. Missing Integrations (Backend Exists, No Frontend UI)
- **Admin Console:** All 9 endpoints in `AdminController` (`GET /admin/vendor-applications`, `POST /admin/vendor-applications/:id/review`, `GET /admin/users`, `POST /admin/user/ban/:userId`, `POST /admin/user/unban/:userId`, `GET /admin/store`, `POST /admin/store/ban/:storeId`, `POST /admin/store/unban/:storeId`, `GET /admin/activities`).
- **Delivery Courier Portal:** `GET /orders/delivery/shipments`, `DELIVERY` role handling in `AccountRole` / route guards, and courier status updates (`shipped` / `delivered`).
- **Vendor Live Analytics:** `GET /vendor-studio/analytics` and `GET /vendor-studio/analytics/trends`.
- **Category Admin CRUD:** `POST /categories` and `PATCH /categories/:id`.
- **Single Order Detail View:** `GET /orders/:idOrNumber`.
- **Legacy Comment Module:** `POST/PATCH/DELETE /comment/...` (`CommentController`).

---

## Detailed Findings by Feature & Priority

### A. Checkout & Payments

#### [Critical] ✅ Completed — Payment Return Redirect Loses Order Receipt & Shows Empty Bag
- **Feature:** Chapa / Mock-Checkout Payment Return Flow
- **Evidence:**
  - `frontend/src/app/pages/checkout-page.ts:419-428` (`CheckoutPage.ngOnInit`)
  - `frontend/src/app/pages/checkout-page.ts:126` (`@else if (cart.totalCount() === 0)`)
  - `frontend/src/app/services/cart-store.ts:51, 452-471` (`lastOrder`, `verifyPayment`)
  - `backend/src/payment/payment.controller.ts:105, 134-136` (302 redirect to `${frontendUrl}/checkout?tx_ref=...&status=...`)
- **Problem:** When the user completes payment on Chapa or the backend's `/payment/mock-checkout/:txRef` page, the browser is redirected back to `/checkout?tx_ref=...&status=success` via a full-page navigation. On reload, `CartStore.lastOrder()` is an in-memory signal initialized to `null`, and the cart was already cleared on order creation (`totalCount() === 0`). In `CheckoutPage.ngOnInit()`, `if (payment && this.cart.lastOrder())` evaluates to `false`, so `confirmedOrder` remains `null` and the user sees "Your bag is empty" instead of their paid order confirmation.
- **Expected behavior:** Returning to `/checkout?tx_ref=...` should verify the payment, fetch the associated order (using `payment.customerOrderId` or `payment.orderNumber` via `GET /order/:idOrNumber`), and render the confirmation receipt with updated `paymentStatus: 'paid'`.
- **Recommended fix:**
  1. In `CartStore.verifyPayment(txRef)`, use `payment.customerOrderId ?? payment.orderNumber` from `PaymentRecord` to fetch `GET /order/:idOrNumber` if `lastOrder()` is `null`, and populate `lastOrder` / return the order.
  2. In `CheckoutPage.ngOnInit()`, show a loading/verifying state while `tx_ref` is being verified, then set `confirmedOrder` from the fetched order.

#### [Medium] ✅ Completed — Chapa Initialization Does Not Pass `return_url`
- **Feature:** Chapa Gateway Redirect Configuration
- **Evidence:**
  - `backend/src/payment/payment.service.ts:94-110` (`initializePayment`)
- **Problem:** When `CHAPA_SECRET_KEY` is configured, `PaymentService.initializePayment()` sends `callback_url` (webhook) to Chapa, but omits `return_url`. Without `return_url`, Chapa will not automatically redirect the shopper back to `/checkout?tx_ref=${txRef}` after payment.
- **Expected behavior:** Chapa should redirect the user back to `${FRONTEND_URL}/checkout?tx_ref=${txRef}` upon completion.
- **Recommended fix:** Include `return_url: `${(process.env.FRONTEND_URL ?? 'http://localhost:4200').replace(/\/+$/, '')}/checkout?tx_ref=${encodeURIComponent(txRef)}`` in the Chapa initialization payload in `PaymentService.initializePayment()`.

---

### B. Vendor Studio — Products & 3D Assets

#### [Critical] ✅ Completed — Vendor Product Editor Saves Locally Only (Never Calls Backend API)
- **Feature:** Create & Edit Product in Vendor Studio
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-product-editor.ts:909` (`this.catalog.upsertProduct(product)`)
  - `frontend/src/app/services/catalog.ts:177-272` (`CatalogRepository.createOrUpdateProductRemote`)
- **Problem:** `VendorProductEditorPage.saveProduct()` calls `this.catalog.upsertProduct(product)`, which only writes to the in-memory `customProducts` map and `localStorage` (`gebeya3d_catalog_overlay_v1`). It never calls `this.catalog.createOrUpdateProductRemote(product, !existing)` (`POST /product` / `PATCH /product/:id`). Products created or edited in Vendor Studio are lost on other devices/sessions and cannot be checked out on the backend.
- **Expected behavior:** Saving a new or edited product should persist to `POST /product` or `PATCH /product/:id`, handle validation/HTTP errors visibly, and only navigate away on success.
- **Recommended fix:** Make `saveProduct()` `async`, call `await this.catalog.createOrUpdateProductRemote(product, !existing)`, show a loading state, and display `extractHttpErrorMessage(err)` in `validationMessage` on failure. Also note that uploaded gallery images in `onGalleryFilesSelected` (`vendor-product-editor.ts:768-784`) use `FileReader.readAsDataURL` (base64 data URLs); ensure backend/DTO limits or an image upload endpoint are considered if large images are used.

#### [Critical] ✅ Completed — Vendor Product Actions (Publish, Unpublish, Duplicate, Delete) Are Local-Only
- **Feature:** Vendor Product List Management
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-products.ts:297-318` (`togglePublish`, `duplicate`, `confirmDelete`)
  - `frontend/src/app/services/catalog.ts:274-282, 414-451` (`deleteProductRemote`, `setProductStatus`, `duplicateProduct`)
  - `backend/src/product/product.controller.ts:88-98, 112-118` (`PATCH /product/:id/status`, `DELETE /product/:id`)
- **Problem:** `VendorProductsPage` calls local-only `CatalogRepository` methods:
  - `togglePublish()` calls `setProductStatus()` instead of `PATCH /product/:id/status`.
  - `duplicate()` calls `duplicateProduct()` locally instead of `POST /product`.
  - `confirmDelete()` calls `deleteProduct()` instead of `deleteProductRemote()` (`DELETE /product/:id`), even though `deleteProductRemote()` already exists in `CatalogRepository`.
- **Expected behavior:** Every status toggle, duplication, and deletion must persist to the backend and surface errors if the request fails.
- **Recommended fix:** Add `setProductStatusRemote(productId, status)` (`PATCH /product/:id/status`) and `duplicateProductRemote(productId)` (`POST /product`) to `CatalogRepository`, and update `VendorProductsPage` to `await` those remote methods plus `deleteProductRemote()`.

#### [Critical] ✅ Completed — 3D Asset-to-Product Attachment Is Local-Only
- **Feature:** Attach Validated 3D GLB Asset to Product
- **Evidence:**
  - `frontend/src/app/services/vendor-studio-store.ts:1112-1143` (`attachAssetToProduct`)
  - `frontend/src/app/pages/vendor/vendor-3d-assets.ts:471-480` (`attachToSelectedProduct`)
- **Problem:** `VendorStudioStore.attachAssetToProduct()` updates the product via `this.catalog.upsertProduct(...)` (local overlay only) and updates `uploadedAssets` in memory/localStorage. It never calls `PATCH /product/:id` (`CatalogRepository.createOrUpdateProductRemote`) to persist `displayModelUrl`, `lodDisplayModelUrl`, `featuredIn3D`, `modelRepresentation`, `vendorAssetId`, and `sellerAssetMetadata` to the backend.
- **Expected behavior:** Attaching a 3D asset to a product should persist via `PATCH /product/:id` so all shoppers see the attached 3D model.
- **Recommended fix:** Make `attachAssetToProduct()` `async`, call `await this.catalog.createOrUpdateProductRemote(updatedProduct, false)`, and surface any error in `Vendor3dAssetsPage`.

#### [High] ✅ Completed — Draft and Archived Vendor Products Are Never Fetched from Backend
- **Feature:** Vendor Catalog Sync Across Statuses
- **Evidence:**
  - `frontend/src/app/services/catalog.ts:105` (`GET /product` with `{ limit: 100 }`, no `status`)
  - `backend/src/product/product.service.ts:69-83` (`ProductService.findAll` defaults to `status = PUBLISHED`)
  - `frontend/src/app/pages/vendor/vendor-products.ts:258-262` (`getVendorProductsAllStatuses`)
- **Problem:** `CatalogRepository.refreshFromBackend()` only requests `GET /product?limit=100` without `status`. The backend `ProductService.findAll()` strictly filters `product.status = 'published'` unless `query.status` is explicitly passed as `draft` or `archived` by the owning vendor. Consequently, any `draft` or `archived` products saved in PostgreSQL are invisible in Vendor Studio after reload.
- **Expected behavior:** Authenticated vendors should load their `draft` and `archived` products alongside `published` ones.
- **Recommended fix:** Add a `refreshVendorProductsFromBackend(vendorId)` method in `CatalogRepository` that queries `GET /product` with `vendorId` and `status=draft` / `status=archived` (when authenticated as a vendor) and merges them into `allProductsByVendorIdMap` without exposing them in `publishedProducts`.

---

### C. Vendor Studio — Orders, Analytics & Notifications

#### [High] ✅ Completed — Vendor Studio Does Not Sync When Logging In After App Startup
- **Feature:** Post-Login Vendor Studio Hydration
- **Evidence:**
  - `frontend/src/app/services/vendor-studio-store.ts:467-475` (`VendorStudioStore` constructor)
  - `frontend/src/app/pages/vendor/vendor-dashboard-shell.ts:382-439` (`VendorDashboardShell`)
- **Problem:** `VendorStudioStore` only calls `syncVendorStudioFromBackend()` and `syncCustomerOrdersFromBackend()` inside its `constructor()` if `this.apiClient.accessToken()` is already set at boot time. When a user signs in via `/auth/login` after the app has loaded, `VendorStudioStore` never triggers a sync, leaving orders, inventory logs, notifications, activity, and 3D assets empty until a full browser refresh.
- **Expected behavior:** Vendor Studio data should automatically sync whenever the authenticated user changes to an approved vendor (or when entering `VendorDashboardShell`).
- **Recommended fix:** Add an `effect()` in `VendorStudioStore` watching `auth.currentUser()` (or invoke `syncVendorStudioFromBackend()` in `VendorDashboardShell` `ngOnInit`/`effect`).

#### [High] ✅ Completed — Vendor Order Status Updates Notify Optimistically & Allow Invalid Transitions
- **Feature:** Vendor Order Fulfillment Status Workflow
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-orders.ts:200-203, 389-401` (`allStatuses`, `applyStatusUpdate`)
  - `frontend/src/app/services/vendor-studio-store.ts:717-777` (`updateOrderSliceStatus`)
  - `backend/src/order/order.service.ts:487-506, 547-552` (`ALLOWED_TRANSITIONS`)
- **Problem:**
  1. `VendorOrdersPage` renders all 6 statuses in `<select id="ord-status">` regardless of current status, whereas the backend enforces `ALLOWED_TRANSITIONS` (`pending -> confirmed|cancelled`, `confirmed -> packed|cancelled`, `packed -> shipped|cancelled`, `shipped -> delivered`, `delivered/cancelled -> []`).
  2. `applyStatusUpdate()` calls `updateOrderSliceStatus()` synchronously and immediately displays a success toast (`Order ... updated to ...`), even if the backend `PATCH /order/vendor/:sliceId/status` rejects the transition and rolls back `vendorOrderSlices` in the background. `studioError()` is never displayed on `VendorOrdersPage`.
- **Expected behavior:** Only valid next statuses should be selectable, and UI feedback should await the backend response and show errors on rejection.
- **Recommended fix:** Filter `<select id="ord-status">` options using the same `ALLOWED_TRANSITIONS` map, make `updateOrderSliceStatus()` `async` (returning success/error), and display `studioError` in `VendorOrdersPage`.

#### [High] ✅ Completed — Vendor Analytics Uses Mock PRNG Data Instead of Backend Analytics Endpoints
- **Feature:** Vendor Analytics & Monthly Trends
- **Evidence:**
  - `backend/src/vendor-studio/vendor-studio.controller.ts:180-194` (`GET /vendor-studio/analytics`, `GET /vendor-studio/analytics/trends`)
  - `frontend/src/app/services/vendor-analytics-generator.ts:116-201, 242-278` (`LocalMockVendorAnalyticsGateway`)
  - `frontend/src/app/services/vendor-studio-store.ts:1226-1428` (`getSalesSeries`, `getPeriodDeltaSummary`, `getConversionFunnel`, `getProductPerformance`)
  - `frontend/src/app/pages/vendor/vendor-analytics.ts:731-771`
- **Problem:** The backend provides `GET /vendor-studio/analytics` and `GET /vendor-studio/analytics/trends?months=6|12`, which compute real order-derived revenue, order counts, AOV, and monthly buckets (explicitly separated from simulated demo baselines). The frontend never calls either endpoint; instead, `VendorAnalyticsGenerator` uses `LocalMockVendorAnalyticsGateway` (seeded Mulberry32 PRNG curves) and `VendorStudioStore` computes synthetic traffic/conversion funnels.
- **Expected behavior:** In `remote-api` mode, `VendorAnalyticsPage` and `VendorOverviewPage` should fetch real metrics from `GET /vendor-studio/analytics` and `GET /vendor-studio/analytics/trends`.
- **Recommended fix:** Implement a remote gateway for `VENDOR_ANALYTICS_GENERATOR_API` (or async fetch in `VendorStudioStore`) that calls `/vendor-studio/analytics` and `/vendor-studio/analytics/trends`, clearly labeling any client-estimated traffic/funnel metrics as simulated.

#### [Low] ✅ Completed — Vendor Notification "Mark Unread" Action Desyncs from Backend
- **Feature:** Vendor Notifications Read State
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-notifications.ts:107-113` (`toggleNotificationRead`)
  - `frontend/src/app/services/vendor-studio-store.ts:1198-1208`
  - `backend/src/vendor-studio/vendor-studio.controller.ts:88-92` (`PATCH /vendor-studio/notifications/:id/read`)
  - `backend/src/vendor-studio/vendor-studio.service.ts:84` (`notif.read = true`)
- **Problem:** Clicking "Mark Unread" toggles `read: false` locally, but sends `PATCH /vendor-studio/notifications/:id/read` which unconditionally sets `notif.read = true` on the server. On next sync, the notification reverts to read.
- **Expected behavior:** Either support `{ read: boolean }` on the backend endpoint or only allow marking unread notifications as read in the UI.
- **Recommended fix:** Accept an optional `{ read?: boolean }` body in `PATCH /vendor-studio/notifications/:id/read` (or disable "Mark Unread" in `VendorNotificationsPage` if unread toggle is not desired).

---

### D. Authentication, Account & Vendor Onboarding

#### [High] ✅ Completed — Vendor Dashboard Shell Sign-Out Is Local-Only (Does Not Revoke Token or Clear Session)
- **Feature:** Vendor Studio Sign Out
- **Evidence:**
  - `frontend/src/app/pages/vendor/vendor-dashboard-shell.ts:468-471` (`this.auth.signOut()`)
  - `frontend/src/app/services/auth-store.ts:422-432, 819-822` (`signOutAsync` vs `signOut`)
- **Problem:** `VendorDashboardShell.signOut()` calls the synchronous local-only `this.auth.signOut()` instead of `await this.auth.signOutAsync()`. As a result, `POST /auth/logout` is never called, the backend refresh token is not revoked, and `gebeya3d_access_token_v1` remains in `localStorage`.
- **Expected behavior:** Signing out from Vendor Studio should revoke the backend session and clear the stored JWT, matching `CustomerAccountPage.signOut()`.
- **Recommended fix:** Update `VendorDashboardShell.signOut()` to `async` and call `await this.auth.signOutAsync()`.

#### [High] ✅ Completed — Saved Address "Set Default" and "Delete" Actions in Account Page Are Local-Only
- **Feature:** Customer Saved Addresses Management
- **Evidence:**
  - `frontend/src/app/pages/account/customer-account.ts:539, 554` (`auth.setDefaultAddress(addr.id)`, `auth.deleteAddress(addr.id)`)
  - `frontend/src/app/services/auth-store.ts:525-577` (`saveAddressAsync`, `setDefaultAddressAsync`, `deleteAddressAsync`)
- **Problem:**
  1. `CustomerAccountPage` binds `(click)="auth.setDefaultAddress(addr.id)"` and `(click)="auth.deleteAddress(addr.id)"` (the synchronous local-only methods) instead of `setDefaultAddressAsync` and `deleteAddressAsync`. Changes are never sent to `PATCH /auth/addresses/:id` or `DELETE /auth/addresses/:id` and revert on next `GET /auth/me`.
  2. `AuthStore.saveAddressAsync()` (`auth-store.ts:550-552`) silently falls back to local `saveAddress()` if the API call fails, and `CustomerAccountPage.submitAddress()` (`customer-account.ts:872-877`) always shows a success toast without checking for errors.
- **Expected behavior:** Setting default, deleting, creating, and updating addresses should persist to the backend and report errors if the API fails.
- **Recommended fix:** Call `auth.setDefaultAddressAsync(addr.id)` and `auth.deleteAddressAsync(addr.id)` in `CustomerAccountPage`, and remove silent local fallbacks from `AuthStore` async address methods when in `remote-api` mode.

#### [High] ✅ Completed — Silent Local Fallbacks in `AuthStore` (`signInAsDemoAsync`, `submitVendorApplicationAsync`)
- **Feature:** Demo Login & Vendor Application Submission
- **Evidence:**
  - `frontend/src/app/services/auth-store.ts:381-394` (`signInAsDemoAsync`)
  - `frontend/src/app/services/auth-store.ts:579-623` (`submitVendorApplicationAsync`)
  - `frontend/src/app/pages/vendor/vendor-onboarding.ts:627-633` (`approveDemo`)
- **Problem:**
  1. `signInAsDemoAsync()` silently falls back to `this.signInAsDemo(preset)` (local mock login with no JWT) if `POST /auth/login` fails. The user appears logged in, but all subsequent API calls run unauthenticated or fail.
  2. `submitVendorApplicationAsync()` silently falls back to local `submitVendorApplication()` if `POST /vendors/applications` fails (e.g., 409 conflict or validation error).
  3. `VendorOnboardingPage.approveDemo()` calls `approveCurrentApplicationDemo()`, which is local-only and reverts to `pending_review` on page reload when `hydrateFromBackend()` runs.
- **Expected behavior:** In `remote-api` mode, failed backend requests should surface the error rather than faking a local session/application.
- **Recommended fix:** Gate local demo fallbacks strictly behind `apiConfig.mode === 'local-demo'` and display errors in `AuthPage` / `VendorOnboardingPage` when `remote-api` calls fail.

#### [Medium] ✅ Completed — `POST /auth/resend-otp` Not Wired & Password Reset Email Lookup Case-Sensitive
- **Feature:** Email Verification OTP & Password Reset
- **Evidence:**
  - `backend/src/auth/auth.controller.ts:171-183` (`POST /auth/resend-otp`)
  - `frontend/src/app/services/auth-store.ts:737-741` (`resendVerificationOtp` local-only)
  - `frontend/src/app/pages/account/customer-account.ts:282-323` (no resend button)
  - `backend/src/auth/handlers/forgot-password.handler.ts:30` (`where: { email }`)
  - `backend/src/auth/handlers/reset-password.handler.ts:30` (`where: { email }`)
- **Problem:**
  1. `CustomerAccountPage` has an OTP verification form (`otpForm`) but no "Resend OTP" action wired to `POST /auth/resend-otp`.
  2. `ForgotPasswordHandler` and `ResetPasswordHandler` query `where: { email }` without `.trim().toLowerCase()`, unlike `LoginUserHandler` and `CreateUserHandler`.
- **Expected behavior:** Users should be able to resend verification OTPs via `POST /auth/resend-otp`, and password reset should normalize email casing consistently.
- **Recommended fix:** Add `resendVerificationOtpAsync()` calling `POST /auth/resend-otp` in `AuthStore` + a button in `CustomerAccountPage`, and normalize `email.trim().toLowerCase()` in both backend handlers.

---

### E. Wishlist, Recently Viewed, Reviews, Q&A & Try-On

#### [High] ✅ Completed — Wishlist Removal in Account Page & Guest-to-User Merge Do Not Sync to Backend
- **Feature:** Wishlist & Recently Viewed Synchronization
- **Evidence:**
  - `frontend/src/app/pages/account/customer-account.ts:485` (`activity.removeFromWishlist(item.id)`)
  - `frontend/src/app/services/user-activity.ts:114-128, 164-187` (`addToWishlist`, `removeFromWishlist`, `clearWishlist`, `handleScopeTransition`)
- **Problem:**
  1. `UserActivityStore.toggleWishlist()` calls `POST/DELETE /engagement/wishlist/:productId`, but `removeFromWishlist()` (called by `CustomerAccountPage`) and `addToWishlist()` only mutate local signals/localStorage. Removed items reappear on next backend sync.
  2. `handleScopeTransition()` merges guest wishlist and recently-viewed items into localStorage when signing in, but never pushes them to the backend or calls `syncFromBackend()`.
- **Expected behavior:** All wishlist mutations and guest-to-user transitions should synchronize with `/engagement/wishlist` and `/engagement/recently-viewed`.
- **Recommended fix:** Call `DELETE /engagement/wishlist/:productId` in `removeFromWishlist()`, `POST /engagement/wishlist/:productId` in `addToWishlist()`, and sync guest items + call `syncFromBackend()` inside `handleScopeTransition()`.

#### [High] ✅ Completed — Product Reviews & Q&A Never Load from Backend & Forge `verifiedPurchase` Locally
- **Feature:** Product Reviews & Q&A
- **Evidence:**
  - `frontend/src/app/pages/product-detail.ts:1037-1068, 1116-1143` (`ProductDetailPage`)
  - `frontend/src/app/services/marketplace-engagement.ts:214-240, 256-362` (`loadProductEngagement`, `addReview`, `addQuestion`, `answerQuestion`)
  - `backend/src/engagement/engagement.service.ts:87-109` (`verifiedPurchase` server computation)
- **Problem:**
  1. `MarketplaceEngagementStore.loadProductEngagement(productId)` is never called by `ProductDetailPage`, so real reviews and Q&A from `GET /engagement/products/:id/reviews` and `/questions` are never fetched.
  2. `addReview()` sets `verifiedPurchase: Boolean(this.auth.currentUser())` locally, whereas the backend sets `verifiedPurchase` strictly from non-simulated, non-cancelled orders.
  3. Unauthenticated guests can submit reviews/questions in `ProductDetailPage`, which are saved locally with a fake success toast ("saved for this session") while never reaching the backend; authenticated failures are also silently swallowed (`.catch(() => undefined)`).
  4. There is no UI in Vendor Studio to answer product questions (`POST /engagement/questions/:questionId/answer`).
- **Expected behavior:** `ProductDetailPage` should load reviews/Q&A from the backend, require sign-in (or clearly gate submission) for backend persistence, rely on the server for `verifiedPurchase`, and Vendor Studio should expose Q&A answering.
- **Recommended fix:** Call `this.engagement.loadProductEngagement(p.id)` in `ProductDetailPage` when `product()` changes, await API responses in `addReview`/`addQuestion` with error handling, and add a Q&A management panel in Vendor Studio.

#### [Medium] ✅ Completed — Try-On Footwear Size Formatting Breaks Backend Cart SKU Lookup
- **Feature:** 3D Model View Studio -> Add to Bag
- **Evidence:**
  - `frontend/src/app/services/tryon-store.ts:784-791` (`addGarmentToCart`)
  - `backend/src/cart/cart.service.ts:112-115` (`qb.andWhere('sku.size = :sz', { sz: productSkuIdOrLookup.size })`)
- **Problem:** For `footwear` garments, `TryOnStore.addGarmentToCart()` formats `size` as `${formatShoeSizeLabel(rawSize, this.shoeSizeSystem())} (${resolvedWidth})` (e.g., `"EU 42 (wide)"` or `"US 9"`). When `CartStore.addItem()` resolves `resolvedSkuId` via `resolveProductSku()` or falls back to `productId + variantId + size`, the backend `CartService.addItem()` queries `sku.size = :sz` with exact match, which fails with 404 `Product SKU not found or inactive` if the DB SKU stores `"42"` or `"EU 42"`.
- **Expected behavior:** The `size` passed to `CartStore.addItem()` must match an actual `ProductSku.size` on the product.
- **Recommended fix:** Pass `rawSize` (matching `product.sizes` / `product.skus`) to `CartStore.addItem()` in `TryOnStore.addGarmentToCart()`, or ensure footwear SKUs use matching size labels.

#### [Low] ✅ Completed — Backend `GET /engagement/wearables` Is Unused
- **Feature:** 3D Model View Studio Wearable Catalog
- **Evidence:**
  - `backend/src/engagement/engagement.controller.ts:164-168` (`GET /engagement/wearables`)
  - `frontend/src/app/services/tryon-store.ts:76-99` (`buildWearableGarmentCatalog`)
- **Problem:** The backend exposes `GET /engagement/wearables`, but `TryOnStore` builds the wearable list purely from `buildWearableGarmentCatalog(publishedProducts)` in `frontend/src/app/data/tryon-catalog.ts`.
- **Expected behavior:** `TryOnStore` should either hydrate curated wearable slots from `/engagement/wearables` or document that `tryon-catalog.ts` is the canonical client mapping.
- **Recommended fix:** Fetch `/engagement/wearables` in `TryOnStore` in `remote-api` mode and fall back to `buildWearableGarmentCatalog` only in `local-demo` mode.

---

### F. Unintegrated Backend Modules & Endpoints

#### [High] ✅ Completed — Admin Console Completely Missing from Frontend
- **Feature:** Platform Administration (Vendor Approval, User/Store Moderation, Activity Logs)
- **Evidence:**
  - `backend/src/admin/admin.controller.ts:51-238` (`GET /admin/vendor-applications`, `POST /admin/vendor-applications/:id/review`, `GET /admin/users`, `POST /admin/user/ban/:userId`, `POST /admin/user/unban/:userId`, `GET /admin/store`, `POST /admin/store/ban/:storeId`, `POST /admin/store/unban/:storeId`, `GET /admin/activities`)
  - `frontend/src/app/app.routes.ts` (no `/admin` route)
- **Problem:** The backend implements a full RBAC-protected (`@Roles([UserRole.ADMIN])`) admin API for approving/rejecting vendor applications and moderating users/stores, but the frontend has no admin routes, guards, or UI. Without an admin UI, vendor onboarding applications submitted to `POST /vendors/applications` remain in `pending_review` indefinitely unless approved via direct API calls.
- **Expected behavior:** Admin users should be able to sign in and review vendor applications, manage users/stores, and inspect activity logs.
- **Recommended fix:** Add an `adminGuard` (`role === 'admin'`), `/admin` lazy-loaded route, and an Admin Console page wired to `AdminController` endpoints.

#### [Medium] ✅ Completed — Delivery Courier Portal Completely Missing from Frontend
- **Feature:** Delivery Personnel Shipment Dashboard
- **Evidence:**
  - `backend/src/order/order.controller.ts:112-120, 138-152` (`GET /orders/delivery/shipments`, `PATCH /orders/vendor/:sliceId/status` for `UserRole.DELIVERY`)
  - `frontend/src/app/models/platform.ts:4` (`AccountRole` includes `'delivery'`)
  - `frontend/src/app/app.routes.ts` (no `/delivery` route)
- **Problem:** Vendors can assign delivery couriers via `VendorOrdersPage`, and `AccountRole` includes `'delivery'`, but there is no `/delivery` route, guard, or courier UI for delivery users to view assigned shipments (`GET /orders/delivery/shipments`) or mark them `shipped` / `delivered`.
- **Expected behavior:** Users with `role === 'delivery'` should have a dedicated portal to view and update assigned shipments.
- **Recommended fix:** Add a `deliveryGuard`, `/delivery` route, and a Delivery Shipments page wired to `GET /orders/delivery/shipments` and `PATCH /orders/vendor/:sliceId/status`.

#### [Low] ⚠️ Partially Completed — Unused Backend Endpoints: `CommentController`, `CategoryController` Write Routes, `GET /orders/:idOrNumber`
- **Status Note:** `GET /orders/:idOrNumber` is now wired in `CartStore.verifyPayment()`, and `POST /categories` / `PATCH /categories/:id` are wired in `AdminConsolePage`. `CommentController` (`POST/PATCH/DELETE /comment/...`) remains an unintegrated legacy CQRS module in `backend/` (superseded by `EngagementController` reviews/Q&A).
- **Feature:** Store/Product Comments, Admin Category CRUD, Single Order Lookup
- **Evidence:**
  - `backend/src/comment/comment.controller.ts:13-84` (`POST/PATCH /comment/store/:id`, `DELETE /comment/:commentId`, `POST /comment/product/:productId`)
  - `backend/src/category/category.controller.ts:97-132` (`POST /categories`, `PATCH /categories/:id`)
  - `backend/src/order/order.controller.ts:154-165` (`GET /orders/:idOrNumber`)
- **Problem:**
  - `CommentController` appears to be a legacy CQRS module overlapping with `EngagementController` reviews, and is completely unused by the frontend.
  - `POST /categories` and `PATCH /categories/:id` have no Admin UI.
  - `GET /orders/:idOrNumber` is not yet called by `CheckoutPage` or `CustomerAccountPage`.
- **Recommended fix:** Wire `GET /orders/:idOrNumber` for the checkout payment-return flow (see Critical finding above); deprecate/remove `CommentController` if `EngagementController` is canonical, or expose category management in the future Admin Console.

---

## Verification & Checks Performed

| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| Frontend TypeScript Check | `cd frontend; npx tsc -p tsconfig.app.json --noEmit` | **Passed** (exit code 0) | No compile/type errors in `frontend/src` |
| Backend TypeScript Check | `cd backend; npx tsc --noEmit` | **Passed** (exit code 0) | No compile/type errors in `backend/src` |
| Frontend Production Build | `cd frontend; npm run build` | **Passed** (exit code 0) | Browser + SSR server bundles built and 8 routes prerendered |
| Backend Production Build | `cd backend; npm run build` | **Passed** (exit code 0) | `nest build` succeeded |
| Frontend Unit Tests | `cd frontend; npm test -- --watch=false` | **Passed** (2 files, 39/39 tests) | `alignment-contracts.spec.ts` (6) + `app.spec.ts` (33) |
| Backend Unit Tests | `cd backend; npm test -- --passWithNoTests` | **Passed** (10 suites, 33/33 tests) | All NestJS unit test suites passed |
| DB Migrations & Live E2E | — | **Not run** | `backend/.env` is not present (`Test-Path backend/.env` = `False`); no live Postgres or dev servers were started |

---

## Recommended Implementation Order for Next Agent

1. **Fix Checkout Payment Return (`CheckoutPage` + `CartStore.verifyPayment`)** — Unblocks end-to-end checkout & Chapa/mock-checkout confirmation.
2. **Wire Vendor Product Editor & Product List Actions (`VendorProductEditorPage`, `VendorProductsPage`, `CatalogRepository`)** — Ensures vendor-created/edited/published/deleted products and attached 3D assets persist to PostgreSQL and sync draft/archived items.
3. **Fix `VendorStudioStore` Post-Login Sync & Order Status Flow (`VendorDashboardShell`, `VendorOrdersPage`)** — Ensures vendor data loads after login, sign-out revokes tokens, and status transitions match backend rules.
4. **Fix Account & Engagement Sync Gaps (`CustomerAccountPage`, `AuthStore`, `UserActivityStore`, `ProductDetailPage`, `MarketplaceEngagementStore`)** — Removes silent local fallbacks and syncs addresses, wishlist, reviews, and Q&A with the backend.
5. **Wire Vendor Analytics (`VendorAnalyticsGenerator` / `VendorAnalyticsPage`)** — Connects `GET /vendor-studio/analytics` and `GET /vendor-studio/analytics/trends`.
6. **Build Missing Role Portals (`Admin Console` & `Delivery Courier Portal`)** — Unlocks vendor application approval and courier fulfillment workflows.
