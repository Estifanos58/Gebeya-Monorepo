import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CartStore } from '../services/cart-store';
import { PreferencesService } from '../services/preferences';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-cart-drawer',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (showroom.cartOpen()) {
      <div
        class="fixed inset-0 z-50 flex justify-end bg-[#171513]/35"
      >
        <button
          type="button"
          (click)="showroom.closeCart()"
          class="flex-1 bg-transparent border-0 p-0 cursor-default"
          aria-label="Close shopping bag"
        ></button>
        <aside
          class="flex h-full w-full max-w-[430px] flex-col bg-[#FAF8F5] border-l border-[#171513]/12 shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping bag"
        >
          <!-- Header -->
          <div class="flex items-center justify-between border-b border-[#171513]/10 px-6 py-4">
            <div>
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                {{ prefs.t('shoppingBag') }}
              </h2>
              <p class="text-[11px] uppercase tracking-[0.16em] text-[#686259] tabular-nums">
                {{ cart.totalCount() }} · {{ cart.groupedByVendor().length }} {{ prefs.t('vendors') }}
              </p>
            </div>
            <button
              type="button"
              (click)="showroom.closeCart()"
              class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#171513]/12 text-[#171513] hover:bg-[#171513]/5 cursor-pointer"
              aria-label="Close shopping bag"
            >
              <mat-icon class="!text-[19px] !w-[19px] !h-[19px] !leading-[19px]">close</mat-icon>
            </button>
          </div>

          <!-- Body -->
          <div class="gebeya-scroll flex-1 overflow-y-auto px-6 py-5">
            @if (cart.stockNotice(); as notice) {
              <div
                role="status"
                class="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#B08948]/45 bg-[#FBF4E4] px-3 py-2 text-[11px] text-[#5C4319]"
              >
                <span>{{ notice }}</span>
                <button
                  type="button"
                  (click)="cart.clearStockNotice()"
                  class="rounded p-0.5 hover:bg-[#171513]/5 cursor-pointer"
                  aria-label="Dismiss stock notice"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">close</mat-icon>
                </button>
              </div>
            }
            @if (cart.groupedByVendor().length === 0) {
              <div class="flex h-full flex-col items-center justify-center text-center py-12">
                <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4F1EC] text-[#B08948]">
                  <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px]">shopping_bag</mat-icon>
                </div>
                <h3 class="mt-4 font-display text-2xl text-[#171513]">{{ prefs.t('emptyBagTitle') }}</h3>
                <p class="mt-1.5 max-w-xs text-xs leading-relaxed text-[#686259]">
                  Explore the Grand Atrium or enter any vendor showroom to add curated pieces to your multi-vendor bag.
                </p>
                <a
                  routerLink="/stores"
                  (click)="showroom.closeCart()"
                  class="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2F2B27]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                  <span>{{ prefs.t('browseVendors') }}</span>
                </a>
              </div>
            } @else {
              <div class="space-y-6">
                @for (group of cart.groupedByVendor(); track group.vendor.id) {
                  <section class="rounded-2xl border border-[#171513]/10 bg-[#F4F1EC]/65 p-4">
                    <div class="flex items-center justify-between border-b border-[#171513]/8 pb-2.5">
                      <a
                        [routerLink]="['/stores', group.vendor.slug]"
                        (click)="showroom.closeCart()"
                        class="flex items-center gap-2 min-w-0 hover:text-[#947034]"
                      >
                        <img
                          [src]="group.vendor.logoUrl"
                          [alt]="group.vendor.name"
                          referrerpolicy="no-referrer"
                          class="h-6 w-6 rounded-md shrink-0"
                        />
                        <span class="truncate text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]">
                          {{ group.vendor.name }}
                        </span>
                      </a>
                      <span class="tabular-nums text-xs font-medium text-[#686259]">
                        {{ prefs.formatPrice(group.vendorSubtotal) }}
                      </span>
                    </div>

                    <div class="mt-3 space-y-3">
                      @for (entry of group.items; track entry.key) {
                        <div class="flex gap-3">
                          <a
                            [routerLink]="['/products', entry.product.slug]"
                            (click)="showroom.closeCart()"
                            class="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#171513]/10 bg-[#E6E0D6]"
                          >
                            <img
                              [src]="entry.product.imageUrl"
                              [alt]="entry.product.name"
                              referrerpolicy="no-referrer"
                              class="h-full w-full object-cover"
                            />
                          </a>
                          <div class="min-w-0 flex-1">
                            <div class="flex items-start justify-between gap-2">
                              <a
                                [routerLink]="['/products', entry.product.slug]"
                                (click)="showroom.closeCart()"
                                class="truncate text-sm font-medium text-[#171513] hover:text-[#947034]"
                              >
                                {{ entry.product.name }}
                              </a>
                              <button
                                type="button"
                                (click)="cart.removeItem(entry.key)"
                                class="text-[#686259] hover:text-[#171513] cursor-pointer"
                                aria-label="Remove item"
                              >
                                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">delete_outline</mat-icon>
                              </button>
                            </div>
                            <p class="text-[11px] text-[#686259]">
                              {{ entry.variant.name }} · {{ entry.size }}
                            </p>
                            <div class="mt-2 flex items-center justify-between">
                              <div class="inline-flex items-center rounded-lg border border-[#171513]/12 bg-[#FAF8F5]">
                                <button
                                  type="button"
                                  (click)="cart.updateQuantity(entry.key, -1)"
                                  class="px-2 py-0.5 text-xs text-[#171513] hover:bg-[#171513]/5 cursor-pointer"
                                  aria-label="Decrease quantity"
                                >
                                  −
                                </button>
                                <span class="px-2 tabular-nums text-xs font-medium text-[#171513]">
                                  {{ entry.quantity }}
                                </span>
                                <button
                                  type="button"
                                  (click)="cart.updateQuantity(entry.key, 1)"
                                  [disabled]="entry.quantity >= (entry.maxAvailable ?? 10)"
                                  class="px-2 py-0.5 text-xs text-[#171513] hover:bg-[#171513]/5 disabled:opacity-35 cursor-pointer"
                                  aria-label="Increase quantity"
                                >
                                  +
                                </button>
                              </div>
                              <span class="tabular-nums text-xs font-semibold text-[#171513]">
                                {{ prefs.formatPrice(entry.lineTotal) }}
                              </span>
                            </div>
                          </div>
                        </div>
                      }
                    </div>
                  </section>
                }
              </div>
            }
          </div>

          <!-- Footer Summary & Route Actions -->
          @if (cart.totalCount() > 0) {
            <div class="border-t border-[#171513]/10 bg-[#F4F1EC] px-6 py-4 space-y-3">
              <div class="space-y-1.5 text-xs">
                <div class="flex justify-between text-[#686259]">
                  <span>{{ prefs.t('subtotal') }}</span>
                  <span class="tabular-nums font-medium text-[#171513]">
                    {{ prefs.formatPrice(cart.subtotal()) }}
                  </span>
                </div>
                <div class="flex justify-between text-[#686259]">
                  <span>{{ prefs.t('courierShipping') }}</span>
                  <span class="tabular-nums font-medium text-[#171513]">
                    {{ cart.shippingFee() === 0 ? prefs.t('complimentary') : prefs.formatPrice(cart.shippingFee()) }}
                  </span>
                </div>
                <div class="flex justify-between border-t border-[#171513]/10 pt-2 text-sm font-semibold text-[#171513]">
                  <span>{{ prefs.t('total') }}</span>
                  <span class="tabular-nums">{{ prefs.formatPrice(cart.grandTotal()) }}</span>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <a
                  routerLink="/cart"
                  (click)="showroom.closeCart()"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-[#171513] hover:border-[#171513] transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">shopping_cart</mat-icon>
                  <span>{{ prefs.t('fullCart') }}</span>
                </a>
                <a
                  routerLink="/checkout"
                  (click)="showroom.closeCart()"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#171513] px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">lock</mat-icon>
                  <span>{{ prefs.t('checkout') }}</span>
                </a>
              </div>
            </div>
          }
        </aside>
      </div>
    }
  `,
})
export class CartDrawer {
  protected readonly showroom = inject(ShowroomStore);
  protected readonly cart = inject(CartStore);
  protected readonly prefs = inject(PreferencesService);

  protected onEscape(): void {
    if (this.showroom.cartOpen()) {
      this.showroom.closeCart();
    }
  }
}
