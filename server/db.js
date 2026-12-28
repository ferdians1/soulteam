const fs = require("fs");
const path = require("path");
const { Pool, Client } = require("pg");
const { runBootstrap } = require("./bootstrap");

const DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;

function getDbConfig(overrideDatabase) {
    if (process.env.DATABASE_URL && !overrideDatabase) {
        return {
            connectionString: process.env.DATABASE_URL,
            max: 15,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000
        };
    }

    const host = process.env.POSTGRES_HOST || "postgres";
    const port = Number.parseInt(process.env.POSTGRES_PORT || "5432", 10);
    const user = process.env.POSTGRES_USER || "fadb";
    const password = process.env.POSTGRES_PASSWORD || "wokeh123";
    const database = overrideDatabase || process.env.POSTGRES_DB || "soulteam";

    if (process.env.DATABASE_URL && overrideDatabase) {
        const parsed = new URL(process.env.DATABASE_URL);
        parsed.pathname = `/${overrideDatabase}`;
        return {
            connectionString: parsed.toString(),
            connectionTimeoutMillis: 5000
        };
    }

    return {
        host,
        port: Number.isNaN(port) ? 5432 : port,
        user,
        password,
        database,
        max: 15,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000
    };
}

function getTargetDatabaseName() {
    if (process.env.DATABASE_URL) {
        try {
            const parsed = new URL(process.env.DATABASE_URL);
            return parsed.pathname.replace(/^\//, "") || "soulteam";
        } catch {
            return process.env.POSTGRES_DB || "soulteam";
        }
    }
    return process.env.POSTGRES_DB || "soulteam";
}

const pool = new Pool(getDbConfig());

pool.on("error", err => {
    console.error("[db] Unexpected idle client error:", err.message);
});

let schemaReady = false;
let sessionCleanupTimer = null;

async function ensureDatabaseExists() {
    const dbName = getTargetDatabaseName();
    if (!DB_NAME_PATTERN.test(dbName)) {
        throw new Error(`Invalid database name "${dbName}". Use only letters, numbers, and underscores.`);
    }

    const adminClient = new Client(getDbConfig("postgres"));
    await adminClient.connect();
    try {
        const check = await adminClient.query(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            [dbName]
        );
        if (check.rowCount === 0) {
            await adminClient.query(`CREATE DATABASE "${dbName}"`);
            console.log(`[db] Created database "${dbName}".`);
        }
    } finally {
        await adminClient.end();
    }
}

async function cleanupExpiredSessions() {
    try {
        const deleted = await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
        if (deleted.rowCount > 0) {
            console.log(`[db] Cleaned up ${deleted.rowCount} expired session(s).`);
        }
    } catch (err) {
        console.error("[db] Expired session cleanup error:", err.message);
    }
}

function startMaintenanceSchedule() {
    if (sessionCleanupTimer) {
        return;
    }
    cleanupExpiredSessions();
    sessionCleanupTimer = setInterval(cleanupExpiredSessions, 60 * 60 * 1000);
    if (typeof sessionCleanupTimer.unref === "function") {
        sessionCleanupTimer.unref();
    }
}

async function applySchema() {
    const sqlPath = path.join(__dirname, "..", "db", "init.sql");
    const schemaSql = fs.readFileSync(sqlPath, "utf8");
    await pool.query(schemaSql);
    schemaReady = true;
    console.log("[db] Database schema verified.");
    await runBootstrap(pool);
    startMaintenanceSchedule();
}

async function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function initDatabase({ maxRetries = 10, delayMs = 3000 } = {}) {
    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
        try {
            await pool.query("SELECT 1");
            await applySchema();
            return true;
        } catch (err) {
            if (err && err.code === "3D000") {
                try {
                    console.warn(`[db] Database "${getTargetDatabaseName()}" not found. Attempting to create it...`);
                    await ensureDatabaseExists();
                    await pool.query("SELECT 1");
                    await applySchema();
                    return true;
                } catch (createErr) {
                    console.error(`[db] Failed creating database (attempt ${attempt}/${maxRetries}):`, createErr.message);
                }
            } else {
                console.error(`[db] Connection failed (attempt ${attempt}/${maxRetries}):`, err.message);
            }

            if (attempt < maxRetries) {
                await wait(delayMs);
            }
        }
    }

    console.error("[db] Could not initialize database after maximum retries.");
    return false;
}

function isSchemaReady() {
    return schemaReady;
}

module.exports = {
    pool,
    initDatabase,
    isSchemaReady,
    getTargetDatabaseName
};
