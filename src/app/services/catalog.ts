import { Injectable } from '@angular/core';
import {
  DEFAULT_MOCK_USER,
  MOCK_PRODUCTS,
  MOCK_VENDORS,
  SHOWROOM_ZONES,
} from '../data/mock-catalog';
import {
  MockUser,
  Product,
  ProductCategory,
  ShowroomZone,
  Vendor,
  ZoneId,
} from '../models/marketplace';

/**
 * Frontend repository layer designed for clean future swap to real HTTP APIs.
 * Currently serves curated local mock data with zero external dependencies.
 */
@Injectable({ providedIn: 'root' })
export class CatalogRepository {
  private readonly zones = SHOWROOM_ZONES;
  private readonly vendors = MOCK_VENDORS;
  private readonly products = MOCK_PRODUCTS;

  getZones(): readonly ShowroomZone[] {
    return this.zones;
  }

  getZoneById(id: ZoneId): ShowroomZone {
    return this.zones.find((z) => z.id === id) ?? this.zones[0];
  }

  getVendors(): readonly Vendor[] {
    return this.vendors;
  }

  getVendorById(id: string): Vendor {
    return this.vendors.find((v) => v.id === id) ?? this.vendors[0];
  }

  getProducts(): readonly Product[] {
    return this.products;
  }

  getProductById(id: string): Product | undefined {
    return this.products.find((p) => p.id === id);
  }

  getProductsByZone(zoneId: ZoneId): readonly Product[] {
    if (zoneId === 'atrium') {
      return this.products;
    }
    return this.products.filter((p) => p.zoneId === zoneId);
  }

  getCategories(): readonly ProductCategory[] {
    return ['Apparel', 'Leather Goods', 'Footwear', 'Fine Jewelry'];
  }

  getDefaultUser(): MockUser {
    return DEFAULT_MOCK_USER;
  }
}
