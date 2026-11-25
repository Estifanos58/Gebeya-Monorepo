import { inject, Injectable } from '@angular/core';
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
 * for clean future swap to a remote REST/NestJS backend without changing UI components.
 * Uses pre-built Map indexes for O(1) lookup across 50+ vendors and 100+ products.
 */
@Injectable({ providedIn: 'root' })
export class CatalogRepository {
  private readonly catalogApi = inject(CATALOG_API);
  private readonly inventoryApi = inject(INVENTORY_API);

  private readonly categories = this.catalogApi.getCategories();
  private readonly vendors = this.catalogApi.getVendors();
  private readonly products = this.catalogApi.getProducts();

  readonly isRemoteApi = this.catalogApi.isRemote;

  private readonly categoryBySlugMap = new Map<string, CategoryDefinition>();
  private readonly vendorByIdMap = new Map<string, Vendor>();
  private readonly vendorBySlugMap = new Map<string, Vendor>();
  private readonly productByIdMap = new Map<string, Product>();
  private readonly productBySlugMap = new Map<string, Product>();
  private readonly productsByVendorIdMap = new Map<string, Product[]>();
  private readonly productsByCategoryMap = new Map<CategorySlug, Product[]>();
  private readonly vendorsByCategoryMap = new Map<CategorySlug, Vendor[]>();

  private readonly featuredAtriumVendors: readonly Vendor[];
  private readonly featuredAtriumProducts: readonly Product[];
  private readonly newArrivalsList: readonly Product[];

  constructor() {
    for (const cat of this.categories) {
      this.categoryBySlugMap.set(cat.slug, cat);
      this.productsByCategoryMap.set(cat.slug, []);
      this.vendorsByCategoryMap.set(cat.slug, []);
    }

    for (const vendor of this.vendors) {
      this.vendorByIdMap.set(vendor.id, vendor);
      this.vendorBySlugMap.set(vendor.slug, vendor);
      this.productsByVendorIdMap.set(vendor.id, []);
      for (const catSlug of vendor.categories) {
        this.vendorsByCategoryMap.get(catSlug)?.push(vendor);
      }
    }

    for (const product of this.products) {
      this.productByIdMap.set(product.id, product);
      this.productBySlugMap.set(product.slug, product);
      this.productsByVendorIdMap.get(product.vendorId)?.push(product);
      this.productsByCategoryMap.get(product.categorySlug)?.push(product);
    }

    this.featuredAtriumVendors = this.vendors.filter((v) => v.isFeaturedInAtrium);
    this.featuredAtriumProducts = this.products.filter((p) => p.isFeaturedInAtrium);
    this.newArrivalsList = this.products.filter((p) => p.isNewArrival);
  }

  getIndexStats(): {
    categories: number;
    vendors: number;
    products: number;
    uniqueModelUrls: number;
  } {
    const modelUrls = new Set<string>();
    for (const p of this.products) {
      if (p.modelUrl) modelUrls.add(p.modelUrl);
    }
    return {
      categories: this.categoryBySlugMap.size,
      vendors: this.vendorByIdMap.size,
      products: this.productByIdMap.size,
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
    return this.categories.map((category) => ({
      category,
      vendorCount: this.getVendorsByCategory(category.slug).length,
      productCount: this.getProductsByCategory(category.slug).length,
    }));
  }

  getVendors(): readonly Vendor[] {
    return this.vendors;
  }

  getVendorCount(): number {
    return this.vendors.length;
  }

  getProductCount(): number {
    return this.products.length;
  }

  getVendorById(id: string): Vendor | undefined {
    return this.vendorByIdMap.get(id);
  }

  getVendorBySlug(slug: string): Vendor | undefined {
    return this.vendorBySlugMap.get(slug);
  }

  getFeaturedAtriumVendors(): readonly Vendor[] {
    return this.featuredAtriumVendors;
  }

  getVendorsByCategory(categorySlug: CategorySlug): readonly Vendor[] {
    return this.vendorsByCategoryMap.get(categorySlug) ?? [];
  }

  getProducts(): readonly Product[] {
    return this.products;
  }

  getProductById(id: string): Product | undefined {
    return this.productByIdMap.get(id);
  }

  getProductBySlug(slug: string): Product | undefined {
    return this.productBySlugMap.get(slug);
  }

  getProductsByVendor(vendorId: string): readonly Product[] {
    return this.productsByVendorIdMap.get(vendorId) ?? [];
  }

  getFeatured3DProductsForVendor(vendor: Vendor): Product[] {
    const featured: Product[] = [];
    for (const pid of vendor.featuredProductIds) {
      const found = this.productByIdMap.get(pid);
      if (found) {
        featured.push(found);
      }
    }
    if (featured.length > 0) {
      return featured.slice(0, 4);
    }
    return [...this.getProductsByVendor(vendor.id)].slice(0, 4);
  }

  getProductsByCategory(categorySlug: CategorySlug): readonly Product[] {
    return this.productsByCategoryMap.get(categorySlug) ?? [];
  }

  getFeaturedAtriumProducts(): readonly Product[] {
    return this.featuredAtriumProducts;
  }

  getNewArrivals(limit = 8): readonly Product[] {
    return this.newArrivalsList.slice(0, limit);
  }

  getRelatedProducts(product: Product, limit = 4): readonly Product[] {
    const vendorItems = this.getProductsByVendor(product.vendorId).filter(
      (p) => p.id !== product.id,
    );
    const categoryItems = this.getProductsByCategory(product.categorySlug).filter(
      (p) => p.id !== product.id && p.vendorId !== product.vendorId,
    );
    return [...vendorItems, ...categoryItems].slice(0, limit);
  }

  getAvailableMaterials(products: readonly Product[] = this.products): ProductMaterialCategory[] {
    const set = new Set<ProductMaterialCategory>();
    for (const p of products) {
      set.add(p.primaryMaterial);
    }
    return Array.from(set);
  }

  getAvailableColorFamilies(products: readonly Product[] = this.products): ProductColorFamily[] {
    const set = new Set<ProductColorFamily>();
    for (const p of products) {
      set.add(p.colorFamily);
    }
    return Array.from(set);
  }

  /**
   * Fast grouped autocomplete search across categories, vendors, and products.
   */
  searchSuggestions(
    rawQuery: string,
    limits: { categories?: number; vendors?: number; products?: number } = {},
  ): SearchSuggestions {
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

    const products = this.products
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
    const product = this.productByIdMap.get(productId);
    if (!product) {
      return { inStock: false, availableQuantity: 0, lowStock: false };
    }
    return this.inventoryApi.getVariantStock(product, variantId);
  }

  getDefaultUser(): MockUser {
    return this.catalogApi.getDefaultUser();
  }
}
