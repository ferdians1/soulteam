import React, { useMemo, useState } from 'react';
import { Edit3, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { AppCategory, AppProduct, TransactionRecord } from '../../types';
import { formatIDR, slugify } from '../../utils/format';
import { CATEGORY_ICON_MAP, CategoryIcon, ConfirmModal, EmptyStateBox } from '../ui/Primitives';

interface CategoriesViewProps {
  categories: AppCategory[];
  apps: AppProduct[];
  transactions: TransactionRecord[];
  onSaveCategory: (cat: AppCategory, isEdit: boolean) => void;
  onDeleteCategory: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, desc?: string) => void;
}

const COLOR_OPTIONS = ['#136194', '#34a0d6', '#0d9488', '#6366f1', '#d97706', '#ec4899', '#ef4444', '#0284c7'];
const ICON_OPTIONS = Object.keys(CATEGORY_ICON_MAP);

export function CategoriesView({
  categories,
  apps,
  transactions,
  onSaveCategory,
  onDeleteCategory,
  onNotify,
}: CategoriesViewProps) {
  const [editing, setEditing] = useState<AppCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [icon, setIcon] = useState(ICON_OPTIONS[0]);
  const [deleteTarget, setDeleteTarget] = useState<AppCategory | null>(null);

  const stats = useMemo(() => {
    const revMap = new Map<string, { revenue: number; orders: number }>();
    for (const tx of transactions) {
      if (tx.status !== 'paid') continue;
      const prev = revMap.get(tx.categoryId) ?? { revenue: 0, orders: 0 };
      revMap.set(tx.categoryId, { revenue: prev.revenue + tx.grossAmount, orders: prev.orders + 1 });
    }
    return revMap;
  }, [transactions]);

  const maxRevenue = Math.max(1, ...Array.from(stats.values()).map((v) => v.revenue));

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setColor(COLOR_OPTIONS[0]);
    setIcon(ICON_OPTIONS[0]);
    setFormOpen(true);
  };

  const openEdit = (cat: AppCategory) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description);
    setColor(cat.color);
    setIcon(cat.icon);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('error', 'Nama kategori wajib diisi');
      return;
    }
    onSaveCategory(
      {
        id: editing?.id ?? `cat-${Date.now()}`,
        name: name.trim(),
        slug: slugify(name.trim()),
        description: description.trim(),
        color,
        icon,
      },
      Boolean(editing),
    );
    setFormOpen(false);
  };

  const handleRequestDelete = (cat: AppCategory) => {
    const usedCount = apps.filter((a) => a.categoryId === cat.id).length;
    if (usedCount > 0) {
      onNotify('warning', 'Kategori masih digunakan', `Masih ada ${usedCount} aplikasi dalam kategori "${cat.name}".`);
      return;
    }
    setDeleteTarget(cat);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-[var(--text-secondary)]">
          Total <strong className="text-[var(--text-primary)]">{categories.length}</strong> kategori tersimpan.
        </p>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl btn-brand text-xs font-bold shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Tambah Kategori
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="card-surface">
          <EmptyStateBox
            icon={FolderKanban}
            title="Belum ada kategori aplikasi"
            action={
              <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl btn-brand text-xs font-bold cursor-pointer">
                <Plus className="w-4 h-4" /> Buat Kategori Pertama
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {categories.map((cat) => {
            const appCount = apps.filter((a) => a.categoryId === cat.id).length;
            const st = stats.get(cat.id) ?? { revenue: 0, orders: 0 };
            const pct = Math.round((st.revenue / maxRevenue) * 100);
            return (
              <div key={cat.id} className="card-surface p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${cat.color}1a`, color: cat.color }}>
                      <CategoryIcon name={cat.icon} className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(cat)} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] cursor-pointer" aria-label="Edit">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleRequestDelete(cat)} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer" aria-label="Hapus">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-base font-extrabold mt-4">{cat.name}</h3>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)]">/{cat.slug}</div>
                  {cat.description && <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">{cat.description}</p>}
                </div>

                <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">
                      <strong className="text-[var(--text-primary)]">{appCount}</strong> aplikasi ·{' '}
                      <strong className="text-[var(--text-primary)]">{st.orders}</strong> terjual
                    </span>
                    <span className="font-extrabold tabular-nums">{formatIDR(st.revenue)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: cat.color }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="card-surface max-w-md w-full p-6 space-y-4 animate-fade-up" style={{ boxShadow: 'var(--shadow-elevated)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{editing ? 'Edit Kategori' : 'Tambah Kategori'}</h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 rounded-lg hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Nama Kategori</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: UMKM APP" className="w-full px-3.5 py-2.5 text-sm input-base" required />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Deskripsi</label>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan kategori..." className="w-full px-3.5 py-2.5 text-sm input-base resize-none" />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Warna Label</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map((c) => (
                  <button key={c} type="button" onClick={() => setColor(c)} className={`w-7 h-7 rounded-full cursor-pointer ${color === c ? 'ring-2 ring-offset-2 ring-[var(--brand)]' : ''}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">Ikon</label>
              <div className="grid grid-cols-7 gap-2">
                {ICON_OPTIONS.map((ic) => (
                  <button key={ic} type="button" onClick={() => setIcon(ic)} className={`h-9 rounded-xl flex items-center justify-center border cursor-pointer ${icon === ic ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                    <CategoryIcon name={ic} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-[var(--border-subtle)] cursor-pointer">Batal</button>
              <button type="submit" className="px-5 py-2 rounded-xl text-xs font-bold btn-brand cursor-pointer">
                {editing ? 'Simpan' : 'Buat Kategori'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Kategori?"
        description={`Kategori "${deleteTarget?.name ?? ''}" akan dihapus.`}
        confirmLabel="Hapus"
        onConfirm={() => { if (deleteTarget) onDeleteCategory(deleteTarget.id); setDeleteTarget(null); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
