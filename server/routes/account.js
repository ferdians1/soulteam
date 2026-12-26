const express = require("express");
const bcrypt = require("bcryptjs");
const { pool } = require("../db");
const {
    COOKIE_NAME,
    getCookieOptions,
    sanitizeUser,
    logActivity,
    requireAuth
} = require("../middleware/auth");

const router = express.Router();

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidHttpUrl(value) {
    if (!value) {
        return true;
    }
    try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

router.use(requireAuth);

router.get("/overview", async (req, res) => {
    try {
        const [userResult, sessionsResult, activityResult] = await Promise.all([
            pool.query(
                `SELECT id, full_name, username, email, role, bio, phone, organization, website, avatar_url, avatar_color, last_login_at, created_at, updated_at
                 FROM users
                 WHERE id = $1`,
                [req.user.id]
            ),
            pool.query(
                `SELECT id, ip_address, user_agent, created_at, last_seen_at, expires_at
                 FROM user_sessions
                 WHERE user_id = $1 AND expires_at > NOW()
                 ORDER BY last_seen_at DESC`,
                [req.user.id]
            ),
            pool.query(
                `SELECT id, action, description, ip_address, created_at
                 FROM activity_logs
                 WHERE user_id = $1
                 ORDER BY created_at DESC
                 LIMIT 15`,
                [req.user.id]
            )
        ]);

        if (userResult.rowCount === 0) {
            res.clearCookie(COOKIE_NAME, getCookieOptions());
            return res.status(401).json({ error: "Akun tidak ditemukan." });
        }

        const sessions = sessionsResult.rows.map(session => ({
            id: session.id,
            ip_address: session.ip_address || "Tidak diketahui",
            user_agent: session.user_agent || "Perangkat tidak dikenal",
            created_at: session.created_at,
            last_seen_at: session.last_seen_at,
            expires_at: session.expires_at,
            is_current: session.id === req.sessionId
        }));

        return res.status(200).json({
            user: sanitizeUser(userResult.rows[0]),
            sessions,
            activity: activityResult.rows
        });
    } catch (err) {
        console.error("[account/overview] Error:", err.message);
        return res.status(500).json({
            error: "Gagal memuat data akun."
        });
    }
});

router.put("/profile", async (req, res) => {
    try {
        const fullName = String(req.body.full_name || "").trim();
        const username = String(req.body.username || "").trim();
        const bio = String(req.body.bio || "").trim();
        const phone = String(req.body.phone || "").trim();
        const organization = String(req.body.organization || "").trim();
        const website = String(req.body.website || "").trim();
        const avatarUrl = String(req.body.avatar_url || "").trim();
        const avatarColor = String(req.body.avatar_color || "#17baff").trim();

        const errors = {};

        if (fullName.length < 2 || fullName.length > 120) {
            errors.full_name = "Nama lengkap harus antara 2 sampai 120 karakter.";
        }
        if (!USERNAME_PATTERN.test(username)) {
            errors.username = "Username 3-30 karakter (huruf, angka, titik, garis bawah, atau strip).";
        }
        if (bio.length > 500) {
            errors.bio = "Bio maksimal 500 karakter.";
        }
        if (phone.length > 40) {
            errors.phone = "Nomor telepon maksimal 40 karakter.";
        }
        if (organization.length > 120) {
            errors.organization = "Organisasi maksimal 120 karakter.";
        }
        if (website.length > 255 || !isValidHttpUrl(website)) {
            errors.website = "URL website harus diawali http:// atau https://.";
        }
        if (avatarUrl.length > 1000 || !isValidHttpUrl(avatarUrl)) {
            errors.avatar_url = "URL foto profil harus diawali http:// atau https://.";
        }
        if (!HEX_COLOR_PATTERN.test(avatarColor)) {
            errors.avatar_color = "Warna avatar harus berupa kode hex yang valid.";
        }

        if (Object.keys(errors).length > 0) {
            return res.status(400).json({
                error: "Periksa kembali data profil Anda.",
                fields: errors
            });
        }

        if (username.toLowerCase() !== req.user.username.toLowerCase()) {
            const duplicate = await pool.query(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1",
                [username, req.user.id]
            );
            if (duplicate.rowCount > 0) {
                return res.status(409).json({
                    error: "Username sudah digunakan oleh akun lain.",
                    fields: { username: "Username sudah digunakan oleh akun lain." }
                });
            }
        }

        const updated = await pool.query(
            `UPDATE users
             SET full_name = $1,
                 username = $2,
                 bio = $3,
                 phone = $4,
                 organization = $5,
                 website = $6,
                 avatar_url = $7,
                 avatar_color = $8,
                 updated_at = NOW()
             WHERE id = $9
             RETURNING id, full_name, username, email, role, bio, phone, organization, website, avatar_url, avatar_color, last_login_at, created_at, updated_at`,
            [
                fullName,
                username,
                bio,
                phone,
                organization,
                website,
                avatarUrl,
                avatarColor,
                req.user.id
            ]
        );

        await logActivity({
            userId: req.user.id,
            action: "profile_update",
            description: "Memperbarui informasi profil.",
            req
        });

        return res.status(200).json({
            message: "Profil berhasil diperbarui.",
            user: sanitizeUser(updated.rows[0])
        });
    } catch (err) {
        if (err && err.code === "23505") {
            return res.status(409).json({
                error: "Username sudah digunakan oleh akun lain.",
                fields: { username: "Username sudah digunakan oleh akun lain." }
            });
        }
        console.error("[account/profile] Error:", err.message);
        return res.status(500).json({
            error: "Gagal memperbarui profil."
        });
    }
});

router.put("/password", async (req, res) => {
    try {
        const currentPassword = String(req.body.current_password || "");
        const newPassword = String(req.body.new_password || "");
        const confirmPassword = String(req.body.confirm_password || "");

        const errors = {};

        if (!currentPassword) {
            errors.current_password = "Kata sandi saat ini wajib diisi.";
        }
        if (newPassword.length < 8) {
            errors.new_password = "Kata sandi baru minimal 8 karakter.";
        } else if (newPassword.length > 128) {
            errors.new_password = "Kata sandi baru maksimal 128 karakter.";
        }
        if (newPassword !== confirmPassword) {
            errors.confirm_password = "Konfirmasi kata sandi baru tidak cocok.";
        }
        if (currentPassword && newPassword && currentPassword === newPassword) {
            errors.new_password = "Kata sandi baru harus berbeda dari kata sandi saat ini.";
        }

        if (Object.keys(errors).length > 0) {
            return res.status(400).json({
                error: Object.values(errors)[0],
                fields: errors
            });
        }

        const userResult = await pool.query(
            "SELECT password_hash FROM users WHERE id = $1",
            [req.user.id]
        );
        if (userResult.rowCount === 0) {
            return res.status(404).json({ error: "Akun tidak ditemukan." });
        }

        const isCurrentValid = await bcrypt.compare(currentPassword, userResult.rows[0].password_hash);
        if (!isCurrentValid) {
            return res.status(400).json({
                error: "Kata sandi saat ini tidak sesuai.",
                fields: { current_password: "Kata sandi saat ini tidak sesuai." }
            });
        }

        const newHash = await bcrypt.hash(newPassword, 12);
        await pool.query(
            "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
            [newHash, req.user.id]
        );

        const revoked = await pool.query(
            "DELETE FROM user_sessions WHERE user_id = $1 AND id <> $2",
            [req.user.id, req.sessionId]
        );

        await logActivity({
            userId: req.user.id,
            action: "password_change",
            description: revoked.rowCount > 0
                ? `Mengubah kata sandi dan menutup ${revoked.rowCount} sesi lain.`
                : "Mengubah kata sandi akun.",
            req
        });

        return res.status(200).json({
            message: revoked.rowCount > 0
                ? `Kata sandi berhasil diubah. ${revoked.rowCount} sesi perangkat lain telah dikeluarkan.`
                : "Kata sandi berhasil diubah.",
            revoked_sessions: revoked.rowCount
        });
    } catch (err) {
        console.error("[account/password] Error:", err.message);
        return res.status(500).json({
            error: "Gagal mengubah kata sandi."
        });
    }
});

router.delete("/sessions/:sessionId", async (req, res) => {
    try {
        const { sessionId } = req.params;
        if (!UUID_PATTERN.test(sessionId)) {
            return res.status(400).json({ error: "ID sesi tidak valid." });
        }

        const deleted = await pool.query(
            "DELETE FROM user_sessions WHERE id = $1 AND user_id = $2 RETURNING id",
            [sessionId, req.user.id]
        );

        if (deleted.rowCount === 0) {
            return res.status(404).json({ error: "Sesi tidak ditemukan." });
        }

        const revokedCurrent = sessionId === req.sessionId;
        if (revokedCurrent) {
            res.clearCookie(COOKIE_NAME, getCookieOptions());
        }

        await logActivity({
            userId: req.user.id,
            action: "session_revoked",
            description: revokedCurrent ? "Menutup sesi aktif saat ini." : "Menutup salah satu sesi perangkat.",
            req
        });

        return res.status(200).json({
            message: revokedCurrent ? "Sesi saat ini berhasil ditutup." : "Sesi perangkat berhasil dicabut.",
            revoked_current: revokedCurrent
        });
    } catch (err) {
        console.error("[account/sessions/:id] Error:", err.message);
        return res.status(500).json({ error: "Gagal mencabut sesi." });
    }
});

router.delete("/sessions", async (req, res) => {
    try {
        const deleted = await pool.query(
            "DELETE FROM user_sessions WHERE user_id = $1 AND id <> $2",
            [req.user.id, req.sessionId]
        );

        if (deleted.rowCount > 0) {
            await logActivity({
                userId: req.user.id,
                action: "sessions_revoked",
                description: `Menutup ${deleted.rowCount} sesi perangkat lainnya.`,
                req
            });
        }

        return res.status(200).json({
            message: deleted.rowCount > 0
                ? `${deleted.rowCount} sesi lain berhasil ditutup.`
                : "Tidak ada sesi perangkat lain yang aktif.",
            revoked_count: deleted.rowCount
        });
    } catch (err) {
        console.error("[account/sessions] Error:", err.message);
        return res.status(500).json({ error: "Gagal menutup sesi lainnya." });
    }
});

module.exports = router;
