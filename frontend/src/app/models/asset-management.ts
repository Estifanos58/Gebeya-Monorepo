import { CANONICAL_BONE_NAMES, CANONICAL_RIG_VERSION, CANONICAL_SKELETON_ID } from './try-on';

export type AssetRepresentationType = 'exact' | 'illustrative';
export type AssetKind = 'display' | 'wearable' | 'avatar';

export interface SellerAssetUploadSpec {
  readonly schemaVersion: string;
  readonly allowedMimeTypes: readonly string[];
  readonly maxDisplayFileBytes: number;
  readonly maxWearableFileBytes: number;
  readonly maxDisplayTriangles: number;
  readonly maxWearableTriangles: number;
  readonly recommendedLodTriangleRatio: number;
  readonly allowedExtensions: readonly string[];
  readonly primaryTintMaterialToken: string;
  readonly requiredWearableSkeletonId: string;
  readonly requiredWearableRigVersion: string;
  readonly requiredWearableBones: readonly string[];
  readonly requiresLicenseAttestation: boolean;
}

export const SELLER_ASSET_UPLOAD_SPEC: SellerAssetUploadSpec = {
  schemaVersion: '1.1.0',
  allowedMimeTypes: ['model/gltf-binary'],
  maxDisplayFileBytes: 3 * 1024 * 1024,
  maxWearableFileBytes: 3 * 1024 * 1024,
  maxDisplayTriangles: 80_000,
  maxWearableTriangles: 65_000,
  recommendedLodTriangleRatio: 0.55,
  allowedExtensions: [
    'EXT_meshopt_compression',
    'KHR_draco_mesh_compression',
    'KHR_texture_basisu',
    'EXT_texture_webp',
    'KHR_materials_pbrSpecularGlossiness',
    'KHR_materials_clearcoat',
    'KHR_materials_ior',
    'KHR_materials_specular',
    'KHR_materials_transmission',
    'KHR_materials_variants',
    'KHR_materials_unlit',
    'KHR_mesh_quantization',
  ],
  primaryTintMaterialToken: 'primary_tint',
  requiredWearableSkeletonId: CANONICAL_SKELETON_ID,
  requiredWearableRigVersion: CANONICAL_RIG_VERSION,
  requiredWearableBones: CANONICAL_BONE_NAMES,
  requiresLicenseAttestation: true,
};

export interface GlbValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface GlbValidationMetrics {
  byteLength: number;
  gltfVersion: string | null;
  meshCount: number;
  primitiveCount: number;
  materialCount: number;
  textureCount: number;
  skinCount: number;
  animationCount: number;
  estimatedTriangles: number;
  hasPrimaryTintMaterial: boolean;
  canonicalBonesFound: string[];
  missingCanonicalBones: string[];
  extensionsUsed: string[];
  extensionsRequired: string[];
}

export interface GlbValidationReport {
  valid: boolean;
  kind: AssetKind;
  issues: GlbValidationIssue[];
  errors: GlbValidationIssue[];
  warnings: GlbValidationIssue[];
  metrics: GlbValidationMetrics;
}

export interface SellerAssetSubmissionDraft {
  productId: string;
  vendorId: string;
  kind: AssetKind;
  modelRepresentation: AssetRepresentationType;
  filename: string;
  creator: string;
  license: string;
  licenseUrl?: string;
  rightsConfirmed: boolean;
  validationReport: GlbValidationReport;
}
