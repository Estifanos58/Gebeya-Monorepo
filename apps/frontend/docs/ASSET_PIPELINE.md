# Gebeya 3D Asset Pipeline

Gebeya uses a **single authoritative 3D asset build pipeline** (`scripts/build-real-3d-catalog.mjs`) paired with an automated integrity verifier (`scripts/verify-assets.mjs`). All obsolete procedural and hybrid generator scripts have been removed so there is only one deterministic source of truth for display models, avatars, wearables, LODs, and attribution manifests.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run assets:build` | Full deterministic rebuild: processes all 6 VALID avatars + skin-aware LODs, all 15 display GLBs + LODs, and all 8 re-rigged wearable GLBs + LODs, and regenerates manifests with SHA-256 hashes. |
| `npm run assets:build:avatars` | Rebuilds genuine skin-aware avatar LODs (`avatar-*.lod.glb`) for all 6 VALID avatars and synchronizes hashes and provenance across both manifests without re-downloading display/wearable sources. |
| `npm run assets:verify` | Parses every full and LOD GLB with Three.js `GLTFLoader` + `MeshoptDecoder`, checks SHA-256 hashes against manifests, rejects duplicate full/LOD files, enforces avatar & catalog LOD reduction thresholds, verifies matching studio product photographs, verifies attribution metadata, and validates all 48 (8 wearables × 6 avatars) skeleton bindings. |
| `npm run assets:render-photos` | Deterministically renders 960×720 editorial studio photographs directly from all 15 real-world display GLBs (`public/assets/models/*.glb`) into `public/assets/products/<slug>.jpg` so every 2D product image matches its 3D model 1-to-1. Supports `--only=<slug>`. |

Additional CLI flags supported directly by `node scripts/build-real-3d-catalog.mjs`:
- `--avatars-only`: regenerate avatar LODs and sync manifest hashes/counts.
- `--catalog-only`: rebuild the 15 display models and 8 wearables while preserving existing avatar records.
- `--only=<key>`: rebuild a single display asset (and its paired wearable if present) and update manifests.
- `--sync-manifests`: recompute exact byte sizes, triangle counts, and SHA-256 hashes from GLBs already on disk.
- `--redownload-avatars`: force re-fetching upstream VALID avatar GLBs from GitHub before regenerating LODs.

## Outputs & Registries

- `public/assets/models/asset-register.json` — authoritative registry for the 15 standalone display GLBs (+ 15 LODs).
- `public/assets/tryon/tryon-register.json` — authoritative registry for the 6 VALID digital human avatars (+ 6 skin-aware LODs) and 8 re-rigged wearable GLBs (+ 8 LODs) targeting `valid-humanoid-v2` (22 core canonical bones).

Both registries record per-asset provenance (`creator`, `sourceUrl`, `license`, `licenseUrl`, `modifications`, `modelRepresentation`, `version`, `hasLod`, `fullBytes`, `lodBytes`, `triangles`, `lodTriangles`, `sha256`, `lodSha256`) and directly power the in-app **3D Asset Credits** (`/asset-credits`) attribution page.

## Avatar LOD Strategy

- Original VALID digital human avatars (`~58.7k` triangles, `2048×2048` WebP textures, 84–114 bones) are preserved unmodified for full-detail studio inspection.
- Companion avatar LODs (`avatar-*.lod.glb`) are generated via skin-aware `MeshoptSimplifier` (`ratio: 0.42`, `lockBorder: true`) + `1024×1024` WebP texture compression + non-quantizing `EXT_meshopt_compression` (`FILTER`), reducing file size by ~50% and triangle count by ~56% while keeping all 22 canonical bones, skin weights (`JOINTS_0`/`WEIGHTS_0`), UVs, and materials intact.
- If an avatar fails integrity or reduction thresholds (`<=75%` bytes, `<=70%` triangles), the pipeline explicitly records `hasLod: false` and `lodUrl: null` rather than copying the full model.
