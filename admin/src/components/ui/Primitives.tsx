import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  Cpu,
  Gamepad2,
  GraduationCap,
  Info,
  Layers,
  Moon,
  Palette,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { AppStatus, ToastMessage, TransactionStatus } from '../../types';

export const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Store,
  CheckSquare,
  Wallet,
  Palette,
  GraduationCap,
  Cpu,
  ShoppingBag,
  Gamepad2,
  Briefcase,
  BarChart3,
  BookOpen,
  Layers,
  Sparkles,
};

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICON_MAP[name] ?? Layers;
  return <Icon className={className} />;
}

/**
 * Brand emblem inspired directly by the user's main SOULL . web header
 */
export function BrandLogo({
  size = 'md',
  light = false,
  subtitle = 'Admin Console',
}: {
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
  subtitle?: string | null;
}) {
  const circle = size === 'lg' ? 'w-11 h-11' : size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const wordSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';
  const dotSize = size === 'lg' ? 'w-2 h-2' : 'w-1.5 h-1.5';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${circle} rounded-full bg-[#0b1322] border border-sky-400/35 flex items-center justify-center shadow-md shrink-0 relative`}
      >
        <svg viewBox="0 0 32 32" className="w-[78%] h-[78%]" fill="none">
          <circle cx="16" cy="16" r="13" stroke="rgba(92,192,238,0.4)" strokeWidth="1.2" />
          <path
            d="M20.4 11.2C19.6 9.8 18 9 16 9C13.3 9 11.5 10.4 11.5 12.2C11.5 14.3 13.8 14.9 16.2 15.5C18.6 16.1 20.8 16.8 20.8 19.2C20.8 21.4 18.8 23 15.9 23C13.6 23 11.8 22 11 20.4"
            stroke="#eef6fb"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="22.8" cy="21.5" r="1.4" fill="#34a0d6" />
        </svg>
      </div>
      <div className="leading-none min-w-0">
        <div className={`flex items-baseline gap-1 font-extrabold tracking-tight ${wordSize} ${light ? 'text-white' : 'text-[var(--text-primary)]'}`}>
          <span>SOULL</span>
          <span className={`${dotSize} rounded-full bg-[#34a0d6] inline-block shrink-0 mb-0.5`} />
        </div>
        {subtitle && (
          <div className={`text-[10px] font-bold uppercase tracking-[0.14em] mt-1 ${light ? 'text-sky-200/80' : 'text-[var(--brand-sky)]'}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Pill-shaped theme toggle matching the SOULL . main navbar
 */
export function ThemeTogglePill({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark';
  onToggle: () => void;
}) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      className="relative inline-flex items-center w-16 h-9 p-1 rounded-full border-2 border-[var(--brand-sky)]/55 bg-[var(--bg-surface)] transition cursor-pointer shrink-0"
    >
      <span className="flex items-center justify-center w-6 h-6 text-[var(--text-muted)] z-10">
        <Moon className={`w-3.5 h-3.5 ${!isDark ? 'text-[var(--text-primary)]' : 'text-slate-400'}`} />
      </span>
      <span className="flex items-center justify-center w-6 h-6 ml-auto text-[var(--text-muted)] z-10">
        <Sun className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-slate-300'}`} />
      </span>
      <span
        className={`absolute top-1 left-1 w-6 h-6 rounded-full shadow-sm transition-transform duration-200 ${
          isDark ? 'translate-x-7 bg-slate-800 border border-slate-700' : 'translate-x-0 bg-[#eef4f8] border border-slate-200'
        }`}
      />
    </button>
  );
}

export function EmptyStateBox({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-8 px-4' : 'py-12 px-6'}`}>
      <div className="w-12 h-12 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-sm font-bold text-[var(--text-primary)]">{title}</div>
      {description && <p className="text-xs text-[var(--text-muted)] mt-1 max-w-sm leading-relaxed">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AppStatusBadge({ status }: { status: AppStatus }) {
  const map: Record<AppStatus, { label: string; cls: string; dot: string }> = {
    published: {
      label: 'Publik',
      cls: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
      dot: 'bg-teal-500',
    },
    review: {
      label: 'Review',
      cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
      dot: 'bg-amber-500',
    },
    draft: {
      label: 'Draft',
      cls: 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border-slate-500/25',
      dot: 'bg-slate-400',
    },
  };
  const item = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} />
      {item.label}
    </span>
  );
}

export function TransactionStatusBadge({ status }: { status: TransactionStatus }) {
  const map: Record<TransactionStatus, { label: string; cls: string }> = {
    paid: {
      label: 'Lunas',
      cls: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
    },
    pending: {
      label: 'Menunggu',
      cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    },
    failed: {
      label: 'Gagal',
      cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    },
    refunded: {
      label: 'Refund',
      cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    },
  };
  const item = map[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 className="w-5 h-5 text-teal-500 shrink-0" />,
          error: <XCircle className="w-5 h-5 text-rose-500 shrink-0" />,
          warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
          info: <Info className="w-5 h-5 text-[#136194] dark:text-sky-400 shrink-0" />,
        };
        return (
          <div
            key={t.id}
            className="pointer-events-auto card-surface p-3.5 flex items-start gap-3 animate-fade-up"
            style={{ boxShadow: 'var(--shadow-elevated)' }}
          >
            {iconMap[t.type]}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{t.title}</div>
              {t.description && (
                <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  {t.description}
                </div>
              )}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded-md cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Hapus',
  danger = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
      <div className="card-surface max-w-md w-full p-6 animate-fade-up" style={{ boxShadow: 'var(--shadow-elevated)' }}>
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-rose-500/12 text-rose-500' : 'bg-[var(--brand-soft)] text-[var(--brand)]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">{title}</h3>
            <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{description}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 mt-6">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            Batal
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white cursor-pointer ${
              danger ? 'bg-rose-600 hover:bg-rose-700' : 'btn-brand'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
