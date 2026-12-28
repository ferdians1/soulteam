import { useMemo, useState } from 'react';
import {
  Activity,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { AdminAuditLogItem, AdminUserItem } from '../../types';
import { formatDateID, formatRelativeTimeID } from '../../utils/format';
import { EmptyStateBox } from '../ui/Primitives';

interface UsersAuditViewProps {
  currentAdminId: string;
  users: AdminUserItem[];
  auditLogs: AdminAuditLogItem[];
  onChangeRole: (userId: string, role: 'member' | 'admin' | 'super_admin') => Promise<void>;
  onToggleActive: (userId: string, isActive: boolean) => Promise<void>;
}

export function UsersAuditView({
  currentAdminId,
  users,
  auditLogs,
  onChangeRole,
  onToggleActive,
}: UsersAuditViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'member'>('all');

  const adminCount = useMemo(
    () => users.filter((u) => u.role === 'admin' || u.role === 'super_admin').length,
    [users],
  );
  const activeSessionsTotal = useMemo(
    () => users.reduce((sum, u) => sum + u.activeSessions, 0),
    [users],
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'admin' && u.role !== 'admin' && u.role !== 'super_admin') return false;
      if (roleFilter === 'member' && u.role !== 'member') return false;
      if (q) {
        return `${u.fullName} ${u.username} ${u.email} ${u.organization}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [users, search, roleFilter]);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Total Pengguna</span>
            <Users className="w-4 h-4 text-[var(--brand)]" />
          </div>
          <div className="text-2xl font-extrabold mt-1.5 tabular-nums">{users.length}</div>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Akun Admin</span>
            <Shield className="w-4 h-4 text-[var(--emerald)]" />
          </div>
          <div className="text-2xl font-extrabold mt-1.5 tabular-nums">{adminCount}</div>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--brand-sky)]">
            <span>Sesi Login Aktif</span>
            <Activity className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-extrabold mt-1.5 tabular-nums">{activeSessionsTotal}</div>
        </div>
      </div>

      {/* Users Table */}
      <section className="card-surface overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">Manajemen Pengguna &amp; Role SOULL</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Atur hak akses admin/member atau nonaktifkan akun secara real-time di PostgreSQL.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pengguna..."
                className="pl-9 pr-3 py-2 text-xs input-base w-48"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'member')}
              className="px-3 py-2 text-xs font-semibold input-base cursor-pointer"
            >
              <option value="all">Semua Role</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
            </select>
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <EmptyStateBox compact icon={Users} title="Tidak ada pengguna yang cocok" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-center">Sesi Aktif</th>
                  <th className="py-3 px-3">Login Terakhir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  return (
                    <tr key={u.id} className="hover:bg-[var(--bg-surface-muted)]/60 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: u.avatarColor || '#136194' }}
                          >
                            {(u.fullName || u.username || 'S').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                              <span>{u.fullName}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] font-bold">
                                  Anda
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              @{u.username} · {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            void onChangeRole(u.id, e.target.value as 'member' | 'admin' | 'super_admin')
                          }
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg input-base disabled:opacity-60 cursor-pointer"
                        >
                          <option value="member">member</option>
                          <option value="admin">admin</option>
                          <option value="super_admin">super_admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            u.isActive
                              ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25'
                              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono-num font-bold">{u.activeSessions}</td>
                      <td className="py-3 px-3 text-[var(--text-muted)]">
                        {u.lastLoginAt ? formatDateID(u.lastLoginAt, true) : 'Belum pernah'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void onToggleActive(u.id, !u.isActive)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              u.isActive
                                ? 'border-rose-500/30 text-rose-600 hover:bg-rose-500/10'
                                : 'border-teal-500/30 text-teal-600 hover:bg-teal-500/10'
                            }`}
                          >
                            {u.isActive ? (
                              <>
                                <UserX className="w-3.5 h-3.5" /> Nonaktifkan
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" /> Aktifkan
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Logs */}
      <section className="card-surface overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[var(--brand)]" />
              Admin Audit Log (PostgreSQL)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Jejak perubahan katalog, pembayaran, transaksi, dan hak akses admin terbaru.
            </p>
          </div>
          <span className="text-xs font-bold text-[var(--text-muted)]">{auditLogs.length} catatan</span>
        </div>

        {auditLogs.length === 0 ? (
          <EmptyStateBox compact icon={Activity} title="Belum ada aktivitas audit tercatat" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Waktu</th>
                  <th className="py-2.5 px-3">Admin</th>
                  <th className="py-2.5 px-3">Aksi</th>
                  <th className="py-2.5 px-3">Entitas</th>
                  <th className="py-2.5 px-3">Detail</th>
                  <th className="py-2.5 px-4 text-right">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-surface-muted)]/60">
                    <td className="py-2.5 px-4 text-[var(--text-muted)] whitespace-nowrap" title={formatDateID(log.createdAt, true)}>
                      {formatRelativeTimeID(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 font-bold">@{log.adminUsername}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand)] font-mono-num text-[11px] font-bold">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[var(--text-secondary)]">
                      {log.entityType}{log.entityId ? `:${log.entityId.slice(0, 18)}` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-muted)] max-w-xs truncate">
                      {Object.keys(log.details).length > 0 ? JSON.stringify(log.details) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[var(--text-muted)]">{log.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
