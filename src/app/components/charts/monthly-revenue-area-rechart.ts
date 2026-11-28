import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { PreferencesService } from '../../services/preferences';
import { MonthlyVendorTrendPoint } from '../../services/vendor-analytics-generator';
import {
  buildAxisTicks,
  buildSmoothAreaPath,
  buildSmoothSplinePath,
  computeNiceCeiling,
  formatCompactMetric,
} from '../../utils/chart-geometry';

const VIEW_W = 640;
const VIEW_H = 246;
const PAD_LEFT = 58;
const PAD_RIGHT = 620;
const PAD_TOP = 24;
const PAD_BOTTOM = 204;

/**
 * Recharts-inspired declarative AreaChart component (`ResponsiveContainer` + `CartesianGrid` +
 * `XAxis` + `YAxis` + `ReferenceLine` + `Area` + interactive `Tooltip`) tailored for
 * monthly vendor revenue trends in Gebeya's warm alabaster, obsidian, and brass palette.
 */
@Component({
  selector: 'app-monthly-revenue-area-rechart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-testid="rechart-monthly-revenue"
      class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 sm:p-6"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
            Monthly Revenue Trend
          </p>
          <h3 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
            {{ title() }}
          </h3>
          <p class="text-xs text-[#686259]">
            {{ subtitle() }}
          </p>
        </div>

        @if (activePoint(); as focus) {
          <div class="text-right">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ focus.fullLabel }}
            </p>
            <p class="font-display text-2xl font-medium tabular-nums text-[#171513]">
              {{ prefs.formatPrice(focus.revenue) }}
            </p>
            <p
              class="text-[11px] font-semibold tabular-nums"
              [class.text-[#1F5E3B]]="focus.revenueMomPct >= 0"
              [class.text-[#9A3412]]="focus.revenueMomPct < 0"
            >
              {{ focus.revenueMomPct >= 0 ? '+' : '' }}{{ focus.revenueMomPct }}% MoM
            </p>
          </div>
        }
      </div>

      <div class="relative mt-5" (mouseleave)="hoveredIdx.set(null)">
        <!-- Recharts-style Interactive Floating Tooltip -->
        @if (hoveredPoint(); as tip) {
          <div
            role="status"
            aria-live="polite"
            class="pointer-events-none absolute top-0 z-20 w-52 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
            [style.left.%]="tooltipLeftPct(tip.x)"
          >
            <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
              <span>{{ tip.fullLabel }}</span>
              <span class="tabular-nums">{{ tip.revenueMomPct >= 0 ? '+' : '' }}{{ tip.revenueMomPct }}%</span>
            </div>
            <p class="mt-1 font-display text-xl font-medium tabular-nums">
              {{ prefs.formatPrice(tip.revenue) }}
            </p>
            <div class="mt-1.5 grid grid-cols-2 gap-2 border-t border-white/10 pt-1.5 text-[10px] text-[#B8AFA3] tabular-nums">
              <span>{{ tip.orders }} orders</span>
              <span class="text-right">{{ tip.traffic.toLocaleString() }} visits</span>
            </div>
            @if (tip.includesLiveSessionOrders) {
              <p class="mt-1 text-[9px] uppercase tracking-[0.12em] text-[#E4C992]">
                Includes live session checkout
              </p>
            }
          </div>
        }

        <svg
          [attr.viewBox]="'0 0 ' + viewW + ' ' + viewH"
          class="h-60 w-full select-none overflow-visible"
          role="img"
          aria-label="Monthly vendor revenue area chart"
        >
          <defs>
            <linearGradient id="rechartRevAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#B08948" stop-opacity="0.34" />
              <stop offset="68%" stop-color="#B08948" stop-opacity="0.08" />
              <stop offset="100%" stop-color="#B08948" stop-opacity="0" />
            </linearGradient>
          </defs>

          <!-- CartesianGrid & YAxis -->
          @for (tick of yAxisTicks(); track tick.y) {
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

          <!-- Average ReferenceLine -->
          @if (averageLineY(); as avgY) {
            <line
              [attr.x1]="padLeft"
              [attr.y1]="avgY"
              [attr.x2]="padRight"
              [attr.y2]="avgY"
              stroke="#947034"
              stroke-opacity="0.52"
              stroke-width="1"
              stroke-dasharray="4 4"
            />
            <text
              [attr.x]="padRight"
              [attr.y]="avgY - 4"
              text-anchor="end"
              class="fill-[#947034] text-[9px] font-semibold uppercase tracking-[0.08em]"
            >
              Avg {{ averageLabel() }}
            </text>
          }

          <!-- Area Fill & Monotone Spline Stroke -->
          @if (areaPath()) {
            <path [attr.d]="areaPath()" fill="url(#rechartRevAreaGrad)" class="chart-area-reveal" />
          }
          @if (linePath()) {
            <path
              [attr.d]="linePath()"
              fill="none"
              stroke="#947034"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="chart-line-draw"
            />
          }

          <!-- Hover Vertical Cursor -->
          @if (hoveredPoint(); as h) {
            <line
              [attr.x1]="h.x"
              [attr.y1]="padTop"
              [attr.x2]="h.x"
              [attr.y2]="padBottom"
              stroke="#171513"
              stroke-opacity="0.24"
              stroke-dasharray="3 3"
            />
          }

          <!-- Data Nodes, XAxis Labels & Full-Column Hit Targets -->
          @for (pt of plottedPoints(); track pt.monthKey; let idx = $index) {
            @if (hoveredIdx() === idx) {
              <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="9" fill="#B08948" fill-opacity="0.2" />
            }
            <circle
              [attr.cx]="pt.x"
              [attr.cy]="pt.y"
              [attr.r]="hoveredIdx() === idx ? 5 : 3.2"
              [attr.fill]="hoveredIdx() === idx ? '#171513' : '#FAF8F5'"
              stroke="#947034"
              stroke-width="2"
            />
            <text
              [attr.x]="pt.x"
              [attr.y]="viewH - 12"
              text-anchor="middle"
              class="text-[10px] transition-colors"
              [class.fill-[#171513]]="hoveredIdx() === idx"
              [class.font-semibold]="hoveredIdx() === idx"
              [class.fill-[#686259]]="hoveredIdx() !== idx"
            >
              {{ pt.monthLabel }}
            </text>
            <rect
              [attr.x]="pt.hitX"
              [attr.y]="padTop"
              [attr.width]="pt.hitWidth"
              [attr.height]="padBottom - padTop"
              fill="transparent"
              class="cursor-pointer outline-none"
              tabindex="0"
              role="button"
              [attr.aria-label]="pt.fullLabel + ': ' + prefs.formatPrice(pt.revenue)"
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
export class MonthlyRevenueAreaRechart {
  protected readonly prefs = inject(PreferencesService);

  readonly data = input.required<readonly MonthlyVendorTrendPoint[]>();
  readonly title = input<string>('Gross Monthly Revenue');
  readonly subtitle = input<string>('Smooth spline area chart with monthly average benchmark.');

  protected readonly viewW = VIEW_W;
  protected readonly viewH = VIEW_H;
  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly padTop = PAD_TOP;
  protected readonly padBottom = PAD_BOTTOM;

  protected readonly hoveredIdx = signal<number | null>(null);

  private readonly scaledValues = computed(() => {
    const rate = this.prefs.getCurrencyConfig().rateFromUsd;
    return this.data().map((d) => d.revenue * rate);
  });

  private readonly ceiling = computed(() => {
    const vals = this.scaledValues();
    return computeNiceCeiling(vals.length > 0 ? Math.max(...vals) : 1000);
  });

  protected readonly yAxisTicks = computed(() => {
    const prefix = this.prefs.currency() === 'ETB' ? 'ETB ' : '$';
    return buildAxisTicks(this.ceiling(), PAD_TOP, PAD_BOTTOM, 4, prefix);
  });

  protected readonly plottedPoints = computed(() => {
    const rows = this.data();
    const vals = this.scaledValues();
    if (rows.length === 0) return [];
    const maxVal = this.ceiling();
    const step = rows.length > 1 ? (PAD_RIGHT - PAD_LEFT) / (rows.length - 1) : 0;
    const hitW = rows.length > 1 ? step : PAD_RIGHT - PAD_LEFT;

    return rows.map((pt, i) => {
      const x = Number((PAD_LEFT + step * i).toFixed(2));
      const y = Number((PAD_BOTTOM - ((vals[i] ?? 0) / maxVal) * (PAD_BOTTOM - PAD_TOP)).toFixed(2));
      const hitX = i === 0 ? PAD_LEFT : x - hitW / 2;
      const hitWidth = i === 0 || i === rows.length - 1 ? Math.max(18, hitW / 2) : Math.max(18, hitW);
      return { ...pt, x, y, hitX: Number(hitX.toFixed(2)), hitWidth: Number(hitWidth.toFixed(2)) };
    });
  });

  protected readonly linePath = computed(() =>
    buildSmoothSplinePath(this.plottedPoints(), PAD_TOP, PAD_BOTTOM),
  );

  protected readonly areaPath = computed(() =>
    buildSmoothAreaPath(this.plottedPoints(), PAD_BOTTOM, PAD_TOP),
  );

  protected readonly averageLineY = computed<number | null>(() => {
    const vals = this.scaledValues();
    if (vals.length < 2) return null;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (avg <= 0) return null;
    return Number((PAD_BOTTOM - (avg / this.ceiling()) * (PAD_BOTTOM - PAD_TOP)).toFixed(2));
  });

  protected readonly averageLabel = computed(() => {
    const vals = this.scaledValues();
    if (vals.length === 0) return '';
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const prefix = this.prefs.currency() === 'ETB' ? 'ETB ' : '$';
    return formatCompactMetric(avg, prefix);
  });

  protected readonly hoveredPoint = computed(() => {
    const idx = this.hoveredIdx();
    const pts = this.plottedPoints();
    if (idx === null || idx < 0 || idx >= pts.length) return null;
    return pts[idx];
  });

  protected readonly activePoint = computed(() => {
    const hovered = this.hoveredPoint();
    if (hovered) return hovered;
    const pts = this.plottedPoints();
    return pts[pts.length - 1] ?? null;
  });

  protected tooltipLeftPct(svgX: number): number {
    const rawPct = (svgX / VIEW_W) * 100;
    return Math.max(18, Math.min(82, rawPct));
  }
}
