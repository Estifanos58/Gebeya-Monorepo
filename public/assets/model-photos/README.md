# Gebeya Model Photography Asset Contract

The `/try-on` Model View Studio displays product-specific human model photographs
bound strictly to a single product, color variant, model, and studio shoot.

## Rules

1. **Same-set consistency**: `front`, `back`, `side`, and `detail` images inside a
   `ProductModelPhotoSet` must depict the exact same product, color variant, human
   model, and photography shoot (`photoSetId`).
2. **No fabricated model imagery**: Never place illustrative 3D GLB renders or
   unrelated stock photos in this manifest as human model photographs.
3. **Graceful fallback**: When no entry matches `(productId, variantId)`, the Model
   View Studio automatically displays the product's standard catalog image
   (`product.imageUrl`) and clearly states that model photography is unavailable.

## Adding Verified Photography Sets

Add entries to `public/assets/model-photos/manifest.json` (or attach
`modelPhotoSets` directly on product records in the product data layer):

```json
{
  "schemaVersion": "1.0.0",
  "sets": [
    {
      "photoSetId": "shoot-addis-ss26-shemma-ivory-01",
      "productId": "prod-shemma-coat",
      "variantId": "var-shemma-ivory",
      "modelHeightCm": 176,
      "modelWearingSize": "M",
      "front": {
        "url": "/assets/model-photos/prod-shemma-coat/var-shemma-ivory-front.jpg",
        "alt": "Model wearing Shemma Tailored Overcoat in Raw Ivory, front view"
      },
      "back": {
        "url": "/assets/model-photos/prod-shemma-coat/var-shemma-ivory-back.jpg",
        "alt": "Model wearing Shemma Tailored Overcoat in Raw Ivory, back view"
      }
    }
  ]
}
```
