import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { ApiEnvelope } from '../../models/api-contracts';
import { ORDER_STATUS_LABELS, OrderFulfillmentStatus, VendorOrderSlice } from '../../models/platform';
import { ApiClientService, extractHttpErrorMessage } from '../../services/api-client.service';
import { AuthStore } from '../../services/auth-store';
import { SeoService } from '../../services/seo.service';
import { ShowroomStore } from '../../services/showroom-store';

@Component({
  selector: 'app-delivery-portal',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main data-testid="delivery-portal-page" class="min-h-screen bg-[#F4F1EC] text-[#171513]">
      <section class="border-b border-[#171513]/10 bg-[#FAF8F5]">
        <div class="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
              Courier Logistics
            </p>
            <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
              Delivery Shipments
            </h1>
            <p class="mt-1 text-xs text-[#686259]">
              Manage packed and in-transit vendor order slices assigned to your courier account.
            </p>
          </div>

          <div class="flex items-center gap-2.5">
            <button
              type="button"
              (click)="loadShipments()"
              class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">refresh</mat-icon>
              <span>Refresh</span>
            </button>
            <a
              routerLink="/account"
              class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
            >
              <span>Account</span>
            </a>
            <button
              type="button"
              (click)="signOut()"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">logout</mat-icon>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 space-y-5">
        @if (errorMessage(); as err) {
          <div role="alert" class="rounded-2xl border border-[#8C2F2F]/30 bg-[#8C2F2F]/8 px-4 py-3 text-xs text-[#722323]">
            {{ err }}
          </div>
        }

        @if (shipments().length === 0) {
          <div class="rounded-2xl border border-dashed border-[#171513]/15 bg-[#FAF8F5] p-12 text-center text-xs text-[#686259]">
            No assigned shipments found.
          </div>
        } @else {
          <div class="space-y-4">
            @for (slice of shipments(); track slice.sliceId) {
              <article class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p class="font-mono text-xs font-semibold text-[#947034]">
                    {{ slice.orderNumber }} · {{ statusLabel(slice.status) }}
                  </p>
                  <h2 class="mt-1 font-display text-2xl font-medium text-[#171513]">
                    {{ slice.vendorName }} → {{ slice.customerName }}
                  </h2>
                  <p class="mt-0.5 text-xs text-[#524C44]">
                    {{ slice.address }}, {{ slice.city }} · {{ slice.contactInfo ?? slice.customerEmail }}
                  </p>
                  @if (slice.trackingNumber) {
                    <p class="mt-1 font-mono text-[11px] text-[#686259]">Tracking: {{ slice.trackingNumber }}</p>
                  }
                </div>

                <div class="flex items-center gap-2">
                  @if (slice.status === 'packed') {
                    <button
                      type="button"
                      (click)="advanceStatus(slice, 'shipped')"
                      class="rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
                    >
                      Mark Shipped
                    </button>
                  } @else if (slice.status === 'shipped') {
                    <button
                      type="button"
                      (click)="advanceStatus(slice, 'delivered')"
                      class="rounded-xl bg-[#1F5E3B] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] cursor-pointer"
                    >
                      Mark Delivered
                    </button>
                  }
                </div>
              </article>
            }
          </div>
        }
      </section>
    </main>
  `,
})
export class DeliveryPortalPage implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly auth = inject(AuthStore);
  private readonly seo = inject(SeoService);

  constructor() {
    this.seo.setPageMetadata({
      title: 'Delivery Courier Portal',
      description: 'Gebeya 3D courier shipment management portal.',
      canonicalPath: '/delivery',
      robots: 'noindex, nofollow',
    });
  }
  private readonly showroom = inject(ShowroomStore);
  private readonly router = inject(Router);

  protected readonly shipments = signal<VendorOrderSlice[]>([]);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadShipments();
  }

  protected statusLabel(status: OrderFulfillmentStatus): string {
    return ORDER_STATUS_LABELS[status];
  }

  protected async loadShipments(): Promise<void> {
    if (!this.api.canUseRemoteApi || !this.api.accessToken()) return;
    this.errorMessage.set(null);
    try {
      const res = await this.api.get<ApiEnvelope<VendorOrderSlice[]>>('/orders/delivery/shipments');
      if (Array.isArray(res?.data)) {
        this.shipments.set(res.data);
      }
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async advanceStatus(
    slice: VendorOrderSlice,
    status: 'shipped' | 'delivered',
  ): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.api.patch(
        `/orders/vendor/${encodeURIComponent(slice.uuid ?? slice.sliceId)}/status`,
        { status },
      );
      this.showroom.notify(`Shipment ${slice.orderNumber} marked as ${ORDER_STATUS_LABELS[status]}.`);
      await this.loadShipments();
    } catch (err) {
      this.errorMessage.set(extractHttpErrorMessage(err));
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOutAsync();
    void this.router.navigate(['/']);
  }
}
