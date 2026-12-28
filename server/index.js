require("dotenv").config();

const fs = require("fs");
const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const { pool, initDatabase, isSchemaReady } = require("./db");
const { attachSession } = require("./middleware/auth");
const { securityHeaders, csrfOriginGuard } = require("./middleware/security");
const { ensureUploadDirs, resolveSafeMediaPath } = require("./utils/storage");
const authRoutes = require("./routes/auth");
const accountRoutes = require("./routes/account");
const adminRoutes = require("./routes/admin");
const storeRoutes = require("./routes/store");

const app = express();
const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const ROOT_DIR = path.join(__dirname, "..");
const ADMIN_DIST_DIR = path.join(ROOT_DIR, "admin", "dist");
const ADMIN_INDEX_HTML = path.join(ADMIN_DIST_DIR, "index.html");

ensureUploadDirs();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(securityHeaders);
app.use(cookieParser());
app.use(attachSession);

// Health endpoint (before CSRF guard / body parsing)
app.get("/api/health", async (_req, res) => {
    try {
        await pool.query("SELECT 1");
        return res.status(200).json({
            status: "ok",
            database: "connected",
            schemaReady: isSchemaReady(),
            adminUiBuilt: fs.existsSync(ADMIN_INDEX_HTML),
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        return res.status(503).json({
            status: "degraded",
            database: "disconnected",
            error: err.message
        });
    }
});

// CSRF same-origin protection for all state-changing API requests
app.use("/api", csrfOriginGuard);

// Body parsers with route-appropriate size limits (raw stream uploads bypass JSON parser)
app.use("/api/admin", express.json({ limit: "15mb" }));
app.use("/api/auth", express.json({ limit: "1mb" }));
app.use("/api/account", express.json({ limit: "1mb" }));
app.use("/api/store", express.json({ limit: "1mb" }));

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/store", storeRoutes);

// Safe public media serving (icons & screenshots uploaded by admins)
app.get("/uploads/media/:filename", (req, res) => {
    const filePath = resolveSafeMediaPath(req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).send("Not Found");
    }
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.sendFile(filePath);
});

// Clean pretty URLs for main portfolio site
app.get("/login", (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, "pages", "auth", "login.html"));
});

app.get("/register", (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, "pages", "auth", "register.html"));
});

app.get("/account", (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, "pages", "account", "index.html"));
});

app.get("/projects", (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, "pages", "projects", "index.html"));
});

// Admin Panel SPA served at /admin (compiled Vite bundle in admin/dist)
app.use(
    "/admin",
    express.static(ADMIN_DIST_DIR, {
        index: false,
        setHeaders(res, filePath) {
            if (/\.(html)$/i.test(filePath)) {
                res.setHeader("Cache-Control", "no-cache");
            } else if (/\/assets\//.test(filePath.replace(/\\/g, "/"))) {
                res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            }
        }
    })
);

app.get(["/admin", "/admin/*"], (_req, res) => {
    if (!fs.existsSync(ADMIN_INDEX_HTML)) {
        return res.status(503).send(
            "<!doctype html><html lang='id'><head><meta charset='utf-8'><title>Admin UI Belum Dibangun</title></head>"
            + "<body style='font-family:system-ui,sans-serif;padding:40px;max-width:640px;margin:auto;color:#0f172a'>"
            + "<h1>Admin UI belum di-build</h1>"
            + "<p>Jalankan <code>npm run build</code> (atau <code>docker compose up -d --build</code>) untuk membangun bundle React Admin Panel di <code>admin/dist</code>.</p>"
            + "<p><a href='/'>Kembali ke beranda SOULL TEAM</a></p>"
            + "</body></html>"
        );
    }
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(ADMIN_INDEX_HTML);
});

// Block direct access to internal source, configs, and raw storage directories
const BLOCKED_PREFIXES = [
    "/server",
    "/db",
    "/storage",
    "/admin/src",
    "/admin/node_modules",
    "/admin/package.json",
    "/admin/package-lock.json",
    "/admin/tsconfig.json",
    "/admin/tsconfig.app.json",
    "/admin/tsconfig.node.json",
    "/admin/vite.config.ts",
    "/.git",
    "/.env",
    "/node_modules",
    "/package.json",
    "/package-lock.json",
    "/Dockerfile",
    "/docker-compose.yml",
    "/docker-compose.standalone.yml",
    "/.dockerignore",
    "/DOCKER.md",
    "/.gitignore"
];

app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    const isBlocked = BLOCKED_PREFIXES.some(prefix => {
        const lowerPrefix = prefix.toLowerCase();
        return reqPath === lowerPrefix || reqPath.startsWith(`${lowerPrefix}/`);
    });

    if (isBlocked) {
        return res.status(404).send("Not Found");
    }
    return next();
});

app.use(express.static(ROOT_DIR, {
    extensions: ["html"],
    setHeaders(res, filePath) {
        if (/\.(html|css|js)$/i.test(filePath)) {
            res.setHeader("Cache-Control", "no-cache");
        }
    }
}));

app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Endpoint tidak ditemukan." });
    }
    return res.status(404).sendFile(path.join(ROOT_DIR, "index.html"));
});

app.use((err, req, res, _next) => {
    if (err && err.type === "entity.too.large") {
        return res.status(413).json({ error: "Ukuran payload terlalu besar." });
    }
    if (err && err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Format JSON permintaan tidak valid." });
    }
    console.error(`[server] Unhandled error on ${req.method} ${req.path}:`, err.message);
    return res.status(500).json({ error: "Terjadi kesalahan internal pada server." });
});

const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[server] SOULL TEAM (Web + Admin) running at http://0.0.0.0:${PORT}`);
    initDatabase();
});

function shutdown(signal) {
    console.log(`[server] Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
        pool.end().finally(() => process.exit(0));
    });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
