import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  LoaderCircle,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { SoulteamHealthResponse, SoulteamUser } from '../../services/soulteamClient';
import { BrandLogo, ThemeTogglePill } from '../ui/Primitives';

interface SsoAccessPageProps {
  health: SoulteamHealthResponse | null;
  checkingHealth: boolean;
  nonAdminUser: SoulteamUser | null;
  authError: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRefreshConnection: () => void;
  onLogin: (identifier: string, password: string, remember: boolean) => Promise<void>;
  onLogoutNonAdmin: () => Promise<void>;
}

export function SsoAccessPage({
  health,
  checkingHealth,
  nonAdminUser,
  authError,
  theme,
  onToggleTheme,
  onRefreshConnection,
  onLogin,
  onLogoutNonAdmin,
}: SsoAccessPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const isBackendOnline = health?.status === 'ok';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return;
    setSubmitting(true);
    try {
      await onLogin(identifier.trim(), password, remember);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] soull-canvas-dots flex flex-col">
      <header className="h-20 px-6 sm:px-10 bg-[var(--bg-surface)]/88 backdrop-blur-md border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
        <BrandLogo size="md" subtitle="Protected Admin" />
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-bold text-[var(--text-secondary)]">
            <span
              className={`w-2 h-2 rounded-full ${
                checkingHealth
                  ? 'bg-amber-400 animate-pulse'
                  : isBackendOnline
                    ? 'bg-teal-500'
                    : 'bg-rose-500'
              }`}
            />
            {checkingHealth
              ? 'Memeriksa sesi SOULL...'
              : isBackendOnline
                ? 'PostgreSQL & API Terhubung'
                : 'Backend Offline'}
          </span>
          <a
            href="/"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] text-xs font-bold text-[var(--text-secondary)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Web Utama
          </a>
          <ThemeTogglePill theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <section className="w-full max-w-md card-surface p-7 sm:p-9">
          <div className="text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center">
              {checkingHealth ? (
                <LoaderCircle className="w-6 h-6 animate-spin" />
              ) : isBackendOnline ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <AlertCircle className="w-6 h-6" />
              )}
            </div>

            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              {checkingHealth
                ? 'Memeriksa sesi admin'
                : nonAdminUser
                  ? 'Akses Admin Diperlukan'
                  : 'Masuk Panel Admin SOULL'}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {checkingHealth
                ? 'Memverifikasi sesi HttpOnly & role admin Anda dari PostgreSQL.'
                : nonAdminUser
                  ? `Anda sedang masuk sebagai @${nonAdminUser.username} (role: ${nonAdminUser.role}). Gunakan akun dengan role admin atau super_admin.`
                  : isBackendOnline
                    ? 'Masuk menggunakan akun admin SOULL TEAM untuk mengelola aplikasi, pembayaran, transaksi, dan tim.'
                    : 'Backend PostgreSQL belum siap atau tidak terjangkau. Periksa status server lalu coba lagi.'}
            </p>
          </div>

          {authError && (
            <div className="mt-5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              {authError}
            </div>
          )}

          {!checkingHealth && isBackendOnline && !nonAdminUser && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                  Email atau Username Admin
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@soull.id atau username"
                  autoComplete="username"
                  required
                  className="w-full px-3.5 py-2.5 text-sm input-base"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                  Kata Sandi
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi admin"
                  autoComplete="current-password"
                  required
                  className="w-full px-3.5 py-2.5 text-sm input-base"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded border-[var(--border-strong)]"
                />
                Tetap masuk selama 30 hari
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl btn-brand text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Masuk ke Panel Admin
                  </>
                )}
              </button>
            </form>
          )}

          {!checkingHealth && nonAdminUser && (
            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => void onLogoutNonAdmin()}
                className="w-full py-2.5 px-4 rounded-xl btn-brand text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar &amp; Ganti ke Akun Admin
              </button>
              <a
                href="/account"
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] text-sm font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2"
              >
                Kembali ke Akun Saya
              </a>
            </div>
          )}

          {!checkingHealth && !isBackendOnline && (
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={onRefreshConnection}
                className="w-full py-2.5 px-4 rounded-xl btn-brand text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Periksa Koneksi Lagi
              </button>
              <a
                href="/"
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Web Utama
              </a>
            </div>
          )}

          <p className="mt-6 text-center text-[11px] text-[var(--text-muted)]">
            Dilindungi RBAC server-side, HttpOnly session cookie, dan audit log PostgreSQL.
          </p>
        </section>
      </main>
    </div>
  );
}
