const crypto = require("crypto");
const fs = require("fs");
const express = require("express");
const { pool } = require("../db");
const { rateLimit } = require("../middleware/auth");
const { resolveSafePackagePath } = require("../utils/storage");

const router = express.Router();

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{2,80}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const orderLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    keyPrefix: "store-order",
    message: "Terlalu banyak permintaan pemesanan. Silakan coba beberapa menit lagi."
});

const viewLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 120,
    keyPrefix: "store-view"
});

function calculateChannelFee(amount, channel) {
    if (!channel || amount <= 0) return 0;
    const feeVal = Number(channel.fee_value || 0);
    if (channel.fee_type === "percent") {
        return Math.round((amount * feeVal) / 100);
    }
    return Math.round(feeVal);
}

/**
 * Public catalog endpoint consumed by /projects and app detail pages.
 */
router.get("/apps", async (_req, res) => {
    try {
        const [appsRes, channelsRes] = await Promise.all([
            pool.query(
                `SELECT p.id, p.slug, p.display_order, p.name, p.tagline, p.description,
                        p.features, p.developer, p.version, p.platform, p.category_id,
                        p.price, p.discount_price, p.price_tbd, p.is_free, p.license_type,
                        p.icon_url, p.screenshots, p.tags, p.enabled_payment_methods,
                        p.detail_url, (p.file_stored_name IS NOT NULL) AS has_package,
                        c.name AS category_name, c.color AS category_color
                 FROM app_products p
                 LEFT JOIN app_categories c ON c.id = p.category_id
                 WHERE p.status = 'published'
                 ORDER BY p.display_order ASC, p.created_at ASC`
            ),
            pool.query(
                `SELECT id, label, short_label, kind, institution_name, account_holder,
                        account_number, instructions, group_name, fee_type, fee_value, color
                 FROM payment_channels
                 WHERE enabled = TRUE
                 ORDER BY sort_order ASC, created_at ASC`
            )
        ]);

        const activeChannelMap = new Map(
            channelsRes.rows.map(row => [
                row.id,
                {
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
                    color: row.color || "#136194"
                }
            ])
        );

        const apps = appsRes.rows.map(row => {
            const enabledIds = Array.isArray(row.enabled_payment_methods) ? row.enabled_payment_methods : [];
            const paymentChannels = enabledIds
                .map(id => activeChannelMap.get(id))
                .filter(Boolean);

            const effectivePrice = row.price_tbd || row.is_free
                ? 0
                : Number(row.discount_price ?? row.price ?? 0);

            return {
                id: row.id,
                slug: row.slug,
                displayOrder: row.display_order || "01",
                name: row.name,
                tagline: row.tagline || "",
                description: row.description || "",
                features: Array.isArray(row.features) ? row.features : [],
                developer: row.developer || "SOULL Team",
                version: row.version || "1.0.0",
                platform: row.platform || "Web / SaaS",
                categoryId: row.category_id || "",
                categoryName: row.category_name || row.platform || "SOULL APP",
                categoryColor: row.category_color || "#136194",
                price: Number(row.price || 0),
                discountPrice: row.discount_price !== null && row.discount_price !== undefined ? Number(row.discount_price) : null,
                effectivePrice,
                priceTbd: Boolean(row.price_tbd),
                isFree: Boolean(row.is_free),
                licenseType: row.license_type || "one_time",
                iconUrl: row.icon_url || "",
                screenshots: Array.isArray(row.screenshots) ? row.screenshots : [],
                tags: Array.isArray(row.tags) ? row.tags : [],
                detailUrl: row.detail_url || "",
                hasPackage: Boolean(row.has_package),
                canPurchase: Boolean(row.is_free) || (!row.price_tbd && effectivePrice > 0 && paymentChannels.length > 0),
                paymentChannels
            };
        });

        return res.status(200).json({ apps });
    } catch (err) {
        console.error("[store/apps GET] Error:", err.message);
        return res.status(500).json({ error: "Gagal memuat katalog produk." });
    }
});

/**
 * Tracks product view impressions for real admin funnel analytics.
 */
router.post("/apps/:id/view", viewLimiter, async (req, res) => {
    try {
        const { id } = req.params;
        if (!SAFE_ID_PATTERN.test(id)) {
            return res.status(400).json({ error: "ID aplikasi tidak valid." });
        }

        await pool.query(
            "UPDATE app_products SET views_count = views_count + 1 WHERE id = $1 AND status = 'published'",
            [id]
        );
        return res.status(204).send();
    } catch (err) {
        console.error("[store/apps/view] Error:", err.message);
        return res.status(500).json({ error: "Gagal mencatat kunjungan." });
    }
});

/**
 * Creates a real server-verified checkout order (pending manual verification, or
 * immediately paid if the app is free). Prices are always computed server-side.
 */
router.post("/orders", orderLimiter, async (req, res) => {
    try {
        const appId = String(req.body.appId || "").trim();
        const buyerName = String(req.body.buyerName || (req.user && req.user.full_name) || "").trim().slice(0, 120);
        const buyerEmail = String(req.body.buyerEmail || (req.user && req.user.email) || "").trim().toLowerCase().slice(0, 255);
        const buyerCity = String(req.body.buyerCity || "").trim().slice(0, 100);
        const paymentMethod = String(req.body.paymentMethod || "").trim().slice(0, 80);
        const notes = String(req.body.notes || "").trim().slice(0, 400);

        if (!SAFE_ID_PATTERN.test(appId)) {
            return res.status(400).json({ error: "Aplikasi tidak valid." });
        }
        if (buyerName.length < 2) {
            return res.status(400).json({ error: "Nama lengkap pembeli wajib diisi." });
        }
        if (!EMAIL_PATTERN.test(buyerEmail)) {
            return res.status(400).json({ error: "Format email pembeli tidak valid." });
        }

        const appRes = await pool.query(
            "SELECT * FROM app_products WHERE id = $1 AND status = 'published' LIMIT 1",
            [appId]
        );
        if (appRes.rowCount === 0) {
            return res.status(404).json({ error: "Aplikasi tidak ditemukan atau belum dipublikasikan." });
        }

        const app = appRes.rows[0];
        if (app.price_tbd) {
            return res.status(400).json({ error: "Harga aplikasi ini belum dirilis untuk pembelian." });
        }

        const isFree = Boolean(app.is_free);
        const grossAmount = isFree ? 0 : Number(app.discount_price ?? app.price ?? 0);
        let channel = null;

        if (!isFree) {
            const allowedIds = Array.isArray(app.enabled_payment_methods) ? app.enabled_payment_methods : [];
            if (!paymentMethod || !allowedIds.includes(paymentMethod)) {
                return res.status(400).json({ error: "Pilih metode pembayaran yang tersedia untuk aplikasi ini." });
            }

            const chRes = await pool.query(
                "SELECT * FROM payment_channels WHERE id = $1 AND enabled = TRUE LIMIT 1",
                [paymentMethod]
            );
            if (chRes.rowCount === 0) {
                return res.status(400).json({ error: "Metode pembayaran sedang tidak aktif." });
            }
            channel = chRes.rows[0];
        }

        const gatewayFee = isFree ? 0 : calculateChannelFee(grossAmount, channel);
        const netAmount = Math.max(0, grossAmount - gatewayFee);
        const status = isFree ? "paid" : "pending";
        const paidAt = isFree ? new Date() : null;

        const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        const invoiceNumber = `INV-SOULL-${dateStamp}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const id = crypto.randomUUID();

        await pool.query(
            `INSERT INTO transactions (
                id, invoice_number, user_id, app_id, app_name, category_id,
                buyer_name, buyer_email, buyer_city, payment_method, provider,
                gross_amount, gateway_fee, net_amount, status, notes, paid_at
            ) VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, 'manual',
                $11, $12, $13, $14, $15, $16
            )`,
            [
                id,
                invoiceNumber,
                req.user ? req.user.id : null,
                app.id,
                app.name,
                app.category_id || "",
                buyerName,
                buyerEmail,
                buyerCity,
                isFree ? "free" : channel.id,
                grossAmount,
                gatewayFee,
                netAmount,
                status,
                notes,
                paidAt
            ]
        );

        return res.status(201).json({
            order: {
                id,
                invoiceNumber,
                appId: app.id,
                appName: app.name,
                grossAmount,
                gatewayFee,
                netAmount,
                status,
                canDownload: isFree && Boolean(app.file_stored_name),
                paymentChannel: channel
                    ? {
                        label: channel.label,
                        shortLabel: channel.short_label,
                        accountHolder: channel.account_holder,
                        accountNumber: channel.account_number,
                        instructions: channel.instructions || ""
                    }
                    : null
            }
        });
    } catch (err) {
        console.error("[store/orders POST] Error:", err.message);
        return res.status(500).json({ error: "Gagal membuat pesanan. Silakan coba lagi." });
    }
});

/**
 * Authenticated / verified download endpoint for paid orders.
 */
router.get("/orders/:invoiceNumber/download", async (req, res) => {
    try {
        const invoiceNumber = String(req.params.invoiceNumber || "").trim();
        const emailQuery = String(req.query.email || (req.user && req.user.email) || "").trim().toLowerCase();

        if (!/^INV-SOULL-\d{8}-[A-F0-9]{4}$/i.test(invoiceNumber)) {
            return res.status(400).json({ error: "Nomor invoice tidak valid." });
        }

        const result = await pool.query(
            `SELECT t.id, t.status, t.buyer_email, t.user_id,
                    p.id AS product_id, p.file_name, p.file_stored_name, p.file_mime_type
             FROM transactions t
             INNER JOIN app_products p ON p.id = t.app_id
             WHERE UPPER(t.invoice_number) = UPPER($1)
             LIMIT 1`,
            [invoiceNumber]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Invoice tidak ditemukan." });
        }

        const row = result.rows[0];
        const isOwner = (req.user && row.user_id && req.user.id === row.user_id)
            || (emailQuery && row.buyer_email.toLowerCase() === emailQuery);

        if (!isOwner) {
            return res.status(403).json({ error: "Email tidak cocok dengan pemilik invoice ini." });
        }

        if (row.status !== "paid") {
            return res.status(403).json({
                error: "Pembayaran untuk invoice ini belum diverifikasi lunas oleh admin SOULL."
            });
        }

        if (!row.file_stored_name) {
            return res.status(404).json({ error: "File paket aplikasi belum tersedia di server." });
        }

        const filePath = resolveSafePackagePath(row.file_stored_name);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: "File paket tidak ditemukan di server." });
        }

        await pool.query(
            "UPDATE app_products SET downloads_count = downloads_count + 1 WHERE id = $1",
            [row.product_id]
        ).catch(() => {});

        res.setHeader("Content-Type", row.file_mime_type || "application/octet-stream");
        return res.download(filePath, row.file_name || "package.zip");
    } catch (err) {
        console.error("[store/orders/download] Error:", err.message);
        return res.status(500).json({ error: "Gagal mengunduh file aplikasi." });
    }
});

module.exports = router;
