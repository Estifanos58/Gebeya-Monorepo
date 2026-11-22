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
  rating: number;
  createdAt: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  swatchHex: string;
  threeTintHex: string;
  priceDelta: number;
  inStock: boolean;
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
  dimensions: string;
  editionNote: string;
  imageUrl: string;
  fallbackTone: string;
  /** Optional local GLB path under /assets/models/*.glb for drop-in replacement */
  modelUrl?: string;
  proceduralType: ProceduralDisplayType;
  featuredIn3D: boolean;
  isNewArrival: boolean;
  isFeaturedInAtrium: boolean;
  sizes: string[];
  variants: ProductVariant[];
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
