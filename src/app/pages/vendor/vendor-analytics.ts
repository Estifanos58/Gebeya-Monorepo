import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { GrowthKpiCard } from '../../components/charts/growth-kpi-card';
import { MonthlyOrdersTrafficRechart } from '../../components/charts/monthly-orders-traffic-rechart';
import { MonthlyRevenueAreaRechart } from '../../components/charts/monthly-revenue-area-rechart';
import { MonthlyTrafficBarRechart } from '../../components/charts/monthly-traffic-bar-rechart';
import { ScrollRevealDirective } from '../../directives/scroll-reveal';
import { AnalyticsPeriod, CustomerActivityEvent } from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { PreferencesService } from '../../services/preferences';
import {
  MonthlyWindow,
  VendorAnalyticsGenerator,
} from '../../services/vendor-analytics-generator';
import { VendorStudioStore } from '../../services/vendor-studio-store';
import {
  buildAxisTicks,
  buildSmoothSplinePath,
  buildSparklinePath,
  computeNiceCeiling,
} from '../../utils/chart-geometry';

type ComboOverlayMetric = 'orders' | 'visitors';

const COMBO_LEFT = 54;
const COMBO_RIGHT = 552;
const COMBO_TOP = 24;
const COMBO_BOTTOM = 196;
const COMBO_VIEW_W = 600;
const COMBO_VIEW_H = 228;
const DONUT_RADIUS = 58;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

@Component({
  selector: 'app-vendor-analytics',
  imports: [
    MatIconModule,
    ScrollRevealDirective,
    GrowthKpiCard,
    MonthlyRevenueAreaRechart,
    MonthlyOrdersTrafficRechart,
    MonthlyTrafficBarRechart,
  ],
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
            Revenue velocity, category share, 3D engagement funnel, and live session checkout interactions.
          </p>
        </div>

        <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-xs">
          @for (p of periods; track p) {
            <button
              type="button"
              (click)="selectPeriod(p)"
              [attr.data-testid]="'analytics-period-' + p"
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

      <!-- HONEST DATA SOURCE NOTICE -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B08948]/30 bg-[#FAF8F5] px-4 py-3 text-xs">
        <div class="flex items-center gap-2.5 text-[#524C44]">
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] !leading-[17px] text-[#947034]">insights</mat-icon>
          <span>
            <strong class="text-[#171513]">
              {{ studio.remoteAnalytics() ? 'Live Backend Telemetry' : prefs.t('simulatedAnalyticsBadge') }}:
            </strong>
            {{
              studio.remoteAnalytics()
                ? 'Metrics reflect persisted PostgreSQL orders and storefront activity.'
                : 'Historical curves include a deterministic demo baseline blended with your real local session orders.'
            }}
          </span>
        </div>
        <span class="font-mono text-[11px] font-semibold text-[#171513] tabular-nums">
          Live session: {{ liveSummary().liveOrderCount }} order{{ liveSummary().liveOrderCount === 1 ? '' : 's' }}
          ({{ prefs.formatPrice(liveSummary().liveRevenueUsd) }})
        </span>
      </div>

      <!-- SUMMARY METRICS WITH DELTAS & SPARKLINES -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Gross Revenue</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ prefs.formatPrice(totalRevenue()) }}
          </p>
          <div class="mt-2.5 flex items-center justify-between gap-2">
            <span
              class="text-xs font-medium tabular-nums"
              [class.text-[#1F5E3B]]="deltas().revenueDeltaPct >= 0"
              [class.text-[#9A3412]]="deltas().revenueDeltaPct < 0"
            >
              {{ formatDelta(deltas().revenueDeltaPct) }} vs prior
            </span>
            <svg viewBox="0 0 72 22" class="h-5 w-[72px] overflow-visible" aria-hidden="true">
              <path [attr.d]="revenueSparkline().line" fill="none" stroke="#B08948" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </div>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Completed Orders</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ totalOrders() }}
          </p>
          <div class="mt-2.5 flex items-center justify-between gap-2">
            <span
              class="text-xs font-medium tabular-nums"
              [class.text-[#1F5E3B]]="deltas().ordersDeltaPct >= 0"
              [class.text-[#9A3412]]="deltas().ordersDeltaPct < 0"
            >
              {{ formatDelta(deltas().ordersDeltaPct) }} vs prior
            </span>
            <svg viewBox="0 0 72 22" class="h-5 w-[72px] overflow-visible" aria-hidden="true">
              <path [attr.d]="ordersSparkline().line" fill="none" stroke="#171513" stroke-opacity="0.7" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </div>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Avg. Order Value</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ prefs.formatPrice(avgOrderValue()) }}
          </p>
          <div class="mt-2.5 flex items-center justify-between gap-2">
            <span
              class="text-xs font-medium tabular-nums"
              [class.text-[#1F5E3B]]="deltas().aovDeltaPct >= 0"
              [class.text-[#9A3412]]="deltas().aovDeltaPct < 0"
            >
              {{ formatDelta(deltas().aovDeltaPct) }} vs prior
            </span>
            <span class="text-[10px] uppercase tracking-[0.12em] text-[#686259]">Per order</span>
          </div>
        </div>

        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#686259]">Showroom Visitors</p>
          <p class="mt-2 font-display text-3xl font-medium tabular-nums text-[#171513]">
            {{ totalVisitors().toLocaleString() }}
          </p>
          <div class="mt-2.5 flex items-center justify-between gap-2">
            <span
              class="text-xs font-medium tabular-nums"
              [class.text-[#1F5E3B]]="deltas().visitorsDeltaPct >= 0"
              [class.text-[#9A3412]]="deltas().visitorsDeltaPct < 0"
            >
              {{ formatDelta(deltas().visitorsDeltaPct) }} vs prior
            </span>
            <svg viewBox="0 0 72 22" class="h-5 w-[72px] overflow-visible" aria-hidden="true">
              <path [attr.d]="visitorsSparkline().line" fill="none" stroke="#4F5A45" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </div>
        </div>
      </section>

      <!-- MONTHLY TRENDS SUITE (VENDOR ANALYTICS GENERATOR + RECHART COMPONENTS) -->
      <section data-testid="analytics-monthly-trends-section" class="space-y-4">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
              Long-Horizon Performance
            </p>
            <h2 class="mt-0.5 font-display text-2xl sm:text-3xl font-medium text-[#171513]">
              Monthly Revenue, Orders &amp; Traffic Trends
            </h2>
            <p class="text-xs text-[#686259]">
              Generated per storefront with seasonal demand curves and blended with live local checkout orders.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-xs">
              <button
                type="button"
                (click)="monthlyWindow.set(6)"
                data-testid="monthly-window-6m"
                class="rounded-lg px-3 py-1.5 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                [class.bg-[#171513]]="monthlyWindow() === 6"
                [class.text-[#FAF8F5]]="monthlyWindow() === 6"
                [class.text-[#686259]]="monthlyWindow() !== 6"
              >
                6M
              </button>
              <button
                type="button"
                (click)="monthlyWindow.set(12)"
                data-testid="monthly-window-12m"
                class="rounded-lg px-3 py-1.5 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                [class.bg-[#171513]]="monthlyWindow() === 12"
                [class.text-[#FAF8F5]]="monthlyWindow() === 12"
                [class.text-[#686259]]="monthlyWindow() !== 12"
              >
                12M
              </button>
            </div>

            <button
              type="button"
              (click)="analyticsGenerator.cycleSimulationScenario()"
              data-testid="monthly-regenerate-btn"
              class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#171513] transition-colors hover:border-[#B08948] cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px] text-[#947034]">autorenew</mat-icon>
              <span>Simulate Scenario</span>
            </button>
          </div>
        </div>

        <!-- Monthly Rollup Summary Strip -->
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-4 py-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ monthlyWindow() }}M Gross Revenue
            </p>
            <p class="mt-1 font-display text-2xl font-medium tabular-nums text-[#171513]">
              {{ prefs.formatPrice(monthlySummary().totalRevenue) }}
            </p>
            <p class="text-[11px] tabular-nums text-[#686259]">
              Avg {{ prefs.formatPrice(monthlySummary().avgMonthlyRevenue) }}/mo · Peak {{ monthlySummary().peakMonthLabel }}
            </p>
          </div>

          <div class="rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-4 py-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ monthlyWindow() }}M Orders
            </p>
            <p class="mt-1 font-display text-2xl font-medium tabular-nums text-[#171513]">
              {{ monthlySummary().totalOrders.toLocaleString() }}
            </p>
            <p
              class="text-[11px] font-medium tabular-nums"
              [class.text-[#1F5E3B]]="monthlySummary().ordersMomPct >= 0"
              [class.text-[#9A3412]]="monthlySummary().ordersMomPct < 0"
            >
              {{ formatDelta(monthlySummary().ordersMomPct) }} MoM · Avg {{ monthlySummary().avgMonthlyOrders }}/mo
            </p>
          </div>

          <div class="rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-4 py-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ monthlyWindow() }}M Traffic
            </p>
            <p class="mt-1 font-display text-2xl font-medium tabular-nums text-[#171513]">
              {{ monthlySummary().totalTraffic.toLocaleString() }}
            </p>
            <p
              class="text-[11px] font-medium tabular-nums"
              [class.text-[#1F5E3B]]="monthlySummary().trafficMomPct >= 0"
              [class.text-[#9A3412]]="monthlySummary().trafficMomPct < 0"
            >
              {{ formatDelta(monthlySummary().trafficMomPct) }} MoM · Avg {{ monthlySummary().avgMonthlyTraffic.toLocaleString() }}/mo
            </p>
          </div>

          <div class="rounded-xl border border-[#171513]/10 bg-[#FAF8F5] px-4 py-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              Avg Conversion Rate
            </p>
            <p class="mt-1 font-display text-2xl font-medium tabular-nums text-[#171513]">
              {{ monthlySummary().avgConversionRatePct }}%
            </p>
            <p class="text-[11px] text-[#686259] tabular-nums">
              Orders per storefront session
            </p>
          </div>
        </div>

        <!-- Monthly Area & Composed Charts -->
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <app-monthly-revenue-area-rechart
            [data]="monthlyTrends()"
            [title]="'Monthly Revenue (' + monthlyWindow() + 'M)'"
          />
          <app-monthly-orders-traffic-rechart
            [data]="monthlyTrends()"
            [title]="'Monthly Orders & Traffic (' + monthlyWindow() + 'M)'"
          />
        </div>

        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <app-growth-kpi-card
            [data]="monthlyTrends()"
            [windowLabel]="monthlyWindow() + 'M'"
          />
          <app-monthly-traffic-bar-rechart [data]="monthlyTrends()" />
        </div>
      </section>

      <!-- COMBO SALES CHART + CATEGORY MIX DONUT -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Combo Revenue Columns + Orders/Visitors Trend Spline -->
        <div
          data-testid="analytics-combo-chart"
          class="xl:col-span-8 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 class="font-display text-2xl font-medium text-[#171513]">
                Revenue &amp; {{ overlayMetric() === 'orders' ? 'Order' : 'Visitor' }} Velocity ({{ period() }})
              </h2>
              <p class="text-xs text-[#686259]">
                Obsidian bars show gross revenue ({{ prefs.currency() }}); brass spline overlays {{ overlayMetric() }}.
              </p>
            </div>

            <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-[11px]">
              <button
                type="button"
                (click)="overlayMetric.set('orders')"
                data-testid="analytics-overlay-orders"
                class="rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer"
                [class.bg-[#171513]]="overlayMetric() === 'orders'"
                [class.text-[#FAF8F5]]="overlayMetric() === 'orders'"
                [class.text-[#686259]]="overlayMetric() !== 'orders'"
              >
                Orders Line
              </button>
              <button
                type="button"
                (click)="overlayMetric.set('visitors')"
                data-testid="analytics-overlay-visitors"
                class="rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer"
                [class.bg-[#171513]]="overlayMetric() === 'visitors'"
                [class.text-[#FAF8F5]]="overlayMetric() === 'visitors'"
                [class.text-[#686259]]="overlayMetric() !== 'visitors'"
              >
                Visitors Line
              </button>
            </div>
          </div>

          <div class="relative mt-6" (mouseleave)="hoveredBarIdx.set(null)">
            <!-- Floating Tooltip -->
            @if (hoveredBar(); as tip) {
              <div
                class="pointer-events-none absolute top-0 z-20 w-52 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
                [style.left.%]="tooltipLeftPct(tip.cx)"
              >
                <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
                  <span>{{ tip.label }}</span>
                  <span class="tabular-nums">AOV {{ prefs.formatPrice(tip.aov) }}</span>
                </div>
                <p class="mt-1 font-display text-xl font-medium tabular-nums">
                  {{ prefs.formatPrice(tip.revenue) }}
                </p>
                <div class="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] text-[#B8AFA3] tabular-nums">
                  <span>{{ tip.orders }} orders</span>
                  <span>{{ tip.visitors }} visitors</span>
                </div>
              </div>
            }

            <svg
              [attr.viewBox]="'0 0 ' + comboViewW + ' ' + comboViewH"
              class="h-64 w-full select-none overflow-visible"
              role="img"
              aria-label="Revenue columns and trend overlay chart"
            >
              <!-- Left Revenue Y-Axis Ticks & Grid -->
              @for (tick of leftAxisTicks(); track tick.y) {
                <line
                  [attr.x1]="comboLeft"
                  [attr.y1]="tick.y"
                  [attr.x2]="comboRight"
                  [attr.y2]="tick.y"
                  stroke="#171513"
                  [attr.stroke-opacity]="tick.value === 0 ? 0.14 : 0.07"
                  [attr.stroke-dasharray]="tick.value === 0 ? null : '3 4'"
                />
                <text
                  [attr.x]="comboLeft - 8"
                  [attr.y]="tick.y + 3"
                  text-anchor="end"
                  class="fill-[#686259] text-[10px] tabular-nums"
                >
                  {{ tick.label }}
                </text>
              }

              <!-- Right Overlay Y-Axis Ticks -->
              @for (rtick of rightAxisTicks(); track rtick.y) {
                <text
                  [attr.x]="comboRight + 8"
                  [attr.y]="rtick.y + 3"
                  text-anchor="start"
                  class="fill-[#947034] text-[10px] tabular-nums"
                >
                  {{ rtick.label }}
                </text>
              }

              <!-- Vertical Crosshair -->
              @if (hoveredBar(); as active) {
                <line
                  [attr.x1]="active.cx"
                  [attr.y1]="comboTop"
                  [attr.x2]="active.cx"
                  [attr.y2]="comboBottom"
                  stroke="#B08948"
                  stroke-opacity="0.45"
                  stroke-dasharray="3 3"
                />
              }

              <!-- Animated Revenue Columns -->
              @for (animKey of [period()]; track animKey) {
                @for (bar of bars(); track bar.label; let idx = $index) {
                  <g
                    [style.opacity]="hoveredBarIdx() === null || hoveredBarIdx() === idx ? 1 : 0.42"
                    class="transition-opacity duration-150"
                  >
                    <rect
                      [attr.x]="bar.x"
                      [attr.y]="bar.y"
                      [attr.width]="bar.width"
                      [attr.height]="bar.height"
                      rx="5"
                      fill="#171513"
                      class="gebeya-chart-bar"
                      [style.animation-delay.ms]="idx * 28"
                    />
                    <rect
                      [attr.x]="bar.x"
                      [attr.y]="bar.y"
                      [attr.width]="bar.width"
                      height="3.5"
                      rx="1.5"
                      fill="#E4C992"
                    />
                  </g>
                }
              }

              <!-- Smooth Brass Overlay Spline -->
              @for (splineKey of [period() + '-' + overlayMetric()]; track splineKey) {
                <path
                  [attr.d]="overlaySplinePath()"
                  fill="none"
                  stroke="#B08948"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="gebeya-chart-stroke"
                />
              }

              <!-- Overlay Nodes, Labels & Hit Targets -->
              @for (bar of bars(); track bar.label; let idx = $index) {
                <g>
                  <circle
                    [attr.cx]="bar.cx"
                    [attr.cy]="bar.overlayY"
                    [attr.r]="hoveredBarIdx() === idx ? 5 : 3.2"
                    [attr.fill]="hoveredBarIdx() === idx ? '#B08948' : '#FAF8F5'"
                    stroke="#947034"
                    stroke-width="2"
                  />
                  @if (showBarLabel(idx)) {
                    <text
                      [attr.x]="bar.cx"
                      y="216"
                      text-anchor="middle"
                      class="text-[10px] tabular-nums"
                      [class.fill-[#171513]]="hoveredBarIdx() === idx"
                      [class.font-semibold]="hoveredBarIdx() === idx"
                      [class.fill-[#686259]]="hoveredBarIdx() !== idx"
                    >
                      {{ bar.label }}
                    </text>
                  }

                  <rect
                    [attr.x]="bar.slotX"
                    [attr.y]="comboTop"
                    [attr.width]="bar.slotWidth"
                    [attr.height]="comboBottom - comboTop"
                    fill="transparent"
                    tabindex="0"
                    role="button"
                    [attr.aria-label]="bar.label + ': ' + prefs.formatPrice(bar.revenue) + ', ' + bar.orders + ' orders'"
                    (mouseenter)="hoveredBarIdx.set(idx)"
                    (focus)="hoveredBarIdx.set(idx)"
                    (blur)="hoveredBarIdx.set(null)"
                    class="cursor-pointer focus:outline-none"
                  />
                </g>
              }
            </svg>
          </div>
        </div>

        <!-- Category Mix Donut Chart -->
        <div
          data-testid="analytics-category-donut"
          class="xl:col-span-4 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6 flex flex-col justify-between"
        >
          <div>
            <h2 class="font-display text-2xl font-medium text-[#171513]">Category Revenue Mix</h2>
            <p class="text-xs text-[#686259]">Share of gross sales by collection department.</p>
          </div>

          @if (donutSlices().length === 0) {
            <p class="my-8 text-center text-xs text-[#686259]">Publish products to inspect category breakdown.</p>
          } @else {
            <div class="my-5 flex items-center justify-center">
              <div class="relative h-44 w-44">
                <svg viewBox="0 0 160 160" class="h-full w-full -rotate-90" role="img" aria-label="Category revenue share donut">
                  <circle cx="80" cy="80" [attr.r]="donutRadius" fill="none" stroke="#EFEAE2" stroke-width="18" />
                  @for (slice of donutSlices(); track slice.categorySlug; let idx = $index) {
                    <circle
                      cx="80"
                      cy="80"
                      [attr.r]="donutRadius"
                      fill="none"
                      [attr.stroke]="slice.color"
                      [attr.stroke-width]="hoveredSliceIdx() === idx ? 22 : 18"
                      [attr.stroke-dasharray]="slice.dashArray"
                      [attr.stroke-dashoffset]="slice.dashOffset"
                      (mouseenter)="hoveredSliceIdx.set(idx)"
                      (mouseleave)="hoveredSliceIdx.set(null)"
                      class="cursor-pointer transition-[stroke-width,opacity] duration-150"
                      [style.opacity]="hoveredSliceIdx() === null || hoveredSliceIdx() === idx ? 1 : 0.45"
                    />
                  }
                </svg>

                <!-- Dynamic Center Metric Readout -->
                <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  @if (activeDonutSlice(); as active) {
                    <span class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259] truncate max-w-[100px]">
                      {{ active.label }}
                    </span>
                    <span class="mt-0.5 font-display text-2xl font-medium tabular-nums text-[#171513]">
                      {{ active.sharePct }}%
                    </span>
                    <span class="text-[10px] text-[#947034] tabular-nums">
                      {{ prefs.formatPrice(active.revenue) }}
                    </span>
                  }
                </div>
              </div>
            </div>

            <!-- Synchronized Legend -->
            <div class="space-y-2 border-t border-[#171513]/8 pt-3">
              @for (slice of donutSlices(); track slice.categorySlug; let idx = $index) {
                <button
                  type="button"
                  (mouseenter)="hoveredSliceIdx.set(idx)"
                  (mouseleave)="hoveredSliceIdx.set(null)"
                  (focus)="hoveredSliceIdx.set(idx)"
                  (blur)="hoveredSliceIdx.set(null)"
                  class="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-[#F4F1EC] cursor-pointer"
                >
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="h-2.5 w-2.5 rounded-full shrink-0" [style.backgroundColor]="slice.color"></span>
                    <span class="truncate font-medium text-[#171513]">{{ slice.label }}</span>
                  </span>
                  <span class="shrink-0 tabular-nums text-[#524C44]">
                    {{ slice.sharePct }}% · <strong>{{ prefs.formatPrice(slice.revenue) }}</strong>
                  </span>
                </button>
              }
            </div>
          }
        </div>
      </section>

      <!-- 3D CONVERSION FUNNEL + CUSTOMER ACTIVITY FEED -->
      <section appScrollReveal [revealDelay]="50" class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- 3D Engagement-to-Purchase Conversion Funnel -->
        <div
          data-testid="analytics-conversion-funnel"
          class="xl:col-span-6 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6"
        >
          <h2 class="font-display text-2xl font-medium text-[#171513]">3D Conversion Funnel</h2>
          <p class="text-xs text-[#686259]">
            Progression from showroom entry and 3D inspection through bag additions and completed orders.
          </p>

          <div class="mt-5 space-y-4">
            @for (step of conversionFunnel(); track step.id; let idx = $index) {
              <div>
                <div class="flex items-baseline justify-between gap-2 text-xs">
                  <div>
                    <span class="font-semibold text-[#171513]">{{ step.label }}</span>
                    <span class="ml-2 text-[11px] text-[#686259]">{{ step.caption }}</span>
                  </div>
                  <div class="shrink-0 tabular-nums">
                    <strong class="text-[#171513]">{{ step.count.toLocaleString() }}</strong>
                    <span class="ml-1.5 text-[11px] font-semibold text-[#947034]">{{ step.ratePct }}%</span>
                  </div>
                </div>
                <div class="mt-1.5 h-3 w-full overflow-hidden rounded-lg bg-[#EFEAE2]">
                  <div
                    class="h-full rounded-lg transition-[width] duration-500 ease-out"
                    [style.width.%]="Math.max(4, step.ratePct)"
                    [style.backgroundColor]="funnelColor(idx)"
                  ></div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Customer Activity Stream -->
        <div class="xl:col-span-6 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <h2 class="font-display text-2xl font-medium text-[#171513]">Customer Activity</h2>
          <p class="text-xs text-[#686259]">Recent purchases, 3D model inspections, and saved wishlist items.</p>

          @if (activity().length === 0) {
            <p class="mt-6 text-xs text-[#686259]">Customer interactions will appear here as shoppers browse your storefront.</p>
          } @else {
            <div class="mt-4 max-h-72 overflow-y-auto gebeya-scroll divide-y divide-[#171513]/8 pr-1">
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
                    <span class="font-semibold tabular-nums text-[#171513]">
                      {{ prefs.formatPrice(ev.amount) }}
                    </span>
                  }
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- PRODUCT PERFORMANCE TABLE -->
      <section
        appScrollReveal
        [revealDelay]="80"
        class="overflow-hidden rounded-2xl border border-[#171513]/10 bg-[#FAF8F5]"
      >
        <div class="border-b border-[#171513]/10 px-6 py-4 flex items-center justify-between">
          <h2 class="font-display text-2xl font-medium text-[#171513]">Product Statistics</h2>
          <span class="text-[11px] text-[#686259] tabular-nums">{{ productStats().length }} tracked pieces</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[680px] text-left text-xs">
            <thead class="border-b border-[#171513]/10 bg-[#EFEAE2]/60 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#686259]">
              <tr>
                <th class="px-6 py-3">Product</th>
                <th class="px-4 py-3">Category</th>
                <th class="px-4 py-3 text-right">3D Views</th>
                <th class="px-4 py-3 text-right">Units Sold</th>
                <th class="px-4 py-3 text-right">Conversion</th>
                <th class="px-6 py-3 text-right">Revenue &amp; Share</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#171513]/8">
              @for (row of productStats(); track row.productId) {
                <tr class="transition-colors hover:bg-[#F4F1EC]/60">
                  <td class="px-6 py-3.5 font-medium text-[#171513]">{{ row.productName }}</td>
                  <td class="px-4 py-3.5 text-[#686259]">{{ categoryName(row.categorySlug) }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#524C44]">{{ row.views3d }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums font-medium text-[#171513]">{{ row.unitsSold }}</td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#1F5E3B]">{{ row.conversionRate }}%</td>
                  <td class="px-6 py-3.5 text-right">
                    <div class="inline-flex flex-col items-end gap-1">
                      <span class="tabular-nums font-semibold text-[#171513]">
                        {{ prefs.formatPrice(row.revenue) }}
                      </span>
                      <div class="h-1 w-20 overflow-hidden rounded-full bg-[#EFEAE2]">
                        <div
                          class="h-full rounded-full bg-[#B08948]"
                          [style.width.%]="rowRevenueShare(row.revenue)"
                        ></div>
                      </div>
                    </div>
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
  protected readonly studio = inject(VendorStudioStore);
  protected readonly analyticsGenerator = inject(VendorAnalyticsGenerator);
  protected readonly prefs = inject(PreferencesService);

  protected readonly Math = Math;
  protected readonly comboLeft = COMBO_LEFT;
  protected readonly comboRight = COMBO_RIGHT;
  protected readonly comboTop = COMBO_TOP;
  protected readonly comboBottom = COMBO_BOTTOM;
  protected readonly comboViewW = COMBO_VIEW_W;
  protected readonly comboViewH = COMBO_VIEW_H;
  protected readonly donutRadius = DONUT_RADIUS;

  protected readonly periods: readonly AnalyticsPeriod[] = ['7d', '30d', '90d'];
  protected readonly period = signal<AnalyticsPeriod>('30d');
  protected readonly monthlyWindow = signal<MonthlyWindow>(12);
  protected readonly overlayMetric = signal<ComboOverlayMetric>('orders');
  protected readonly hoveredBarIdx = signal<number | null>(null);
  protected readonly hoveredSliceIdx = signal<number | null>(null);

  protected readonly monthlyTrends = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.analyticsGenerator.getMonthlyTrends(v.id, this.monthlyWindow()) : [];
  });

  protected readonly monthlySummary = computed(() => {
    const v = this.auth.activeVendor();
    return this.analyticsGenerator.getMonthlyTrendSummary(v?.id ?? '', this.monthlyWindow());
  });

  protected readonly series = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getSalesSeries(v.id, this.period()) : [];
  });

  protected readonly deltas = computed(() => {
    const v = this.auth.activeVendor();
    return v
      ? this.studio.getPeriodDeltaSummary(v.id, this.period())
      : { revenueDeltaPct: 0, ordersDeltaPct: 0, visitorsDeltaPct: 0, aovDeltaPct: 0 };
  });

  protected readonly liveSummary = computed(() => {
    const v = this.auth.activeVendor();
    return v
      ? this.studio.getLiveOrderSummary(v.id)
      : { liveOrderCount: 0, liveRevenueUsd: 0, seededOrderCount: 0, seededRevenueUsd: 0 };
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

  protected readonly revenueSparkline = computed(() =>
    buildSparklinePath(this.series().map((s) => s.revenue), 72, 22),
  );
  protected readonly ordersSparkline = computed(() =>
    buildSparklinePath(this.series().map((s) => s.orders), 72, 22),
  );
  protected readonly visitorsSparkline = computed(() =>
    buildSparklinePath(this.series().map((s) => s.visitors), 72, 22),
  );

  private readonly revenueCeiling = computed(() => {
    const rate = this.prefs.getCurrencyConfig().rateFromUsd;
    const maxVal = Math.max(100, ...this.series().map((d) => d.revenue * rate));
    return computeNiceCeiling(maxVal);
  });

  private readonly overlayCeiling = computed(() => {
    const m = this.overlayMetric();
    const maxVal = Math.max(
      4,
      ...this.series().map((d) => (m === 'orders' ? d.orders : d.visitors)),
    );
    return computeNiceCeiling(maxVal);
  });

  protected readonly leftAxisTicks = computed(() => {
    const prefix = this.prefs.currency() === 'ETB' ? 'ETB ' : '$';
    return buildAxisTicks(this.revenueCeiling(), COMBO_TOP, COMBO_BOTTOM, 4, prefix);
  });

  protected readonly rightAxisTicks = computed(() =>
    buildAxisTicks(this.overlayCeiling(), COMBO_TOP, COMBO_BOTTOM, 4, ''),
  );

  protected readonly bars = computed(() => {
    const data = this.series();
    if (data.length === 0) return [];
    const rate = this.prefs.getCurrencyConfig().rateFromUsd;
    const revCeil = this.revenueCeiling();
    const ovCeil = this.overlayCeiling();
    const m = this.overlayMetric();
    const usableW = COMBO_RIGHT - COMBO_LEFT;
    const slotW = usableW / data.length;
    const barW = Math.min(42, Math.max(14, slotW * 0.54));

    return data.map((d, i) => {
      const scaledRev = d.revenue * rate;
      const h = Math.max(8, Math.round((scaledRev / revCeil) * (COMBO_BOTTOM - COMBO_TOP)));
      const slotX = COMBO_LEFT + i * slotW;
      const x = slotX + (slotW - barW) / 2;
      const cx = slotX + slotW / 2;
      const ovVal = m === 'orders' ? d.orders : d.visitors;
      const overlayY =
        COMBO_BOTTOM - (ovVal / ovCeil) * (COMBO_BOTTOM - COMBO_TOP);

      return {
        ...d,
        aov: d.orders > 0 ? Math.round(d.revenue / d.orders) : 0,
        slotX: Number(slotX.toFixed(2)),
        slotWidth: Number(slotW.toFixed(2)),
        width: Number(barW.toFixed(2)),
        height: h,
        x: Number(x.toFixed(2)),
        cx: Number(cx.toFixed(2)),
        y: COMBO_BOTTOM - h,
        overlayY: Number(overlayY.toFixed(2)),
      };
    });
  });

  protected readonly overlaySplinePath = computed(() =>
    buildSmoothSplinePath(this.bars().map((b) => ({ x: b.cx, y: b.overlayY }))),
  );

  protected readonly hoveredBar = computed(() => {
    const idx = this.hoveredBarIdx();
    const list = this.bars();
    if (idx === null || idx < 0 || idx >= list.length) return null;
    return list[idx];
  });

  protected readonly donutSlices = computed(() => {
    const v = this.auth.activeVendor();
    const raw = v ? this.studio.getCategoryRevenueBreakdown(v.id) : [];
    const total = raw.reduce((sum, s) => sum + s.revenue, 0);
    if (total <= 0) return [];
    let cumulativeLen = 0;
    return raw.map((slice) => {
      const segLen = (slice.revenue / total) * DONUT_CIRCUMFERENCE;
      const gap = raw.length > 1 ? 2.5 : 0;
      const dashLen = Math.max(2, segLen - gap);
      const dashOffset = -cumulativeLen;
      cumulativeLen += segLen;
      return {
        ...slice,
        dashArray: `${dashLen.toFixed(2)} ${(DONUT_CIRCUMFERENCE - dashLen).toFixed(2)}`,
        dashOffset: Number(dashOffset.toFixed(2)),
      };
    });
  });

  protected readonly activeDonutSlice = computed(() => {
    const slices = this.donutSlices();
    if (slices.length === 0) return null;
    const idx = this.hoveredSliceIdx();
    if (idx !== null && idx >= 0 && idx < slices.length) return slices[idx];
    return slices[0];
  });

  protected readonly conversionFunnel = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getConversionFunnel(v.id, this.period()) : [];
  });

  protected readonly productStats = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getProductPerformance(v.id) : [];
  });

  private readonly maxRowRevenue = computed(() =>
    Math.max(1, ...this.productStats().map((r) => r.revenue)),
  );

  protected readonly activity = computed(() => {
    const v = this.auth.activeVendor();
    return v ? this.studio.getActivityForVendor(v.id) : [];
  });

  protected selectPeriod(next: AnalyticsPeriod): void {
    this.period.set(next);
    this.hoveredBarIdx.set(null);
  }

  protected showBarLabel(idx: number): boolean {
    const len = this.bars().length;
    if (len <= 8) return true;
    return idx === 0 || idx === len - 1 || idx % 2 === 0;
  }

  protected tooltipLeftPct(svgX: number): number {
    return Math.min(80, Math.max(20, (svgX / COMBO_VIEW_W) * 100));
  }

  protected formatDelta(pct: number): string {
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  }

  protected funnelColor(idx: number): string {
    const palette = ['#171513', '#686259', '#B08948', '#1F5E3B'];
    return palette[idx % palette.length];
  }

  protected rowRevenueShare(revenue: number): number {
    return Math.max(6, Math.round((revenue / this.maxRowRevenue()) * 100));
  }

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
