const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { ensureUploadDirs } = require("./utils/storage");

const BUILTIN_CATEGORIES = [
    {
        id: "cat-sync-umkm-app",
        name: "UMKM APP",
        slug: "umkm-app",
        description: "Aplikasi pengelolaan stok dan operasional untuk bisnis UMKM.",
        color: "#136194",
        icon: "Store"
    },
    {
        id: "cat-sync-point-of-sale",
        name: "POINT OF SALE",
        slug: "point-of-sale",
        description: "Aplikasi kasir dan pencatatan transaksi penjualan harian.",
        color: "#34a0d6",
        icon: "ShoppingBag"
    },
    {
        id: "cat-sync-finance-app",
        name: "FINANCE APP",
        slug: "finance-app",
        description: "Aplikasi pencatatan keuangan dengan laporan analitik interaktif.",
        color: "#0d9488",
        icon: "Wallet"
    }
];

const BUILTIN_APPS = [
    {
        id: "soulteam-stock-umkm",
        slug: "stock-umkm",
        display_order: "01",
        name: "Stock UMKM",
        tagline: "Sistem pengelolaan stok barang untuk bisnis UMKM dengan dashboard lengkap agar pemantauan persediaan lebih praktis.",
        description: "Sistem pengelolaan stok barang untuk bisnis UMKM dengan dashboard agar pemantauan persediaan menjadi lebih praktis.",
        features: [
            "Mengelola stok barang untuk kebutuhan operasional UMKM.",
            "Memantau persediaan melalui dashboard aplikasi.",
            "Membantu pengecekan stok barang menjadi lebih mudah."
        ],
        changelog: "Rilis katalog awal SOULL Team.",
        developer: "SOULL Team",
        version: "1.0.0",
        platform: "Android",
        category_id: "cat-sync-umkm-app",
        price: 13000,
        discount_price: null,
        price_tbd: false,
        is_free: false,
        license_type: "one_time",
        status: "published",
        icon_url: "/pages/apk/stok-umkm/assets/app-logo-cropped.jpg",
        screenshots: ["/assets/project_umkm.png", "/pages/apk/stok-umkm/assets/app-preview.png"],
        tags: ["stok", "persediaan", "umkm"],
        detail_url: "/pages/apk/stok-umkm/index.html"
    },
    {
        id: "soulteam-pos-kasir",
        slug: "pos-kasir",
        display_order: "02",
        name: "POS Kasir",
        tagline: "Aplikasi kasir untuk membantu manajemen penjualan dan pencatatan transaksi harian.",
        description: "Aplikasi kasir untuk membantu manajemen penjualan dan pencatatan transaksi harian.",
        features: [
            "Mendukung aktivitas kasir dalam proses penjualan.",
            "Membantu pengelolaan penjualan harian.",
            "Mencatat transaksi harian dalam aplikasi."
        ],
        changelog: "Rilis katalog awal SOULL Team.",
        developer: "SOULL Team",
        version: "1.0.0",
        platform: "Android",
        category_id: "cat-sync-point-of-sale",
        price: 0,
        discount_price: null,
        price_tbd: true,
        is_free: false,
        license_type: "one_time",
        status: "published",
        icon_url: "/pages/apk/pos-kasir/assets/app-logo-cropped.jpg",
        screenshots: ["/assets/project_kasir_pos.png", "/pages/apk/pos-kasir/assets/app-preview.png"],
        tags: ["kasir", "penjualan", "transaksi"],
        detail_url: "/pages/apk/pos-kasir/index.html"
    },
    {
        id: "soulteam-financial-app",
        slug: "financial-app",
        display_order: "03",
        name: "Financial App",
        tagline: "Aplikasi pencatatan keuangan dengan laporan analitik interaktif untuk membantu memahami kondisi finansial.",
        description: "Aplikasi pencatatan keuangan dengan laporan analitik interaktif untuk membantu memahami kondisi finansial.",
        features: [
            "Mencatat informasi keuangan dalam aplikasi.",
            "Melihat laporan analitik secara interaktif.",
            "Membantu memahami kondisi finansial."
        ],
        changelog: "Rilis katalog awal SOULL Team.",
        developer: "SOULL Team",
        version: "1.0.0",
        platform: "Android",
        category_id: "cat-sync-finance-app",
        price: 0,
        discount_price: null,
        price_tbd: true,
        is_free: false,
        license_type: "one_time",
        status: "published",
        icon_url: "/pages/apk/financial-app/assets/app-logo-cropped.jpg",
        screenshots: ["/assets/project_financial.png", "/pages/apk/financial-app/assets/app-preview-public.png"],
        tags: ["keuangan", "analitik", "laporan"],
        detail_url: "/pages/apk/financial-app/index.html"
    }
];

async function syncBuiltinCatalog(pool, { onlyIfEmpty = false } = {}) {
    if (onlyIfEmpty) {
        const countRes = await pool.query("SELECT COUNT(*)::int AS total FROM app_products");
        if (countRes.rows[0].total > 0) {
            return { seeded: false, insertedApps: 0, insertedCategories: 0 };
        }
    }

    let insertedCategories = 0;
    for (const cat of BUILTIN_CATEGORIES) {
        const res = await pool.query(
            `INSERT INTO app_categories (id, name, slug, description, color, icon)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (slug) DO NOTHING`,
            [cat.id, cat.name, cat.slug, cat.description, cat.color, cat.icon]
        );
        insertedCategories += res.rowCount;
    }

    // Resolve actual category ids by slug in case admin already created matching slugs
    const catRows = await pool.query("SELECT id, slug FROM app_categories");
    const slugToCatId = new Map(catRows.rows.map(row => [row.slug, row.id]));

    let insertedApps = 0;
    for (const app of BUILTIN_APPS) {
        const catSlug = BUILTIN_CATEGORIES.find(c => c.id === app.category_id)?.slug;
        const resolvedCategoryId = (catSlug && slugToCatId.get(catSlug)) || app.category_id;

        const res = await pool.query(
            `INSERT INTO app_products (
                id, slug, display_order, name, tagline, description, features, changelog,
                developer, version, platform, category_id, price, discount_price, price_tbd,
                is_free, license_type, status, icon_url, screenshots, tags, detail_url
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7::jsonb, $8,
                $9, $10, $11, $12, $13, $14, $15,
                $16, $17, $18, $19, $20::jsonb, $21::jsonb, $22
            )
            ON CONFLICT (slug) DO NOTHING`,
            [
                app.id,
                app.slug,
                app.display_order,
                app.name,
                app.tagline,
                app.description,
                JSON.stringify(app.features),
                app.changelog,
                app.developer,
                app.version,
                app.platform,
                resolvedCategoryId,
                app.price,
                app.discount_price,
                app.price_tbd,
                app.is_free,
                app.license_type,
                app.status,
                app.icon_url,
                JSON.stringify(app.screenshots),
                JSON.stringify(app.tags),
                app.detail_url
            ]
        );
        insertedApps += res.rowCount;
    }

    return { seeded: true, insertedApps, insertedCategories };
}

async function ensureBootstrapAdmin(pool) {
    const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const username = String(process.env.ADMIN_USERNAME || "admin").trim();
    const password = String(process.env.ADMIN_PASSWORD || "");
    const fullName = String(process.env.ADMIN_FULL_NAME || "Admin SOULL Team").trim();

    if (!email) {
        return;
    }

    const existing = await pool.query(
        "SELECT id, username, role, is_active FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
        [email]
    );

    if (existing.rowCount > 0) {
        const user = existing.rows[0];
        if (!["admin", "super_admin"].includes(String(user.role || "").toLowerCase()) || !user.is_active) {
            await pool.query(
                "UPDATE users SET role = 'super_admin', is_active = TRUE, updated_at = NOW() WHERE id = $1",
                [user.id]
            );
            console.log(`[bootstrap] Promoted existing user @${user.username} (${email}) to super_admin.`);
        }
        return;
    }

    if (password.length < 8) {
        console.warn("[bootstrap] ADMIN_EMAIL is set but ADMIN_PASSWORD is missing or < 8 chars; skipping admin creation.");
        return;
    }

    const usernameCheck = await pool.query(
        "SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1",
        [username]
    );
    const finalUsername = usernameCheck.rowCount > 0
        ? `admin_${crypto.randomBytes(2).toString("hex")}`
        : username;

    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
        `INSERT INTO users (id, full_name, username, email, password_hash, role, is_active, avatar_color)
         VALUES ($1, $2, $3, $4, $5, 'super_admin', TRUE, '#136194')`,
        [crypto.randomUUID(), fullName, finalUsername, email, passwordHash]
    );
    console.log(`[bootstrap] Created initial super_admin account @${finalUsername} (${email}).`);
}

async function runBootstrap(pool) {
    ensureUploadDirs();
    try {
        await ensureBootstrapAdmin(pool);
    } catch (err) {
        console.error("[bootstrap] Admin bootstrap error:", err.message);
    }

    if (process.env.AUTO_SEED_CATALOG !== "false") {
        try {
            const result = await syncBuiltinCatalog(pool, { onlyIfEmpty: true });
            if (result.insertedApps > 0 || result.insertedCategories > 0) {
                console.log(
                    `[bootstrap] Seeded initial SOULL catalog (${result.insertedCategories} categories, ${result.insertedApps} apps).`
                );
            }
        } catch (err) {
            console.error("[bootstrap] Initial catalog seed error:", err.message);
        }
    }
}

module.exports = {
    BUILTIN_CATEGORIES,
    BUILTIN_APPS,
    syncBuiltinCatalog,
    ensureBootstrapAdmin,
    runBootstrap
};
