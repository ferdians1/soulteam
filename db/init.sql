-- ============================================================
-- SOULL TEAM — Unified PostgreSQL Schema (Portfolio + Admin)
-- Idempotent: safe to run on every server startup.
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(30) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'member',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    bio TEXT NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    organization VARCHAR(120) NOT NULL DEFAULT '',
    website VARCHAR(255) NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    avatar_color VARCHAR(7) NOT NULL DEFAULT '#17baff',
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_users_role ON users (LOWER(role));

CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    ip_address VARCHAR(64) NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    expires_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions (expires_at);

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    ip_address VARCHAR(64) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created ON activity_logs (user_id, created_at DESC);

-- ============================================================
-- APP CATALOG: CATEGORIES & PRODUCTS
-- ============================================================

CREATE TABLE IF NOT EXISTS app_categories (
    id VARCHAR(80) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    color VARCHAR(7) NOT NULL DEFAULT '#136194',
    icon VARCHAR(40) NOT NULL DEFAULT 'Layers',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_products (
    id VARCHAR(80) PRIMARY KEY,
    slug VARCHAR(140) NOT NULL UNIQUE,
    display_order VARCHAR(12) NOT NULL DEFAULT '01',
    name VARCHAR(160) NOT NULL,
    tagline TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    features JSONB NOT NULL DEFAULT '[]'::jsonb,
    changelog TEXT NOT NULL DEFAULT '',
    developer VARCHAR(120) NOT NULL DEFAULT 'SOULL Team',
    version VARCHAR(40) NOT NULL DEFAULT '1.0.0',
    platform VARCHAR(40) NOT NULL DEFAULT 'Web / SaaS',
    category_id VARCHAR(80) REFERENCES app_categories(id) ON DELETE SET NULL,
    price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
    discount_price INTEGER CHECK (discount_price IS NULL OR discount_price >= 0),
    price_tbd BOOLEAN NOT NULL DEFAULT FALSE,
    is_free BOOLEAN NOT NULL DEFAULT FALSE,
    license_type VARCHAR(20) NOT NULL DEFAULT 'one_time' CHECK (license_type IN ('one_time', 'monthly', 'yearly')),
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('published', 'draft', 'review')),
    icon_url TEXT NOT NULL DEFAULT '',
    screenshots JSONB NOT NULL DEFAULT '[]'::jsonb,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    enabled_payment_methods JSONB NOT NULL DEFAULT '[]'::jsonb,
    detail_url TEXT NOT NULL DEFAULT '',
    file_name VARCHAR(255),
    file_stored_name VARCHAR(255),
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    file_mime_type VARCHAR(120),
    file_checksum VARCHAR(128),
    file_uploaded_at TIMESTAMPTZ,
    downloads_count INTEGER NOT NULL DEFAULT 0,
    views_count INTEGER NOT NULL DEFAULT 0,
    rating NUMERIC(3,2) NOT NULL DEFAULT 0,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_products_status_order ON app_products (status, display_order, created_at);
CREATE INDEX IF NOT EXISTS idx_app_products_category ON app_products (category_id);

-- ============================================================
-- PAYMENT CHANNELS & TRANSACTIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS payment_channels (
    id VARCHAR(80) PRIMARY KEY,
    label VARCHAR(120) NOT NULL,
    short_label VARCHAR(60) NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('bank', 'ewallet', 'qris', 'custom')),
    institution_name VARCHAR(60) NOT NULL,
    account_holder VARCHAR(100) NOT NULL,
    account_number VARCHAR(80) NOT NULL,
    instructions TEXT NOT NULL DEFAULT '',
    group_name VARCHAR(40) NOT NULL,
    fee_type VARCHAR(16) NOT NULL DEFAULT 'fixed' CHECK (fee_type IN ('fixed', 'percent')),
    fee_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (fee_value >= 0),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    color VARCHAR(7) NOT NULL DEFAULT '#136194',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY,
    invoice_number VARCHAR(40) NOT NULL UNIQUE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    app_id VARCHAR(80) REFERENCES app_products(id) ON DELETE SET NULL,
    app_name VARCHAR(160) NOT NULL,
    category_id VARCHAR(80) NOT NULL DEFAULT '',
    buyer_name VARCHAR(120) NOT NULL,
    buyer_email VARCHAR(255) NOT NULL,
    buyer_city VARCHAR(100) NOT NULL DEFAULT '',
    payment_method VARCHAR(80) NOT NULL,
    provider VARCHAR(40) NOT NULL DEFAULT 'manual',
    gross_amount INTEGER NOT NULL CHECK (gross_amount >= 0),
    gateway_fee INTEGER NOT NULL DEFAULT 0 CHECK (gateway_fee >= 0),
    net_amount INTEGER NOT NULL CHECK (net_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'failed', 'refunded')),
    payment_proof_ref TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions (status);
CREATE INDEX IF NOT EXISTS idx_transactions_app_id ON transactions (app_id);
CREATE INDEX IF NOT EXISTS idx_transactions_buyer_email ON transactions (LOWER(buyer_email));

-- ============================================================
-- ADMIN AUDIT LOGS
-- ============================================================

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id UUID PRIMARY KEY,
    admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
    admin_username VARCHAR(60) NOT NULL DEFAULT '',
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(120) NOT NULL DEFAULT '',
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_entity ON admin_audit_logs (entity_type, entity_id);
