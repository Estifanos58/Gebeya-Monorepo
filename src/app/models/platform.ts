import { AssetKind, GlbValidationReport } from './asset-management';
import { CategorySlug, ShowroomTemplateId } from './marketplace';

export type AccountRole = 'customer' | 'vendor' | 'admin' | 'delivery';
export type SignupRole = 'customer' | 'vendor';

export interface SavedAddress {
  id: string;
  uuid?: string;
  label: string;
  recipient: string;
  phone: string;
  city: string;
  subCity: string;
  streetAddress: string;
  postalCode?: string;
  isDefault: boolean;
}

export interface AuthUser {
  id: string;
  uuid?: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phone: string;
  role: AccountRole;
  /** Linked approved vendor ID when role === 'vendor' and store is live */
  vendorId?: string;
  vendorUuid?: string;
  avatarInitials: string;
  isEmailVerified?: boolean;
  isActive?: boolean;
  banned?: boolean;
  isSimulatedDemo?: boolean;
  joinedAt: string;
  savedAddresses: SavedAddress[];
}

export interface StoredCredentialUser extends AuthUser {
  password: string;
}

export type VendorApplicationStatus =
  | 'pending_review'
  | 'approved'
  | 'changes_requested'
  | 'rejected';

export interface VendorApplication {
  id: string;
  uuid?: string;
  userId: string;
  storeName: string;
  storeSlug: string;
  origin: string;
  founded: string;
  tagline: string;
  description: string;
  categories: CategorySlug[];
  email: string;
  phone: string;
  businessRegNumber: string;
  leadTimeDays: number;
  returnPolicy: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string;
  bannerUrl: string;
  showroomTemplate: ShowroomTemplateId;
  status: VendorApplicationStatus;
  reviewNotes?: string;
  submittedAt: string;
  reviewedAt?: string;
  vendorId?: string;
  isSimulatedDemo?: boolean;
}

export interface Vendor3dAsset {
  id: string;
  uuid?: string;
  vendorId: string;
  name: string;
  filename: string;
  storageKey?: string;
  assetUrl: string;
  kind: AssetKind;
  byteLength: number;
  report: GlbValidationReport;
  linkedProductIds: string[];
  uploadedAt: string;
  /** True when backed by an active in-memory Object URL created from a local File upload */
  isLocalSessionBlob?: boolean;
  /** True when binary GLB bytes are persisted in browser IndexedDB across reloads */
  persistedInIndexedDb?: boolean;
  /** True when referencing a verified built-in catalog GLB */
  isBuiltInPreset?: boolean;
}

export type InventoryAdjustmentReason =
  | 'restock'
  | 'order_placed'
  | 'manual_adjustment'
  | 'return'
  | 'damaged';

export const INVENTORY_REASON_LABELS: Record<InventoryAdjustmentReason, string> = {
  restock: 'Atelier Restock',
  order_placed: 'Order Deduction',
  manual_adjustment: 'Manual Audit',
  return: 'Customer Return',
  damaged: 'Damaged / Shrinkage',
};

export interface InventoryLogEntry {
  id: string;
  vendorId: string;
  productId: string;
  productName: string;
  variantId: string;
  variantName: string;
  sku: string;
  previousQty: number;
  delta: number;
  newQty: number;
  reason: InventoryAdjustmentReason;
  note: string;
  timestamp: string;
}

export type OrderFulfillmentStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_LABELS: Record<OrderFulfillmentStatus, string> = {
  pending: 'Pending Review',
  confirmed: 'Confirmed',
  packed: 'Packed for Courier',
  shipped: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const ORDER_STATUS_FLOW: readonly OrderFulfillmentStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
];

export interface OrderLineItem {
  productId: string;
  productSlug: string;
  productName: string;
  vendorId: string;
  vendorName: string;
  variantId: string;
  variantName: string;
  sku: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl: string;
}

export interface OrderTimelineEntry {
  status: OrderFulfillmentStatus;
  at: string;
  note: string;
}

export interface VendorOrderSlice {
  sliceId: string;
  uuid?: string;
  orderNumber: string;
  vendorId: string;
  vendorName: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  contactInfo?: string;
  city: string;
  address: string;
  deliveryNotes?: string;
  placedAt: string;
  placedAtIso: string;
  items: OrderLineItem[];
  subtotal: number;
  status: OrderFulfillmentStatus;
  trackingNumber?: string;
  assignedDeliveryUserId?: string;
  assignedDeliveryUserName?: string;
  updatedAt: string;
  timeline: OrderTimelineEntry[];
}

export type CustomerOrderPaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'simulated_no_charge';

export interface CustomerOrderRecord {
  id?: string;
  uuid?: string;
  orderNumber: string;
  customerId: string;
  placedAt: string;
  placedAtIso: string;
  recipient: string;
  email: string;
  city: string;
  address: string;
  deliveryNotes?: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  currency?: string;
  itemCount: number;
  vendorCount: number;
  isSimulated: boolean;
  paymentStatus: CustomerOrderPaymentStatus;
  sliceIds: string[];
  vendorOrders?: VendorOrderSlice[];
}

export type VendorNotificationType = 'order' | 'low_stock' | 'asset' | 'store';

export interface VendorNotification {
  id: string;
  uuid?: string;
  vendorId: string;
  type: VendorNotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  routeTarget?: string;
}

export type AnalyticsPeriod = '7d' | '30d' | '90d';

export interface SalesDataPoint {
  label: string;
  revenue: number;
  orders: number;
  visitors: number;
}

export interface CustomerActivityEvent {
  id: string;
  vendorId: string;
  customerName: string;
  action: 'purchased' | 'wishlisted' | 'viewed_3d' | 'added_to_bag';
  productName: string;
  timestamp: string;
  amount?: number;
}

export interface ProductPerformanceRow {
  productId: string;
  productName: string;
  categorySlug: CategorySlug;
  imageUrl: string;
  unitsSold: number;
  revenue: number;
  views3d: number;
  conversionRate: number;
  stockTotal: number;
}

export interface CategoryRevenueSlice {
  categorySlug: CategorySlug;
  label: string;
  revenue: number;
  units: number;
  sharePct: number;
  color: string;
}

export interface ConversionFunnelStep {
  id: string;
  label: string;
  count: number;
  ratePct: number;
  caption: string;
}

export interface PeriodDeltaSummary {
  revenueDeltaPct: number;
  ordersDeltaPct: number;
  visitorsDeltaPct: number;
  aovDeltaPct: number;
}

export function buildSku(productSlug: string, variantName: string): string {
  const slugPart = productSlug
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  const varPart = variantName
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();
  return `GBY-${slugPart || 'ITEM'}-${varPart || 'STD'}`;
}
