import {
  AppCategory,
  AppProduct,
  DateRangeKey,
  PaymentChannelConfig,
  TransactionRecord,
} from '../types';

export const DATE_RANGE_META: Record<DateRangeKey, { label: string; days: number; bucket: 'day' | 'week' | 'month' }> = {
  '7d': { label: '7 Hari', days: 7, bucket: 'day' },
  '30d': { label: '30 Hari', days: 30, bucket: 'day' },
  '90d': { label: '90 Hari', days: 90, bucket: 'week' },
  '1y': { label: '1 Tahun', days: 365, bucket: 'month' },
};

export interface RangeSplit {
  current: TransactionRecord[];
  previous: TransactionRecord[];
}

export function splitTransactionsByRange(
  transactions: TransactionRecord[],
  range: DateRangeKey,
): RangeSplit {
  const days = DATE_RANGE_META[range].days;
  const now = Date.now();
  const currentStart = now - days * 86_400_000;
  const previousStart = currentStart - days * 86_400_000;

  const current: TransactionRecord[] = [];
  const previous: TransactionRecord[] = [];

  for (const tx of transactions) {
    const t = new Date(tx.createdAt).getTime();
    if (t >= currentStart && t <= now) {
      current.push(tx);
    } else if (t >= previousStart && t < currentStart) {
      previous.push(tx);
    }
  }
  return { current, previous };
}

export function percentDelta(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export interface TimeSeriesPoint {
  label: string;
  revenue: number;
  prevRevenue: number;
  netRevenue: number;
  fees: number;
  refunds: number;
  orders: number;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function buildTimeSeries(
  transactions: TransactionRecord[],
  range: DateRangeKey,
): TimeSeriesPoint[] {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  const { days, bucket } = DATE_RANGE_META[range];

  const points: { key: string; label: string; start: number; end: number; revenue: number; prevRevenue: number; netRevenue: number; fees: number; refunds: number; orders: number }[] = [];

  if (bucket === 'day') {
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
      const label =
        days <= 7
          ? new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric' }).format(d)
          : `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
      points.push({
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        label,
        start,
        end,
        revenue: 0,
        prevRevenue: 0,
        netRevenue: 0,
        fees: 0,
        refunds: 0,
        orders: 0,
      });
    }
  } else if (bucket === 'week') {
    const weeks = 12;
    for (let i = weeks - 1; i >= 0; i--) {
      const endDate = new Date(now);
      endDate.setDate(endDate.getDate() - i * 7);
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - 6);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(23, 59, 59, 999);
      const label = `${startDate.getDate()} ${MONTH_SHORT[startDate.getMonth()]}`;
      points.push({
        key: `w-${i}`,
        label,
        start: startDate.getTime(),
        end: endDate.getTime(),
        revenue: 0,
        prevRevenue: 0,
        netRevenue: 0,
        fees: 0,
        refunds: 0,
        orders: 0,
      });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
      const label = `${MONTH_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
      points.push({
        key: `m-${d.getFullYear()}-${d.getMonth()}`,
        label,
        start,
        end,
        revenue: 0,
        prevRevenue: 0,
        netRevenue: 0,
        fees: 0,
        refunds: 0,
        orders: 0,
      });
    }
  }

  const periodSpanMs = days * 86_400_000;

  for (const tx of transactions) {
    const t = new Date(tx.createdAt).getTime();
    for (const p of points) {
      if (t >= p.start && t <= p.end) {
        if (tx.status === 'paid') {
          p.revenue += tx.grossAmount;
          p.netRevenue += tx.netAmount;
          p.fees += tx.gatewayFee;
          p.orders += 1;
        } else if (tx.status === 'refunded') {
          p.refunds += tx.grossAmount;
        }
        break;
      }
      if (t >= p.start - periodSpanMs && t <= p.end - periodSpanMs && tx.status === 'paid') {
        p.prevRevenue += tx.grossAmount;
        break;
      }
    }
  }

  return points.map(({ label, revenue, prevRevenue, netRevenue, fees, refunds, orders }) => ({
    label,
    revenue,
    prevRevenue,
    netRevenue,
    fees,
    refunds,
    orders,
  }));
}

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  color: string;
  revenue: number;
  orders: number;
  appCount: number;
  sharePercent: number;
}

export function buildCategoryBreakdown(
  transactions: TransactionRecord[],
  categories: AppCategory[],
  apps: AppProduct[],
): CategoryBreakdownItem[] {
  const map = new Map<string, { revenue: number; orders: number }>();
  for (const tx of transactions) {
    if (tx.status !== 'paid') continue;
    const prev = map.get(tx.categoryId) ?? { revenue: 0, orders: 0 };
    map.set(tx.categoryId, {
      revenue: prev.revenue + tx.grossAmount,
      orders: prev.orders + 1,
    });
  }

  const totalRevenue = Array.from(map.values()).reduce((acc, v) => acc + v.revenue, 0);

  return categories
    .map((cat) => {
      const stat = map.get(cat.id) ?? { revenue: 0, orders: 0 };
      const appCount = apps.filter((a) => a.categoryId === cat.id).length;
      return {
        id: cat.id,
        name: cat.name,
        color: cat.color,
        revenue: stat.revenue,
        orders: stat.orders,
        appCount,
        sharePercent: totalRevenue > 0 ? Math.round((stat.revenue / totalRevenue) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

export interface PaymentBreakdownItem {
  id: string;
  name: string;
  group: string;
  color: string;
  revenue: number;
  orders: number;
  failedOrPending: number;
  successRate: number;
  fees: number;
}

export function buildPaymentBreakdown(
  transactions: TransactionRecord[],
  channels: PaymentChannelConfig[],
): PaymentBreakdownItem[] {
  return channels
    .map((ch) => {
      const matching = transactions.filter((t) => t.paymentMethod === ch.id);
      const paid = matching.filter((t) => t.status === 'paid');
      const total = matching.length;
      const revenue = paid.reduce((acc, t) => acc + t.grossAmount, 0);
      const fees = paid.reduce((acc, t) => acc + t.gatewayFee, 0);
      return {
        id: ch.id,
        name: ch.shortLabel,
        group: ch.group,
        color: ch.color,
        revenue,
        orders: paid.length,
        failedOrPending: total - paid.length,
        successRate: total > 0 ? Math.round((paid.length / total) * 100) : 100,
        fees,
      };
    })
    .filter((item) => item.orders > 0 || item.failedOrPending > 0)
    .sort((a, b) => b.revenue - a.revenue);
}

export interface TopAppRow {
  app: AppProduct;
  categoryName: string;
  categoryColor: string;
  revenue: number;
  orders: number;
  conversionRate: number;
}

export function buildTopApps(
  transactions: TransactionRecord[],
  apps: AppProduct[],
  categories: AppCategory[],
): TopAppRow[] {
  const revMap = new Map<string, { revenue: number; orders: number }>();
  for (const tx of transactions) {
    if (tx.status !== 'paid') continue;
    const prev = revMap.get(tx.appId) ?? { revenue: 0, orders: 0 };
    revMap.set(tx.appId, { revenue: prev.revenue + tx.grossAmount, orders: prev.orders + 1 });
  }

  return apps
    .map((app) => {
      const stat = revMap.get(app.id) ?? { revenue: 0, orders: 0 };
      const cat = categories.find((c) => c.id === app.categoryId);
      const conversionRate = app.viewsCount > 0 ? Math.round((app.salesCount / app.viewsCount) * 1000) / 10 : 0;
      return {
        app,
        categoryName: cat?.name ?? 'Lainnya',
        categoryColor: cat?.color ?? '#64748b',
        revenue: stat.revenue,
        orders: stat.orders,
        conversionRate,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

export interface HeatmapMatrix {
  days: string[];
  hours: string[];
  values: number[][]; // [dayIndex 0=Sen..6=Min][hourBucket 0..5]
  max: number;
}

export function buildPurchaseHeatmap(transactions: TransactionRecord[]): HeatmapMatrix {
  const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const hours = ['08–10', '10–12', '12–14', '14–16', '16–19', '19–22'];
  const values: number[][] = days.map(() => hours.map(() => 0));
  let max = 0;

  for (const tx of transactions) {
    if (tx.status !== 'paid') continue;
    const d = new Date(tx.createdAt);
    const jsDay = d.getDay(); // 0=Sun..6=Sat
    const dayIdx = jsDay === 0 ? 6 : jsDay - 1;
    const hr = d.getHours();
    let hrIdx = 0;
    if (hr < 10) hrIdx = 0;
    else if (hr < 12) hrIdx = 1;
    else if (hr < 14) hrIdx = 2;
    else if (hr < 16) hrIdx = 3;
    else if (hr < 19) hrIdx = 4;
    else hrIdx = 5;

    values[dayIdx][hrIdx] += 1;
    if (values[dayIdx][hrIdx] > max) max = values[dayIdx][hrIdx];
  }

  return { days, hours, values, max: Math.max(max, 1) };
}

export interface FunnelStep {
  name: string;
  value: number;
  percent: number;
  color: string;
}

export function buildConversionFunnel(
  apps: AppProduct[],
  rangeTransactions: TransactionRecord[],
): FunnelStep[] {
  const views = apps.reduce((acc, a) => acc + a.viewsCount, 0);
  const detailClicks = Math.round(views * 0.48);
  const checkoutStarted = rangeTransactions.length;
  const paidOrders = rangeTransactions.filter((t) => t.status === 'paid').length;
  const repeatCustomers = 0;

  const steps = [
    { name: 'Kunjungan Halaman Web', value: views, color: '#136194' },
    { name: 'Lihat Detail Aplikasi', value: detailClicks, color: '#34a0d6' },
    { name: 'Mulai Checkout Pembayaran', value: checkoutStarted, color: '#0ea5e9' },
    { name: 'Pembayaran Lunas', value: paidOrders, color: '#0d9488' },
    { name: 'Pembelian Berulang', value: repeatCustomers, color: '#6366f1' },
  ];

  const base = views > 0 ? views : 1;
  return steps.map((s) => ({
    ...s,
    percent: views > 0 ? Math.round((s.value / base) * 1000) / 10 : 0,
  }));
}
