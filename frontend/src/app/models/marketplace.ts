export type CategorySlug =
  | 'fashion'
  | 'leather-goods'
  | 'footwear'
  | 'fine-jewelry'
  | 'home-objects'
  | 'accessories';

export type ShowroomTemplateId =
  | 'fashion'
  | 'leather'
  | 'jewelry'
  | 'footwear'
  | 'general-retail';

export const SHOWROOM_TEMPLATE_LABELS: Record<ShowroomTemplateId, string> = {
  fashion: 'Atelier Runway Salon',
  leather: 'Saddlery & Leather Gallery',
  jewelry: 'Fine Jewelry Vault',
  footwear: 'Footwear Terrace',
  'general-retail': 'Architectural Design Studio',
};

export type QualityProfile = 'high' | 'balanced' | 'lite';

export const QUALITY_PROFILE_LABELS: Record<QualityProfile, string> = {
  high: 'High',
  balanced: 'Balanced',
  lite: 'Lite',
};

export type AssetLoadingStatus = 'idle' | 'loading' | 'loaded' | 'fallback' | 'error';

export interface RenderMetrics {
  profile: QualityProfile;
  dpr: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  shadowsEnabled: boolean;
  paused: boolean;
  isSoftwareGl: boolean;
}

export type ProceduralDisplayType =
  | 'overcoat-mannequin'
  | 'blazer-mannequin'
  | 'structured-tote'
  | 'travel-weekender'
  | 'chelsea-boot'
  | 'lowtop-sneaker'
  | 'sculpted-cuff'
  | 'onyx-signet'
  | 'ceramic-vessel'
  | 'atelier-timepiece';

export type ProceduralStudioObjectType =
  | 'jebena-carafe'
  | 'travertine-lamp'
  | 'sculpted-stool';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CategoryDefinition {
  id: string;
  slug: CategorySlug;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accentHex: string;
  bannerImage: string;
  /** Placement inside the Gebeya Grand Atrium for its clickable architectural gateway */
  gatewayPosition: Vec3Tuple;
  gatewayRotationY: number;
  gatewayCameraPosition: Vec3Tuple;
  gatewayCameraTarget: Vec3Tuple;
}

export interface Vendor {
  id: string;
  slug: string;
  name: string;
  description: string;
  origin: string;
  founded: string;
  logoUrl: string;
  bannerUrl: string;
  categories: CategorySlug[];
  primaryColor: string;
  secondaryColor: string;
  showroomEnabled: boolean;
  showroomTemplate: ShowroomTemplateId;
  featuredProductIds: string[];
  isFeaturedInAtrium: boolean;
  /** Clearly marked demonstration rating */
  rating: number;
  /** Clearly marked demonstration verification status */
  verified: boolean;
  verificationNote: string;
  createdAt: string;
  /** Optional extended storefront & business details managed in Vendor Studio */
  tagline?: string;
  email?: string;
  phone?: string;
  businessRegNumber?: string;
  leadTimeDays?: number;
  returnPolicy?: string;
}

export interface ProductVariant {
  id: string;
  uuid?: string;
  name: string;
  swatchHex: string;
  threeTintHex: string;
  priceDelta: number;
  inStock: boolean;
  /** Optional explicit inventory count (when omitted, InventoryApiGateway resolves stock) */
  stockQuantity?: number;
  /** Optional SKU code for variant-level inventory & fulfillment tracking */
  sku?: string;
  /** Optional low-stock alert threshold (defaults to 3) */
  lowStockThreshold?: number;
}

export interface ProductSku {
  id: string;
  externalId?: string;
  skuCode?: string;
  size: string;
  color: string;
  price: number;
  prevPrice?: number;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  variantId?: string;
}

export type ProductColorFamily =
  | 'ivory-sand'
  | 'obsidian-charcoal'
  | 'cognac-espresso'
  | 'gold-brass'
  | 'terracotta-olive';

export const COLOR_FAMILY_LABELS: Record<ProductColorFamily, string> = {
  'ivory-sand': 'Ivory & Sand',
  'obsidian-charcoal': 'Obsidian & Slate',
  'cognac-espresso': 'Cognac & Espresso',
  'gold-brass': 'Gold & Brass',
  'terracotta-olive': 'Terracotta & Olive',
};

export type ProductMaterialCategory =
  | 'cotton-linen'
  | 'wool-silk'
  | 'leather'
  | 'gold-brass'
  | 'ceramic-stone'
  | 'acetate-optics';

export const MATERIAL_LABELS: Record<ProductMaterialCategory, string> = {
  'cotton-linen': 'Cotton & Linen',
  'wool-silk': 'Wool & Silk',
  leather: 'Full-Grain Leather',
  'gold-brass': 'Gold & Brass',
  'ceramic-stone': 'Stoneware & Travertine',
  'acetate-optics': 'Acetate & Optics',
};

export type ProductModelRepresentation = 'exact' | 'illustrative';

export interface SellerAssetMetadata {
  /** True when the 3D GLB was supplied or approved directly by the vendor for this exact SKU */
  providedBySeller: boolean;
  /** Optional provenance note shown in product inspection / attribution contexts */
  attributionNote?: string;
}

export type ModelPhotoAngle = 'front' | 'back' | 'side' | 'detail';

export type PhotoApprovalStatus =
  | 'vendor_approved'
  | 'pending_review'
  | 'rejected'
  | 'unverified';

export type PhotoSourceType =
  | 'vendor_studio'
  | 'marketplace_studio'
  | 'authorized_brand';

export interface ProductPhotoProvenance {
  /** Only `vendor_approved` sets may be presented as verified model photography */
  approvalStatus: PhotoApprovalStatus;
  /** Vendor representative or studio reviewer who approved the shoot */
  approvedBy?: string;
  /** ISO-8601 timestamp recording when approval was granted */
  approvedAt?: string;
  /** Origin studio or authorized brand source of the photography set */
  sourceType: PhotoSourceType;
  /** Optional usage rights or licensing documentation note */
  licenseNote?: string;
  /** Optional SHA-256 digest of the approved photography package */
  checksumSha256?: string;
}

export interface ProductModelPhotoView {
  /** Relative (`/assets/...`) or HTTPS image URL for this angle */
  url: string;
  /** Accessible descriptive alt text identifying the product, colorway, and viewing angle */
  alt: string;
  /** Optional responsive `srcset` descriptor list for adaptive image loading */
  srcSet?: string;
  /** Optional responsive `sizes` attribute paired with `srcSet` */
  sizes?: string;
  /** Intrinsic pixel width when known */
  width?: number;
  /** Intrinsic pixel height when known */
  height?: number;
  /** Optional smaller thumbnail image URL for navigation rails */
  thumbnailUrl?: string;
}

export interface ProductModelVideoAsset {
  /** Relative (`/assets/...`) or HTTPS video URL */
  url: string;
  /** Poster frame image URL displayed before playback */
  posterUrl: string;
  /** Accessible description of the product-on-model video */
  alt: string;
  /** Optional MIME type (e.g. `video/mp4`, `video/webm`) */
  mimeType?: string;
  /** Optional clip duration in seconds */
  durationSec?: number;
  /** Optional WebVTT captions/descriptions track URL */
  captionsUrl?: string;
  /** Defaults to muted playback unless explicitly set to false */
  mutedByDefault?: boolean;
}

export interface ProductPhotoSequence360 {
  /** Unique identifier for this ordered 360-degree photographic capture */
  sequenceId: string;
  /** Total frame count; must exactly match `frames.length` and be >= 8 */
  frameCount: number;
  /** Ordered actual studio photographs captured around the model/product */
  frames: readonly ProductModelPhotoView[];
  /** Optional capture rotation direction */
  direction?: 'clockwise' | 'counterclockwise';
  /** Optional prefix used in accessible frame descriptions */
  altPrefix?: string;
}

/**
 * Product-specific human model photography set bound strictly to a single product,
 * color variant, human model (`modelId`), and studio shoot (`shootId`).
 * Front, back, optional side/detail photos, video, and 360° photographic frames
 * must belong to the same vendor-approved set; unrelated images are never mixed.
 */
export interface ProductModelPhotoSet {
  /** Internal unique set identifier (never exposed as raw ID in shopper-facing UI) */
  photoSetId: string;
  productId: string;
  variantId: string;
  /** Canonical human model identifier for this photography set */
  modelId: string;
  /** Optional editorial display name for the model */
  modelDisplayName?: string;
  /** Canonical studio shoot session identifier */
  shootId: string;
  /** Optional ISO date string of the photography shoot */
  shootDate?: string;
  /** Optional editorial studio location or partner name */
  shootStudio?: string;
  /** Model height in cm, displayed only when supplied by the photography metadata */
  modelHeightCm?: number;
  /** Size photographed on the model (e.g. 'M', 'EU 41'), displayed only when supplied */
  modelWearingSize?: string;
  /** Optional editorial studio note */
  shootNote?: string;
  /** Mandatory vendor approval and provenance record */
  provenance: ProductPhotoProvenance;
  front: ProductModelPhotoView;
  back?: ProductModelPhotoView;
  side?: ProductModelPhotoView;
  detail?: ProductModelPhotoView;
  /** Optional additional close-up or drape detail views from the same shoot */
  additionalDetails?: readonly ProductModelPhotoView[];
  /** Optional on-model editorial product video from the same shoot */
  video?: ProductModelVideoAsset;
  /** Optional multi-frame 360° photographic sequence from the same shoot */
  turntable360?: ProductPhotoSequence360;
}

export interface ProductSizeChartRow {
  size: string;
  measurements: Record<string, string>;
}

export interface ProductSizeChart {
  title: string;
  unit: 'cm' | 'mm';
  columns: readonly { key: string; label: string }[];
  rows: readonly ProductSizeChartRow[];
  sourceNote: string;
}

export interface Product {
  id: string;
  uuid?: string;
  slug: string;
  name: string;
  vendorId: string;
  vendorUuid?: string;
  vendorName?: string;
  categorySlug: CategorySlug;
  categoryId?: string;
  price: number;
  currency: 'USD';
  tagline: string;
  description: string;
  materials: string;
  primaryMaterial: ProductMaterialCategory;
  colorFamily: ProductColorFamily;
  dimensions: string;
  editionNote: string;
  imageUrl: string;
  fallbackTone: string;
  /** Optional product- and variant-specific human model photography sets (single source of truth) */
  modelPhotoSets?: readonly ProductModelPhotoSet[];
  /** Optional vendor-supplied product measurement chart */
  sizeChart?: ProductSizeChart;
  /** Standalone display GLB path under /assets/models/*.glb (may include pedestal/mannequin) */
  displayModelUrl?: string;
  /** Companion LOD standalone display GLB path */
  lodDisplayModelUrl?: string;
  /** Backward-compatible alias for displayModelUrl */
  modelUrl?: string;
  /** Backward-compatible alias for lodDisplayModelUrl */
  lodModelUrl?: string;
  /** Rigged SkinnedMesh wearable GLB path under /assets/tryon/garments/*.glb */
  wearableModelUrl?: string;
  /** Companion LOD rigged wearable GLB path */
  lodWearableModelUrl?: string;
  /** Linked Model Studio garment ID when this product belongs to the apparel/footwear/eyewear studio */
  wearableGarmentId?: string;
  /** Distinguishes exact seller-provided 3D models from illustrative representative third-party previews */
  modelRepresentation?: ProductModelRepresentation;
  /** Hook for future vendor-uploaded exact 3D product models and seller media verification */
  sellerAssetMetadata?: SellerAssetMetadata;
  /** Model-specific uniform scale multiplier applied after physical-size normalization */
  modelScale?: number;
  /** Target physical bounding-box dimensions in meters */
  targetDimensionsM?: Vec3Tuple;
  /** Local pivot offset in meters (y=0 rests flush on display surface) */
  modelPivot?: Vec3Tuple;
  /** Default orientation rotation around Y axis in radians */
  modelRotationY?: number;
  /** Initial asset loading status before runtime load */
  assetStatus?: AssetLoadingStatus;
  proceduralType: ProceduralDisplayType;
  /** Optional dedicated sculpted Three.js PBR studio object rendered directly in the 3D viewer */
  proceduralStudioModel?: ProceduralStudioObjectType;
  featuredIn3D: boolean;
  isNewArrival: boolean;
  isFeaturedInAtrium: boolean;
  sizes: string[];
  variants: ProductVariant[];
  /** Normalized backend SKU records for (product, variant, size) inventory */
  skus?: ProductSku[];
  /** Publication lifecycle managed in Vendor Studio (defaults to 'published' when omitted) */
  status?: 'published' | 'draft' | 'archived';
  /** Optional multi-image gallery URLs uploaded or linked by the vendor */
  galleryImages?: string[];
  /** Optional ISO timestamp of last vendor edit */
  updatedAt?: string;
  createdAt?: string;
  isSimulatedDemo?: boolean;
  /** Optional link to a vendor-uploaded 3D GLB asset record */
  vendorAssetId?: string;
}

/**
 * Resolves a (product, variantId, size) selection to a backend ProductSku record
 * when hydrated from the API.
 */
export function resolveProductSku(
  product: Product | undefined,
  variantId: string,
  size: string,
): ProductSku | undefined {
  if (!product?.skus || product.skus.length === 0) return undefined;
  return (
    product.skus.find((s) => s.variantId === variantId && s.size === size) ??
    product.skus.find((s) => s.variantId === variantId)
  );
}

export interface AssetRegisterEntry {
  assetName: string;
  filename: string;
  lodFilename: string;
  url: string;
  lodUrl: string;
  category: CategorySlug;
  sourceUrl: string;
  creator: string;
  license: string;
  spdxId: string;
  attributionRequirements: string;
  fileSizeBytes: number;
  lodFileSizeBytes: number;
  triangleCount: number;
  lodTriangleCount: number;
  meshCount: number;
  modelVersion: string;
  optimizationStatus: string;
}

export interface ShowroomDisplaySlot {
  position: Vec3Tuple;
  rotationY: number;
  hotspotOffsetY: number;
  inspectCameraPosition: Vec3Tuple;
  inspectCameraTarget: Vec3Tuple;
  plinthStyle: 'mannequin' | 'monolith' | 'vitrine' | 'riser';
}

export interface CartItem {
  id?: string;
  key: string;
  productSkuId?: string;
  productId: string;
  variantId: string;
  size: string;
  quantity: number;
}

export interface HydratedCartItem extends CartItem {
  product: Product;
  vendor: Vendor;
  variant: ProductVariant;
  unitPrice: number;
  lineTotal: number;
  maxAvailable?: number;
}

export interface MockUser {
  name: string;
  email: string;
  city: string;
  address: string;
}

export interface CheckoutShippingDetails {
  fullName: string;
  email: string;
  city: string;
  address: string;
  phone?: string;
  contactInfo?: string;
  deliveryNotes?: string;
  paymentGateway?: 'chapa' | 'stripe';
}

export interface MockOrder {
  id?: string;
  uuid?: string;
  orderNumber: string;
  placedAt: string;
  itemCount: number;
  vendorCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  recipient: string;
  email: string;
  contactInfo?: string;
  city: string;
  address: string;
  /** Explicitly identifies local frontend demonstration orders (never a real charge) */
  isSimulated: boolean;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded' | 'simulated_no_charge';
  paymentUrl?: string;
  paymentGateway?: 'chapa' | 'stripe';
  txRef?: string;
}

export interface ProjectedHotspot {
  productId: string;
  productSlug: string;
  name: string;
  vendorName: string;
  price: number;
  x: number;
  y: number;
  visible: boolean;
  distance: number;
}

export interface ProjectedGateway {
  categorySlug: CategorySlug;
  label: string;
  vendorCount: number;
  productCount: number;
  x: number;
  y: number;
  visible: boolean;
}
