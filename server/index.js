require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const { pool, initDatabase, isSchemaReady } = require("./db");
const { attachSession } = require("./middleware/auth");
const authRoutes = require("./routes/auth");
const accountRoutes = require("./routes/account");

const app = express();
const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const ROOT_DIR = path.join(__dirname, "..");

app.set("trust proxy", 1);

app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
});

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(attachSession);

app.get("/api/health", async (_req, res) => {
    try {
        await pool.query("SELECT 1");
        return res.status(200).json({
            status: "ok",
            database: "connected",
            schemaReady: isSchemaReady(),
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

app.use("/api/auth", authRoutes);
app.use("/api/account", accountRoutes);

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

const BLOCKED_PREFIXES = [
    "/server",
    "/db",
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

app.use((err, _req, res, _next) => {
    console.error("[server] Unhandled error:", err.message);
    res.status(500).json({ error: "Terjadi kesalahan internal pada server." });
});

const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[server] SOULL TEAM running at http://0.0.0.0:${PORT}`);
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
