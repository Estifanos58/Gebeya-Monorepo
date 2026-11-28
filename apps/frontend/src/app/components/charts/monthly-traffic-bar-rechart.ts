import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MonthlyVendorTrendPoint } from '../../services/vendor-analytics-generator';
import { buildAxisTicks, computeNiceCeiling } from '../../utils/chart-geometry';

const VIEW_W = 640;
const VIEW_H = 236;
const PAD_LEFT = 48;
const PAD_RIGHT = 622;
const PAD_TOP = 20;
const PAD_BOTTOM = 194;

/**
 * Recharts-inspired Stacked BarChart component visualizing monthly Storefront Traffic
 * segmented into 3D Showroom Studio visits, Organic Marketplace discovery, and Returning Collectors.
 */
@Component({
  selector: 'app-monthly-traffic-bar-rechart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-testid="rechart-monthly-traffic-channels"
      class="rounded-2xl border border-[#171513]/10 bg-[#FAF8F5] p-5 sm:p-6"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B08948]">
            Traffic Acquisition Mix
          </p>
          <h3 class="mt-0.5 font-display text-2xl font-medium text-[#171513]">
            Monthly Traffic Channels
          </h3>
          <p class="text-xs text-[#686259]">
            Stacked monthly sessions across 3D Showroom, Organic Discovery, and Returning Collectors.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-[11px] text-[#524C44]">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#171513]"></span>
            3D Showroom
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#B08948]"></span>
            Organic
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[#4F5A45]"></span>
            Returning
          </span>
        </div>
      </div>

      <div class="relative mt-5" (mouseleave)="hoveredIdx.set(null)">
        @if (hoveredBar(); as tip) {
          <div
            role="status"
            aria-live="polite"
            class="pointer-events-none absolute top-0 z-20 w-52 -translate-x-1/2 rounded-xl border border-[#E4C992]/30 bg-[#171513] px-3.5 py-2.5 text-[#FAF8F5] shadow-md transition-[left] duration-150 ease-out"
            [style.left.%]="tooltipLeftPct(tip.cx)"
          >
            <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#E4C992]">
              <span>{{ tip.fullLabel }}</span>
              <span class="tabular-nums">{{ tip.traffic.toLocaleString() }} total</span>
            </div>
            <div class="mt-1.5 space-y-1 text-[11px] tabular-nums">
              <div class="flex justify-between">
                <span class="text-[#B8AFA3]">3D Showroom</span>
                <span>{{ tip.studio3dTraffic.toLocaleString() }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-[#B8AFA3]">Organic</span>
                <span class="text-[#E4C992]">{{ tip.organicTraffic.toLocaleString() }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-[#B8AFA3]">Returning</span>
                <span class="text-[#A8B899]">{{ tip.returningTraffic.toLocaleString() }}</span>
              </div>
            </div>
          </div>
        }

        <svg
          [attr.viewBox]="'0 0 ' + viewW + ' ' + viewH"
          class="h-56 w-full select-none overflow-visible"
          role="img"
          aria-label="Monthly stacked traffic channel bar chart"
        >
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

          @for (bar of stackedBars(); track bar.monthKey; let idx = $index) {
            <g [attr.opacity]="hoveredIdx() === null || hoveredIdx() === idx ? 1 : 0.42">
              <!-- Bottom segment: 3D Showroom -->
              <rect
                [attr.x]="bar.x"
                [attr.y]="bar.y3d"
                [attr.width]="bar.width"
                [attr.height]="bar.h3d"
                fill="#171513"
              />
              <!-- Middle segment: Organic -->
              <rect
                [attr.x]="bar.x"
                [attr.y]="bar.yOrganic"
                [attr.width]="bar.width"
                [attr.height]="bar.hOrganic"
                fill="#B08948"
              />
              <!-- Top segment: Returning -->
              <rect
                [attr.x]="bar.x"
                [attr.y]="bar.yReturning"
                [attr.width]="bar.width"
                [attr.height]="bar.hReturning"
                rx="3"
                fill="#4F5A45"
              />
            </g>

            <text
              [attr.x]="bar.cx"
              [attr.y]="viewH - 10"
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
              [attr.aria-label]="bar.fullLabel + ' traffic: ' + bar.traffic"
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
export class MonthlyTrafficBarRechart {
  readonly data = input.required<readonly MonthlyVendorTrendPoint[]>();

  protected readonly viewW = VIEW_W;
  protected readonly viewH = VIEW_H;
  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly padTop = PAD_TOP;
  protected readonly padBottom = PAD_BOTTOM;

  protected readonly hoveredIdx = signal<number | null>(null);

  private readonly ceiling = computed(() => {
    const vals = this.data().map((d) => d.traffic);
    return computeNiceCeiling(vals.length > 0 ? Math.max(...vals) : 100);
  });

  protected readonly yAxisTicks = computed(() =>
    buildAxisTicks(this.ceiling(), PAD_TOP, PAD_BOTTOM, 4, ''),
  );

  protected readonly stackedBars = computed(() => {
    const rows = this.data();
    if (rows.length === 0) return [];
    const maxVal = this.ceiling();
    const chartH = PAD_BOTTOM - PAD_TOP;
    const usableW = PAD_RIGHT - PAD_LEFT;
    const slotW = usableW / rows.length;
    const barW = Math.min(34, Math.max(12, slotW * 0.54));

    return rows.map((d, i) => {
      const slotX = PAD_LEFT + i * slotW;
      const x = slotX + (slotW - barW) / 2;
      const cx = slotX + slotW / 2;

      const h3d = Math.max(2, (d.studio3dTraffic / maxVal) * chartH);
      const hOrganic = Math.max(2, (d.organicTraffic / maxVal) * chartH);
      const hReturning = Math.max(2, (d.returningTraffic / maxVal) * chartH);

      const y3d = PAD_BOTTOM - h3d;
      const yOrganic = y3d - hOrganic;
      const yReturning = yOrganic - hReturning;

      return {
        ...d,
        slotX: Number(slotX.toFixed(2)),
        slotWidth: Number(slotW.toFixed(2)),
        x: Number(x.toFixed(2)),
        cx: Number(cx.toFixed(2)),
        width: Number(barW.toFixed(2)),
        h3d: Number(h3d.toFixed(2)),
        hOrganic: Number(hOrganic.toFixed(2)),
        hReturning: Number(hReturning.toFixed(2)),
        y3d: Number(y3d.toFixed(2)),
        yOrganic: Number(yOrganic.toFixed(2)),
        yReturning: Number(yReturning.toFixed(2)),
      };
    });
  });

  protected readonly hoveredBar = computed(() => {
    const idx = this.hoveredIdx();
    const bars = this.stackedBars();
    if (idx === null || idx < 0 || idx >= bars.length) return null;
    return bars[idx];
  });

  protected tooltipLeftPct(svgX: number): number {
    const rawPct = (svgX / VIEW_W) * 100;
    return Math.max(20, Math.min(80, rawPct));
  }
}
