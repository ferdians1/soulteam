const crypto = require("crypto");
const { pool } = require("../db");

const COOKIE_NAME = "soulteam_session";
const DEFAULT_SESSION_MS = 24 * 60 * 60 * 1000;
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function getAdminRoles() {
    const raw = String(process.env.ADMIN_ROLES || "admin,super_admin");
    return raw
        .split(",")
        .map(role => role.trim().toLowerCase())
        .filter(Boolean);
}

function isAdminRole(role) {
    if (!role || typeof role !== "string") {
        return false;
    }
    return getAdminRoles().includes(role.trim().toLowerCase());
}

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

function generateSessionToken() {
    return crypto.randomBytes(32).toString("hex");
}

function getCookieOptions(maxAgeMs) {
    const isSecure = process.env.COOKIE_SECURE === "true";
    const options = {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecure,
        path: "/"
    };

    if (typeof maxAgeMs === "number") {
        options.maxAge = maxAgeMs;
    }

    return options;
}

function getClientIp(req) {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || "";
    return String(ip).replace(/^::ffff:/, "").slice(0, 64);
}

function sanitizeUser(row) {
    if (!row) {
        return null;
    }

    return {
        id: row.id,
        full_name: row.full_name,
        username: row.username,
        email: row.email,
        role: row.role,
        is_active: row.is_active !== false,
        bio: row.bio || "",
        phone: row.phone || "",
        organization: row.organization || "",
        website: row.website || "",
        avatar_url: row.avatar_url || "",
        avatar_color: row.avatar_color || "#17baff",
        last_login_at: row.last_login_at,
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}

async function createSession({ userId, req, remember = false }) {
    const sessionId = crypto.randomUUID();
    const token = generateSessionToken();
    const tokenHash = hashToken(token);
    const ttlMs = remember ? REMEMBER_SESSION_MS : DEFAULT_SESSION_MS;
    const expiresAt = new Date(Date.now() + ttlMs);
    const ipAddress = getClientIp(req);
    const userAgent = String(req.get("user-agent") || "").slice(0, 500);

    await pool.query(
        `INSERT INTO user_sessions (id, user_id, token_hash, ip_address, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [sessionId, userId, tokenHash, ipAddress, userAgent, expiresAt]
    );

    return {
        sessionId,
        token,
        ttlMs,
        expiresAt
    };
}

async function logActivity({ userId, action, description, req }) {
    try {
        await pool.query(
            `INSERT INTO activity_logs (id, user_id, action, description, ip_address)
             VALUES ($1, $2, $3, $4, $5)`,
            [crypto.randomUUID(), userId, action, description, getClientIp(req)]
        );
    } catch (err) {
        console.error("[activity] Failed to write log:", err.message);
    }
}

async function logAdminAudit({ req, action, entityType, entityId = "", details = {} }) {
    try {
        await pool.query(
            `INSERT INTO admin_audit_logs (id, admin_id, admin_username, action, entity_type, entity_id, details, ip_address)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
            [
                crypto.randomUUID(),
                req.user ? req.user.id : null,
                req.user ? req.user.username : "system",
                String(action).slice(0, 80),
                String(entityType).slice(0, 60),
                String(entityId).slice(0, 120),
                JSON.stringify(details || {}),
                getClientIp(req)
            ]
        );
    } catch (err) {
        console.error("[audit] Failed to write admin audit log:", err.message);
    }
}

async function attachSession(req, _res, next) {
    req.user = null;
    req.sessionId = null;

    const rawToken = req.cookies && req.cookies[COOKIE_NAME];
    if (!rawToken || typeof rawToken !== "string") {
        return next();
    }

    try {
        const tokenHash = hashToken(rawToken);
        const result = await pool.query(
            `SELECT
                s.id AS session_id,
                s.last_seen_at,
                u.id,
                u.full_name,
                u.username,
                u.email,
                u.role,
                u.is_active,
                u.bio,
                u.phone,
                u.organization,
                u.website,
                u.avatar_url,
                u.avatar_color,
                u.last_login_at,
                u.created_at,
                u.updated_at
             FROM user_sessions s
             INNER JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.is_active = TRUE
             LIMIT 1`,
            [tokenHash]
        );

        if (result.rowCount === 0) {
            return next();
        }

        const row = result.rows[0];
        req.user = sanitizeUser(row);
        req.sessionId = row.session_id;

        const lastSeen = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
        if (Date.now() - lastSeen > 60 * 1000) {
            pool.query(
                "UPDATE user_sessions SET last_seen_at = NOW() WHERE id = $1",
                [row.session_id]
            ).catch(() => {});
        }
    } catch (err) {
        console.error("[auth] Session lookup failed:", err.message);
    }

    return next();
}

function requireAuth(req, res, next) {
    if (!req.user || !req.sessionId) {
        return res.status(401).json({
            error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali."
        });
    }
    return next();
}

function requireAdmin(req, res, next) {
    if (!req.user || !req.sessionId) {
        return res.status(401).json({
            error: "Autentikasi admin diperlukan. Silakan masuk melalui akun admin SOULL."
        });
    }
    if (!isAdminRole(req.user.role)) {
        return res.status(403).json({
            error: `Akses ditolak. Akun @${req.user.username} memiliki role "${req.user.role}", bukan admin.`
        });
    }
    return next();
}

function rateLimit({ windowMs = 15 * 60 * 1000, max = 20, message, keyPrefix = "" } = {}) {
    const store = new Map();

    const cleanup = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of store.entries()) {
            if (entry.resetAt <= now) {
                store.delete(key);
            }
        }
    }, Math.max(60 * 1000, windowMs));

    if (typeof cleanup.unref === "function") {
        cleanup.unref();
    }

    return (req, res, next) => {
        const key = `${keyPrefix}:${req.path}:${getClientIp(req)}`;
        const now = Date.now();
        let entry = store.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 1, resetAt: now + windowMs };
            store.set(key, entry);
            return next();
        }

        entry.count += 1;
        if (entry.count > max) {
            const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
            res.setHeader("Retry-After", String(retryAfterSec));
            return res.status(429).json({
                error: message || "Terlalu banyak percobaan. Silakan coba beberapa saat lagi."
            });
        }

        return next();
    };
}

module.exports = {
    COOKIE_NAME,
    getAdminRoles,
    isAdminRole,
    hashToken,
    getCookieOptions,
    getClientIp,
    sanitizeUser,
    createSession,
    logActivity,
    logAdminAudit,
    attachSession,
    requireAuth,
    requireAdmin,
    rateLimit
};
