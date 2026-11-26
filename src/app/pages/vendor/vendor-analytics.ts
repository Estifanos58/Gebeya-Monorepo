import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AnalyticsPeriod, CustomerActivityEvent } from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { VendorStudioStore } from '../../services/vendor-studio-store';

@Component({
  selector: 'app-vendor-analytics',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div data-testid="vendor-analytics-page" class="space-y-6">
      <!-- HEADER -->
      <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#171513]/10 pb-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08948]">
            Storefront Intelligence
          </p>
          <h1 class="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#171513]">
            Analytics &amp; Customer Activity
          </h1>
          <p class="mt-1 text-xs text-[#686259]">
            Track revenue velocity, 3D viewer engagement, product conversion rates, and live customer interactions.
          </p>
        </div>

        <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-xs">
          @for (p of periods; track p) {
            <button
              type="button"
              (click)="period.set(p)"
              class="rounded-lg px-3.5 py-1.5 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
              [class.bg-[#171513]]="period() === p"
              [class.text-[#FAF8F5]]="period() === p"
              [class.text-[#686259]]="period() !== p"
            >
              {{ p }}
            </button>
          }
        </div>
      </header>

      <!-- SUMMARY METRICS -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Gross Revenue</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            \${{ totalRevenue().toLocaleString() }}
          </p>
        </div>
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Completed Orders</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ totalOrders() }}
          </p>
        </div>
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Avg. Order Value</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            \${{ avgOrderValue().toLocaleString() }}
          </p>
        </div>
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Showroom Visitors</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ totalVisitors().toLocaleString() }}
          </p>
        </div>
      </section>

      <!-- BAR CHART + CUSTOMER ACTIVITY FEED -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- SVG Revenue & Orders Bar Chart -->
        <div class="xl:col-span-7 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <h2 class="font-display text-2xl font-medium text-[#171513]">Sales Breakdown ({{ period() }})</h2>
          <p class="text-xs text-[#686259]">Revenue distribution across the selected period.</p>

          <div class="mt-6">
            <svg viewBox="0 0 600 220" class="h-56 w-full" role="img" aria-label="Sales bar chart">
              @for (bar of bars(); track bar.label) {
                <g>
                  <rect
                    [attr.x]="bar.x"
                    [attr.y]="bar.y"
                    [attr.width]="bar.width"
                    [attr.height]="bar.height"
                    rx="6"
                    fill="#171513"
                  />
                  <rect
                    [attr.x]="bar.x"
                    [attr.y]="bar.y"
                    [attr.width]="bar.width"
                    height="4"
                    rx="2"
                    fill="#E4C992"
                  />
                  <text
                    [attr.x]="bar.x + bar.width / 2"
                    [attr.y]="bar.y - 8"
                    text-anchor="middle"
                    class="fill-[#524C44] text-[10px] font-semibold"
                  >
                    \${{ bar.revenue.toLocaleString() }}
                  </text>
                  <text
                    [attr.x]="bar.x + bar.width / 2"
                    y="206"
                    text-anchor="middle"
                    class="fill-[#686259] text-[11px]"
                  >
                    {{ bar.label }}
                  </text>
                </g>
              }
            </svg>
          </div>
        </div>

        <!-- Customer Activity Stream -->
        <div class="xl:col-span-5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <h2 class="font-display text-2xl font-medium text-[#171513]">Customer Activity</h2>
          <p class="text-xs text-[#686259]">Recent purchases, 3D model inspections, and saved wishlist items.</p>

          @if (activity().length === 0) {
            <p class="mt-6 text-xs text-[#686259]">Customer interactions will appear here as shoppers browse your storefront.</p>
          } @else {
            <div class="mt-4 divide-y divide-[#171513]/8">
              @for (ev of activity(); track ev.id) {
                <div class="flex items-start gap-3 py-3 text-xs">
                  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F4F1EC] text-[#947034]">
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px]">
                      {{ activityIcon(ev.action) }}
                    </mat-icon>
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-[#171513]">
                      <strong>{{ ev.customerName }}</strong> {{ activityVerb(ev.action) }}
                      <span class="font-medium">{{ ev.productName }}</span>
                    </p>
                    <p class="mt-0.5 text-[11px] text-[#686259]">{{ ev.timestamp }}</p>
                  </div>
                  @if (ev.amount) {
                    <span class="font-semibold tabular-nums text-[#171513]">\${{ ev.amount }}</span>
                  }
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- PRODUCT PERFORMANCE TABLE -->
      <section class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]">
        <div class="border-b border-[#171513]/10 px-6 py-4">
          <h2 class="font-display text-2xl font-medium text-[#171513]">Product Statistics</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-xs">
            <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
              <tr>
                <th class="px-6 py-3">Product</th>
                <th class="px-4 py-3">Category</th>
                <th class="px-4 py-3 text-right">3D Views</th>
                <th class="px-4 py-3 text-right">Units Sold</th>
                <th class="px-4 py-3 text-right">Conversion</th>
                <th class="px-6 py-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#171513]/8">
              @for (row of productStats(); track row.productId) {
                <tr>
                  <td class="px-6 py-3.5 font-medium text-[#171513]">{{ row.productName }}</td>
                  <td class="px-4 py-3.5 text-[#686259]">{{ categoryName(row.categorySlug) }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#524C44]">{{ row.views3d }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums font-medium text-[#171513]">{{ row.unitsSold }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#1F5E3B]">{{ row.conversionRate }}%</td>
                  <td class="px-6 py-3.5 text-right tabular-nums font-semibold text-[#171513]">
                    \${{ row.revenue.toLocaleString() }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class VendorAnalyticsPage {
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogRepository);
  private readonly studio = inject(VendorStudioStore);

  protected readonly periods: readonly AnalyticsPeriod[] = ['7d', '30d', '90d'];
  protected readonly period = signal<AnalyticsPeriod>('30d');

  protected readonly series = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getSalesSeries(v.id, this.period()) : [];
  });

  protected readonly totalRevenue = computed(() =>
    this.series().reduce((sum, s) => sum + s.revenue, 0),
  );
  protected readonly totalOrders = computed(() =>
    this.series().reduce((sum, s) => sum + s.orders, 0),
  );
  protected readonly totalVisitors = computed(() =>
    this.series().reduce((sum, s) => sum + s.visitors, 0),
  );
  protected readonly avgOrderValue = computed(() =>
    this.totalOrders() > 0 ? Math.round(this.totalRevenue() / this.totalOrders()) : 0,
  );

  protected readonly bars = computed(() => {
    const data = this.series();
    if (data.length === 0) return [];
    const maxVal = Math.max(100, ...data.map((d) => d.revenue));
    const slotW = 540 / data.length;
    const barW = Math.min(54, Math.max(24, slotW * 0.56));
    return data.map((d, i) => {
      const h = Math.max(12, Math.round((d.revenue / maxVal) * 145));
      return {
        ...d,
        width: barW,
        height: h,
        x: Math.round(30 + i * slotW + (slotW - barW) / 2),
        y: 184 - h,
      };
    });
  });

  protected readonly productStats = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getProductPerformance(v.id) : [];
  });

  protected readonly activity = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getActivityForVendor(v.id) : [];
  });

  protected categoryName(slug: string): string {
    return this.catalog.getCategoryBySlug(slug)?.shortLabel ?? slug;
  }

  protected activityIcon(action: CustomerActivityEvent['action']): string {
    switch (action) {
      case 'purchased':
        return 'shopping_bag';
      case 'viewed_3d':
        return 'view_in_ar';
      case 'wishlisted':
        return 'favorite';
      case 'added_to_bag':
        return 'add_shopping_cart';
    }
  }

  protected activityVerb(action: CustomerActivityEvent['action']): string {
    switch (action) {
      case 'purchased':
        return 'purchased';
      case 'viewed_3d':
        return 'inspected in 3D';
      case 'wishlisted':
        return 'saved to wishlist';
      case 'added_to_bag':
        return 'added to bag';
    }
  }
}
