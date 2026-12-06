import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  CategoryDefinition,
  CategorySlug,
  MockUser,
  Product,
  ProductColorFamily,
  ProductMaterialCategory,
  Vendor,
} from '../models/marketplace';
import { CATALOG_API, INVENTORY_API, StockAvailability } from './marketplace-api';
import { ApiClientService } from './api-client.service';
import {
  ApiEnvelope,
  CategoriesResponse,
  CreateProductRequest,
  PaginatedResponse,
  ProductResponse,
  UpdateProductRequest,
  UpdateVendorStoreRequest,
  VendorResponse,
} from '../models/api-contracts';

const CATALOG_OVERLAY_STORAGE_KEY = 'gebeya3d_catalog_overlay_v1';

interface StoredCatalogOverlay {
  vendors?: Record<string, Vendor>;
  products?: Record<string, Product>;
  deletedProductIds?: string[];
}

export interface CategorySummary {
  category: CategoryDefinition;
  vendorCount: number;
  productCount: number;
}

export interface SearchSuggestions {
  categories: CategoryDefinition[];
  vendors: Vendor[];
  products: Product[];
}

/**
 * Frontend repository layer backed by pluggable CATALOG_API & INVENTORY_API gateways
 * with a reactive live-sync overlay so vendor creations, product publishes, 3D model
 * attachments, and store branding edits immediately update the public marketplace.
 */
@Injectable({ providedIn: 'root' })
export class CatalogRepository {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalogApi = inject(CATALOG_API);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly apiClient = inject(ApiClientService);

  private categories: readonly CategoryDefinition[] = this.catalogApi.getCategories();
  private baseVendors: readonly Vendor[] = [];
  private baseProducts: readonly Product[] = [];
  private vendorNonPublishedProducts: Product[] = [];

  readonly isRemoteLoading = signal<boolean>(false);
  readonly remoteLoaded = signal<boolean>(false);

  private readonly customVendors = new Map<string, Vendor>();
  private readonly customProducts = new Map<string, Product>();
  private readonly deletedProductIds = new Set<string>();

  private vendors: Vendor[] = [];
  private allProducts: Product[] = [];
  private publishedProducts: Product[] = [];

  readonly isRemoteApi = this.catalogApi.isRemote;
  /** Increments on every vendor/product mutation so Signal computeds re-evaluate cleanly */
  readonly version = signal<number>(0);

  private readonly categoryBySlugMap = new Map<string, CategoryDefinition>();
  private readonly vendorByIdMap = new Map<string, Vendor>();
  private readonly vendorBySlugMap = new Map<string, Vendor>();
  private readonly productByIdMap = new Map<string, Product>();
  private readonly productBySlugMap = new Map<string, Product>();
  private readonly productsByVendorIdMap = new Map<string, Product[]>();
  private readonly allProductsByVendorIdMap = new Map<string, Product[]>();
  private readonly productsByCategoryMap = new Map<CategorySlug, Product[]>();
  private readonly vendorsByCategoryMap = new Map<CategorySlug, Vendor[]>();

  private featuredAtriumVendors: Vendor[] = [];
  private featuredAtriumProducts: Product[] = [];
  private newArrivalsList: Product[] = [];

  constructor() {
    if (this.apiClient.canUseRemoteApi) {
      this.rebuildIndexes();
      void this.refreshFromBackend();
    } else {
      this.baseVendors = this.catalogApi.getVendors();
      this.baseProducts = this.catalogApi.getProducts();
      this.hydrateOverlay();
      this.rebuildIndexes();
    }
  }

  private async fetchAllPaginated<T>(
    path: string,
    baseQuery: Record<string, string | number | boolean | undefined> = {},
  ): Promise<T[]> {
    const collected: T[] = [];
    const limit = 100;
    const maxPages = 100;
    let page = 1;

    while (page <= maxPages) {
      const res = await this.apiClient.get<PaginatedResponse<T>>(path, {
        ...baseQuery,
        page,
        limit,
      });
      const items = Array.isArray(res?.items) ? res.items : [];
      collected.push(...items);

      const hasNext =
        res?.meta?.hasNextPage === true ||
        (typeof res?.meta?.totalPages === 'number' && page < res.meta.totalPages);
      if (!hasNext || items.length === 0) {
        break;
      }
      page += 1;
    }

    return collected;
  }

  async refreshFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi) return;
    this.isRemoteLoading.set(true);
    try {
      const [catRes, vendors, products] = await Promise.all([
        this.apiClient.get<CategoriesResponse>('/categories'),
        this.fetchAllPaginated<Vendor>('/vendors'),
        this.fetchAllPaginated<Product>('/product'),
      ]);
      if (Array.isArray(catRes?.data)) {
        this.categories = catRes.data;
      }
      this.baseVendors = vendors.map((v) => this.normalizeRemoteVendor(v));
      this.baseProducts = products.map((p) => this.normalizeRemoteProduct(p));
      this.customVendors.clear();
      this.customProducts.clear();
      this.deletedProductIds.clear();
      this.rebuildIndexes();
      this.version.update((v) => v + 1);
      this.remoteLoaded.set(true);
    } catch {
      // Fall back to local catalog when initial remote fetch fails (e.g. backend offline)
      if (!this.remoteLoaded() && this.baseVendors.length === 0 && this.baseProducts.length === 0) {
        this.baseVendors = this.catalogApi.getVendors();
        this.baseProducts = this.catalogApi.getProducts();
        this.hydrateOverlay();
        this.rebuildIndexes();
        this.version.update((v) => v + 1);
      }
    } finally {
      this.isRemoteLoading.set(false);
    }
  }

  async refreshVendorProductsFromBackend(vendorId: string): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken() || !vendorId) return;
    try {
      const [draftItems, archivedItems] = await Promise.all([
        this.fetchAllPaginated<Product>('/product', {
          vendorId,
          status: 'draft',
        }),
        this.fetchAllPaginated<Product>('/product', {
          vendorId,
          status: 'archived',
        }),
      ]);
      const combined = [...draftItems, ...archivedItems].map((p) =>
        this.normalizeRemoteProduct(p),
      );
      this.vendorNonPublishedProducts = combined;
      this.rebuildIndexes();
      this.version.update((v) => v + 1);
    } catch {
      // Ignore if caller is not the owning vendor
    }
  }

  private normalizeRemoteVendor(v: Vendor): Vendor {
    return {
      ...v,
      logoUrl: this.apiClient.resolveAssetUrl(v.logoUrl),
      bannerUrl: this.apiClient.resolveAssetUrl(v.bannerUrl),
    };
  }

  private normalizeRemoteProduct(p: Product): Product {
    return {
      ...p,
      imageUrl: this.apiClient.resolveAssetUrl(p.imageUrl),
      galleryImages: Array.isArray(p.galleryImages)
        ? p.galleryImages.map((img) => this.apiClient.resolveAssetUrl(img))
        : p.galleryImages,
      displayModelUrl: p.displayModelUrl
        ? this.apiClient.resolveAssetUrl(p.displayModelUrl)
        : undefined,
      lodDisplayModelUrl: p.lodDisplayModelUrl
        ? this.apiClient.resolveAssetUrl(p.lodDisplayModelUrl)
        : undefined,
      wearableModelUrl: p.wearableModelUrl
        ? this.apiClient.resolveAssetUrl(p.wearableModelUrl)
        : undefined,
      lodWearableModelUrl: p.lodWearableModelUrl
        ? this.apiClient.resolveAssetUrl(p.lodWearableModelUrl)
        : undefined,
      modelUrl: p.displayModelUrl
        ? this.apiClient.resolveAssetUrl(p.displayModelUrl)
        : p.modelUrl
          ? this.apiClient.resolveAssetUrl(p.modelUrl)
          : undefined,
      lodModelUrl: p.lodDisplayModelUrl
        ? this.apiClient.resolveAssetUrl(p.lodDisplayModelUrl)
        : p.lodModelUrl
          ? this.apiClient.resolveAssetUrl(p.lodModelUrl)
          : undefined,
    };
  }

  async upsertVendorRemote(vendor: Vendor): Promise<Vendor> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.upsertVendor(vendor);
    }
    const payload: UpdateVendorStoreRequest = {
      name: vendor.name,
      tagline: vendor.tagline,
      description: vendor.description,
      origin: vendor.origin,
      founded: vendor.founded,
      phone: vendor.phone,
      categories: [...vendor.categories],
      primaryColor: vendor.primaryColor,
      secondaryColor: vendor.secondaryColor,
      logoUrl: vendor.logoUrl,
      bannerUrl: vendor.bannerUrl,
      showroomTemplate: vendor.showroomTemplate,
      leadTimeDays: vendor.leadTimeDays,
      returnPolicy: vendor.returnPolicy,
      featuredProductIds: vendor.featuredProductIds,
    };
    const res = await this.apiClient.patch<VendorResponse>('/vendors/my-store', payload);
    if (res?.data) {
      return this.upsertVendor(res.data);
    }
    throw new Error('Failed to update storefront settings');
  }

  async createOrUpdateProductRemote(
    product: Product,
    isNew: boolean,
  ): Promise<Product> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.upsertProduct(product);
    }
    if (isNew) {
      const req: CreateProductRequest = {
        name: product.name,
        slug: product.slug,
        storeId: product.vendorId,
        categoryId: product.categorySlug,
        price: product.price,
        currency: product.currency,
        tagline: product.tagline,
        description: product.description,
        materials: product.materials,
        primaryMaterial: product.primaryMaterial,
        colorFamily: product.colorFamily,
        dimensions: product.dimensions,
        editionNote: product.editionNote,
        cover: product.imageUrl,
        fallbackTone: product.fallbackTone,
        galleryImages: product.galleryImages,
        sizes: product.sizes,
        displayModelUrl: product.displayModelUrl,
        lodDisplayModelUrl: product.lodDisplayModelUrl,
        modelRepresentation: product.modelRepresentation,
        sellerAssetMetadata: product.sellerAssetMetadata,
        featuredIn3D: product.featuredIn3D,
        isNewArrival: product.isNewArrival,
        isFeaturedInAtrium: product.isFeaturedInAtrium,
        status: product.status ?? 'published',
        vendorAssetId: product.vendorAssetId,
        variants: product.variants.map((v) => ({
          name: v.name,
          swatchHex: v.swatchHex,
          threeTintHex: v.threeTintHex,
          priceDelta: v.priceDelta,
          inStock: v.inStock,
          stockQuantity: v.stockQuantity,
          sku: v.sku,
          lowStockThreshold: v.lowStockThreshold,
        })),
      };
      const res = await this.apiClient.post<ProductResponse>('/product', req);
      if (res?.data) {
        return this.upsertProduct(this.normalizeRemoteProduct(res.data));
      }
      throw new Error('Failed to create product');
    }

    const req: UpdateProductRequest = {
      name: product.name,
      categoryId: product.categorySlug,
      price: product.price,
      tagline: product.tagline,
      description: product.description,
      materials: product.materials,
      primaryMaterial: product.primaryMaterial,
      colorFamily: product.colorFamily,
      dimensions: product.dimensions,
      editionNote: product.editionNote,
      cover: product.imageUrl,
      galleryImages: product.galleryImages,
      sizes: product.sizes,
      displayModelUrl: product.displayModelUrl,
      lodDisplayModelUrl: product.lodDisplayModelUrl,
      modelRepresentation: product.modelRepresentation,
      sellerAssetMetadata: product.sellerAssetMetadata,
      featuredIn3D: product.featuredIn3D,
      isNewArrival: product.isNewArrival,
      status: product.status,
      vendorAssetId: product.vendorAssetId,
      variants: product.variants.map((v) => ({
        id: v.uuid ?? v.id,
        name: v.name,
        swatchHex: v.swatchHex,
        threeTintHex: v.threeTintHex,
        priceDelta: v.priceDelta,
        inStock: v.inStock,
        stockQuantity: v.stockQuantity,
        sku: v.sku,
        lowStockThreshold: v.lowStockThreshold,
      })),
    };
    const res = await this.apiClient.patch<ProductResponse>(
      `/product/${encodeURIComponent(product.uuid ?? product.id)}`,
      req,
    );
    if (res?.data) {
      return this.upsertProduct(this.normalizeRemoteProduct(res.data));
    }
    throw new Error('Failed to update product');
  }

  async deleteProductRemote(productId: string): Promise<boolean> {
    const existing = this.productByIdMap.get(productId);
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken() && existing) {
      await this.apiClient.delete<ApiEnvelope<unknown>>(
        `/product/${encodeURIComponent(existing.uuid ?? existing.id)}`,
      );
    }
    this.vendorNonPublishedProducts = this.vendorNonPublishedProducts.filter(
      (p) => p.id !== productId,
    );
    return this.deleteProduct(productId);
  }

  async setProductStatusRemote(
    productId: string,
    status: 'published' | 'draft' | 'archived',
  ): Promise<Product | null> {
    const existing = this.productByIdMap.get(productId);
    if (!existing) return null;
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.setProductStatus(productId, status);
    }
    const res = await this.apiClient.patch<ProductResponse>(
      `/product/${encodeURIComponent(existing.uuid ?? existing.id)}/status`,
      { status },
    );
    if (res?.data) {
      return this.upsertProduct(this.normalizeRemoteProduct(res.data));
    }
    return null;
  }

  async duplicateProductRemote(productId: string): Promise<Product | null> {
    const source = this.productByIdMap.get(productId);
    if (!source) return null;
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) {
      return this.duplicateProduct(productId);
    }
    const suffix = Math.random().toString(36).slice(2, 6);
    const copy: Product = {
      ...source,
      id: `${source.id}-copy-${suffix}`,
      uuid: undefined,
      slug: `${source.slug}-edition-${suffix}`,
      name: `${source.name} (Copy)`,
      status: 'draft',
      isFeaturedInAtrium: false,
      variants: source.variants.map((v, i) => ({
        ...v,
        id: `${v.id}-c${suffix}-${i}`,
        uuid: undefined,
        sku: v.sku ? `${v.sku}-CP` : undefined,
      })),
      updatedAt: new Date().toISOString(),
    };
    return this.createOrUpdateProductRemote(copy, true);
  }

  private rebuildIndexes(): void {
    this.categoryBySlugMap.clear();
    this.vendorByIdMap.clear();
    this.vendorBySlugMap.clear();
    this.productByIdMap.clear();
    this.productBySlugMap.clear();
    this.productsByVendorIdMap.clear();
    this.allProductsByVendorIdMap.clear();
    this.productsByCategoryMap.clear();
    this.vendorsByCategoryMap.clear();

    for (const cat of this.categories) {
      this.categoryBySlugMap.set(cat.slug, cat);
      this.productsByCategoryMap.set(cat.slug, []);
      this.vendorsByCategoryMap.set(cat.slug, []);
    }

    // Merge base vendors with live vendor overrides + newly onboarded vendors
    const mergedVendors: Vendor[] = [];
    const seenVendorIds = new Set<string>();
    for (const v of this.baseVendors) {
      const override = this.customVendors.get(v.id);
      mergedVendors.push(override ? { ...v, ...override } : v);
      seenVendorIds.add(v.id);
    }
    for (const [id, v] of this.customVendors.entries()) {
      if (!seenVendorIds.has(id)) {
        mergedVendors.unshift(v);
      }
    }
    this.vendors = mergedVendors;

    for (const vendor of this.vendors) {
      this.vendorByIdMap.set(vendor.id, vendor);
      this.vendorBySlugMap.set(vendor.slug, vendor);
      this.productsByVendorIdMap.set(vendor.id, []);
      this.allProductsByVendorIdMap.set(vendor.id, []);
      for (const catSlug of vendor.categories) {
        this.vendorsByCategoryMap.get(catSlug)?.push(vendor);
      }
    }

    // Merge base products with live vendor product overrides + newly created products
    const mergedAllProducts: Product[] = [];
    const seenProductIds = new Set<string>();
    for (const p of [...this.baseProducts, ...this.vendorNonPublishedProducts]) {
      if (this.deletedProductIds.has(p.id) || seenProductIds.has(p.id)) continue;
      const override = this.customProducts.get(p.id);
      mergedAllProducts.push(override ? { ...p, ...override } : p);
      seenProductIds.add(p.id);
    }
    for (const [id, p] of this.customProducts.entries()) {
      if (!seenProductIds.has(id) && !this.deletedProductIds.has(id)) {
        mergedAllProducts.unshift(p);
      }
    }

    this.allProducts = mergedAllProducts;
    this.publishedProducts = mergedAllProducts.filter(
      (p) => (p.status ?? 'published') === 'published',
    );

    for (const product of this.allProducts) {
      this.productByIdMap.set(product.id, product);
      this.productBySlugMap.set(product.slug, product);
      this.allProductsByVendorIdMap.get(product.vendorId)?.push(product);

      if ((product.status ?? 'published') === 'published') {
        this.productsByVendorIdMap.get(product.vendorId)?.push(product);
        this.productsByCategoryMap.get(product.categorySlug)?.push(product);
      }
    }

    this.featuredAtriumVendors = this.vendors.filter((v) => v.isFeaturedInAtrium);
    this.featuredAtriumProducts = this.publishedProducts.filter((p) => p.isFeaturedInAtrium);
    this.newArrivalsList = this.publishedProducts.filter((p) => p.isNewArrival);
  }

  /**
   * Registers or updates a vendor storefront live across directory, profile, and 3D showroom.
   */
  upsertVendor(vendor: Vendor): Vendor {
    this.customVendors.set(vendor.id, { ...vendor });
    this.rebuildIndexes();
    this.version.update((v) => v + 1);
    this.persistOverlay();
    return this.vendorByIdMap.get(vendor.id) ?? vendor;
  }

  /**
   * Creates or updates a product live across public catalog, search, cart, and 3D viewers.
   */
  upsertProduct(product: Product): Product {
    const normalized: Product = {
      ...product,
      displayModelUrl: product.displayModelUrl ?? product.modelUrl,
      lodDisplayModelUrl: product.lodDisplayModelUrl ?? product.lodModelUrl,
      modelUrl: product.modelUrl ?? product.displayModelUrl,
      lodModelUrl: product.lodModelUrl ?? product.lodDisplayModelUrl,
      status: product.status ?? 'published',
      updatedAt: new Date().toISOString(),
    };
    this.deletedProductIds.delete(normalized.id);
    this.customProducts.set(normalized.id, normalized);

    // Sync explicit variant opening stock into InventoryApiGateway if supplied
    if (this.inventoryApi.setVariantStock) {
      for (const variant of normalized.variants) {
        if (typeof variant.stockQuantity === 'number') {
          this.inventoryApi.setVariantStock(normalized.id, variant.id, variant.stockQuantity);
        }
        if (
          typeof variant.lowStockThreshold === 'number' &&
          this.inventoryApi.setLowStockThreshold
        ) {
          this.inventoryApi.setLowStockThreshold(
            normalized.id,
            variant.id,
            variant.lowStockThreshold,
          );
        }
      }
    }

    this.rebuildIndexes();
    this.version.update((v) => v + 1);
    this.persistOverlay();
    return this.productByIdMap.get(normalized.id) ?? normalized;
  }

  setProductStatus(productId: string, status: 'published' | 'draft' | 'archived'): Product | null {
    const existing = this.productByIdMap.get(productId);
    if (!existing) return null;
    return this.upsertProduct({ ...existing, status });
  }

  duplicateProduct(productId: string): Product | null {
    const source = this.productByIdMap.get(productId);
    if (!source) return null;
    const suffix = Math.random().toString(36).slice(2, 6);
    const copyId = `${source.id}-copy-${suffix}`;
    const copySlug = `${source.slug}-edition-${suffix}`;
    const copy: Product = {
      ...source,
      id: copyId,
      slug: copySlug,
      name: `${source.name} (Copy)`,
      status: 'draft',
      isFeaturedInAtrium: false,
      variants: source.variants.map((v, i) => ({
        ...v,
        id: `${v.id}-c${suffix}-${i}`,
        sku: v.sku ? `${v.sku}-CP` : undefined,
      })),
      updatedAt: new Date().toISOString(),
    };
    return this.upsertProduct(copy);
  }

  deleteProduct(productId: string): boolean {
    if (!this.productByIdMap.has(productId)) return false;
    this.customProducts.delete(productId);
    this.deletedProductIds.add(productId);
    this.rebuildIndexes();
    this.version.update((v) => v + 1);
    this.persistOverlay();
    return true;
  }

  getIndexStats(): {
    categories: number;
    vendors: number;
    products: number;
    uniqueModelUrls: number;
  } {
    this.version();
    const modelUrls = new Set<string>();
    for (const p of this.publishedProducts) {
      if (p.modelUrl) modelUrls.add(p.modelUrl);
    }
    return {
      categories: this.categoryBySlugMap.size,
      vendors: this.vendorByIdMap.size,
      products: this.publishedProducts.length,
      uniqueModelUrls: modelUrls.size,
    };
  }

  getCategories(): readonly CategoryDefinition[] {
    return this.categories;
  }

  getCategoryBySlug(slug: string): CategoryDefinition | undefined {
    return this.categoryBySlugMap.get(slug);
  }

  getCategorySummaries(): CategorySummary[] {
    this.version();
    return this.categories.map((category) => ({
      category,
      vendorCount: this.getVendorsByCategory(category.slug).length,
      productCount: this.getProductsByCategory(category.slug).length,
    }));
  }

  getVendors(): readonly Vendor[] {
    this.version();
    return this.vendors;
  }

  getVendorCount(): number {
    this.version();
    return this.vendors.length;
  }

  getProductCount(): number {
    this.version();
    return this.publishedProducts.length;
  }

  getVendorById(id: string): Vendor | undefined {
    this.version();
    return this.vendorByIdMap.get(id);
  }

  getVendorBySlug(slug: string): Vendor | undefined {
    this.version();
    return this.vendorBySlugMap.get(slug);
  }

  getFeaturedAtriumVendors(): readonly Vendor[] {
    this.version();
    return this.featuredAtriumVendors;
  }

  getVendorsByCategory(categorySlug: CategorySlug): readonly Vendor[] {
    this.version();
    return this.vendorsByCategoryMap.get(categorySlug) ?? [];
  }

  /** Returns all published products visible on the public marketplace */
  getProducts(): readonly Product[] {
    this.version();
    return this.publishedProducts;
  }

  /** Returns ALL products (including draft & archived) for a vendor's studio dashboard */
  getVendorProductsAllStatuses(vendorId: string): readonly Product[] {
    this.version();
    return this.allProductsByVendorIdMap.get(vendorId) ?? [];
  }

  getProductById(id: string): Product | undefined {
    this.version();
    return this.productByIdMap.get(id);
  }

  getProductBySlug(slug: string): Product | undefined {
    this.version();
    return this.productBySlugMap.get(slug);
  }

  getProductsByVendor(vendorId: string): readonly Product[] {
    this.version();
    return this.productsByVendorIdMap.get(vendorId) ?? [];
  }

  getFeatured3DProductsForVendor(vendor: Vendor): Product[] {
    this.version();
    const featured: Product[] = [];
    for (const pid of vendor.featuredProductIds) {
      const found = this.productByIdMap.get(pid);
      if (found && (found.status ?? 'published') === 'published') {
        featured.push(found);
      }
    }
    if (featured.length > 0) {
      return featured.slice(0, 4);
    }
    return [...this.getProductsByVendor(vendor.id)].slice(0, 4);
  }

  getProductsByCategory(categorySlug: CategorySlug): readonly Product[] {
    this.version();
    return this.productsByCategoryMap.get(categorySlug) ?? [];
  }

  getFeaturedAtriumProducts(): readonly Product[] {
    this.version();
    return this.featuredAtriumProducts;
  }

  getNewArrivals(limit = 8): readonly Product[] {
    this.version();
    return this.newArrivalsList.slice(0, limit);
  }

  getRelatedProducts(product: Product, limit = 4): readonly Product[] {
    this.version();
    const vendorItems = this.getProductsByVendor(product.vendorId).filter(
      (p) => p.id !== product.id,
    );
    const categoryItems = this.getProductsByCategory(product.categorySlug).filter(
      (p) => p.id !== product.id && p.vendorId !== product.vendorId,
    );
    return [...vendorItems, ...categoryItems].slice(0, limit);
  }

  getAvailableMaterials(
    products: readonly Product[] = this.publishedProducts,
  ): ProductMaterialCategory[] {
    const set = new Set<ProductMaterialCategory>();
    for (const p of products) {
      set.add(p.primaryMaterial);
    }
    return Array.from(set);
  }

  getAvailableColorFamilies(
    products: readonly Product[] = this.publishedProducts,
  ): ProductColorFamily[] {
    const set = new Set<ProductColorFamily>();
    for (const p of products) {
      set.add(p.colorFamily);
    }
    return Array.from(set);
  }

  /**
   * Fast grouped autocomplete search across categories, vendors, and published products.
   */
  searchSuggestions(
    rawQuery: string,
    limits: { categories?: number; vendors?: number; products?: number } = {},
  ): SearchSuggestions {
    this.version();
    const q = rawQuery.trim().toLowerCase();
    const catLimit = limits.categories ?? 3;
    const vendorLimit = limits.vendors ?? 5;
    const prodLimit = limits.products ?? 6;

    if (!q) {
      return {
        categories: [...this.categories].slice(0, catLimit),
        vendors: [...this.featuredAtriumVendors].slice(0, vendorLimit),
        products: [...this.featuredAtriumProducts].slice(0, prodLimit),
      };
    }

    const categories = this.categories
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortLabel.toLowerCase().includes(q) ||
          c.tagline.toLowerCase().includes(q),
      )
      .slice(0, catLimit);

    const vendors = this.vendors
      .filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          v.origin.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.categories.some((c) => c.includes(q)),
      )
      .slice(0, vendorLimit);

    const products = this.publishedProducts
      .filter((p) => {
        const house = this.vendorByIdMap.get(p.vendorId);
        return (
          p.name.toLowerCase().includes(q) ||
          p.tagline.toLowerCase().includes(q) ||
          p.materials.toLowerCase().includes(q) ||
          p.categorySlug.includes(q) ||
          (house?.name.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, prodLimit);

    return { categories, vendors, products };
  }

  getVariantStock(productId: string, variantId: string): StockAvailability {
    this.version();
    const product = this.productByIdMap.get(productId);
    if (!product) {
      return { inStock: false, availableQuantity: 0, lowStock: false };
    }
    return this.inventoryApi.getVariantStock(product, variantId);
  }

  getDefaultUser(): MockUser {
    return this.catalogApi.getDefaultUser();
  }

  private hydrateOverlay(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = window.localStorage.getItem(CATALOG_OVERLAY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredCatalogOverlay;
      if (parsed.vendors && typeof parsed.vendors === 'object') {
        for (const [id, v] of Object.entries(parsed.vendors)) {
          if (v && typeof v.id === 'string' && typeof v.name === 'string') {
            this.customVendors.set(id, v);
          }
        }
      }
      if (parsed.products && typeof parsed.products === 'object') {
        for (const [id, p] of Object.entries(parsed.products)) {
          if (p && typeof p.id === 'string' && typeof p.name === 'string') {
            // Blob URLs do not survive a full browser page reload — fall back cleanly to valid catalog GLB
            const sanitized: Product = {
              ...p,
              modelUrl: p.modelUrl?.startsWith('blob:')
                ? '/assets/models/ceramic-amphora.glb'
                : p.modelUrl,
              displayModelUrl: p.displayModelUrl?.startsWith('blob:')
                ? '/assets/models/ceramic-amphora.glb'
                : p.displayModelUrl,
            };
            this.customProducts.set(id, sanitized);
          }
        }
      }
      if (Array.isArray(parsed.deletedProductIds)) {
        for (const id of parsed.deletedProductIds) {
          if (typeof id === 'string') this.deletedProductIds.add(id);
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private persistOverlay(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const payload: StoredCatalogOverlay = {
        vendors: Object.fromEntries(this.customVendors.entries()),
        products: Object.fromEntries(this.customProducts.entries()),
        deletedProductIds: Array.from(this.deletedProductIds),
      };
      window.localStorage.setItem(CATALOG_OVERLAY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors (e.g. very large base64 images)
    }
  }
}
