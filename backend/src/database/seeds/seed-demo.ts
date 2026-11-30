import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import AppDataSource from '../data-source';
import {
  AssetKind,
  Category,
  Credentials,
  CustomerActivityAction,
  CustomerActivityEvent,
  CustomerOrder,
  CustomerOrderPaymentStatus,
  InventoryAdjustmentReason,
  InventoryLog,
  OrderFulfillmentStatus,
  OrderItem,
  Product,
  ProductQuestion,
  ProductReview,
  ProductSkus,
  ProductStatus,
  ProductVariant,
  SavedAddress,
  Store,
  User,
  UserRole,
  Vendor3dAsset,
  VendorApplication,
  VendorApplicationStatus,
  VendorNotification,
  VendorNotificationType,
  VendorOrder,
  WearableGarment,
} from '../../entities';
import { deterministicUuid } from '../../utils/deterministic-uuid';
import { hashedPassword } from '../../utils/hashedPassword';

interface CatalogSnapshot {
  categories: any[];
  vendors: any[];
  products: any[];
  wearableGarments: any[];
}

interface PlatformDemoSnapshot {
  users: any[];
  vendorApplications: any[];
  reviews: any[];
  questions: any[];
  customerOrders: any[];
  vendorSlices: any[];
  inventoryLogs: any[];
  notifications: any[];
  activityEvents: any[];
}

function assertDemoSeedAllowed(): void {
  const nodeEnv = (process.env.NODE_ENV ?? 'development').toLowerCase();
  if (nodeEnv === 'production') {
    throw new Error(
      'Refusing to run demo seeding in NODE_ENV=production. Demo seeding is strictly restricted to development/demo/test environments.',
    );
  }
  if (process.env.DEMO_SEED_ENABLED !== 'true') {
    throw new Error(
      'Demo seeding is disabled. Set DEMO_SEED_ENABLED=true explicitly to run seed:demo.',
    );
  }
}

function buildSkuCode(productSlug: string, variantName: string, size?: string): string {
  const slugPart = productSlug
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  const varPart = variantName
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();
  const hashPart = deterministicUuid(`${productSlug}::${variantName}`)
    .replace(/-/g, '')
    .slice(0, 4)
    .toUpperCase();
  const base = `GBY-${slugPart || 'ITEM'}-${varPart || 'STD'}-${hashPart}`;
  if (!size) return base;
  const sizePart = size
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  return `${base}-${sizePart || 'STD'}`;
}

export async function runDemoSeed(dataSource: DataSource): Promise<{
  categories: number;
  vendors: number;
  products: number;
  variants: number;
  skus: number;
  wearableGarments: number;
  users: number;
  vendorApplications: number;
  reviews: number;
  questions: number;
  customerOrders: number;
  vendorOrders: number;
}> {
  const catalogPath = path.resolve(__dirname, 'fixtures', 'catalog-snapshot.json');
  const platformPath = path.resolve(__dirname, 'fixtures', 'platform-demo-snapshot.json');

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as CatalogSnapshot;
  const platform = JSON.parse(fs.readFileSync(platformPath, 'utf8')) as PlatformDemoSnapshot;

  const demoPassword = process.env.DEMO_SEED_PASSWORD ?? 'gebeya2026';
  const passwordHash = await hashedPassword(demoPassword);

  let variantCount = 0;
  let skuCount = 0;

  await dataSource.transaction(async (manager) => {
    const categoryRepo = manager.getRepository(Category);
    const storeRepo = manager.getRepository(Store);
    const productRepo = manager.getRepository(Product);
    const variantRepo = manager.getRepository(ProductVariant);
    const skuRepo = manager.getRepository(ProductSkus);
    const wearableRepo = manager.getRepository(WearableGarment);
    const userRepo = manager.getRepository(User);
    const credRepo = manager.getRepository(Credentials);
    const addrRepo = manager.getRepository(SavedAddress);
    const appRepo = manager.getRepository(VendorApplication);
    const reviewRepo = manager.getRepository(ProductReview);
    const questionRepo = manager.getRepository(ProductQuestion);
    const custOrderRepo = manager.getRepository(CustomerOrder);
    const vendorOrderRepo = manager.getRepository(VendorOrder);
    const orderItemRepo = manager.getRepository(OrderItem);
    const invLogRepo = manager.getRepository(InventoryLog);
    const notifRepo = manager.getRepository(VendorNotification);
    const actRepo = manager.getRepository(CustomerActivityEvent);
    const assetRepo = manager.getRepository(Vendor3dAsset);

    // 1. Categories
    const categoryBySlug = new Map<string, Category>();
    for (const c of catalog.categories) {
      const id = deterministicUuid(c.id);
      const saved = await categoryRepo.save(
        categoryRepo.create({
          id,
          externalId: c.id,
          slug: c.slug,
          name: c.name,
          shortLabel: c.shortLabel,
          tagline: c.tagline,
          description: c.description,
          accentHex: c.accentHex,
          bannerImage: c.bannerImage,
          gatewayPosition: c.gatewayPosition ?? null,
          gatewayRotationY: c.gatewayRotationY ?? 0,
          gatewayCameraPosition: c.gatewayCameraPosition ?? null,
          gatewayCameraTarget: c.gatewayCameraTarget ?? null,
        }),
      );
      categoryBySlug.set(c.slug, saved);
    }

    // 2. Demo Users & Saved Addresses (no admin account seeded)
    const userByExternalId = new Map<string, User>();
    for (const u of platform.users) {
      const userId = deterministicUuid(u.id);
      const role = u.role === 'vendor' ? UserRole.VENDOR : UserRole.CUSTOMER;
      const user = await userRepo.save(
        userRepo.create({
          id: userId,
          externalId: u.id,
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          displayName: u.name,
          avatarInitials: u.avatarInitials,
          role,
          phoneNumber: u.phone,
          isActive: true,
          isEmailVerified: true,
          banned: false,
          isSimulatedDemo: true,
          joinedAt: new Date(u.joinedAt),
        }),
      );
      userByExternalId.set(u.id, user);

      const existingCred = await credRepo.findOne({ where: { user: { id: user.id } } });
      if (!existingCred) {
        await credRepo.save(
          credRepo.create({
            id: deterministicUuid(`cred:${u.id}`),
            user,
            password: passwordHash,
          }),
        );
      }

      for (const addr of u.savedAddresses ?? []) {
        const addrId = deterministicUuid(addr.id);
        await addrRepo.save(
          addrRepo.create({
            id: addrId,
            externalId: addr.id,
            user,
            label: addr.label,
            recipient: addr.recipient,
            phone: addr.phone,
            city: addr.city,
            subCity: addr.subCity,
            streetAddress: addr.streetAddress,
            postalCode: addr.postalCode ?? null,
            isDefault: Boolean(addr.isDefault),
          }),
        );
      }
    }

    // Seed demo delivery courier user
    const deliveryExtId = 'user-demo-delivery';
    const deliveryUser = await userRepo.save(
      userRepo.create({
        id: deterministicUuid(deliveryExtId),
        externalId: deliveryExtId,
        email: 'courier.delivery@gebeya.demo',
        firstName: 'Abebe',
        lastName: 'Tadesse',
        displayName: 'Abebe Tadesse (Bole Express)',
        avatarInitials: 'AT',
        role: UserRole.DELIVERY,
        phoneNumber: '+251 911 550 880',
        isActive: true,
        isEmailVerified: true,
        banned: false,
        isSimulatedDemo: true,
        joinedAt: new Date('2025-06-01T08:00:00Z'),
      }),
    );
    userByExternalId.set(deliveryExtId, deliveryUser);
    const existingDeliveryCred = await credRepo.findOne({
      where: { user: { id: deliveryUser.id } },
    });
    if (!existingDeliveryCred) {
      await credRepo.save(
        credRepo.create({
          id: deterministicUuid(`cred:${deliveryExtId}`),
          user: deliveryUser,
          password: passwordHash,
        }),
      );
    }

    // 3. Vendors (Stores)
    const storeByExternalId = new Map<string, Store>();
    for (const v of catalog.vendors) {
      const storeId = deterministicUuid(v.id);
      const linkedUser =
        v.id === 'vendor-addis-atelier'
          ? (userByExternalId.get('user-demo-vendor') ?? null)
          : null;

      const savedStore = await storeRepo.save(
        storeRepo.create({
          id: storeId,
          externalId: v.id,
          slug: v.slug,
          name: v.name,
          tagline: v.tagline ?? null,
          description: v.description ?? null,
          origin: v.origin ?? null,
          founded: v.founded ?? null,
          logoUrl: v.logoUrl ?? null,
          bannerUrl: v.bannerUrl ?? null,
          categories: v.categories ?? [],
          primaryColor: v.primaryColor ?? null,
          secondaryColor: v.secondaryColor ?? null,
          showroomEnabled: v.showroomEnabled ?? true,
          showroomTemplate: v.showroomTemplate ?? 'general-retail',
          featuredProductIds: v.featuredProductIds ?? [],
          isFeaturedInAtrium: Boolean(v.isFeaturedInAtrium),
          rating: Number(v.rating ?? 0),
          isVerified: Boolean(v.verified),
          verificationNote: v.verificationNote ?? null,
          banned: false,
          email: v.email ?? null,
          phoneNumber: v.phone ?? null,
          location: v.origin ?? null,
          businessRegNumber: v.businessRegNumber ?? null,
          leadTimeDays: v.leadTimeDays ?? 3,
          returnPolicy: v.returnPolicy ?? null,
          isSimulatedDemo: true,
          user: linkedUser,
          createdAt: v.createdAt ? new Date(v.createdAt) : new Date(),
        }),
      );
      storeByExternalId.set(v.id, savedStore);
    }

    // 4. Vendor Applications
    for (const app of platform.vendorApplications) {
      const appId = deterministicUuid(app.id);
      const user = userByExternalId.get(app.userId);
      if (!user) continue;
      const store = app.vendorId ? (storeByExternalId.get(app.vendorId) ?? null) : null;
      await appRepo.save(
        appRepo.create({
          id: appId,
          externalId: app.id,
          user,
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
          leadTimeDays: app.leadTimeDays ?? 3,
          returnPolicy: app.returnPolicy,
          primaryColor: app.primaryColor,
          secondaryColor: app.secondaryColor,
          logoUrl: app.logoUrl,
          bannerUrl: app.bannerUrl,
          showroomTemplate: app.showroomTemplate ?? 'general-retail',
          status: app.status as VendorApplicationStatus,
          submittedAt: new Date(app.submittedAt),
          reviewedAt: app.reviewedAt ? new Date(app.reviewedAt) : null,
          store,
          isSimulatedDemo: true,
        }),
      );
    }

    // 5. Products, Variants, and SKUs
    const productByExternalId = new Map<string, Product>();
    const variantByExternalId = new Map<string, ProductVariant>();
    const skuByCode = new Map<string, ProductSkus>();

    for (const p of catalog.products) {
      const productId = deterministicUuid(p.id);
      const store = storeByExternalId.get(p.vendorId);
      const category = categoryBySlug.get(p.categorySlug);
      if (!store || !category) {
        throw new Error(
          `Missing store (${p.vendorId}) or category (${p.categorySlug}) for product ${p.id}`,
        );
      }

      const savedProduct = await productRepo.save(
        productRepo.create({
          id: productId,
          externalId: p.id,
          slug: p.slug,
          name: p.name,
          price: Number(p.price),
          currency: p.currency ?? 'USD',
          tagline: p.tagline ?? null,
          description: p.description ?? null,
          materials: p.materials ?? null,
          primaryMaterial: p.primaryMaterial ?? null,
          colorFamily: p.colorFamily ?? null,
          dimensions: p.dimensions ?? null,
          editionNote: p.editionNote ?? null,
          cover: p.imageUrl,
          fallbackTone: p.fallbackTone ?? null,
          galleryImages: p.galleryImages ?? [],
          sizeChart: p.sizeChart ?? null,
          modelPhotoSets: p.modelPhotoSets ?? null,
          displayModelUrl: p.displayModelUrl ?? p.modelUrl ?? null,
          lodDisplayModelUrl: p.lodDisplayModelUrl ?? p.lodModelUrl ?? null,
          wearableModelUrl: p.wearableModelUrl ?? null,
          lodWearableModelUrl: p.lodWearableModelUrl ?? null,
          wearableGarmentId: p.wearableGarmentId ?? null,
          modelRepresentation: p.modelRepresentation ?? 'illustrative',
          sellerAssetMetadata: p.sellerAssetMetadata ?? null,
          modelScale: p.modelScale ?? null,
          targetDimensionsM: p.targetDimensionsM ?? null,
          modelPivot: p.modelPivot ?? null,
          modelRotationY: p.modelRotationY ?? null,
          assetStatus: p.assetStatus ?? 'idle',
          proceduralType: p.proceduralType ?? null,
          proceduralStudioModel: p.proceduralStudioModel ?? null,
          featuredIn3D: Boolean(p.featuredIn3D),
          isNewArrival: Boolean(p.isNewArrival),
          isFeaturedInAtrium: Boolean(p.isFeaturedInAtrium),
          sizes: p.sizes ?? [],
          status: (p.status as ProductStatus) ?? ProductStatus.PUBLISHED,
          vendorAssetId: p.vendorAssetId ?? null,
          isSimulatedDemo: true,
          category,
          store,
        }),
      );
      productByExternalId.set(p.id, savedProduct);

      const sizes: string[] =
        Array.isArray(p.sizes) && p.sizes.length > 0 ? p.sizes : ['Standard'];

      for (let vIdx = 0; vIdx < (p.variants ?? []).length; vIdx++) {
        const v = p.variants[vIdx];
        const variantId = deterministicUuid(v.id);
        const baseSku = v.sku ?? buildSkuCode(p.slug, v.name);
        const stockQty =
          typeof v.stockQuantity === 'number' ? v.stockQuantity : v.inStock ? 8 : 0;

        const savedVariant = await variantRepo.save(
          variantRepo.create({
            id: variantId,
            externalId: v.id,
            product: savedProduct,
            name: v.name,
            swatchHex: v.swatchHex,
            threeTintHex: v.threeTintHex,
            priceDelta: Number(v.priceDelta ?? 0),
            inStock: Boolean(v.inStock),
            stockQuantity: stockQty,
            skuCode: baseSku,
            lowStockThreshold: v.lowStockThreshold ?? 3,
            sortOrder: vIdx,
          }),
        );
        variantByExternalId.set(v.id, savedVariant);
        variantCount++;

        const unitPrice = Number(p.price) + Number(v.priceDelta ?? 0);
        for (const size of sizes) {
          const skuExternalId = `${v.id}::${size}`;
          const skuId = deterministicUuid(skuExternalId);
          const skuCode = `${baseSku}-${size.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'STD'}`;

          const savedSku = await skuRepo.save(
            skuRepo.create({
              id: skuId,
              externalId: skuExternalId,
              product: savedProduct,
              variant: savedVariant,
              size,
              color: v.name,
              price: unitPrice,
              quantity: stockQty,
              reservedQuantity: 0,
              skuCode,
              lowStockThreshold: v.lowStockThreshold ?? 3,
              isActive: Boolean(v.inStock),
            }),
          );
          skuByCode.set(skuCode, savedSku);
          skuCount++;
        }
      }

      const modelUrl = p.displayModelUrl ?? p.modelUrl ?? p.wearableModelUrl;
      if (modelUrl && !String(modelUrl).startsWith('blob:')) {
        const filename = String(modelUrl).split('/').pop() ?? `${p.slug}.glb`;
        const assetExtId = `asset-seed-${p.id}`;
        const assetKind = p.wearableModelUrl ? AssetKind.WEARABLE : AssetKind.DISPLAY;
        await assetRepo.save(
          assetRepo.create({
            id: deterministicUuid(assetExtId),
            externalId: assetExtId,
            store,
            name: `${p.name} 3D Model`,
            filename,
            storageKey: null,
            assetUrl: String(modelUrl),
            kind: assetKind,
            byteLength: 420000,
            validationReport: {
              valid: true,
              kind: assetKind,
              issues: [],
              errors: [],
              warnings: [],
              metrics: {
                byteLength: 420000,
                gltfVersion: '2.0',
                meshCount: 3,
                primitiveCount: 4,
                materialCount: 2,
                textureCount: 2,
                skinCount: assetKind === AssetKind.WEARABLE ? 1 : 0,
                animationCount: 0,
                estimatedTriangles: 14200,
                hasPrimaryTintMaterial: true,
                canonicalBonesFound: [],
                missingCanonicalBones: [],
                extensionsUsed: [],
                extensionsRequired: [],
              },
            },
            linkedProductIds: [p.id],
            isBuiltInPreset: true,
          }),
        );
      }
    }

    // 6. Wearable Garments
    for (const wg of catalog.wearableGarments) {
      const product = productByExternalId.get(wg.productId);
      const store = storeByExternalId.get(wg.vendorId);
      if (!product || !store) continue;
      const wgId = deterministicUuid(wg.id);
      await wearableRepo.save(
        wearableRepo.create({
          id: wgId,
          externalId: wg.id,
          product,
          store,
          productSlug: wg.productSlug,
          name: wg.name,
          categorySlug: wg.categorySlug,
          garmentSlot: wg.garmentSlot,
          defaultVariantId: wg.defaultVariantId,
          defaultSize: wg.defaultSize,
          availableSizes: wg.availableSizes ?? [],
          isCurated: true,
        }),
      );
    }

    // 7. Reviews & Questions (strictly simulated demo, verifiedPurchase = false)
    for (const rev of platform.reviews) {
      const product = productByExternalId.get(rev.productId);
      if (!product) continue;
      await reviewRepo.save(
        reviewRepo.create({
          id: deterministicUuid(rev.id),
          externalId: rev.id,
          product,
          user: null,
          authorName: rev.authorName,
          rating: rev.rating,
          title: rev.title,
          comment: rev.comment,
          verifiedPurchase: false,
          isSimulatedDemo: true,
          createdAtLabel: rev.createdAtLabel,
        }),
      );
    }

    for (const q of platform.questions) {
      const product = productByExternalId.get(q.productId);
      if (!product) continue;
      await questionRepo.save(
        questionRepo.create({
          id: deterministicUuid(q.id),
          externalId: q.id,
          product,
          user: null,
          authorName: q.authorName,
          question: q.question,
          answer: q.answer ?? null,
          answeredBy: q.answeredBy ?? null,
          isSimulatedDemo: true,
          createdAtLabel: q.createdAtLabel,
        }),
      );
    }

    // 8. Customer Orders, Vendor Orders & Order Items
    const customerOrderByNumber = new Map<string, CustomerOrder>();
    for (const co of platform.customerOrders) {
      const coId = deterministicUuid(`order:${co.orderNumber}`);
      const customerUser = userByExternalId.get(co.customerId) ?? null;
      const savedCo = await custOrderRepo.save(
        custOrderRepo.create({
          id: coId,
          externalId: co.orderNumber,
          orderNumber: co.orderNumber,
          user: customerUser,
          recipient: co.recipient,
          email: co.email,
          city: co.city,
          address: co.address,
          deliveryNotes: co.deliveryNotes ?? null,
          subtotal: Number(co.subtotal),
          shippingFee: Number(co.shippingFee ?? 0),
          total: Number(co.total),
          currency: 'USD',
          itemCount: co.itemCount,
          vendorCount: co.vendorCount,
          paymentStatus: CustomerOrderPaymentStatus.SIMULATED_NO_CHARGE,
          isSimulated: true,
          placedAtLabel: co.placedAt,
          placedAt: new Date(co.placedAtIso),
        }),
      );
      customerOrderByNumber.set(co.orderNumber, savedCo);
    }

    for (const slice of platform.vendorSlices) {
      const voId = deterministicUuid(slice.sliceId);
      const customerOrder = customerOrderByNumber.get(slice.orderNumber);
      const store = storeByExternalId.get(slice.vendorId);
      if (!customerOrder || !store) continue;
      const customerUser = userByExternalId.get(slice.customerId) ?? null;

      const savedVo = await vendorOrderRepo.save(
        vendorOrderRepo.create({
          id: voId,
          externalId: slice.sliceId,
          customerOrder,
          orderNumber: slice.orderNumber,
          store,
          vendorName: slice.vendorName,
          customer: customerUser,
          customerExternalId: slice.customerId,
          customerName: slice.customerName,
          customerEmail: slice.customerEmail,
          city: slice.city,
          address: slice.address,
          deliveryNotes: slice.deliveryNotes ?? null,
          subtotal: Number(slice.subtotal),
          status: slice.status as OrderFulfillmentStatus,
          trackingNumber: slice.trackingNumber ?? null,
          timeline: slice.timeline ?? [],
          isSimulated: true,
          placedAtLabel: slice.placedAt,
          placedAt: new Date(slice.placedAtIso),
        }),
      );

      await orderItemRepo.delete({ vendorOrder: { id: savedVo.id } });
      for (let idx = 0; idx < slice.items.length; idx++) {
        const item = slice.items[idx];
        const product = productByExternalId.get(item.productId) ?? null;
        const sizeCode = `${item.sku}-${String(item.size).replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'STD'}`;
        const sku = skuByCode.get(sizeCode) ?? null;
        await orderItemRepo.save(
          orderItemRepo.create({
            id: deterministicUuid(`${slice.sliceId}:item:${idx}`),
            vendorOrder: savedVo,
            product,
            productSku: sku,
            productExternalId: item.productId,
            productSlug: item.productSlug,
            productName: item.productName,
            vendorExternalId: item.vendorId,
            vendorName: item.vendorName,
            variantExternalId: item.variantId,
            variantName: item.variantName,
            skuCode: item.sku,
            size: item.size,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
            lineTotal: Number(item.lineTotal),
            imageUrl: item.imageUrl ?? null,
          }),
        );
      }
    }

    // 9. Inventory Logs, Notifications & Activity Events
    for (const log of platform.inventoryLogs) {
      const store = storeByExternalId.get(log.vendorId);
      if (!store) continue;
      await invLogRepo.save(
        invLogRepo.create({
          id: deterministicUuid(log.id),
          externalId: log.id,
          store,
          product: productByExternalId.get(log.productId) ?? null,
          variant: variantByExternalId.get(log.variantId) ?? null,
          productName: log.productName,
          variantName: log.variantName,
          skuCode: log.sku,
          previousQty: log.previousQty,
          delta: log.delta,
          newQty: log.newQty,
          reason: log.reason as InventoryAdjustmentReason,
          note: log.note,
          isSimulatedDemo: true,
          createdAt: new Date(log.timestamp),
        }),
      );
    }

    for (const n of platform.notifications) {
      const store = storeByExternalId.get(n.vendorId);
      if (!store) continue;
      await notifRepo.save(
        notifRepo.create({
          id: deterministicUuid(n.id),
          externalId: n.id,
          store,
          type: n.type as VendorNotificationType,
          title: n.title,
          message: n.message,
          read: Boolean(n.read),
          routeTarget: n.routeTarget ?? null,
          isSimulatedDemo: true,
          createdAt: new Date(n.createdAt),
        }),
      );
    }

    for (const act of platform.activityEvents) {
      const store = storeByExternalId.get(act.vendorId);
      if (!store) continue;
      await actRepo.save(
        actRepo.create({
          id: deterministicUuid(act.id),
          externalId: act.id,
          store,
          customerName: act.customerName,
          action: act.action as CustomerActivityAction,
          productName: act.productName,
          amount: act.amount !== undefined ? Number(act.amount) : null,
          timestampLabel: act.timestamp,
          isSimulatedDemo: true,
        }),
      );
    }
  });

  return {
    categories: catalog.categories.length,
    vendors: catalog.vendors.length,
    products: catalog.products.length,
    variants: variantCount,
    skus: skuCount,
    wearableGarments: catalog.wearableGarments.length,
    users: platform.users.length,
    vendorApplications: platform.vendorApplications.length,
    reviews: platform.reviews.length,
    questions: platform.questions.length,
    customerOrders: platform.customerOrders.length,
    vendorOrders: platform.vendorSlices.length,
  };
}

async function main() {
  assertDemoSeedAllowed();
  await AppDataSource.initialize();
  try {
    const summary = await runDemoSeed(AppDataSource);
    console.log('Demo seed completed idempotently:', summary);
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Demo seed failed:', err);
    process.exit(1);
  });
}
