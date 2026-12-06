import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import {
  ORDER_STATUS_LABELS,
  OrderFulfillmentStatus,
  SavedAddress,
} from '../../models/platform';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { CartStore } from '../../services/cart-store';
import { PreferencesService } from '../../services/preferences';
import { SeoService } from '../../services/seo.service';
import { ShowroomStore } from '../../services/showroom-store';
import { UserActivityStore } from '../../services/user-activity';
import { VendorStudioStore } from '../../services/vendor-studio-store';

type AccountTab = 'profile' | 'orders' | 'wishlist' | 'addresses';

@Component({
  selector: 'app-customer-account',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main data-testid="customer-account-page" class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      @if (auth.currentUser(); as user) {
        <!-- Account Header -->
        <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
          <div class="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-8">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div class="flex items-center gap-4">
                <div
                  class="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#171513] font-display text-2xl font-medium text-[#E4C992]"
                >
                  {{ user.avatarInitials }}
                </div>
                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
                    {{ auth.isApprovedVendor() ? 'Approved Atelier Vendor · Member Account' : 'Gebeya Member Account' }}
                  </p>
                  <h1 class="mt-0.5 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
                    {{ user.name }}
                  </h1>
                  <p class="text-xs text-[#686259]">
                    {{ user.email }} · {{ user.phone }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                @if (auth.isAdmin()) {
                  <a
                    routerLink="/admin"
                    class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">admin_panel_settings</mat-icon>
                    <span>Admin Console</span>
                  </a>
                } @else if (auth.isDelivery()) {
                  <a
                    routerLink="/delivery"
                    class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">local_shipping</mat-icon>
                    <span>Delivery Portal</span>
                  </a>
                } @else if (auth.isApprovedVendor()) {
                  <a
                    routerLink="/vendor/dashboard"
                    class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">dashboard</mat-icon>
                    <span>Open Vendor Studio</span>
                  </a>
                } @else {
                  <a
                    routerLink="/vendor/onboarding"
                    class="inline-flex items-center gap-2 rounded-xl border border-[#B08948]/50 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#947034] hover:bg-[#171513] hover:text-[#FAF8F5] transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                    <span>{{ auth.hasPendingApplication() ? 'Check Vendor Application' : 'Sell on Gebeya' }}</span>
                  </a>
                }
                <button
                  type="button"
                  (click)="signOut()"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 px-3.5 py-2.5 text-xs font-medium text-[#686259] hover:text-[#8C2F2F] transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">logout</mat-icon>
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            <!-- Section Tabs -->
            <div class="mt-7 flex flex-wrap gap-1 border-t border-[#171513]/8 pt-4" role="tablist">
              @for (tab of tabs; track tab.id) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === tab.id"
                  [attr.data-testid]="'account-tab-' + tab.id"
                  (click)="activeTab.set(tab.id)"
                  class="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="activeTab() === tab.id"
                  [class.text-[#FAF8F5]]="activeTab() === tab.id"
                  [class.text-[#686259]]="activeTab() !== tab.id"
                  [class.hover:bg-[#F4F1EC]]="activeTab() !== tab.id"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">{{ tab.icon }}</mat-icon>
                  <span>{{ tab.label }}</span>
                  @if (tab.id === 'orders') {
                    <span class="tabular-nums opacity-75">({{ customerOrders().length }})</span>
                  } @else if (tab.id === 'wishlist') {
                    <span class="tabular-nums opacity-75">({{ activity.wishlistCount() }})</span>
                  } @else if (tab.id === 'addresses') {
                    <span class="tabular-nums opacity-75">({{ user.savedAddresses.length }})</span>
                  }
                </button>
              }
            </div>
          </div>
        </section>

        <!-- Tab Content -->
        <section class="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-8">
          <!-- PROFILE TAB -->
          @if (activeTab() === 'profile') {
            <div class="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <form
                [formGroup]="profileForm"
                (ngSubmit)="saveProfile()"
                data-testid="account-profile-form"
                class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-8 lg:col-span-7 space-y-5"
              >
                <div>
                  <h2 class="font-display text-2xl font-medium text-[#171513]">Personal Details</h2>
                  <p class="mt-1 text-xs text-[#686259]">
                    Updates apply to your account session and default checkout recipient.
                  </p>
                </div>

                @if (profileFeedback(); as feedback) {
                  <div class="rounded-xl border border-[#1F5E3B]/25 bg-[#1F5E3B]/8 px-4 py-2.5 text-xs text-[#194D30]">
                    {{ feedback }}
                  </div>
                }

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="prof-name" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      formControlName="name"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513]"
                    />
                  </div>
                  <div>
                    <label for="prof-phone" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                      Phone
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      formControlName="phone"
                      class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513]"
                    />
                  </div>
                </div>

                <div>
                  <label for="prof-email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Email Address (account identifier)
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    formControlName="email"
                    readonly
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/10 bg-[#EDE9E2] px-3.5 text-sm text-[#686259] cursor-not-allowed"
                  />
                </div>

                <button
                  type="submit"
                  data-testid="save-profile-btn"
                  [disabled]="profileForm.invalid"
                  class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">save</mat-icon>
                  <span>Save Changes</span>
                </button>
              </form>

              <aside class="space-y-5 lg:col-span-5">
                <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
                  <h3 class="font-display text-2xl font-medium text-[#171513]">Regional Preferences</h3>
                  <p class="mt-1 text-xs text-[#686259]">
                    Customize display currency and interface language across Gebeya.
                  </p>
                  <div class="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      (click)="prefs.toggleCurrency()"
                      class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-4 py-2.5 text-xs font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#B08948]">payments</mat-icon>
                      <span>Currency: {{ prefs.currency() }}</span>
                    </button>
                    <button
                      type="button"
                      (click)="prefs.toggleLocale()"
                      class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-4 py-2.5 text-xs font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#B08948]">translate</mat-icon>
                      <span>Language: {{ prefs.locale() === 'en' ? 'English' : 'አማርኛ' }}</span>
                    </button>
                  </div>
                </div>

                <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
                  <h3 class="font-display text-2xl font-medium text-[#171513]">Account Activity</h3>
                  <dl class="mt-4 grid grid-cols-3 gap-4 border-t border-[#171513]/8 pt-4">
                    <div>
                      <dt class="text-[11px] uppercase tracking-[0.12em] text-[#686259]">Orders</dt>
                      <dd class="mt-1 font-display text-2xl tabular-nums text-[#171513]">{{ customerOrders().length }}</dd>
                    </div>
                    <div>
                      <dt class="text-[11px] uppercase tracking-[0.12em] text-[#686259]">Wishlist</dt>
                      <dd class="mt-1 font-display text-2xl tabular-nums text-[#171513]">{{ activity.wishlistCount() }}</dd>
                    </div>
                    <div>
                      <dt class="text-[11px] uppercase tracking-[0.12em] text-[#686259]">Addresses</dt>
                      <dd class="mt-1 font-display text-2xl tabular-nums text-[#171513]">{{ user.savedAddresses.length }}</dd>
                    </div>
                  </dl>
                </div>

                <!-- Security: Change Password -->
                <form
                  [formGroup]="passwordForm"
                  (ngSubmit)="submitPasswordChange()"
                  data-testid="account-password-form"
                  class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 space-y-4"
                >
                  <div>
                    <h3 class="font-display text-2xl font-medium text-[#171513]">Account Security</h3>
                    <p class="mt-1 text-xs text-[#686259]">
                      Update your local session password.
                    </p>
                  </div>

                  @if (passwordError(); as err) {
                    <div role="alert" class="rounded-xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-3.5 py-2 text-xs text-[#722323]">
                      {{ err }}
                    </div>
                  }
                  @if (passwordFeedback(); as okMsg) {
                    <div role="status" class="rounded-xl border border-[#1F5E3B]/25 bg-[#1F5E3B]/8 px-3.5 py-2 text-xs text-[#194D30]">
                      {{ okMsg }}
                    </div>
                  }

                  <div>
                    <label for="cur-pwd" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      Current Password
                    </label>
                    <input
                      id="cur-pwd"
                      type="password"
                      formControlName="currentPassword"
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label for="new-pwd" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      New Password (min 8 chars)
                    </label>
                    <input
                      id="new-pwd"
                      type="password"
                      formControlName="newPassword"
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    [disabled]="passwordForm.invalid"
                    class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">lock_reset</mat-icon>
                    <span>Update Password</span>
                  </button>
                </form>

                @if (user.isEmailVerified === false) {
                  <form
                    [formGroup]="otpForm"
                    (ngSubmit)="submitVerifyOtp()"
                    data-testid="account-otp-form"
                    class="rounded-3xl border border-[#B08948]/30 bg-[#FAF8F5] p-6 space-y-3"
                  >
                    <div>
                      <h3 class="font-display text-xl font-medium text-[#171513]">Verify Email</h3>
                      <p class="mt-1 text-xs text-[#686259]">
                        Enter the 6-digit verification OTP sent to {{ user.email }}.
                      </p>
                    </div>
                    @if (otpError(); as err) {
                      <div role="alert" class="rounded-xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-3 py-2 text-xs text-[#722323]">
                        {{ err }}
                      </div>
                    }
                    @if (otpFeedback(); as okMsg) {
                      <div role="status" class="rounded-xl border border-[#1F5E3B]/25 bg-[#1F5E3B]/8 px-3 py-2 text-xs text-[#194D30]">
                        {{ okMsg }}
                      </div>
                    }
                    <div class="flex gap-2">
                      <input
                        type="text"
                        inputmode="numeric"
                        maxlength="6"
                        formControlName="otp"
                        placeholder="6-digit OTP"
                        class="h-10 flex-1 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm font-mono"
                      />
                      <button
                        type="submit"
                        [disabled]="otpForm.invalid"
                        class="rounded-xl bg-[#171513] px-4 text-xs font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] disabled:opacity-45 cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                    <button
                      type="button"
                      (click)="resendOtp()"
                      class="text-[11px] font-semibold text-[#947034] hover:text-[#171513] cursor-pointer"
                    >
                      Resend verification code
                    </button>
                  </form>
                }
              </aside>
            </div>
          }

          <!-- ORDER HISTORY TAB -->
          @if (activeTab() === 'orders') {
            <div class="space-y-5" data-testid="account-orders-section">
              @if (customerOrders().length === 0) {
                <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
                  <h2 class="font-display text-3xl text-[#171513]">No orders placed yet</h2>
                  <p class="mt-2 text-sm text-[#686259]">
                    Orders you submit at checkout appear here with live vendor fulfillment status.
                  </p>
                  <a
                    routerLink="/stores"
                    class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                    <span>Explore Marketplace</span>
                  </a>
                </div>
              } @else {
                @for (entry of customerOrders(); track entry.order.orderNumber) {
                  <article
                    [attr.data-testid]="'customer-order-' + entry.order.orderNumber"
                    class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6"
                  >
                    <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[#171513]/10 pb-4">
                      <div>
                        <p class="text-xs font-semibold uppercase tracking-[0.16em] text-[#947034] tabular-nums">
                          Order {{ entry.order.orderNumber }} · {{ entry.order.placedAt }}
                        </p>
                        <p class="mt-1 text-xs text-[#686259]">
                          Delivering to {{ entry.order.address }}, {{ entry.order.city }}
                        </p>
                      </div>
                      <div class="text-right">
                        <p class="text-[11px] uppercase tracking-[0.14em] text-[#686259]">Order Total</p>
                        <p class="mt-0.5 font-display text-2xl font-medium tabular-nums text-[#171513]">
                          {{ prefs.formatPrice(entry.order.total) }}
                        </p>
                        @if (entry.order.paymentStatus) {
                          <p
                            class="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em]"
                            [class.text-[#1F5E3B]]="entry.order.paymentStatus === 'paid'"
                            [class.text-[#8C2F2F]]="entry.order.paymentStatus === 'failed'"
                            [class.text-[#947034]]="entry.order.paymentStatus === 'pending'"
                          >
                            Payment: {{ entry.order.paymentStatus }}
                          </p>
                        }
                        @if (!entry.order.isSimulated && (entry.order.paymentStatus === 'pending' || entry.order.paymentStatus === 'failed')) {
                          <button
                            type="button"
                            (click)="retryOrderPayment(entry.order.uuid ?? entry.order.orderNumber)"
                            class="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                          >
                            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px] text-[#E4C992]">payments</mat-icon>
                            <span>{{ entry.order.paymentStatus === 'failed' ? 'Retry Payment' : 'Complete Payment' }}</span>
                          </button>
                        }
                      </div>
                    </div>

                    <div class="mt-5 space-y-4">
                      @for (slice of entry.slices; track slice.sliceId) {
                        <div class="rounded-2xl border border-[#171513]/8 bg-[#F4F1EC]/70 p-4">
                          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#171513]/8">
                            <div class="flex flex-wrap items-center gap-2 text-xs">
                              <span class="font-semibold text-[#171513]">{{ slice.vendorName }}</span>
                              <span class="text-[#686259]" aria-hidden="true">·</span>
                              <span
                                [attr.data-testid]="'order-status-' + slice.sliceId"
                                class="font-semibold"
                                [class.text-[#1F5E3B]]="slice.status === 'delivered' || slice.status === 'shipped'"
                                [class.text-[#947034]]="slice.status === 'pending' || slice.status === 'confirmed' || slice.status === 'packed'"
                                [class.text-[#8C2F2F]]="slice.status === 'cancelled'"
                              >
                                {{ statusLabel(slice.status) }}
                              </span>
                              @if (slice.trackingNumber) {
                                <span class="text-[#686259]" aria-hidden="true">·</span>
                                <span class="font-mono text-[11px] text-[#524C44]">
                                  Tracking {{ slice.trackingNumber }}
                                </span>
                              }
                            </div>
                            <span class="text-xs font-semibold tabular-nums text-[#171513]">
                              {{ prefs.formatPrice(slice.subtotal) }}
                            </span>
                          </div>

                          <div class="mt-3 space-y-2.5">
                            @for (item of slice.items; track item.productId + item.variantId + item.size) {
                              <div class="flex items-center justify-between gap-3">
                                <div class="flex items-center gap-3 min-w-0">
                                  <img
                                    [src]="item.imageUrl"
                                    [alt]="item.productName"
                                    referrerpolicy="no-referrer"
                                    class="h-12 w-12 rounded-xl object-cover border border-[#171513]/10 shrink-0"
                                  />
                                  <div class="min-w-0">
                                    <a
                                      [routerLink]="['/products', item.productSlug]"
                                      class="truncate block text-sm font-medium text-[#171513] hover:text-[#947034]"
                                    >
                                      {{ item.productName }}
                                    </a>
                                    <p class="text-xs text-[#686259]">
                                      {{ item.variantName }} · Size {{ item.size }} · Qty {{ item.quantity }}
                                    </p>
                                  </div>
                                </div>
                                <span class="text-xs font-medium tabular-nums text-[#171513] shrink-0">
                                  {{ prefs.formatPrice(item.lineTotal) }}
                                </span>
                              </div>
                            }
                          </div>
                        </div>
                      }
                    </div>
                  </article>
                }
              }
            </div>
          }

          <!-- WISHLIST TAB -->
          @if (activeTab() === 'wishlist') {
            <div data-testid="account-wishlist-section">
              @if (activity.wishlistProducts().length === 0) {
                <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
                  <h2 class="font-display text-3xl text-[#171513]">Your wishlist is empty</h2>
                  <p class="mt-2 text-sm text-[#686259]">
                    Save pieces from any vendor gallery or 3D showroom to revisit them here.
                  </p>
                  <a
                    routerLink="/categories/fashion"
                    class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">explore</mat-icon>
                    <span>Browse Collections</span>
                  </a>
                </div>
              } @else {
                <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  @for (item of activity.wishlistProducts(); track item.id) {
                    <article class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
                      <a [routerLink]="['/products', item.slug]" class="block aspect-[4/3] overflow-hidden bg-[#EFEAE2]">
                        <img
                          [src]="item.imageUrl"
                          [alt]="item.name"
                          referrerpolicy="no-referrer"
                          class="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                      </a>
                      <div class="p-5">
                        <h3 class="font-display text-2xl font-medium text-[#171513]">{{ item.name }}</h3>
                        <p class="mt-1 text-sm font-semibold tabular-nums text-[#171513]">
                          {{ prefs.formatPrice(item.price) }}
                        </p>
                        <div class="mt-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            (click)="quickAddToBag(item.id, item.variants[0].id, item.sizes[0] || 'Standard')"
                            class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#171513] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">shopping_bag</mat-icon>
                            <span>Add to Bag</span>
                          </button>
                          <a
                            [routerLink]="['/try-on', item.slug]"
                            class="inline-flex items-center justify-center gap-1 rounded-xl border border-[#171513]/15 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#171513] hover:border-[#B08948]"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#B08948]">view_in_ar</mat-icon>
                            <span>3D</span>
                          </a>
                          <button
                            type="button"
                            (click)="removeFromWishlist(item.id, item.name)"
                            aria-label="Remove from wishlist"
                            class="inline-flex items-center justify-center rounded-xl border border-[#171513]/15 px-2.5 py-2 text-[#686259] hover:text-[#8C2F2F] cursor-pointer"
                          >
                            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>
                    </article>
                  }
                </div>
              }
            </div>
          }

          <!-- SAVED ADDRESSES TAB -->
          @if (activeTab() === 'addresses') {
            <div class="grid grid-cols-1 gap-8 lg:grid-cols-12" data-testid="account-addresses-section">
              <div class="space-y-4 lg:col-span-7">
                @if (user.savedAddresses.length === 0) {
                  <div class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-10 text-center">
                    <p class="font-display text-2xl text-[#171513]">No saved addresses yet</p>
                    <p class="mt-1 text-xs text-[#686259]">
                      Add a delivery address to auto-fill Checkout in one click.
                    </p>
                  </div>
                } @else {
                  @for (addr of user.savedAddresses; track addr.id) {
                    <article
                      [attr.data-testid]="'saved-address-' + addr.id"
                      class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5"
                    >
                      <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div class="flex items-center gap-2 text-xs">
                            <span class="font-semibold uppercase tracking-[0.14em] text-[#171513]">{{ addr.label }}</span>
                            @if (addr.isDefault) {
                              <span class="text-[#947034]" aria-hidden="true">·</span>
                              <span class="font-semibold uppercase tracking-[0.12em] text-[#947034]">Default</span>
                            }
                          </div>
                          <p class="mt-1.5 text-sm font-medium text-[#171513]">{{ addr.recipient }}</p>
                          <p class="mt-0.5 text-xs text-[#686259]">
                            {{ addr.streetAddress }}, {{ addr.subCity }}, {{ addr.city }}
                            @if (addr.postalCode) {
                              · {{ addr.postalCode }}
                            }
                          </p>
                          <p class="mt-0.5 text-xs text-[#686259]">{{ addr.phone }}</p>
                        </div>
                        <div class="flex items-center gap-2">
                          @if (!addr.isDefault) {
                            <button
                              type="button"
                              (click)="setDefaultAddress(addr.id)"
                              class="rounded-lg border border-[#171513]/15 px-3 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                            >
                              Set Default
                            </button>
                          }
                          <button
                            type="button"
                            (click)="editAddress(addr)"
                            class="rounded-lg border border-[#171513]/15 px-3 py-1.5 text-[11px] font-medium text-[#524C44] hover:text-[#171513] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            (click)="deleteAddress(addr.id)"
                            class="rounded-lg border border-[#171513]/15 px-2.5 py-1.5 text-[#686259] hover:text-[#8C2F2F] cursor-pointer"
                            aria-label="Delete address"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>
                    </article>
                  }
                }
              </div>

              <!-- Add / Edit Address Form -->
              <form
                [formGroup]="addressForm"
                (ngSubmit)="submitAddress()"
                data-testid="address-form"
                class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 lg:col-span-5 space-y-4 self-start"
              >
                <div class="flex items-center justify-between">
                  <h2 class="font-display text-2xl font-medium text-[#171513]">
                    {{ editingAddressId() ? 'Edit Address' : 'Add Delivery Address' }}
                  </h2>
                  @if (editingAddressId()) {
                    <button
                      type="button"
                      (click)="cancelAddressEdit()"
                      class="text-xs font-medium text-[#686259] hover:text-[#171513] cursor-pointer"
                    >
                      Cancel
                    </button>
                  }
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label for="addr-label" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      Label
                    </label>
                    <input
                      id="addr-label"
                      type="text"
                      formControlName="label"
                      placeholder="Home, Office..."
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label for="addr-phone" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      Phone
                    </label>
                    <input
                      id="addr-phone"
                      type="tel"
                      formControlName="phone"
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label for="addr-recipient" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                    Recipient Full Name
                  </label>
                  <input
                    id="addr-recipient"
                    type="text"
                    formControlName="recipient"
                    class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                  />
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label for="addr-city" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      City
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      formControlName="city"
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label for="addr-subcity" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                      Sub-City / District
                    </label>
                    <input
                      id="addr-subcity"
                      type="text"
                      formControlName="subCity"
                      class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label for="addr-street" class="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#686259]">
                    Street Address
                  </label>
                  <input
                    id="addr-street"
                    type="text"
                    formControlName="streetAddress"
                    class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-sm"
                  />
                </div>

                <label class="flex items-center gap-2 text-xs text-[#524C44] cursor-pointer">
                  <input type="checkbox" formControlName="isDefault" class="h-4 w-4 accent-[#171513]" />
                  <span>Set as default checkout shipping address</span>
                </label>

                <button
                  type="submit"
                  data-testid="save-address-btn"
                  [disabled]="addressForm.invalid"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] disabled:opacity-45 cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">add_location_alt</mat-icon>
                  <span>{{ editingAddressId() ? 'Update Address' : 'Save Address' }}</span>
                </button>
              </form>
            </div>
          }
        </section>
      }
    </main>
  `,
})
export class CustomerAccountPage {
  protected readonly auth = inject(AuthStore);
  private readonly seo = inject(SeoService);
  protected readonly prefs = inject(PreferencesService);
  protected readonly activity = inject(UserActivityStore);
  private readonly cart = inject(CartStore);
  private readonly showroom = inject(ShowroomStore);
  private readonly studio = inject(VendorStudioStore);
  private readonly router = inject(Router);

  protected readonly tabs: readonly { id: AccountTab; label: string; icon: string }[] = [
    { id: 'profile', label: 'Profile', icon: 'person_outline' },
    { id: 'orders', label: 'Orders', icon: 'receipt_long' },
    { id: 'wishlist', label: 'Wishlist', icon: 'favorite_border' },
    { id: 'addresses', label: 'Addresses', icon: 'location_on' },
  ];

  protected readonly activeTab = signal<AccountTab>('profile');
  protected readonly profileFeedback = signal<string | null>(null);
  protected readonly passwordFeedback = signal<string | null>(null);
  protected readonly passwordError = signal<string | null>(null);
  protected readonly editingAddressId = signal<string | null>(null);

  protected readonly customerOrders = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    return this.studio.getOrdersForCustomer(user.id, user.email);
  });

  protected readonly profileForm = new FormGroup({
    name: new FormControl<string>(this.auth.currentUser()?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    email: new FormControl<string>(this.auth.currentUser()?.email ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    phone: new FormControl<string>(this.auth.currentUser()?.phone ?? '', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  protected readonly passwordForm = new FormGroup({
    currentPassword: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    newPassword: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });

  protected readonly otpForm = new FormGroup({
    otp: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{6}$/)],
    }),
  });
  protected readonly otpFeedback = signal<string | null>(null);
  protected readonly otpError = signal<string | null>(null);

  protected readonly addressForm = new FormGroup({
    label: new FormControl<string>('Home', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    recipient: new FormControl<string>(this.auth.currentUser()?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    phone: new FormControl<string>(this.auth.currentUser()?.phone ?? '', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    city: new FormControl<string>('Addis Ababa', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    subCity: new FormControl<string>('Bole', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    streetAddress: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    isDefault: new FormControl<boolean>(false, { nonNullable: true }),
  });

  constructor() {
    this.seo.setPageMetadata({
      title: 'My Account',
      description: 'Manage your Gebeya 3D customer profile, orders, wishlist, and delivery addresses.',
      canonicalPath: '/account',
      robots: 'noindex, nofollow',
    });
    effect(() => {
      const user = this.auth.currentUser();
      if (!user) return;
      void this.studio.syncCustomerOrdersFromBackend();
      if (!this.profileForm.dirty) {
        this.profileForm.patchValue({
          name: user.name,
          email: user.email,
          phone: user.phone,
        });
      }
      if (!this.editingAddressId() && !this.addressForm.dirty) {
        this.addressForm.patchValue({
          recipient: user.name,
          phone: user.phone,
        });
      }
    });
  }

  protected statusLabel(status: OrderFulfillmentStatus): string {
    return ORDER_STATUS_LABELS[status];
  }

  protected async saveProfile(): Promise<void> {
    if (this.profileForm.invalid) return;
    const raw = this.profileForm.getRawValue();
    const res = await this.auth.updateProfileAsync({ name: raw.name, phone: raw.phone });
    if (res.ok) {
      this.profileForm.markAsPristine();
      this.profileFeedback.set('Profile updated successfully.');
      this.showroom.notify('Account profile saved.');
    }
  }

  protected async submitVerifyOtp(): Promise<void> {
    if (this.otpForm.invalid) return;
    this.otpError.set(null);
    this.otpFeedback.set(null);
    const code = Number.parseInt(this.otpForm.controls.otp.value, 10);
    const res = await this.auth.verifyEmailOtpAsync(code);
    if (!res.ok) {
      this.otpError.set(res.error ?? 'Could not verify OTP.');
      return;
    }
    this.otpForm.reset();
    this.otpFeedback.set('Email verified.');
    this.showroom.notify('Email verified.');
  }

  protected async submitPasswordChange(): Promise<void> {
    if (this.passwordForm.invalid) return;
    this.passwordError.set(null);
    this.passwordFeedback.set(null);
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    const res = await this.auth.changePasswordAsync(currentPassword, newPassword);
    if (!res.ok) {
      this.passwordError.set(res.error ?? 'Could not update password.');
      return;
    }
    this.passwordForm.reset();
    this.passwordFeedback.set('Password updated for your account.');
    this.showroom.notify('Password updated.');
  }

  protected editAddress(addr: SavedAddress): void {
    this.editingAddressId.set(addr.id);
    this.addressForm.setValue({
      label: addr.label,
      recipient: addr.recipient,
      phone: addr.phone,
      city: addr.city,
      subCity: addr.subCity,
      streetAddress: addr.streetAddress,
      isDefault: addr.isDefault,
    });
  }

  protected cancelAddressEdit(): void {
    this.editingAddressId.set(null);
    this.addressForm.reset({
      label: 'Home',
      recipient: this.auth.currentUser()?.name ?? '',
      phone: this.auth.currentUser()?.phone ?? '',
      city: 'Addis Ababa',
      subCity: 'Bole',
      streetAddress: '',
      isDefault: false,
    });
  }

  protected async resendOtp(): Promise<void> {
    this.otpError.set(null);
    this.otpFeedback.set(null);
    const res = await this.auth.resendVerificationOtpAsync();
    if (!res.ok) {
      this.otpError.set(res.error ?? 'Could not resend verification code.');
      return;
    }
    this.otpFeedback.set(res.message ?? 'Verification code sent.');
    this.showroom.notify('Verification code sent.');
  }

  protected async submitAddress(): Promise<void> {
    if (this.addressForm.invalid) return;
    const raw = this.addressForm.getRawValue();
    try {
      const saved = await this.auth.saveAddressAsync({
        id: this.editingAddressId() ?? undefined,
        ...raw,
      });
      if (!saved) {
        this.showroom.notify('Could not save delivery address.');
        return;
      }
      this.showroom.notify(this.editingAddressId() ? 'Address updated.' : 'Delivery address saved.');
      this.cancelAddressEdit();
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async setDefaultAddress(addressId: string): Promise<void> {
    try {
      await this.auth.setDefaultAddressAsync(addressId);
      this.showroom.notify('Default delivery address updated.');
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async deleteAddress(addressId: string): Promise<void> {
    try {
      await this.auth.deleteAddressAsync(addressId);
      this.showroom.notify('Delivery address removed.');
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected async removeFromWishlist(productId: string, productName: string): Promise<void> {
    const res = await this.activity.removeFromWishlistAsync(productId);
    if (res.ok) {
      this.showroom.notify(`Removed ${productName} from wishlist.`);
    } else {
      this.showroom.notify(res.error ?? `Could not remove ${productName} from wishlist.`);
    }
  }

  protected async quickAddToBag(productId: string, variantId: string, size: string): Promise<void> {
    const added = await this.cart.addItemAsync(productId, variantId, size, 1);
    if (added) {
      this.showroom.notify('Added wishlist piece to your shopping bag.');
    } else if (this.cart.stockNotice()) {
      this.showroom.notify(this.cart.stockNotice()!);
    }
  }

  protected async retryOrderPayment(orderKey: string): Promise<void> {
    const res = await this.cart.retryOrderPayment(orderKey);
    if (res.error) {
      this.showroom.notify(res.error);
      return;
    }
    if (res.paymentUrl && typeof window !== 'undefined') {
      window.location.href = res.paymentUrl;
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOutAsync();
    this.showroom.notify('Signed out.');
    void this.router.navigate(['/']);
  }
}
