export interface ChartCoord {
  x: number;
  y: number;
}

export interface AxisTick {
  value: number;
  y: number;
  label: string;
}

/**
 * Generates a smooth monotone-clamped Catmull-Rom cubic Bézier SVG path
 * that never overshoots above `minY` or below `maxY`.
 */
export function buildSmoothSplinePath(
  points: readonly ChartCoord[],
  minY = 0,
  maxY = Infinity,
  tension = 0.22,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${round(points[0].x)} ${round(points[0].y)}`;
  }
  if (points.length === 2) {
    return `M ${round(points[0].x)} ${round(points[0].y)} L ${round(points[1].x)} ${round(points[1].y)}`;
  }

  const clampY = (y: number): number => Math.min(maxY, Math.max(minY, y));
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);

    d += ` C ${round(cp1x)} ${round(cp1y)}, ${round(cp2x)} ${round(cp2y)}, ${round(p2.x)} ${round(p2.y)}`;
  }

  return d;
}

/**
 * Closes a smooth spline path down to `baselineY` for soft gradient area fills.
 */
export function buildSmoothAreaPath(
  points: readonly ChartCoord[],
  baselineY: number,
  minY = 0,
): string {
  if (points.length === 0) return '';
  const spline = buildSmoothSplinePath(points, minY, baselineY);
  const first = points[0];
  const last = points[points.length - 1];
  return `${spline} L ${round(last.x)} ${round(baselineY)} L ${round(first.x)} ${round(baselineY)} Z`;
}

/**
 * Computes a clean, human-readable upper ceiling for chart Y-axes.
 */
export function computeNiceCeiling(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const padded = rawMax * 1.12;
  const magnitude = Math.pow(10, Math.floor(Math.log10(padded)));
  const normalized = padded / magnitude;
  let niceFactor = 1;
  if (normalized <= 1.2) niceFactor = 1.2;
  else if (normalized <= 1.5) niceFactor = 1.5;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 3) niceFactor = 3;
  else if (normalized <= 4) niceFactor = 4;
  else if (normalized <= 5) niceFactor = 5;
  else if (normalized <= 6) niceFactor = 6;
  else if (normalized <= 8) niceFactor = 8;
  else niceFactor = 10;
  return Math.ceil(niceFactor * magnitude);
}

/**
 * Formats compact chart axis values (e.g. $4.2k, ETB 54k, $850, 1.4k, 18).
 */
export function formatCompactMetric(value: number, currencyOrPrefix: boolean | string): string {
  const prefix =
    typeof currencyOrPrefix === 'string'
      ? currencyOrPrefix
      : currencyOrPrefix
        ? '$'
        : '';
  if (value >= 10000) {
    return `${prefix}${(value / 1000).toFixed(0)}k`;
  }
  if (value >= 1000) {
    const k = value / 1000;
    return `${prefix}${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `${prefix}${Math.round(value)}`;
}

/**
 * Generates evenly distributed Y-axis ticks between 0 and `ceiling`.
 */
export function buildAxisTicks(
  ceiling: number,
  topY: number,
  bottomY: number,
  steps: number,
  currencyOrPrefix: boolean | string,
): AxisTick[] {
  const ticks: AxisTick[] = [];
  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    const value = Math.round(ceiling * ratio);
    const y = round(bottomY - ratio * (bottomY - topY));
    ticks.push({
      value,
      y,
      label: formatCompactMetric(value, currencyOrPrefix),
    });
  }
  return ticks;
}

/**
 * Computes a sparkline path from a list of raw numeric values.
 */
export function buildSparklinePath(
  values: readonly number[],
  width: number,
  height: number,
  pad = 3,
): { line: string; area: string } {
  if (values.length === 0) return { line: '', area: '' };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const stepX = values.length > 1 ? innerW / (values.length - 1) : 0;

  const coords: ChartCoord[] = values.map((v, i) => ({
    x: pad + stepX * i,
    y: height - pad - ((v - min) / span) * innerH,
  }));

  return {
    line: buildSmoothSplinePath(coords, pad, height - pad, 0.2),
    area: buildSmoothAreaPath(coords, height - pad, pad),
  };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
