import { Injectable } from '@angular/core';
import {
  DEFAULT_MOCK_USER,
  MARKETPLACE_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
} from '../data/mock-catalog';
import {
  CategoryDefinition,
  CategorySlug,
  MockUser,
  Product,
  Vendor,
} from '../models/marketplace';

export interface CategorySummary {
  category: CategoryDefinition;
  vendorCount: number;
  productCount: number;
}

/**
 * Frontend repository layer designed for clean future swap to real HTTP APIs.
 * Dynamically derives all counts, groupings, and relationships from mock records
 * with zero hardcoded vendor counts or fixed zone mappings.
 */
@Injectable({ providedIn: 'root' })
export class CatalogRepository {
  private readonly categories = MARKETPLACE_CATEGORIES;
  private readonly vendors = MOCK_VENDORS;
  private readonly products = MOCK_PRODUCTS;

  getCategories(): readonly CategoryDefinition[] {
    return this.categories;
  }

  getCategoryBySlug(slug: string): CategoryDefinition | undefined {
    return this.categories.find((c) => c.slug === slug);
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
    return this.vendors.find((v) => v.id === id);
  }

  getVendorBySlug(slug: string): Vendor | undefined {
    return this.vendors.find((v) => v.slug === slug);
  }

  getFeaturedAtriumVendors(): readonly Vendor[] {
    return this.vendors.filter((v) => v.isFeaturedInAtrium);
  }

  getVendorsByCategory(categorySlug: CategorySlug): readonly Vendor[] {
    return this.vendors.filter((v) => v.categories.includes(categorySlug));
  }

  getProducts(): readonly Product[] {
    return this.products;
  }

  getProductById(id: string): Product | undefined {
    return this.products.find((p) => p.id === id);
  }

  getProductBySlug(slug: string): Product | undefined {
    return this.products.find((p) => p.slug === slug);
  }

  getProductsByVendor(vendorId: string): readonly Product[] {
    return this.products.filter((p) => p.vendorId === vendorId);
  }

  getFeatured3DProductsForVendor(vendor: Vendor): Product[] {
    const byId = new Map(this.products.map((p) => [p.id, p]));
    const featured: Product[] = [];
    for (const pid of vendor.featuredProductIds) {
      const found = byId.get(pid);
      if (found) {
        featured.push(found);
      }
    }
    if (featured.length > 0) {
      return featured.slice(0, 4);
    }
    return this.getProductsByVendor(vendor.id).slice(0, 4);
  }

  getProductsByCategory(categorySlug: CategorySlug): readonly Product[] {
    return this.products.filter((p) => p.categorySlug === categorySlug);
  }

  getFeaturedAtriumProducts(): readonly Product[] {
    return this.products.filter((p) => p.isFeaturedInAtrium);
  }

  getNewArrivals(limit = 8): readonly Product[] {
    return this.products.filter((p) => p.isNewArrival).slice(0, limit);
  }

  getRelatedProducts(product: Product, limit = 4): readonly Product[] {
    return this.products
      .filter(
        (p) =>
          p.id !== product.id &&
          (p.vendorId === product.vendorId || p.categorySlug === product.categorySlug),
      )
      .slice(0, limit);
  }

  getDefaultUser(): MockUser {
    return DEFAULT_MOCK_USER;
  }
}
