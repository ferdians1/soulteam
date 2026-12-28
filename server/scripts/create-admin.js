#!/usr/bin/env node
/**
 * CLI Utility: Create or promote an admin account for SOULL TEAM.
 *
 * Usage:
 *   1. Promote existing user by email or username:
 *      node server/scripts/create-admin.js --promote user@example.com
 *
 *   2. Create new super_admin account (or update existing):
 *      node server/scripts/create-admin.js --email admin@soull.id --username admin --password "PasswordKuat123" --name "Admin SOULL"
 */
require("dotenv").config();

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { pool, initDatabase } = require("../db");

function parseArgs(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i += 1) {
        const token = argv[i];
        if (token.startsWith("--")) {
            const key = token.slice(2);
            const next = argv[i + 1];
            if (next && !next.startsWith("--")) {
                out[key] = next;
                i += 1;
            } else {
                out[key] = true;
            }
        }
    }
    return out;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const ready = await initDatabase({ maxRetries: 5, delayMs: 2000 });
    if (!ready) {
        console.error("[admin-cli] Tidak dapat terhubung ke PostgreSQL.");
        process.exit(1);
    }

    if (args.promote) {
        const identifier = String(args.promote).trim();
        const role = String(args.role || "super_admin").trim().toLowerCase();
        if (!["admin", "super_admin", "member"].includes(role)) {
            console.error("[admin-cli] Role harus salah satu dari: admin, super_admin, member.");
            process.exit(1);
        }

        const updated = await pool.query(
            `UPDATE users
             SET role = $1, is_active = TRUE, updated_at = NOW()
             WHERE LOWER(email) = LOWER($2) OR LOWER(username) = LOWER($2)
             RETURNING id, username, email, role`,
            [role, identifier]
        );

        if (updated.rowCount === 0) {
            console.error(`[admin-cli] Pengguna "${identifier}" tidak ditemukan.`);
            process.exit(1);
        }

        const user = updated.rows[0];
        console.log(`[admin-cli] Sukses! @${user.username} (${user.email}) sekarang memiliki role "${user.role}".`);
        return;
    }

    const email = String(args.email || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const username = String(args.username || process.env.ADMIN_USERNAME || "admin").trim();
    const password = String(args.password || process.env.ADMIN_PASSWORD || "");
    const fullName = String(args.name || process.env.ADMIN_FULL_NAME || "Admin SOULL Team").trim();
    const role = String(args.role || "super_admin").trim().toLowerCase();

    if (!email || password.length < 8) {
        console.error("Usage:");
        console.error("  node server/scripts/create-admin.js --promote <email_or_username>");
        console.error("  node server/scripts/create-admin.js --email <email> --username <username> --password <min_8_chars> [--name <full_name>]");
        process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const existing = await pool.query(
        "SELECT id, username FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
        [email]
    );

    if (existing.rowCount > 0) {
        await pool.query(
            `UPDATE users
             SET full_name = $1, password_hash = $2, role = $3, is_active = TRUE, updated_at = NOW()
             WHERE id = $4`,
            [fullName, passwordHash, role, existing.rows[0].id]
        );
        console.log(`[admin-cli] Akun admin @${existing.rows[0].username} (${email}) berhasil diperbarui (role: ${role}).`);
        return;
    }

    await pool.query(
        `INSERT INTO users (id, full_name, username, email, password_hash, role, is_active, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, '#136194')`,
        [crypto.randomUUID(), fullName, username, email, passwordHash, role]
    );
    console.log(`[admin-cli] Akun admin baru @${username} (${email}) berhasil dibuat (role: ${role}).`);
}

main()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch(err => {
        console.error("[admin-cli] Error:", err.message);
        pool.end().finally(() => process.exit(1));
    });
