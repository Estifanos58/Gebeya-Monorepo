import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { MockOrder } from '../models/marketplace';
import { CartStore } from '../services/cart-store';
import { PreferencesService } from '../services/preferences';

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
              Frontend Simulation · No Real Payment Processed
            </p>
            <h1 class="mt-1 font-display text-4xl sm:text-5xl font-medium text-[#171513]">
              Simulated Checkout
            </h1>
          </div>
          <a
            routerLink="/cart"
            class="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#686259] hover:text-[#171513]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">arrow_back</mat-icon>
            <span>Return to Cart</span>
          </a>
        </div>

        @if (confirmedOrder(); as receipt) {
          <!-- Confirmation Receipt -->
          <div class="mx-auto mt-10 max-w-2xl rounded-3xl border border-[#B08948]/40 bg-[#FAF8F5] p-8 sm:p-10 shadow-sm">
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#171513] text-[#E4C992]">
              <mat-icon class="!text-[28px] !w-[28px] !h-[28px] !leading-[28px]">check_circle</mat-icon>
            </div>
            <p class="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Simulated Order Confirmed · {{ receipt.orderNumber }}
            </p>
            <h2 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
              Thank you, {{ receipt.recipient }}
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-[#524C44]">
              Your local demonstration order across {{ receipt.vendorCount }} independent Gebeya 3D houses has been recorded in this session. No payment gateway or external service was contacted.
            </p>

            <dl class="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-[#F4F1EC] p-5 text-xs">
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">Order Reference</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">{{ receipt.orderNumber }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">Placed At</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">{{ receipt.placedAt }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">Delivery Destination</dt>
                <dd class="mt-1 font-medium text-[#171513]">{{ receipt.address }}, {{ receipt.city }}</dd>
              </div>
              <div>
                <dt class="uppercase tracking-[0.14em] text-[#686259]">Order Total</dt>
                <dd class="mt-1 font-semibold text-[#171513] tabular-nums">
                  {{ prefs.formatPrice(receipt.total) }} ({{ receipt.itemCount }} items)
                </dd>
              </div>
            </dl>

            <div class="mt-7 flex flex-wrap gap-3">
              <a
                routerLink="/"
                class="inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">account_balance</mat-icon>
                <span>Return to Grand Atrium</span>
              </a>
              <a
                routerLink="/stores"
                class="inline-flex items-center gap-2 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#171513]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
                <span>Explore Vendors</span>
              </a>
            </div>
          </div>
        } @else if (cart.totalCount() === 0) {
          <div class="mt-10 rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-12 text-center">
            <h2 class="font-display text-3xl text-[#171513]">No items ready for checkout</h2>
            <p class="mt-2 text-sm text-[#686259]">
              Add one or more pieces to your shopping bag before proceeding to simulated checkout.
            </p>
            <a
              routerLink="/stores"
              class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171513] px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#FAF8F5]"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">storefront</mat-icon>
              <span>Browse Vendors</span>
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
                  Recipient & Delivery Details
                </h2>
                <p class="mt-1 text-xs text-[#686259]">
                  Stored locally in your browser for this demo session only.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label for="fullName" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Full Name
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
                    Email Address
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
                    City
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
                    Street Address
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
                <label for="notes" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                  Courier Notes (Optional)
                </label>
                <textarea
                  id="notes"
                  rows="3"
                  formControlName="deliveryNotes"
                  placeholder="Optional delivery instructions for participating houses..."
                  class="mt-1.5 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] p-3.5 text-sm text-[#171513] focus:border-[#B08948] focus:bg-[#FAF8F5]"
                ></textarea>
              </div>

              <div class="rounded-2xl border border-[#B08948]/30 bg-[#F4F1EC] p-4 text-xs text-[#524C44]">
                <p class="font-semibold uppercase tracking-[0.12em] text-[#171513]">
                  Demo Checkout Notice
                </p>
                <p class="mt-1 leading-relaxed">
                  Gebeya 3D is a standalone frontend demonstration. Submitting this form creates a local simulated order confirmation without charging any card or calling external APIs.
                </p>
              </div>

              <button
                type="submit"
                [disabled]="checkoutForm.invalid"
                class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F5] hover:bg-[#2F2B27] disabled:opacity-45 transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#E4C992]">verified</mat-icon>
                <span>Confirm Simulated Order · {{ prefs.formatPrice(cart.grandTotal()) }}</span>
              </button>
            </form>

            <!-- Right: Multi-Vendor Order Breakdown -->
            <aside class="rounded-3xl border border-[#171513]/10 bg-[#FAF8F5] p-6 sm:p-7 lg:col-span-5 shadow-sm">
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                Order Breakdown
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
                  <span>Subtotal</span>
                  <span class="tabular-nums font-medium text-[#171513]">
                    {{ prefs.formatPrice(cart.subtotal()) }}
                  </span>
                </div>
                <div class="flex justify-between text-[#686259]">
                  <span>Courier Shipping</span>
                  <span class="tabular-nums font-medium text-[#171513]">
                    {{ cart.shippingFee() === 0 ? 'Complimentary' : prefs.formatPrice(cart.shippingFee()) }}
                  </span>
                </div>
                <div class="flex justify-between border-t border-[#171513]/10 pt-3 text-base font-semibold text-[#171513]">
                  <span>Total</span>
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
export class CheckoutPage {
  protected readonly cart = inject(CartStore);
  protected readonly prefs = inject(PreferencesService);
  protected readonly confirmedOrder = signal<MockOrder | null>(null);

  protected readonly checkoutForm = new FormGroup({
    fullName: new FormControl<string>(this.cart.user().name, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    email: new FormControl<string>(this.cart.user().email, {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    city: new FormControl<string>(this.cart.user().city, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    address: new FormControl<string>(this.cart.user().address, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    deliveryNotes: new FormControl<string>('', { nonNullable: true }),
  });

  protected submitOrder(): void {
    if (this.checkoutForm.invalid) return;
    const raw = this.checkoutForm.getRawValue();
    const order = this.cart.placeMockOrder({
      fullName: raw.fullName,
      email: raw.email,
      city: raw.city,
      address: raw.address,
      deliveryNotes: raw.deliveryNotes,
    });
    if (order) {
      this.confirmedOrder.set(order);
    }
  }
}
