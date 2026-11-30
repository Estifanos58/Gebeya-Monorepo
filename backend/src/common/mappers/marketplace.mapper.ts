import {
  Category,
  CustomerActivityEvent,
  CustomerOrder,
  InventoryLog,
  OrderItem,
  Payment,
  Product,
  ProductQuestion,
  ProductReview,
  ProductSkus,
  ProductVariant,
  SavedAddress,
  SavedTryOnOutfit,
  Store,
  User,
  Vendor3dAsset,
  VendorApplication,
  VendorNotification,
  VendorOrder,
  WearableGarment,
} from '@/entities';

export function mapSavedAddress(addr: SavedAddress) {
  return {
    id: addr.externalId ?? addr.id,
    uuid: addr.id,
    label: addr.label,
    recipient: addr.recipient,
    phone: addr.phone,
    city: addr.city,
    subCity: addr.subCity,
    streetAddress: addr.streetAddress,
    postalCode: addr.postalCode ?? undefined,
    isDefault: addr.isDefault,
  };
}

export function mapAuthUser(user: User) {
  return {
    id: user.externalId ?? user.id,
    uuid: user.id,
    name: user.displayName ?? `${user.firstName} ${user.lastName}`.trim(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phoneNumber ?? '',
    role: user.role === 'merchant' ? 'vendor' : user.role,
    vendorId: user.store ? (user.store.externalId ?? user.store.id) : undefined,
    vendorUuid: user.store ? user.store.id : undefined,
    avatarInitials: user.avatarInitials ?? undefined,
    isEmailVerified: user.isEmailVerified,
    isActive: user.isActive,
    banned: user.banned,
    isSimulatedDemo: user.isSimulatedDemo,
    joinedAt: user.joinedAt?.toISOString(),
    savedAddresses: Array.isArray(user.savedAddresses)
      ? user.savedAddresses.map(mapSavedAddress)
      : [],
  };
}

export function mapCategory(cat: Category) {
  return {
    id: cat.externalId ?? cat.id,
    uuid: cat.id,
    slug: cat.slug,
    name: cat.name,
    shortLabel: cat.shortLabel ?? cat.name,
    tagline: cat.tagline ?? '',
    description: cat.description ?? '',
    accentHex: cat.accentHex ?? '#B08948',
    bannerImage: cat.bannerImage ?? '',
    gatewayPosition: cat.gatewayPosition ?? { x: 0, y: 0, z: 0 },
    gatewayRotationY: cat.gatewayRotationY ?? 0,
    gatewayCameraPosition: cat.gatewayCameraPosition ?? { x: 0, y: 2.3, z: 0 },
    gatewayCameraTarget: cat.gatewayCameraTarget ?? { x: 0, y: 1.8, z: 0 },
  };
}

export function mapVendor(store: Store) {
  return {
    id: store.externalId ?? store.id,
    uuid: store.id,
    slug: store.slug,
    name: store.name,
    description: store.description ?? '',
    origin: store.origin ?? store.location ?? '',
    founded: store.founded ?? '',
    logoUrl: store.logoUrl ?? '',
    bannerUrl: store.bannerUrl ?? '',
    categories: store.categories ?? [],
    primaryColor: store.primaryColor ?? '#B08948',
    secondaryColor: store.secondaryColor ?? '#1E1B18',
    showroomEnabled: store.showroomEnabled,
    showroomTemplate: store.showroomTemplate,
    featuredProductIds: store.featuredProductIds ?? [],
    isFeaturedInAtrium: store.isFeaturedInAtrium,
    rating: Number(store.rating ?? 0),
    verified: store.isVerified,
    verificationNote: store.verificationNote ?? '',
    banned: store.banned,
    createdAt: store.createdAt?.toISOString(),
    tagline: store.tagline ?? undefined,
    email: store.email ?? undefined,
    phone: store.phoneNumber ?? undefined,
    businessRegNumber: store.businessRegNumber ?? undefined,
    leadTimeDays: store.leadTimeDays,
    returnPolicy: store.returnPolicy ?? undefined,
    isSimulatedDemo: store.isSimulatedDemo,
  };
}

export function mapVendorApplication(app: VendorApplication) {
  return {
    id: app.externalId ?? app.id,
    uuid: app.id,
    userId: app.user ? (app.user.externalId ?? app.user.id) : undefined,
    storeName: app.storeName,
    storeSlug: app.storeSlug,
    origin: app.origin,
    founded: app.founded,
    tagline: app.tagline,
    description: app.description,
    categories: app.categories ?? [],
    email: app.email,
    phone: app.phone,
    businessRegNumber: app.businessRegNumber,
    leadTimeDays: app.leadTimeDays,
    returnPolicy: app.returnPolicy,
    primaryColor: app.primaryColor,
    secondaryColor: app.secondaryColor,
    logoUrl: app.logoUrl,
    bannerUrl: app.bannerUrl,
    showroomTemplate: app.showroomTemplate,
    status: app.status,
    reviewNotes: app.reviewNotes ?? undefined,
    submittedAt: app.submittedAt?.toISOString(),
    reviewedAt: app.reviewedAt?.toISOString(),
    vendorId: app.store ? (app.store.externalId ?? app.store.id) : undefined,
    isSimulatedDemo: app.isSimulatedDemo,
  };
}

export function mapVariant(v: ProductVariant) {
  return {
    id: v.externalId ?? v.id,
    uuid: v.id,
    name: v.name,
    swatchHex: v.swatchHex,
    threeTintHex: v.threeTintHex,
    priceDelta: Number(v.priceDelta ?? 0),
    inStock: v.inStock,
    stockQuantity: v.stockQuantity,
    sku: v.skuCode ?? undefined,
    lowStockThreshold: v.lowStockThreshold,
  };
}

export function mapSku(sku: ProductSkus) {
  return {
    id: sku.id,
    externalId: sku.externalId ?? undefined,
    skuCode: sku.skuCode ?? undefined,
    size: sku.size,
    color: sku.color,
    price: Number(sku.price),
    prevPrice: sku.prevPrice !== null && sku.prevPrice !== undefined ? Number(sku.prevPrice) : undefined,
    quantity: sku.quantity,
    reservedQuantity: sku.reservedQuantity,
    availableQuantity: Math.max(0, sku.quantity - sku.reservedQuantity),
    lowStockThreshold: sku.lowStockThreshold,
    isActive: sku.isActive,
    variantId: sku.variant ? (sku.variant.externalId ?? sku.variant.id) : undefined,
  };
}

export function mapProduct(p: Product) {
  const variants = Array.isArray(p.variants)
    ? [...p.variants].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map(mapVariant)
    : [];

  return {
    id: p.externalId ?? p.id,
    uuid: p.id,
    slug: p.slug,
    name: p.name,
    vendorId: p.store ? (p.store.externalId ?? p.store.id) : undefined,
    vendorUuid: p.store ? p.store.id : undefined,
    vendorName: p.store ? p.store.name : undefined,
    categorySlug: p.category ? p.category.slug : undefined,
    categoryId: p.category ? (p.category.externalId ?? p.category.id) : undefined,
    price: Number(p.price),
    currency: p.currency,
    tagline: p.tagline ?? '',
    description: p.description ?? '',
    materials: p.materials ?? '',
    primaryMaterial: p.primaryMaterial ?? undefined,
    colorFamily: p.colorFamily ?? undefined,
    dimensions: p.dimensions ?? '',
    editionNote: p.editionNote ?? '',
    imageUrl: p.cover,
    fallbackTone: p.fallbackTone ?? undefined,
    galleryImages: p.galleryImages ?? [],
    sizeChart: p.sizeChart ?? undefined,
    modelPhotoSets: p.modelPhotoSets ?? undefined,
    displayModelUrl: p.displayModelUrl ?? undefined,
    lodDisplayModelUrl: p.lodDisplayModelUrl ?? undefined,
    modelUrl: p.displayModelUrl ?? undefined,
    lodModelUrl: p.lodDisplayModelUrl ?? undefined,
    wearableModelUrl: p.wearableModelUrl ?? undefined,
    lodWearableModelUrl: p.lodWearableModelUrl ?? undefined,
    wearableGarmentId: p.wearableGarmentId ?? undefined,
    modelRepresentation: p.modelRepresentation,
    sellerAssetMetadata: p.sellerAssetMetadata ?? undefined,
    modelScale: p.modelScale ?? undefined,
    targetDimensionsM: p.targetDimensionsM ?? undefined,
    modelPivot: p.modelPivot ?? undefined,
    modelRotationY: p.modelRotationY ?? undefined,
    assetStatus: p.assetStatus ?? 'idle',
    proceduralType: p.proceduralType ?? undefined,
    proceduralStudioModel: p.proceduralStudioModel ?? undefined,
    featuredIn3D: p.featuredIn3D,
    isNewArrival: p.isNewArrival,
    isFeaturedInAtrium: p.isFeaturedInAtrium,
    sizes: p.sizes ?? [],
    status: p.status,
    vendorAssetId: p.vendorAssetId ?? undefined,
    variants,
    skus: Array.isArray(p.skus) ? p.skus.map(mapSku) : undefined,
    isSimulatedDemo: p.isSimulatedDemo,
    updatedAt: p.updatedAt?.toISOString(),
    createdAt: p.createdAt?.toISOString(),
  };
}

export function mapReview(r: ProductReview) {
  return {
    id: r.externalId ?? r.id,
    uuid: r.id,
    productId: r.product ? (r.product.externalId ?? r.product.id) : undefined,
    authorName: r.authorName,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    verifiedPurchase: r.verifiedPurchase,
    isSimulatedDemo: r.isSimulatedDemo,
    createdAt: r.createdAtLabel ?? r.createdAt?.toISOString(),
  };
}

export function mapQuestion(q: ProductQuestion) {
  return {
    id: q.externalId ?? q.id,
    uuid: q.id,
    productId: q.product ? (q.product.externalId ?? q.product.id) : undefined,
    authorName: q.authorName,
    question: q.question,
    answer: q.answer ?? undefined,
    answeredBy: q.answeredBy ?? undefined,
    answeredAt: q.answeredAt?.toISOString(),
    isSimulatedDemo: q.isSimulatedDemo,
    createdAt: q.createdAtLabel ?? q.createdAt?.toISOString(),
  };
}

export function mapOrderItem(item: OrderItem) {
  return {
    id: item.id,
    productId: item.productExternalId ?? item.product?.externalId ?? item.product?.id ?? '',
    productSlug: item.productSlug,
    productName: item.productName,
    vendorId: item.vendorExternalId ?? '',
    vendorName: item.vendorName,
    variantId: item.variantExternalId ?? '',
    variantName: item.variantName,
    sku: item.skuCode,
    size: item.size,
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice),
    lineTotal: Number(item.lineTotal),
    imageUrl: item.imageUrl ?? '',
  };
}

export function mapVendorOrderSlice(vo: VendorOrder) {
  return {
    sliceId: vo.externalId ?? vo.id,
    uuid: vo.id,
    orderNumber: vo.orderNumber,
    vendorId: vo.store ? (vo.store.externalId ?? vo.store.id) : '',
    vendorName: vo.vendorName,
    customerId: vo.customerExternalId ?? vo.customer?.externalId ?? vo.customer?.id ?? '',
    customerName: vo.customerName,
    customerEmail: vo.customerEmail,
    contactInfo: vo.contactInfo ?? undefined,
    city: vo.city,
    address: vo.address,
    deliveryNotes: vo.deliveryNotes ?? undefined,
    placedAt: vo.placedAtLabel ?? vo.placedAt?.toISOString(),
    placedAtIso: vo.placedAt?.toISOString(),
    items: Array.isArray(vo.items) ? vo.items.map(mapOrderItem) : [],
    subtotal: Number(vo.subtotal),
    status: vo.status,
    trackingNumber: vo.trackingNumber ?? undefined,
    assignedDeliveryUserId: vo.assignedDeliveryUser
      ? (vo.assignedDeliveryUser.externalId ?? vo.assignedDeliveryUser.id)
      : undefined,
    assignedDeliveryUserName: vo.assignedDeliveryUser
      ? (vo.assignedDeliveryUser.displayName ??
        `${vo.assignedDeliveryUser.firstName} ${vo.assignedDeliveryUser.lastName}`.trim())
      : undefined,
    updatedAt: vo.updatedAt?.toISOString(),
    timeline: vo.timeline ?? [],
    isSimulated: vo.isSimulated,
  };
}

export function mapCustomerOrder(co: CustomerOrder) {
  return {
    id: co.externalId ?? co.id,
    uuid: co.id,
    orderNumber: co.orderNumber,
    customerId: co.user ? (co.user.externalId ?? co.user.id) : undefined,
    placedAt: co.placedAtLabel ?? co.placedAt?.toISOString(),
    placedAtIso: co.placedAt?.toISOString(),
    recipient: co.recipient,
    email: co.email,
    contactInfo: co.contactInfo ?? undefined,
    city: co.city,
    address: co.address,
    deliveryNotes: co.deliveryNotes ?? undefined,
    subtotal: Number(co.subtotal),
    shippingFee: Number(co.shippingFee),
    total: Number(co.total),
    currency: co.currency,
    itemCount: co.itemCount,
    vendorCount: co.vendorCount,
    isSimulated: co.isSimulated,
    paymentStatus: co.paymentStatus,
    sliceIds: Array.isArray(co.vendorOrders)
      ? co.vendorOrders.map((vo) => vo.externalId ?? vo.id)
      : [],
    vendorOrders: Array.isArray(co.vendorOrders)
      ? co.vendorOrders.map(mapVendorOrderSlice)
      : undefined,
  };
}

export function mapPayment(payment: Payment) {
  return {
    id: payment.id,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    gateway: payment.gateway,
    reference: payment.reference,
    paymentUrl: payment.paymentUrl ?? undefined,
    customerOrderId: payment.customerOrder?.id,
    orderNumber: payment.customerOrder?.orderNumber,
    verifiedAt: payment.verifiedAt?.toISOString(),
    createdAt: payment.createdAt?.toISOString(),
  };
}

export function mapInventoryLog(log: InventoryLog) {
  return {
    id: log.externalId ?? log.id,
    vendorId: log.store ? (log.store.externalId ?? log.store.id) : undefined,
    productId: log.product ? (log.product.externalId ?? log.product.id) : undefined,
    productName: log.productName,
    variantId: log.variant ? (log.variant.externalId ?? log.variant.id) : undefined,
    variantName: log.variantName,
    sku: log.skuCode,
    previousQty: log.previousQty,
    delta: log.delta,
    newQty: log.newQty,
    reason: log.reason,
    note: log.note,
    timestamp: log.createdAt?.toISOString(),
    isSimulatedDemo: log.isSimulatedDemo,
  };
}

export function mapVendorNotification(n: VendorNotification) {
  return {
    id: n.externalId ?? n.id,
    uuid: n.id,
    vendorId: n.store ? (n.store.externalId ?? n.store.id) : undefined,
    type: n.type,
    title: n.title,
    message: n.message,
    read: n.read,
    createdAt: n.createdAt?.toISOString(),
    routeTarget: n.routeTarget ?? undefined,
    isSimulatedDemo: n.isSimulatedDemo,
  };
}

export function mapActivityEvent(e: CustomerActivityEvent) {
  return {
    id: e.externalId ?? e.id,
    vendorId: e.store ? (e.store.externalId ?? e.store.id) : undefined,
    customerName: e.customerName,
    action: e.action,
    productName: e.productName,
    timestamp: e.timestampLabel ?? e.createdAt?.toISOString(),
    amount: e.amount !== null && e.amount !== undefined ? Number(e.amount) : undefined,
    isSimulatedDemo: e.isSimulatedDemo,
  };
}

export function mapVendor3dAsset(asset: Vendor3dAsset) {
  return {
    id: asset.externalId ?? asset.id,
    uuid: asset.id,
    vendorId: asset.store ? (asset.store.externalId ?? asset.store.id) : undefined,
    name: asset.name,
    filename: asset.filename,
    storageKey: asset.storageKey ?? undefined,
    storageProvider: asset.storageProvider ?? 'local',
    publicId: asset.publicId ?? undefined,
    assetUrl: asset.assetUrl,
    kind: asset.kind,
    byteLength: asset.byteLength,
    report: asset.validationReport ?? undefined,
    linkedProductIds: asset.linkedProductIds ?? [],
    uploadedAt: asset.uploadedAt?.toISOString(),
    isBuiltInPreset: asset.isBuiltInPreset,
  };
}

export function mapWearableGarment(wg: WearableGarment) {
  return {
    id: wg.externalId ?? wg.id,
    productId: wg.product ? (wg.product.externalId ?? wg.product.id) : undefined,
    productSlug: wg.productSlug,
    vendorId: wg.store ? (wg.store.externalId ?? wg.store.id) : undefined,
    name: wg.name,
    categorySlug: wg.categorySlug,
    garmentSlot: wg.garmentSlot,
    defaultVariantId: wg.defaultVariantId,
    defaultSize: wg.defaultSize,
    availableSizes: wg.availableSizes ?? [],
  };
}

export function mapSavedOutfit(outfit: SavedTryOnOutfit) {
  return {
    id: outfit.externalId ?? outfit.id,
    uuid: outfit.id,
    name: outfit.name,
    savedAt: outfit.createdAt?.toISOString(),
    wornGarments: outfit.wornGarments ?? {},
    shoeSizeSystem: outfit.shoeSizeSystem,
  };
}
