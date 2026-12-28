import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BarChart3,
  CreditCard,
  Package,
  PackageCheck,
  PieChart as PieIcon,
  Receipt,
  ShoppingBag,
  Sparkles,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import {
  AppCategory,
  AppProduct,
  DateRangeKey,
  NavSection,
  PaymentChannelConfig,
  TransactionRecord,
} from '../../types';
import {
  buildCategoryBreakdown,
  buildPaymentBreakdown,
  buildTimeSeries,
  buildTopApps,
  percentDelta,
  splitTransactionsByRange,
} from '../../utils/analytics';
import { formatCompactIDR, formatIDR, formatNumber, formatRelativeTimeID, getPaymentLabel } from '../../utils/format';
import { EmptyStateBox, TransactionStatusBadge } from '../ui/Primitives';
import { CustomChartTooltip, DateRangeToolbar, TrendPill } from './ChartHelpers';

interface DashboardViewProps {
  apps: AppProduct[];
  categories: AppCategory[];
  transactions: TransactionRecord[];
  channels: PaymentChannelConfig[];
  range: DateRangeKey;
  onRangeChange: (r: DateRangeKey) => void;
  onExportCSV: () => void;
  onNavigate: (section: NavSection) => void;
  onEditApp: (app: AppProduct) => void;
}

export function DashboardView({
  apps,
  categories,
  transactions,
  channels,
  range,
  onRangeChange,
  onExportCSV,
  onNavigate,
  onEditApp,
}: DashboardViewProps) {
  const [chartMetric, setChartMetric] = useState<'revenue' | 'orders'>('revenue');

  const { current, previous } = useMemo(
    () => splitTransactionsByRange(transactions, range),
    [transactions, range],
  );

  const metrics = useMemo(() => {
    const curPaid = current.filter((t) => t.status === 'paid');
    const prevPaid = previous.filter((t) => t.status === 'paid');

    const gross = curPaid.reduce((s, t) => s + t.grossAmount, 0);
    const prevGross = prevPaid.reduce((s, t) => s + t.grossAmount, 0);

    const net = curPaid.reduce((s, t) => s + t.netAmount, 0);
    const prevNet = prevPaid.reduce((s, t) => s + t.netAmount, 0);

    const orders = curPaid.length;
    const prevOrders = prevPaid.length;

    const aov = orders > 0 ? gross / orders : 0;
    const prevAov = prevOrders > 0 ? prevGross / prevOrders : 0;

    return {
      gross,
      grossDelta: percentDelta(gross, prevGross),
      net,
      netDelta: percentDelta(net, prevNet),
      orders,
      ordersDelta: percentDelta(orders, prevOrders),
      aov,
      aovDelta: percentDelta(aov, prevAov),
    };
  }, [current, previous]);

  const timeSeries = useMemo(() => buildTimeSeries(transactions, range), [transactions, range]);
  const categoryData = useMemo(
    () => buildCategoryBreakdown(current, categories, apps).filter((c) => c.revenue > 0),
    [current, categories, apps],
  );
  const paymentData = useMemo(() => buildPaymentBreakdown(current, channels).slice(0, 6), [current, channels]);
  const topApps = useMemo(() => buildTopApps(current, apps, categories).slice(0, 5), [current, apps, categories]);
  const recentTx = useMemo(() => transactions.slice(0, 6), [transactions]);

  const hasTxInRange = current.length > 0;
  const totalCatRevenue = categoryData.reduce((s, c) => s + c.revenue, 0);

  return (
    <div className="space-y-6 animate-fade-up">
      <DateRangeToolbar
        range={range}
        onChange={onRangeChange}
        onExport={onExportCSV}
        disableExport={transactions.length === 0}
        extra={
          <button
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-brand text-xs font-bold shadow-xs cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Upload Aplikasi
          </button>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Pendapatan Kotor',
            value: formatIDR(metrics.gross),
            delta: metrics.grossDelta,
            icon: Wallet,
          },
          {
            label: 'Pendapatan Bersih (Net)',
            value: formatIDR(metrics.net),
            delta: metrics.netDelta,
            icon: Sparkles,
          },
          {
            label: 'Transaksi Lunas',
            value: `${formatNumber(metrics.orders)} order`,
            delta: metrics.ordersDelta,
            icon: ShoppingBag,
          },
          {
            label: 'Rata-rata Nilai Pesanan',
            value: formatIDR(metrics.aov),
            delta: metrics.aovDelta,
            icon: PackageCheck,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="card-surface p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
                  {kpi.label}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
                {kpi.value}
              </div>
              <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                <TrendPill value={kpi.delta} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Chart Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 card-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Grafik Penjualan &amp; Tren Pendapatan
              </h2>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <button
                onClick={() => setChartMetric('revenue')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  chartMetric === 'revenue'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Pendapatan
              </button>
              <button
                onClick={() => setChartMetric('orders')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  chartMetric === 'orders'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Order
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="soullRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#136194" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#136194" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="soullOrdGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis
                  tick={{ fill: 'var(--chart-tick)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={chartMetric === 'revenue' ? 68 : 34}
                  tickFormatter={(v) => (chartMetric === 'revenue' ? formatCompactIDR(Number(v)) : String(v))}
                />
                {hasTxInRange && (
                  <Tooltip content={<CustomChartTooltip valueFormat={chartMetric === 'revenue' ? 'currency' : 'number'} />} />
                )}
                {chartMetric === 'revenue' ? (
                  <>
                    <Area type="monotone" dataKey="prevRevenue" name="Periode Lalu" stroke="#94a3b8" strokeWidth={1.8} strokeDasharray="5 5" fill="transparent" />
                    <Area type="monotone" dataKey="revenue" name="Periode Ini" stroke="#136194" strokeWidth={2.5} fill="url(#soullRevGrad)" />
                  </>
                ) : (
                  <Area type="monotone" dataKey="orders" name="Order Lunas" stroke="#0d9488" strokeWidth={2.5} fill="url(#soullOrdGrad)" />
                )}
              </AreaChart>
            </ResponsiveContainer>

            {!hasTxInRange && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="px-5 py-3.5 rounded-2xl bg-[var(--bg-surface)]/92 backdrop-blur-xs border border-[var(--border-subtle)] text-center shadow-sm max-w-xs">
                  <BarChart3 className="w-5 h-5 text-[var(--brand)] mx-auto mb-1.5" />
                  <div className="text-xs font-extrabold text-[var(--text-primary)]">Belum ada data penjualan</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Category Donut */}
        <div className="xl:col-span-4 card-surface p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">Penjualan per Kategori</h2>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-bold text-[var(--brand)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              Semua <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {categoryData.length === 0 ? (
            <EmptyStateBox
              compact
              icon={PieIcon}
              title="Belum ada kontribusi kategori"
            />
          ) : (
            <>
              <div className="h-[196px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryData} dataKey="revenue" nameKey="name" cx="50%" cy="50%" innerRadius={56} outerRadius={82} paddingAngle={3} stroke="none">
                      {categoryData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomChartTooltip valueFormat="currency" />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Total</span>
                  <span className="text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                    {formatCompactIDR(totalCatRevenue)}
                  </span>
                </div>
              </div>
              <div className="mt-3 space-y-2 flex-1">
                {categoryData.slice(0, 5).map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between text-xs gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                      <span className="font-semibold text-[var(--text-secondary)] truncate">{cat.name}</span>
                    </span>
                    <span className="font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                      {cat.sharePercent}% · {formatCompactIDR(cat.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Payment Breakdown + Top Apps */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 card-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[var(--brand)]" />
                Metode Pembayaran
              </h2>
            </div>
            <button
              onClick={() => onNavigate('payments')}
              className="text-xs font-bold text-[var(--brand)] hover:underline cursor-pointer"
            >
              Atur
            </button>
          </div>

          {paymentData.length === 0 ? (
            <EmptyStateBox
              compact
              icon={CreditCard}
              title="Belum ada transaksi pembayaran"
            />
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                  <XAxis type="number" tick={{ fill: 'var(--chart-tick)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCompactIDR(Number(v))} />
                  <YAxis type="category" dataKey="name" width={76} tick={{ fill: 'var(--text-secondary)', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip valueFormat="currency" />} />
                  <Bar dataKey="revenue" name="Omzet" radius={[0, 8, 8, 0]} barSize={20}>
                    {paymentData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="xl:col-span-7 card-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">Aplikasi Terlaris</h2>
            </div>
            <button
              onClick={() => onNavigate('apps')}
              className="text-xs font-bold text-[var(--brand)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              Kelola Katalog <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topApps.length === 0 ? (
            <EmptyStateBox
              compact
              icon={Package}
              title="Belum ada aplikasi terdaftar"
              action={
                <button
                  onClick={() => onNavigate('upload')}
                  className="px-4 py-2 rounded-xl btn-brand text-xs font-bold cursor-pointer"
                >
                  Upload Aplikasi
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[500px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="pb-2.5">Aplikasi</th>
                    <th className="pb-2.5">Kategori</th>
                    <th className="pb-2.5 text-right">Harga</th>
                    <th className="pb-2.5 text-right">Terjual</th>
                    <th className="pb-2.5 text-right">Omzet</th>
                    <th className="pb-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {topApps.map((row) => (
                    <tr key={row.app.id} className="hover:bg-[var(--bg-surface-muted)]/60 transition">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <img src={row.app.iconUrl} alt={row.app.name} className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[var(--border-subtle)]" />
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--text-primary)] truncate">{row.app.name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">v{row.app.version}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-2">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ backgroundColor: `${row.categoryColor}1a`, color: row.categoryColor }}>
                          {row.categoryName}
                        </span>
                      </td>
                      <td className="py-3 text-right font-semibold tabular-nums text-[var(--text-secondary)]">
                        {row.app.priceTbd ? 'Harga segera' : row.app.isFree ? 'Gratis' : formatIDR(row.app.discountPrice ?? row.app.price)}
                      </td>
                      <td className="py-3 text-right font-bold tabular-nums">{formatNumber(row.orders)}</td>
                      <td className="py-3 text-right font-extrabold text-teal-600 dark:text-teal-400 tabular-nums">{formatIDR(row.revenue)}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => onEditApp(row.app)}
                          className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="card-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[var(--emerald)]" />
              Transaksi Terbaru
            </h2>
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="text-xs font-bold text-[var(--brand)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
          >
            Semua Transaksi <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentTx.length === 0 ? (
          <EmptyStateBox
            compact
            icon={Receipt}
            title="Belum ada transaksi masuk"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="pb-2.5">Invoice</th>
                  <th className="pb-2.5">Pembeli</th>
                  <th className="pb-2.5">Aplikasi</th>
                  <th className="pb-2.5">Metode</th>
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5 text-right">Total</th>
                  <th className="pb-2.5 text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {recentTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[var(--bg-surface-muted)]/60 transition">
                    <td className="py-3 pr-3 font-mono-num font-bold text-[var(--text-primary)]">{tx.invoiceNumber}</td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[var(--text-primary)]">{tx.buyerName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{tx.buyerCity}</div>
                    </td>
                    <td className="py-3 pr-3 font-medium text-[var(--text-secondary)]">{tx.appName}</td>
                    <td className="py-3 pr-3 text-[var(--text-secondary)]">{getPaymentLabel(tx.paymentMethod, channels).split(' (')[0]}</td>
                    <td className="py-3 pr-3"><TransactionStatusBadge status={tx.status} /></td>
                    <td className="py-3 text-right font-bold tabular-nums">{formatIDR(tx.grossAmount)}</td>
                    <td className="py-3 text-right text-[var(--text-muted)] whitespace-nowrap">{formatRelativeTimeID(tx.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
