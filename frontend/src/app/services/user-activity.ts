import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
import { Product } from '../models/marketplace';
import { AuthStore } from './auth-store';
import { CatalogRepository } from './catalog';
import { ApiClientService } from './api-client.service';
import { ApiEnvelope } from '../models/api-contracts';

const WISHLIST_STORAGE_PREFIX = 'gebeya3d_wishlist_v1';
const RECENTLY_VIEWED_STORAGE_PREFIX = 'gebeya3d_recently_viewed_v1';
const MAX_RECENT_ITEMS = 10;

@Injectable({ providedIn: 'root' })
export class UserActivityStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly catalog = inject(CatalogRepository);
  private readonly auth = inject(AuthStore);
  private readonly apiClient = inject(ApiClientService);

  private activeScope = 'guest';

  readonly wishlistIds = signal<string[]>([]);
  readonly recentlyViewedIds = signal<string[]>([]);
  readonly wishlistDrawerOpen = signal<boolean>(false);

  readonly wishlistProducts = computed<Product[]>(() => {
    this.catalog.version();
    const list: Product[] = [];
    for (const id of this.wishlistIds()) {
      const p = this.catalog.getProductById(id);
      if (p && (!p.status || p.status === 'published')) list.push(p);
    }
    return list;
  });

  readonly wishlistCount = computed<number>(() => this.wishlistProducts().length);

  readonly recentlyViewedProducts = computed<Product[]>(() => {
    this.catalog.version();
    const list: Product[] = [];
    for (const id of this.recentlyViewedIds()) {
      const p = this.catalog.getProductById(id);
      if (p && (!p.status || p.status === 'published')) list.push(p);
    }
    return list;
  });

  constructor() {
    this.activeScope = this.auth.currentUser()?.id ?? 'guest';
    this.hydrate(this.activeScope);

    effect(() => {
      const nextScope = this.auth.currentUser()?.id ?? 'guest';
      if (nextScope === this.activeScope) return;
      untracked(() => this.handleScopeTransition(this.activeScope, nextScope));
    });

    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.syncFromBackend();
    }
  }

  async syncFromBackend(): Promise<void> {
    if (!this.apiClient.canUseRemoteApi || !this.apiClient.accessToken()) return;
    try {
      const [wishRes, recentRes] = await Promise.all([
        this.apiClient.get<ApiEnvelope<Product[]>>('/engagement/wishlist'),
        this.apiClient.get<ApiEnvelope<Product[]>>('/engagement/recently-viewed'),
      ]);
      if (Array.isArray(wishRes?.data)) {
        this.wishlistIds.set(wishRes.data.map((p) => p.id));
        this.persistList(
          this.scopedKey(WISHLIST_STORAGE_PREFIX, this.activeScope),
          this.wishlistIds(),
        );
      }
      if (Array.isArray(recentRes?.data)) {
        this.recentlyViewedIds.set(recentRes.data.map((p) => p.id));
        this.persistList(
          this.scopedKey(RECENTLY_VIEWED_STORAGE_PREFIX, this.activeScope),
          this.recentlyViewedIds(),
        );
      }
    } catch {
      // Retain local fallback
    }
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
    this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, this.activeScope), this.wishlistIds());
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      if (added) {
        void this.apiClient.post(`/engagement/wishlist/${encodeURIComponent(productId)}`, {}).catch(() => undefined);
      } else {
        void this.apiClient.delete(`/engagement/wishlist/${encodeURIComponent(productId)}`).catch(() => undefined);
      }
    }
    return added;
  }

  addToWishlist(productId: string): void {
    if (this.wishlistIds().includes(productId)) return;
    this.wishlistIds.update((ids) => [productId, ...ids]);
    this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, this.activeScope), this.wishlistIds());
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post(`/engagement/wishlist/${encodeURIComponent(productId)}`, {})
        .catch(() => undefined);
    }
  }

  removeFromWishlist(productId: string): void {
    this.wishlistIds.update((ids) => ids.filter((id) => id !== productId));
    this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, this.activeScope), this.wishlistIds());
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .delete(`/engagement/wishlist/${encodeURIComponent(productId)}`)
        .catch(() => undefined);
    }
  }

  clearWishlist(): void {
    this.wishlistIds.set([]);
    this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, this.activeScope), []);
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
    this.persistList(
      this.scopedKey(RECENTLY_VIEWED_STORAGE_PREFIX, this.activeScope),
      this.recentlyViewedIds(),
    );
    if (this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void this.apiClient
        .post(`/engagement/recently-viewed/${encodeURIComponent(productId)}`, {})
        .catch(() => undefined);
    }
  }

  clearRecentlyViewed(): void {
    this.recentlyViewedIds.set([]);
    this.persistList(this.scopedKey(RECENTLY_VIEWED_STORAGE_PREFIX, this.activeScope), []);
  }

  private handleScopeTransition(prevScope: string, nextScope: string): void {
    const guestWishlist = prevScope === 'guest' && nextScope !== 'guest' ? [...this.wishlistIds()] : [];
    const guestRecent =
      prevScope === 'guest' && nextScope !== 'guest' ? [...this.recentlyViewedIds()] : [];

    this.activeScope = nextScope;
    this.hydrate(nextScope);

    if (guestWishlist.length > 0) {
      const merged = Array.from(new Set([...guestWishlist, ...this.wishlistIds()]));
      this.wishlistIds.set(merged);
      this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, nextScope), merged);
      this.persistList(this.scopedKey(WISHLIST_STORAGE_PREFIX, 'guest'), []);
    }

    if (guestRecent.length > 0) {
      const mergedRecent = Array.from(new Set([...guestRecent, ...this.recentlyViewedIds()])).slice(
        0,
        MAX_RECENT_ITEMS,
      );
      this.recentlyViewedIds.set(mergedRecent);
      this.persistList(this.scopedKey(RECENTLY_VIEWED_STORAGE_PREFIX, nextScope), mergedRecent);
    }

    if (nextScope !== 'guest' && this.apiClient.canUseRemoteApi && this.apiClient.accessToken()) {
      void (async () => {
        for (const pid of guestWishlist) {
          await this.apiClient
            .post(`/engagement/wishlist/${encodeURIComponent(pid)}`, {})
            .catch(() => undefined);
        }
        for (const pid of guestRecent) {
          await this.apiClient
            .post(`/engagement/recently-viewed/${encodeURIComponent(pid)}`, {})
            .catch(() => undefined);
        }
        await this.syncFromBackend();
      })();
    }
  }

  private scopedKey(prefix: string, scope: string): string {
    return scope === 'guest' ? prefix : `${prefix}::${scope}`;
  }

  private hydrate(scope: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.wishlistIds.set(this.readList(this.scopedKey(WISHLIST_STORAGE_PREFIX, scope)));
    this.recentlyViewedIds.set(this.readList(this.scopedKey(RECENTLY_VIEWED_STORAGE_PREFIX, scope)));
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
