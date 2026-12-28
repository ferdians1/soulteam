import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  FileArchive,
  ImagePlus,
  LoaderCircle,
  Package,
  Plus,
  ShoppingCart,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  AppCategory,
  AppPlatform,
  AppProduct,
  AppStatus,
  LicenseType,
  PaymentChannelConfig,
  PaymentMethodId,
} from '../../types';
import { makeAppIcon } from '../../utils/artwork';
import { formatBytes, formatIDR } from '../../utils/format';
import { compressImageFile } from '../../utils/storage';

interface AppUploadStudioProps {
  editingApp: AppProduct | null;
  categories: AppCategory[];
  channels: PaymentChannelConfig[];
  nextOrderNumber: number;
  teamName: string;
  onQuickAddCategory: (name: string, color: string) => Promise<AppCategory | null>;
  onSave: (
    app: AppProduct,
    isEdit: boolean,
    pendingPackageFile: File | null,
    removeExistingPackage: boolean,
  ) => Promise<void>;
  onCancel: () => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, desc?: string) => void;
}

const PLATFORMS: AppPlatform[] = ['Web / SaaS', 'Android', 'iOS', 'Windows', 'macOS', 'Multi-Platform'];
const QUICK_COLORS = ['#136194', '#34a0d6', '#0d9488', '#6366f1', '#d97706', '#ec4899'];

export function AppUploadStudio({
  editingApp,
  categories,
  channels,
  nextOrderNumber,
  teamName,
  onQuickAddCategory,
  onSave,
  onCancel,
  onNotify,
}: AppUploadStudioProps) {
  const [displayOrder, setDisplayOrder] = useState(
    editingApp?.displayOrder ?? String(nextOrderNumber).padStart(2, '0'),
  );
  const [name, setName] = useState(editingApp?.name ?? '');
  const [tagline, setTagline] = useState(editingApp?.tagline ?? '');
  const [description, setDescription] = useState(editingApp?.description ?? '');
  const [developer, setDeveloper] = useState(editingApp?.developer ?? teamName);
  const [version, setVersion] = useState(editingApp?.version ?? '1.0.0');
  const [platform, setPlatform] = useState<AppPlatform>(editingApp?.platform ?? 'Android');
  const [categoryId, setCategoryId] = useState(editingApp?.categoryId ?? categories[0]?.id ?? '');
  const [status, setStatus] = useState<AppStatus>(editingApp?.status ?? 'published');
  const [changelog, setChangelog] = useState(editingApp?.changelog ?? '');
  const [tagsInput, setTagsInput] = useState(editingApp?.tags.join(', ') ?? '');
  const [features, setFeatures] = useState<string[]>(editingApp?.features ?? []);
  const [newFeature, setNewFeature] = useState('');

  const initialPriceMode = editingApp?.priceTbd ? 'tbd' : editingApp?.isFree ? 'free' : 'paid';
  const [priceMode, setPriceMode] = useState<'paid' | 'tbd' | 'free'>(initialPriceMode);
  const [price, setPrice] = useState(editingApp?.price ? String(editingApp.price) : '');
  const [discountPrice, setDiscountPrice] = useState(editingApp?.discountPrice ? String(editingApp.discountPrice) : '');
  const [licenseType, setLicenseType] = useState<LicenseType>(editingApp?.licenseType ?? 'one_time');
  const [selectedMethods, setSelectedMethods] = useState<PaymentMethodId[]>(
    editingApp?.enabledPaymentMethods ?? [],
  );

  const [iconUrl, setIconUrl] = useState(editingApp?.iconUrl ?? '');
  const [screenshots, setScreenshots] = useState<string[]>(editingApp?.screenshots ?? []);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [removeExistingPackage, setRemoveExistingPackage] = useState(false);
  const [fileMeta, setFileMeta] = useState(editingApp?.fileMeta ?? null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [showAddCat, setShowAddCat] = useState(categories.length === 0);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(QUICK_COLORS[0]);
  const [creatingCat, setCreatingCat] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);
  const shotsInputRef = useRef<HTMLInputElement>(null);

  const numericPrice = Math.max(0, Number(price.replace(/\D/g, '')) || 0);
  const numericDiscount = discountPrice ? Math.max(0, Number(discountPrice.replace(/\D/g, '')) || 0) : 0;
  const effectivePrice =
    priceMode === 'paid' ? (numericDiscount > 0 && numericDiscount < numericPrice ? numericDiscount : numericPrice) : 0;

  const availableChannels = channels.filter((channel) => channel.enabled);
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const previewIcon = useMemo(() => {
    if (iconUrl) return iconUrl;
    const initials = (name || 'SL')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    return makeAppIcon(initials || 'SL', selectedCategory?.color ?? '#136194', '#0b1322');
  }, [iconUrl, name, selectedCategory]);

  const handlePackageFile = (file: File) => {
    setPendingFile(file);
    setRemoveExistingPackage(false);
    setFileMeta({
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'application/octet-stream',
      checksum: 'Akan dihitung SHA-256 di server saat disimpan',
      uploadedAt: new Date().toISOString(),
      hasServerFile: false,
    });
    onNotify('success', 'File aplikasi siap diunggah', `${file.name} (${formatBytes(file.size)})`);
  };

  const handleIconSelect = async (file: File) => {
    try {
      setIconUrl(await compressImageFile(file, 256, 0.88));
    } catch {
      onNotify('error', 'Gagal memproses gambar ikon');
    }
  };

  const handleScreenshotsSelect = async (files: FileList) => {
    const remaining = 6 - screenshots.length;
    if (remaining <= 0) {
      onNotify('warning', 'Maksimal 6 screenshot per aplikasi');
      return;
    }
    const list = Array.from(files).slice(0, remaining);
    const added: string[] = [];
    for (const f of list) {
      try {
        added.push(await compressImageFile(f, 920, 0.82));
      } catch {
        // skip unreadable image
      }
    }
    if (added.length > 0) {
      setScreenshots((prev) => [...prev, ...added]);
    }
  };

  const handleCreateQuickCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed || creatingCat) return;
    setCreatingCat(true);
    try {
      const created = await onQuickAddCategory(trimmed, newCatColor);
      if (created) {
        setCategoryId(created.id);
        setNewCatName('');
        setShowAddCat(false);
      }
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (!name.trim()) {
      onNotify('error', 'Nama aplikasi wajib diisi');
      return;
    }
    if (!categoryId) {
      onNotify('error', 'Kategori aplikasi wajib dipilih', 'Buat kategori baru atau pilih kategori yang sudah tersedia.');
      return;
    }
    if (priceMode === 'paid' && numericPrice <= 0) {
      onNotify('error', 'Masukkan harga jual atau pilih opsi "Harga segera" / "Gratis"');
      return;
    }

    const appPayload: AppProduct = {
      id: editingApp?.id ?? '',
      slug: editingApp?.slug,
      displayOrder: displayOrder.trim() || String(nextOrderNumber).padStart(2, '0'),
      name: name.trim(),
      tagline: tagline.trim(),
      description: description.trim(),
      features: features.filter((f) => f.trim().length > 0),
      changelog: changelog.trim(),
      developer: developer.trim() || teamName,
      version: version.trim() || '1.0.0',
      platform,
      categoryId,
      price: priceMode === 'paid' ? numericPrice : 0,
      discountPrice:
        priceMode === 'paid' && numericDiscount > 0 && numericDiscount < numericPrice ? numericDiscount : undefined,
      priceTbd: priceMode === 'tbd',
      isFree: priceMode === 'free',
      licenseType,
      status,
      iconUrl: iconUrl || previewIcon,
      screenshots,
      tags: tagsInput
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      enabledPaymentMethods:
        priceMode === 'paid'
          ? selectedMethods.filter((id) => availableChannels.some((channel) => channel.id === id))
          : [],
      detailUrl: editingApp?.detailUrl ?? '',
      fileMeta,
      salesCount: editingApp?.salesCount ?? 0,
      downloadsCount: editingApp?.downloadsCount ?? 0,
      rating: editingApp?.rating ?? 0,
      viewsCount: editingApp?.viewsCount ?? 0,
      createdAt: editingApp?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onSave(appPayload, Boolean(editingApp), pendingFile, removeExistingPackage);
    } finally {
      setSaving(false);
    }
  };

  const previewPriceText =
    priceMode === 'tbd' ? 'Harga segera' : priceMode === 'free' ? 'Gratis' : formatIDR(effectivePrice);

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 animate-fade-up">
      <div className="xl:col-span-8 space-y-6">
        {/* 1. File Paket */}
        <section className="card-surface p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2 mb-1">
            <FileArchive className="w-4 h-4 text-[var(--brand)]" />
            1. Upload File Paket Aplikasi (Server Storage)
          </h2>
          <p className="text-xs text-[var(--text-muted)] mb-3">
            File diunggah langsung ke penyimpanan aman server SOULL dengan verifikasi checksum SHA-256 (maks. 100 MB).
          </p>

          <div
            onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handlePackageFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
              isDraggingFile
                ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                : 'border-[var(--border-strong)] hover:border-[var(--brand)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".apk,.aab,.zip,.rar,.7z,.exe,.msi,.dmg,.ipa"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePackageFile(f);
              }}
            />
            <div className="w-11 h-11 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center mx-auto mb-2.5">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              Tarik &amp; lepas file aplikasi (.apk, .zip, .exe, .dmg), atau klik untuk memilih
            </div>
          </div>

          {fileMeta && (
            <div className="mt-3 p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[var(--emerald)] shrink-0" />
              <div className="flex-1 min-w-0 text-xs">
                <div className="font-bold font-mono-num truncate">{fileMeta.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {formatBytes(fileMeta.sizeBytes)} · {fileMeta.hasServerFile ? `SHA-256: ${fileMeta.checksum.slice(0, 16)}...` : fileMeta.checksum}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFileMeta(null);
                  setPendingFile(null);
                  if (editingApp?.fileMeta?.hasServerFile) {
                    setRemoveExistingPackage(true);
                  }
                }}
                className="p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                aria-label="Hapus file paket"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>

        {/* 2. Gambar Aplikasi */}
        <section className="card-surface p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[var(--brand-sky)]" />
              2. Gambar Aplikasi (Ikon &amp; Screenshot)
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <img src={previewIcon} alt="Ikon" className="w-16 h-16 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0" />
            <div>
              <input ref={iconInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleIconSelect(f); }} />
              <button type="button" onClick={() => iconInputRef.current?.click()} className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                Pilih Ikon (1:1)
              </button>
              {iconUrl && (
                <button type="button" onClick={() => setIconUrl('')} className="ml-2 text-xs font-semibold text-rose-500 cursor-pointer">
                  Hapus
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <input ref={shotsInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void handleScreenshotsSelect(e.target.files); }} />
            {screenshots.map((shot, idx) => (
              <div key={idx} className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] aspect-[16/10] bg-[#0c1424] group">
                <img src={shot} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  aria-label="Hapus screenshot"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                {idx === 0 && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[var(--brand)] text-white text-[10px] font-bold">
                    Cover
                  </span>
                )}
              </div>
            ))}
            {screenshots.length < 6 && (
              <button
                type="button"
                onClick={() => shotsInputRef.current?.click()}
                className="aspect-[16/10] rounded-xl border-2 border-dashed border-[var(--border-strong)] hover:border-[var(--brand)] hover:bg-[var(--bg-surface-muted)] flex flex-col items-center justify-center gap-1 text-[var(--text-muted)] hover:text-[var(--brand)] cursor-pointer"
              >
                <ImagePlus className="w-5 h-5" />
                <span className="text-[11px] font-bold">Tambah Screenshot</span>
              </button>
            )}
          </div>
        </section>

        {/* 3. Detail & Keterangan */}
        <section className="card-surface p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">3. Keterangan &amp; Kategori Aplikasi</h2>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                Nama Aplikasi <span className="text-rose-500">*</span>
              </label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Stock UMKM" className="w-full px-3.5 py-2.5 text-sm input-base" required />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Urutan</label>
              <input value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} placeholder="01" className="w-full px-3 py-2.5 text-sm font-mono-num text-center input-base" />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Deskripsi Singkat Kartu</label>
              <input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Ringkasan 1-2 kalimat yang tampil pada kartu web utama..." className="w-full px-3.5 py-2.5 text-sm input-base" />
            </div>

            <div className="sm:col-span-3">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Kategori Aplikasi</label>
                <button type="button" onClick={() => setShowAddCat((p) => !p)} className="text-[11px] font-bold text-[var(--brand)] hover:underline cursor-pointer">
                  {showAddCat ? 'Tutup' : '+ Buat Kategori'}
                </button>
              </div>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3.5 py-2.5 text-sm font-semibold input-base cursor-pointer">
                <option value="">— Pilih kategori —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              {showAddCat && (
                <div className="mt-2 p-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] space-y-2">
                  <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="Nama kategori (mis: UMKM APP)" className="w-full px-3 py-1.5 text-xs input-base" />
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1.5">
                      {QUICK_COLORS.map((col) => (
                        <button key={col} type="button" onClick={() => setNewCatColor(col)} className={`w-5 h-5 rounded-full cursor-pointer ${newCatColor === col ? 'ring-2 ring-offset-1 ring-[var(--brand)]' : ''}`} style={{ backgroundColor: col }} />
                      ))}
                    </div>
                    <button type="button" disabled={creatingCat} onClick={() => void handleCreateQuickCategory()} className="px-3 py-1 rounded-lg btn-brand text-xs font-bold disabled:opacity-60 cursor-pointer">
                      {creatingCat ? 'Menyimpan...' : 'Tambah'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Platform</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value as AppPlatform)} className="w-full px-3.5 py-2.5 text-sm font-semibold input-base cursor-pointer">
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Versi</label>
              <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" className="w-full px-3.5 py-2.5 text-sm font-mono-num input-base" />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Developer / Tim</label>
              <input value={developer} onChange={(e) => setDeveloper(e.target.value)} placeholder="SOULL Team" className="w-full px-3.5 py-2.5 text-sm input-base" />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Keterangan Lengkap</label>
              <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detail fitur, panduan instalasi, dan syarat sistem..." className="w-full px-3.5 py-2.5 text-sm input-base resize-y" />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Daftar Fitur Utama</label>
              <div className="flex gap-2 mb-2">
                <input
                  value={newFeature}
                  onChange={(e) => setNewFeature(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (newFeature.trim()) { setFeatures((p) => [...p, newFeature.trim()]); setNewFeature(''); } } }}
                  placeholder="Tambah fitur lalu tekan Enter..."
                  className="flex-1 px-3 py-2 text-xs input-base"
                />
                <button type="button" onClick={() => { if (newFeature.trim()) { setFeatures((p) => [...p, newFeature.trim()]); setNewFeature(''); } }} className="px-3.5 py-2 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs font-bold cursor-pointer">
                  Tambah
                </button>
              </div>
              <div className="space-y-1.5">
                {features.map((f, idx) => (
                  <div key={idx} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
                    <span className="flex-1">{f}</span>
                    <button type="button" onClick={() => setFeatures((p) => p.filter((_, i) => i !== idx))} className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Tag (koma)</label>
              <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="umkm, kasir, finance" className="w-full px-3.5 py-2 text-xs input-base" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Changelog</label>
              <input value={changelog} onChange={(e) => setChangelog(e.target.value)} placeholder="Catatan versi rilis" className="w-full px-3.5 py-2 text-xs input-base" />
            </div>
          </div>
        </section>

        {/* 4. Harga & Koneksi Pembayaran */}
        <section className="card-surface p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--brand)]" />
              4. Harga Jual &amp; Pembayaran
            </h2>
            <div className="inline-flex p-1 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-xs font-bold">
              {[
                { id: 'paid', label: 'Berbayar' },
                { id: 'tbd', label: 'Harga segera' },
                { id: 'free', label: 'Gratis' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPriceMode(m.id as 'paid' | 'tbd' | 'free')}
                  className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                    priceMode === m.id ? 'bg-[var(--bg-surface)] text-[var(--brand)] shadow-xs' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {priceMode === 'paid' && (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Harga Jual (IDR)</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-muted)]">Rp</span>
                    <input value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="13000" className="w-full pl-9 pr-3 py-2.5 text-sm font-bold font-mono-num input-base" />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1">{formatIDR(numericPrice)}</div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Harga Diskon (Opsional)</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-muted)]">Rp</span>
                    <input value={discountPrice} onChange={(e) => setDiscountPrice(e.target.value.replace(/\D/g, ''))} placeholder="—" className="w-full pl-9 pr-3 py-2.5 text-sm font-bold font-mono-num input-base" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Lisensi</label>
                  <select value={licenseType} onChange={(e) => setLicenseType(e.target.value as LicenseType)} className="w-full px-3.5 py-2.5 text-sm font-semibold input-base cursor-pointer">
                    <option value="one_time">Sekali Beli</option>
                    <option value="monthly">Bulanan</option>
                    <option value="yearly">Tahunan</option>
                  </select>
                </div>
              </div>

              {effectivePrice > 0 && (
                <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/20 text-xs text-teal-800 dark:text-teal-200">
                  Harga &amp; channel pembayaran ini langsung tersinkron ke halaman publik <strong>/projects</strong>. Pesanan pembeli otomatis masuk ke menu <strong>Transaksi</strong> untuk diverifikasi admin.
                </div>
              )}

              <div>
                <div className="text-xs font-bold text-[var(--text-secondary)] mb-2">Channel Pembayaran untuk Aplikasi Ini</div>
                {availableChannels.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-[var(--border-strong)] text-xs text-[var(--text-muted)]">
                    Belum ada metode aktif. Tambahkan dan aktifkan rekening di menu Metode Pembayaran terlebih dahulu.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {availableChannels.map((ch) => {
                      const active = selectedMethods.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setSelectedMethods((p) => (p.includes(ch.id) ? p.filter((x) => x !== ch.id) : [...p, ch.id]))}
                          className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                            active ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>{ch.shortLabel}</span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--brand)]" />}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] mt-0.5 truncate">
                            {ch.group} · {ch.accountHolder}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-[var(--text-secondary)]">Status:</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as AppStatus)} className="px-3 py-2 input-base cursor-pointer">
                <option value="published">Publik</option>
                <option value="review">Review</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer">
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl btn-brand text-xs font-bold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {saving ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {saving ? 'Menyimpan ke Server...' : editingApp ? 'Simpan Perubahan' : 'Simpan Aplikasi'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Right Sticky Preview matching exact SOULL main web card */}
      <div className="xl:col-span-4">
        <div className="xl:sticky xl:top-24 space-y-3">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)] px-1">
            Pratinjau Kartu Web Utama SOULL
          </div>
          <div className="card-surface p-5">
            <div className="rounded-2xl overflow-hidden bg-[#0c1424] border border-[var(--border-subtle)] aspect-[16/10]">
              {screenshots[0] ? (
                <img src={screenshots[0]} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-sky-200/70 p-4 text-center">
                  <Package className="w-8 h-8 mb-1.5 opacity-60" />
                  <span className="text-xs font-medium">Preview screenshot aplikasi</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div
                  className="text-[11px] font-extrabold uppercase tracking-[0.12em] truncate"
                  style={{ color: selectedCategory?.color ?? 'var(--brand-sky)' }}
                >
                  {selectedCategory?.name || platform}
                </div>
                <div className="text-xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1 truncate">
                  {name || 'Nama Aplikasi'}
                </div>
              </div>
              <span className="text-3xl font-extrabold text-slate-200 dark:text-slate-700/80 leading-none font-mono-num">
                {displayOrder || '01'}
              </span>
            </div>

            <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed line-clamp-3">
              {tagline || 'Ringkasan singkat aplikasi Anda akan ditampilkan di sini seperti di halaman proyek SOULL.'}
            </p>

            <div className="mt-5 p-3.5 rounded-2xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] space-y-3">
              <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
                <div className="py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" /> View
                </div>
                <div className="py-2.5 rounded-xl btn-brand text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5" /> Beli aplikasi
                </div>
              </div>
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-[var(--text-muted)]">Harga</span>
                <span className="text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                  {previewPriceText}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
