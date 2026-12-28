import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Grid,
  List,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppCategory,
  AppProduct,
  AppStatus,
  PaymentChannelConfig,
  TransactionRecord,
} from '../../types';
import { getAppPackageDownloadUrl } from '../../services/soulteamClient';
import { formatBytes, formatDateID, formatIDR, formatNumber } from '../../utils/format';
import { AppStatusBadge, ConfirmModal, EmptyStateBox } from '../ui/Primitives';

interface AppCatalogViewProps {
  apps: AppProduct[];
  categories: AppCategory[];
  transactions: TransactionRecord[];
  channels: PaymentChannelConfig[];
  globalSearch: string;
  onAddNew: () => void;
  onSyncFromWeb: () => void;
  syncingCatalog: boolean;
  onEditApp: (app: AppProduct) => void;
  onDeleteApp: (appId: string) => void;
  onToggleStatus: (appId: string, status: AppStatus) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, desc?: string) => void;
}

export function AppCatalogView({
  apps,
  categories,
  transactions,
  channels,
  globalSearch,
  onAddNew,
  onSyncFromWeb,
  syncingCatalog,
  onEditApp,
  onDeleteApp,
  onToggleStatus,
  onNotify,
}: AppCatalogViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AppStatus>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [previewApp, setPreviewApp] = useState<AppProduct | null>(null);
  const [activeShot, setActiveShot] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<AppProduct | null>(null);

  const revenueMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.status === 'paid') {
        map.set(tx.appId, (map.get(tx.appId) ?? 0) + tx.grossAmount);
      }
    }
    return map;
  }, [transactions]);

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const filteredApps = useMemo(() => {
    return apps.filter((app) => {
      if (catFilter !== 'all' && app.categoryId !== catFilter) return false;
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (query) {
        const hay = `${app.name} ${app.tagline} ${app.tags.join(' ')} ${app.platform}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    });
  }, [apps, catFilter, statusFilter, query]);

  const getCategory = (id: string) => categories.find((c) => c.id === id);

  const handleDownloadFile = (app: AppProduct) => {
    if (app.fileMeta?.hasServerFile) {
      window.location.href = getAppPackageDownloadUrl(app.id);
      onNotify('success', 'Mengunduh file aplikasi', app.fileMeta.name);
      return;
    }
    onNotify('info', 'Belum ada file biner', 'Unggah file paket melalui tombol Edit terlebih dahulu.');
  };

  const formatAppPrice = (app: AppProduct) => {
    if (app.priceTbd) return 'Harga segera';
    if (app.isFree) return 'Gratis';
    return formatIDR(app.discountPrice ?? app.price);
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Toolbar */}
      <div className="card-surface p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Cari nama aplikasi, tag, platform..."
              className="w-full pl-9 pr-3 py-2 text-xs font-medium input-base"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold input-base cursor-pointer"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AppStatus)}
            className="px-3 py-2 text-xs font-semibold input-base cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="published">Publik</option>
            <option value="review">Review</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'grid' ? 'bg-[var(--bg-surface)] text-[var(--brand)] shadow-xs' : 'text-[var(--text-muted)]'}`}
              aria-label="Tampilan kartu"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[var(--brand)] shadow-xs' : 'text-[var(--text-muted)]'}`}
              aria-label="Tampilan tabel"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={onSyncFromWeb}
            disabled={syncingCatalog}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] text-xs font-bold text-[var(--text-primary)] disabled:opacity-60 cursor-pointer"
            title="Sinkronkan katalog bawaan SOULL (Stock UMKM, POS Kasir, Financial App) ke database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingCatalog ? 'animate-spin' : ''}`} />
            {syncingCatalog ? 'Menyinkronkan...' : 'Sinkronkan Bawaan'}
          </button>
          <button
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-brand text-xs font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Upload Aplikasi
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredApps.length === 0 ? (
        <div className="card-surface">
          <EmptyStateBox
            icon={Package}
            title={apps.length === 0 ? 'Katalog aplikasi masih kosong' : 'Tidak ada aplikasi yang cocok'}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={onSyncFromWeb}
                  disabled={syncingCatalog}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingCatalog ? 'animate-spin' : ''}`} />
                  {syncingCatalog ? 'Menyinkronkan...' : 'Sinkronkan Katalog Bawaan'}
                </button>
                <button
                  onClick={onAddNew}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl btn-brand text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Upload Aplikasi
                </button>
              </div>
            }
          />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredApps.map((app, index) => {
            const cat = getCategory(app.categoryId);
            const rev = revenueMap.get(app.id) ?? 0;
            const orderLabel = app.displayOrder || String(index + 1).padStart(2, '0');
            return (
              <div key={app.id} className="card-surface p-5 flex flex-col justify-between group">
                <div>
                  <div className="rounded-2xl overflow-hidden bg-[#0c1424] border border-[var(--border-subtle)] aspect-[16/10] relative">
                    {app.screenshots[0] ? (
                      <img
                        src={app.screenshots[0]}
                        alt={app.name}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                      />
                    ) : app.iconUrl ? (
                      <div className="w-full h-full flex items-center justify-center p-6">
                        <img src={app.iconUrl} alt={`${app.name} logo`} className="w-24 h-24 rounded-3xl object-cover shadow-xl" />
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-sky-200/70 p-4 text-center">
                        <Package className="w-8 h-8 mb-2 opacity-60" />
                        <span className="text-xs font-semibold">Belum ada screenshot</span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3">
                      <AppStatusBadge status={app.status} />
                    </div>
                  </div>

                  <div className="mt-5 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {app.iconUrl && (
                        <img
                          src={app.iconUrl}
                          alt={`${app.name} logo`}
                          className="w-11 h-11 rounded-xl object-cover border border-[var(--border-subtle)] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div
                          className="text-[11px] font-extrabold uppercase tracking-[0.12em] truncate"
                          style={{ color: cat?.color ?? 'var(--brand-sky)' }}
                        >
                          {cat?.name ?? app.platform}
                        </div>
                        <h3 className="text-xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1 truncate">
                          {app.name}
                        </h3>
                      </div>
                    </div>
                    <span className="text-3xl font-extrabold text-slate-200 dark:text-slate-700/80 leading-none select-none font-mono-num">
                      {orderLabel}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] mt-2 line-clamp-2 leading-relaxed">
                    {app.tagline || app.description}
                  </p>
                </div>

                <div className="mt-5 p-3.5 rounded-2xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] space-y-3">
                  <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                    <button
                      onClick={() => {
                        setPreviewApp(app);
                        setActiveShot(0);
                      }}
                      className="py-2 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      onClick={() => onEditApp(app)}
                      className="py-2 px-3.5 rounded-xl btn-brand text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(app)}
                      className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Hapus aplikasi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {formatNumber(app.salesCount)} terjual · {formatIDR(rev)}
                    </span>
                    <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                      {formatAppPrice(app)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-3">Aplikasi</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">File Paket</th>
                  <th className="py-3 px-3 text-right">Harga</th>
                  <th className="py-3 px-3 text-right">Terjual</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredApps.map((app, index) => {
                  const cat = getCategory(app.categoryId);
                  return (
                    <tr key={app.id} className="hover:bg-[var(--bg-surface-muted)]/60 transition">
                      <td className="py-3 px-4 font-mono-num font-bold text-[var(--text-muted)]">
                        {app.displayOrder || String(index + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[var(--text-primary)]">{app.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          v{app.version} · {app.platform}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {cat ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold" style={{ backgroundColor: `${cat.color}1a`, color: cat.color }}>
                            {cat.name}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {app.fileMeta ? (
                          <button
                            onClick={() => handleDownloadFile(app)}
                            className="inline-flex items-center gap-1 text-[var(--brand)] hover:underline font-mono-num text-[11px] cursor-pointer"
                          >
                            <Download className="w-3 h-3" /> {app.fileMeta.name}
                          </button>
                        ) : (
                          <span className="text-[var(--text-muted)]">Belum ada file</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-bold tabular-nums">{formatAppPrice(app)}</td>
                      <td className="py-3 px-3 text-right font-bold tabular-nums">{formatNumber(app.salesCount)}</td>
                      <td className="py-3 px-3">
                        <select
                          value={app.status}
                          onChange={(e) => onToggleStatus(app.id, e.target.value as AppStatus)}
                          className="text-[11px] font-bold rounded-lg px-2 py-1 input-base cursor-pointer"
                        >
                          <option value="published">Publik</option>
                          <option value="review">Review</option>
                          <option value="draft">Draft</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => { setPreviewApp(app); setActiveShot(0); }} className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer" title="Preview">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button onClick={() => onEditApp(app)} className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer" title="Edit">
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeleteTarget(app)} className="p-1.5 rounded-lg hover:bg-rose-500/12 text-rose-500 cursor-pointer" title="Hapus">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="card-surface max-w-3xl w-full max-h-[90vh] overflow-y-auto animate-fade-up" style={{ boxShadow: 'var(--shadow-elevated)' }}>
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-sky)]">
                  Preview Kartu Web Utama SOULL
                </span>
                <AppStatusBadge status={previewApp.status} />
              </div>
              <button onClick={() => setPreviewApp(null)} className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  {previewApp.iconUrl && (
                    <img
                      src={previewApp.iconUrl}
                      alt={`${previewApp.name} logo`}
                      className="w-16 h-16 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--brand-sky)]">
                      {getCategory(previewApp.categoryId)?.name ?? previewApp.platform}
                    </div>
                    <h2 className="text-2xl font-extrabold text-[var(--text-primary)] mt-1">{previewApp.name}</h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-1">{previewApp.tagline}</p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Harga</div>
                  <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                    {formatAppPrice(previewApp)}
                  </div>
                  <span className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-brand text-xs font-bold">
                    <ShoppingCart className="w-3.5 h-3.5" /> Beli aplikasi
                  </span>
                </div>
              </div>

              {previewApp.screenshots.length > 0 && (
                <div className="space-y-3">
                  <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#0c1424] aspect-[16/10]">
                    <img src={previewApp.screenshots[activeShot] ?? previewApp.screenshots[0]} alt="" className="w-full h-full object-cover" />
                  </div>
                  {previewApp.screenshots.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {previewApp.screenshots.map((s, idx) => (
                        <button
                          key={idx}
                          onClick={() => setActiveShot(idx)}
                          className={`w-24 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${idx === activeShot ? 'border-[var(--brand)]' : 'border-transparent opacity-70'}`}
                        >
                          <img src={s} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-sm font-extrabold mb-1.5">Keterangan Aplikasi</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                  {previewApp.description || 'Belum ada keterangan lengkap.'}
                </p>
              </div>

              {previewApp.features.length > 0 && (
                <ul className="grid sm:grid-cols-2 gap-2">
                  {previewApp.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[var(--text-secondary)] bg-[var(--bg-surface-muted)] p-2.5 rounded-xl">
                      <CheckCircle2 className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div>
                  <div className="font-bold mb-1.5">Channel Pembayaran Terhubung</div>
                  <div className="flex flex-wrap gap-1.5">
                    {previewApp.enabledPaymentMethods.length === 0 ? (
                      <span className="text-[var(--text-muted)]">Belum ditentukan</span>
                    ) : (
                      previewApp.enabledPaymentMethods.map((m) => (
                        <span key={m} className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] font-semibold">
                          {channels.find((c) => c.id === m)?.shortLabel ?? m}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <div className="font-bold mb-1.5">File Paket Server</div>
                  {previewApp.fileMeta ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(previewApp)}
                      className="inline-flex items-center gap-1.5 text-[var(--brand)] hover:underline font-mono-num cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {previewApp.fileMeta.name} ({formatBytes(previewApp.fileMeta.sizeBytes)}) · {formatDateID(previewApp.updatedAt)}
                    </button>
                  ) : (
                    <span className="text-[var(--text-muted)]">Belum ada file diunggah</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Aplikasi?"
        description={`Aplikasi "${deleteTarget?.name ?? ''}" dan file paketnya akan dihapus permanen dari database & server SOULL.`}
        confirmLabel="Ya, Hapus"
        onConfirm={() => {
          if (deleteTarget) onDeleteApp(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
