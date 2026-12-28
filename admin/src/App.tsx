import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdminStoreState,
  AppCategory,
  AppProduct,
  AppStatus,
  AuthSession,
  DateRangeKey,
  NavSection,
  PaymentMethodId,
  PaymentMethodKind,
  ToastMessage,
  TransactionRecord,
  TransactionStatus,
} from './types';
import { createEmptyState } from './data/seedData';
import { loadTheme, purgeLegacyDemoStorage, saveTheme } from './utils/storage';
import {
  SoulteamHealthResponse,
  SoulteamUser,
  checkSoulteamHealth,
  createAppApi,
  createCategoryApi,
  createPaymentChannelApi,
  createTransactionApi,
  deleteAppApi,
  deleteAppPackageApi,
  deleteCategoryApi,
  deletePaymentChannelApi,
  fetchAdminBootstrap,
  fetchSoulteamMe,
  getTransactionsExportUrl,
  isAllowedAdminRole,
  loginSoulteam,
  logoutSoulteam,
  syncBuiltinCatalogApi,
  updateAppApi,
  updateAppStatusApi,
  updateCategoryApi,
  updatePaymentChannelApi,
  updateTransactionStatusApi,
  updateUserRoleApi,
  updateUserStatusApi,
  uploadAppPackageApi,
} from './services/soulteamClient';
import { SsoAccessPage } from './components/auth/SsoAccessPage';
import { AdminShell } from './components/layout/AdminShell';
import { DashboardView } from './components/analytics/DashboardView';
import { AllChartsView } from './components/analytics/AllChartsView';
import { AppCatalogView } from './components/apps/AppCatalogView';
import { AppUploadStudio } from './components/apps/AppUploadStudio';
import { CategoriesView } from './components/apps/CategoriesView';
import { TransactionsView } from './components/payments/TransactionsView';
import { PaymentMethodsView } from './components/payments/PaymentMethodsView';
import { UsersAuditView } from './components/users/UsersAuditView';
import { ToastContainer } from './components/ui/Primitives';

function recomputeSalesCounts(apps: AppProduct[], transactions: TransactionRecord[]): AppProduct[] {
  const counts = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.status === 'paid') {
      counts.set(tx.appId, (counts.get(tx.appId) ?? 0) + 1);
    }
  }
  return apps.map((app) => ({ ...app, salesCount: counts.get(app.id) ?? 0 }));
}

export default function App() {
  const [store, setStore] = useState<AdminStoreState>(() => {
    purgeLegacyDemoStorage();
    return createEmptyState();
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [globalSearch, setGlobalSearch] = useState('');
  const [editingApp, setEditingApp] = useState<AppProduct | null>(null);
  const [health, setHealth] = useState<SoulteamHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [nonAdminUser, setNonAdminUser] = useState<SoulteamUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  const hydrateAdminWorkspace = useCallback(async (user: SoulteamUser) => {
    const boot = await fetchAdminBootstrap();
    if (!boot.ok || !boot.data) {
      setSession(null);
      setAuthError(boot.error || 'Gagal memuat data admin dari PostgreSQL.');
      return false;
    }

    const displayName = user.full_name || user.username;
    const initials = displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');

    setSession({
      id: user.id,
      name: displayName,
      username: user.username,
      email: user.email,
      role: user.role,
      loggedInAt: new Date().toISOString(),
      mode: 'sso_verified',
    });
    setAuthError('');
    setNonAdminUser(null);

    const payload = boot.data;
    setStore((prev) => ({
      ...prev,
      categories: payload.categories,
      apps: payload.apps,
      transactions: payload.transactions,
      paymentSettings: payload.paymentSettings,
      users: payload.users,
      auditLogs: payload.auditLogs,
      integration: {
        ...prev.integration,
        connectionStatus: 'connected',
        lastSyncedAt: new Date().toISOString(),
      },
      adminProfile: {
        ...prev.adminProfile,
        name: displayName,
        email: user.email,
        role: user.role,
        avatarInitials: initials || 'SL',
      },
    }));
    return true;
  }, []);

  const refreshBackendConnection = useCallback(async () => {
    setCheckingHealth(true);
    const h = await checkSoulteamHealth();
    setHealth(h);

    if (h.status === 'ok') {
      const me = await fetchSoulteamMe();
      if (me.authenticated && me.user) {
        if (me.isAdmin || isAllowedAdminRole(me.user.role, store.integration.allowedRoles)) {
          await hydrateAdminWorkspace(me.user);
        } else {
          setSession(null);
          setNonAdminUser(me.user);
          setAuthError(
            `Sesi aktif "@${me.user.username}" memiliki role "${me.user.role}", bukan admin.`,
          );
        }
      } else {
        setSession(null);
        setNonAdminUser(null);
        setAuthError('');
      }
    } else {
      setSession(null);
      setNonAdminUser(null);
      setAuthError(h.error || 'Database PostgreSQL belum terhubung.');
    }
    setCheckingHealth(false);
  }, [store.integration.allowedRoles, hydrateAdminWorkspace]);

  useEffect(() => {
    void refreshBackendConnection();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdminLogin = async (identifier: string, password: string, remember: boolean) => {
    setAuthError('');
    const res = await loginSoulteam(identifier, password, remember);
    if (!res.ok || !res.data?.user) {
      setAuthError(res.error || 'Email/username atau kata sandi salah.');
      return;
    }

    const user = res.data.user;
    if (!res.data.is_admin && !isAllowedAdminRole(user.role, store.integration.allowedRoles)) {
      setNonAdminUser(user);
      setAuthError(`Akun "@${user.username}" memiliki role "${user.role}", bukan admin SOULL.`);
      return;
    }

    const ok = await hydrateAdminWorkspace(user);
    if (ok) {
      notify('success', 'Selamat datang di Panel Admin', `Masuk sebagai @${user.username} (${user.role})`);
    }
  };

  const handleLogout = async () => {
    await logoutSoulteam();
    setSession(null);
    setNonAdminUser(null);
    setAuthError('');
    setActiveSection('dashboard');
    setStore(createEmptyState());
  };

  const handleSyncCatalogFromWeb = async () => {
    setSyncingCatalog(true);
    const res = await syncBuiltinCatalogApi();
    setSyncingCatalog(false);
    if (!res.ok || !res.data) {
      notify('error', 'Sinkronisasi katalog gagal', res.error);
      return;
    }
    setStore((prev) => ({
      ...prev,
      categories: res.data!.categories,
      apps: res.data!.apps,
      integration: {
        ...prev.integration,
        lastSyncedAt: new Date().toISOString(),
      },
    }));
    notify(
      'success',
      'Katalog SOULL tersinkronisasi',
      `${res.data.insertedApps} aplikasi baru ditambahkan ke database PostgreSQL.`,
    );
  };

  const pendingTxCount = useMemo(
    () => store.transactions.filter((t) => t.status === 'pending').length,
    [store.transactions],
  );

  const handleNavigate = (section: NavSection) => {
    if (section !== 'upload') {
      setEditingApp(null);
    }
    setActiveSection(section);
  };

  const handleSaveApp = async (
    app: AppProduct,
    isEdit: boolean,
    pendingPackageFile: File | null,
    removeExistingPackage: boolean,
  ) => {
    const res = isEdit
      ? await updateAppApi(app.id, app)
      : await createAppApi(app);

    if (!res.ok || !res.data?.app) {
      notify('error', 'Gagal menyimpan aplikasi', res.error);
      return;
    }

    let savedApp = res.data.app;

    if (removeExistingPackage && !pendingPackageFile) {
      const delPkg = await deleteAppPackageApi(savedApp.id);
      if (delPkg.ok && delPkg.data?.app) {
        savedApp = delPkg.data.app;
      }
    }

    if (pendingPackageFile) {
      const uploadRes = await uploadAppPackageApi(savedApp.id, pendingPackageFile);
      if (uploadRes.ok && uploadRes.data?.app) {
        savedApp = uploadRes.data.app;
      } else {
        notify('warning', 'Aplikasi tersimpan, tetapi unggah file gagal', uploadRes.error);
      }
    }

    setStore((prev) => {
      const exists = prev.apps.some((a) => a.id === savedApp.id);
      const nextApps = exists
        ? prev.apps.map((a) => (a.id === savedApp.id ? savedApp : a))
        : [...prev.apps, savedApp];
      return { ...prev, apps: nextApps };
    });

    setEditingApp(null);
    setActiveSection('apps');
    notify('success', isEdit ? 'Aplikasi diperbarui di server' : 'Aplikasi disimpan ke database', savedApp.name);
  };

  const handleDeleteApp = async (appId: string) => {
    const res = await deleteAppApi(appId);
    if (!res.ok) {
      notify('error', 'Gagal menghapus aplikasi', res.error);
      return;
    }
    setStore((prev) => ({ ...prev, apps: prev.apps.filter((a) => a.id !== appId) }));
    notify('info', 'Aplikasi dihapus dari database');
  };

  const handleToggleAppStatus = async (appId: string, status: AppStatus) => {
    const res = await updateAppStatusApi(appId, status);
    if (!res.ok || !res.data?.app) {
      notify('error', 'Gagal memperbarui status', res.error);
      return;
    }
    const updated = res.data.app;
    setStore((prev) => ({
      ...prev,
      apps: prev.apps.map((a) => (a.id === appId ? updated : a)),
    }));
    notify('success', 'Status aplikasi diperbarui', `${updated.name} -> ${updated.status}`);
  };

  const handleSaveCategory = async (cat: AppCategory, isEdit: boolean) => {
    const res = isEdit
      ? await updateCategoryApi(cat.id, cat)
      : await createCategoryApi(cat);

    if (!res.ok || !res.data?.category) {
      notify('error', 'Gagal menyimpan kategori', res.error);
      return;
    }

    const saved = res.data.category;
    setStore((prev) => ({
      ...prev,
      categories: isEdit
        ? prev.categories.map((c) => (c.id === saved.id ? saved : c))
        : [...prev.categories, saved],
    }));
    notify('success', isEdit ? 'Kategori diperbarui' : 'Kategori ditambahkan', saved.name);
  };

  const handleQuickAddCategory = async (name: string, color: string): Promise<AppCategory | null> => {
    const res = await createCategoryApi({
      name,
      description: '',
      color,
      icon: 'Layers',
    });
    if (!res.ok || !res.data?.category) {
      notify('error', 'Gagal menambah kategori', res.error);
      return null;
    }
    const created = res.data.category;
    setStore((prev) => ({ ...prev, categories: [...prev.categories, created] }));
    notify('success', 'Kategori ditambahkan', created.name);
    return created;
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await deleteCategoryApi(id);
    if (!res.ok) {
      notify('warning', 'Tidak dapat menghapus kategori', res.error);
      return;
    }
    setStore((prev) => ({ ...prev, categories: prev.categories.filter((c) => c.id !== id) }));
    notify('info', 'Kategori dihapus');
  };

  const handleCreateTransaction = async (payload: {
    appId: string;
    buyerName: string;
    buyerEmail: string;
    buyerCity: string;
    paymentMethod: string;
    grossAmount?: number;
    status: TransactionStatus;
    notes: string;
  }): Promise<boolean> => {
    const res = await createTransactionApi(payload);
    if (!res.ok || !res.data?.transaction) {
      notify('error', 'Gagal mencatat transaksi', res.error);
      return false;
    }
    const tx = res.data.transaction;
    setStore((prev) => {
      const nextTransactions = [tx, ...prev.transactions];
      return {
        ...prev,
        transactions: nextTransactions,
        apps: recomputeSalesCounts(prev.apps, nextTransactions),
      };
    });
    notify('success', 'Transaksi tercatat', tx.invoiceNumber);
    return true;
  };

  const handleUpdateTransactionStatus = async (txId: string, newStatus: TransactionStatus) => {
    const res = await updateTransactionStatusApi(txId, newStatus);
    if (!res.ok || !res.data?.transaction) {
      notify('error', 'Gagal memperbarui transaksi', res.error);
      return;
    }
    const updatedTx = res.data.transaction;
    setStore((prev) => {
      const nextTransactions = prev.transactions.map((t) => (t.id === txId ? updatedTx : t));
      return {
        ...prev,
        transactions: nextTransactions,
        apps: recomputeSalesCounts(prev.apps, nextTransactions),
      };
    });
    notify('success', 'Status transaksi diperbarui', `${updatedTx.invoiceNumber} -> ${newStatus.toUpperCase()}`);
  };

  const handleCreatePaymentMethod = async (payload: {
    kind: PaymentMethodKind;
    institutionName: string;
    accountHolder: string;
    accountNumber: string;
    instructions: string;
    color: string;
  }): Promise<boolean> => {
    const res = await createPaymentChannelApi(payload);
    if (!res.ok || !res.data?.channel) {
      notify('error', 'Gagal menambah metode pembayaran', res.error);
      return false;
    }
    const created = res.data.channel;
    setStore((prev) => ({
      ...prev,
      paymentSettings: {
        channels: [...prev.paymentSettings.channels, created],
      },
    }));
    notify('success', 'Metode pembayaran tersimpan', created.label);
    return true;
  };

  const handleTogglePaymentMethod = async (id: PaymentMethodId, nextEnabled: boolean) => {
    const res = await updatePaymentChannelApi(id, { enabled: nextEnabled });
    if (!res.ok || !res.data?.channel) {
      notify('error', 'Gagal mengubah status metode', res.error);
      return;
    }
    const updated = res.data.channel;
    setStore((prev) => ({
      ...prev,
      paymentSettings: {
        channels: prev.paymentSettings.channels.map((ch) => (ch.id === id ? updated : ch)),
      },
    }));
  };

  const handleDeletePaymentMethod = async (id: PaymentMethodId) => {
    const res = await deletePaymentChannelApi(id);
    if (!res.ok) {
      notify('error', 'Gagal menghapus metode pembayaran', res.error);
      return;
    }
    setStore((prev) => ({
      ...prev,
      paymentSettings: {
        channels: prev.paymentSettings.channels.filter((channel) => channel.id !== id),
      },
      apps: prev.apps.map((app) => ({
        ...app,
        enabledPaymentMethods: app.enabledPaymentMethods.filter((methodId) => methodId !== id),
      })),
    }));
    notify('info', 'Metode pembayaran dihapus dari database');
  };

  const handleChangeUserRole = async (userId: string, role: 'member' | 'admin' | 'super_admin') => {
    const res = await updateUserRoleApi(userId, role);
    if (!res.ok || !res.data?.user) {
      notify('error', 'Gagal mengubah role', res.error);
      return;
    }
    const updatedUser = res.data.user;
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? updatedUser : u)),
    }));
    notify('success', 'Role diperbarui', `@${updatedUser.username} sekarang "${updatedUser.role}"`);
  };

  const handleToggleUserActive = async (userId: string, isActive: boolean) => {
    const res = await updateUserStatusApi(userId, isActive);
    if (!res.ok || !res.data?.user) {
      notify('error', 'Gagal memperbarui status akun', res.error);
      return;
    }
    const updatedUser = res.data.user;
    setStore((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? updatedUser : u)),
    }));
    notify(
      isActive ? 'success' : 'warning',
      isActive ? 'Akun diaktifkan' : 'Akun dinonaktifkan',
      `@${updatedUser.username}`,
    );
  };

  const handleExportCSV = () => {
    if (store.transactions.length === 0) return;
    window.location.href = getTransactionsExportUrl();
    notify('success', 'Mengunduh laporan CSV dari server');
  };

  if (!session) {
    return (
      <>
        <SsoAccessPage
          health={health}
          checkingHealth={checkingHealth}
          nonAdminUser={nonAdminUser}
          authError={authError}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onRefreshConnection={() => void refreshBackendConnection()}
          onLogin={handleAdminLogin}
          onLogoutNonAdmin={handleLogout}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <>
      <AdminShell
        activeSection={activeSection}
        onNavigate={handleNavigate}
        session={session}
        adminProfile={store.adminProfile}
        pendingTxCount={pendingTxCount}
        appsCount={store.apps.length}
        usersCount={store.users.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onLogout={() => void handleLogout()}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            apps={store.apps}
            categories={store.categories}
            transactions={store.transactions}
            channels={store.paymentSettings.channels}
            range={dateRange}
            onRangeChange={setDateRange}
            onExportCSV={handleExportCSV}
            onNavigate={handleNavigate}
            onEditApp={(app) => {
              setEditingApp(app);
              setActiveSection('upload');
            }}
          />
        )}

        {activeSection === 'analytics' && (
          <AllChartsView
            apps={store.apps}
            categories={store.categories}
            transactions={store.transactions}
            channels={store.paymentSettings.channels}
            range={dateRange}
            onRangeChange={setDateRange}
            onExportCSV={handleExportCSV}
          />
        )}

        {activeSection === 'apps' && (
          <AppCatalogView
            apps={store.apps}
            categories={store.categories}
            transactions={store.transactions}
            channels={store.paymentSettings.channels}
            globalSearch={globalSearch}
            onAddNew={() => {
              setEditingApp(null);
              setActiveSection('upload');
            }}
            onSyncFromWeb={() => void handleSyncCatalogFromWeb()}
            syncingCatalog={syncingCatalog}
            onEditApp={(app) => {
              setEditingApp(app);
              setActiveSection('upload');
            }}
            onDeleteApp={(id) => void handleDeleteApp(id)}
            onToggleStatus={(id, status) => void handleToggleAppStatus(id, status)}
            onNotify={notify}
          />
        )}

        {activeSection === 'upload' && (
          <AppUploadStudio
            key={editingApp?.id ?? 'new-app'}
            editingApp={editingApp}
            categories={store.categories}
            channels={store.paymentSettings.channels}
            nextOrderNumber={store.apps.length + 1}
            teamName={store.adminProfile.teamName}
            onQuickAddCategory={handleQuickAddCategory}
            onSave={handleSaveApp}
            onCancel={() => {
              setEditingApp(null);
              setActiveSection('apps');
            }}
            onNotify={notify}
          />
        )}

        {activeSection === 'categories' && (
          <CategoriesView
            categories={store.categories}
            apps={store.apps}
            transactions={store.transactions}
            onSaveCategory={(cat, isEdit) => void handleSaveCategory(cat, isEdit)}
            onDeleteCategory={(id) => void handleDeleteCategory(id)}
            onNotify={notify}
          />
        )}

        {activeSection === 'transactions' && (
          <TransactionsView
            apps={store.apps}
            transactions={store.transactions}
            channels={store.paymentSettings.channels}
            globalSearch={globalSearch}
            onCreateTransaction={handleCreateTransaction}
            onUpdateStatus={handleUpdateTransactionStatus}
            onExportCSV={handleExportCSV}
          />
        )}

        {activeSection === 'payments' && (
          <PaymentMethodsView
            settings={store.paymentSettings}
            onCreateMethod={handleCreatePaymentMethod}
            onToggleMethod={handleTogglePaymentMethod}
            onDeleteMethod={handleDeletePaymentMethod}
            notify={notify}
          />
        )}

        {activeSection === 'users' && (
          <UsersAuditView
            currentAdminId={session.id}
            users={store.users}
            auditLogs={store.auditLogs}
            onChangeRole={handleChangeUserRole}
            onToggleActive={handleToggleUserActive}
          />
        )}
      </AdminShell>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
