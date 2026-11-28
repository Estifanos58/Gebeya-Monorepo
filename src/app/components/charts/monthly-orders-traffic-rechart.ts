import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { PreferencesService } from '../../services/preferences';
import { MonthlyVendorTrendPoint } from '../../services/vendor-analytics-generator';
import {
  buildAxisTicks,
  buildSmoothSplinePath,
  computeNiceCeiling,
} from '../../utils/chart-geometry';

const VIEW_W = 640;
const VIEW_H = 248;
const PAD_LEFT = 48;
const PAD_RIGHT = 588;
const PAD_TOP = 24;
const PAD_BOTTOM = 204;

/**
 * Recharts-inspired ComposedChart (`Bar` + `Line` + dual `YAxis` + interactive `Legend` & `Tooltip`)
 * visualizing monthly Orders volume alongside Storefront Traffic velocity.
 */
@Component({
  selector: 'app-monthly-orders-traffic-rechart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-testid="rechart-monthly-orders-traffic"
      class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 sm:p-6"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
            Monthly Orders &amp; Traffic
          </p>
          <h3 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
            {{ title() }}
          </h3>
          <p class="text-xs text-[#686259]">
            Toggle legend series to isolate monthly orders, total visits, or 3D showroom traffic.
          </p>
        </div>

        <!-- Interactive Recharts-style Legend -->
        <div class="flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            (click)="showOrders.set(!showOrders())"
            data-testid="rechart-legend-orders"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-opacity cursor-pointer"
            [class.border-[#171513]/20]="showOrders()"
            [class.bg-[#F4F1EC]]="showOrders()"
            [class.border-[#171513]/10]="!showOrders()"
            [class.opacity-45]="!showOrders()"
          >
            <span class="h-2.5 w-2.5 rounded-xs bg-[#171513]"></span>
            <span class="text-[#171513]">Orders</span>
          </button>

          <button
            type="button"
            (click)="showTraffic.set(!showTraffic())"
            data-testid="rechart-legend-traffic"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-opacity cursor-pointer"
            [class.border-[#B08948]/40]="showTraffic()"
            [class.bg-[#F4F1EC]]="showTraffic()"
            [class.border-[#171513]/10]="!showTraffic()"
            [class.opacity-45]="!showTraffic()"
          >
            <span class="h-0.5 w-3.5 rounded-full bg-[#B08948]"></span>
            <span class="text-[#171513]">Total Traffic</span>
          </button>

          <button
            type="button"
            (click)="show3dTraffic.set(!show3dTraffic())"
            data-testid="rechart-legend-3d"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-opacity cursor-pointer"
            [class.border-[#4F5A45]/40]="show3dTraffic()"
            [class.bg-[#F4F1EC]]="show3dTraffic()"
            [class.border-[#171513]/10]="!show3dTraffic()"
            [class.opacity-45]="!show3dTraffic()"
          >
            <span class="h-0.5 w-3.5 rounded-full bg-[#4F5A45]"></span>
            <span class="text-[#171513]">3D Studio</span>
          </button>
        </div>
      </div>

      <div class="relative mt-5" (mouseleave)="hoveredIdx.set(null)">
        <!-- Floating Composed Tooltip -->
        @if (hoveredItem(); as tip) {
          <div
            role="status"
            aria-live="polite"
            class="pointer-events-none absolute top-0 z-20 w-56 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
            [style.left.%]="tooltipLeftPct(tip.cx)"
          >
            <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
              <span>{{ tip.fullLabel }}</span>
              <span class="tabular-nums">{{ tip.conversionRatePct }}% conv</span>
            </div>
            <div class="mt-2 space-y-1 text-[11px] tabular-nums">
              <div class="flex items-center justify-between">
                <span class="text-[#B8AFA3]">Orders</span>
                <strong class="text-[#FAF8F5]">{{ tip.orders }}</strong>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#B8AFA3]">Total Traffic</span>
                <strong class="text-[#E4C992]">{{ tip.traffic.toLocaleString() }}</strong>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#B8AFA3]">3D Studio Visits</span>
                <strong class="text-[#A8B899]">{{ tip.studio3dTraffic.toLocaleString() }}</strong>
              </div>
              <div class="flex items-center justify-between border-t border-white/10 pt-1">
                <span class="text-[#B8AFA3]">Revenue</span>
                <strong class="text-[#FAF8F5]">{{ prefs.formatPrice(tip.revenue) }}</strong>
              </div>
            </div>
          </div>
        }

        <svg
          [attr.viewBox]="'0 0 ' + viewW + ' ' + viewH"
          class="h-60 w-full select-none overflow-visible"
          role="img"
          aria-label="Monthly orders and traffic composed chart"
        >
          <!-- Left YAxis (Orders) & CartesianGrid -->
          @for (tick of leftAxisTicks(); track tick.y) {
            <line
              [attr.x1]="padLeft"
              [attr.y1]="tick.y"
              [attr.x2]="padRight"
              [attr.y2]="tick.y"
              stroke="#171513"
              [attr.stroke-opacity]="tick.value === 0 ? 0.16 : 0.07"
              [attr.stroke-dasharray]="tick.value === 0 ? null : '3 4'"
            />
            <text
              [attr.x]="padLeft - 8"
              [attr.y]="tick.y + 3"
              text-anchor="end"
              class="fill-[#686259] text-[10px] tabular-nums"
            >
              {{ tick.label }}
            </text>
          }

          <!-- Right YAxis (Traffic) -->
          @for (rtick of rightAxisTicks(); track rtick.y) {
            <text
              [attr.x]="padRight + 8"
              [attr.y]="rtick.y + 3"
              text-anchor="start"
              class="fill-[#947034] text-[10px] tabular-nums"
            >
              {{ rtick.label }}
            </text>
          }

          <!-- Orders Bars -->
          @if (showOrders()) {
            @for (bar of plottedBars(); track bar.monthKey; let idx = $index) {
              <rect
                [attr.x]="bar.x"
                [attr.y]="bar.y"
                [attr.width]="bar.width"
                [attr.height]="bar.height"
                rx="5"
                [attr.fill]="hoveredIdx() === idx ? '#B08948' : '#171513'"
                [attr.fill-opacity]="hoveredIdx() === null || hoveredIdx() === idx ? 0.86 : 0.34"
                class="transition-all duration-200"
              />
            }
          }

          <!-- Total Traffic Line -->
          @if (showTraffic() && trafficLinePath()) {
            <path
              [attr.d]="trafficLinePath()"
              fill="none"
              stroke="#B08948"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="chart-line-draw"
            />
            @for (bar of plottedBars(); track bar.monthKey; let idx = $index) {
              <circle
                [attr.cx]="bar.cx"
                [attr.cy]="bar.trafficY"
                [attr.r]="hoveredIdx() === idx ? 4.8 : 3"
                [attr.fill]="hoveredIdx() === idx ? '#171513' : '#FAF8F5'"
                stroke="#B08948"
                stroke-width="2"
              />
            }
          }

          <!-- 3D Studio Traffic Line -->
          @if (show3dTraffic() && studio3dLinePath()) {
            <path
              [attr.d]="studio3dLinePath()"
              fill="none"
              stroke="#4F5A45"
              stroke-width="2"
              stroke-dasharray="5 3"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            @for (bar of plottedBars(); track bar.monthKey; let idx = $index) {
              <circle
                [attr.cx]="bar.cx"
                [attr.cy]="bar.studio3dY"
                [attr.r]="hoveredIdx() === idx ? 4 : 2.5"
                fill="#FAF8F5"
                stroke="#4F5A45"
                stroke-width="1.8"
              />
            }
          }

          <!-- XAxis Labels & Full-Column Hit Targets -->
          @for (bar of plottedBars(); track bar.monthKey; let idx = $index) {
            <text
              [attr.x]="bar.cx"
              [attr.y]="viewH - 12"
              text-anchor="middle"
              class="text-[10px]"
              [class.fill-[#171513]]="hoveredIdx() === idx"
              [class.font-semibold]="hoveredIdx() === idx"
              [class.fill-[#686259]]="hoveredIdx() !== idx"
            >
              {{ bar.monthLabel }}
            </text>
            <rect
              [attr.x]="bar.slotX"
              [attr.y]="padTop"
              [attr.width]="bar.slotWidth"
              [attr.height]="padBottom - padTop"
              fill="transparent"
              class="cursor-pointer outline-none"
              tabindex="0"
              role="button"
              [attr.aria-label]="bar.fullLabel + ': ' + bar.orders + ' orders, ' + bar.traffic + ' visits'"
              (mouseenter)="hoveredIdx.set(idx)"
              (focus)="hoveredIdx.set(idx)"
              (blur)="hoveredIdx.set(null)"
            />
          }
        </svg>
      </div>
    </div>
  `,
})
export class MonthlyOrdersTrafficRechart {
  protected readonly prefs = inject(PreferencesService);

  readonly data = input.required<readonly MonthlyVendorTrendPoint[]>();
  readonly title = input<string>('Orders Volume vs. Storefront Traffic');

  protected readonly viewW = VIEW_W;
  protected readonly viewH = VIEW_H;
  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly padTop = PAD_TOP;
  protected readonly padBottom = PAD_BOTTOM;

  protected readonly showOrders = signal<boolean>(true);
  protected readonly showTraffic = signal<boolean>(true);
  protected readonly show3dTraffic = signal<boolean>(true);
  protected readonly hoveredIdx = signal<number | null>(null);

  private readonly ordersCeiling = computed(() => {
    const vals = this.data().map((d) => d.orders);
    return computeNiceCeiling(vals.length > 0 ? Math.max(...vals) : 10);
  });

  private readonly trafficCeiling = computed(() => {
    const vals = this.data().map((d) => d.traffic);
    return computeNiceCeiling(vals.length > 0 ? Math.max(...vals) : 100);
  });

  protected readonly leftAxisTicks = computed(() =>
    buildAxisTicks(this.ordersCeiling(), PAD_TOP, PAD_BOTTOM, 4, ''),
  );

  protected readonly rightAxisTicks = computed(() =>
    buildAxisTicks(this.trafficCeiling(), PAD_TOP, PAD_BOTTOM, 4, ''),
  );

  protected readonly plottedBars = computed(() => {
    const rows = this.data();
    if (rows.length === 0) return [];
    const ordCeil = this.ordersCeiling();
    const trafCeil = this.trafficCeiling();
    const usableW = PAD_RIGHT - PAD_LEFT;
    const slotW = usableW / rows.length;
    const barW = Math.min(34, Math.max(12, slotW * 0.52));

    return rows.map((d, i) => {
      const h = Math.max(6, Math.round((d.orders / ordCeil) * (PAD_BOTTOM - PAD_TOP)));
      const slotX = PAD_LEFT + i * slotW;
      const x = slotX + (slotW - barW) / 2;
      const cx = slotX + slotW / 2;
      const trafficY = PAD_BOTTOM - (d.traffic / trafCeil) * (PAD_BOTTOM - PAD_TOP);
      const studio3dY = PAD_BOTTOM - (d.studio3dTraffic / trafCeil) * (PAD_BOTTOM - PAD_TOP);

      return {
        ...d,
        slotX: Number(slotX.toFixed(2)),
        slotWidth: Number(slotW.toFixed(2)),
        x: Number(x.toFixed(2)),
        y: PAD_BOTTOM - h,
        width: Number(barW.toFixed(2)),
        height: h,
        cx: Number(cx.toFixed(2)),
        trafficY: Number(trafficY.toFixed(2)),
        studio3dY: Number(studio3dY.toFixed(2)),
      };
    });
  });

  protected readonly trafficLinePath = computed(() =>
    buildSmoothSplinePath(
      this.plottedBars().map((b) => ({ x: b.cx, y: b.trafficY })),
      PAD_TOP,
      PAD_BOTTOM,
    ),
  );

  protected readonly studio3dLinePath = computed(() =>
    buildSmoothSplinePath(
      this.plottedBars().map((b) => ({ x: b.cx, y: b.studio3dY })),
      PAD_TOP,
      PAD_BOTTOM,
    ),
  );

  protected readonly hoveredItem = computed(() => {
    const idx = this.hoveredIdx();
    const bars = this.plottedBars();
    if (idx === null || idx < 0 || idx >= bars.length) return null;
    return bars[idx];
  });

  protected tooltipLeftPct(svgX: number): number {
    const rawPct = (svgX / VIEW_W) * 100;
    return Math.max(20, Math.min(80, rawPct));
  }
}
