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
}

export interface ProductVariant {
  id: string;
  name: string;
  swatchHex: string;
  threeTintHex: string;
  priceDelta: number;
  inStock: boolean;
  /** Optional explicit inventory count (when omitted, InventoryApiGateway resolves stock) */
  stockQuantity?: number;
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

export interface ProductModelPhotoView {
  /** Relative or absolute image URL for this angle */
  url: string;
  /** Accessible descriptive alt text identifying the product, colorway, and viewing angle */
  alt: string;
}

/**
 * Product-specific human model photography set bound strictly to a single product,
 * color variant, model, and studio photography shoot (`photoSetId`).
 * Front and back photographs must belong to the same set; unrelated images are never mixed.
 */
export interface ProductModelPhotoSet {
  photoSetId: string;
  productId: string;
  variantId: string;
  /** Model height in cm, displayed only when supplied by the photography metadata */
  modelHeightCm?: number;
  /** Size photographed on the model (e.g. 'M', 'EU 41'), displayed only when supplied */
  modelWearingSize?: string;
  /** Optional studio or photography set provenance note */
  shootNote?: string;
  front: ProductModelPhotoView;
  back?: ProductModelPhotoView;
  side?: ProductModelPhotoView;
  detail?: ProductModelPhotoView;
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
  slug: string;
  name: string;
  vendorId: string;
  categorySlug: CategorySlug;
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
  featuredIn3D: boolean;
  isNewArrival: boolean;
  isFeaturedInAtrium: boolean;
  sizes: string[];
  variants: ProductVariant[];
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
  key: string;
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
  deliveryNotes?: string;
}

export interface MockOrder {
  orderNumber: string;
  placedAt: string;
  itemCount: number;
  vendorCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  recipient: string;
  email: string;
  city: string;
  address: string;
  /** Explicitly identifies local frontend demonstration orders (never a real charge) */
  isSimulated: boolean;
  paymentStatus: 'simulated_no_charge';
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
