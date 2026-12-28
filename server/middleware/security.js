const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getAllowedOrigins() {
    const raw = String(process.env.CORS_ALLOWED_ORIGINS || "").trim();
    if (!raw) {
        return new Set();
    }
    return new Set(
        raw
            .split(",")
            .map(item => item.trim().toLowerCase().replace(/\/$/, ""))
            .filter(Boolean)
    );
}

function securityHeaders(_req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    next();
}

/**
 * Defends cookie-authenticated mutating API requests against CSRF by verifying
 * Origin / Referer host matches the request Host (or an explicitly allowed origin).
 */
function csrfOriginGuard(req, res, next) {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
        return next();
    }

    const originHeader = req.get("origin");
    const refererHeader = req.get("referer");
    const sourceUrl = originHeader || refererHeader;

    // Non-browser clients (curl/health scripts without Origin/Referer) do not carry
    // cross-site browser cookies automatically; allow if absent.
    if (!sourceUrl) {
        return next();
    }

    let parsedSource;
    try {
        parsedSource = new URL(sourceUrl);
    } catch {
        return res.status(403).json({
            error: "Permintaan ditolak: header Origin tidak valid."
        });
    }

    const allowedOrigins = getAllowedOrigins();
    const normalizedOrigin = parsedSource.origin.toLowerCase();
    if (allowedOrigins.has(normalizedOrigin)) {
        return next();
    }

    const forwardedHost = String(req.get("x-forwarded-host") || "").split(",")[0].trim().toLowerCase();
    const directHost = String(req.get("host") || "").trim().toLowerCase();
    const sourceHost = parsedSource.host.toLowerCase();

    if (sourceHost === directHost || (forwardedHost && sourceHost === forwardedHost)) {
        return next();
    }

    return res.status(403).json({
        error: "Permintaan lintas-origin tidak diizinkan."
    });
}

module.exports = {
    securityHeaders,
    csrfOriginGuard
};
