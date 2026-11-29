import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  ORDER_STATUS_FLOW,
  ORDER_STATUS_LABELS,
  OrderFulfillmentStatus,
  VendorOrderSlice,
} from '../../models/platform';
import { extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

type OrderFilter = 'all' | OrderFulfillmentStatus;

@Component({
  selector: 'app-vendor-orders',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-orders-page" class="space-y-6">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Fulfillment Operations
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Vendor Orders
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Process customer orders for your storefront, assign courier tracking numbers, and update delivery timelines live.
          </p>
        </div>

        <p class="text-xs text-[#686259] tabular-nums">
          {{ allOrders().length }} total order{{ allOrders().length === 1 ? '' : 's' }}
        </p>
      </header>

      <!-- FILTER TABS & SEARCH -->
      <section class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-4">
        <div class="flex flex-wrap items-center gap-1 rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-xs">
          @for (tab of statusTabs; track tab) {
            <button
              type="button"
              (click)="statusFilter.set(tab)"
              class="rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer"
              [class.bg-[#171513]]="statusFilter() === tab"
              [class.text-[#FAF8F5]]="statusFilter() === tab"
              [class.text-[#686259]]="statusFilter() !== tab"
            >
              {{ tab === 'all' ? 'All' : statusLabel(tab) }}
            </button>
          }
        </div>

        <div class="relative min-w-[200px] flex-1 max-w-xs">
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#686259]">
            search
          </mat-icon>
          <input
            type="search"
            [formControl]="searchControl"
            (input)="searchQuery.set(searchControl.value)"
            placeholder="Order # or customer..."
            class="h-9 w-full rounded-xl border border-[#171513]/14 bg-[#F4F1EC] pl-9 pr-3 text-xs"
          />
        </div>
      </section>

      <!-- ORDERS TABLE + DETAIL DRAWER SPLIT -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div class="xl:col-span-7 overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
          @if (filteredOrders().length === 0) {
            <div class="p-10 text-center text-xs text-[#686259]">
              No orders match the current filter.
            </div>
          } @else {
            <div class="divide-y divide-[#171513]/8">
              @for (slice of filteredOrders(); track slice.sliceId) {
                <button
                  type="button"
                  (click)="selectOrder(slice)"
                  [attr.data-testid]="'vendor-order-row-' + slice.orderNumber"
                  class="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left transition-colors cursor-pointer"
                  [class.bg-[#EFEAE2]/70]="selectedOrder()?.sliceId === slice.sliceId"
                  [class.hover:bg-[#F4F1EC]/70]="selectedOrder()?.sliceId !== slice.sliceId"
                >
                  <div>
                    <div class="flex items-center gap-2.5">
                      <span class="font-mono text-xs font-semibold text-[#171513]">
                        {{ slice.orderNumber }}
                      </span>
                      <span
                        class="text-[10px] font-semibold uppercase tracking-[0.14em]"
                        [class.text-[#9A3412]]="slice.status === 'pending' || slice.status === 'cancelled'"
                        [class.text-[#947034]]="slice.status === 'confirmed' || slice.status === 'packed'"
                        [class.text-[#1F5E3B]]="slice.status === 'shipped' || slice.status === 'delivered'"
                      >
                        {{ statusLabel(slice.status) }}
                      </span>
                    </div>
                    <p class="mt-1 text-sm font-medium text-[#171513]">{{ slice.customerName }}</p>
                    <p class="text-[11px] text-[#686259]">
                      {{ slice.items.length }} line{{ slice.items.length === 1 ? '' : 's' }} · {{ slice.city }} · {{ slice.placedAt }}
                    </p>
                  </div>

                  <div class="text-right">
                    <p class="text-base font-semibold tabular-nums text-[#171513]">
                      \${{ slice.subtotal }}
                    </p>
                    @if (slice.trackingNumber) {
                      <p class="font-mono text-[10px] text-[#686259]">{{ slice.trackingNumber }}</p>
                    }
                  </div>
                </button>
              }
            </div>
          }
        </div>

        <!-- ORDER DETAIL INSPECTOR -->
        <div class="xl:col-span-5">
          @if (selectedOrder(); as order) {
            <div
              data-testid="vendor-order-detail"
              class="sticky top-24 rounded-2xl border border-[#171513]/12 bg-[#FAF8F5] p-6 space-y-5"
            >
              <div class="flex items-start justify-between gap-3 border-b border-[#171513]/10 pb-4">
                <div>
                  <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
                    Order Dossier
                  </p>
                  <h2 class="mt-0.5 font-mono text-xl font-semibold text-[#171513]">
                    {{ order.orderNumber }}
                  </h2>
                  <p class="text-xs text-[#686259]">{{ order.placedAt }}</p>
                </div>
                <span class="text-lg font-semibold tabular-nums text-[#171513]">
                  \${{ order.subtotal }}
                </span>
              </div>

              <!-- Customer & Delivery -->
              <div class="rounded-xl bg-[#F4F1EC] p-4 text-xs space-y-1">
                <p class="font-semibold text-[#171513]">{{ order.customerName }}</p>
                <p class="text-[#524C44]">{{ order.customerEmail }}</p>
                <p class="text-[#524C44]">{{ order.address }}, {{ order.city }}</p>
                @if (order.deliveryNotes) {
                  <p class="pt-1 italic text-[#686259]">Note: {{ order.deliveryNotes }}</p>
                }
              </div>

              <!-- Line Items -->
              <div class="space-y-2.5">
                <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                  Items to Fulfill
                </p>
                @for (item of order.items; track item.productId + ':' + item.variantId + ':' + item.size) {
                  <div class="flex items-center gap-3">
                    <img
                      [src]="item.imageUrl"
                      [alt]="item.productName"
                      referrerpolicy="no-referrer"
                      class="h-12 w-10 rounded-lg object-cover bg-[#EFEAE2]"
                    />
                    <div class="min-w-0 flex-1 text-xs">
                      <p class="font-medium text-[#171513] truncate">{{ item.productName }}</p>
                      <p class="text-[11px] text-[#686259]">
                        {{ item.variantName }} · Size {{ item.size }} · Qty {{ item.quantity }}
                      </p>
                      <p class="font-mono text-[10px] text-[#686259]">{{ item.sku }}</p>
                    </div>
                    <span class="text-xs font-semibold tabular-nums text-[#171513]">
                      \${{ item.lineTotal }}
                    </span>
                  </div>
                }
              </div>

              <!-- Fulfillment Status Form -->
              <form
                [formGroup]="fulfillmentForm"
                (ngSubmit)="applyStatusUpdate(order)"
                class="space-y-3 border-t border-[#171513]/10 pt-4"
              >
                <div>
                  <label for="ord-status" class="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Fulfillment Status
                  </label>
                  <select
                    id="ord-status"
                    formControlName="status"
                    data-testid="order-status-select"
                    class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs font-medium"
                  >
                    @for (st of availableStatusesFor(order.status); track st) {
                      <option [value]="st">{{ statusLabel(st) }}</option>
                    }
                  </select>
                </div>

                @if (studio.studioError(); as err) {
                  <div
                    role="alert"
                    class="rounded-xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-3 py-2 text-xs text-[#722323]"
                  >
                    {{ err }}
                  </div>
                }

                <div>
                  <label for="ord-track" class="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Courier Tracking Number
                  </label>
                  <input
                    id="ord-track"
                    type="text"
                    formControlName="trackingNumber"
                    placeholder="e.g. ET-COUR-51204"
                    class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 font-mono text-xs"
                  />
                </div>

                <div>
                  <label for="ord-note" class="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Timeline Note (Optional)
                  </label>
                  <input
                    id="ord-note"
                    type="text"
                    formControlName="note"
                    placeholder="Handed to courier / steamed and boxed..."
                    class="mt-1 h-10 w-full rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  data-testid="order-status-update-btn"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">local_shipping</mat-icon>
                  <span>Update Order Status</span>
                </button>
              </form>

              <!-- Delivery Courier Assignment -->
              @if (deliveryPersonnel().length > 0 && order.status !== 'cancelled' && order.status !== 'delivered') {
                <div class="space-y-2 border-t border-[#171513]/10 pt-4">
                  <label for="ord-courier" class="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
                    Assign Delivery Courier
                  </label>
                  @if (order.assignedDeliveryUserName) {
                    <p class="text-[11px] text-[#1F5E3B] font-medium">
                      Assigned to: {{ order.assignedDeliveryUserName }}
                    </p>
                  }
                  <div class="flex gap-2">
                    <select
                      id="ord-courier"
                      [formControl]="courierControl"
                      class="h-10 flex-1 rounded-xl border border-[#171513]/15 bg-[#F4F1EC] px-3 text-xs"
                    >
                      <option value="">Select courier...</option>
                      @for (courier of deliveryPersonnel(); track courier.uuid) {
                        <option [value]="courier.uuid">{{ courier.name }}</option>
                      }
                    </select>
                    <button
                      type="button"
                      (click)="assignCourier(order)"
                      [disabled]="!courierControl.value"
                      class="rounded-xl border border-[#171513]/20 bg-[#FAF8F5] px-4 text-xs font-semibold text-[#171513] hover:border-[#B08948] disabled:opacity-45 cursor-pointer"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              }

              <!-- Order Timeline -->
              <div class="border-t border-[#171513]/10 pt-4 space-y-2.5">
                <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                  Fulfillment History
                </p>
                @for (ev of order.timeline; track ev.at + ev.status) {
                  <div class="flex items-start gap-2.5 text-xs">
                    <span class="mt-1 h-2 w-2 rounded-full bg-[#B08948] shrink-0"></span>
                    <div>
                      <p class="font-medium text-[#171513]">{{ statusLabel(ev.status) }}</p>
                      <p class="text-[11px] text-[#686259]">{{ ev.note }}</p>
                    </div>
                  </div>
                }
              </div>
            </div>
          } @else {
            <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-8 text-center text-xs text-[#686259]">
              Select an order from the list to inspect items, assign tracking, and update fulfillment status.
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class VendorOrdersPage implements OnInit {
  private readonly auth = inject(AuthStore);
  protected readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  private readonly allowedTransitions: Record<
    OrderFulfillmentStatus,
    readonly OrderFulfillmentStatus[]
  > = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['packed', 'cancelled'],
    packed: ['shipped', 'cancelled'],
    shipped: ['delivered'],
    delivered: [],
    cancelled: [],
  };

  protected readonly statusTabs: readonly OrderFilter[] = [
    'all',
    ...ORDER_STATUS_FLOW,
    'cancelled',
  ];
  protected readonly allStatuses: readonly OrderFulfillmentStatus[] = [
    ...ORDER_STATUS_FLOW,
    'cancelled',
  ];

  protected readonly statusFilter = signal<OrderFilter>('all');
  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly searchQuery = signal<string>('');
  protected readonly selectedSliceId = signal<string | null>(null);
  protected readonly deliveryPersonnel = signal<
    Array<{ id: string; uuid: string; name: string; email: string }>
  >([]);
  protected readonly courierControl = new FormControl<string>('', { nonNullable: true });

  ngOnInit(): void {
    void this.studio
      .fetchDeliveryPersonnel()
      .then((list) => this.deliveryPersonnel.set(list))
      .catch(() => undefined);
  }

  protected async assignCourier(order: VendorOrderSlice): Promise<void> {
    const courierId = this.courierControl.value;
    if (!courierId) return;
    try {
      await this.studio.assignDeliveryToSlice(order.sliceId, courierId);
      this.showroom.notify(`Assigned courier to order ${order.orderNumber}.`);
    } catch (err) {
      this.showroom.notify(extractHttpErrorMessage(err));
    }
  }

  protected readonly fulfillmentForm = new FormGroup({
    status: new FormControl<OrderFulfillmentStatus>('confirmed', { nonNullable: true }),
    trackingNumber: new FormControl<string>('', { nonNullable: true }),
    note: new FormControl<string>('', { nonNullable: true }),
  });

  protected readonly allOrders = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getOrdersForVendor(v.id) : [];
  });

  protected readonly filteredOrders = computed(() => {
    const st = this.statusFilter();
    const q = this.searchQuery().trim().toLowerCase();
    return this.allOrders().filter((o) => {
      if (st !== 'all' && o.status !== st) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)
      );
    });
  });

  protected readonly selectedOrder = computed<VendorOrderSlice | null>(() => {
    const list = this.filteredOrders();
    if (list.length === 0) return null;
    const id = this.selectedSliceId();
    return list.find((o) => o.sliceId === id) ?? list[0];
  });

  protected statusLabel(status: OrderFulfillmentStatus): string {
    return ORDER_STATUS_LABELS[status];
  }

  protected availableStatusesFor(current: OrderFulfillmentStatus): OrderFulfillmentStatus[] {
    return [current, ...(this.allowedTransitions[current] ?? [])];
  }

  protected selectOrder(slice: VendorOrderSlice): void {
    this.studio.studioError.set(null);
    this.selectedSliceId.set(slice.sliceId);
    this.fulfillmentForm.patchValue({
      status: slice.status,
      trackingNumber: slice.trackingNumber ?? '',
      note: '',
    });
  }

  protected async applyStatusUpdate(order: VendorOrderSlice): Promise<void> {
    const raw = this.fulfillmentForm.getRawValue();
    if (raw.status === order.status) {
      this.showroom.notify('Select a next fulfillment status to update.');
      return;
    }
    const updated = await this.studio.updateOrderSliceStatus(
      order.sliceId,
      raw.status,
      raw.trackingNumber,
      raw.note,
    );
    if (!updated) {
      this.showroom.notify(this.studio.studioError() ?? 'Could not update order status.');
      return;
    }
    this.fulfillmentForm.controls.note.setValue('');
    this.showroom.notify(
      `Order ${order.orderNumber} updated to ${ORDER_STATUS_LABELS[raw.status]}.`,
    );
  }
}
