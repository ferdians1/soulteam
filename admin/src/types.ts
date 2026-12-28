export type NavSection =
  | 'dashboard'
  | 'analytics'
  | 'apps'
  | 'upload'
  | 'categories'
  | 'transactions'
  | 'payments'
  | 'users';

export type DateRangeKey = '7d' | '30d' | '90d' | '1y';

export type AppStatus = 'published' | 'draft' | 'review';
export type AppPlatform = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Web / SaaS' | 'Multi-Platform';
export type LicenseType = 'one_time' | 'monthly' | 'yearly';

export interface AppCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  icon: string;
}

export interface AppFileMeta {
  name: string;
  sizeBytes: number;
  mimeType: string;
  checksum: string;
  uploadedAt: string;
  hasLocalBlob?: boolean;
  hasServerFile?: boolean;
}

export interface AppProduct {
  id: string;
  slug?: string;
  displayOrder: string;
  name: string;
  tagline: string;
  description: string;
  features: string[];
  changelog: string;
  developer: string;
  version: string;
  platform: AppPlatform;
  categoryId: string;
  price: number;
  discountPrice?: number;
  priceTbd: boolean;
  isFree: boolean;
  licenseType: LicenseType;
  status: AppStatus;
  iconUrl: string;
  screenshots: string[];
  tags: string[];
  enabledPaymentMethods: PaymentMethodId[];
  detailUrl?: string;
  fileMeta: AppFileMeta | null;
  salesCount: number;
  downloadsCount: number;
  rating: number;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethodId =
  | 'qris'
  | 'va_bca'
  | 'va_mandiri'
  | 'va_bni'
  | 'gopay'
  | 'ovo'
  | 'dana'
  | 'card'
  | 'free'
  | 'manual'
  | `bank_${string}`
  | `wallet_${string}`
  | `qris_${string}`
  | `custom_${string}`;

export type PaymentProviderId = 'manual' | 'midtrans' | 'xendit' | 'tripay' | 'stripe';

export type PaymentMethodKind = 'bank' | 'ewallet' | 'qris' | 'custom';

export interface PaymentChannelConfig {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  kind: PaymentMethodKind;
  institutionName: string;
  accountHolder: string;
  accountNumber: string;
  instructions?: string;
  group: 'Bank Transfer' | 'E-Wallet' | 'QRIS' | 'Lainnya' | 'Virtual Account' | 'Kartu';
  feeType: 'percent' | 'fixed';
  feeValue: number;
  enabled: boolean;
  color: string;
}

export interface MainSiteIntegration {
  mainSiteUrl: string;
  apiBaseUrl: string;
  authVerifyEndpoint: string;
  adminRedirectUrl: string;
  allowedRoles: string[];
  connectionStatus: 'disconnected' | 'verifying' | 'connected' | 'error';
  lastSyncedAt?: string;
}

export interface PaymentSettings {
  channels: PaymentChannelConfig[];
}

export type TransactionStatus = 'paid' | 'pending' | 'failed' | 'refunded';

export interface TransactionRecord {
  id: string;
  invoiceNumber: string;
  appId: string;
  appName: string;
  categoryId: string;
  buyerName: string;
  buyerEmail: string;
  buyerCity: string;
  paymentMethod: PaymentMethodId;
  provider: PaymentProviderId;
  grossAmount: number;
  gatewayFee: number;
  netAmount: number;
  status: TransactionStatus;
  paymentProofRef?: string;
  createdAt: string;
  paidAt?: string;
  notes?: string;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  username: string;
  email: string;
  role: 'member' | 'admin' | 'super_admin' | string;
  isActive: boolean;
  organization: string;
  avatarColor: string;
  lastLoginAt: string | null;
  createdAt: string;
  activeSessions: number;
}

export interface AdminAuditLogItem {
  id: string;
  adminUsername: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}

export interface WebhookLogEntry {
  id: string;
  timestamp: string;
  provider: PaymentProviderId;
  event: string;
  invoiceNumber: string;
  statusCode: number;
  payload: Record<string, unknown>;
}

export interface AdminProfile {
  name: string;
  email: string;
  role: string;
  teamName: string;
  supportEmail: string;
  storeTagline: string;
  avatarInitials: string;
}

export type AuthVerificationMode = 'sso_verified';

export interface AuthSession {
  id: string;
  email: string;
  name: string;
  username: string;
  role: string;
  loggedInAt: string;
  mode: AuthVerificationMode;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface AdminStoreState {
  categories: AppCategory[];
  apps: AppProduct[];
  transactions: TransactionRecord[];
  users: AdminUserItem[];
  auditLogs: AdminAuditLogItem[];
  integration: MainSiteIntegration;
  paymentSettings: PaymentSettings;
  webhookLogs: WebhookLogEntry[];
  adminProfile: AdminProfile;
}
