import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  LoaderCircle,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppProduct,
  PaymentChannelConfig,
  PaymentMethodId,
  TransactionRecord,
  TransactionStatus,
} from '../../types';
import { downloadTextFile, formatDateID, formatIDR, getPaymentLabel } from '../../utils/format';
import { EmptyStateBox, TransactionStatusBadge } from '../ui/Primitives';

interface TransactionsViewProps {
  apps: AppProduct[];
  transactions: TransactionRecord[];
  channels: PaymentChannelConfig[];
  globalSearch: string;
  onCreateTransaction: (payload: {
    appId: string;
    buyerName: string;
    buyerEmail: string;
    buyerCity: string;
    paymentMethod: string;
    grossAmount?: number;
    status: TransactionStatus;
    notes: string;
  }) => Promise<boolean>;
  onUpdateStatus: (txId: string, newStatus: TransactionStatus) => Promise<void>;
  onExportCSV: () => void;
}

export function TransactionsView({
  apps,
  transactions,
  channels,
  globalSearch,
  onCreateTransaction,
  onUpdateStatus,
  onExportCSV,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethodId>('all');
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Manual order fields
  const [formAppId, setFormAppId] = useState('');
  const [formBuyerName, setFormBuyerName] = useState('');
  const [formBuyerEmail, setFormBuyerEmail] = useState('');
  const [formBuyerCity, setFormBuyerCity] = useState('');
  const [formPaymentMethod, setFormPaymentMethod] = useState('');
  const [formGrossAmount, setFormGrossAmount] = useState('');
  const [formStatus, setFormStatus] = useState<TransactionStatus>('paid');
  const [formNotes, setFormNotes] = useState('');

  const query = (search || globalSearch).trim().toLowerCase();

  const summary = useMemo(() => {
    const paid = transactions.filter((t) => t.status === 'paid');
    const pending = transactions.filter((t) => t.status === 'pending');
    const refunded = transactions.filter((t) => t.status === 'refunded');
    return {
      paidSum: paid.reduce((s, t) => s + t.netAmount, 0),
      pendingSum: pending.reduce((s, t) => s + t.grossAmount, 0),
      refundSum: refunded.reduce((s, t) => s + t.grossAmount, 0),
      feeSum: paid.reduce((s, t) => s + t.gatewayFee, 0),
    };
  }, [transactions]);

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (methodFilter !== 'all' && tx.paymentMethod !== methodFilter) return false;
      if (query) {
        const hay = `${tx.invoiceNumber} ${tx.buyerName} ${tx.buyerEmail} ${tx.appName} ${tx.buyerCity}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    });
  }, [transactions, statusFilter, methodFilter, query]);

  const openCreateModal = () => {
    const firstApp = apps[0];
    setFormAppId(firstApp?.id ?? '');
    setFormGrossAmount(firstApp ? String(firstApp.discountPrice ?? firstApp.price ?? 0) : '');
    setFormPaymentMethod(channels.find((c) => c.enabled)?.id ?? 'manual');
    setFormBuyerName('');
    setFormBuyerEmail('');
    setFormBuyerCity('');
    setFormStatus('paid');
    setFormNotes('');
    setCreateOpen(true);
  };

  const handleSelectApp = (appId: string) => {
    setFormAppId(appId);
    const chosen = apps.find((a) => a.id === appId);
    if (chosen) {
      setFormGrossAmount(String(chosen.isFree ? 0 : (chosen.discountPrice ?? chosen.price ?? 0)));
    }
  };

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || !formAppId) return;
    setSubmitting(true);
    try {
      const ok = await onCreateTransaction({
        appId: formAppId,
        buyerName: formBuyerName.trim(),
        buyerEmail: formBuyerEmail.trim(),
        buyerCity: formBuyerCity.trim(),
        paymentMethod: formPaymentMethod || 'manual',
        grossAmount: formGrossAmount !== '' ? Number(formGrossAmount.replace(/\D/g, '')) : undefined,
        status: formStatus,
        notes: formNotes.trim(),
      });
      if (ok) {
        setCreateOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceipt = (tx: TransactionRecord) => {
    const content = [
      '========================================',
      '              SOULL . STORE             ',
      '            BUKTI PEMBAYARAN            ',
      '========================================',
      `Invoice   : ${tx.invoiceNumber}`,
      `Tanggal   : ${formatDateID(tx.createdAt, true)}`,
      `Status    : ${tx.status.toUpperCase()}`,
      `Pembeli   : ${tx.buyerName} (${tx.buyerEmail})`,
      `Aplikasi  : ${tx.appName}`,
      `Metode    : ${getPaymentLabel(tx.paymentMethod, channels)}`,
      `Nominal   : ${formatIDR(tx.grossAmount)}`,
      `Biaya Fee : ${formatIDR(tx.gatewayFee)}`,
      `Bersih    : ${formatIDR(tx.netAmount)}`,
      '========================================',
    ].join('\n');
    downloadTextFile(`${tx.invoiceNumber}.txt`, content, 'text/plain;charset=utf-8;');
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Total Dana Bersih</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />
          </div>
          <div className="text-xl font-extrabold text-[var(--text-primary)] mt-1.5 tabular-nums">{formatIDR(summary.paidSum)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Menunggu Pembayaran</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-extrabold text-[var(--text-primary)] mt-1.5 tabular-nums">{formatIDR(summary.pendingSum)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Total Refund</span>
            <RotateCcw className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-xl font-extrabold text-[var(--text-primary)] mt-1.5 tabular-nums">{formatIDR(summary.refundSum)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Total Biaya Gateway</span>
            <XCircle className="w-4 h-4 text-[var(--brand)]" />
          </div>
          <div className="text-xl font-extrabold text-[var(--text-primary)] mt-1.5 tabular-nums">{formatIDR(summary.feeSum)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari invoice, pembeli, aplikasi..."
              className="w-full pl-9 pr-3 py-2 text-xs font-medium input-base"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)} className="px-3 py-2 text-xs font-semibold input-base cursor-pointer">
            <option value="all">Semua Status</option>
            <option value="paid">Lunas</option>
            <option value="pending">Menunggu</option>
            <option value="failed">Gagal</option>
            <option value="refunded">Refund</option>
          </select>
          <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethodId)} className="px-3 py-2 text-xs font-semibold input-base cursor-pointer">
            <option value="all">Semua Metode</option>
            {channels.map((c) => (
              <option key={c.id} value={c.id}>{c.shortLabel}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={openCreateModal}
            disabled={apps.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-brand text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Catat Transaksi
          </button>
          <button
            onClick={onExportCSV}
            disabled={transactions.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor CSV
          </button>
        </div>
      </div>

      {/* Table / Empty State */}
      <div className="card-surface overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyStateBox
            icon={Receipt}
            title={transactions.length === 0 ? 'Belum ada transaksi tercatat' : 'Tidak ada transaksi yang cocok'}
            action={
              apps.length > 0 && transactions.length === 0 ? (
                <button onClick={openCreateModal} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-brand text-xs font-bold cursor-pointer">
                  <Plus className="w-4 h-4" /> Catat Transaksi Manual
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[880px]">
              <thead>
                <tr className="bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-3">Pembeli</th>
                  <th className="py-3 px-3">Aplikasi</th>
                  <th className="py-3 px-3">Metode</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Kotor</th>
                  <th className="py-3 px-3 text-right">Fee</th>
                  <th className="py-3 px-3 text-right">Bersih</th>
                  <th className="py-3 px-3">Tanggal</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[var(--bg-surface-muted)]/60 transition">
                    <td className="py-3 px-4 font-mono-num font-bold">{tx.invoiceNumber}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold">{tx.buyerName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{tx.buyerEmail}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[var(--text-secondary)]">{tx.appName}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-[11px] font-bold">
                        {channels.find((c) => c.id === tx.paymentMethod)?.shortLabel ?? tx.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-3"><TransactionStatusBadge status={tx.status} /></td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatIDR(tx.grossAmount)}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-amber-600">-{formatIDR(tx.gatewayFee)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-extrabold">{formatIDR(tx.netAmount)}</td>
                    <td className="py-3 px-3 text-[var(--text-muted)] whitespace-nowrap">{formatDateID(tx.createdAt, true)}</td>
                    <td className="py-3 px-4 text-right">
                      <button onClick={() => setSelectedTx(tx)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                        <Eye className="w-3.5 h-3.5" /> Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Manual Transaction Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
          <form onSubmit={handleCreateSubmit} className="card-surface max-w-lg w-full p-6 space-y-4 animate-fade-up" style={{ boxShadow: 'var(--shadow-elevated)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Catat Transaksi Manual</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Aplikasi</label>
                <select value={formAppId} onChange={(e) => handleSelectApp(e.target.value)} required className="w-full px-3 py-2 text-xs font-semibold input-base cursor-pointer">
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Nama Pembeli</label>
                <input value={formBuyerName} onChange={(e) => setFormBuyerName(e.target.value)} required className="w-full px-3 py-2 text-xs input-base" placeholder="Budi Santoso" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Email Pembeli</label>
                <input type="email" value={formBuyerEmail} onChange={(e) => setFormBuyerEmail(e.target.value)} required className="w-full px-3 py-2 text-xs input-base" placeholder="budi@email.com" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Kota (Opsional)</label>
                <input value={formBuyerCity} onChange={(e) => setFormBuyerCity(e.target.value)} className="w-full px-3 py-2 text-xs input-base" placeholder="Jakarta" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Nominal (IDR)</label>
                <input value={formGrossAmount} onChange={(e) => setFormGrossAmount(e.target.value.replace(/\D/g, ''))} className="w-full px-3 py-2 text-xs font-mono-num input-base" placeholder="13000" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Metode Pembayaran</label>
                <select value={formPaymentMethod} onChange={(e) => setFormPaymentMethod(e.target.value)} className="w-full px-3 py-2 text-xs font-semibold input-base cursor-pointer">
                  <option value="manual">Manual / Cash</option>
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Status Awal</label>
                <select value={formStatus} onChange={(e) => setFormStatus(e.target.value as TransactionStatus)} className="w-full px-3 py-2 text-xs font-semibold input-base cursor-pointer">
                  <option value="paid">Lunas</option>
                  <option value="pending">Menunggu</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Catatan</label>
                <input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} className="w-full px-3 py-2 text-xs input-base" placeholder="Contoh: Pembelian via WhatsApp" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl btn-brand text-xs font-bold disabled:opacity-60 cursor-pointer">
                {submitting && <LoaderCircle className="w-3.5 h-3.5 animate-spin" />}
                Simpan Transaksi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
          <div className="card-surface max-w-lg w-full p-6 space-y-5 animate-fade-up" style={{ boxShadow: 'var(--shadow-elevated)' }}>
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Detail Invoice</div>
                <h3 className="text-lg font-extrabold font-mono-num">{selectedTx.invoiceNumber}</h3>
              </div>
              <button onClick={() => setSelectedTx(null)} className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
              <span className="text-xs font-semibold">Status Pembayaran</span>
              <TransactionStatusBadge status={selectedTx.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-[var(--text-muted)]">Pembeli</div><div className="font-bold mt-0.5">{selectedTx.buyerName}</div><div className="text-[var(--text-muted)]">{selectedTx.buyerEmail}</div></div>
              <div><div className="text-[var(--text-muted)]">Tanggal</div><div className="font-bold mt-0.5">{formatDateID(selectedTx.createdAt, true)}</div></div>
              <div><div className="text-[var(--text-muted)]">Aplikasi</div><div className="font-bold mt-0.5">{selectedTx.appName}</div></div>
              <div><div className="text-[var(--text-muted)]">Metode</div><div className="font-bold mt-0.5 capitalize">{getPaymentLabel(selectedTx.paymentMethod, channels).split(' (')[0]}</div></div>
            </div>
            {selectedTx.notes && (
              <div className="p-3 rounded-xl bg-[var(--bg-surface-muted)] text-xs text-[var(--text-secondary)]">
                <span className="font-bold text-[var(--text-primary)]">Catatan:</span> {selectedTx.notes}
              </div>
            )}
            <div className="border-t border-b border-[var(--border-subtle)] py-3 space-y-1.5 text-xs">
              <div className="flex justify-between"><span>Nominal</span><span className="font-semibold tabular-nums">{formatIDR(selectedTx.grossAmount)}</span></div>
              <div className="flex justify-between"><span>Biaya Gateway</span><span className="font-semibold text-amber-600 tabular-nums">-{formatIDR(selectedTx.gatewayFee)}</span></div>
              <div className="flex justify-between text-sm font-extrabold pt-1"><span>Bersih Masuk</span><span className="text-teal-600 tabular-nums">{formatIDR(selectedTx.netAmount)}</span></div>
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button onClick={() => handleDownloadReceipt(selectedTx)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Unduh Struk
              </button>
              <div className="flex gap-2">
                {selectedTx.status === 'pending' && (
                  <>
                    <button
                      onClick={() => {
                        void onUpdateStatus(selectedTx.id, 'failed');
                        setSelectedTx({ ...selectedTx, status: 'failed' });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-rose-500/35 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      Tandai Gagal
                    </button>
                    <button
                      onClick={() => {
                        void onUpdateStatus(selectedTx.id, 'paid');
                        setSelectedTx({ ...selectedTx, status: 'paid' });
                      }}
                      className="px-3.5 py-2 rounded-xl btn-brand text-xs font-bold cursor-pointer"
                    >
                      Verifikasi Lunas
                    </button>
                  </>
                )}
                {selectedTx.status === 'paid' && (
                  <button
                    onClick={() => {
                      void onUpdateStatus(selectedTx.id, 'refunded');
                      setSelectedTx({ ...selectedTx, status: 'refunded' });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Proses Refund
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
