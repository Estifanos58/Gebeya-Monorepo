import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FocusTrapDirective } from '../directives/focus-trap';
import { Product } from '../models/marketplace';
import { CartStore } from '../services/cart-store';
import { CatalogRepository } from '../services/catalog';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';
import { TryOnStore } from '../services/tryon-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-wishlist-drawer',
  imports: [RouterLink, MatIconModule, FocusTrapDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (activity.wishlistDrawerOpen()) {
      <div
        class="fixed inset-0 z-50 flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label="Saved wishlist pieces"
      >
        <button
          type="button"
          class="fixed inset-0 bg-[#171513]/40 cursor-default"
          aria-label="Close wishlist backdrop"
          (click)="activity.closeWishlistDrawer()"
        ></button>

        <aside
          appFocusTrap
          class="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#171513]/12 bg-[#FAF8F5] shadow-xl"
        >
          <header
            class="flex items-center justify-between border-b border-[#171513]/10 px-6 py-4"
          >
            <div>
              <p class="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
                Saved Curation
              </p>
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                Wishlist ({{ activity.wishlistCount() }})
              </h2>
            </div>
            <button
              type="button"
              (click)="activity.closeWishlistDrawer()"
              class="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#524C44] hover:bg-[#171513]/8 cursor-pointer"
              aria-label="Close wishlist"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] !leading-[20px]">close</mat-icon>
            </button>
          </header>

          <div class="flex-1 overflow-y-auto p-6">
            @let saved = activity.wishlistProducts();
            @if (saved.length === 0) {
              <div class="flex h-full flex-col items-center justify-center text-center">
                <mat-icon class="!text-[40px] !w-[40px] !h-[40px] !leading-[40px] text-[#B08948]/70">
                  favorite_border
                </mat-icon>
                <p class="mt-3 font-display text-2xl text-[#171513]">Your wishlist is empty</p>
                <p class="mt-1.5 max-w-xs text-xs leading-relaxed text-[#686259]">
                  Save pieces while exploring the Grand Atrium or individual vendor showrooms to
                  revisit them anytime.
                </p>
                <a
                  routerLink="/stores"
                  (click)="activity.closeWishlistDrawer()"
                  class="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors"
                >
                  <span>Explore Houses</span>
                </a>
              </div>
            } @else {
              <div class="space-y-3">
                @for (item of saved; track item.id) {
                  <article
                    class="flex gap-3.5 rounded-2xl border border-[#171513]/10 bg-[#F4F1EC]/70 p-3"
                  >
                    <a
                      [routerLink]="['/products', item.slug]"
                      (click)="activity.closeWishlistDrawer()"
                      class="h-20 w-20 shrink-0 overflow-hidden rounded-xl"
                      [style.backgroundColor]="item.fallbackTone"
                    >
                      <img
                        [src]="item.imageUrl"
                        [alt]="item.name"
                        class="h-full w-full object-cover"
                        referrerpolicy="no-referrer"
                      />
                    </a>
                    <div class="flex min-w-0 flex-1 flex-col justify-between">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <p class="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A8277]">
                            {{ vendorName(item.vendorId) }}
                          </p>
                          <a
                            [routerLink]="['/products', item.slug]"
                            (click)="activity.closeWishlistDrawer()"
                            class="block truncate font-display text-lg leading-snug text-[#171513] hover:text-[#947034]"
                          >
                            {{ item.name }}
                          </a>
                        </div>
                        <button
                          type="button"
                          (click)="removeFromWishlist(item)"
                          class="rounded-lg p-1 text-[#8A8277] hover:bg-[#171513]/8 hover:text-[#171513] cursor-pointer"
                          aria-label="Remove from wishlist"
                        >
                          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
                            delete_outline
                          </mat-icon>
                        </button>
                      </div>

                      <div class="mt-2 flex items-center justify-between gap-2">
                        <span class="tabular-nums text-xs font-semibold text-[#171513]">
                          {{ prefs.formatPrice(item.price) }}
                        </span>
                        <button
                          type="button"
                          (click)="moveToBag(item)"
                          class="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#171513] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors cursor-pointer"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px] !leading-[13px]">
                            shopping_bag
                          </mat-icon>
                          <span>Add to Bag</span>
                        </button>
                      </div>
                    </div>
                  </article>
                }
              </div>
            }

            @if (tryOn.savedLooks().length > 0) {
              <div class="mt-6 border-t border-[#171513]/10 pt-5">
                <p class="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                  Saved Studio Looks ({{ tryOn.savedLooks().length }})
                </p>
                <div class="space-y-2">
                  @for (look of tryOn.savedLooks(); track look.id) {
                    <div class="flex items-center justify-between gap-2 rounded-xl border border-[#171513]/10 bg-[#F4F1EC]/70 px-3 py-2.5">
                      <div class="min-w-0">
                        <p class="truncate text-xs font-semibold text-[#171513]">{{ look.name }}</p>
                        <p class="text-[11px] text-[#686259]">Saved {{ look.savedAt }}</p>
                      </div>
                      <a
                        routerLink="/try-on"
                        (click)="openSavedLook(look.id)"
                        class="whitespace-nowrap shrink-0 rounded-lg bg-[#171513] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#B08948] transition-colors"
                      >
                        Open Look
                      </a>
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          <footer class="border-t border-[#171513]/10 bg-[#F4F1EC] px-6 py-3.5 text-[11px] text-[#686259]">
            Saved locally in your browser · Demonstration marketplace
          </footer>
        </aside>
      </div>
    }
  `,
})
export class WishlistDrawer {
  protected readonly activity = inject(UserActivityStore);
  protected readonly tryOn = inject(TryOnStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly catalog = inject(CatalogRepository);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);

  protected vendorName(vendorId: string): string {
    return this.catalog.getVendorById(vendorId)?.name ?? 'Gebeya House';
  }

  protected openSavedLook(lookId: string): void {
    this.tryOn.applySavedLook(lookId);
    this.activity.closeWishlistDrawer();
  }

  protected async removeFromWishlist(product: Product): Promise<void> {
    const res = await this.activity.removeFromWishlistAsync(product.id);
    if (res.ok) {
      this.showroom.showToast(`Removed ${product.name} from wishlist`);
    } else {
      this.showroom.showToast(res.error ?? 'Could not remove item from wishlist');
    }
  }

  protected async moveToBag(product: Product): Promise<void> {
    const variant = product.variants[0];
    if (!variant) return;
    const size = product.sizes[0] ?? 'Standard';
    const ok = await this.cart.addItemAsync(product.id, variant.id, size, 1);
    if (ok) {
      this.showroom.showToast(`Added ${product.name} to bag`);
    } else {
      this.showroom.showToast(this.cart.stockNotice() ?? `Could not add ${product.name} to bag`);
    }
  }

  protected onEscape(): void {
    if (this.activity.wishlistDrawerOpen()) {
      this.activity.closeWishlistDrawer();
    }
  }
}
