import {
  AdminAuditLogItem,
  AdminUserItem,
  AppCategory,
  AppProduct,
  AppStatus,
  PaymentChannelConfig,
  PaymentMethodKind,
  PaymentSettings,
  TransactionRecord,
  TransactionStatus,
} from '../types';

export interface SoulteamUser {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: string;
  is_active?: boolean;
  bio?: string;
  phone?: string;
  organization?: string;
  website?: string;
  avatar_url?: string;
  avatar_color?: string;
  last_login_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SoulteamHealthResponse {
  status: 'ok' | 'degraded' | 'offline';
  database: 'connected' | 'disconnected' | 'unknown';
  schemaReady?: boolean;
  adminUiBuilt?: boolean;
  timestamp?: string;
  error?: string;
}

export interface AdminBootstrapPayload {
  admin: SoulteamUser;
  categories: AppCategory[];
  apps: AppProduct[];
  paymentSettings: PaymentSettings;
  transactions: TransactionRecord[];
  users: AdminUserItem[];
  auditLogs: AdminAuditLogItem[];
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

const API_BASE = '/api';

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  try {
    const headers = new Headers(options.headers || {});
    if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'same-origin',
    });

    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json.error || `Permintaan gagal (HTTP ${res.status}).`,
      };
    }

    return { ok: true, status: res.status, data: json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Tidak dapat terhubung ke server SOULL.',
    };
  }
}

export function isAllowedAdminRole(role: string, allowedRoles: string[]): boolean {
  const normalized = role.trim().toLowerCase();
  return allowedRoles.map((r) => r.trim().toLowerCase()).includes(normalized);
}

export async function checkSoulteamHealth(): Promise<SoulteamHealthResponse> {
  try {
    const res = await fetch(`${API_BASE}/health`, {
      method: 'GET',
      credentials: 'same-origin',
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SoulteamHealthResponse>;
    if (!res.ok) {
      return {
        status: data.status === 'degraded' ? 'degraded' : 'offline',
        database: data.database ?? 'disconnected',
        error: data.error || `HTTP ${res.status}`,
      };
    }
    return {
      status: data.status === 'ok' ? 'ok' : 'degraded',
      database: data.database ?? 'connected',
      schemaReady: Boolean(data.schemaReady),
      adminUiBuilt: Boolean(data.adminUiBuilt),
      timestamp: data.timestamp,
    };
  } catch (err) {
    return {
      status: 'offline',
      database: 'unknown',
      error: err instanceof Error ? err.message : 'Server SOULL tidak terjangkau.',
    };
  }
}

export async function fetchSoulteamMe(): Promise<{
  authenticated: boolean;
  isAdmin: boolean;
  user: SoulteamUser | null;
  error?: string;
}> {
  const res = await apiRequest<{
    authenticated?: boolean;
    is_admin?: boolean;
    user?: SoulteamUser | null;
  }>('/auth/me', { method: 'GET' });

  if (!res.ok || !res.data) {
    return { authenticated: false, isAdmin: false, user: null, error: res.error };
  }

  return {
    authenticated: Boolean(res.data.authenticated && res.data.user),
    isAdmin: Boolean(res.data.is_admin),
    user: res.data.user ?? null,
  };
}

export async function loginSoulteam(
  identifier: string,
  password: string,
  remember = true,
): Promise<ApiResult<{ user: SoulteamUser; is_admin: boolean; message?: string }>> {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password, remember }),
  });
}

export async function logoutSoulteam(): Promise<void> {
  await apiRequest('/auth/logout', { method: 'POST' });
}

export async function fetchAdminBootstrap(): Promise<ApiResult<AdminBootstrapPayload>> {
  return apiRequest('/admin/bootstrap', { method: 'GET' });
}

// ============================================================
// CATEGORIES API
// ============================================================
export async function createCategoryApi(payload: {
  name: string;
  slug?: string;
  description: string;
  color: string;
  icon: string;
}): Promise<ApiResult<{ category: AppCategory }>> {
  return apiRequest('/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCategoryApi(
  id: string,
  payload: {
    name: string;
    slug?: string;
    description: string;
    color: string;
    icon: string;
  },
): Promise<ApiResult<{ category: AppCategory }>> {
  return apiRequest(`/admin/categories/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteCategoryApi(id: string): Promise<ApiResult<{ deletedId: string }>> {
  return apiRequest(`/admin/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ============================================================
// APPS & PACKAGE UPLOAD API
// ============================================================
export async function createAppApi(
  payload: Partial<AppProduct>,
): Promise<ApiResult<{ app: AppProduct }>> {
  return apiRequest('/admin/apps', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAppApi(
  id: string,
  payload: Partial<AppProduct>,
): Promise<ApiResult<{ app: AppProduct }>> {
  return apiRequest(`/admin/apps/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateAppStatusApi(
  id: string,
  status: AppStatus,
): Promise<ApiResult<{ app: AppProduct }>> {
  return apiRequest(`/admin/apps/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteAppApi(id: string): Promise<ApiResult<{ deletedId: string }>> {
  return apiRequest(`/admin/apps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function uploadAppPackageApi(
  appId: string,
  file: File,
): Promise<ApiResult<{ app: AppProduct }>> {
  try {
    const res = await fetch(`${API_BASE}/admin/apps/${encodeURIComponent(appId)}/package`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
        'X-File-Mime': file.type || 'application/octet-stream',
      },
      body: file,
    });
    const json = (await res.json().catch(() => ({}))) as { app?: AppProduct; error?: string };
    if (!res.ok || !json.app) {
      return {
        ok: false,
        status: res.status,
        error: json.error || `Gagal mengunggah file (HTTP ${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data: { app: json.app } };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Gagal mengunggah file paket ke server.',
    };
  }
}

export async function deleteAppPackageApi(appId: string): Promise<ApiResult<{ app: AppProduct }>> {
  return apiRequest(`/admin/apps/${encodeURIComponent(appId)}/package`, {
    method: 'DELETE',
  });
}

export function getAppPackageDownloadUrl(appId: string): string {
  return `${API_BASE}/admin/apps/${encodeURIComponent(appId)}/package`;
}

export async function syncBuiltinCatalogApi(): Promise<
  ApiResult<{
    insertedApps: number;
    insertedCategories: number;
    categories: AppCategory[];
    apps: AppProduct[];
  }>
> {
  return apiRequest('/admin/apps/sync-builtin', { method: 'POST' });
}

// ============================================================
// PAYMENT CHANNELS API
// ============================================================
export async function createPaymentChannelApi(payload: {
  kind: PaymentMethodKind;
  institutionName: string;
  accountHolder: string;
  accountNumber: string;
  instructions?: string;
  feeType?: 'fixed' | 'percent';
  feeValue?: number;
  color?: string;
}): Promise<ApiResult<{ channel: PaymentChannelConfig }>> {
  return apiRequest('/admin/payments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePaymentChannelApi(
  id: string,
  payload: Partial<{
    enabled: boolean;
    accountHolder: string;
    accountNumber: string;
    instructions: string;
    feeType: 'fixed' | 'percent';
    feeValue: number;
  }>,
): Promise<ApiResult<{ channel: PaymentChannelConfig }>> {
  return apiRequest(`/admin/payments/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deletePaymentChannelApi(
  id: string,
): Promise<ApiResult<{ deletedId: string }>> {
  return apiRequest(`/admin/payments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ============================================================
// TRANSACTIONS API
// ============================================================
export async function createTransactionApi(payload: {
  appId: string;
  buyerName: string;
  buyerEmail: string;
  buyerCity?: string;
  paymentMethod?: string;
  grossAmount?: number;
  gatewayFee?: number;
  status?: TransactionStatus;
  notes?: string;
}): Promise<ApiResult<{ transaction: TransactionRecord }>> {
  return apiRequest('/admin/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTransactionStatusApi(
  txId: string,
  status: TransactionStatus,
  notes?: string,
): Promise<ApiResult<{ transaction: TransactionRecord }>> {
  return apiRequest(`/admin/transactions/${encodeURIComponent(txId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, notes }),
  });
}

export function getTransactionsExportUrl(): string {
  return `${API_BASE}/admin/transactions/export.csv`;
}

// ============================================================
// USERS & AUDIT LOGS API
// ============================================================
export async function updateUserRoleApi(
  userId: string,
  role: 'member' | 'admin' | 'super_admin',
): Promise<ApiResult<{ user: AdminUserItem }>> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function updateUserStatusApi(
  userId: string,
  isActive: boolean,
): Promise<ApiResult<{ user: AdminUserItem }>> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}
