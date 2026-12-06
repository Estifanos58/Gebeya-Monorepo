import {
  CategoryDefinition,
  Product,
  ProductColorFamily,
  ProductMaterialCategory,
  ProductModelRepresentation,
  ProductSizeChart,
  SellerAssetMetadata,
  Vec3Tuple,
  Vendor,
} from './marketplace';
import {
  AuthUser,
  CustomerActivityEvent,
  CustomerOrderRecord,
  InventoryAdjustmentReason,
  InventoryLogEntry,
  OrderFulfillmentStatus,
  SavedAddress,
  SignupRole,
  Vendor3dAsset,
  VendorApplication,
  VendorApplicationStatus,
  VendorNotification,
  VendorOrderSlice,
} from './platform';
import { AssetKind, GlbValidationReport } from './asset-management';
import { ProductQuestion, ProductReview } from '../services/marketplace-engagement';
import { SavedOutfitLook, WearableGarment } from './try-on';

export interface ApiEnvelope<T> {
  message?: string;
  data: T;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

// ── Auth & Account ───────────────────────────────────────────────────────────

export interface SignupRequest {
  email: string;
  password: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  role?: SignupRole;
  phoneNumber?: string;
  phone?: string;
  address?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  message: string;
  user: AuthUser;
  data?: AuthUser;
  accessToken: string;
}

export interface VerifyOtpRequest {
  otp: number;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  phoneNumber?: string;
  address?: string;
  profilePicture?: string;
}

export interface CreateSavedAddressRequest {
  label: string;
  recipient: string;
  phone: string;
  city: string;
  subCity: string;
  streetAddress: string;
  postalCode?: string;
  isDefault?: boolean;
}

export type UpdateSavedAddressRequest = Partial<CreateSavedAddressRequest>;
export type SavedAddressResponse = ApiEnvelope<SavedAddress>;

// ── Categories & Vendors ─────────────────────────────────────────────────────

export type CategoriesResponse = ApiEnvelope<CategoryDefinition[]>;
export type CategoryResponse = ApiEnvelope<CategoryDefinition>;

export interface SubmitVendorApplicationRequest {
  storeName: string;
  storeSlug?: string;
  origin: string;
  founded: string;
  tagline: string;
  description: string;
  categories: string[];
  email: string;
  phone: string;
  businessRegNumber: string;
  leadTimeDays?: number;
  returnPolicy: string;
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string;
  bannerUrl?: string;
  showroomTemplate?: string;
}

export interface ReviewVendorApplicationRequest {
  status: Extract<VendorApplicationStatus, 'approved' | 'changes_requested' | 'rejected'>;
  reviewNotes?: string;
}

export interface UpdateVendorStoreRequest {
  name?: string;
  tagline?: string;
  description?: string;
  origin?: string;
  founded?: string;
  phone?: string;
  categories?: string[];
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string;
  bannerUrl?: string;
  showroomTemplate?: string;
  leadTimeDays?: number;
  returnPolicy?: string;
  featuredProductIds?: string[];
}

export type VendorApplicationResponse = ApiEnvelope<VendorApplication>;
export type VendorResponse = ApiEnvelope<Vendor>;

// ── Products, Variants, SKUs & Inventory ─────────────────────────────────────

export interface ProductQueryParams {
  storeId?: string;
  vendorId?: string;
  category?: string;
  categoryId?: string;
  search?: string;
  primaryMaterial?: ProductMaterialCategory;
  colorFamily?: ProductColorFamily;
  featuredIn3D?: boolean;
  isNewArrival?: boolean;
  isFeaturedInAtrium?: boolean;
  sortBy?: 'price' | 'name' | 'createdAt';
  sortOrder?: 'ASC' | 'DESC';
  minRange?: number;
  maxRange?: number;
  status?: 'published' | 'draft' | 'archived';
  page?: number;
  limit?: number;
}

export interface UpsertProductVariantRequest {
  id?: string;
  name: string;
  swatchHex: string;
  threeTintHex: string;
  priceDelta?: number;
  inStock?: boolean;
  stockQuantity?: number;
  sku?: string;
  lowStockThreshold?: number;
}

export interface CreateProductRequest {
  name: string;
  slug?: string;
  storeId?: string;
  categoryId: string;
  price: number;
  currency?: string;
  tagline?: string;
  description?: string;
  materials?: string;
  primaryMaterial?: string;
  colorFamily?: string;
  dimensions?: string;
  editionNote?: string;
  cover: string;
  fallbackTone?: string;
  galleryImages?: string[];
  sizes?: string[];
  sizeChart?: ProductSizeChart;
  displayModelUrl?: string;
  lodDisplayModelUrl?: string;
  wearableModelUrl?: string;
  lodWearableModelUrl?: string;
  wearableGarmentId?: string;
  modelRepresentation?: ProductModelRepresentation;
  sellerAssetMetadata?: SellerAssetMetadata;
  modelScale?: number;
  targetDimensionsM?: Vec3Tuple;
  modelPivot?: Vec3Tuple;
  modelRotationY?: number;
  featuredIn3D?: boolean;
  isNewArrival?: boolean;
  isFeaturedInAtrium?: boolean;
  status?: 'published' | 'draft' | 'archived';
  vendorAssetId?: string;
  variants?: UpsertProductVariantRequest[];
}

export type UpdateProductRequest = Partial<CreateProductRequest>;

export interface AdjustInventoryRequest {
  skuId: string;
  delta: number;
  reason: InventoryAdjustmentReason;
  note?: string;
}

export type ProductResponse = ApiEnvelope<Product>;

// ── Cart, Checkout, Orders & Payments ────────────────────────────────────────

export interface AddToCartRequest {
  productSkuId: string;
  quantity: number;
}

export type UpdateCartItemRequest = AddToCartRequest;

export interface CartHydratedLine {
  id: string;
  productSkuId: string;
  skuCode?: string;
  productId: string;
  productSlug: string;
  productName: string;
  vendorId: string;
  vendorName: string;
  variantId?: string;
  variantName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl?: string;
  maxAvailable: number;
}

export interface CartPayload {
  id: string | null;
  items: CartHydratedLine[];
  subtotal: number;
  itemCount: number;
}

export type CartResponse = ApiEnvelope<CartPayload>;

export interface CheckoutOrderRequest {
  cartId?: string;
  recipient?: string;
  email?: string;
  city?: string;
  deliveryAddress: string;
  contactInfo: string;
  deliveryNotes?: string;
}

export interface UpdateVendorOrderStatusRequest {
  status: OrderFulfillmentStatus;
  trackingNumber?: string;
  note?: string;
}

export type CustomerOrderResponse = ApiEnvelope<CustomerOrderRecord>;
export type VendorOrdersResponse = ApiEnvelope<VendorOrderSlice[]>;

export type CheckoutPaymentGateway = 'chapa' | 'stripe';

export interface InitializePaymentRequest {
  orderId: string;
  idempotencyKey?: string;
  gateway?: CheckoutPaymentGateway;
}

export interface VerifyPaymentRequest {
  tx_ref: string;
  session_id?: string;
}

export interface PaymentRecord {
  id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'success' | 'failed' | 'timeout';
  gateway: 'chapa' | 'stripe' | 'flutterwave';
  reference: string;
  paymentUrl?: string;
  customerOrderId?: string;
  orderNumber?: string;
  verifiedAt?: string;
  createdAt?: string;
}

export type PaymentResponse = ApiEnvelope<PaymentRecord>;

// ── Engagement & Vendor Studio ───────────────────────────────────────────────

export interface CreateReviewRequest {
  rating: number;
  title: string;
  comment: string;
}

export interface CreateQuestionRequest {
  question: string;
}

export interface AnswerQuestionRequest {
  answer: string;
}

export interface SaveTryOnOutfitRequest {
  name: string;
  wornGarments: SavedOutfitLook['wornGarments'];
  shoeSizeSystem?: string;
}

export interface Register3dAssetRequest {
  name: string;
  filename: string;
  assetUrl: string;
  storageKey?: string;
  kind: AssetKind;
  byteLength: number;
  validationReport?: GlbValidationReport;
  linkedProductIds?: string[];
}

export interface VendorAnalyticsPayload {
  vendorId: string;
  liveOrderMetrics: {
    isSimulated: false;
    orderCount: number;
    paidOrderCount?: number;
    pendingOrderCount?: number;
    failedOrderCount?: number;
    revenueUsd: number;
    pendingRevenueUsd?: number;
    avgOrderValueUsd: number;
  };
  simulatedDemoMetrics: {
    isSimulated: true;
    seededOrderCount: number;
    seededRevenueUsd: number;
    note: string;
  };
  activityCounts?: {
    viewed3d: number;
    addedToBag: number;
    wishlisted: number;
    purchased: number;
  };
}

export type ReviewsResponse = ApiEnvelope<ProductReview[]> & {
  summary: { average: number; count: number };
};
export type QuestionsResponse = ApiEnvelope<ProductQuestion[]>;
export type WearablesResponse = ApiEnvelope<WearableGarment[]>;
export type InventoryLogsResponse = ApiEnvelope<InventoryLogEntry[]>;
export type VendorNotificationsResponse = ApiEnvelope<VendorNotification[]>;
export type VendorActivityResponse = ApiEnvelope<CustomerActivityEvent[]>;
export type Vendor3dAssetsResponse = ApiEnvelope<Vendor3dAsset[]>;
export type VendorAnalyticsResponse = ApiEnvelope<VendorAnalyticsPayload>;
