import React, { useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  AdminProfile,
  AuthSession,
  NavSection,
} from '../../types';
import { BrandLogo, ThemeTogglePill } from '../ui/Primitives';

interface AdminShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  session: AuthSession;
  adminProfile: AdminProfile;
  pendingTxCount: number;
  appsCount: number;
  usersCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  children: React.ReactNode;
}

interface NavGroup {
  title: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: 'amber' | 'brand';
  }[];
}

const SECTION_TITLES: Record<NavSection, { title: string }> = {
  dashboard: {
    title: 'Ringkasan Penjualan',
  },
  analytics: {
    title: 'Semua Grafik & Analitik',
  },
  apps: {
    title: 'Katalog Aplikasi',
  },
  upload: {
    title: 'Upload Aplikasi',
  },
  categories: {
    title: 'Kategori Aplikasi',
  },
  transactions: {
    title: 'Transaksi & Pembayaran',
  },
  payments: {
    title: 'Metode Pembayaran',
  },
  users: {
    title: 'Tim, Pengguna & Audit Log',
  },
};

export function AdminShell({
  activeSection,
  onNavigate,
  session,
  adminProfile,
  pendingTxCount,
  appsCount,
  usersCount,
  theme,
  onToggleTheme,
  onLogout,
  globalSearch,
  onGlobalSearchChange,
  children,
}: AdminShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      title: 'Pemantauan',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'analytics', label: 'Semua Grafik', icon: BarChart3 },
      ],
    },
    {
      title: 'Produk Aplikasi',
      items: [
        {
          id: 'apps',
          label: 'Katalog Aplikasi',
          icon: Package,
          badge: appsCount > 0 ? appsCount : undefined,
          badgeTone: 'brand',
        },
        { id: 'upload', label: 'Upload Aplikasi', icon: UploadCloud },
        { id: 'categories', label: 'Kategori', icon: FolderKanban },
      ],
    },
    {
      title: 'Transaksi & Keuangan',
      items: [
        {
          id: 'transactions',
          label: 'Transaksi',
          icon: Receipt,
          badge: pendingTxCount > 0 ? pendingTxCount : undefined,
          badgeTone: 'amber',
        },
        { id: 'payments', label: 'Metode Pembayaran', icon: CreditCard },
      ],
    },
    {
      title: 'Keamanan & Tim',
      items: [
        {
          id: 'users',
          label: 'Pengguna & Audit',
          icon: Users,
          badge: usersCount > 0 ? usersCount : undefined,
          badgeTone: 'brand',
        },
      ],
    },
  ];

  const handleNav = (id: NavSection) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  const currentMeta = SECTION_TITLES[activeSection];
  const displayName = adminProfile.name || session.name || 'Admin SOULL';
  const displayEmail = adminProfile.email || session.email;
  const initials =
    adminProfile.avatarInitials ||
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') ||
    'SL';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] text-[var(--text-primary)] border-r border-[var(--border-subtle)] select-none">
      <div className="h-[76px] px-5 flex items-center justify-between border-b border-[var(--border-subtle)]">
        <BrandLogo size="md" subtitle="Admin Panel" />
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Action */}
      <div className="px-4 pt-4 space-y-2">
        <button
          onClick={() => handleNav('upload')}
          className="w-full py-2.5 px-3.5 rounded-xl btn-brand text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload Aplikasi
        </button>
        <a
          href="/projects"
          target="_blank"
          rel="noreferrer"
          className="w-full py-2 px-3 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)] text-[11px] font-bold text-[var(--text-secondary)] flex items-center justify-center gap-1.5 transition"
        >
          Lihat Katalog Web SOULL
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {group.title}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                          item.badgeTone === 'amber'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-[var(--brand)]/15 text-[var(--brand)]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Admin Footer */}
      <div className="p-4 border-t border-[var(--border-subtle)] flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-[#0b1322] border border-sky-400/35 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">{displayName}</div>
          <div className="text-[11px] text-[var(--text-muted)] truncate">{displayEmail}</div>
        </div>
        <button
          onClick={onLogout}
          title="Keluar dari panel admin"
          aria-label="Keluar dari panel admin"
          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 xl:w-[268px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] px-4 sm:px-6 lg:px-8 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate">
                {currentMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex relative w-48 xl:w-60">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  onGlobalSearchChange(e.target.value);
                  if (activeSection !== 'apps' && activeSection !== 'transactions' && e.target.value.trim()) {
                    onNavigate('apps');
                  }
                }}
                placeholder="Cari aplikasi / invoice..."
                className="w-full pl-9 pr-3 py-2 text-xs font-medium input-base"
              />
            </div>

            <button
              onClick={() => handleNav('users')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25 transition cursor-pointer"
              title="Sesi admin terverifikasi PostgreSQL RBAC"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {session.role.toUpperCase()} · Live DB
            </button>

            <ThemeTogglePill theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1460px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
