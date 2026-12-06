import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CartStore } from '../services/cart-store';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';
import { ShowroomStore } from '../services/showroom-store';
import { UserActivityStore } from '../services/user-activity';

@Component({
  selector: 'app-cart-page',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              {{ prefs.t('multiVendorBag') }}
            </p>
            <h1 class="mt-1 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
              {{ prefs.t('shoppingCart') }}
            </h1>
          </div>
          <a
            routerLink="/stores"
            class="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#686259] hover:text-[#171513]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">arrow_back</mat-icon>
            <span>{{ prefs.t('continueExploringVendors') }}</span>
          </a>
        </div>

        @if (cart.stockNotice(); as notice) {
          <div
            role="status"
            class="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#B08948]/45 bg-[#FBF4E4] px-4 py-3 text-xs text-[#5C4319]"
          >
            <span>{{ notice }}</span>
            <button
              type="button"
              (click)="cart.clearStockNotice()"
              class="rounded-lg p-1 hover:bg-[#171513]/5 cursor-pointer"
              aria-label="Dismiss stock notice"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">close</mat-icon>
            </button>
          </div>
        }

        @if (cart.groupedByVendor().length === 0) {
          <div class="mt-10 rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
            <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F4F1EC] text-[#B08948]">
              <mat-icon class="!text-[32px] !w-[32px] !h-[32px] !leading-[32px]">shopping_bag</mat-icon>
            </div>
            <h2 class="mt-4 font-display text-3xl text-[#171513]">{{ prefs.t('emptyCartTitle') }}</h2>
            <p class="mx-auto mt-2 max-w-md text-sm text-[#686259]">
              Add works from any independent house across the Grand Atrium or individual 3D vendor showrooms. Your selections persist automatically across houses.
            </p>
            <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a
                routerLink="/"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">account_balance</mat-icon>
                <span>{{ prefs.t('grandAtrium') }}</span>
              </a>
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#171513]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>{{ prefs.t('vendorDirectory') }}</span>
              </a>
            </div>
          </div>
        } @else {
          <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <!-- Left: Vendor-Grouped Cart Items -->
            <div class="space-y-6 lg:col-span-8">
              @for (group of cart.groupedByVendor(); track group.vendor.id) {
                <section class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
                  <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#171513]/10 bg-[#F4F1EC]/70 px-5 py-3.5">
                    <div class="flex items-center gap-3">
                      <img
                        [src]="group.vendor.logoUrl"
                        [alt]="group.vendor.name"
                        referrerpolicy="no-referrer"
                        class="h-8 w-8 rounded-lg border border-[#171513]/10"
                      />
                      <div>
                        <a
                          [routerLink]="['/stores', group.vendor.slug]"
                          class="text-xs font-semibold uppercase tracking-[0.14em] text-[#171513] hover:text-[#947034]"
                        >
                          {{ group.vendor.name }}
                        </a>
                        <p class="text-[11px] text-[#686259]">{{ group.vendor.origin }}</p>
                      </div>
                    </div>

                    <div class="flex items-center gap-3">
                      @if (group.vendor.showroomEnabled) {
                        <a
                          [routerLink]="['/stores', group.vendor.slug, 'showroom']"
                          class="inline-flex items-center gap-1 text-[11px] font-medium text-[#947034] hover:underline"
                        >
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">view_in_ar</mat-icon>
                          <span>3D Showroom</span>
                        </a>
                      }
                      <span class="tabular-nums text-xs font-semibold text-[#171513]">
                        {{ prefs.t('subtotal') }}: {{ prefs.formatPrice(group.vendorSubtotal) }}
                      </span>
                    </div>
                  </div>

                  <div class="divide-y divide-[#171513]/8 px-5">
                    @for (entry of group.items; track entry.key) {
                      <div class="flex flex-col gap-4 py-5 sm:flex-row sm:items-center">
                        <a
                          [routerLink]="['/products', entry.product.slug]"
                          class="h-24 w-28 shrink-0 overflow-hidden rounded-xl border border-[#171513]/10 bg-[#EAE4DA]"
                        >
                          <img
                            [src]="entry.product.imageUrl"
                            [alt]="entry.product.name"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        </a>

                        <div class="min-w-0 flex-1">
                          <a
                            [routerLink]="['/products', entry.product.slug]"
                            class="font-display text-xl font-medium text-[#171513] hover:text-[#947034]"
                          >
                            {{ entry.product.name }}
                          </a>
                          <p class="mt-0.5 text-xs text-[#686259]">
                            {{ entry.variant.name }} · {{ entry.size }}
                          </p>
                          <p class="mt-1 tabular-nums text-xs text-[#686259]">
                            {{ prefs.formatPrice(entry.unitPrice) }}
                            @if (entry.maxAvailable !== undefined) {
                              · {{ entry.maxAvailable }} {{ prefs.t('availableUnits') }}
                            }
                          </p>
                        </div>

                        <div class="flex items-center justify-between gap-4 sm:justify-end">
                          <div class="inline-flex items-center rounded-xl border border-[#171513]/15 bg-[#F4F1EC]">
                            <button
                              type="button"
                              (click)="cart.updateQuantity(entry.key, -1)"
                              class="flex h-9 w-9 items-center justify-center text-[#171513] hover:bg-[#171513]/5 rounded-l-xl cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">remove</mat-icon>
                            </button>
                            <span class="w-8 text-center tabular-nums text-xs font-semibold text-[#171513]">
                              {{ entry.quantity }}
                            </span>
                            <button
                              type="button"
                              (click)="cart.updateQuantity(entry.key, 1)"
                              [disabled]="entry.quantity >= (entry.maxAvailable ?? 10)"
                              class="flex h-9 w-9 items-center justify-center text-[#171513] hover:bg-[#171513]/5 disabled:opacity-35 rounded-r-xl cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">add</mat-icon>
                            </button>
                          </div>

                          <div class="w-24 text-right tabular-nums text-sm font-semibold text-[#171513]">
                            {{ prefs.formatPrice(entry.lineTotal) }}
                          </div>

                          <div class="flex items-center gap-1">
                            <button
                              type="button"
                              (click)="saveForLater(entry.key, entry.productId, entry.product.name)"
                              data-testid="cart-save-wishlist-btn"
                              class="rounded-lg p-1.5 text-[#686259] hover:bg-[#171513]/5 hover:text-[#B08948] cursor-pointer"
                              [title]="prefs.t('saveForLater')"
                              [attr.aria-label]="'Save ' + entry.product.name + ' to wishlist'"
                            >
                              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">favorite_border</mat-icon>
                            </button>

                            <button
                              type="button"
                              (click)="cart.removeItem(entry.key)"
                              class="rounded-lg p-1.5 text-[#686259] hover:bg-[#171513]/5 hover:text-[#171513] cursor-pointer"
                              aria-label="Remove item"
                            >
                              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px]">delete_outline</mat-icon>
                            </button>
                          </div>
                        </div>
                      </div>
                    }
                  </div>
                </section>
              }
            </div>

            <!-- Right: Order Summary -->
            <aside class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-7 lg:col-span-4 shadow-sm">
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                {{ prefs.t('orderSummary') }}
              </h2>
              <p class="mt-1 text-xs text-[#686259] tabular-nums">
                {{ cart.totalCount() }} · {{ cart.groupedByVendor().length }} {{ prefs.t('vendors') }}
              </p>

              <!-- Complimentary Shipping Progress -->
              <div class="mt-4 rounded-xl bg-[#F4F1EC] p-3.5 text-xs">
                @if (remainingForFreeShipping() === 0) {
                  <p class="font-medium text-[#1F5E3B]">
                    Your order qualifies for complimentary insured courier shipping.
                  </p>
                } @else {
                  <p class="text-[#524C44] tabular-nums">
                    Add <span class="font-semibold text-[#171513]">{{ prefs.formatPrice(remainingForFreeShipping()) }}</span> more for complimentary courier shipping.
                  </p>
                }
                <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E3DCD0]">
                  <div
                    class="h-full rounded-full bg-[#B08948] transition-[width] duration-300"
                    [style.width.%]="freeShippingProgressPct()"
                  ></div>
                </div>
              </div>

              @if (cart.hasStockIssues()) {
                <div
                  role="alert"
                  class="mt-4 rounded-xl border border-[#9A3412]/30 bg-[#9A3412]/8 p-3 text-xs text-[#9A3412]"
                >
                  One or more items exceed currently available stock. Adjust quantities or remove unavailable items to proceed.
                </div>
              }

              <div class="mt-5 space-y-2.5 border-t border-[#171513]/10 pt-4 text-sm">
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
                <div class="flex justify-between border-t border-[#171513]/10 pt-3 text-base font-semibold text-[#171513]">
                  <span>{{ prefs.t('estimatedTotal') }}</span>
                  <span class="tabular-nums">{{ prefs.formatPrice(cart.grandTotal()) }}</span>
                </div>
              </div>

              @if (cart.hasStockIssues()) {
                <button
                  type="button"
                  disabled
                  class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] opacity-45 cursor-not-allowed"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">lock</mat-icon>
                  <span>{{ prefs.t('proceedToCheckout') }}</span>
                </button>
              } @else {
                <a
                  routerLink="/checkout"
                  class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2F2B27] transition-colors"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">lock</mat-icon>
                  <span>{{ prefs.t('proceedToCheckout') }}</span>
                </a>
              }

              <button
                type="button"
                (click)="cart.clearCart()"
                class="mt-3 w-full rounded-xl border border-[#171513]/12 py-2.5 text-xs font-medium text-[#686259] hover:border-[#171513]/30 hover:text-[#171513] transition-colors cursor-pointer"
              >
                {{ prefs.t('clearShoppingBag') }}
              </button>
            </aside>
          </div>
        }
      </section>
    </main>
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  protected readonly prefs = inject(PreferencesService);
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Shopping Bag',
      description: 'Review your multi-vendor shopping bag on Gebeya 3D.',
      canonicalPath: '/cart',
      robots: 'noindex, nofollow',
    });
  }
  private readonly activity = inject(UserActivityStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly remainingForFreeShipping = computed(() =>
    Math.max(0, this.cart.complimentaryShippingThreshold - this.cart.subtotal()),
  );

  protected readonly freeShippingProgressPct = computed(() =>
    Math.min(
      100,
      Math.round((this.cart.subtotal() / Math.max(1, this.cart.complimentaryShippingThreshold)) * 100),
    ),
  );

  protected async saveForLater(key: string, productId: string, productName: string): Promise<void> {
    const wishRes = await this.activity.addToWishlistAsync(productId);
    if (!wishRes.ok) {
      this.showroom.showToast(wishRes.error ?? `Could not save ${productName} to wishlist.`);
      return;
    }
    const removed = await this.cart.removeItem(key);
    if (removed) {
      this.showroom.showToast(`Moved ${productName} to wishlist`);
    } else {
      this.showroom.showToast(
        this.cart.stockNotice() ?? `Could not remove ${productName} from bag.`,
      );
    }
  }
}
