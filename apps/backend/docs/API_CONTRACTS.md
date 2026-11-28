# Gebeya Backend API Contracts

Base URL (local development): `http://localhost:3000`
Swagger/OpenAPI UI: `GET /api-docs`

Authentication supports either HTTP-only `accessToken` cookie or `Authorization: Bearer <token>`.
CORS is configured via `CORS_ORIGINS` / `FRONTEND_URL` with `credentials: true`. In production (`NODE_ENV=production`), auth cookies use `httpOnly: true`, `secure: true`, and `sameSite: 'none'`.

---

## 1. Auth & Account (`/auth`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/signup` | Public | Register `customer` or `vendor` (min 8-char password). Accepts `name` or `firstName`/`lastName`, `phone` or `phoneNumber`. |
| `POST` | `/auth/login` | Public | Authenticate and set `accessToken` + `refreshToken` cookies and return `{ message, user, accessToken }`. |
| `POST` | `/auth/logout` | Bearer/Cookie | Revoke refresh token hash and clear auth cookies. |
| `POST` | `/auth/refresh-token` | Public | Rotate refresh token from cookie or body and issue new `accessToken`. |
| `POST` | `/auth/verify-otp` | Bearer/Cookie | Verify 6-digit email OTP (`{ otp: number }`). |
| `POST` | `/auth/resend-otp` | Bearer/Cookie | Regenerate email verification OTP. |
| `POST` | `/auth/forgot-password` | Public | Request password reset temporary token (`{ email }`). |
| `POST` | `/auth/reset-password` | Public | Complete password reset (`?token=...&email=...`, `{ newPassword }`, min 8 chars). |
| `POST` | `/auth/change-password` | Bearer/Cookie | Update password (`{ currentPassword, newPassword }`). |
| `GET` | `/auth/me` | Bearer/Cookie | Return sanitized `AuthUser` with `savedAddresses` and `vendorId`. |
| `PATCH` | `/auth/me` | Bearer/Cookie | Update profile (`firstName`, `lastName`, `displayName`, `phoneNumber`, `address`, `profilePicture`). Email cannot be changed here. |
| `GET` | `/auth/addresses` | Bearer/Cookie | List saved addresses. |
| `POST` | `/auth/addresses` | Bearer/Cookie | Create saved address (first address automatically defaults to `isDefault: true`). |
| `PATCH` | `/auth/addresses/:id` | Bearer/Cookie | Update saved address. |
| `DELETE` | `/auth/addresses/:id` | Bearer/Cookie | Delete saved address (promotes remaining address if default was deleted). |

Example `POST /auth/login` response:
```json
{
  "message": "User logged in successfully",
  "user": {
    "id": "user-demo-customer",
    "uuid": "...",
    "name": "Selamawit Bekele",
    "firstName": "Selamawit",
    "lastName": "Bekele",
    "email": "selam.customer@gebeya.demo",
    "phone": "+251 911 482 190",
    "role": "customer",
    "isEmailVerified": true,
    "isActive": true,
    "banned": false,
    "isSimulatedDemo": true,
    "savedAddresses": []
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

---

## 2. Categories, Vendors & Products

- `GET /categories` (Public), `GET /categories/:idOrSlug` (Public)
- `GET /vendors` or `GET /store` (Public, paginated + filterable by `search`, `category`, `verified`, `featuredInAtrium`)
- `GET /vendors/:idOrSlug` (Public)
- `POST /vendors/applications` (Authenticated) — submits application in `pending_review`
- `GET /vendors/applications/me` (Authenticated)
- `PATCH /vendors/my-store` (`vendor` role)
- `GET /product` or `GET /products` (Public, paginated + filterable by `category`, `vendorId`/`storeId`, `search`, `primaryMaterial`, `colorFamily`, `featuredIn3D`, `isNewArrival`, `isFeaturedInAtrium`, `minRange`, `maxRange`, `sortBy`, `sortOrder`)
- `GET /product/:idOrSlug` (Public) — includes `variants` and normalized `skus`
- `POST /product` (`vendor` role) — creates product + variants + SKUs transactionally
- `PATCH /product/:id` (`vendor` role) — updates product fields, syncs variants/SKUs, and updates owned SKUs
- `PATCH /product/:id/status` (`vendor` role) — `published` | `draft` | `archived`
- `POST /product/:id/inventory/adjust` (`vendor` role) — `{ skuId, delta, reason, note? }`

---

## 3. Cart, Checkout, Orders & Payments

- `GET /cart`, `POST /cart/add` (`{ productSkuId, quantity }`), `PATCH /cart/update`, `DELETE /cart/delete`, `DELETE /cart/:id`
- `POST /order` (Authenticated) — `{ cartId?, recipient?, email?, city?, deliveryAddress, contactInfo, deliveryNotes? }` -> returns `CustomerOrder` with `vendorOrders[]`
- `GET /order`, `GET /order/:idOrNumber`
- `GET /order/vendor/my-orders` (`vendor` role), `PATCH /order/vendor/:sliceId/status` (`vendor` | `delivery` | `admin`)
- `POST /payment/chapa/initialize` (`{ orderId, idempotencyKey? }`), `POST /payment/chapa/verify` (`{ tx_ref }`), `POST /payment/chapa/webhook` (Public, HMAC-SHA256 verified via `CHAPA_WEBHOOK_SECRET`)

---

## 4. Engagement, Vendor Studio & Admin

- `GET /engagement/products/:productId/reviews` (Public), `POST /engagement/products/:productId/reviews` (Authenticated; `verifiedPurchase` computed server-side)
- `GET /engagement/products/:productId/questions` (Public), `POST /engagement/products/:productId/questions`, `POST /engagement/questions/:questionId/answer` (`vendor` role)
- `GET/POST/DELETE /engagement/wishlist`, `GET/POST /engagement/recently-viewed`
- `GET /engagement/wearables` (Public), `GET/POST/DELETE /engagement/outfits`
- `GET /vendor-studio/inventory-logs`, `GET /vendor-studio/notifications`, `PATCH /vendor-studio/notifications/:id/read`, `POST /vendor-studio/notifications/read-all`, `GET /vendor-studio/activity`, `GET/POST/DELETE /vendor-studio/assets-3d`, `GET /vendor-studio/analytics` (`vendor` role)
- `GET /admin/vendor-applications`, `POST /admin/vendor-applications/:id/review`, `GET /admin/users`, `POST /admin/user/ban/:userId`, `POST /admin/user/unban/:userId`, `GET /admin/store`, `POST /admin/store/ban/:storeId`, `POST /admin/store/unban/:storeId`, `GET /admin/activities` (`admin` role)
