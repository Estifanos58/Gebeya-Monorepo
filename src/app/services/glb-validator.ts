import { Injectable } from '@angular/core';
import {
  AssetKind,
  GlbValidationIssue,
  GlbValidationMetrics,
  GlbValidationReport,
  SELLER_ASSET_UPLOAD_SPEC,
} from '../models/asset-management';
import { CANONICAL_BONE_NAMES } from '../models/try-on';

const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_VERSION = 2;
const CHUNK_TYPE_JSON = 0x4e4f534a; // 'JSON'

export interface GlbValidationOptions {
  kind?: AssetKind;
  maxBytes?: number;
  maxTriangles?: number;
  requirePrimaryTint?: boolean;
  requireCanonicalSkeleton?: boolean;
}

interface RawGltfJson {
  asset?: { version?: string; generator?: string };
  meshes?: Array<{
    name?: string;
    primitives?: Array<{
      indices?: number;
      attributes?: Record<string, number>;
      material?: number;
      mode?: number;
    }>;
  }>;
  accessors?: Array<{ count?: number; type?: string }>;
  materials?: Array<{ name?: string }>;
  textures?: Array<unknown>;
  images?: Array<unknown>;
  skins?: Array<{ joints?: number[]; skeleton?: number }>;
  nodes?: Array<{ name?: string }>;
  animations?: Array<{ name?: string }>;
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}

function createEmptyMetrics(byteLength: number): GlbValidationMetrics {
  return {
    byteLength,
    gltfVersion: null,
    meshCount: 0,
    primitiveCount: 0,
    materialCount: 0,
    textureCount: 0,
    skinCount: 0,
    animationCount: 0,
    estimatedTriangles: 0,
    hasPrimaryTintMaterial: false,
    canonicalBonesFound: [],
    missingCanonicalBones: [],
    extensionsUsed: [],
    extensionsRequired: [],
  };
}

/**
 * Pure binary & JSON-chunk validator for glTF 2.0 (.glb) assets.
 * Runs synchronously without WebGL, suitable for both runtime safety checks
 * and seller 3D asset upload validation pipelines.
 */
export function validateGlbArrayBuffer(
  buffer: ArrayBuffer,
  options: GlbValidationOptions = {},
): GlbValidationReport {
  const kind: AssetKind = options.kind ?? 'display';
  const maxBytes =
    options.maxBytes ??
    (kind === 'display'
      ? SELLER_ASSET_UPLOAD_SPEC.maxDisplayFileBytes
      : SELLER_ASSET_UPLOAD_SPEC.maxWearableFileBytes);
  const maxTriangles =
    options.maxTriangles ??
    (kind === 'display'
      ? SELLER_ASSET_UPLOAD_SPEC.maxDisplayTriangles
      : SELLER_ASSET_UPLOAD_SPEC.maxWearableTriangles);
  const requirePrimaryTint = options.requirePrimaryTint ?? kind === 'wearable';
  const requireCanonicalSkeleton =
    options.requireCanonicalSkeleton ?? (kind === 'wearable' || kind === 'avatar');

  const issues: GlbValidationIssue[] = [];
  const metrics = createEmptyMetrics(buffer.byteLength);

  const finalize = (): GlbValidationReport => {
    const errors = issues.filter((i) => i.severity === 'error');
    const warnings = issues.filter((i) => i.severity === 'warning');
    return {
      valid: errors.length === 0,
      kind,
      issues,
      errors,
      warnings,
      metrics,
    };
  };

  if (buffer.byteLength < 20) {
    issues.push({
      code: 'GLB_TRUNCATED',
      severity: 'error',
      message: 'File is too small to be a valid glTF 2.0 binary (.glb).',
    });
    return finalize();
  }

  if (buffer.byteLength > maxBytes) {
    issues.push({
      code: 'GLB_SIZE_EXCEEDED',
      severity: 'error',
      message: `File size ${(buffer.byteLength / (1024 * 1024)).toFixed(2)} MB exceeds the ${(maxBytes / (1024 * 1024)).toFixed(1)} MB budget.`,
    });
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  if (magic !== GLB_MAGIC) {
    issues.push({
      code: 'GLB_INVALID_MAGIC',
      severity: 'error',
      message: 'Invalid GLB header magic — expected glTF binary container.',
    });
    return finalize();
  }

  if (version !== GLB_VERSION) {
    issues.push({
      code: 'GLB_UNSUPPORTED_VERSION',
      severity: 'error',
      message: `Unsupported GLB container version ${version} — glTF 2.0 is required.`,
    });
    return finalize();
  }

  if (declaredLength !== buffer.byteLength) {
    issues.push({
      code: 'GLB_LENGTH_MISMATCH',
      severity: 'error',
      message: `Declared GLB byte length (${declaredLength}) does not match actual buffer size (${buffer.byteLength}).`,
    });
  }

  const chunk0Length = view.getUint32(12, true);
  const chunk0Type = view.getUint32(16, true);
  if (chunk0Type !== CHUNK_TYPE_JSON || 20 + chunk0Length > buffer.byteLength) {
    issues.push({
      code: 'GLB_INVALID_JSON_CHUNK',
      severity: 'error',
      message: 'First GLB chunk is missing, corrupted, or not a JSON chunk.',
    });
    return finalize();
  }

  let gltf: RawGltfJson;
  try {
    const jsonBytes = new Uint8Array(buffer, 20, chunk0Length);
    const jsonText = new TextDecoder('utf-8').decode(jsonBytes);
    gltf = JSON.parse(jsonText) as RawGltfJson;
  } catch {
    issues.push({
      code: 'GLB_MALFORMED_JSON',
      severity: 'error',
      message: 'Could not parse embedded glTF JSON descriptor.',
    });
    return finalize();
  }

  metrics.gltfVersion = gltf.asset?.version ?? null;
  if (!metrics.gltfVersion || !metrics.gltfVersion.startsWith('2.')) {
    issues.push({
      code: 'GLTF_VERSION_INVALID',
      severity: 'error',
      message: `Expected glTF asset version 2.x, found "${metrics.gltfVersion ?? 'missing'}".`,
    });
  }

  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const textures = Array.isArray(gltf.textures) ? gltf.textures : [];
  const skins = Array.isArray(gltf.skins) ? gltf.skins : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];

  metrics.meshCount = meshes.length;
  metrics.materialCount = materials.length;
  metrics.textureCount = textures.length;
  metrics.skinCount = skins.length;
  metrics.animationCount = animations.length;
  metrics.extensionsUsed = Array.isArray(gltf.extensionsUsed) ? [...gltf.extensionsUsed] : [];
  metrics.extensionsRequired = Array.isArray(gltf.extensionsRequired)
    ? [...gltf.extensionsRequired]
    : [];

  let primitiveCount = 0;
  let estimatedTriangles = 0;
  for (const mesh of meshes) {
    const prims = Array.isArray(mesh.primitives) ? mesh.primitives : [];
    primitiveCount += prims.length;
    for (const prim of prims) {
      const mode = prim.mode ?? 4; // 4 = TRIANGLES
      if (typeof prim.indices === 'number' && accessors[prim.indices]?.count) {
        const count = accessors[prim.indices].count ?? 0;
        estimatedTriangles += mode === 4 ? Math.floor(count / 3) : Math.max(0, count - 2);
      } else if (
        prim.attributes &&
        typeof prim.attributes['POSITION'] === 'number' &&
        accessors[prim.attributes['POSITION']]?.count
      ) {
        const count = accessors[prim.attributes['POSITION']].count ?? 0;
        estimatedTriangles += mode === 4 ? Math.floor(count / 3) : Math.max(0, count - 2);
      }
    }
  }
  metrics.primitiveCount = primitiveCount;
  metrics.estimatedTriangles = estimatedTriangles;

  if (metrics.meshCount === 0 || metrics.primitiveCount === 0) {
    issues.push({
      code: 'GLTF_NO_MESHES',
      severity: 'error',
      message: 'GLB contains no renderable meshes or geometry primitives.',
    });
  }

  if (metrics.estimatedTriangles > maxTriangles) {
    issues.push({
      code: 'GLTF_TRIANGLE_BUDGET_EXCEEDED',
      severity: 'warning',
      message: `Estimated triangle count (${metrics.estimatedTriangles.toLocaleString()}) exceeds recommended budget (${maxTriangles.toLocaleString()}). Consider meshopt/LOD decimation.`,
    });
  }

  // Audit required extensions against allowed runtime decoder list
  const allowedExt = new Set(SELLER_ASSET_UPLOAD_SPEC.allowedExtensions);
  for (const ext of metrics.extensionsRequired) {
    if (!allowedExt.has(ext)) {
      issues.push({
        code: 'GLTF_UNSUPPORTED_EXTENSION',
        severity: 'error',
        message: `Required glTF extension "${ext}" is not supported by the Gebeya runtime.`,
      });
    }
  }

  // Check primary_tint convention for live colorway swapping
  const tintToken = SELLER_ASSET_UPLOAD_SPEC.primaryTintMaterialToken.toLowerCase();
  metrics.hasPrimaryTintMaterial = materials.some((m) =>
    (m.name ?? '').toLowerCase().includes(tintToken),
  );
  if (!metrics.hasPrimaryTintMaterial) {
    issues.push({
      code: 'GLTF_MISSING_PRIMARY_TINT',
      severity: requirePrimaryTint ? 'error' : 'warning',
      message: `No material name contains "${SELLER_ASSET_UPLOAD_SPEC.primaryTintMaterialToken}" for live finish/colorway switching.`,
    });
  }

  // Check canonical humanoid rig compliance for wearables & avatars
  if (requireCanonicalSkeleton) {
    if (metrics.skinCount === 0) {
      issues.push({
        code: 'GLTF_MISSING_SKIN',
        severity: 'error',
        message: `Rigged ${kind} assets must include at least one glTF skin bound to ${SELLER_ASSET_UPLOAD_SPEC.requiredWearableSkeletonId}.`,
      });
    }
    const nodeNames = new Set(nodes.map((n) => n.name).filter((n): n is string => Boolean(n)));
    const found: string[] = [];
    const missing: string[] = [];
    for (const bone of CANONICAL_BONE_NAMES) {
      if (nodeNames.has(bone)) {
        found.push(bone);
      } else {
        missing.push(bone);
      }
    }
    metrics.canonicalBonesFound = found;
    metrics.missingCanonicalBones = missing;
    if (missing.length > 0) {
      issues.push({
        code: 'GLTF_MISSING_CANONICAL_BONES',
        severity: 'error',
        message: `Missing ${missing.length} canonical ${SELLER_ASSET_UPLOAD_SPEC.requiredWearableSkeletonId} bones: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '...' : ''}.`,
      });
    }
  }

  return finalize();
}

@Injectable({ providedIn: 'root' })
export class GlbValidatorService {
  readonly uploadSpec = SELLER_ASSET_UPLOAD_SPEC;

  validateBuffer(buffer: ArrayBuffer, options?: GlbValidationOptions): GlbValidationReport {
    return validateGlbArrayBuffer(buffer, options);
  }

  async validateFile(file: File, options?: GlbValidationOptions): Promise<GlbValidationReport> {
    const buffer = await file.arrayBuffer();
    return validateGlbArrayBuffer(buffer, options);
  }
}
