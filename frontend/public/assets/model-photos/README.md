# Gebeya Model Photography Manifest (`schemaVersion: 2.0.0`)

`manifest.json` is the single runtime registry for **vendor-approved, product- and variant-specific human model photography** displayed inside the Gebeya Model View Studio (`/try-on`).

## Strict Integrity & Provenance Policy

1. **No Fabrication or Substitution**: Never populate this manifest with stock photographs, unrelated products, or renders generated from illustrative 3D `.glb` assets.
2. **Exact SKU & Variant Ownership**: `productId` and `variantId` must exist in the Gebeya catalog and belong together.
3. **Single-Shoot Continuity**: `front`, `back`, optional `side`, `detail`, `additionalDetails`, `video`, and `turntable360` frames inside a set must come from the same human model (`modelId`) and studio session (`shootId`).
4. **URL Existence Is Not Verification**: Every set MUST carry `provenance.approvalStatus: "vendor_approved"`, a non-empty `provenance.approvedBy`, and a valid `provenance.sourceType` (`"vendor_studio" | "marketplace_studio" | "authorized_brand"`). Entries marked `pending_review`, `rejected`, or `unverified` are automatically rejected by `validateModelPhotoManifest()` and fall back honestly to the standard product photograph.
5. **Distinct Views & Safe URLs**: `back.url` must differ from `front.url`; all URLs must be safe `/assets/...` paths or `https://...` URLs; `alt` text must be at least 6 characters; optional `turntable360` sequences must supply at least 8 unique ordered photographs with `frameCount === frames.length`.
6. **Customer UI Privacy**: `photoSetId`, `modelId`, and `shootId` are internal catalog identifiers and are never printed as raw IDs in the shopper-facing interface.

## Production Status

`manifest.json` currently ships with `"sets": []` because genuine vendor studio shoots have not yet been supplied. Until real approved shoots are added, the studio displays each product's standard photograph and explicitly informs shoppers that model photography is unavailable for that item and colorway.

## Schema Example (v2.0.0)

```json
{
  "schemaVersion": "2.0.0",
  "sets": [
    {
      "photoSetId": "SET-ADDIS-SHEMMA-IVORY-2026A",
      "productId": "prod-shemma-coat",
      "variantId": "var-coat-ivory",
      "modelId": "MDL-AA-014",
      "modelDisplayName": "Selam",
      "shootId": "SHOOT-ADDIS-2026-04-A",
      "shootDate": "2026-04-12",
      "shootStudio": "Addis Atelier Lookbook Studio",
      "modelHeightCm": 179,
      "modelWearingSize": "M",
      "shootNote": "Photographed in natural diffused daylight.",
      "provenance": {
        "approvalStatus": "vendor_approved",
        "approvedBy": "Addis Atelier Creative Desk",
        "approvedAt": "2026-04-15T10:30:00Z",
        "sourceType": "vendor_studio",
        "licenseNote": "Cleared for Gebeya storefront editorial use"
      },
      "front": {
        "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/front-1200w.webp",
        "thumbnailUrl": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/front-320w.webp",
        "srcSet": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/front-600w.webp 600w, /assets/model-photos/prod-shemma-coat/var-coat-ivory/front-1200w.webp 1200w",
        "sizes": "(min-width: 1024px) 58vw, 100vw",
        "width": 1200,
        "height": 1500,
        "alt": "Shemma Tailored Overcoat in Alabaster Ivory worn by studio model — front view"
      },
      "back": {
        "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/back-1200w.webp",
        "alt": "Shemma Tailored Overcoat in Alabaster Ivory worn by studio model — back view"
      },
      "side": {
        "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/side-1200w.webp",
        "alt": "Shemma Tailored Overcoat in Alabaster Ivory worn by studio model — side profile"
      },
      "detail": {
        "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/detail-1200w.webp",
        "alt": "Shemma Tailored Overcoat handwoven cotton lapel and button detail"
      },
      "video": {
        "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/runway-turn.mp4",
        "posterUrl": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/video-poster.webp",
        "alt": "Studio movement clip of Shemma Tailored Overcoat in Alabaster Ivory",
        "mimeType": "video/mp4",
        "durationSec": 12,
        "mutedByDefault": true
      },
      "turntable360": {
        "sequenceId": "SEQ-SHEMMA-IVORY-24F",
        "frameCount": 24,
        "direction": "clockwise",
        "altPrefix": "Shemma Tailored Overcoat in Alabaster Ivory",
        "frames": [
          {
            "url": "/assets/model-photos/prod-shemma-coat/var-coat-ivory/360/frame-01.webp",
            "alt": "Shemma Tailored Overcoat in Alabaster Ivory — 360 degree photograph 1 of 24"
          }
        ]
      }
    }
  ]
}
```
