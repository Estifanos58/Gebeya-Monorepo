import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PreferencesService } from '../../services/preferences';
import { MonthlyVendorTrendPoint } from '../../services/vendor-analytics-generator';
import { buildSmoothSplinePath } from '../../utils/chart-geometry';

const VIEW_W = 560;
const VIEW_H = 196;
const PAD_LEFT = 46;
const PAD_RIGHT = 542;
const PAD_TOP = 18;
const PAD_BOTTOM = 158;

interface GrowthAxisTick {
  value: number;
  y: number;
  label: string;
}

/**
 * Executive 'Growth KPI' card displaying percentage-based month-over-month (MoM)
 * revenue growth with a dedicated secondary line chart, 0% baseline reference line,
 * and interactive monthly hover tooltips.
 */
@Component({
  selector: 'app-growth-kpi-card',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      data-testid="vendor-growth-kpi-card"
      class="flex flex-col justify-between rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 sm:p-6"
    >
      <!-- KPI Header -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] !leading-[15px]">trending_up</mat-icon>
            <span>Growth KPI · {{ windowLabel() }}</span>
          </div>
          <h3 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
            MoM Revenue Growth
          </h3>
          <p class="text-xs text-[#686259]">
            Percentage-based month-over-month revenue trajectory against 0% baseline.
          </p>
        </div>

        @if (activePoint(); as focus) {
          <div class="text-right">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#686259]">
              {{ focus.fullLabel }}
            </p>
            <p
              data-testid="growth-kpi-headline-pct"
              class="font-display text-3xl font-medium tabular-nums"
              [class.text-[#1F5E3B]]="focus.revenueMomPct >= 0"
              [class.text-[#9A3412]]="focus.revenueMomPct < 0"
            >
              {{ formatSignedPct(focus.revenueMomPct) }}
            </p>
            <p class="text-[11px] text-[#686259] tabular-nums">
              {{ prefs.formatPrice(focus.revenue) }} gross
            </p>
          </div>
        }
      </div>

      <!-- Secondary Line Chart -->
      <div class="relative mt-5" (mouseleave)="hoveredIdx.set(null)">
        @if (hoveredPoint(); as tip) {
          <div
            role="status"
            aria-live="polite"
            class="pointer-events-none absolute top-0 z-20 w-48 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
            [style.left.%]="tooltipLeftPct(tip.x)"
          >
            <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
              <span>{{ tip.fullLabel }}</span>
              <span>MoM</span>
            </div>
            <p
              class="mt-1 font-display text-xl font-medium tabular-nums"
              [class.text-[#86EFAC]]="tip.revenueMomPct >= 0"
              [class.text-[#FCA5A5]]="tip.revenueMomPct < 0"
            >
              {{ formatSignedPct(tip.revenueMomPct) }}
            </p>
            <div class="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] text-[#B8AFA3] tabular-nums">
              <span>Revenue</span>
              <strong class="text-[#FAF8F5]">{{ prefs.formatPrice(tip.revenue) }}</strong>
            </div>
          </div>
        }

        <svg
          [attr.viewBox]="'0 0 ' + viewW + ' ' + viewH"
          class="h-48 w-full select-none overflow-visible"
          role="img"
          aria-label="Month-over-month revenue growth percentage line chart"
          data-testid="growth-kpi-line-chart"
        >
          <!-- Signed Percentage Y-Axis Gridlines & Labels -->
          @for (tick of yAxisTicks(); track tick.value) {
            <line
              [attr.x1]="padLeft"
              [attr.y1]="tick.y"
              [attr.x2]="padRight"
              [attr.y2]="tick.y"
              [attr.stroke]="tick.value === 0 ? '#171513' : '#171513'"
              [attr.stroke-opacity]="tick.value === 0 ? 0.28 : 0.07"
              [attr.stroke-width]="tick.value === 0 ? 1.2 : 1"
              [attr.stroke-dasharray]="tick.value === 0 ? '4 3' : '2 4'"
            />
            <text
              [attr.x]="padLeft - 8"
              [attr.y]="tick.y + 3"
              text-anchor="end"
              class="text-[10px] tabular-nums"
              [class.fill-[#171513]]="tick.value === 0"
              [class.font-semibold]="tick.value === 0"
              [class.fill-[#686259]]="tick.value !== 0"
            >
              {{ tick.label }}
            </text>
          }

          <!-- Average MoM Reference Line -->
          @if (avgLineY(); as avgY) {
            <line
              [attr.x1]="padLeft"
              [attr.y1]="avgY"
              [attr.x2]="padRight"
              [attr.y2]="avgY"
              stroke="#B08948"
              stroke-opacity="0.55"
              stroke-width="1"
              stroke-dasharray="3 3"
            />
            <text
              [attr.x]="padRight"
              [attr.y]="avgY - 4"
              text-anchor="end"
              class="fill-[#947034] text-[9px] font-semibold uppercase tracking-[0.08em]"
            >
              Avg {{ formatSignedPct(averageMomPct()) }}
            </text>
          }

          <!-- Secondary MoM Line Spline -->
          @if (linePath()) {
            <path
              [attr.d]="linePath()"
              fill="none"
              stroke="#171513"
              stroke-width="2.25"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="chart-line-draw"
            />
          }

          <!-- Vertical Hover Cursor -->
          @if (hoveredPoint(); as h) {
            <line
              [attr.x1]="h.x"
              [attr.y1]="padTop"
              [attr.x2]="h.x"
              [attr.y2]="padBottom"
              stroke="#B08948"
              stroke-opacity="0.45"
              stroke-dasharray="3 3"
            />
          }

          <!-- Monthly Growth Data Points, X-Axis Labels & Full-Column Hit Targets -->
          @for (pt of plottedPoints(); track pt.monthKey; let idx = $index) {
            @if (hoveredIdx() === idx) {
              <circle
                [attr.cx]="pt.x"
                [attr.cy]="pt.y"
                r="8.5"
                [attr.fill]="pt.revenueMomPct >= 0 ? '#1F5E3B' : '#9A3412'"
                fill-opacity="0.16"
              />
            }
            <circle
              [attr.cx]="pt.x"
              [attr.cy]="pt.y"
              [attr.r]="hoveredIdx() === idx ? 4.8 : 3.4"
              [attr.fill]="hoveredIdx() === idx ? (pt.revenueMomPct >= 0 ? '#1F5E3B' : '#9A3412') : '#FAF8F5'"
              [attr.stroke]="pt.revenueMomPct >= 0 ? '#1F5E3B' : '#9A3412'"
              stroke-width="2"
            />
            <text
              [attr.x]="pt.x"
              [attr.y]="viewH - 12"
              text-anchor="middle"
              class="text-[10px]"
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
              [attr.aria-label]="pt.fullLabel + ' MoM growth: ' + formatSignedPct(pt.revenueMomPct)"
              (mouseenter)="hoveredIdx.set(idx)"
              (focus)="hoveredIdx.set(idx)"
              (blur)="hoveredIdx.set(null)"
            />
          }
        </svg>
      </div>

      <!-- Compact Growth Breakdown Footer -->
      <div class="mt-4 grid grid-cols-3 gap-2 border-t border-[#171513]/8 pt-3.5 text-xs">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Avg MoM</p>
          <p
            class="mt-0.5 font-semibold tabular-nums"
            [class.text-[#1F5E3B]]="averageMomPct() >= 0"
            [class.text-[#9A3412]]="averageMomPct() < 0"
          >
            {{ formatSignedPct(averageMomPct()) }}
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Positive Months</p>
          <p class="mt-0.5 font-semibold tabular-nums text-[#171513]">
            {{ positiveMonthsCount() }} / {{ data().length }}
          </p>
        </div>
        <div class="text-right">
          <p class="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#686259]">Strongest MoM</p>
          <p class="mt-0.5 font-semibold tabular-nums text-[#1F5E3B]">
            {{ strongestMonthLabel() }}
          </p>
        </div>
      </div>
    </article>
  `,
})
export class GrowthKpiCard {
  protected readonly prefs = inject(PreferencesService);

  readonly data = input.required<readonly MonthlyVendorTrendPoint[]>();
  readonly windowLabel = input<string>('12M');

  protected readonly viewW = VIEW_W;
  protected readonly viewH = VIEW_H;
  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly padTop = PAD_TOP;
  protected readonly padBottom = PAD_BOTTOM;

  protected readonly hoveredIdx = signal<number | null>(null);

  private readonly scaleBounds = computed<{ min: number; max: number }>(() => {
    const vals = this.data().map((d) => d.revenueMomPct);
    if (vals.length === 0) return { min: -10, max: 10 };
    const rawMin = Math.min(0, ...vals);
    const rawMax = Math.max(0, ...vals);
    const maxAbs = Math.max(10, Math.abs(rawMin), Math.abs(rawMax));
    const step = maxAbs <= 15 ? 5 : maxAbs <= 35 ? 10 : 15;
    const niceMax = Math.ceil((Math.max(step, rawMax) * 1.15) / step) * step;
    const niceMin = -Math.ceil((Math.max(step, Math.abs(rawMin)) * 1.15) / step) * step;
    return { min: niceMin, max: niceMax };
  });

  protected readonly yAxisTicks = computed<GrowthAxisTick[]>(() => {
    const { min, max } = this.scaleBounds();
    const span = Math.max(1, max - min);
    const values = [min, Math.round(min / 2), 0, Math.round(max / 2), max];
    const uniqueValues = Array.from(new Set(values)).sort((a, b) => a - b);

    return uniqueValues.map((value) => {
      const ratio = (value - min) / span;
      const y = Number((PAD_BOTTOM - ratio * (PAD_BOTTOM - PAD_TOP)).toFixed(1));
      const label = value > 0 ? `+${value}%` : `${value}%`;
      return { value, y, label };
    });
  });

  protected readonly plottedPoints = computed(() => {
    const rows = this.data();
    if (rows.length === 0) return [];
    const { min, max } = this.scaleBounds();
    const span = Math.max(1, max - min);
    const step = rows.length > 1 ? (PAD_RIGHT - PAD_LEFT) / (rows.length - 1) : 0;
    const hitW = rows.length > 1 ? step : PAD_RIGHT - PAD_LEFT;

    return rows.map((pt, i) => {
      const x = Number((PAD_LEFT + step * i).toFixed(2));
      const ratio = (pt.revenueMomPct - min) / span;
      const y = Number((PAD_BOTTOM - ratio * (PAD_BOTTOM - PAD_TOP)).toFixed(2));
      const hitX = i === 0 ? PAD_LEFT : x - hitW / 2;
      const hitWidth = i === 0 || i === rows.length - 1 ? Math.max(18, hitW / 2) : Math.max(18, hitW);
      return { ...pt, x, y, hitX: Number(hitX.toFixed(2)), hitWidth: Number(hitWidth.toFixed(2)) };
    });
  });

  protected readonly linePath = computed(() =>
    buildSmoothSplinePath(this.plottedPoints(), PAD_TOP, PAD_BOTTOM, 0.2),
  );

  protected readonly averageMomPct = computed<number>(() => {
    const rows = this.data();
    if (rows.length === 0) return 0;
    const avg = rows.reduce((sum, pt) => sum + pt.revenueMomPct, 0) / rows.length;
    return Number(avg.toFixed(1));
  });

  protected readonly avgLineY = computed<number | null>(() => {
    const rows = this.data();
    if (rows.length < 2) return null;
    const { min, max } = this.scaleBounds();
    const span = Math.max(1, max - min);
    const ratio = (this.averageMomPct() - min) / span;
    return Number((PAD_BOTTOM - ratio * (PAD_BOTTOM - PAD_TOP)).toFixed(2));
  });

  protected readonly positiveMonthsCount = computed<number>(() =>
    this.data().filter((d) => d.revenueMomPct >= 0).length,
  );

  protected readonly strongestMonthLabel = computed<string>(() => {
    const rows = this.data();
    if (rows.length === 0) return '—';
    let best = rows[0];
    for (const pt of rows) {
      if (pt.revenueMomPct > best.revenueMomPct) best = pt;
    }
    return `${best.monthLabel} (${this.formatSignedPct(best.revenueMomPct)})`;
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

  protected formatSignedPct(val: number): string {
    return `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;
  }

  protected tooltipLeftPct(svgX: number): number {
    const rawPct = (svgX / VIEW_W) * 100;
    return Math.max(18, Math.min(82, rawPct));
  }
}
