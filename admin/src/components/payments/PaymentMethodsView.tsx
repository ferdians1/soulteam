import { useState, type FormEvent } from 'react';
import {
  Check,
  Landmark,
  LoaderCircle,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  PaymentMethodId,
  PaymentMethodKind,
  PaymentSettings,
} from '../../types';

interface PaymentMethodsViewProps {
  settings: PaymentSettings;
  onCreateMethod: (payload: {
    kind: PaymentMethodKind;
    institutionName: string;
    accountHolder: string;
    accountNumber: string;
    instructions: string;
    color: string;
  }) => Promise<boolean>;
  onToggleMethod: (id: PaymentMethodId, nextEnabled: boolean) => Promise<void>;
  onDeleteMethod: (id: PaymentMethodId) => Promise<void>;
  notify: (type: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

interface MethodPreset {
  kind: PaymentMethodKind;
  name: string;
}

const METHOD_PRESETS: MethodPreset[] = [
  { kind: 'bank', name: 'BCA' },
  { kind: 'bank', name: 'BRI' },
  { kind: 'bank', name: 'BNI' },
  { kind: 'bank', name: 'Mandiri' },
  { kind: 'bank', name: 'BSI' },
  { kind: 'bank', name: 'CIMB Niaga' },
  { kind: 'bank', name: 'BTN' },
  { kind: 'bank', name: 'Bank lainnya' },
  { kind: 'ewallet', name: 'DANA' },
  { kind: 'ewallet', name: 'GoPay' },
  { kind: 'ewallet', name: 'OVO' },
  { kind: 'ewallet', name: 'ShopeePay' },
  { kind: 'ewallet', name: 'LinkAja' },
  { kind: 'ewallet', name: 'E-wallet lainnya' },
  { kind: 'qris', name: 'QRIS milik usaha' },
  { kind: 'custom', name: 'Metode lainnya' },
];

const CHANNEL_COLORS = ['#136194', '#34a0d6', '#0d9488', '#6366f1', '#d97706', '#ec4899'];

export function PaymentMethodsView({
  settings,
  onCreateMethod,
  onToggleMethod,
  onDeleteMethod,
  notify,
}: PaymentMethodsViewProps) {
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<MethodPreset | null>(null);
  const [methodName, setMethodName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openAddDialog = () => {
    setSelectedPreset(null);
    setMethodName('');
    setAccountHolder('');
    setAccountNumber('');
    setInstructions('');
    setShowAddDialog(true);
  };

  const handleAddMethod = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (!selectedPreset || !methodName.trim() || !accountHolder.trim() || !accountNumber.trim()) {
      notify('warning', 'Data metode belum lengkap', 'Lengkapi nama metode, pemilik akun, dan nomor rekening/akun.');
      return;
    }

    setSubmitting(true);
    try {
      const ok = await onCreateMethod({
        kind: selectedPreset.kind,
        institutionName: methodName.trim(),
        accountHolder: accountHolder.trim(),
        accountNumber: accountNumber.trim(),
        instructions: instructions.trim(),
        color: CHANNEL_COLORS[settings.channels.length % CHANNEL_COLORS.length],
      });
      if (ok) {
        setShowAddDialog(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectPreset = (preset: MethodPreset) => {
    if (selectedPreset !== preset) {
      setAccountHolder('');
      setAccountNumber('');
      setInstructions('');
    }
    setSelectedPreset(preset);
    setMethodName(preset.name.endsWith('lainnya') ? '' : preset.name);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <section className="card-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">Metode Pembayaran SOULL</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Kelola rekening bank, e-wallet, dan QRIS usaha yang tersimpan di database PostgreSQL.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddDialog}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-brand text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Metode
          </button>
        </div>
      </section>

      <div className="flex items-start gap-3 p-4 rounded-2xl bg-teal-500/10 border border-teal-500/25 text-xs text-teal-900 dark:text-teal-200">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          Semua metode pembayaran tersimpan aman di PostgreSQL dan otomatis muncul pada modal pembelian di halaman{' '}
          <strong>/projects</strong>. Pembelian baru masuk dengan status <em>Menunggu</em> sampai admin memverifikasi mutasi
          dan menandainya <em>Lunas</em> di menu Transaksi.
        </p>
      </div>

      <section className="card-surface p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-extrabold">Rekening &amp; E-Wallet Terdaftar</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {settings.channels.filter((channel) => channel.enabled).length} aktif
          </span>
        </div>

        {settings.channels.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
            <Wallet className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">Belum ada metode pembayaran</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Klik “Tambah Metode” untuk mendaftarkan rekening pertama.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {settings.channels.map((channel) => (
              <article
                key={channel.id}
                className={`p-4 rounded-2xl border ${
                  channel.enabled
                    ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)]/40'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] opacity-75'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] flex items-center justify-center text-[var(--brand)] shrink-0">
                    {channel.kind === 'bank' ? (
                      <Landmark className="w-5 h-5" />
                    ) : channel.kind === 'qris' ? (
                      <QrCode className="w-5 h-5" />
                    ) : (
                      <Wallet className="w-5 h-5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-extrabold truncate">{channel.label}</h4>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{channel.group}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={channel.enabled}
                        aria-label={`${channel.enabled ? 'Nonaktifkan' : 'Aktifkan'} ${channel.label}`}
                        onClick={() => void onToggleMethod(channel.id, !channel.enabled)}
                        className={`w-10 h-6 rounded-full p-0.5 transition cursor-pointer shrink-0 ${
                          channel.enabled ? 'bg-[var(--brand)]' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            channel.enabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div>
                        <dt className="text-[var(--text-muted)]">Atas nama</dt>
                        <dd className="font-bold text-[var(--text-primary)] truncate">{channel.accountHolder}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Nomor rekening/akun</dt>
                        <dd className="font-mono-num font-bold text-[var(--text-primary)] break-all">
                          {channel.accountNumber}
                        </dd>
                      </div>
                    </dl>
                    {channel.instructions && (
                      <p className="mt-2 text-[11px] text-[var(--text-secondary)]">{channel.instructions}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteMethod(channel.id)}
                    title={`Hapus ${channel.label}`}
                    aria-label={`Hapus ${channel.label}`}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {showAddDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-payment-method-title"
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl p-5 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="add-payment-method-title" className="text-lg font-extrabold">Tambah Metode Pembayaran</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Pilih jenis rekening atau dompet digital milik usaha.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDialog(false)}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {METHOD_PRESETS.map((preset) => {
                const selected = selectedPreset === preset;
                return (
                  <button
                    key={`${preset.kind}-${preset.name}`}
                    type="button"
                    onClick={() => selectPreset(preset)}
                    className={`p-3 rounded-xl border text-left text-xs font-bold transition cursor-pointer ${
                      selected
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span>{preset.name}</span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedPreset && (
              <form onSubmit={handleAddMethod} className="mt-5 pt-5 border-t border-[var(--border-subtle)] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                      Nama Bank / E-Wallet / Metode
                    </label>
                    <input
                      value={methodName}
                      onChange={(event) => setMethodName(event.target.value)}
                      maxLength={60}
                      required
                      className="w-full px-3.5 py-2.5 text-sm input-base"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                      Nama Pemilik / Penerima
                    </label>
                    <input
                      value={accountHolder}
                      onChange={(event) => setAccountHolder(event.target.value)}
                      maxLength={100}
                      autoComplete="off"
                      required
                      className="w-full px-3.5 py-2.5 text-sm input-base"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                      {selectedPreset.kind === 'ewallet'
                        ? 'Nomor HP / ID E-Wallet'
                        : selectedPreset.kind === 'qris'
                          ? 'Nomor Merchant / Referensi QRIS'
                          : 'Nomor Rekening'}
                    </label>
                    <input
                      value={accountNumber}
                      onChange={(event) => setAccountNumber(event.target.value)}
                      maxLength={80}
                      autoComplete="off"
                      required
                      className="w-full px-3.5 py-2.5 text-sm font-mono-num input-base"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                      Instruksi tambahan (opsional)
                    </label>
                    <textarea
                      value={instructions}
                      onChange={(event) => setInstructions(event.target.value)}
                      maxLength={300}
                      rows={2}
                      className="w-full px-3.5 py-2.5 text-sm input-base resize-y"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddDialog(false)}
                    className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-brand text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {submitting ? 'Menyimpan...' : 'Tambahkan'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
