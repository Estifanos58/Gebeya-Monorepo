import { ChangeDetectionStrategy, Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MockOrder } from '../models/marketplace';
import { SavedAddress } from '../models/platform';
import { extractHttpErrorMessage } from '../services/api-client.service';
import { AuthStore } from '../services/auth-store';
import { CartStore } from '../services/cart-store';
import { PreferencesService } from '../services/preferences';
import { SeoService } from '../services/seo.service';

@Component({
  selector: 'app-checkout-page',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              {{ prefs.t('simulatedCheckoutEyebrow') }}
            </p>
            <h1 class="mt-1 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
              {{ prefs.t('simulatedCheckoutTitle') }}
            </h1>
          </div>
          <a
            routerLink="/cart"
            class="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#686259] hover:text-[#171513]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">arrow_back</mat-icon>
            <span>{{ prefs.t('returnToCart') }}</span>
          </a>
        </div>

        @if (verifyingPayment()) {
          <div class="mx-auto mt-10 max-w-2xl rounded-3xl border border-[#B08948]/35 bg-[#FAF8F5] p-8 sm:p-10 text-center shadow-sm">
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Payment Verification
            </p>
            <h2 class="mt-2 font-display text-3xl font-medium text-[#171513]">
              Confirming your payment status...
            </h2>
            <p class="mt-2 text-xs text-[#686259]">
              Please wait while we verify your transaction and load your order receipt.
            </p>
          </div>
        } @else if (paymentVerifyError(); as pErr) {
          <div
            role="alert"
            class="mx-auto mt-10 max-w-2xl rounded-3xl border border-[#8C2F2F]/30 bg-[#FAF8F5] p-8 shadow-sm"
          >
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8C2F2F]">
              Payment Verification Issue
            </p>
            <p class="mt-2 text-sm text-[#722323]">{{ pErr }}</p>
            <div class="mt-5 flex flex-wrap gap-3">
              <a
                routerLink="/account"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5]"
              >
                <span>View Order History</span>
              </a>
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#171513]"
              >
                <span>Explore Vendors</span>
              </a>
            </div>
          </div>
        } @else if (confirmedOrder(); as receipt) {
          <!-- Confirmation / Payment Status Receipt -->
          <div
            class="mx-auto mt-10 max-w-2xl rounded-3xl border bg-[#FAF8F5] p-8 sm:p-10 shadow-sm"
            [class.border-[#8C2F2F]/40]="receipt.paymentStatus === 'failed'"
            [class.border-[#B08948]/40]="receipt.paymentStatus !== 'failed'"
          >
            <div
              class="flex h-14 w-14 items-center justify-center rounded-2xl"
              [class.bg-[#8C2F2F]]="receipt.paymentStatus === 'failed'"
              [class.text-[#FAF8F5]]="receipt.paymentStatus === 'failed'"
              [class.bg-[#171513]]="receipt.paymentStatus !== 'failed'"
              [class.text-[#E4C992]]="receipt.paymentStatus !== 'failed'"
            >
              <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px]">
                {{ receipt.paymentStatus === 'failed' ? 'error_outline' : receipt.paymentStatus === 'pending' ? 'schedule' : 'check_circle' }}
              </mat-icon>
            </div>
            <p
              class="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em]"
              [class.text-[#8C2F2F]]="receipt.paymentStatus === 'failed'"
              [class.text-[#B08948]]="receipt.paymentStatus !== 'failed'"
            >
              {{
                receipt.paymentStatus === 'failed'
                  ? 'Payment Failed'
                  : receipt.paymentStatus === 'pending'
                    ? 'Order Placed · Payment Pending'
                    : prefs.t('simulatedOrderConfirmed')
              }} · {{ receipt.orderNumber }}
            </p>
            <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
              @if (receipt.paymentStatus === 'failed') {
                Payment could not be completed, {{ receipt.recipient }}
              } @else {
                {{ prefs.t('thankYou') }}, {{ receipt.recipient }}
              }
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-[#524C44]">
              @if (receipt.paymentStatus === 'failed') {
                Your order {{ receipt.orderNumber }} is saved. Retry payment below without creating a duplicate order.
              } @else {
                {{ prefs.t('demoCheckoutNoticeBody') }}
              }
            </p>

            <dl class="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-[#F4F1EC] p-5 text-xs">
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('orderReference') }}</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">{{ receipt.orderNumber }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('placedAt') }}</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">{{ receipt.placedAt }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('deliveryDestination') }}</dt>
                <dd class="mt-1 font-medium text-[#171513]">{{ receipt.address }}, {{ receipt.city }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">{{ prefs.t('orderTotal') }}</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">
                  {{ prefs.formatPrice(receipt.total) }} ({{ receipt.itemCount }})
                </dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">Payment Status</dt>
                <dd class="mt-1 font-semibold uppercase text-[#171513]">
                  {{ receipt.paymentStatus }}
                </dd>
              </div>
              @if (receipt.contactInfo) {
                <div>
                  <dt class="uppercase tracking-[0.14em] text-[#686259]">Contact</dt>
                  <dd class="mt-1 font-medium text-[#171513]">{{ receipt.contactInfo }}</dd>
                </div>
              }
            </dl>

            @if (receipt.paymentStatus === 'pending' || receipt.paymentStatus === 'failed') {
              <div
                class="mt-5 rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                [class.border-[#8C2F2F]/35]="receipt.paymentStatus === 'failed'"
                [class.bg-[#8C2F2F]/6]="receipt.paymentStatus === 'failed'"
                [class.border-[#B08948]/40]="receipt.paymentStatus === 'pending'"
                [class.bg-[#F4F1EC]]="receipt.paymentStatus === 'pending'"
              >
                <p class="text-xs text-[#524C44]">
                  @if (receipt.paymentStatus === 'failed') {
                    The previous payment attempt failed. Start a fresh payment session for this order.
                  } @else if (receipt.paymentUrl) {
                    Complete your payment via the {{ receipt.paymentGateway === 'stripe' ? 'Stripe' : 'Chapa' }} gateway to confirm settlement.
                  } @else {
                    Payment gateway initialization did not complete. Retry initializing payment for this order.
                  }
                </p>
                @if (receipt.paymentStatus === 'pending' && receipt.paymentUrl) {
                  <a
                    [href]="receipt.paymentUrl"
                    class="inline-flex items-center gap-2 rounded-xl bg-[#B08948] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#947034]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">payments</mat-icon>
                    <span>Complete Payment</span>
                  </a>
                } @else {
                  <button
                    type="button"
                    (click)="retryPayment(receipt)"
                    class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">refresh</mat-icon>
                    <span>Retry Payment</span>
                  </button>
                }
              </div>
            }
            @if (cart.checkoutError(); as payErr) {
              <p role="alert" class="mt-3 text-xs text-[#8C2F2F]">{{ payErr }}</p>
            }

            <div class="mt-7 flex flex-wrap gap-3">
              <a
                routerLink="/"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">account_balance</mat-icon>
                <span>{{ prefs.t('returnToGrandAtrium') }}</span>
              </a>
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#171513]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>{{ prefs.t('exploreVendors') }}</span>
              </a>
              @if (auth.isAuthenticated()) {
                <a
                  routerLink="/account"
                  class="inline-flex items-center gap-2 rounded-xl border border-[#B08948]/50 bg-[#FAF8F5] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#947034]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">receipt_long</mat-icon>
                  <span>View Order History</span>
                </a>
              }
            </div>
          </div>
        } @else if (cart.totalCount() === 0) {
          <div class="mt-10 rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
            <h2 class="font-display text-3xl text-[#171513]">{{ prefs.t('noItemsCheckoutTitle') }}</h2>
            <p class="mt-2 text-sm text-[#686259]">
              {{ prefs.t('noItemsCheckoutBody') }}
            </p>
            <a
              routerLink="/stores"
              class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
              <span>{{ prefs.t('browseVendors') }}</span>
            </a>
          </div>
        } @else {
          <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <!-- Left: Shipping Form (Reactive Forms) -->
            <form
              [formGroup]="checkoutForm"
              (ngSubmit)="submitOrder()"
              class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-8 lg:col-span-7 space-y-5 shadow-sm"
            >
              <div>
                <h2 class="font-display text-2xl font-medium text-[#171513]">
                  {{ prefs.t('recipientDetailsHeading') }}
                </h2>
                <p class="mt-1 text-xs text-[#686259]">
                  {{ prefs.t('localSessionOnlyHint') }}
                </p>
              </div>

              @if (cart.checkoutError(); as err) {
                <div
                  role="alert"
                  class="rounded-2xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-4 py-3 text-xs text-[#722323]"
                >
                  {{ err }}
                </div>
              }

              @if (cart.stockNotice(); as notice) {
                <div
                  role="alert"
                  class="flex items-center justify-between gap-2 rounded-2xl border border-[#9A3412]/30 bg-[#9A3412]/8 px-4 py-3 text-xs text-[#9A3412]"
                >
                  <span>{{ notice }}</span>
                  <button
                    type="button"
                    (click)="cart.clearStockNotice()"
                    aria-label="Dismiss stock notice"
                    class="rounded-lg p-1 hover:bg-[#9A3412]/10 cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">close</mat-icon>
                  </button>
                </div>
              }

              @if (auth.currentUser(); as signedUser) {
                @if (signedUser.savedAddresses.length > 0) {
                  <div class="rounded-2xl border border-[#171513]/10 bg-[#F4F1EC] p-4">
                    <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#947034]">
                      Saved Delivery Addresses
                    </p>
                    <div class="mt-2.5 flex flex-wrap gap-2">
                      @for (addr of signedUser.savedAddresses; track addr.id) {
                        <button
                          type="button"
                          (click)="applySavedAddress(addr)"
                          class="rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 py-2 text-left text-xs hover:border-[#B08948] cursor-pointer"
                        >
                          <span class="font-semibold text-[#171513]">{{ addr.label }}</span>
                          <span class="ml-1.5 text-[#686259]">{{ addr.city }}</span>
                        </button>
                      }
                    </div>
                  </div>
                }
              }

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label for="fullName" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('fullNameLabel') }}
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    formControlName="fullName"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                  />
                </div>

                <div>
                  <label for="email" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('emailLabel') }}
                  </label>
                  <input
                    id="email"
                    type="email"
                    formControlName="email"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label for="city" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('cityLabel') }}
                  </label>
                  <input
                    id="city"
                    type="text"
                    formControlName="city"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                  />
                </div>

                <div>
                  <label for="address" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    {{ prefs.t('streetAddressLabel') }}
                  </label>
                  <input
                    id="address"
                    type="text"
                    formControlName="address"
                    class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                  />
                </div>
              </div>

              <div>
                <label for="phone" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Contact Phone
                </label>
                <input
                  id="phone"
                  type="tel"
                  formControlName="phone"
                  placeholder="+251 911 000 000"
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                />
              </div>

              <div>
                <label for="notes" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  {{ prefs.t('courierNotesLabel') }}
                </label>
                <textarea
                  id="notes"
                  rows="3"
                  formControlName="deliveryNotes"
                  placeholder="Optional delivery instructions for participating houses..."
                  class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                ></textarea>
              </div>

              <div>
                <p class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Payment Gateway
                </p>
                <div class="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label
                    class="flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors"
                    [class.border-[#B08948]]="checkoutForm.controls.paymentGateway.value === 'chapa'"
                    [class.bg-[#FAF8F5]]="checkoutForm.controls.paymentGateway.value === 'chapa'"
                    [class.border-[#171513]/15]="checkoutForm.controls.paymentGateway.value !== 'chapa'"
                    [class.bg-[#F4F1EC]]="checkoutForm.controls.paymentGateway.value !== 'chapa'"
                  >
                    <input
                      type="radio"
                      formControlName="paymentGateway"
                      value="chapa"
                      class="mt-0.5 accent-[#171513]"
                    />
                    <span class="block">
                      <span class="block text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]">
                        Chapa (Default)
                      </span>
                      <span class="mt-0.5 block text-[11px] text-[#686259]">
                        Telebirr, CBE Birr, local bank &amp; cards via Chapa.
                      </span>
                    </span>
                  </label>

                  <label
                    class="flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors"
                    [class.border-[#B08948]]="checkoutForm.controls.paymentGateway.value === 'stripe'"
                    [class.bg-[#FAF8F5]]="checkoutForm.controls.paymentGateway.value === 'stripe'"
                    [class.border-[#171513]/15]="checkoutForm.controls.paymentGateway.value !== 'stripe'"
                    [class.bg-[#F4F1EC]]="checkoutForm.controls.paymentGateway.value !== 'stripe'"
                  >
                    <input
                      type="radio"
                      formControlName="paymentGateway"
                      value="stripe"
                      class="mt-0.5 accent-[#171513]"
                    />
                    <span class="block">
                      <span class="block text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]">
                        Stripe (Optional)
                      </span>
                      <span class="mt-0.5 block text-[11px] text-[#686259]">
                        International Visa, Mastercard &amp; Apple Pay via Stripe.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div
                class="rounded-2xl border border-[#B08948]/35 bg-[#F4F1EC] p-4 text-xs text-[#524C44]"
                role="note"
              >
                <p class="font-semibold uppercase tracking-[0.12em] text-[#171513]">
                  {{ prefs.t('demoCheckoutNoticeTitle') }}
                </p>
                <p class="mt-1 leading-relaxed">
                  {{ prefs.t('demoCheckoutNoticeBody') }}
                </p>
              </div>

              <button
                type="submit"
                [disabled]="checkoutForm.invalid || cart.hasStockIssues()"
                class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2F2B27] disabled:opacity-45 transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">verified</mat-icon>
                <span>{{ prefs.t('confirmSimulatedOrder') }} · {{ prefs.formatPrice(cart.grandTotal()) }}</span>
              </button>
            </form>

            <!-- Right: Multi-Vendor Order Breakdown -->
            <aside class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-7 lg:col-span-5 shadow-sm">
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                {{ prefs.t('orderBreakdown') }}
              </h2>
              <div class="mt-4 space-y-4">
                @for (group of cart.groupedByVendor(); track group.vendor.id) {
                  <div class="rounded-2xl border border-[#171513]/8 bg-[#F4F1EC]/70 p-4">
                    <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B08948]">
                      {{ group.vendor.name }}
                    </p>
                    <div class="mt-2.5 space-y-2">
                      @for (entry of group.items; track entry.key) {
                        <div class="flex items-center justify-between gap-2 text-xs">
                          <span class="truncate text-[#171513]">
                            {{ entry.quantity }} × {{ entry.product.name }} ({{ entry.variant.name }})
                          </span>
                          <span class="shrink-0 tabular-nums font-medium text-[#171513]">
                            {{ prefs.formatPrice(entry.lineTotal) }}
                          </span>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>

              <div class="mt-5 space-y-2 border-t border-[#171513]/10 pt-4 text-sm">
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
                  <span>{{ prefs.t('total') }}</span>
                  <span class="tabular-nums">{{ prefs.formatPrice(cart.grandTotal()) }}</span>
                </div>
              </div>
            </aside>
          </div>
        }
      </section>
    </main>
  `,
})
export class CheckoutPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  protected readonly cart = inject(CartStore);
  protected readonly prefs = inject(PreferencesService);
  protected readonly auth = inject(AuthStore);
  protected readonly confirmedOrder = signal<MockOrder | null>(null);
  protected readonly verifyingPayment = signal<boolean>(false);
  protected readonly paymentVerifyError = signal<string | null>(null);

  private readonly initialUser = this.auth.currentUser();
  private readonly initialAddress = this.auth.defaultAddress();

  protected readonly checkoutForm = new FormGroup({
    fullName: new FormControl<string>(
      this.initialAddress?.recipient || this.initialUser?.name || this.cart.user().name,
      {
        nonNullable: true,
        validators: [Validators.required],
      },
    ),
    email: new FormControl<string>(this.initialUser?.email || this.cart.user().email, {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    city: new FormControl<string>(this.initialAddress?.city || this.cart.user().city, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    address: new FormControl<string>(
      this.initialAddress
        ? `${this.initialAddress.streetAddress}, ${this.initialAddress.subCity}`
        : this.cart.user().address,
      {
        nonNullable: true,
        validators: [Validators.required],
      },
    ),
    phone: new FormControl<string>(
      this.initialAddress?.phone || this.initialUser?.phone || '',
      {
        nonNullable: true,
        validators: [Validators.required],
      },
    ),
    deliveryNotes: new FormControl<string>('', { nonNullable: true }),
    paymentGateway: new FormControl<'chapa' | 'stripe'>('chapa', { nonNullable: true }),
  });

  constructor() {
    this.seo.setPageMetadata({
      title: 'Checkout',
      description: 'Complete your multi-vendor order checkout on Gebeya 3D.',
      canonicalPath: '/checkout',
      robots: 'noindex, nofollow',
    });
    effect(() => {
      const user = this.auth.currentUser();
      const addr = this.auth.defaultAddress();
      if (!user || this.checkoutForm.dirty) return;
      this.checkoutForm.patchValue({
        fullName: addr?.recipient || user.name,
        email: user.email,
        city: addr?.city || this.checkoutForm.controls.city.value,
        address: addr
          ? `${addr.streetAddress}, ${addr.subCity}`
          : this.checkoutForm.controls.address.value,
        phone: addr?.phone || user.phone || this.checkoutForm.controls.phone.value,
      });
    });
  }

  ngOnInit(): void {
    const txRef = this.route.snapshot.queryParamMap.get('tx_ref');
    const sessionId = this.route.snapshot.queryParamMap.get('session_id') ?? undefined;
    if (txRef) {
      this.verifyingPayment.set(true);
      this.paymentVerifyError.set(null);
      void this.cart
        .verifyPayment(txRef, sessionId)
        .then((payment) => {
          const order = this.cart.lastOrder();
          if (payment && order) {
            this.confirmedOrder.set(order);
          } else if (!payment) {
            this.paymentVerifyError.set(
              'Sign in to verify your payment and view your order receipt.',
            );
          } else {
            this.paymentVerifyError.set(
              'Payment verified, but the order receipt could not be loaded. Check your Order History.',
            );
          }
        })
        .catch((err) => {
          this.paymentVerifyError.set(extractHttpErrorMessage(err));
        })
        .finally(() => {
          this.verifyingPayment.set(false);
        });
    }
  }

  protected applySavedAddress(addr: SavedAddress): void {
    this.checkoutForm.patchValue({
      fullName: addr.recipient,
      city: addr.city,
      address: `${addr.streetAddress}, ${addr.subCity}`,
      phone: addr.phone,
    });
  }

  protected async submitOrder(): Promise<void> {
    if (this.checkoutForm.invalid) return;
    const raw = this.checkoutForm.getRawValue();
    const res = await this.cart.placeOrderAsync({
      fullName: raw.fullName,
      email: raw.email,
      city: raw.city,
      address: raw.address,
      phone: raw.phone,
      contactInfo: raw.phone,
      deliveryNotes: raw.deliveryNotes,
      paymentGateway: raw.paymentGateway,
    });
    if (res.order) {
      this.confirmedOrder.set(res.order);
    }
  }

  protected async retryPayment(receipt: MockOrder): Promise<void> {
    const orderKey = receipt.uuid ?? receipt.orderNumber;
    const res = await this.cart.retryOrderPayment(
      orderKey,
      receipt.paymentGateway ?? 'chapa',
    );
    const updated = this.cart.lastOrder();
    if (updated) {
      this.confirmedOrder.set(updated);
    }
    if (res.paymentUrl && typeof window !== 'undefined') {
      window.location.href = res.paymentUrl;
    }
  }
}
