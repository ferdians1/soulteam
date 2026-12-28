const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = path.join(__dirname, "..", "..");
const UPLOAD_ROOT = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(ROOT_DIR, "storage", "uploads");
const MEDIA_DIR = path.join(UPLOAD_ROOT, "media");
const PACKAGES_DIR = path.join(UPLOAD_ROOT, "packages");

const ALLOWED_PACKAGE_EXTS = new Set([
    ".apk",
    ".aab",
    ".zip",
    ".rar",
    ".7z",
    ".exe",
    ".msi",
    ".dmg",
    ".ipa"
]);

const IMAGE_MIME_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/svg+xml": ".svg"
};

const SAFE_FILENAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_PACKAGE_BYTES = Number.parseInt(process.env.MAX_PACKAGE_MB || "100", 10) * 1024 * 1024;

function ensureUploadDirs() {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.mkdirSync(PACKAGES_DIR, { recursive: true });
}

function sanitizeOriginalFilename(rawName) {
    const base = path.basename(String(rawName || "package.zip")).trim();
    const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/\s+/g, "_");
    return cleaned.slice(0, 180) || "package.zip";
}

function getPackageExtension(filename) {
    return path.extname(String(filename || "")).toLowerCase();
}

function isAllowedPackageFile(filename) {
    return ALLOWED_PACKAGE_EXTS.has(getPackageExtension(filename));
}

/**
 * If value is a `data:image/...;base64,...` URI, persists it safely to disk
 * under `storage/uploads/media/` and returns its `/uploads/media/<file>` URL.
 * Otherwise validates and returns safe relative/http(s) URLs.
 */
function persistImageIfDataUrl(value, prefix = "img") {
    const trimmed = String(value || "").trim();
    if (!trimmed) {
        return "";
    }

    if (trimmed.startsWith("data:image/")) {
        const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
        if (!match) {
            throw new Error("Format gambar data URL tidak valid.");
        }
        const mime = match[1].toLowerCase();
        const ext = IMAGE_MIME_TO_EXT[mime];
        if (!ext) {
            throw new Error(`Tipe gambar ${mime} tidak didukung.`);
        }

        const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
        if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
            throw new Error("Ukuran gambar melebihi batas maksimal 5 MB.");
        }

        ensureUploadDirs();
        const safePrefix = String(prefix).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "img";
        const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
        fs.writeFileSync(path.join(MEDIA_DIR, filename), buffer);
        return `/uploads/media/${filename}`;
    }

    if (trimmed.startsWith("/")) {
        if (trimmed.includes("..") || trimmed.startsWith("//")) {
            throw new Error("Path gambar relatif tidak valid.");
        }
        return trimmed;
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return trimmed;
        }
    } catch {
        // invalid URL
    }

    throw new Error("URL gambar harus berupa path lokal, http(s), atau unggahan gambar valid.");
}

function resolveSafeMediaPath(filename) {
    const base = path.basename(String(filename || ""));
    if (!base || !SAFE_FILENAME_PATTERN.test(base)) {
        return null;
    }
    const full = path.join(MEDIA_DIR, base);
    if (!full.startsWith(MEDIA_DIR)) {
        return null;
    }
    return full;
}

function resolveSafePackagePath(storedName) {
    const base = path.basename(String(storedName || ""));
    if (!base || !SAFE_FILENAME_PATTERN.test(base)) {
        return null;
    }
    const full = path.join(PACKAGES_DIR, base);
    if (!full.startsWith(PACKAGES_DIR)) {
        return null;
    }
    return full;
}

function deletePackageFile(storedName) {
    if (!storedName) {
        return;
    }
    const fullPath = resolveSafePackagePath(storedName);
    if (fullPath && fs.existsSync(fullPath)) {
        try {
            fs.unlinkSync(fullPath);
        } catch (err) {
            console.error("[storage] Failed deleting package file:", err.message);
        }
    }
}

/**
 * Streams an incoming HTTP request body directly to a safe package file while
 * computing SHA-256 checksum and enforcing MAX_PACKAGE_BYTES.
 */
function streamRequestToPackageFile(req, originalFilename) {
    return new Promise((resolve, reject) => {
        const cleanName = sanitizeOriginalFilename(originalFilename);
        if (!isAllowedPackageFile(cleanName)) {
            return reject(
                Object.assign(
                    new Error("Ekstensi file tidak didukung. Gunakan .apk, .aab, .zip, .rar, .7z, .exe, .msi, .dmg, atau .ipa."),
                    { statusCode: 400 }
                )
            );
        }

        ensureUploadDirs();
        const ext = getPackageExtension(cleanName);
        const storedName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
        const destPath = path.join(PACKAGES_DIR, storedName);
        const hash = crypto.createHash("sha256");
        const out = fs.createWriteStream(destPath);

        let totalBytes = 0;
        let settled = false;

        function fail(err) {
            if (settled) return;
            settled = true;
            req.unpipe(out);
            out.destroy();
            try {
                if (fs.existsSync(destPath)) {
                    fs.unlinkSync(destPath);
                }
            } catch {
                // ignore cleanup failure
            }
            reject(err);
        }

        req.on("data", chunk => {
            totalBytes += chunk.length;
            if (totalBytes > MAX_PACKAGE_BYTES) {
                const limitMb = Math.round(MAX_PACKAGE_BYTES / (1024 * 1024));
                fail(
                    Object.assign(
                        new Error(`Ukuran file melebihi batas maksimal ${limitMb} MB.`),
                        { statusCode: 413 }
                    )
                );
                return;
            }
            hash.update(chunk);
        });

        req.on("aborted", () => {
            fail(Object.assign(new Error("Upload dibatalkan sebelum selesai."), { statusCode: 400 }));
        });

        req.on("error", err => {
            fail(Object.assign(new Error(`Gagal membaca aliran upload: ${err.message}`), { statusCode: 400 }));
        });

        out.on("error", err => {
            fail(Object.assign(new Error(`Gagal menyimpan file ke server: ${err.message}`), { statusCode: 500 }));
        });

        out.on("finish", () => {
            if (settled) return;
            if (totalBytes === 0) {
                fail(Object.assign(new Error("File yang diunggah kosong."), { statusCode: 400 }));
                return;
            }
            settled = true;
            resolve({
                fileName: cleanName,
                storedName,
                sizeBytes: totalBytes,
                checksum: hash.digest("hex")
            });
        });

        req.pipe(out);
    });
}

module.exports = {
    UPLOAD_ROOT,
    MEDIA_DIR,
    PACKAGES_DIR,
    MAX_PACKAGE_BYTES,
    ensureUploadDirs,
    sanitizeOriginalFilename,
    isAllowedPackageFile,
    persistImageIfDataUrl,
    resolveSafeMediaPath,
    resolveSafePackagePath,
    deletePackageFile,
    streamRequestToPackageFile
};
