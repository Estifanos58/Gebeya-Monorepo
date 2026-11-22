import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Product } from '../models/marketplace';
import { CatalogRepository } from './catalog';

const WISHLIST_STORAGE_KEY = 'gebeya3d_wishlist_v1';
const RECENTLY_VIEWED_STORAGE_KEY = 'gebeya3d_recently_viewed_v1';
const MAX_RECENT_ITEMS = 10;

@Injectable({ providedIn: 'root' })
export class UserActivityStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);

  readonly wishlistIds = signal<string[]>([]);
  readonly recentlyViewedIds = signal<string[]>([]);
  readonly wishlistDrawerOpen = signal<boolean>(false);

  readonly wishlistProducts = computed<Product[]>(() => {
    const list: Product[] = [];
    for (const id of this.wishlistIds()) {
      const p = this.catalog.getProductById(id);
      if (p) list.push(p);
    }
    return list;
  });

  readonly wishlistCount = computed<number>(() => this.wishlistProducts().length);

  readonly recentlyViewedProducts = computed<Product[]>(() => {
    const list: Product[] = [];
    for (const id of this.recentlyViewedIds()) {
      const p = this.catalog.getProductById(id);
      if (p) list.push(p);
    }
    return list;
  });

  constructor() {
    this.hydrate();
  }

  isWishlisted(productId: string): boolean {
    return this.wishlistIds().includes(productId);
  }

  toggleWishlist(productId: string): boolean {
    let added = false;
    this.wishlistIds.update((ids) => {
      if (ids.includes(productId)) {
        added = false;
        return ids.filter((id) => id !== productId);
      }
      added = true;
      return [productId, ...ids];
    });
    this.persistList(WISHLIST_STORAGE_KEY, this.wishlistIds());
    return added;
  }

  removeFromWishlist(productId: string): void {
    this.wishlistIds.update((ids) => ids.filter((id) => id !== productId));
    this.persistList(WISHLIST_STORAGE_KEY, this.wishlistIds());
  }

  clearWishlist(): void {
    this.wishlistIds.set([]);
    this.persistList(WISHLIST_STORAGE_KEY, []);
  }

  openWishlistDrawer(): void {
    this.wishlistDrawerOpen.set(true);
  }

  closeWishlistDrawer(): void {
    this.wishlistDrawerOpen.set(false);
  }

  toggleWishlistDrawer(): void {
    this.wishlistDrawerOpen.update((v) => !v);
  }

  recordViewed(productId: string): void {
    if (!this.catalog.getProductById(productId)) return;
    this.recentlyViewedIds.update((ids) => {
      const filtered = ids.filter((id) => id !== productId);
      return [productId, ...filtered].slice(0, MAX_RECENT_ITEMS);
    });
    this.persistList(RECENTLY_VIEWED_STORAGE_KEY, this.recentlyViewedIds());
  }

  clearRecentlyViewed(): void {
    this.recentlyViewedIds.set([]);
    this.persistList(RECENTLY_VIEWED_STORAGE_KEY, []);
  }

  private hydrate(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.wishlistIds.set(this.readList(WISHLIST_STORAGE_KEY));
    this.recentlyViewedIds.set(this.readList(RECENTLY_VIEWED_STORAGE_KEY));
  }

  private readList(key: string): string[] {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      return [];
    }
  }

  private persistList(key: string, ids: string[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      // Ignore storage quota errors
    }
  }
}
