# Frontend-to-Backend Data Mapping

This document maps the Angular reference models in `frontend/src/app/models/` and `frontend/src/app/data/` to the PostgreSQL TypeORM entities in `backend/src/entities/` and API response DTOs in `backend/src/common/mappers/marketplace.mapper.ts`.

## Identifier Strategy

- Every PostgreSQL table uses a `uuid` primary key (`id`).
- Seeded frontend records preserve their stable string IDs (e.g. `prod-shemma-coat`, `vendor-addis-atelier`, `cat-fashion`) in `external_id` and use a deterministic UUIDv4 derived from `external_id` (`deterministicUuid(externalId)`).
- Public lookup endpoints (`GET /categories/:idOrSlug`, `GET /vendors/:idOrSlug`, `GET /product/:idOrSlug`) accept UUID, `externalId`, or `slug`.
- Response mappers return `id: externalId ?? uuid` alongside `uuid` so future frontend adapters can match existing IDs seamlessly.

## Entity & Model Mapping

| Frontend Model / Source | Backend Entity (Table) | Key Relationships & Notes |
| --- | --- | --- |
| `CategoryDefinition` (`mock-catalog.ts`) | `Category` (`Category`) | Preserves `slug`, `shortLabel`, `accentHex`, `bannerImage`, `gatewayPosition`, `gatewayRotationY`, `gatewayCameraPosition`, `gatewayCameraTarget` (jsonb). |
| `Vendor` (`marketplace.ts`, `mock-catalog.ts`) | `Store` (`store`) | Preserves `slug`, `origin`, `founded`, `categories` (jsonb), `primaryColor`, `secondaryColor`, `showroomEnabled`, `showroomTemplate`, `featuredProductIds`, `isFeaturedInAtrium`, `rating`, `isVerified`, `leadTimeDays`, `returnPolicy`. `user` is nullable so all 52 showcase vendors can exist without fabricating login accounts. |
| `Product` (`marketplace.ts`, `mock-catalog.ts`) | `Product` (`products`) | Belongs to `Store` and `Category`. Preserves `price`, `currency`, `materials`, `primaryMaterial`, `colorFamily`, `dimensions`, `editionNote`, `galleryImages`, `sizeChart`, `modelPhotoSets`, `displayModelUrl`, `lodDisplayModelUrl`, `wearableModelUrl`, `lodWearableModelUrl`, `wearableGarmentId`, `modelRepresentation`, `sellerAssetMetadata`, `modelScale`, `targetDimensionsM`, `modelPivot`, `modelRotationY`, `proceduralType`, `proceduralStudioModel`, `status`. |
| `ProductVariant` (`marketplace.ts`) | `ProductVariant` (`product_variants`) | Child of `Product`. Preserves `swatchHex`, `threeTintHex`, `priceDelta`, `inStock`, `stockQuantity`, `skuCode`, `lowStockThreshold`. |
| Variant x Size Inventory | `ProductSkus` (`product_skus`) | Child of `Product` and `ProductVariant`. Represents each `(product, variant, size)` sellable SKU with `quantity`, `reservedQuantity`, `price`, `prevPrice`, `skuCode`. |
| `AuthUser` & `StoredCredentialUser` (`platform.ts`, `auth-store.ts`) | `User` (`users`) + `Credentials` (`credentials`) | Passwords hashed with bcrypt; refresh tokens stored as SHA-256 hashes. |
| `SavedAddress` (`platform.ts`) | `SavedAddress` (`saved_addresses`) | Child of `User` with `isDefault` management. |
| `VendorApplication` (`platform.ts`, `auth-store.ts`) | `VendorApplication` (`vendor_applications`) | Submitted by `User`; `status` (`pending_review`, `approved`, `changes_requested`, `rejected`). Admin approval provisions `Store` and upgrades user role to `vendor`. |
| `WearableGarment` (`try-on.ts`, `tryon-catalog.ts`) | `WearableGarment` (`wearable_garments`) | Links `Product` and `Store` to `garmentSlot`, `defaultVariantId`, `defaultSize`, `availableSizes`. |
| `SavedOutfitLook` (`try-on.ts`) | `SavedTryOnOutfit` (`saved_tryon_outfits`) | Persists `User`'s saved `wornGarments` map and `shoeSizeSystem`. |
| `ProductReview` (`marketplace-engagement.ts`) | `ProductReview` (`product_reviews`) | `verifiedPurchase` is computed server-side from real non-simulated orders. Seeded reviews have `isSimulatedDemo: true` and `verifiedPurchase: false`. |
| `ProductQuestion` (`marketplace-engagement.ts`) | `ProductQuestion` (`product_questions`) | Only the owning vendor of the product's `Store` can post an `answer`. |
| `CustomerOrderRecord` (`platform.ts`, `vendor-studio-store.ts`) | `CustomerOrder` (`customer_orders`) | Parent multi-vendor checkout order; owns `Payment` records. |
| `VendorOrderSlice` (`platform.ts`, `vendor-studio-store.ts`) | `VendorOrder` (`vendor_orders`) | Per-vendor fulfillment slice under `CustomerOrder` with `status`, `trackingNumber`, and `timeline` (jsonb). |
| `OrderLineItem` (`platform.ts`) | `OrderItem` (`order_items`) | Line items under `VendorOrder` referencing `Product` and `ProductSkus`. |
| `InventoryLogEntry` (`platform.ts`) | `InventoryLog` (`inventory_logs`) | Audit trail for `restock`, `order_placed`, `manual_adjustment`, `return`, `damaged`. |
| `VendorNotification` (`platform.ts`) | `VendorNotification` (`vendor_notifications`) | Order, low-stock, asset, and store notifications per `Store`. |
| `CustomerActivityEvent` (`platform.ts`) | `CustomerActivityEvent` (`customer_activity_events`) | Storefront engagement events (`purchased`, `wishlisted`, `viewed_3d`, `added_to_bag`). |
| `Vendor3dAsset` (`platform.ts`) | `Vendor3dAsset` (`vendor_3d_assets`) | Permanent 3D asset metadata, `GlbValidationReport`, `storageProvider` (`local` \| `cloudinary`), `publicId`, and uploaded `.glb` URLs via `POST /vendor-studio/assets-3d/upload`. |
| Cart & Wishlist (`CartStore`, `UserActivityStore`) | `Cart` (`cart`), `CartItem` (`cart_item`), `WishlistItem` (`wishlist_items`), `RecentlyViewedItem` (`recently_viewed_items`) | Persistent server-side cart items (referencing `ProductSkus`), unique `(user, product)` wishlist & recently-viewed history. |
| Payments (`CheckoutPage`, `PaymentService`) | `Payment` (`payment`) | Tracks Chapa and Stripe transactions (`pending`, `success`, `failed`, `timeout`), `reference`, `idempotencyKey`, `paymentUrl`, and `gatewayPayload`. |
| Delivery Courier Assignment | `VendorOrder.assignedDeliveryUser` (`vendor_orders`) | Links `VendorOrder` fulfillment slices to `User` accounts with role `delivery`. |
| Legacy Comments & Audit Logs | `Comment` (`comment`), `ActivityLog` (`activity_log`) | Store/product comment threads and system/admin activity audit logs. |
