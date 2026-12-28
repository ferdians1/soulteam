import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import { DateRangeKey } from '../../types';
import { DATE_RANGE_META } from '../../utils/analytics';
import { formatIDR, formatNumber } from '../../utils/format';

export function DateRangeToolbar({
  range,
  onChange,
  onExport,
  extra,
  disableExport = false,
}: {
  range: DateRangeKey;
  onChange: (r: DateRangeKey) => void;
  onExport: () => void;
  extra?: React.ReactNode;
  disableExport?: boolean;
}) {
  const keys: DateRangeKey[] = ['7d', '30d', '90d', '1y'];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
      <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xs">
        {keys.map((k) => {
          const active = range === k;
          return (
            <button
              key={k}
              onClick={() => onChange(k)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                active
                  ? 'btn-brand shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {DATE_RANGE_META[k].label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        {extra}
        <button
          onClick={onExport}
          disabled={disableExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Ekspor CSV
        </button>
      </div>
    </div>
  );
}

export function TrendPill({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums bg-slate-500/10 text-[var(--text-muted)]">
        0%
      </span>
    );
  }
  const positive = value > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
        positive
          ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
      }`}
    >
      {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {positive ? '+' : ''}
      {value.toFixed(1).replace('.', ',')}%
    </span>
  );
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

export function CustomChartTooltip({
  active,
  payload,
  label,
  valueFormat = 'currency',
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  valueFormat?: 'currency' | 'number' | 'percent' | 'mixed';
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs min-w-[165px]"
      style={{ boxShadow: 'var(--shadow-elevated)' }}
    >
      {label && (
        <div className="font-bold text-[var(--text-primary)] mb-1.5 pb-1.5 border-b border-[var(--border-subtle)]">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          let formatted = formatNumber(val);
          if (valueFormat === 'currency') formatted = formatIDR(val);
          else if (valueFormat === 'percent') formatted = `${val}%`;
          else if (valueFormat === 'mixed') {
            formatted =
              entry.dataKey === 'successRate'
                ? `${val}%`
                : entry.dataKey === 'orders'
                  ? `${formatNumber(val)} order`
                  : formatIDR(val);
          }
          return (
            <div key={`${entry.dataKey ?? idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color ?? '#136194' }} />
                {entry.name}
              </span>
              <span className="font-bold text-[var(--text-primary)] tabular-nums">{formatted}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
