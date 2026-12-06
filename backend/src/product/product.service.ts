import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  Category,
  InventoryAdjustmentReason,
  InventoryLog,
  Product,
  ProductSkus,
  ProductStatus,
  ProductVariant,
  Store,
  UserRole,
  Vendor3dAsset,
  VendorNotification,
  VendorNotificationType,
  WearableGarment,
} from '@/entities';
import { QueryProductsDto, ProductSortBy } from './dto/query-products.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { buildPaginatedResponse } from '@/common/dto/pagination.dto';
import {
  mapInventoryLog,
  mapProduct,
  mapVendorNotification,
} from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now().toString(36)}`
  );
}

@Injectable()
export class ProductService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly variantRepo: Repository<ProductVariant>,
    @InjectRepository(ProductSkus) private readonly skuRepo: Repository<ProductSkus>,
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(Category) private readonly categoryRepo: Repository<Category>,
  ) {}

  private async syncWearableGarment(
    manager: import('typeorm').EntityManager,
    product: Product,
    store: Store,
    categorySlug: string,
  ): Promise<void> {
    const wearableRepo = manager.getRepository(WearableGarment);
    if (!wearableRepo || typeof wearableRepo.findOne !== 'function') return;

    if (!product.wearableModelUrl && !product.wearableGarmentId) {
      if (typeof wearableRepo.delete === 'function') {
        await wearableRepo.delete({ product: { id: product.id } });
      }
      return;
    }

    const variantRepo = manager.getRepository(ProductVariant);
    const variants =
      variantRepo && typeof variantRepo.find === 'function'
        ? await variantRepo.find({ where: { product: { id: product.id } } })
        : [];
    const defaultVariantId =
      variants[0]?.externalId ?? variants[0]?.id ?? 'standard';
    const availableSizes =
      Array.isArray(product.sizes) && product.sizes.length > 0
        ? product.sizes
        : ['M'];
    const garmentSlot =
      categorySlug === 'footwear'
        ? 'footwear'
        : categorySlug === 'accessories'
          ? 'accessory'
          : 'outerwear';
    const externalId = product.wearableGarmentId ?? `wg-${product.slug}`;

    let existing = await wearableRepo.findOne({
      where: [{ product: { id: product.id } }, { externalId }],
    });
    if (!existing) {
      existing = wearableRepo.create({
        externalId,
        product,
        store,
        productSlug: product.slug,
        name: product.name,
        categorySlug,
        garmentSlot,
        defaultVariantId,
        defaultSize: availableSizes[0],
        availableSizes,
        isCurated: false,
      });
    } else {
      existing.externalId = externalId;
      existing.product = product;
      existing.store = store;
      existing.productSlug = product.slug;
      existing.name = product.name;
      existing.categorySlug = categorySlug;
      existing.garmentSlot = garmentSlot;
      existing.defaultVariantId = defaultVariantId;
      existing.defaultSize = availableSizes[0];
      existing.availableSizes = availableSizes;
    }
    await wearableRepo.save(existing);
  }

  private async assertOwnedVendorAsset(
    manager: import('typeorm').EntityManager,
    storeId: string,
    vendorAssetId: string | null | undefined,
  ): Promise<void> {
    const trimmed = vendorAssetId?.trim();
    if (!trimmed) return;
    const assetRepo = manager.getRepository(Vendor3dAsset);
    if (!assetRepo || typeof assetRepo.findOne !== 'function') return;

    const asset = await assetRepo.findOne({
      where: isUuid(trimmed) ? { id: trimmed } : { externalId: trimmed },
      relations: ['store'],
    });
    if (!asset) {
      throw new BadRequestException(`Referenced 3D asset "${trimmed}" does not exist`);
    }
    if (asset.store?.id !== storeId) {
      throw new ForbiddenException('You do not own the referenced 3D asset');
    }
  }

  private async syncVendorAssetLink(
    manager: import('typeorm').EntityManager,
    storeId: string,
    productKey: string,
    nextAssetId: string | null,
    prevAssetId: string | null,
  ): Promise<void> {
    const assetRepo = manager.getRepository(Vendor3dAsset);
    if (!assetRepo || typeof assetRepo.findOne !== 'function') return;

    if (prevAssetId && prevAssetId !== nextAssetId) {
      const prevAsset = await assetRepo.findOne({
        where: isUuid(prevAssetId)
          ? { id: prevAssetId, store: { id: storeId } }
          : { externalId: prevAssetId, store: { id: storeId } },
      });
      if (prevAsset) {
        prevAsset.linkedProductIds = (prevAsset.linkedProductIds ?? []).filter(
          (id) => id !== productKey,
        );
        await assetRepo.save(prevAsset);
      }
    }

    if (nextAssetId) {
      const nextAsset = await assetRepo.findOne({
        where: isUuid(nextAssetId)
          ? { id: nextAssetId, store: { id: storeId } }
          : { externalId: nextAssetId, store: { id: storeId } },
      });
      if (nextAsset) {
        const current = nextAsset.linkedProductIds ?? [];
        if (!current.includes(productKey)) {
          nextAsset.linkedProductIds = [...current, productKey];
          await assetRepo.save(nextAsset);
        }
      }
    }
  }

  async findAll(
    query: QueryProductsDto,
    caller?: { userId?: string; userRole?: UserRole },
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.productRepo
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.store', 'store')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.variants', 'variants')
      .leftJoinAndSelect('product.skus', 'skus')
      .leftJoinAndSelect('skus.variant', 'skuVariant')
      .leftJoin('store.user', 'storeUser')
      .where('store.banned = false');

    // Public callers may only view published products.
    // Draft/archived products require ADMIN or owning VENDOR.
    let statusFilter = ProductStatus.PUBLISHED;
    if (query.status && query.status !== ProductStatus.PUBLISHED) {
      if (caller?.userRole === UserRole.ADMIN) {
        statusFilter = query.status;
      } else if (
        caller?.userId &&
        (caller.userRole === UserRole.VENDOR || caller.userRole === UserRole.MERCHANT)
      ) {
        statusFilter = query.status;
        qb.andWhere('storeUser.id = :callerUserId', {
          callerUserId: caller.userId,
        });
      }
    }
    qb.andWhere('product.status = :status', { status: statusFilter });

    const storeFilter = query.storeId ?? query.vendorId;
    if (storeFilter?.trim()) {
      const val = storeFilter.trim();
      if (isUuid(val)) {
        qb.andWhere('store.id = :storeId', { storeId: val });
      } else {
        qb.andWhere('(store.externalId = :storeVal OR store.slug = :storeVal)', {
          storeVal: val,
        });
      }
    }

    const catFilter = query.category ?? query.categoryId;
    if (catFilter?.trim()) {
      const val = catFilter.trim();
      if (isUuid(val)) {
        qb.andWhere('category.id = :catId', { catId: val });
      } else {
        qb.andWhere('(category.externalId = :catVal OR category.slug = :catVal)', {
          catVal: val,
        });
      }
    }

    const searchTerm = query.search ?? query.name;
    if (searchTerm?.trim()) {
      const term = `%${searchTerm.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(product.name) LIKE :term OR LOWER(product.tagline) LIKE :term OR LOWER(product.description) LIKE :term)',
        { term },
      );
    }

    if (query.primaryMaterial?.trim()) {
      qb.andWhere('product.primaryMaterial = :mat', {
        mat: query.primaryMaterial.trim(),
      });
    }

    if (query.colorFamily?.trim()) {
      qb.andWhere('product.colorFamily = :cf', { cf: query.colorFamily.trim() });
    }

    if (query.featuredIn3D === 'true' || query.featuredIn3D === 'false') {
      qb.andWhere('product.featuredIn3D = :f3d', {
        f3d: query.featuredIn3D === 'true',
      });
    }

    if (query.isNewArrival === 'true' || query.isNewArrival === 'false') {
      qb.andWhere('product.isNewArrival = :newArr', {
        newArr: query.isNewArrival === 'true',
      });
    }

    if (
      query.isFeaturedInAtrium === 'true' ||
      query.isFeaturedInAtrium === 'false'
    ) {
      qb.andWhere('product.isFeaturedInAtrium = :atrium', {
        atrium: query.isFeaturedInAtrium === 'true',
      });
    }

    if (query.minRange !== undefined) {
      qb.andWhere('product.price >= :minRange', { minRange: query.minRange });
    }
    if (query.maxRange !== undefined) {
      qb.andWhere('product.price <= :maxRange', { maxRange: query.maxRange });
    }

    const sortColumn =
      query.sortBy === ProductSortBy.PRICE
        ? 'product.price'
        : query.sortBy === ProductSortBy.NAME
          ? 'product.name'
          : 'product.createdAt';
    qb.orderBy(sortColumn, query.sortOrder ?? 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return buildPaginatedResponse(items.map(mapProduct), total, page, limit);
  }

  async findOne(
    idOrSlug: string,
    caller?: { userId?: string; userRole?: UserRole },
  ) {
    const product = await this.productRepo.findOne({
      where: isUuid(idOrSlug)
        ? [{ id: idOrSlug }, { slug: idOrSlug }]
        : [{ externalId: idOrSlug }, { slug: idOrSlug }],
      relations: ['store', 'store.user', 'category', 'variants', 'skus', 'skus.variant'],
    });
    if (!product || product.store?.banned) {
      throw new NotFoundException(`Product "${idOrSlug}" not found`);
    }
    if (product.status !== ProductStatus.PUBLISHED) {
      const isOwner = caller?.userId && product.store?.user?.id === caller.userId;
      const isAdmin = caller?.userRole === UserRole.ADMIN;
      if (!isOwner && !isAdmin) {
        throw new NotFoundException(`Product "${idOrSlug}" not found`);
      }
    }
    return { data: mapProduct(product) };
  }

  async create(userId: string, dto: CreateProductDto) {
    const store = dto.storeId
      ? await this.storeRepo.findOne({
          where: isUuid(dto.storeId)
            ? { id: dto.storeId }
            : { externalId: dto.storeId },
          relations: ['user'],
        })
      : await this.storeRepo.findOne({
          where: { user: { id: userId } },
          relations: ['user'],
        });

    if (!store) {
      throw new NotFoundException('Approved vendor store not found');
    }
    if (store.user?.id !== userId) {
      throw new ForbiddenException('You do not own this store');
    }
    if (!store.isVerified) {
      throw new ForbiddenException('Store must be verified before publishing products');
    }
    if (store.banned) {
      throw new ForbiddenException('Store is suspended');
    }

    const category = await this.categoryRepo.findOne({
      where: isUuid(dto.categoryId)
        ? [{ id: dto.categoryId }]
        : [{ externalId: dto.categoryId }, { slug: dto.categoryId }],
    });
    if (!category) {
      throw new NotFoundException(`Category "${dto.categoryId}" not found`);
    }

    const baseSlug = dto.slug?.trim() ? slugify(dto.slug) : slugify(dto.name);
    const existingSlug = await this.productRepo.findOne({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const saved = await this.dataSource.transaction(async (manager) => {
      const txProductRepo = manager.getRepository(Product);
      const txVariantRepo = manager.getRepository(ProductVariant);
      const txSkuRepo = manager.getRepository(ProductSkus);

      await this.assertOwnedVendorAsset(manager, store.id, dto.vendorAssetId);

      const sizes = dto.sizes && dto.sizes.length > 0 ? dto.sizes : ['Standard'];
      const product = await txProductRepo.save(
        txProductRepo.create({
          name: dto.name.trim(),
          slug,
          price: dto.price,
          currency: dto.currency ?? 'USD',
          tagline: dto.tagline ?? null,
          description: dto.description ?? null,
          materials: dto.materials ?? null,
          primaryMaterial: dto.primaryMaterial ?? null,
          colorFamily: dto.colorFamily ?? null,
          dimensions: dto.dimensions ?? null,
          editionNote: dto.editionNote ?? null,
          cover: dto.cover,
          fallbackTone: dto.fallbackTone ?? null,
          galleryImages: dto.galleryImages ?? [],
          sizes,
          sizeChart: dto.sizeChart ?? null,
          displayModelUrl: dto.displayModelUrl ?? null,
          lodDisplayModelUrl: dto.lodDisplayModelUrl ?? null,
          wearableModelUrl: dto.wearableModelUrl ?? null,
          lodWearableModelUrl: dto.lodWearableModelUrl ?? null,
          wearableGarmentId: dto.wearableGarmentId ?? null,
          modelRepresentation: dto.modelRepresentation ?? 'illustrative',
          sellerAssetMetadata: dto.sellerAssetMetadata ?? null,
          modelScale: dto.modelScale ?? null,
          targetDimensionsM: dto.targetDimensionsM ?? null,
          modelPivot: dto.modelPivot ?? null,
          modelRotationY: dto.modelRotationY ?? null,
          proceduralType: dto.proceduralType ?? null,
          proceduralStudioModel: dto.proceduralStudioModel ?? null,
          featuredIn3D: Boolean(dto.featuredIn3D),
          isNewArrival: Boolean(dto.isNewArrival),
          isFeaturedInAtrium: Boolean(dto.isFeaturedInAtrium),
          status: dto.status ?? ProductStatus.PUBLISHED,
          vendorAssetId: dto.vendorAssetId ?? null,
          store,
          category,
        }),
      );

      const variantsInput =
        dto.variants && dto.variants.length > 0
          ? dto.variants
          : [
              {
                name: 'Standard',
                swatchHex: '#1E1B18',
                threeTintHex: '#1E1B18',
                priceDelta: 0,
                inStock: true,
                stockQuantity: 10,
                lowStockThreshold: 3,
              },
            ];

      for (let idx = 0; idx < variantsInput.length; idx++) {
        const v = variantsInput[idx];
        const skuPrefix =
          v.sku ??
          `GBY-${slug.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}-${v.name
            .replace(/[^a-z0-9]/gi, '')
            .slice(0, 4)
            .toUpperCase()}`;

        const variant = await txVariantRepo.save(
          txVariantRepo.create({
            product,
            name: v.name,
            swatchHex: v.swatchHex,
            threeTintHex: v.threeTintHex,
            priceDelta: v.priceDelta ?? 0,
            inStock: v.inStock ?? true,
            stockQuantity: v.stockQuantity ?? 8,
            skuCode: skuPrefix,
            lowStockThreshold: v.lowStockThreshold ?? 3,
            sortOrder: idx,
          }),
        );

        const unitPrice = Number(dto.price) + Number(v.priceDelta ?? 0);
        for (const size of sizes) {
          const sizeCode = size.replace(/[^a-z0-9]/gi, '').toUpperCase() || 'STD';
          await txSkuRepo.save(
            txSkuRepo.create({
              product,
              variant,
              size,
              color: v.name,
              price: unitPrice,
              quantity: v.stockQuantity ?? 8,
              reservedQuantity: 0,
              skuCode: `${skuPrefix}-${sizeCode}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
              lowStockThreshold: v.lowStockThreshold ?? 3,
              isActive: v.inStock ?? true,
            }),
          );
        }
      }

      if (product.vendorAssetId) {
        await this.syncVendorAssetLink(
          manager,
          store.id,
          product.externalId ?? product.id,
          product.vendorAssetId,
          null,
        );
      }

      await this.syncWearableGarment(manager, product, store, category.slug);

      return txProductRepo.findOneOrFail({
        where: { id: product.id },
        relations: ['store', 'category', 'variants', 'skus', 'skus.variant'],
      });
    });

    return { message: 'Product created successfully', data: mapProduct(saved) };
  }

  async update(productIdOrSlug: string, userId: string, dto: UpdateProductDto) {
    const product = await this.productRepo.findOne({
      where: isUuid(productIdOrSlug)
        ? [{ id: productIdOrSlug }]
        : [{ externalId: productIdOrSlug }, { slug: productIdOrSlug }],
      relations: ['store', 'store.user', 'category'],
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (product.store?.user?.id !== userId) {
      throw new ForbiddenException('You do not own this product');
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const txProductRepo = manager.getRepository(Product);
      const txSkuRepo = manager.getRepository(ProductSkus);
      const txCategoryRepo = manager.getRepository(Category);

      if (dto.name !== undefined) product.name = dto.name.trim();
      if (dto.tagline !== undefined) product.tagline = dto.tagline;
      if (dto.description !== undefined) product.description = dto.description;
      if (dto.materials !== undefined) product.materials = dto.materials;
      if (dto.primaryMaterial !== undefined) product.primaryMaterial = dto.primaryMaterial;
      if (dto.colorFamily !== undefined) product.colorFamily = dto.colorFamily;
      if (dto.dimensions !== undefined) product.dimensions = dto.dimensions;
      if (dto.editionNote !== undefined) product.editionNote = dto.editionNote;
      if (dto.cover !== undefined) product.cover = dto.cover;
      if (dto.fallbackTone !== undefined) product.fallbackTone = dto.fallbackTone;
      if (dto.price !== undefined) product.price = dto.price;
      if (dto.galleryImages !== undefined) product.galleryImages = dto.galleryImages;
      if (dto.sizes !== undefined) product.sizes = dto.sizes;
      if (dto.sizeChart !== undefined) product.sizeChart = dto.sizeChart;
      if (dto.status !== undefined) product.status = dto.status;
      if (dto.displayModelUrl !== undefined) product.displayModelUrl = dto.displayModelUrl;
      if (dto.lodDisplayModelUrl !== undefined) {
        product.lodDisplayModelUrl = dto.lodDisplayModelUrl;
      }
      if (dto.wearableModelUrl !== undefined) product.wearableModelUrl = dto.wearableModelUrl;
      if (dto.lodWearableModelUrl !== undefined) {
        product.lodWearableModelUrl = dto.lodWearableModelUrl;
      }
      if (dto.wearableGarmentId !== undefined) product.wearableGarmentId = dto.wearableGarmentId;
      if (dto.modelRepresentation !== undefined) {
        product.modelRepresentation = dto.modelRepresentation;
      }
      if (dto.sellerAssetMetadata !== undefined) {
        product.sellerAssetMetadata = dto.sellerAssetMetadata;
      }
      if (dto.modelScale !== undefined) product.modelScale = dto.modelScale;
      if (dto.targetDimensionsM !== undefined) product.targetDimensionsM = dto.targetDimensionsM;
      if (dto.modelPivot !== undefined) product.modelPivot = dto.modelPivot;
      if (dto.modelRotationY !== undefined) product.modelRotationY = dto.modelRotationY;
      if (dto.featuredIn3D !== undefined) product.featuredIn3D = dto.featuredIn3D;
      if (dto.isNewArrival !== undefined) product.isNewArrival = dto.isNewArrival;
      if (dto.isFeaturedInAtrium !== undefined) {
        product.isFeaturedInAtrium = dto.isFeaturedInAtrium;
      }
      const prevVendorAssetId = product.vendorAssetId;
      if (dto.vendorAssetId !== undefined) {
        await this.assertOwnedVendorAsset(manager, product.store.id, dto.vendorAssetId);
        product.vendorAssetId = dto.vendorAssetId;
      }

      if (dto.categoryId) {
        const category = await txCategoryRepo.findOne({
          where: isUuid(dto.categoryId)
            ? [{ id: dto.categoryId }]
            : [{ externalId: dto.categoryId }, { slug: dto.categoryId }],
        });
        if (!category) throw new NotFoundException('Category not found');
        product.category = category;
      }

      if (dto.variants && dto.variants.length > 0) {
        const txVariantRepo = manager.getRepository(ProductVariant);
        const existingVariants = await txVariantRepo.find({
          where: { product: { id: product.id } },
        });
        const existingByKey = new Map<string, ProductVariant>();
        for (const ev of existingVariants) {
          existingByKey.set(ev.id, ev);
          if (ev.externalId) existingByKey.set(ev.externalId, ev);
        }

        const keptVariantIds = new Set<string>();
        const activeSizes =
          product.sizes && product.sizes.length > 0 ? product.sizes : ['Standard'];

        for (let idx = 0; idx < dto.variants.length; idx++) {
          const vDto = dto.variants[idx];
          const matched = vDto.id ? existingByKey.get(vDto.id) : undefined;
          if (vDto.id && !matched) {
            throw new ForbiddenException(
              `Variant "${vDto.id}" does not belong to product "${product.id}"`,
            );
          }

          const stockQty = vDto.stockQuantity ?? 8;
          const inStock = vDto.inStock ?? stockQty > 0;
          const skuPrefix =
            vDto.sku ??
            `GBY-${product.slug.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}-${vDto.name
              .replace(/[^a-z0-9]/gi, '')
              .slice(0, 4)
              .toUpperCase()}`;

          const savedVariant = matched
            ? await txVariantRepo.save(
                Object.assign(matched, {
                  name: vDto.name,
                  swatchHex: vDto.swatchHex,
                  threeTintHex: vDto.threeTintHex,
                  priceDelta: vDto.priceDelta ?? 0,
                  inStock,
                  stockQuantity: stockQty,
                  skuCode: skuPrefix,
                  lowStockThreshold: vDto.lowStockThreshold ?? 3,
                  sortOrder: idx,
                }),
              )
            : await txVariantRepo.save(
                txVariantRepo.create({
                  product,
                  name: vDto.name,
                  swatchHex: vDto.swatchHex,
                  threeTintHex: vDto.threeTintHex,
                  priceDelta: vDto.priceDelta ?? 0,
                  inStock,
                  stockQuantity: stockQty,
                  skuCode: skuPrefix,
                  lowStockThreshold: vDto.lowStockThreshold ?? 3,
                  sortOrder: idx,
                }),
              );

          keptVariantIds.add(savedVariant.id);

          const unitPrice = Number(product.price) + Number(vDto.priceDelta ?? 0);
          let variantTotalStock = 0;
          for (const size of activeSizes) {
            const existingSku = await txSkuRepo.findOne({
              where: {
                product: { id: product.id },
                variant: { id: savedVariant.id },
                size,
              },
            });
            if (existingSku) {
              existingSku.color = vDto.name;
              existingSku.price = unitPrice;
              existingSku.lowStockThreshold = vDto.lowStockThreshold ?? existingSku.lowStockThreshold ?? 3;
              existingSku.isActive = existingSku.quantity > 0;
              await txSkuRepo.save(existingSku);
              variantTotalStock += existingSku.quantity;
            } else {
              const sizeCode = size.replace(/[^a-z0-9]/gi, '').toUpperCase() || 'STD';
              await txSkuRepo.save(
                txSkuRepo.create({
                  product,
                  variant: savedVariant,
                  size,
                  color: vDto.name,
                  price: unitPrice,
                  quantity: stockQty,
                  reservedQuantity: 0,
                  skuCode: `${skuPrefix}-${sizeCode}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
                  lowStockThreshold: vDto.lowStockThreshold ?? 3,
                  isActive: inStock,
                }),
              );
              variantTotalStock += stockQty;
            }
          }
          savedVariant.stockQuantity = variantTotalStock;
          savedVariant.inStock = variantTotalStock > 0;
          await txVariantRepo.save(savedVariant);
        }

        // Safely deactivate SKUs for any removed variants without breaking historical orders
        for (const ev of existingVariants) {
          if (!keptVariantIds.has(ev.id)) {
            await txSkuRepo.update(
              { product: { id: product.id }, variant: { id: ev.id } },
              { isActive: false, quantity: 0 },
            );
            ev.inStock = false;
            ev.stockQuantity = 0;
            await txVariantRepo.save(ev);
          }
        }
      }

      if (dto.skus && dto.skus.length > 0) {
        for (const skuDto of dto.skus) {
          // Strictly enforce SKU belongs to THIS product!
          const sku = await txSkuRepo.findOne({
            where: { id: skuDto.id, product: { id: product.id } },
          });
          if (!sku) {
            throw new ForbiddenException(
              `SKU "${skuDto.id}" does not belong to product "${product.id}"`,
            );
          }
          if (skuDto.price !== undefined) {
            sku.prevPrice = sku.price;
            sku.price = skuDto.price;
          }
          if (skuDto.quantity !== undefined) sku.quantity = skuDto.quantity;
          if (skuDto.size !== undefined) sku.size = skuDto.size;
          if (skuDto.color !== undefined) sku.color = skuDto.color;
          await txSkuRepo.save(sku);
        }
      }

      await txProductRepo.save(product);
      if (dto.vendorAssetId !== undefined && prevVendorAssetId !== product.vendorAssetId) {
        await this.syncVendorAssetLink(
          manager,
          product.store.id,
          product.externalId ?? product.id,
          product.vendorAssetId,
          prevVendorAssetId,
        );
      }

      await this.syncWearableGarment(
        manager,
        product,
        product.store,
        product.category?.slug ?? 'fashion',
      );

      return txProductRepo.findOneOrFail({
        where: { id: product.id },
        relations: ['store', 'category', 'variants', 'skus', 'skus.variant'],
      });
    });

    return { message: 'Product updated successfully', data: mapProduct(updated) };
  }

  async adjustInventory(
    productIdOrSlug: string,
    userId: string,
    payload: {
      skuId: string;
      delta: number;
      reason: InventoryAdjustmentReason;
      note?: string;
    },
  ) {
    if (!Number.isInteger(payload.delta) || payload.delta === 0) {
      throw new BadRequestException('Inventory delta must be a non-zero integer');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const txProductRepo = manager.getRepository(Product);
      const txSkuRepo = manager.getRepository(ProductSkus);
      const txVariantRepo = manager.getRepository(ProductVariant);
      const txLogRepo = manager.getRepository(InventoryLog);
      const txNotifRepo = manager.getRepository(VendorNotification);

      const product = await txProductRepo.findOne({
        where: isUuid(productIdOrSlug)
          ? [{ id: productIdOrSlug }]
          : [{ externalId: productIdOrSlug }, { slug: productIdOrSlug }],
        relations: ['store', 'store.user'],
      });
      if (!product) throw new NotFoundException('Product not found');
      if (product.store?.user?.id !== userId) {
        throw new ForbiddenException('You do not own this product');
      }

      const sku = await txSkuRepo
        .createQueryBuilder('sku')
        .setLock('pessimistic_write', undefined, ['sku'])
        .leftJoinAndSelect('sku.variant', 'variant')
        .where('sku.id = :skuId', { skuId: payload.skuId })
        .andWhere('sku.product_id = :productId', { productId: product.id })
        .getOne();

      if (!sku) {
        throw new NotFoundException('SKU not found for this product');
      }

      const previousQty = sku.quantity;
      const newQty = previousQty + payload.delta;
      if (newQty < 0) {
        throw new BadRequestException(
          `Adjustment would result in negative stock (${newQty})`,
        );
      }

      sku.quantity = newQty;
      sku.isActive = newQty > 0;
      await txSkuRepo.save(sku);

      if (sku.variant) {
        const variantSkus =
          typeof txSkuRepo.find === 'function'
            ? await txSkuRepo.find({ where: { variant: { id: sku.variant.id } } })
            : [];
        const totalVariantQty =
          variantSkus.length > 0
            ? variantSkus.reduce(
                (sum, s) => sum + (s.id === sku.id ? newQty : s.quantity),
                0,
              )
            : newQty;
        sku.variant.stockQuantity = totalVariantQty;
        sku.variant.inStock = totalVariantQty > 0;
        await txVariantRepo.save(sku.variant);
      }

      const log = await txLogRepo.save(
        txLogRepo.create({
          store: product.store,
          product,
          variant: sku.variant ?? null,
          productSku: sku,
          productName: product.name,
          variantName: sku.variant?.name ?? sku.color,
          skuCode: sku.skuCode ?? sku.id,
          previousQty,
          delta: payload.delta,
          newQty,
          reason: payload.reason,
          note: payload.note ?? '',
          actorUserId: userId,
          isSimulatedDemo: false,
        }),
      );

      let notification: VendorNotification | null = null;
      if (newQty <= sku.lowStockThreshold) {
        notification = await txNotifRepo.save(
          txNotifRepo.create({
            store: product.store,
            type: VendorNotificationType.LOW_STOCK,
            title:
              newQty === 0
                ? `Out of Stock: ${product.name}`
                : `Low Stock Alert: ${product.name}`,
            message: `${sku.color} (${sku.size}) has ${newQty} unit${newQty === 1 ? '' : 's'} remaining.`,
            read: false,
            routeTarget: '/vendor/dashboard/inventory',
            isSimulatedDemo: false,
          }),
        );
      }

      return { sku, log, notification };
    });

    return {
      message: 'Inventory adjusted successfully',
      data: {
        skuId: result.sku.id,
        quantity: result.sku.quantity,
        log: mapInventoryLog(result.log),
        ...(result.notification
          ? { notification: mapVendorNotification(result.notification) }
          : {}),
      },
    };
  }

  async remove(productIdOrSlug: string, userId: string, role: UserRole) {
    const product = await this.productRepo.findOne({
      where: isUuid(productIdOrSlug)
        ? [{ id: productIdOrSlug }]
        : [{ externalId: productIdOrSlug }, { slug: productIdOrSlug }],
      relations: ['store', 'store.user'],
    });
    if (!product) throw new NotFoundException('Product not found');
    if (role !== UserRole.ADMIN && product.store?.user?.id !== userId) {
      throw new ForbiddenException('You do not own this product');
    }
    await this.productRepo.remove(product);
    return { message: 'Product deleted successfully' };
  }
}
