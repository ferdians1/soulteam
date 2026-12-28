import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BarChart3, Flame, Layers, ShieldCheck, TrendingUp } from 'lucide-react';
import {
  AppCategory,
  AppProduct,
  DateRangeKey,
  PaymentChannelConfig,
  TransactionRecord,
} from '../../types';
import {
  buildCategoryBreakdown,
  buildConversionFunnel,
  buildPaymentBreakdown,
  buildPurchaseHeatmap,
  buildTimeSeries,
  splitTransactionsByRange,
} from '../../utils/analytics';
import { formatCompactIDR, formatIDR, formatNumber } from '../../utils/format';
import { EmptyStateBox } from '../ui/Primitives';
import { CustomChartTooltip, DateRangeToolbar } from './ChartHelpers';

interface AllChartsViewProps {
  apps: AppProduct[];
  categories: AppCategory[];
  transactions: TransactionRecord[];
  channels: PaymentChannelConfig[];
  range: DateRangeKey;
  onRangeChange: (r: DateRangeKey) => void;
  onExportCSV: () => void;
}

export function AllChartsView({
  apps,
  categories,
  transactions,
  channels,
  range,
  onRangeChange,
  onExportCSV,
}: AllChartsViewProps) {
  const { current } = useMemo(() => splitTransactionsByRange(transactions, range), [transactions, range]);
  const timeSeries = useMemo(() => buildTimeSeries(transactions, range), [transactions, range]);
  const categoryData = useMemo(() => buildCategoryBreakdown(current, categories, apps), [current, categories, apps]);
  const paymentData = useMemo(() => buildPaymentBreakdown(current, channels), [current, channels]);
  const heatmap = useMemo(() => buildPurchaseHeatmap(transactions), [transactions]);
  const funnel = useMemo(() => buildConversionFunnel(apps, current), [apps, current]);

  const hasTx = current.length > 0;
  const hasAnyPaidTx = transactions.some((t) => t.status === 'paid');
  const hasCategoryRev = categoryData.some((c) => c.revenue > 0);

  const radarData = useMemo(() => {
    const maxRev = Math.max(1, ...categoryData.map((c) => c.revenue));
    const maxOrd = Math.max(1, ...categoryData.map((c) => c.orders));
    const maxApps = Math.max(1, ...categoryData.map((c) => c.appCount));
    return categoryData.slice(0, 6).map((c) => ({
      category: c.name.split(' ')[0],
      Pendapatan: Math.round((c.revenue / maxRev) * 100),
      Order: Math.round((c.orders / maxOrd) * 100),
      Katalog: Math.round((c.appCount / maxApps) * 100),
    }));
  }, [categoryData]);

  const summary = useMemo(() => {
    const paid = current.filter((t) => t.status === 'paid');
    const refunded = current.filter((t) => t.status === 'refunded');
    const failed = current.filter((t) => t.status === 'failed');
    const successRate = current.length > 0 ? Math.round((paid.length / current.length) * 1000) / 10 : 0;
    const totalFees = paid.reduce((s, t) => s + t.gatewayFee, 0);
    const totalRefund = refunded.reduce((s, t) => s + t.grossAmount, 0);
    return {
      successRate,
      totalFees,
      totalRefund,
      failedCount: failed.length,
    };
  }, [current]);

  return (
    <div className="space-y-6 animate-fade-up">
      <DateRangeToolbar
        range={range}
        onChange={onRangeChange}
        onExport={onExportCSV}
        disableExport={transactions.length === 0}
      />

      {/* Analytics Health Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Rasio Pembayaran Sukses', value: `${summary.successRate}%` },
          { label: 'Total Biaya Gateway', value: formatIDR(summary.totalFees) },
          { label: 'Total Nilai Refund', value: formatIDR(summary.totalRefund) },
          { label: 'Transaksi Gagal', value: `${summary.failedCount} order` },
        ].map((item) => (
          <div key={item.label} className="card-surface p-4">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--brand-sky)]">
              {item.label}
            </div>
            <div className="text-xl font-extrabold mt-1.5 tabular-nums text-[var(--text-primary)]">{item.value}</div>
          </div>
        ))}
      </div>

      {/* 1. Comparison Area Chart */}
      <div className="card-surface p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--brand)]" />
          1. Grafik Perbandingan Penjualan (Periode Ini vs Periode Lalu)
        </h2>
        <div className="h-[280px] relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="allSoullCurr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#136194" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#136194" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="allSoullNet" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0d9488" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} width={68} tickFormatter={(v) => formatCompactIDR(Number(v))} />
              {hasTx && <Tooltip content={<CustomChartTooltip valueFormat="currency" />} />}
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="prevRevenue" name="Periode Lalu" stroke="#94a3b8" strokeDasharray="5 5" strokeWidth={2} fill="transparent" />
              <Area type="monotone" dataKey="revenue" name="Omzet Kotor" stroke="#136194" strokeWidth={2.5} fill="url(#allSoullCurr)" />
              <Area type="monotone" dataKey="netRevenue" name="Pendapatan Bersih" stroke="#0d9488" strokeWidth={2} fill="url(#allSoullNet)" />
            </AreaChart>
          </ResponsiveContainer>
          {!hasTx && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="px-4 py-2.5 rounded-xl bg-[var(--bg-surface)]/92 border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-muted)] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--brand)]" />
                Belum ada data transaksi
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2 & 3 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] mb-1">
            2. Net Revenue vs Biaya Gateway &amp; Refund
          </h2>
          {!hasTx ? (
            <EmptyStateBox compact icon={BarChart3} title="Grafik masih kosong" />
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} width={68} tickFormatter={(v) => formatCompactIDR(Number(v))} />
                  <Tooltip content={<CustomChartTooltip valueFormat="currency" />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="netRevenue" stackId="a" name="Bersih" fill="#0d9488" />
                  <Bar dataKey="fees" stackId="a" name="Biaya Gateway" fill="#d97706" />
                  <Bar dataKey="refunds" stackId="a" name="Refund" fill="#dc2626" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2 mb-1">
            <ShieldCheck className="w-4 h-4 text-[var(--brand)]" />
            3. Performa Channel Pembayaran &amp; Rasio Sukses
          </h2>
          {paymentData.length === 0 ? (
            <EmptyStateBox compact icon={ShieldCheck} title="Grafik masih kosong" />
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paymentData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} width={68} tickFormatter={(v) => formatCompactIDR(Number(v))} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `${v}%`} />
                  <Tooltip content={<CustomChartTooltip valueFormat="mixed" />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar yAxisId="left" dataKey="revenue" name="Omzet" fill="#136194" radius={[8, 8, 0, 0]} barSize={28} />
                  <Line yAxisId="right" type="monotone" dataKey="successRate" name="Rasio Sukses (%)" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 4 & 5 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2 mb-1">
            <Layers className="w-4 h-4 text-[var(--brand-sky)]" />
            4. Distribusi Pendapatan per Kategori
          </h2>
          {!hasCategoryRev ? (
            <EmptyStateBox compact icon={Layers} title="Belum ada data kategori" />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4 items-center">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryData.filter((c) => c.revenue > 0)} dataKey="revenue" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={3} stroke="none">
                      {categoryData.filter((c) => c.revenue > 0).map((c) => (
                        <Cell key={c.id} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomChartTooltip valueFormat="currency" />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {categoryData.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)] flex items-center gap-2 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        {c.name}
                      </span>
                      <span className="font-bold tabular-nums text-[var(--text-secondary)]">{c.sharePercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${c.sharePercent}%`, backgroundColor: c.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2 mb-1">
            <Activity className="w-4 h-4 text-[var(--brand)]" />
            5. Radar Keseimbangan Kategori
          </h2>
          {radarData.length < 3 ? (
            <EmptyStateBox compact icon={Activity} title="Minimal 3 kategori diperlukan" />
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="var(--chart-grid)" />
                  <PolarAngleAxis dataKey="category" tick={{ fill: 'var(--text-secondary)', fontSize: 11, fontWeight: 600 }} />
                  <Radar name="Pendapatan" dataKey="Pendapatan" stroke="#136194" fill="#136194" fillOpacity={0.25} strokeWidth={2} />
                  <Radar name="Order" dataKey="Order" stroke="#0d9488" fill="#0d9488" fillOpacity={0.2} strokeWidth={2} />
                  <Radar name="Katalog" dataKey="Katalog" stroke="#34a0d6" fill="#34a0d6" fillOpacity={0.14} strokeWidth={2} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip content={<CustomChartTooltip valueFormat="number" />} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 6 & 7 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] mb-1">6. Funnel Konversi Pembeli</h2>
          <div className="space-y-3.5">
            {funnel.map((step, idx) => (
              <div key={step.name}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {idx + 1}. {step.name}
                  </span>
                  <span className="font-bold tabular-nums text-[var(--text-secondary)]">
                    {formatNumber(step.value)} <span className="text-[var(--text-muted)]">({step.percent}%)</span>
                  </span>
                </div>
                <div className="h-6 rounded-lg bg-[var(--bg-surface-muted)] overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-md transition-all duration-500"
                    style={{ width: `${step.value > 0 ? Math.max(step.percent, 4) : 0}%`, backgroundColor: step.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-7 card-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2 mb-4 flex-wrap">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--brand-sky)]" />
                7. Heatmap Jam Ramai Pembelian
              </h2>
            </div>
            {!hasAnyPaidTx && (
              <span className="text-[11px] font-bold text-[var(--text-muted)] px-2.5 py-1 rounded-full bg-[var(--bg-surface-muted)]">
                0 transaksi tercatat
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[440px]">
              <div className="grid grid-cols-7 gap-2 mb-2 pl-12">
                {heatmap.hours.map((h) => (
                  <div key={h} className="text-center text-[11px] font-bold text-[var(--text-muted)]">
                    {h}
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {heatmap.days.map((day, dIdx) => (
                  <div key={day} className="grid grid-cols-[40px_repeat(6,1fr)] gap-2 items-center">
                    <span className="text-xs font-bold text-[var(--text-secondary)]">{day}</span>
                    {heatmap.values[dIdx].map((val, hIdx) => {
                      const ratio = hasAnyPaidTx ? val / heatmap.max : 0;
                      const alpha = val === 0 ? 0 : Math.max(0.18, Math.min(1, ratio));
                      const bright = ratio >= 0.58;
                      return (
                        <div
                          key={`${day}-${hIdx}`}
                          title={`${day} ${heatmap.hours[hIdx]}: ${val} transaksi`}
                          className="h-9 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums border border-[var(--border-subtle)]/60"
                          style={{
                            backgroundColor: val === 0 ? 'var(--bg-surface-muted)' : `rgba(19, 97, 148, ${alpha})`,
                            color: bright ? '#ffffff' : 'var(--text-muted)',
                          }}
                        >
                          {val > 0 ? val : '·'}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
