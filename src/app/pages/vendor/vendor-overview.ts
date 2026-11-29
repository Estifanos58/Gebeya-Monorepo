import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { GrowthKpiCard } from '../../components/charts/growth-kpi-card';
import { MonthlyOrdersTrafficRechart } from '../../components/charts/monthly-orders-traffic-rechart';
import { MonthlyRevenueAreaRechart } from '../../components/charts/monthly-revenue-area-rechart';
import { ScrollRevealDirective } from '../../directives/scroll-reveal';
import {
  AnalyticsPeriod,
  ORDER_STATUS_LABELS,
  OrderFulfillmentStatus,
} from '../../models/platform';
import { AuthStore } from '../../services/auth-store';
import { CatalogRepository } from '../../services/catalog';
import { INVENTORY_API } from '../../services/marketplace-api';
import { PreferencesService } from '../../services/preferences';
import { ShowroomStore } from '../../services/showroom-store';
import {
  MonthlyWindow,
  VendorAnalyticsGenerator,
} from '../../services/vendor-analytics-generator';
import { VendorStudioStore } from '../../services/vendor-studio-store';
import {
  buildAxisTicks,
  buildSmoothAreaPath,
  buildSmoothSplinePath,
  buildSparklinePath,
  computeNiceCeiling,
  formatCompactMetric,
} from '../../utils/chart-geometry';

type OverviewChartMetric = 'revenue' | 'orders' | 'visitors';

const CHART_LEFT = 54;
const CHART_RIGHT = 584;
const CHART_TOP = 22;
const CHART_BOTTOM = 194;
const CHART_VIEW_W = 600;
const CHART_VIEW_H = 226;

@Component({
  selector: 'app-vendor-overview',
  imports: [
    RouterLink,
    MatIconModule,
    ScrollRevealDirective,
    GrowthKpiCard,
    MonthlyRevenueAreaRechart,
    MonthlyOrdersTrafficRechart,
  ],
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
            Live storefront catalog &amp; orders · Product edits and stock sync immediately to the public marketplace and 3D studio.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <a
            routerLink="/vendor/dashboard/assets-3d"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#171513]/15 bg-[#FAF8F5] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#171513] transition-colors hover:border-[#B08948]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#947034]">view_in_ar</mat-icon>
            <span>Upload 3D GLB</span>
          </a>
          <a
            routerLink="/vendor/dashboard/products/new"
            data-testid="overview-new-product-btn"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#171513] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAF8F5] transition-colors hover:bg-[#2E2A26]"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] !leading-[16px] text-[#E4C992]">add</mat-icon>
            <span>New Product</span>
          </a>
        </div>
      </header>

      <!-- 4-COLUMN KPI STRIP WITH INLINE SPARKLINES -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <!-- KPI 1: Period Revenue -->
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between text-[#686259]">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Period Revenue</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">payments</mat-icon>
            </div>
            <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
              {{ prefs.formatPrice(totalPeriodRevenue()) }}
            </p>
          </div>
          <div class="mt-3 flex items-end justify-between gap-2">
            <div>
              <p
                class="text-xs font-medium tabular-nums"
                [class.text-[#1F5E3B]]="deltas().revenueDeltaPct >= 0"
                [class.text-[#9A3412]]="deltas().revenueDeltaPct < 0"
              >
                {{ formatDelta(deltas().revenueDeltaPct) }} vs prior {{ period() }}
              </p>
              <p class="mt-0.5 text-[10px] text-[#686259] tabular-nums">
                @if (liveSummary().liveOrderCount > 0) {
                  {{ liveSummary().liveOrderCount }} live session · {{ prefs.formatPrice(liveSummary().liveRevenueUsd) }}
                } @else {
                  Simulated trend baseline
                }
              </p>
            </div>
            <svg viewBox="0 0 88 28" class="h-7 w-[88px] shrink-0 overflow-visible" aria-hidden="true">
              <path
                [attr.d]="revenueSparkline().line"
                fill="none"
                stroke="#B08948"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <!-- KPI 2: Active Orders -->
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between text-[#686259]">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Active Orders</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">local_shipping</mat-icon>
            </div>
            <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
              {{ orders().length }}
            </p>
          </div>
          <div class="mt-3 flex items-end justify-between gap-2">
            <div>
              <p class="text-xs text-[#686259] tabular-nums">
                {{ pendingOrdersCount() }} awaiting dispatch
              </p>
              <p class="mt-0.5 text-[10px] text-[#1F5E3B] tabular-nums">
                {{ formatDelta(deltas().ordersDeltaPct) }} order pace
              </p>
            </div>
            <svg viewBox="0 0 88 28" class="h-7 w-[88px] shrink-0 overflow-visible" aria-hidden="true">
              <path
                [attr.d]="ordersSparkline().line"
                fill="none"
                stroke="#171513"
                stroke-opacity="0.72"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <!-- KPI 3: Published Pieces -->
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between text-[#686259]">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Published Pieces</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#B08948]">inventory_2</mat-icon>
            </div>
            <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
              {{ publishedProductCount() }}
            </p>
          </div>
          <div class="mt-3 flex items-end justify-between gap-2">
            <div>
              <p class="text-xs text-[#686259] tabular-nums">
                {{ totalProductCount() }} total · {{ assetsCount() }} 3D assets
              </p>
              <p class="mt-0.5 text-[10px] text-[#686259] tabular-nums">
                {{ totalPeriodVisitors().toLocaleString() }} showroom visits
              </p>
            </div>
            <svg viewBox="0 0 88 28" class="h-7 w-[88px] shrink-0 overflow-visible" aria-hidden="true">
              <path
                [attr.d]="visitorsSparkline().line"
                fill="none"
                stroke="#4F5A45"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <!-- KPI 4: Inventory Alerts -->
        <div class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between text-[#686259]">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em]">Inventory Alerts</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] !leading-[18px] text-[#9A3412]">warning_amber</mat-icon>
            </div>
            <p class="mt-3 font-display text-3xl font-medium tabular-nums text-[#171513]">
              {{ lowStockItems().length }}
            </p>
          </div>
          <div class="mt-3">
            <a
              routerLink="/vendor/dashboard/inventory"
              class="inline-flex items-center gap-1 text-xs font-medium text-[#947034] transition-colors hover:text-[#171513]"
            >
              <span>Review low-stock SKUs</span>
              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">arrow_forward</mat-icon>
            </a>
          </div>
        </div>
      </section>

      <!-- INTERACTIVE SPLINE PERFORMANCE CHART + TOP PERFORMING PRODUCTS -->
      <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Smooth Spline Area Chart -->
        <div
          data-testid="overview-revenue-chart"
          class="xl:col-span-7 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="font-display text-2xl font-medium text-[#171513]">
                  {{ metricHeading() }}
                </h2>
                <span class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#947034]">
                  · {{ period() }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-[#686259]">
                {{ prefs.t('simulatedAnalyticsBadge') }} · Hover or focus any column to inspect.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <!-- Metric Switcher -->
              <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-[11px]">
                @for (m of metrics; track m.id) {
                  <button
                    type="button"
                    (click)="selectMetric(m.id)"
                    [attr.data-testid]="'overview-metric-' + m.id"
                    class="rounded-lg px-2.5 py-1.5 font-semibold transition-colors cursor-pointer"
                    [class.bg-[#171513]]="metric() === m.id"
                    [class.text-[#FAF8F5]]="metric() === m.id"
                    [class.text-[#686259]]="metric() !== m.id"
                  >
                    {{ m.label }}
                  </button>
                }
              </div>

              <!-- Period Switcher -->
              <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#F4F1EC] p-0.5 text-[11px]">
                @for (p of periods; track p) {
                  <button
                    type="button"
                    (click)="selectPeriod(p)"
                    [attr.data-testid]="'overview-period-' + p"
                    class="rounded-lg px-2.5 py-1.5 font-semibold uppercase tracking-[0.08em] transition-colors cursor-pointer"
                    [class.bg-[#171513]]="period() === p"
                    [class.text-[#FAF8F5]]="period() === p"
                    [class.text-[#686259]]="period() !== p"
                  >
                    {{ p }}
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Chart Stage with Floating Tooltip -->
          <div
            class="relative mt-6"
            (mouseleave)="hoveredIdx.set(null)"
          >
            <!-- Floating Obsidian Tooltip -->
            @if (hoveredPoint(); as tip) {
              <div
                class="pointer-events-none absolute top-1 z-20 w-48 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
                [style.left.%]="tooltipLeftPct(tip.x)"
              >
                <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
                  <span>{{ tip.label }}</span>
                  <span class="tabular-nums">{{ period() }}</span>
                </div>
                <p class="mt-1 font-display text-xl font-medium tabular-nums text-[#FAF8F5]">
                  {{ formatPrimaryValue(tip) }}
                </p>
                <div class="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] text-[#B8AFA3] tabular-nums">
                  <span>{{ tip.orders }} orders</span>
                  <span>{{ tip.visitors }} 3D views</span>
                </div>
              </div>
            }

            <svg
              [attr.viewBox]="'0 0 ' + chartViewW + ' ' + chartViewH"
              class="h-60 w-full select-none overflow-visible"
              role="img"
              [attr.aria-label]="metricHeading() + ' spline trend chart'"
            >
              <defs>
                <linearGradient id="gebeyaOverviewSplineGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#B08948" stop-opacity="0.34" />
                  <stop offset="70%" stop-color="#B08948" stop-opacity="0.07" />
                  <stop offset="100%" stop-color="#B08948" stop-opacity="0.0" />
                </linearGradient>
              </defs>

              <!-- Y-Axis Grid Lines & Formatted Ticks -->
              @for (tick of yAxisTicks(); track tick.y) {
                <line
                  [attr.x1]="chartLeft"
                  [attr.y1]="tick.y"
                  [attr.x2]="chartRight"
                  [attr.y2]="tick.y"
                  stroke="#171513"
                  [attr.stroke-opacity]="tick.value === 0 ? 0.14 : 0.07"
                  [attr.stroke-dasharray]="tick.value === 0 ? null : '3 4'"
                />
                <text
                  [attr.x]="chartLeft - 8"
                  [attr.y]="tick.y + 3"
                  text-anchor="end"
                  class="fill-[#686259] text-[10px] tabular-nums"
                >
                  {{ tick.label }}
                </text>
              }

              <!-- Period Average Reference Hairline -->
              @if (averageLineY(); as avgY) {
                <line
                  [attr.x1]="chartLeft"
                  [attr.y1]="avgY"
                  [attr.x2]="chartRight"
                  [attr.y2]="avgY"
                  stroke="#947034"
                  stroke-opacity="0.45"
                  stroke-dasharray="5 5"
                  stroke-width="1"
                />
                <text
                  [attr.x]="chartRight"
                  [attr.y]="avgY - 5"
                  text-anchor="end"
                  class="fill-[#947034] text-[9px] font-semibold uppercase tracking-[0.1em]"
                >
                  Avg {{ averageLineLabel() }}
                </text>
              }

              <!-- Smooth Area Fill & Catmull-Rom Spline -->
              @for (key of [chartAnimKey()]; track key) {
                <path
                  [attr.d]="chartAreaPath()"
                  fill="url(#gebeyaOverviewSplineGrad)"
                  class="gebeya-chart-area"
                />
                <path
                  [attr.d]="chartLinePath()"
                  fill="none"
                  stroke="#947034"
                  stroke-width="2.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="gebeya-chart-stroke"
                />
              }

              <!-- Vertical Dashed Crosshair on Hover/Focus -->
              @if (hoveredPoint(); as active) {
                <line
                  [attr.x1]="active.x"
                  [attr.y1]="chartTop"
                  [attr.x2]="active.x"
                  [attr.y2]="chartBottom"
                  stroke="#171513"
                  stroke-opacity="0.25"
                  stroke-dasharray="3 3"
                  stroke-width="1.2"
                />
              }

              <!-- Data Nodes, X Labels & Full-Column Interactive Hit Targets -->
              @for (pt of chartPoints(); track pt.label; let idx = $index) {
                <g>
                  <!-- Outer pulse-free halo ring when active -->
                  @if (hoveredIdx() === idx) {
                    <circle
                      [attr.cx]="pt.x"
                      [attr.cy]="pt.y"
                      r="9.5"
                      fill="#B08948"
                      fill-opacity="0.18"
                    />
                  }
                  <circle
                    [attr.cx]="pt.x"
                    [attr.cy]="pt.y"
                    [attr.r]="hoveredIdx() === idx ? 5 : 3.5"
                    [attr.fill]="hoveredIdx() === idx ? '#171513' : '#FAF8F5'"
                    stroke="#947034"
                    stroke-width="2.2"
                  />
                  @if (showXLabel(idx)) {
                    <text
                      [attr.x]="pt.x"
                      y="214"
                      text-anchor="middle"
                      class="text-[10px] tabular-nums"
                      [class.fill-[#171513]]="hoveredIdx() === idx"
                      [class.font-semibold]="hoveredIdx() === idx"
                      [class.fill-[#686259]]="hoveredIdx() !== idx"
                    >
                      {{ pt.label }}
                    </text>
                  }

                  <!-- Full-height interactive hit column (mouse + keyboard accessible) -->
                  <rect
                    [attr.x]="pt.hitX"
                    [attr.y]="chartTop"
                    [attr.width]="pt.hitWidth"
                    [attr.height]="chartBottom - chartTop"
                    fill="transparent"
                    tabindex="0"
                    role="button"
                    [attr.aria-label]="pt.label + ': ' + formatPrimaryValue(pt)"
                    (mouseenter)="hoveredIdx.set(idx)"
                    (focus)="hoveredIdx.set(idx)"
                    (blur)="hoveredIdx.set(null)"
                    class="cursor-pointer focus:outline-none"
                  />
                </g>
              }
            </svg>

            <!-- Summary Footer Strip -->
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#171513]/8 pt-3 text-xs">
              @if (activePoint(); as pt) {
                <span class="font-medium text-[#171513] tabular-nums">
                  <span class="text-[#947034] font-semibold">{{ pt.label }}</span> ·
                  <strong>{{ prefs.formatPrice(pt.revenue) }}</strong> ·
                  {{ pt.orders }} orders ·
                  {{ pt.visitors }} views
                </span>
              } @else {
                <span class="text-[#686259]">Hover any column to inspect period metrics.</span>
              }
              <a
                routerLink="/vendor/dashboard/analytics"
                class="inline-flex items-center gap-1 font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513]"
              >
                <span>Full Analytics</span>
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] !leading-[14px]">arrow_forward</mat-icon>
              </a>
            </div>
          </div>
        </div>

        <!-- Top Products Performance with Revenue Share Bars -->
        <div class="xl:col-span-5 rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-display text-2xl font-medium text-[#171513]">Product Performance</h2>
              <p class="text-[11px] text-[#686259]">Ranked by revenue share across live catalog</p>
            </div>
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
                <div class="py-3">
                  <div class="flex items-center gap-3.5">
                    <img
                      [src]="row.imageUrl"
                      [alt]="row.productName"
                      referrerpolicy="no-referrer"
                      class="h-11 w-11 rounded-xl object-cover bg-[#EFEAE2] shrink-0"
                    />
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-medium text-[#171513]">{{ row.productName }}</p>
                      <p class="text-xs text-[#686259] tabular-nums">
                        {{ row.unitsSold }} sold · {{ row.views3d }} 3D views · {{ row.stockTotal }} in stock
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-sm font-semibold tabular-nums text-[#171513]">
                        {{ prefs.formatPrice(row.revenue) }}
                      </p>
                      <p class="text-[11px] tabular-nums text-[#1F5E3B]">{{ row.conversionRate }}% conv.</p>
                    </div>
                  </div>
                  <!-- Proportional Revenue Share Micro-Bar -->
                  <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE2]">
                    <div
                      class="h-full rounded-full bg-[#B08948] transition-[width] duration-500 ease-out"
                      [style.width.%]="productSharePct(row.revenue)"
                    ></div>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- MONTHLY TRENDS SNAPSHOT (REVENUE, ORDERS & TRAFFIC) -->
      <section appScrollReveal [revealDelay]="40" data-testid="overview-monthly-trends" class="space-y-4">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08948]">
              Monthly Horizon
            </p>
            <h2 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
              Monthly Revenue, Orders &amp; Traffic
            </h2>
          </div>

          <div class="flex items-center gap-3">
            <div class="inline-flex rounded-xl border border-[#171513]/12 bg-[#FAF8F5] p-0.5 text-[11px]">
              <button
                type="button"
                (click)="monthlyWindow.set(6)"
                class="rounded-lg px-2.5 py-1 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                [class.bg-[#171513]]="monthlyWindow() === 6"
                [class.text-[#FAF8F5]]="monthlyWindow() === 6"
                [class.text-[#686259]]="monthlyWindow() !== 6"
              >
                6M
              </button>
              <button
                type="button"
                (click)="monthlyWindow.set(12)"
                class="rounded-lg px-2.5 py-1 font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                [class.bg-[#171513]]="monthlyWindow() === 12"
                [class.text-[#FAF8F5]]="monthlyWindow() === 12"
                [class.text-[#686259]]="monthlyWindow() !== 12"
              >
                12M
              </button>
            </div>
            <a
              routerLink="/vendor/dashboard/analytics"
              class="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#947034] hover:text-[#171513]"
            >
              <span>Full Analytics</span>
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">arrow_forward</mat-icon>
            </a>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <app-monthly-revenue-area-rechart
            [data]="monthlyTrends()"
            [title]="'Revenue Trajectory (' + monthlyWindow() + 'M)'"
          />
          <app-monthly-orders-traffic-rechart
            [data]="monthlyTrends()"
            [title]="'Orders & Traffic (' + monthlyWindow() + 'M)'"
          />
        </div>

        <app-growth-kpi-card
          [data]="monthlyTrends()"
          [windowLabel]="monthlyWindow() + 'M'"
        />
      </section>

      <!-- RECENT ORDERS QUEUE -->
      <section
        appScrollReveal
        [revealDelay]="60"
        class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-6"
      >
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
                  <tr class="transition-colors hover:bg-[#F4F1EC]/70">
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
                      {{ prefs.formatPrice(slice.subtotal) }}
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
  private readonly analyticsGenerator = inject(VendorAnalyticsGenerator);
  private readonly showroom = inject(ShowroomStore);
  protected readonly prefs = inject(PreferencesService);

  protected readonly chartLeft = CHART_LEFT;
  protected readonly chartRight = CHART_RIGHT;
  protected readonly chartTop = CHART_TOP;
  protected readonly chartBottom = CHART_BOTTOM;
  protected readonly chartViewW = CHART_VIEW_W;
  protected readonly chartViewH = CHART_VIEW_H;

  protected readonly periods: readonly AnalyticsPeriod[] = ['7d', '30d', '90d'];
  protected readonly metrics: readonly { id: OverviewChartMetric; label: string }[] = [
    { id: 'revenue', label: 'Revenue' },
    { id: 'orders', label: 'Orders' },
    { id: 'visitors', label: '3D Views' },
  ];

  protected readonly period = signal<AnalyticsPeriod>('7d');
  protected readonly monthlyWindow = signal<MonthlyWindow>(6);
  protected readonly metric = signal<OverviewChartMetric>('revenue');
  protected readonly hoveredIdx = signal<number | null>(null);

  protected readonly vendor = computed(() => this.auth.activeVendor());

  protected readonly monthlyTrends = computed(() => {
    const v = this.vendor();
    return v ? this.analyticsGenerator.getMonthlyTrends(v.id, this.monthlyWindow()) : [];
  });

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

  protected readonly liveSummary = computed(() => {
    const v = this.vendor();
    return v
      ? this.studio.getLiveOrderSummary(v.id)
      : { liveOrderCount: 0, liveRevenueUsd: 0, seededOrderCount: 0, seededRevenueUsd: 0 };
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

  protected readonly deltas = computed(() => {
    const v = this.vendor();
    return v
      ? this.studio.getPeriodDeltaSummary(v.id, this.period())
      : { revenueDeltaPct: 0, ordersDeltaPct: 0, visitorsDeltaPct: 0, aovDeltaPct: 0 };
  });

  protected readonly totalPeriodRevenue = computed(() =>
    this.salesSeries().reduce((sum, pt) => sum + pt.revenue, 0),
  );

  protected readonly totalPeriodVisitors = computed(() =>
    this.salesSeries().reduce((sum, pt) => sum + pt.visitors, 0),
  );

  protected readonly revenueSparkline = computed(() =>
    buildSparklinePath(this.salesSeries().map((s) => s.revenue), 88, 28),
  );
  protected readonly ordersSparkline = computed(() =>
    buildSparklinePath(this.salesSeries().map((s) => s.orders), 88, 28),
  );
  protected readonly visitorsSparkline = computed(() =>
    buildSparklinePath(this.salesSeries().map((s) => s.visitors), 88, 28),
  );

  protected readonly metricHeading = computed(() => {
    switch (this.metric()) {
      case 'revenue':
        return 'Revenue Velocity';
      case 'orders':
        return 'Order Volume';
      case 'visitors':
        return '3D Showroom Engagement';
    }
  });

  protected readonly chartAnimKey = computed(() => `${this.period()}-${this.metric()}`);

  private readonly metricRawValues = computed(() => {
    const m = this.metric();
    const rate = m === 'revenue' ? this.prefs.getCurrencyConfig().rateFromUsd : 1;
    return this.salesSeries().map((pt) => {
      if (m === 'revenue') return pt.revenue * rate;
      if (m === 'orders') return pt.orders;
      return pt.visitors;
    });
  });

  private readonly niceCeiling = computed(() => {
    const values = this.metricRawValues();
    const maxVal = values.length > 0 ? Math.max(...values) : 100;
    return computeNiceCeiling(maxVal);
  });

  protected readonly yAxisTicks = computed(() => {
    const m = this.metric();
    const prefix =
      m === 'revenue'
        ? this.prefs.currency() === 'ETB'
          ? 'ETB '
          : '$'
        : '';
    return buildAxisTicks(this.niceCeiling(), CHART_TOP, CHART_BOTTOM, 4, prefix);
  });

  protected readonly chartPoints = computed(() => {
    const series = this.salesSeries();
    const values = this.metricRawValues();
    if (series.length === 0) return [];
    const maxVal = this.niceCeiling();
    const step = series.length > 1 ? (CHART_RIGHT - CHART_LEFT) / (series.length - 1) : 0;
    const hitWidth = series.length > 1 ? step : CHART_RIGHT - CHART_LEFT;

    return series.map((pt, i) => {
      const val = values[i] ?? 0;
      const x = Number((CHART_LEFT + step * i).toFixed(2));
      const y = Number((CHART_BOTTOM - (val / maxVal) * (CHART_BOTTOM - CHART_TOP)).toFixed(2));
      const hitX = i === 0 ? CHART_LEFT : x - hitWidth / 2;
      const clampedW =
        i === 0 || i === series.length - 1
          ? Math.max(18, hitWidth / 2)
          : Math.max(18, hitWidth);
      return {
        ...pt,
        metricVal: val,
        x,
        y,
        hitX: Number(hitX.toFixed(2)),
        hitWidth: Number(clampedW.toFixed(2)),
      };
    });
  });

  protected readonly chartLinePath = computed(() => buildSmoothSplinePath(this.chartPoints()));

  protected readonly chartAreaPath = computed(() =>
    buildSmoothAreaPath(this.chartPoints(), CHART_BOTTOM),
  );

  protected readonly averageLineY = computed<number | null>(() => {
    const values = this.metricRawValues();
    if (values.length < 2) return null;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    if (avg <= 0) return null;
    return Number((CHART_BOTTOM - (avg / this.niceCeiling()) * (CHART_BOTTOM - CHART_TOP)).toFixed(2));
  });

  protected readonly averageLineLabel = computed(() => {
    const values = this.metricRawValues();
    if (values.length === 0) return '';
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const prefix =
      this.metric() === 'revenue'
        ? this.prefs.currency() === 'ETB'
          ? 'ETB '
          : '$'
        : '';
    return formatCompactMetric(avg, prefix);
  });

  protected readonly hoveredPoint = computed(() => {
    const idx = this.hoveredIdx();
    const pts = this.chartPoints();
    if (idx === null || idx < 0 || idx >= pts.length) return null;
    return pts[idx];
  });

  protected readonly activePoint = computed(() => {
    const hovered = this.hoveredPoint();
    if (hovered) return hovered;
    const pts = this.chartPoints();
    return pts[pts.length - 1] ?? null;
  });

  protected readonly topProducts = computed(() => {
    const v = this.vendor();
    return v ? this.studio.getProductPerformance(v.id).slice(0, 5) : [];
  });

  private readonly maxTopProductRevenue = computed(() =>
    Math.max(1, ...this.topProducts().map((r) => r.revenue)),
  );

  protected selectPeriod(next: AnalyticsPeriod): void {
    this.period.set(next);
    this.hoveredIdx.set(null);
  }

  protected selectMetric(next: OverviewChartMetric): void {
    this.metric.set(next);
    this.hoveredIdx.set(null);
  }

  protected showXLabel(idx: number): boolean {
    const len = this.chartPoints().length;
    if (len <= 8) return true;
    return idx === 0 || idx === len - 1 || idx % 2 === 0;
  }

  protected tooltipLeftPct(svgX: number): number {
    const rawPct = (svgX / CHART_VIEW_W) * 100;
    return Math.min(82, Math.max(18, rawPct));
  }

  protected formatPrimaryValue(pt: { revenue: number; orders: number; visitors: number }): string {
    switch (this.metric()) {
      case 'revenue':
        return this.prefs.formatPrice(pt.revenue);
      case 'orders':
        return `${pt.orders} orders`;
      case 'visitors':
        return `${pt.visitors.toLocaleString()} views`;
    }
  }

  protected formatDelta(pct: number): string {
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  }

  protected productSharePct(revenue: number): number {
    return Math.max(6, Math.round((revenue / this.maxTopProductRevenue()) * 100));
  }

  protected statusLabel(status: OrderFulfillmentStatus): string {
    return ORDER_STATUS_LABELS[status];
  }

  protected async quickAdvance(sliceId: string, next: OrderFulfillmentStatus): Promise<void> {
    const updated = await this.studio.updateOrderSliceStatus(sliceId, next);
    if (!updated) {
      this.showroom.notify(this.studio.studioError() ?? 'Could not update order status.');
      return;
    }
    this.showroom.notify(`Order updated to ${ORDER_STATUS_LABELS[next]}.`);
  }
}
