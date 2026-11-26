import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import {
  AnalyticsPeriod,
  ORDER_STATUS_LABELS,
  OrderFulfillmentStatus,
} from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { ShowroomStore } from '../../services/showroom-store';
import { VendorStudioStore } from '../../services/vendor-studio-store';

@Component({
  selector: 'app-vendor-overview',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-overview-page" class="space-y-8">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-6">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Studio Overview
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            {{ vendor()?.name ?? 'Vendor Studio' }}
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Live storefront metrics · Changes sync directly to the public Gebeya marketplace and 3D showcase.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <a
            routerLink="/vendor/dashboard/assets-3d"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] hover:border-[#B08948]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">view_in_ar</mat-icon>
            <span>Upload 3D GLB</span>
          </a>
          <a
            routerLink="/vendor/dashboard/products/new"
            data-testid="overview-new-product-btn"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] hover:bg-[#2E2A26]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">add</mat-icon>
            <span>New Product</span>
          </a>
        </div>
      </header>

      <!-- 4-COLUMN KPI STRIP -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <div class="flex items-center justify-between text-[#686259]">
            <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Period Revenue</span>
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">payments</mat-icon>
          </div>
          <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
            \${{ totalPeriodRevenue().toLocaleString() }}
          </p>
          <p class="mt-1 text-xs text-[#1F5E3B] tabular-nums">
            +14.2% vs prior {{ period() }} window
          </p>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <div class="flex items-center justify-between text-[#686259]">
            <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Active Orders</span>
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">local_shipping</mat-icon>
          </div>
          <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ orders().length }}
          </p>
          <p class="mt-1 text-xs text-[#686259] tabular-nums">
            {{ pendingOrdersCount() }} awaiting dispatch
          </p>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <div class="flex items-center justify-between text-[#686259]">
            <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Published Pieces</span>
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">inventory_2</mat-icon>
          </div>
          <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ publishedProductCount() }}
          </p>
          <p class="mt-1 text-xs text-[#686259] tabular-nums">
            {{ totalProductCount() }} total · {{ assetsCount() }} 3D assets
          </p>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <div class="flex items-center justify-between text-[#686259]">
            <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Inventory Alerts</span>
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#9A3412]">warning_amber</mat-icon>
          </div>
          <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ lowStockItems().length }}
          </p>
          <a
            routerLink="/vendor/dashboard/inventory"
            class="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#947034] hover:text-[#171513]"
          >
            <span>Review low-stock SKUs</span>
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">arrow_forward</mat-icon>
          </a>
        </div>
      </section>

      <!-- SALES CHART + TOP PERFORMING PRODUCTS -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- SVG Revenue Chart -->
        <div class="xl:col-span-7 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-display text-2xl font-medium text-[#171513]">Revenue Performance</h2>
              <p class="text-xs text-[#686259]">
                Simulated storefront revenue across selected time horizon
              </p>
            </div>
            <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-xs">
              @for (p of periods; track p) {
                <button
                  type="button"
                  (click)="period.set(p)"
                  class="rounded-lg px-3 py-1.5 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                  [class.bg-[#171513]]="period() === p"
                  [class.text-[#FAF8F5]]="period() === p"
                  [class.text-[#686259]]="period() !== p"
                >
                  {{ p }}
                </button>
              }
            </div>
          </div>

          <!-- Interactive SVG Area & Bar Chart -->
          <div class="mt-6">
            <svg
              viewBox="0 0 600 220"
              class="h-56 w-full overflow-visible"
              role="img"
              aria-label="Vendor revenue trend chart"
            >
              <defs>
                <linearGradient id="gebeyaRevGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#B08948" stop-opacity="0.32" />
                  <stop offset="100%" stop-color="#B08948" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              <!-- Subtle horizontal grid lines -->
              @for (y of [30, 80, 130, 180]; track y) {
                <line
                  x1="28"
                  [attr.y1]="y"
                  x2="584"
                  [attr.y2]="y"
                  stroke="#171513"
                  stroke-opacity="0.08"
                  stroke-dasharray="3 4"
                />
              }

              <!-- Area fill -->
              <path [attr.d]="chartAreaPath()" fill="url(#gebeyaRevGrad)" />
              <!-- Line stroke -->
              <path
                [attr.d]="chartLinePath()"
                fill="none"
                stroke="#947034"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <!-- Interactive Data Points -->
              @for (pt of chartPoints(); track pt.label; let idx = $index) {
                <g
                  (mouseenter)="hoveredIdx.set(idx)"
                  (mouseleave)="hoveredIdx.set(null)"
                  class="cursor-pointer"
                >
                  <circle
                    [attr.cx]="pt.x"
                    [attr.cy]="pt.y"
                    [attr.r]="hoveredIdx() === idx ? 6 : 4"
                    [attr.fill]="hoveredIdx() === idx ? '#171513' : '#FAF8F5'"
                    stroke="#947034"
                    stroke-width="2.2"
                  />
                  <text
                    [attr.x]="pt.x"
                    y="206"
                    text-anchor="middle"
                    class="fill-[#686259] text-[11px]"
                  >
                    {{ pt.label }}
                  </text>
                </g>
              }
            </svg>

            <!-- Active Hover / Summary Strip -->
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#171513]/8 pt-3 text-xs">
              @if (activePoint(); as pt) {
                <span class="font-medium text-[#171513]">
                  {{ pt.label }}: <strong class="tabular-nums">\${{ pt.revenue.toLocaleString() }}</strong> ·
                  <span class="tabular-nums">{{ pt.orders }}</span> orders ·
                  <span class="tabular-nums">{{ pt.visitors }}</span> showroom views
                </span>
              } @else {
                <span class="text-[#686259]">Hover any point on the curve to inspect period totals.</span>
              }
              <a
                routerLink="/vendor/dashboard/analytics"
                class="font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513]"
              >
                Full Analytics →
              </a>
            </div>
          </div>
        </div>

        <!-- Top Products Performance -->
        <div class="xl:col-span-5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <div class="flex items-center justify-between">
            <h2 class="font-display text-2xl font-medium text-[#171513]">Product Performance</h2>
            <a
              routerLink="/vendor/dashboard/products"
              class="text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513]"
            >
              All Pieces
            </a>
          </div>

          @if (topProducts().length === 0) {
            <div class="mt-8 rounded-xl border border-dashed border-[#171513]/15 p-6 text-center">
              <p class="text-sm font-medium text-[#171513]">No products published yet</p>
              <p class="mt-1 text-xs text-[#686259]">
                Add your first piece to appear live on the Gebeya storefront and 3D gallery.
              </p>
              <a
                routerLink="/vendor/dashboard/products/new"
                class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5]"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#E4C992]">add</mat-icon>
                <span>Create First Product</span>
              </a>
            </div>
          } @else {
            <div class="mt-4 divide-y divide-[#171513]/8">
              @for (row of topProducts(); track row.productId) {
                <div class="flex items-center gap-3.5 py-3">
                  <img
                    [src]="row.imageUrl"
                    [alt]="row.productName"
                    referrerpolicy="no-referrer"
                    class="h-12 w-12 rounded-xl object-cover bg-[#EFEAE2] shrink-0"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium text-[#171513]">{{ row.productName }}</p>
                    <p class="text-xs text-[#686259] tabular-nums">
                      {{ row.unitsSold }} sold · {{ row.views3d }} 3D views · {{ row.stockTotal }} in stock
                    </p>
                  </div>
                  <div class="text-right shrink-0">
                    <p class="text-sm font-semibold tabular-nums text-[#171513]">
                      \${{ row.revenue.toLocaleString() }}
                    </p>
                    <p class="text-[11px] tabular-nums text-[#1F5E3B]">{{ row.conversionRate }}% conv.</p>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- RECENT ORDERS QUEUE -->
      <section class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-display text-2xl font-medium text-[#171513]">Recent Orders</h2>
            <p class="text-xs text-[#686259]">
              Confirm or advance orders directly — status updates appear live in Customer Account Order History.
            </p>
          </div>
          <a
            routerLink="/vendor/dashboard/orders"
            class="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513]"
          >
            <span>Manage All Orders</span>
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">arrow_forward</mat-icon>
          </a>
        </div>

        @if (recentOrders().length === 0) {
          <div class="mt-5 rounded-xl border border-dashed border-[#171513]/15 p-8 text-center text-xs text-[#686259]">
            No customer orders received for this storefront yet. Orders placed via Checkout will appear here instantly.
          </div>
        } @else {
          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[640px] text-left text-xs">
              <thead class="border-b border-[#171513]/10 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
                <tr>
                  <th class="py-3 pr-4">Order #</th>
                  <th class="py-3 pr-4">Customer</th>
                  <th class="py-3 pr-4">Items</th>
                  <th class="py-3 pr-4">Status</th>
                  <th class="py-3 pr-4 text-right">Subtotal</th>
                  <th class="py-3 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#171513]/8">
                @for (slice of recentOrders(); track slice.sliceId) {
                  <tr>
                    <td class="py-3.5 pr-4 font-mono font-semibold text-[#171513]">
                      {{ slice.orderNumber }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <p class="font-medium text-[#171513]">{{ slice.customerName }}</p>
                      <p class="text-[11px] text-[#686259]">{{ slice.city }} · {{ slice.placedAt }}</p>
                    </td>
                    <td class="py-3.5 pr-4 text-[#524C44]">
                      {{ slice.items[0]?.productName }}
                      @if (slice.items.length > 1) {
                        <span class="text-[#686259]"> +{{ slice.items.length - 1 }} more</span>
                      }
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="text-[11px] font-semibold uppercase tracking-[0.12em]"
                        [class.text-[#9A3412]]="slice.status === 'pending' || slice.status === 'cancelled'"
                        [class.text-[#947034]]="slice.status === 'confirmed' || slice.status === 'packed'"
                        [class.text-[#1F5E3B]]="slice.status === 'shipped' || slice.status === 'delivered'"
                      >
                        {{ statusLabel(slice.status) }}
                      </span>
                    </td>
                    <td class="py-3.5 pr-4 text-right font-semibold tabular-nums text-[#171513]">
                      \${{ slice.subtotal }}
                    </td>
                    <td class="py-3.5 text-right">
                      @if (slice.status === 'pending') {
                        <button
                          type="button"
                          (click)="quickAdvance(slice.sliceId, 'confirmed')"
                          class="rounded-lg bg-[#171513] px-3 py-1.5 text-[11px] font-semibold text-[#FAF8F5] hover:bg-[#2E2A26] cursor-pointer"
                        >
                          Confirm
                        </button>
                      } @else if (slice.status === 'confirmed') {
                        <button
                          type="button"
                          (click)="quickAdvance(slice.sliceId, 'packed')"
                          class="rounded-lg border border-[#171513]/20 px-3 py-1.5 text-[11px] font-semibold text-[#171513] hover:border-[#B08948] cursor-pointer"
                        >
                          Mark Packed
                        </button>
                      } @else {
                        <a
                          routerLink="/vendor/dashboard/orders"
                          class="text-[11px] font-semibold text-[#947034] hover:text-[#171513]"
                        >
                          Inspect
                        </a>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
})
export class VendorOverviewPage {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly inventoryApi = inject(INVENTORY_API);
  private readonly studio = inject(VendorStudioStore);
  private readonly showroom = inject(ShowroomStore);

  protected readonly periods: readonly AnalyticsPeriod[] = ['7d', '30d', '90d'];
  protected readonly period = signal<AnalyticsPeriod>('7d');
  protected readonly hoveredIdx = signal<number | null>(null);

  protected readonly vendor = computed(() => this.auth.activeVendor());

  protected readonly products = computed(() => {
    this.catalog.version();
    const v = this.vendor();
    return v ? this.catalog.getVendorProductsAllStatuses(v.id) : [];
  });

  protected readonly publishedProductCount = computed(
    () => this.products().filter((p) => (p.status ?? 'published') === 'published').length,
  );
  protected readonly totalProductCount = computed(() => this.products().length);

  protected readonly assetsCount = computed(() => {
    const v = this.vendor();
    return v ? this.studio.getAssetsForVendor(v.id).length : 0;
  });

  protected readonly orders = computed(() => {
    const v = this.vendor();
    return v ? this.studio.getOrdersForVendor(v.id) : [];
  });

  protected readonly recentOrders = computed(() => this.orders().slice(0, 5));

  protected readonly pendingOrdersCount = computed(
    () => this.orders().filter((o) => o.status === 'pending' || o.status === 'confirmed').length,
  );

  protected readonly lowStockItems = computed(() => {
    this.inventoryApi.stockVersion?.();
    const alerts: { productName: string; variantName: string; qty: number }[] = [];
    for (const p of this.products()) {
      for (const variant of p.variants) {
        const st = this.inventoryApi.getVariantStock(p, variant.id);
        if (!st.inStock || st.lowStock) {
          alerts.push({
            productName: p.name,
            variantName: variant.name,
            qty: st.availableQuantity,
          });
        }
      }
    }
    return alerts;
  });

  protected readonly salesSeries = computed(() => {
    const v = this.vendor();
    return v ? this.studio.getSalesSeries(v.id, this.period()) : [];
  });

  protected readonly totalPeriodRevenue = computed(() =>
    this.salesSeries().reduce((sum, pt) => sum + pt.revenue, 0),
  );

  protected readonly chartPoints = computed(() => {
    const series = this.salesSeries();
    if (series.length === 0) return [];
    const maxVal = Math.max(100, ...series.map((s) => s.revenue));
    const left = 36;
    const right = 576;
    const top = 28;
    const bottom = 180;
    const step = series.length > 1 ? (right - left) / (series.length - 1) : 0;
    return series.map((pt, i) => ({
      ...pt,
      x: Math.round(left + step * i),
      y: Math.round(bottom - (pt.revenue / maxVal) * (bottom - top)),
    }));
  });

  protected readonly chartLinePath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  });

  protected readonly chartAreaPath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) return '';
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const first = pts[0];
    const last = pts[pts.length - 1];
    return `${line} L ${last.x} 180 L ${first.x} 180 Z`;
  });

  protected readonly activePoint = computed(() => {
    const idx = this.hoveredIdx();
    const pts = this.chartPoints();
    if (idx === null || idx < 0 || idx >= pts.length) return pts[pts.length - 1] ?? null;
    return pts[idx];
  });

  protected readonly topProducts = computed(() => {
    const v = this.vendor();
    return v ? this.studio.getProductPerformance(v.id).slice(0, 5) : [];
  });

  protected statusLabel(status: OrderFulfillmentStatus): string {
    return ORDER_STATUS_LABELS[status];
  }

  protected quickAdvance(sliceId: string, next: OrderFulfillmentStatus): void {
    this.studio.updateOrderSliceStatus(sliceId, next);
    this.showroom.notify(`Order updated to ${ORDER_STATUS_LABELS[next]}.`);
  }
}
