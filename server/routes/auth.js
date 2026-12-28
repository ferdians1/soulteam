const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { pool } = require("../db");
const {
    COOKIE_NAME,
    isAdminRole,
    hashToken,
    getCookieOptions,
    sanitizeUser,
    createSession,
    logActivity,
    rateLimit
} = require("../middleware/auth");

const router = express.Router();

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const AVATAR_COLORS = ["#17baff", "#39bfff", "#0ea5e9", "#6366f1", "#14b8a6", "#f59e0b"];

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    keyPrefix: "auth",
    message: "Terlalu banyak percobaan autentikasi. Silakan tunggu beberapa menit."
});

router.post("/register", authLimiter, async (req, res) => {
    try {
        const fullName = String(req.body.full_name || "").trim();
        const username = String(req.body.username || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");
        const confirmPassword = String(req.body.confirm_password || "");

        const errors = {};

        if (fullName.length < 2 || fullName.length > 120) {
            errors.full_name = "Nama lengkap harus antara 2 sampai 120 karakter.";
        }
        if (!USERNAME_PATTERN.test(username)) {
            errors.username = "Username 3-30 karakter (huruf, angka, titik, garis bawah, atau strip).";
        }
        if (!EMAIL_PATTERN.test(email) || email.length > 255) {
            errors.email = "Format email tidak valid.";
        }
        if (password.length < 8) {
            errors.password = "Kata sandi minimal 8 karakter.";
        } else if (password.length > 128) {
            errors.password = "Kata sandi maksimal 128 karakter.";
        }
        if (password !== confirmPassword) {
            errors.confirm_password = "Konfirmasi kata sandi tidak cocok.";
        }

        if (Object.keys(errors).length > 0) {
            return res.status(400).json({
                error: "Periksa kembali data pendaftaran Anda.",
                fields: errors
            });
        }

        const existing = await pool.query(
            "SELECT email, username FROM users WHERE LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($2)",
            [email, username]
        );

        if (existing.rowCount > 0) {
            const fieldErrors = {};
            for (const row of existing.rows) {
                if (row.email.toLowerCase() === email) {
                    fieldErrors.email = "Email sudah terdaftar. Silakan gunakan email lain atau masuk.";
                }
                if (row.username.toLowerCase() === username.toLowerCase()) {
                    fieldErrors.username = "Username sudah digunakan. Silakan pilih yang lain.";
                }
            }
            return res.status(409).json({
                error: Object.values(fieldErrors)[0] || "Akun sudah terdaftar.",
                fields: fieldErrors
            });
        }

        const userId = crypto.randomUUID();
        const passwordHash = await bcrypt.hash(password, 12);
        const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

        const insertResult = await pool.query(
            `INSERT INTO users (id, full_name, username, email, password_hash, avatar_color, last_login_at)
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             RETURNING id, full_name, username, email, role, is_active, bio, phone, organization, website, avatar_url, avatar_color, last_login_at, created_at, updated_at`,
            [userId, fullName, username, email, passwordHash, avatarColor]
        );

        const user = sanitizeUser(insertResult.rows[0]);
        const session = await createSession({ userId: user.id, req, remember: false });

        await logActivity({
            userId: user.id,
            action: "register",
            description: "Akun baru berhasil dibuat.",
            req
        });

        res.cookie(COOKIE_NAME, session.token, getCookieOptions(session.ttlMs));
        return res.status(201).json({
            message: "Pendaftaran berhasil. Selamat datang di SOULL TEAM!",
            user,
            is_admin: isAdminRole(user.role)
        });
    } catch (err) {
        if (err && err.code === "23505") {
            return res.status(409).json({
                error: "Email atau username sudah terdaftar."
            });
        }
        console.error("[auth/register] Error:", err.message);
        return res.status(500).json({
            error: "Terjadi kesalahan server saat membuat akun."
        });
    }
});

router.post("/login", authLimiter, async (req, res) => {
    try {
        const identifier = String(req.body.identifier || "").trim();
        const password = String(req.body.password || "");
        const remember = Boolean(req.body.remember);

        if (!identifier || !password) {
            return res.status(400).json({
                error: "Email/username dan kata sandi wajib diisi."
            });
        }

        const result = await pool.query(
            `SELECT id, full_name, username, email, password_hash, role, is_active, bio, phone, organization, website, avatar_url, avatar_color, last_login_at, created_at, updated_at
             FROM users
             WHERE LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($1)
             LIMIT 1`,
            [identifier]
        );

        if (result.rowCount === 0) {
            return res.status(401).json({
                error: "Email/username atau kata sandi salah."
            });
        }

        const row = result.rows[0];
        if (row.is_active === false) {
            return res.status(403).json({
                error: "Akun Anda sedang dinonaktifkan oleh administrator."
            });
        }

        const isMatch = await bcrypt.compare(password, row.password_hash);
        if (!isMatch) {
            return res.status(401).json({
                error: "Email/username atau kata sandi salah."
            });
        }

        const updated = await pool.query(
            "UPDATE users SET last_login_at = NOW(), updated_at = updated_at WHERE id = $1 RETURNING last_login_at",
            [row.id]
        );
        row.last_login_at = updated.rows[0].last_login_at;

        const session = await createSession({ userId: row.id, req, remember });

        await logActivity({
            userId: row.id,
            action: "login",
            description: remember ? "Masuk ke akun (ingat saya 30 hari)." : "Masuk ke akun.",
            req
        });

        const user = sanitizeUser(row);
        res.cookie(COOKIE_NAME, session.token, getCookieOptions(session.ttlMs));
        return res.status(200).json({
            message: "Berhasil masuk.",
            user,
            is_admin: isAdminRole(user.role)
        });
    } catch (err) {
        console.error("[auth/login] Error:", err.message);
        return res.status(500).json({
            error: "Terjadi kesalahan server saat masuk."
        });
    }
});

router.post("/logout", async (req, res) => {
    try {
        const rawToken = req.cookies && req.cookies[COOKIE_NAME];
        if (rawToken && typeof rawToken === "string") {
            const tokenHash = hashToken(rawToken);
            const deleted = await pool.query(
                "DELETE FROM user_sessions WHERE token_hash = $1 RETURNING user_id",
                [tokenHash]
            );

            if (deleted.rowCount > 0) {
                await logActivity({
                    userId: deleted.rows[0].user_id,
                    action: "logout",
                    description: "Keluar dari sesi.",
                    req
                });
            }
        }
    } catch (err) {
        console.error("[auth/logout] Error:", err.message);
    }

    res.clearCookie(COOKIE_NAME, getCookieOptions());
    return res.status(200).json({ message: "Berhasil keluar." });
});

router.get("/me", (req, res) => {
    if (!req.user) {
        return res.status(200).json({ authenticated: false, is_admin: false, user: null });
    }
    return res.status(200).json({
        authenticated: true,
        is_admin: isAdminRole(req.user.role),
        user: req.user
    });
});

module.exports = router;
