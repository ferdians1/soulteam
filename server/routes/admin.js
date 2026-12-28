const crypto = require("crypto");
const fs = require("fs");
const express = require("express");
const { pool } = require("../db");
const {
    requireAdmin,
    logAdminAudit,
    rateLimit,
    isAdminRole
} = require("../middleware/auth");
const {
    persistImageIfDataUrl,
    resolveSafePackagePath,
    deletePackageFile,
    streamRequestToPackageFile
} = require("../utils/storage");
const { syncBuiltinCatalog } = require("../bootstrap");

const router = express.Router();

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{2,80}$/;
const ALLOWED_PLATFORMS = new Set(["Android", "iOS", "Windows", "macOS", "Web / SaaS", "Multi-Platform"]);
const ALLOWED_LICENSES = new Set(["one_time", "monthly", "yearly"]);
const ALLOWED_APP_STATUSES = new Set(["published", "draft", "review"]);
const ALLOWED_PAYMENT_KINDS = new Set(["bank", "ewallet", "qris", "custom"]);
const ALLOWED_TX_STATUSES = new Set(["paid", "pending", "failed", "refunded"]);
const ALLOWED_ROLES = new Set(["member", "admin", "super_admin"]);

const adminLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 300,
    keyPrefix: "admin",
    message: "Terlalu banyak permintaan admin. Tunggu sebentar."
});

function slugify(value) {
    return String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

function getGroupFromKind(kind) {
    if (kind === "bank") return "Bank Transfer";
    if (kind === "ewallet") return "E-Wallet";
    if (kind === "qris") return "QRIS";
    return "Lainnya";
}

function buildPaymentMethodId(kind, name) {
    const slug = slugify(name).replace(/-/g, "_") || "custom";
    const suffix = `${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`;
    const prefix = kind === "bank" ? "bank" : kind === "ewallet" ? "wallet" : kind;
    return `${prefix}_${slug.slice(0, 30)}_${suffix}`.slice(0, 80);
}

function calculateChannelFee(amount, channel) {
    if (!channel || amount <= 0) return 0;
    const feeVal = Number(channel.fee_value || 0);
    if (channel.fee_type === "percent") {
        return Math.round((amount * feeVal) / 100);
    }
    return Math.round(feeVal);
}

function mapCategoryRow(row) {
    return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description || "",
        color: row.color || "#136194",
        icon: row.icon || "Layers"
    };
}

function mapPaymentRow(row) {
    return {
        id: row.id,
        label: row.label,
        shortLabel: row.short_label,
        kind: row.kind,
        institutionName: row.institution_name,
        accountHolder: row.account_holder,
        accountNumber: row.account_number,
        instructions: row.instructions || "",
        group: row.group_name,
        feeType: row.fee_type || "fixed",
        feeValue: Number(row.fee_value || 0),
        enabled: Boolean(row.enabled),
        color: row.color || "#136194"
    };
}

function mapAppRow(row) {
    const fileMeta = row.file_name
        ? {
            name: row.file_name,
            sizeBytes: Number(row.file_size_bytes || 0),
            mimeType: row.file_mime_type || "application/octet-stream",
            checksum: row.file_checksum || "",
            uploadedAt: row.file_uploaded_at ? new Date(row.file_uploaded_at).toISOString() : new Date(row.updated_at).toISOString(),
            hasServerFile: Boolean(row.file_stored_name)
        }
        : null;

    return {
        id: row.id,
        slug: row.slug,
        displayOrder: row.display_order || "01",
        name: row.name,
        tagline: row.tagline || "",
        description: row.description || "",
        features: Array.isArray(row.features) ? row.features : [],
        changelog: row.changelog || "",
        developer: row.developer || "SOULL Team",
        version: row.version || "1.0.0",
        platform: row.platform || "Web / SaaS",
        categoryId: row.category_id || "",
        price: Number(row.price || 0),
        discountPrice: row.discount_price !== null && row.discount_price !== undefined ? Number(row.discount_price) : undefined,
        priceTbd: Boolean(row.price_tbd),
        isFree: Boolean(row.is_free),
        licenseType: row.license_type || "one_time",
        status: row.status || "draft",
        iconUrl: row.icon_url || "",
        screenshots: Array.isArray(row.screenshots) ? row.screenshots : [],
        tags: Array.isArray(row.tags) ? row.tags : [],
        enabledPaymentMethods: Array.isArray(row.enabled_payment_methods) ? row.enabled_payment_methods : [],
        detailUrl: row.detail_url || "",
        fileMeta,
        salesCount: Number(row.sales_count || 0),
        downloadsCount: Number(row.downloads_count || 0),
        rating: Number(row.rating || 0),
        viewsCount: Number(row.views_count || 0),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString()
    };
}

function mapTransactionRow(row) {
    return {
        id: row.id,
        invoiceNumber: row.invoice_number,
        appId: row.app_id || "",
        appName: row.app_name,
        categoryId: row.category_id || "",
        buyerName: row.buyer_name,
        buyerEmail: row.buyer_email,
        buyerCity: row.buyer_city || "",
        paymentMethod: row.payment_method,
        provider: row.provider || "manual",
        grossAmount: Number(row.gross_amount || 0),
        gatewayFee: Number(row.gateway_fee || 0),
        netAmount: Number(row.net_amount || 0),
        status: row.status,
        paymentProofRef: row.payment_proof_ref || "",
        notes: row.notes || "",
        createdAt: new Date(row.created_at).toISOString(),
        paidAt: row.paid_at ? new Date(row.paid_at).toISOString() : undefined
    };
}

function mapUserRow(row) {
    return {
        id: row.id,
        fullName: row.full_name,
        username: row.username,
        email: row.email,
        role: row.role,
        isActive: row.is_active !== false,
        organization: row.organization || "",
        avatarColor: row.avatar_color || "#17baff",
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
        createdAt: new Date(row.created_at).toISOString(),
        activeSessions: Number(row.active_sessions || 0)
    };
}

function mapAuditRow(row) {
    return {
        id: row.id,
        adminUsername: row.admin_username || "system",
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id || "",
        details: row.details || {},
        ipAddress: row.ip_address || "",
        createdAt: new Date(row.created_at).toISOString()
    };
}

async function fetchAppsWithSales() {
    const result = await pool.query(
        `SELECT p.*,
                COALESCE(s.sales_count, 0)::int AS sales_count
         FROM app_products p
         LEFT JOIN (
             SELECT app_id, COUNT(*)::int AS sales_count
             FROM transactions
             WHERE status = 'paid' AND app_id IS NOT NULL
             GROUP BY app_id
         ) s ON s.app_id = p.id
         ORDER BY p.display_order ASC, p.created_at ASC`
    );
    return result.rows.map(mapAppRow);
}

function escapeCsvCell(value) {
    const raw = String(value ?? "");
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

// Protect ALL admin routes
router.use(requireAdmin);
router.use(adminLimiter);

// ============================================================
// BOOTSTRAP FULL ADMIN STATE
// ============================================================
router.get("/bootstrap", async (req, res) => {
    try {
        const [categoriesRes, apps, channelsRes, txRes, usersRes, auditRes] = await Promise.all([
            pool.query("SELECT * FROM app_categories ORDER BY name ASC"),
            fetchAppsWithSales(),
            pool.query("SELECT * FROM payment_channels ORDER BY sort_order ASC, created_at ASC"),
            pool.query("SELECT * FROM transactions ORDER BY created_at DESC LIMIT 500"),
            pool.query(
                `SELECT u.id, u.full_name, u.username, u.email, u.role, u.is_active,
                        u.organization, u.avatar_color, u.last_login_at, u.created_at,
                        COALESCE(s.active_sessions, 0)::int AS active_sessions
                 FROM users u
                 LEFT JOIN (
                     SELECT user_id, COUNT(*)::int AS active_sessions
                     FROM user_sessions
                     WHERE expires_at > NOW()
                     GROUP BY user_id
                 ) s ON s.user_id = u.id
                 ORDER BY u.created_at DESC`
            ),
            pool.query("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 60")
        ]);

        return res.status(200).json({
            admin: req.user,
            categories: categoriesRes.rows.map(mapCategoryRow),
            apps,
            paymentSettings: {
                channels: channelsRes.rows.map(mapPaymentRow)
            },
            transactions: txRes.rows.map(mapTransactionRow),
            users: usersRes.rows.map(mapUserRow),
            auditLogs: auditRes.rows.map(mapAuditRow)
        });
    } catch (err) {
        console.error("[admin/bootstrap] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat data panel admin." });
    }
});

// ============================================================
// CATEGORIES CRUD
// ============================================================
router.get("/categories", async (_req, res) => {
    try {
        const result = await pool.query("SELECT * FROM app_categories ORDER BY name ASC");
        return res.status(200).json({ categories: result.rows.map(mapCategoryRow) });
    } catch (err) {
        console.error("[admin/categories GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat daftar kategori." });
    }
});

router.post("/categories", async (req, res) => {
    try {
        const name = String(req.body.name || "").trim();
        const description = String(req.body.description || "").trim().slice(0, 500);
        const color = String(req.body.color || "#136194").trim();
        const icon = String(req.body.icon || "Layers").trim().slice(0, 40);

        if (name.length < 2 || name.length > 120) {
            return res.status(400).json({ error: "Nama kategori harus antara 2 sampai 120 karakter." });
        }
        if (!HEX_COLOR_PATTERN.test(color)) {
            return res.status(400).json({ error: "Kode warna hex tidak valid." });
        }

        const baseSlug = slugify(req.body.slug || name) || `kategori-${Date.now()}`;
        const existingSlug = await pool.query("SELECT 1 FROM app_categories WHERE slug = $1", [baseSlug]);
        const finalSlug = existingSlug.rowCount > 0
            ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
            : baseSlug;

        const id = `cat-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
        const inserted = await pool.query(
            `INSERT INTO app_categories (id, name, slug, description, color, icon)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [id, name, finalSlug, description, color, icon]
        );

        const category = mapCategoryRow(inserted.rows[0]);
        await logAdminAudit({
            req,
            action: "category_create",
            entityType: "category",
            entityId: category.id,
            details: { name: category.name, slug: category.slug }
        });

        return res.status(201).json({ category });
    } catch (err) {
        console.error("[admin/categories POST] Error:", err.message);
        return res.status(500).json({ error: "Gagal membuat kategori." });
    }
});

router.put("/categories/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID kategori tidak valid." });
        }

        const name = String(req.body.name || "").trim();
        const description = String(req.body.description || "").trim().slice(0, 500);
        const color = String(req.body.color || "#136194").trim();
        const icon = String(req.body.icon || "Layers").trim().slice(0, 40);

        if (name.length < 2 || name.length > 120) {
            return res.status(400).json({ error: "Nama kategori harus antara 2 sampai 120 karakter." });
        }
        if (!HEX_COLOR_PATTERN.test(color)) {
            return res.status(400).json({ error: "Kode warna hex tidak valid." });
        }

        const slug = slugify(req.body.slug || name) || `kategori-${Date.now()}`;
        const duplicate = await pool.query(
            "SELECT 1 FROM app_categories WHERE slug = $1 AND id <> $2 LIMIT 1",
            [slug, id]
        );
        const finalSlug = duplicate.rowCount > 0 ? `${slug}-${crypto.randomBytes(2).toString("hex")}` : slug;

        const updated = await pool.query(
            `UPDATE app_categories
             SET name = $1, slug = $2, description = $3, color = $4, icon = $5, updated_at = NOW()
             WHERE id = $6
             RETURNING *`,
            [name, finalSlug, description, color, icon, id]
        );

        if (updated.rowCount === 0) {
            return res.status(404).json({ error: "Kategori tidak ditemukan." });
        }

        const category = mapCategoryRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "category_update",
            entityType: "category",
            entityId: category.id,
            details: { name: category.name }
        });

        return res.status(200).json({ category });
    } catch (err) {
        console.error("[admin/categories PUT] Error:", err.message);
        return res.status(500).json({ error: "Gagal memperbarui kategori." });
    }
});

router.delete("/categories/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID kategori tidak valid." });
        }

        const usage = await pool.query(
            "SELECT COUNT(*)::int AS count FROM app_products WHERE category_id = $1",
            [id]
        );
        if (usage.rows[0].count > 0) {
            return res.status(409).json({
                error: `Kategori masih digunakan oleh ${usage.rows[0].count} aplikasi. Pindahkan aplikasinya terlebih dahulu.`
            });
        }

        const deleted = await pool.query(
            "DELETE FROM app_categories WHERE id = $1 RETURNING id, name",
            [id]
        );
        if (deleted.rowCount === 0) {
            return res.status(404).json({ error: "Kategori tidak ditemukan." });
        }

        await logAdminAudit({
            req,
            action: "category_delete",
            entityType: "category",
            entityId: id,
            details: { name: deleted.rows[0].name }
        });

        return res.status(200).json({ deletedId: id });
    } catch (err) {
        console.error("[admin/categories DELETE] Error:", err.message);
        return res.status(500).json({ error: "Gagal menghapus kategori." });
    }
});

// ============================================================
// APPS CRUD & PACKAGE UPLOAD / DOWNLOAD
// ============================================================
function validateAndNormalizeAppPayload(body) {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 160) {
        return { error: "Nama aplikasi harus antara 2 sampai 160 karakter." };
    }

    const displayOrder = String(body.displayOrder || "01").trim().slice(0, 12) || "01";
    const tagline = String(body.tagline || "").trim().slice(0, 600);
    const description = String(body.description || "").trim().slice(0, 8000);
    const changelog = String(body.changelog || "").trim().slice(0, 2000);
    const developer = String(body.developer || "SOULL Team").trim().slice(0, 120) || "SOULL Team";
    const version = String(body.version || "1.0.0").trim().slice(0, 40) || "1.0.0";
    const platform = ALLOWED_PLATFORMS.has(body.platform) ? body.platform : "Web / SaaS";
    const categoryId = String(body.categoryId || "").trim();
    const licenseType = ALLOWED_LICENSES.has(body.licenseType) ? body.licenseType : "one_time";
    const status = ALLOWED_APP_STATUSES.has(body.status) ? body.status : "draft";
    const priceTbd = Boolean(body.priceTbd);
    const isFree = !priceTbd && Boolean(body.isFree);
    const price = priceTbd || isFree ? 0 : Math.max(0, Math.round(Number(body.price) || 0));
    const rawDiscount = body.discountPrice !== undefined && body.discountPrice !== null && body.discountPrice !== ""
        ? Math.max(0, Math.round(Number(body.discountPrice) || 0))
        : null;
    const discountPrice = !priceTbd && !isFree && rawDiscount && rawDiscount > 0 && rawDiscount < price
        ? rawDiscount
        : null;

    if (!priceTbd && !isFree && price <= 0) {
        return { error: "Masukkan harga jual lebih dari 0, atau pilih mode Harga segera / Gratis." };
    }

    if (!categoryId || !SAFE_ID_PATTERN.test(categoryId)) {
        return { error: "Kategori aplikasi wajib dipilih." };
    }

    const features = Array.isArray(body.features)
        ? body.features.map(item => String(item || "").trim()).filter(Boolean).slice(0, 30)
        : [];
    const tags = Array.isArray(body.tags)
        ? body.tags.map(item => String(item || "").trim().toLowerCase()).filter(Boolean).slice(0, 20)
        : [];
    const enabledPaymentMethods = Array.isArray(body.enabledPaymentMethods) && !priceTbd && !isFree
        ? body.enabledPaymentMethods.map(item => String(item || "").trim()).filter(id => SAFE_ID_PATTERN.test(id)).slice(0, 30)
        : [];

    const detailUrl = String(body.detailUrl || "").trim().slice(0, 300);

    let iconUrl = "";
    const screenshots = [];
    try {
        iconUrl = persistImageIfDataUrl(body.iconUrl || "", "icon");
        const rawShots = Array.isArray(body.screenshots) ? body.screenshots.slice(0, 6) : [];
        for (const shot of rawShots) {
            const persisted = persistImageIfDataUrl(shot, "shot");
            if (persisted) {
                screenshots.push(persisted);
            }
        }
    } catch (imgErr) {
        return { error: imgErr.message };
    }

    return {
        data: {
            displayOrder,
            name,
            tagline,
            description,
            features,
            changelog,
            developer,
            version,
            platform,
            categoryId,
            price,
            discountPrice,
            priceTbd,
            isFree,
            licenseType,
            status,
            iconUrl,
            screenshots,
            tags,
            enabledPaymentMethods,
            detailUrl
        }
    };
}

router.get("/apps", async (_req, res) => {
    try {
        const apps = await fetchAppsWithSales();
        return res.status(200).json({ apps });
    } catch (err) {
        console.error("[admin/apps GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat katalog aplikasi." });
    }
});

router.post("/apps/sync-builtin", async (req, res) => {
    try {
        const result = await syncBuiltinCatalog(pool, { onlyIfEmpty: false });
        const [categoriesRes, apps] = await Promise.all([
            pool.query("SELECT * FROM app_categories ORDER BY name ASC"),
            fetchAppsWithSales()
        ]);

        await logAdminAudit({
            req,
            action: "catalog_sync_builtin",
            entityType: "app",
            details: result
        });

        return res.status(200).json({
            ...result,
            categories: categoriesRes.rows.map(mapCategoryRow),
            apps
        });
    } catch (err) {
        console.error("[admin/apps/sync-builtin] Error:", err.message);
        return res.status(500).json({ error: "Gagal menyinkronkan katalog bawaan SOULL." });
    }
});

router.post("/apps", async (req, res) => {
    try {
        const parsed = validateAndNormalizeAppPayload(req.body);
        if (parsed.error) {
            return res.status(400).json({ error: parsed.error });
        }
        const d = parsed.data;

        const catCheck = await pool.query("SELECT 1 FROM app_categories WHERE id = $1", [d.categoryId]);
        if (catCheck.rowCount === 0) {
            return res.status(400).json({ error: "Kategori yang dipilih tidak ditemukan." });
        }

        const baseSlug = slugify(d.name) || `app-${Date.now()}`;
        const slugCheck = await pool.query("SELECT 1 FROM app_products WHERE slug = $1", [baseSlug]);
        const finalSlug = slugCheck.rowCount > 0 ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}` : baseSlug;
        const id = `app-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;

        const inserted = await pool.query(
            `INSERT INTO app_products (
                id, slug, display_order, name, tagline, description, features, changelog,
                developer, version, platform, category_id, price, discount_price, price_tbd,
                is_free, license_type, status, icon_url, screenshots, tags,
                enabled_payment_methods, detail_url, created_by, updated_by
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7::jsonb, $8,
                $9, $10, $11, $12, $13, $14, $15,
                $16, $17, $18, $19, $20::jsonb, $21::jsonb,
                $22::jsonb, $23, $24, $24
            )
            RETURNING *, 0::int AS sales_count`,
            [
                id,
                finalSlug,
                d.displayOrder,
                d.name,
                d.tagline,
                d.description,
                JSON.stringify(d.features),
                d.changelog,
                d.developer,
                d.version,
                d.platform,
                d.categoryId,
                d.price,
                d.discountPrice,
                d.priceTbd,
                d.isFree,
                d.licenseType,
                d.status,
                d.iconUrl,
                JSON.stringify(d.screenshots),
                JSON.stringify(d.tags),
                JSON.stringify(d.enabledPaymentMethods),
                d.detailUrl,
                req.user.id
            ]
        );

        const app = mapAppRow(inserted.rows[0]);
        await logAdminAudit({
            req,
            action: "app_create",
            entityType: "app",
            entityId: app.id,
            details: { name: app.name, price: app.price, status: app.status }
        });

        return res.status(201).json({ app });
    } catch (err) {
        console.error("[admin/apps POST] Error:", err.message);
        return res.status(500).json({ error: "Gagal menyimpan aplikasi baru." });
    }
});

router.put("/apps/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        const parsed = validateAndNormalizeAppPayload(req.body);
        if (parsed.error) {
            return res.status(400).json({ error: parsed.error });
        }
        const d = parsed.data;

        const catCheck = await pool.query("SELECT 1 FROM app_categories WHERE id = $1", [d.categoryId]);
        if (catCheck.rowCount === 0) {
            return res.status(400).json({ error: "Kategori yang dipilih tidak ditemukan." });
        }

        const updated = await pool.query(
            `UPDATE app_products
             SET display_order = $1,
                 name = $2,
                 tagline = $3,
                 description = $4,
                 features = $5::jsonb,
                 changelog = $6,
                 developer = $7,
                 version = $8,
                 platform = $9,
                 category_id = $10,
                 price = $11,
                 discount_price = $12,
                 price_tbd = $13,
                 is_free = $14,
                 license_type = $15,
                 status = $16,
                 icon_url = $17,
                 screenshots = $18::jsonb,
                 tags = $19::jsonb,
                 enabled_payment_methods = $20::jsonb,
                 detail_url = CASE WHEN $21 <> '' THEN $21 ELSE detail_url END,
                 updated_by = $22,
                 updated_at = NOW()
             WHERE id = $23
             RETURNING *,
                 (SELECT COUNT(*)::int FROM transactions WHERE app_id = app_products.id AND status = 'paid') AS sales_count`,
            [
                d.displayOrder,
                d.name,
                d.tagline,
                d.description,
                JSON.stringify(d.features),
                d.changelog,
                d.developer,
                d.version,
                d.platform,
                d.categoryId,
                d.price,
                d.discountPrice,
                d.priceTbd,
                d.isFree,
                d.licenseType,
                d.status,
                d.iconUrl,
                JSON.stringify(d.screenshots),
                JSON.stringify(d.tags),
                JSON.stringify(d.enabledPaymentMethods),
                d.detailUrl,
                req.user.id,
                id
            ]
        );

        if (updated.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }

        const app = mapAppRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "app_update",
            entityType: "app",
            entityId: app.id,
            details: { name: app.name, price: app.price, status: app.status }
        });

        return res.status(200).json({ app });
    } catch (err) {
        console.error("[admin/apps PUT] Error:", err.message);
        return res.status(500).json({ error: "Gagal memperbarui aplikasi." });
    }
});

router.patch("/apps/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const status = String(req.body.status || "").trim();
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }
        if (!ALLOWED_APP_STATUSES.has(status)) {
            return res.status(400).json({ error: "Status harus salah satu dari: published, review, draft." });
        }

        const updated = await pool.query(
            `UPDATE app_products
             SET status = $1, updated_by = $2, updated_at = NOW()
             WHERE id = $3
             RETURNING *,
                 (SELECT COUNT(*)::int FROM transactions WHERE app_id = app_products.id AND status = 'paid') AS sales_count`,
            [status, req.user.id, id]
        );

        if (updated.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }

        const app = mapAppRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "app_status_change",
            entityType: "app",
            entityId: id,
            details: { name: app.name, status }
        });

        return res.status(200).json({ app });
    } catch (err) {
        console.error("[admin/apps PATCH status] Error:", err.message);
        return res.status(500).json({ error: "Gagal mengubah status aplikasi." });
    }
});

router.delete("/apps/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        const deleted = await pool.query(
            "DELETE FROM app_products WHERE id = $1 RETURNING id, name, file_stored_name",
            [id]
        );
        if (deleted.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }

        if (deleted.rows[0].file_stored_name) {
            deletePackageFile(deleted.rows[0].file_stored_name);
        }

        await logAdminAudit({
            req,
            action: "app_delete",
            entityType: "app",
            entityId: id,
            details: { name: deleted.rows[0].name }
        });

        return res.status(200).json({ deletedId: id });
    } catch (err) {
        console.error("[admin/apps DELETE] Error:", err.message);
        return res.status(500).json({ error: "Gagal menghapus aplikasi." });
    }
});

router.post("/apps/:id/package", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        const existing = await pool.query(
            "SELECT id, name, file_stored_name FROM app_products WHERE id = $1",
            [id]
        );
        if (existing.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }

        const rawHeaderName = req.get("x-file-name") || "package.zip";
        let decodedName = rawHeaderName;
        try {
            decodedName = decodeURIComponent(rawHeaderName);
        } catch {
            decodedName = rawHeaderName;
        }
        const mimeType = String(req.get("x-file-mime") || req.get("content-type") || "application/octet-stream").slice(0, 120);

        const uploaded = await streamRequestToPackageFile(req, decodedName);

        const updated = await pool.query(
            `UPDATE app_products
             SET file_name = $1,
                 file_stored_name = $2,
                 file_size_bytes = $3,
                 file_mime_type = $4,
                 file_checksum = $5,
                 file_uploaded_at = NOW(),
                 updated_by = $6,
                 updated_at = NOW()
             WHERE id = $7
             RETURNING *,
                 (SELECT COUNT(*)::int FROM transactions WHERE app_id = app_products.id AND status = 'paid') AS sales_count`,
            [
                uploaded.fileName,
                uploaded.storedName,
                uploaded.sizeBytes,
                mimeType,
                uploaded.checksum,
                req.user.id,
                id
            ]
        );

        const previousStored = existing.rows[0].file_stored_name;
        if (previousStored && previousStored !== uploaded.storedName) {
            deletePackageFile(previousStored);
        }

        const app = mapAppRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "app_package_upload",
            entityType: "app",
            entityId: id,
            details: { fileName: uploaded.fileName, sizeBytes: uploaded.sizeBytes, sha256: uploaded.checksum.slice(0, 16) }
        });

        return res.status(200).json({ app });
    } catch (err) {
        const statusCode = err.statusCode || 500;
        console.error("[admin/apps/package POST] Error:", err.message);
        return res.status(statusCode).json({ error: err.message || "Gagal mengunggah file paket aplikasi." });
    }
});

router.get("/apps/:id/package", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        const result = await pool.query(
            "SELECT file_name, file_stored_name, file_mime_type FROM app_products WHERE id = $1",
            [id]
        );
        if (result.rowCount === 0 || !result.rows[0].file_stored_name) {
            return res.status(404).json({ error: "File paket aplikasi belum tersedia di server." });
        }

        const filePath = resolveSafePackagePath(result.rows[0].file_stored_name);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: "File paket tidak ditemukan di penyimpanan server." });
        }

        res.setHeader("Content-Type", result.rows[0].file_mime_type || "application/octet-stream");
        return res.download(filePath, result.rows[0].file_name || "package.zip");
    } catch (err) {
        console.error("[admin/apps/package GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal mengunduh file paket." });
    }
});

router.delete("/apps/:id/package", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        const existing = await pool.query(
            "SELECT file_stored_name FROM app_products WHERE id = $1",
            [id]
        );
        if (existing.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }

        if (existing.rows[0].file_stored_name) {
            deletePackageFile(existing.rows[0].file_stored_name);
        }

        const updated = await pool.query(
            `UPDATE app_products
             SET file_name = NULL,
                 file_stored_name = NULL,
                 file_size_bytes = 0,
                 file_mime_type = NULL,
                 file_checksum = NULL,
                 file_uploaded_at = NULL,
                 updated_by = $1,
                 updated_at = NOW()
             WHERE id = $2
             RETURNING *,
                 (SELECT COUNT(*)::int FROM transactions WHERE app_id = app_products.id AND status = 'paid') AS sales_count`,
            [req.user.id, id]
        );

        await logAdminAudit({
            req,
            action: "app_package_delete",
            entityType: "app",
            entityId: id
        });

        return res.status(200).json({ app: mapAppRow(updated.rows[0]) });
    } catch (err) {
        console.error("[admin/apps/package DELETE] Error:", err.message);
        return res.status(500).json({ error: "Gagal menghapus file paket." });
    }
});

// ============================================================
// PAYMENT CHANNELS CRUD
// ============================================================
router.get("/payments", async (_req, res) => {
    try {
        const result = await pool.query("SELECT * FROM payment_channels ORDER BY sort_order ASC, created_at ASC");
        return res.status(200).json({ channels: result.rows.map(mapPaymentRow) });
    } catch (err) {
        console.error("[admin/payments GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat metode pembayaran." });
    }
});

router.post("/payments", async (req, res) => {
    try {
        const kind = String(req.body.kind || "").trim().toLowerCase();
        const institutionName = String(req.body.institutionName || "").trim().slice(0, 60);
        const accountHolder = String(req.body.accountHolder || "").trim().slice(0, 100);
        const accountNumber = String(req.body.accountNumber || "").trim().slice(0, 80);
        const instructions = String(req.body.instructions || "").trim().slice(0, 400);
        const feeType = req.body.feeType === "percent" ? "percent" : "fixed";
        const feeValue = Math.max(0, Number(req.body.feeValue) || 0);
        const color = HEX_COLOR_PATTERN.test(String(req.body.color || "")) ? String(req.body.color) : "#136194";
        const enabled = req.body.enabled !== false;

        if (!ALLOWED_PAYMENT_KINDS.has(kind)) {
            return res.status(400).json({ error: "Jenis metode pembayaran tidak valid." });
        }
        if (!institutionName || !accountHolder || !accountNumber) {
            return res.status(400).json({ error: "Nama metode, pemilik rekening, dan nomor akun wajib diisi." });
        }

        const normalizedAcc = accountNumber.replace(/\s+/g, "").toLowerCase();
        const existing = await pool.query(
            "SELECT 1 FROM payment_channels WHERE kind = $1 AND LOWER(REPLACE(account_number, ' ', '')) = $2 LIMIT 1",
            [kind, normalizedAcc]
        );
        if (existing.rowCount > 0) {
            return res.status(409).json({ error: "Nomor rekening atau akun ini sudah terdaftar." });
        }

        const id = buildPaymentMethodId(kind, institutionName);
        const label = kind === "bank"
            ? `Transfer Bank ${institutionName}`
            : kind === "ewallet"
                ? `E-Wallet ${institutionName}`
                : institutionName;
        const groupName = getGroupFromKind(kind);

        const inserted = await pool.query(
            `INSERT INTO payment_channels (
                id, label, short_label, kind, institution_name, account_holder,
                account_number, instructions, group_name, fee_type, fee_value, enabled, color
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            RETURNING *`,
            [
                id,
                label.slice(0, 120),
                institutionName,
                kind,
                institutionName,
                accountHolder,
                accountNumber,
                instructions,
                groupName,
                feeType,
                feeValue,
                enabled,
                color
            ]
        );

        const channel = mapPaymentRow(inserted.rows[0]);
        await logAdminAudit({
            req,
            action: "payment_channel_create",
            entityType: "payment_channel",
            entityId: channel.id,
            details: { label: channel.label, kind: channel.kind }
        });

        return res.status(201).json({ channel });
    } catch (err) {
        console.error("[admin/payments POST] Error:", err.message);
        return res.status(500).json({ error: "Gagal menambahkan metode pembayaran." });
    }
});

router.put("/payments/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID metode pembayaran tidak valid." });
        }

        const current = await pool.query("SELECT * FROM payment_channels WHERE id = $1", [id]);
        if (current.rowCount === 0) {
            return res.status(404).json({ error: "Metode pembayaran tidak ditemukan." });
        }

        const row = current.rows[0];
        const enabled = req.body.enabled !== undefined ? Boolean(req.body.enabled) : row.enabled;
        const accountHolder = req.body.accountHolder !== undefined
            ? String(req.body.accountHolder).trim().slice(0, 100)
            : row.account_holder;
        const accountNumber = req.body.accountNumber !== undefined
            ? String(req.body.accountNumber).trim().slice(0, 80)
            : row.account_number;
        const instructions = req.body.instructions !== undefined
            ? String(req.body.instructions).trim().slice(0, 400)
            : row.instructions;
        const feeType = req.body.feeType === "percent" ? "percent" : req.body.feeType === "fixed" ? "fixed" : row.fee_type;
        const feeValue = req.body.feeValue !== undefined ? Math.max(0, Number(req.body.feeValue) || 0) : Number(row.fee_value || 0);

        if (!accountHolder || !accountNumber) {
            return res.status(400).json({ error: "Pemilik dan nomor rekening tidak boleh kosong." });
        }

        const updated = await pool.query(
            `UPDATE payment_channels
             SET enabled = $1, account_holder = $2, account_number = $3,
                 instructions = $4, fee_type = $5, fee_value = $6, updated_at = NOW()
             WHERE id = $7
             RETURNING *`,
            [enabled, accountHolder, accountNumber, instructions, feeType, feeValue, id]
        );

        const channel = mapPaymentRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "payment_channel_update",
            entityType: "payment_channel",
            entityId: id,
            details: { label: channel.label, enabled: channel.enabled }
        });

        return res.status(200).json({ channel });
    } catch (err) {
        console.error("[admin/payments PUT] Error:", err.message);
        return res.status(500).json({ error: "Gagal memperbarui metode pembayaran." });
    }
});

router.delete("/payments/:id", async (req, res) => {
    const client = await pool.connect();
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID metode pembayaran tidak valid." });
        }

        await client.query("BEGIN");
        const deleted = await client.query(
            "DELETE FROM payment_channels WHERE id = $1 RETURNING id, label",
            [id]
        );
        if (deleted.rowCount === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Metode pembayaran tidak ditemukan." });
        }

        // Remove references from app_products.enabled_payment_methods
        await client.query(
            `UPDATE app_products
             SET enabled_payment_methods = COALESCE(
                 (SELECT jsonb_agg(elem) FROM jsonb_array_elements_text(enabled_payment_methods) AS elem WHERE elem <> $1),
                 '[]'::jsonb
             ),
             updated_at = NOW()
             WHERE enabled_payment_methods ? $1`,
            [id]
        );
        await client.query("COMMIT");

        await logAdminAudit({
            req,
            action: "payment_channel_delete",
            entityType: "payment_channel",
            entityId: id,
            details: { label: deleted.rows[0].label }
        });

        return res.status(200).json({ deletedId: id });
    } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("[admin/payments DELETE] Error:", err.message);
        return res.status(500).json({ error: "Gagal menghapus metode pembayaran." });
    } finally {
        client.release();
    }
});

// ============================================================
// TRANSACTIONS MANAGEMENT
// ============================================================
router.get("/transactions", async (_req, res) => {
    try {
        const result = await pool.query("SELECT * FROM transactions ORDER BY created_at DESC LIMIT 500");
        return res.status(200).json({ transactions: result.rows.map(mapTransactionRow) });
    } catch (err) {
        console.error("[admin/transactions GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat daftar transaksi." });
    }
});

router.post("/transactions", async (req, res) => {
    try {
        const appId = String(req.body.appId || "").trim();
        const buyerName = String(req.body.buyerName || "").trim().slice(0, 120);
        const buyerEmail = String(req.body.buyerEmail || "").trim().toLowerCase().slice(0, 255);
        const buyerCity = String(req.body.buyerCity || "").trim().slice(0, 100);
        const paymentMethod = String(req.body.paymentMethod || "").trim().slice(0, 80);
        const status = ALLOWED_TX_STATUSES.has(req.body.status) ? req.body.status : "paid";
        const notes = String(req.body.notes || "").trim().slice(0, 500);

        if (!appId || !SAFE_ID_PATTERN.test(appId)) {
            return res.status(400).json({ error: "Pilih aplikasi yang dibeli." });
        }
        if (buyerName.length < 2) {
            return res.status(400).json({ error: "Nama pembeli wajib diisi." });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyerEmail)) {
            return res.status(400).json({ error: "Email pembeli tidak valid." });
        }

        const appRes = await pool.query("SELECT * FROM app_products WHERE id = $1", [appId]);
        if (appRes.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan." });
        }
        const appRow = appRes.rows[0];

        let channelRow = null;
        if (paymentMethod) {
            const chRes = await pool.query("SELECT * FROM payment_channels WHERE id = $1", [paymentMethod]);
            if (chRes.rowCount > 0) {
                channelRow = chRes.rows[0];
            }
        }

        const defaultPrice = appRow.is_free ? 0 : (appRow.discount_price ?? appRow.price);
        const grossAmount = req.body.grossAmount !== undefined && req.body.grossAmount !== ""
            ? Math.max(0, Math.round(Number(req.body.grossAmount) || 0))
            : Number(defaultPrice || 0);
        const gatewayFee = req.body.gatewayFee !== undefined && req.body.gatewayFee !== ""
            ? Math.max(0, Math.round(Number(req.body.gatewayFee) || 0))
            : calculateChannelFee(grossAmount, channelRow);
        const netAmount = Math.max(0, grossAmount - gatewayFee);

        const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        const invoiceNumber = `INV-SOULL-${dateStamp}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const id = crypto.randomUUID();
        const paidAt = status === "paid" ? new Date() : null;

        const inserted = await pool.query(
            `INSERT INTO transactions (
                id, invoice_number, app_id, app_name, category_id, buyer_name, buyer_email,
                buyer_city, payment_method, provider, gross_amount, gateway_fee, net_amount,
                status, notes, verified_by, paid_at
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7,
                $8, $9, 'manual', $10, $11, $12,
                $13, $14, $15, $16
            )
            RETURNING *`,
            [
                id,
                invoiceNumber,
                appRow.id,
                appRow.name,
                appRow.category_id || "",
                buyerName,
                buyerEmail,
                buyerCity,
                paymentMethod || "manual",
                grossAmount,
                gatewayFee,
                netAmount,
                status,
                notes,
                req.user.id,
                paidAt
            ]
        );

        const transaction = mapTransactionRow(inserted.rows[0]);
        await logAdminAudit({
            req,
            action: "transaction_create",
            entityType: "transaction",
            entityId: transaction.invoiceNumber,
            details: { appName: transaction.appName, grossAmount: transaction.grossAmount, status: transaction.status }
        });

        return res.status(201).json({ transaction });
    } catch (err) {
        console.error("[admin/transactions POST] Error:", err.message);
        return res.status(500).json({ error: "Gagal mencatat transaksi." });
    }
});

router.patch("/transactions/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const newStatus = String(req.body.status || "").trim().toLowerCase();
        if (!UUID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID transaksi tidak valid." });
        }
        if (!ALLOWED_TX_STATUSES.has(newStatus)) {
            return res.status(400).json({ error: "Status transaksi tidak valid." });
        }

        const updated = await pool.query(
            `UPDATE transactions
             SET status = $1,
                 verified_by = $2,
                 paid_at = CASE WHEN $1 = 'paid' AND paid_at IS NULL THEN NOW() ELSE paid_at END,
                 notes = CASE WHEN $3 <> '' THEN $3 ELSE notes END,
                 updated_at = NOW()
             WHERE id = $4
             RETURNING *`,
            [newStatus, req.user.id, String(req.body.notes || "").trim().slice(0, 500), id]
        );

        if (updated.rowCount === 0) {
            return res.status(404).json({ error: "Transaksi tidak ditemukan." });
        }

        const transaction = mapTransactionRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "transaction_status_update",
            entityType: "transaction",
            entityId: transaction.invoiceNumber,
            details: { status: newStatus }
        });

        return res.status(200).json({ transaction });
    } catch (err) {
        console.error("[admin/transactions PATCH] Error:", err.message);
        return res.status(500).json({ error: "Gagal memperbarui status transaksi." });
    }
});

router.get("/transactions/export.csv", async (_req, res) => {
    try {
        const [txRes, chRes] = await Promise.all([
            pool.query("SELECT * FROM transactions ORDER BY created_at DESC"),
            pool.query("SELECT id, label FROM payment_channels")
        ]);
        const channelLabels = new Map(chRes.rows.map(c => [c.id, c.label]));
        const headers = [
            "Invoice",
            "Tanggal",
            "Pembeli",
            "Email",
            "Kota",
            "Aplikasi",
            "Metode",
            "Status",
            "Kotor",
            "Fee",
            "Bersih"
        ];
        const lines = [headers.join(",")];
        for (const row of txRes.rows) {
            lines.push(
                [
                    row.invoice_number,
                    new Date(row.created_at).toISOString(),
                    row.buyer_name,
                    row.buyer_email,
                    row.buyer_city,
                    row.app_name,
                    channelLabels.get(row.payment_method) || row.payment_method,
                    row.status,
                    row.gross_amount,
                    row.gateway_fee,
                    row.net_amount
                ]
                    .map(escapeCsvCell)
                    .join(",")
            );
        }

        const filename = `laporan-penjualan-soull-${new Date().toISOString().slice(0, 10)}.csv`;
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.status(200).send(`\uFEFF${lines.join("\n")}`);
    } catch (err) {
        console.error("[admin/transactions/export] Error:", err.message);
        return res.status(500).json({ error: "Gagal mengekspor laporan CSV." });
    }
});

// ============================================================
// USER & ROLE MANAGEMENT + AUDIT LOGS
// ============================================================
router.get("/users", async (_req, res) => {
    try {
        const result = await pool.query(
            `SELECT u.id, u.full_name, u.username, u.email, u.role, u.is_active,
                    u.organization, u.avatar_color, u.last_login_at, u.created_at,
                    COALESCE(s.active_sessions, 0)::int AS active_sessions
             FROM users u
             LEFT JOIN (
                 SELECT user_id, COUNT(*)::int AS active_sessions
                 FROM user_sessions
                 WHERE expires_at > NOW()
                 GROUP BY user_id
             ) s ON s.user_id = u.id
             ORDER BY u.created_at DESC`
        );
        return res.status(200).json({ users: result.rows.map(mapUserRow) });
    } catch (err) {
        console.error("[admin/users GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat daftar pengguna." });
    }
});

router.patch("/users/:id/role", async (req, res) => {
    try {
        const { id } = req.params;
        const newRole = String(req.body.role || "").trim().toLowerCase();
        if (!UUID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID pengguna tidak valid." });
        }
        if (!ALLOWED_ROLES.has(newRole)) {
            return res.status(400).json({ error: "Role harus salah satu dari: member, admin, super_admin." });
        }
        if (id === req.user.id && !isAdminRole(newRole)) {
            return res.status(400).json({ error: "Anda tidak dapat menurunkan role admin milik sendiri." });
        }

        const targetRes = await pool.query("SELECT id, username, role FROM users WHERE id = $1", [id]);
        if (targetRes.rowCount === 0) {
            return res.status(404).json({ error: "Pengguna tidak ditemukan." });
        }

        if (isAdminRole(targetRes.rows[0].role) && !isAdminRole(newRole)) {
            const adminCount = await pool.query(
                "SELECT COUNT(*)::int AS total FROM users WHERE LOWER(role) IN ('admin', 'super_admin') AND is_active = TRUE"
            );
            if (adminCount.rows[0].total <= 1) {
                return res.status(400).json({ error: "Minimal harus ada satu akun admin aktif di sistem." });
            }
        }

        const updated = await pool.query(
            `UPDATE users
             SET role = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, full_name, username, email, role, is_active, organization, avatar_color, last_login_at, created_at,
                 (SELECT COUNT(*)::int FROM user_sessions WHERE user_id = users.id AND expires_at > NOW()) AS active_sessions`,
            [newRole, id]
        );

        const user = mapUserRow(updated.rows[0]);
        await logAdminAudit({
            req,
            action: "user_role_update",
            entityType: "user",
            entityId: id,
            details: { username: user.username, from: targetRes.rows[0].role, to: newRole }
        });

        return res.status(200).json({ user });
    } catch (err) {
        console.error("[admin/users PATCH role] Error:", err.message);
        return res.status(500).json({ error: "Gagal mengubah role pengguna." });
    }
});

router.patch("/users/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const isActive = Boolean(req.body.isActive);
        if (!UUID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID pengguna tidak valid." });
        }
        if (id === req.user.id && !isActive) {
            return res.status(400).json({ error: "Anda tidak dapat menonaktifkan akun sendiri." });
        }

        const targetRes = await pool.query("SELECT id, username, role FROM users WHERE id = $1", [id]);
        if (targetRes.rowCount === 0) {
            return res.status(404).json({ error: "Pengguna tidak ditemukan." });
        }

        if (!isActive && isAdminRole(targetRes.rows[0].role)) {
            const adminCount = await pool.query(
                "SELECT COUNT(*)::int AS total FROM users WHERE LOWER(role) IN ('admin', 'super_admin') AND is_active = TRUE"
            );
            if (adminCount.rows[0].total <= 1) {
                return res.status(400).json({ error: "Minimal harus ada satu akun admin aktif di sistem." });
            }
        }

        const updated = await pool.query(
            `UPDATE users
             SET is_active = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, full_name, username, email, role, is_active, organization, avatar_color, last_login_at, created_at`,
            [isActive, id]
        );

        if (!isActive) {
            await pool.query("DELETE FROM user_sessions WHERE user_id = $1", [id]);
        }

        const user = mapUserRow({ ...updated.rows[0], active_sessions: 0 });
        await logAdminAudit({
            req,
            action: isActive ? "user_activate" : "user_suspend",
            entityType: "user",
            entityId: id,
            details: { username: user.username, isActive }
        });

        return res.status(200).json({ user });
    } catch (err) {
        console.error("[admin/users PATCH status] Error:", err.message);
        return res.status(500).json({ error: "Gagal memperbarui status pengguna." });
    }
});

router.get("/audit-logs", async (_req, res) => {
    try {
        const result = await pool.query("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100");
        return res.status(200).json({ auditLogs: result.rows.map(mapAuditRow) });
    } catch (err) {
        console.error("[admin/audit-logs GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat log audit." });
    }
});

module.exports = router;
