import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CartStore } from '../services/cart-store';
import { ShowroomStore } from '../services/showroom-store';

@Component({
  selector: 'app-cart-drawer',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showroom.cartOpen()) {
      <!-- Subtle Click-Outside Scrim -->
      <div
        (click)="showroom.closeCart()"
        class="fixed inset-0 top-16 z-30 bg-[#171513]/35"
        aria-hidden="true"
      ></div>

      <aside
        aria-label="Shopping bag"
        class="fixed top-16 right-0 bottom-0 z-40 w-full sm:w-[430px] max-w-[100vw] bg-[#faf8f5] border-l border-[#171513]/10 shadow-md flex flex-col"
      >
        <!-- Header -->
        <div
          class="px-6 py-4 border-b border-[#171513]/10 flex items-center justify-between gap-4 shrink-0"
        >
          <div class="flex items-baseline gap-2.5">
            <h2 class="font-display text-2xl font-semibold text-[#171513]">
              Shopping Bag
            </h2>
            <span class="text-xs text-[#686259] tabular-nums">
              {{ cart.totalCount() }} {{ cart.totalCount() === 1 ? 'piece' : 'pieces' }}
            </span>
          </div>
          <button
            type="button"
            (click)="showroom.closeCart()"
            class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-[#171513] hover:bg-[#171513]/5 transition-colors cursor-pointer"
            aria-label="Close shopping bag"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
            <span>Close</span>
          </button>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto gebeya-scroll px-6 py-5">
          @if (cart.lastOrder(); as order) {
            <!-- Demo Reservation Confirmation Receipt -->
            <div
              class="rounded-xl border border-[#b08948]/40 bg-[#f4f1ec] p-6 text-center space-y-3"
            >
              <mat-icon class="!text-[34px] !w-[34px] !h-[34px] text-[#947034]">
                check_circle
              </mat-icon>
              <h3 class="font-display text-2xl font-semibold text-[#171513]">
                Reservation Confirmed
              </h3>
              <p class="text-xs text-[#686259] leading-relaxed">
                Order <span class="font-semibold text-[#171513] tabular-nums">{{ order.orderNumber }}</span>
                for {{ order.recipient }} recorded locally at {{ order.placedAt }}.
              </p>
              <div
                class="pt-3 border-t border-[#171513]/10 flex items-center justify-between text-sm"
              >
                <span class="text-[#686259]">{{ order.itemCount }} items reserved</span>
                <span class="font-semibold text-[#171513] tabular-nums">
                  \${{ order.total }}
                </span>
              </div>
              <button
                type="button"
                (click)="continueExploring()"
                class="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#171513] text-[#faf8f5] hover:bg-[#2d2925] text-xs font-medium transition-colors cursor-pointer"
              >
                Continue Exploring Showroom
              </button>
            </div>
          } @else if (cart.groupedByVendor().length === 0) {
            <!-- Empty Bag State -->
            <div class="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <mat-icon class="!text-[38px] !w-[38px] !h-[38px] text-[#a69f95] mb-3">
                shopping_bag
              </mat-icon>
              <h3 class="font-display text-2xl font-semibold text-[#171513]">
                Your bag is empty
              </h3>
              <p class="text-sm text-[#686259] mt-2 max-w-[260px] leading-relaxed">
                Click any sculpted display inside the 3D showroom or browse the directory to
                select pieces.
              </p>
              <button
                type="button"
                (click)="openDirectory()"
                class="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#171513] text-[#faf8f5] hover:bg-[#2c2824] text-xs font-medium transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">storefront</mat-icon>
                <span>Open Showroom Directory</span>
              </button>
            </div>
          } @else {
            <!-- Multi-Vendor Itemized List -->
            <div class="space-y-6">
              @for (group of cart.groupedByVendor(); track group.vendor.id) {
                <section class="space-y-3">
                  <div
                    class="flex items-center justify-between pb-1.5 border-b border-[#171513]/10 text-xs"
                  >
                    <span class="font-semibold text-[#171513]">{{ group.vendor.name }}</span>
                    <span class="text-[#686259]">{{ group.vendor.origin }}</span>
                  </div>

                  @for (item of group.items; track item.key) {
                    <div class="flex gap-3.5 items-start">
                      <button
                        type="button"
                        (click)="inspectProduct(item.productId)"
                        class="w-20 h-16 rounded-lg overflow-hidden border border-[#171513]/10 shrink-0 cursor-pointer"
                        [style.background-color]="item.product.fallbackTone"
                        [attr.aria-label]="'Inspect ' + item.product.name"
                      >
                        <img
                          [src]="item.product.imageUrl"
                          [alt]="item.product.name"
                          referrerpolicy="no-referrer"
                          class="w-full h-full object-cover"
                        />
                      </button>

                      <div class="flex-1 min-w-0">
                        <div class="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            (click)="inspectProduct(item.productId)"
                            class="text-sm font-semibold text-[#171513] hover:text-[#947034] text-left truncate cursor-pointer"
                          >
                            {{ item.product.name }}
                          </button>
                          <span class="text-sm font-semibold text-[#171513] tabular-nums shrink-0">
                            \${{ item.lineTotal }}
                          </span>
                        </div>

                        <p class="text-xs text-[#686259] mt-0.5">
                          {{ item.variant.name }} · {{ item.size }}
                        </p>

                        <div class="flex items-center justify-between mt-2.5">
                          <div
                            class="inline-flex items-center rounded-md border border-[#171513]/15 bg-white"
                          >
                            <button
                              type="button"
                              (click)="cart.updateQuantity(item.key, -1)"
                              class="w-7 h-7 flex items-center justify-center text-[#171513] hover:bg-[#171513]/5 cursor-pointer"
                              aria-label="Decrease item quantity"
                            >
                              <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">remove</mat-icon>
                            </button>
                            <span class="w-7 text-center text-xs font-semibold tabular-nums">
                              {{ item.quantity }}
                            </span>
                            <button
                              type="button"
                              (click)="cart.updateQuantity(item.key, 1)"
                              class="w-7 h-7 flex items-center justify-center text-[#171513] hover:bg-[#171513]/5 cursor-pointer"
                              aria-label="Increase item quantity"
                            >
                              <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">add</mat-icon>
                            </button>
                          </div>

                          <button
                            type="button"
                            (click)="cart.removeItem(item.key)"
                            class="inline-flex items-center gap-1 text-xs text-[#686259] hover:text-[#171513] transition-colors cursor-pointer"
                          >
                            <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete_outline</mat-icon>
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  }
                </section>
              }
            </div>
          }
        </div>

        <!-- Cart Summary Footer -->
        @if (cart.totalCount() > 0) {
          <div class="px-6 py-4 border-t border-[#171513]/10 bg-[#f4f1ec] space-y-3 shrink-0">
            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between text-[#686259]">
                <span>Subtotal</span>
                <span class="tabular-nums text-[#171513] font-medium">
                  \${{ cart.subtotal() }}
                </span>
              </div>
              <div class="flex justify-between text-[#686259]">
                <span>Gallery Courier Delivery</span>
                <span class="tabular-nums text-[#171513] font-medium">
                  {{ cart.shippingFee() === 0 ? 'Complimentary' : '$' + cart.shippingFee() }}
                </span>
              </div>
              <div
                class="flex justify-between text-sm font-semibold text-[#171513] pt-2 border-t border-[#171513]/10"
              >
                <span>Estimated Total</span>
                <span class="tabular-nums">\${{ cart.grandTotal() }}</span>
              </div>
            </div>

            <button
              type="button"
              (click)="completeReservation()"
              class="w-full h-11 px-5 rounded-lg bg-[#171513] hover:bg-[#2c2824] text-[#faf8f5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">lock_outline</mat-icon>
              <span>Complete Demo Reservation</span>
            </button>

            <p class="text-[11px] text-[#686259] text-center">
              Local browser demo bag · Saved automatically on this device
            </p>
          </div>
        }
      </aside>
    }
  `,
})
export class CartDrawer {
  protected readonly showroom = inject(ShowroomStore);
  protected readonly cart = inject(CartStore);

  protected inspectProduct(productId: string): void {
    this.showroom.selectProduct(productId);
  }

  protected openDirectory(): void {
    this.showroom.openDirectory();
  }

  protected completeReservation(): void {
    const order = this.cart.placeMockOrder();
    if (order) {
      this.showroom.showToast(`Reservation ${order.orderNumber} saved locally`);
    }
  }

  protected continueExploring(): void {
    this.cart.dismissOrderReceipt();
    this.showroom.closeCart();
  }
}
