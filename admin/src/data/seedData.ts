import { AdminStoreState } from '../types';

export function createEmptyState(): AdminStoreState {
  return {
    categories: [],
    apps: [],
    transactions: [],
    users: [],
    auditLogs: [],
    integration: {
      mainSiteUrl: '/',
      apiBaseUrl: '/api',
      authVerifyEndpoint: '/api/auth/me',
      adminRedirectUrl: typeof window !== 'undefined' ? `${window.location.origin}/admin` : '/admin',
      allowedRoles: ['admin', 'super_admin'],
      connectionStatus: 'disconnected',
      lastSyncedAt: undefined,
    },
    paymentSettings: {
      channels: [],
    },
    webhookLogs: [],
    adminProfile: {
      name: '',
      email: '',
      role: 'admin',
      teamName: 'SOULL',
      supportEmail: 'soullteams@gmail.com',
      storeTagline: '',
      avatarInitials: 'SL',
    },
  };
}
