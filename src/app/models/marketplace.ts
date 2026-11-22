export type ZoneId = 'atrium' | 'apparel' | 'leather' | 'footwear' | 'jewelry';

export type ProductCategory = 'Apparel' | 'Leather Goods' | 'Footwear' | 'Fine Jewelry';

export type ProceduralDisplayType =
  | 'overcoat-mannequin'
  | 'blazer-mannequin'
  | 'structured-tote'
  | 'travel-weekender'
  | 'chelsea-boot'
  | 'lowtop-sneaker'
  | 'sculpted-cuff'
  | 'onyx-signet';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ShowroomZone {
  id: ZoneId;
  label: string;
  shortLabel: string;
  title: string;
  vendorName: string;
  description: string;
  cameraPosition: Vec3Tuple;
  cameraTarget: Vec3Tuple;
}

export interface Vendor {
  id: string;
  name: string;
  origin: string;
  zoneId: ZoneId;
  specialty: ProductCategory;
  bio: string;
  founded: string;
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
  zoneId: ZoneId;
  category: ProductCategory;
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
  displayPosition: Vec3Tuple;
  displayRotationY: number;
  hotspotOffsetY: number;
  inspectCameraPosition: Vec3Tuple;
  inspectCameraTarget: Vec3Tuple;
  sizes: string[];
  variants: ProductVariant[];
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
}

export interface MockOrder {
  orderNumber: string;
  placedAt: string;
  itemCount: number;
  total: number;
  recipient: string;
}

export interface ProjectedHotspot {
  productId: string;
  name: string;
  vendorName: string;
  price: number;
  zoneId: ZoneId;
  x: number;
  y: number;
  visible: boolean;
  distance: number;
}
