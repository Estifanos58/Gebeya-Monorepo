import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { VendorStudioStore } from './vendor-studio-store';

export type MonthlyWindow = 6 | 12;

export interface MonthlyVendorTrendPoint {
  /** ISO-like month key, e.g. '2026-04' */
  monthKey: string;
  /** Short axis label, e.g. 'Apr' */
  monthLabel: string;
  /** Full readable label, e.g. 'Apr 2026' */
  fullLabel: string;
  /** Gross monthly revenue in USD (deterministic baseline + live session orders in current month) */
  revenue: number;
  /** Completed monthly orders */
  orders: number;
  /** Total monthly storefront & 3D showroom traffic (unique sessions) */
  traffic: number;
  /** Traffic breakdown: 3D Showroom & Model View Studio sessions */
  studio3dTraffic: number;
  /** Traffic breakdown: Organic & Marketplace catalog discovery sessions */
  organicTraffic: number;
  /** Traffic breakdown: Returning collector sessions */
  returningTraffic: number;
  /** Derived Average Order Value in USD */
  avgOrderValue: number;
  /** Derived order-to-traffic conversion percentage */
  conversionRatePct: number;
  /** Month-over-month revenue percentage change vs prior month */
  revenueMomPct: number;
  /** True when the month includes live local checkout orders from this browser session */
  includesLiveSessionOrders: boolean;
}

export interface MonthlyTrendSummary {
  months: MonthlyWindow;
  totalRevenue: number;
  totalOrders: number;
  totalTraffic: number;
  avgMonthlyRevenue: number;
  avgMonthlyOrders: number;
  avgMonthlyTraffic: number;
  avgConversionRatePct: number;
  revenueMomPct: number;
  ordersMomPct: number;
  trafficMomPct: number;
  peakMonthLabel: string;
  peakMonthRevenue: number;
  liveSessionOrdersBlended: number;
  liveSessionRevenueUsd: number;
}

export interface VendorAnalyticsGeneratorGateway {
  readonly isRemote: boolean;
  generateMonthlyTrends(
    vendorId: string,
    months: MonthlyWindow,
    seedVariant?: number,
  ): MonthlyVendorTrendPoint[];
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Seasonal retail & Ethiopian cultural calendar multipliers by month (0 = Jan .. 11 = Dec).
 * Peaks reflect Genna (Jan), Fasika (Apr), Enkutatash/Meskel (Sep), and Q4 gifting (Nov–Dec).
 */
const SEASONAL_CURVE: readonly number[] = [
  1.08, // Jan (Genna)
  0.91, // Feb
  0.97, // Mar
  1.12, // Apr (Fasika)
  1.01, // May
  0.94, // Jun
  0.92, // Jul
  0.99, // Aug
  1.18, // Sep (Enkutatash / Meskel)
  1.06, // Oct
  1.15, // Nov
  1.26, // Dec
];

function hashVendorSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) >>> 0;
}

function createMulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

@Injectable({ providedIn: 'root' })
export class LocalMockVendorAnalyticsGateway implements VendorAnalyticsGeneratorGateway {
  readonly isRemote = false;

  generateMonthlyTrends(
    vendorId: string,
    months: MonthlyWindow,
    seedVariant = 0,
  ): MonthlyVendorTrendPoint[] {
    const seed = hashVendorSeed(`${vendorId || 'default-vendor'}::monthly::${seedVariant}`);
    const rand = createMulberry32(seed);

    // Per-vendor realistic baseline scale (e.g. Addis Atelier flagship vs boutique studios)
    const isFlagship = vendorId === 'vendor-addis-atelier';
    const baseRevenue = isFlagship ? 14800 : 6200 + Math.round(rand() * 7800);
    const baseAov = isFlagship ? 415 : 210 + Math.round(rand() * 240);
    const baseConvRate = isFlagship ? 0.036 : 0.024 + rand() * 0.018;
    const growthTrendPerMonth = 0.018 + rand() * 0.016; // gentle upward marketplace growth

    // Anchor timeline on a consistent 12-month horizon ending in the current month
    const anchor = new Date();
    const anchorYear = anchor.getFullYear();
    const anchorMonth = anchor.getMonth();

    // Always generate 13 months so the first returned month has an accurate MoM comparison
    const totalNeeded = months + 1;
    const rawPoints: Omit<MonthlyVendorTrendPoint, 'revenueMomPct'>[] = [];

    for (let offset = totalNeeded - 1; offset >= 0; offset--) {
      const date = new Date(anchorYear, anchorMonth - offset, 1);
      const y = date.getFullYear();
      const m = date.getMonth();
      const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
      const monthLabel = MONTH_NAMES[m];
      const fullLabel = `${monthLabel} ${y}`;

      const progressIdx = totalNeeded - 1 - offset;
      const compoundGrowth = Math.pow(1 + growthTrendPerMonth, progressIdx - totalNeeded / 2);
      const seasonal = SEASONAL_CURVE[m] ?? 1;
      const jitter = 0.91 + rand() * 0.19;

      const revenue = Math.max(850, Math.round(baseRevenue * compoundGrowth * seasonal * jitter));
      const aovJitter = baseAov * (0.92 + rand() * 0.16);
      const orders = Math.max(3, Math.round(revenue / Math.max(60, aovJitter)));
      const avgOrderValue = Math.round(revenue / orders);

      const convJitter = Math.max(0.014, baseConvRate * (0.88 + rand() * 0.24));
      const traffic = Math.max(orders * 18, Math.round(orders / convJitter));

      const studioShare = 0.34 + rand() * 0.12;
      const returningShare = 0.21 + rand() * 0.09;
      const studio3dTraffic = Math.round(traffic * studioShare);
      const returningTraffic = Math.round(traffic * returningShare);
      const organicTraffic = Math.max(0, traffic - studio3dTraffic - returningTraffic);

      const conversionRatePct = Number(((orders / Math.max(1, traffic)) * 100).toFixed(2));

      rawPoints.push({
        monthKey,
        monthLabel,
        fullLabel,
        revenue,
        orders,
        traffic,
        studio3dTraffic,
        organicTraffic,
        returningTraffic,
        avgOrderValue,
        conversionRatePct,
        includesLiveSessionOrders: false,
      });
    }

    const withMom: MonthlyVendorTrendPoint[] = [];
    for (let i = 1; i < rawPoints.length; i++) {
      const cur = rawPoints[i];
      const prev = rawPoints[i - 1];
      const revenueMomPct =
        prev.revenue > 0
          ? Number((((cur.revenue - prev.revenue) / prev.revenue) * 100).toFixed(1))
          : 0;
      withMom.push({ ...cur, revenueMomPct });
    }

    return withMom;
  }
}

export const VENDOR_ANALYTICS_GENERATOR_API = new InjectionToken<VendorAnalyticsGeneratorGateway>(
  'VENDOR_ANALYTICS_GENERATOR_API',
  {
    providedIn: 'root',
    factory: () => inject(LocalMockVendorAnalyticsGateway),
  },
);

/**
 * Service-based mock data generator for Vendor Analytics.
 * Exposes deterministic monthly trends (6M / 12M) in revenue, orders, and storefront traffic,
 * seamlessly blended with real local checkout orders captured during the browser session.
 */
@Injectable({ providedIn: 'root' })
export class VendorAnalyticsGenerator {
  private readonly gateway = inject(VENDOR_ANALYTICS_GENERATOR_API);
  private readonly studio = inject(VendorStudioStore);

  /** Optional scenario seed offset allowing vendors to preview alternate seasonal forecasts */
  readonly scenarioVersion = signal<number>(0);

  readonly isRemoteBacked = computed<boolean>(() => this.gateway.isRemote);

  /**
   * Cycles the mock forecast generator seed so vendors can preview different deterministic
   * simulated demand trajectories without modifying real session orders.
   */
  cycleSimulationScenario(): void {
    this.scenarioVersion.update((v) => v + 1);
  }

  resetSimulationScenario(): void {
    this.scenarioVersion.set(0);
  }

  /**
   * Returns monthly revenue, order volume, and traffic trends for the given vendor.
   * Real local checkout orders from `VendorStudioStore` are blended into the latest month.
   */
  getMonthlyTrends(vendorId: string, months: MonthlyWindow = 12): MonthlyVendorTrendPoint[] {
    const remotePoints = this.studio.remoteMonthlyTrends()?.[months];
    if (Array.isArray(remotePoints) && remotePoints.length > 0 && this.studio.remoteAnalytics()?.vendorId === vendorId) {
      return remotePoints.map((pt, idx) => {
        const prevRev = idx > 0 ? remotePoints[idx - 1].revenue : 0;
        const revenueMomPct =
          prevRev > 0
            ? Number((((pt.revenue - prevRev) / prevRev) * 100).toFixed(1))
            : 0;
        const traffic = pt.orders * 22;
        const studio3dTraffic = Math.round(traffic * 0.42);
        const returningTraffic = Math.round(traffic * 0.24);
        const organicTraffic = Math.max(0, traffic - studio3dTraffic - returningTraffic);
        const conversionRatePct =
          traffic > 0 ? Number(((pt.orders / traffic) * 100).toFixed(2)) : 0;
        return {
          monthKey: pt.monthKey,
          monthLabel: pt.monthLabel,
          fullLabel: pt.fullLabel,
          revenue: pt.revenue,
          orders: pt.orders,
          traffic,
          studio3dTraffic,
          organicTraffic,
          returningTraffic,
          avgOrderValue: pt.avgOrderValue,
          conversionRatePct,
          revenueMomPct,
          includesLiveSessionOrders: !pt.isSimulated && pt.orders > 0,
        };
      });
    }

    const seedOffset = this.scenarioVersion();
    const series = this.gateway.generateMonthlyTrends(vendorId, months, seedOffset);
    if (series.length === 0) return [];

    const live = this.studio.getLiveOrderSummary(vendorId);
    if (live.liveOrderCount === 0 && live.liveRevenueUsd === 0) {
      return series;
    }

    const updated = series.map((pt) => ({ ...pt }));
    const lastIdx = updated.length - 1;
    const latest = updated[lastIdx];
    const nextRevenue = latest.revenue + live.liveRevenueUsd;
    const nextOrders = latest.orders + live.liveOrderCount;
    const extraTraffic = live.liveOrderCount * 14;
    const nextTraffic = latest.traffic + extraTraffic;
    const prevRevenue = lastIdx > 0 ? updated[lastIdx - 1].revenue : latest.revenue;

    updated[lastIdx] = {
      ...latest,
      revenue: nextRevenue,
      orders: nextOrders,
      traffic: nextTraffic,
      studio3dTraffic: latest.studio3dTraffic + Math.round(extraTraffic * 0.55),
      organicTraffic: latest.organicTraffic + Math.round(extraTraffic * 0.45),
      avgOrderValue: Math.round(nextRevenue / Math.max(1, nextOrders)),
      conversionRatePct: Number(((nextOrders / Math.max(1, nextTraffic)) * 100).toFixed(2)),
      revenueMomPct:
        prevRevenue > 0
          ? Number((((nextRevenue - prevRevenue) / prevRevenue) * 100).toFixed(1))
          : latest.revenueMomPct,
      includesLiveSessionOrders: true,
    };

    return updated;
  }

  /**
   * Aggregates headline KPIs, MoM growth deltas, and peak month metrics across the selected window.
   */
  getMonthlyTrendSummary(vendorId: string, months: MonthlyWindow = 12): MonthlyTrendSummary {
    const series = this.getMonthlyTrends(vendorId, months);
    const live = this.studio.getLiveOrderSummary(vendorId);
    if (series.length === 0) {
      return {
        months,
        totalRevenue: 0,
        totalOrders: 0,
        totalTraffic: 0,
        avgMonthlyRevenue: 0,
        avgMonthlyOrders: 0,
        avgMonthlyTraffic: 0,
        avgConversionRatePct: 0,
        revenueMomPct: 0,
        ordersMomPct: 0,
        trafficMomPct: 0,
        peakMonthLabel: '—',
        peakMonthRevenue: 0,
        liveSessionOrdersBlended: live.liveOrderCount,
        liveSessionRevenueUsd: live.liveRevenueUsd,
      };
    }

    const totalRevenue = series.reduce((sum, p) => sum + p.revenue, 0);
    const totalOrders = series.reduce((sum, p) => sum + p.orders, 0);
    const totalTraffic = series.reduce((sum, p) => sum + p.traffic, 0);

    const latest = series[series.length - 1];
    const prior = series.length > 1 ? series[series.length - 2] : latest;

    const pctChange = (cur: number, prev: number): number =>
      prev > 0 ? Number((((cur - prev) / prev) * 100).toFixed(1)) : 0;

    let peak = series[0];
    for (const pt of series) {
      if (pt.revenue > peak.revenue) peak = pt;
    }

    return {
      months,
      totalRevenue,
      totalOrders,
      totalTraffic,
      avgMonthlyRevenue: Math.round(totalRevenue / series.length),
      avgMonthlyOrders: Math.round(totalOrders / series.length),
      avgMonthlyTraffic: Math.round(totalTraffic / series.length),
      avgConversionRatePct: Number(((totalOrders / Math.max(1, totalTraffic)) * 100).toFixed(2)),
      revenueMomPct: pctChange(latest.revenue, prior.revenue),
      ordersMomPct: pctChange(latest.orders, prior.orders),
      trafficMomPct: pctChange(latest.traffic, prior.traffic),
      peakMonthLabel: peak.fullLabel,
      peakMonthRevenue: peak.revenue,
      liveSessionOrdersBlended: live.liveOrderCount,
      liveSessionRevenueUsd: live.liveRevenueUsd,
    };
  }
}
