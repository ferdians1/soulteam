(() => {
    const EYE_OPEN_ICON = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path>
            <circle cx="12" cy="12" r="3"></circle>
        </svg>`;

    const EYE_CLOSED_ICON = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"></path>
            <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 7 11 7a21.82 21.82 0 0 1-3.17 4.49"></path>
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
            <path d="M1 1l22 22"></path>
        </svg>`;

    const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/;
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const form = document.querySelector("[data-auth-mode]");
    const alertBox = document.getElementById("authAlert");
    const submitBtn = document.getElementById("submitBtn");
    const submitLabel = submitBtn ? submitBtn.querySelector(".btn-text") : null;
    const defaultSubmitText = submitLabel ? submitLabel.textContent : "";

    function getSafeRedirect() {
        const params = new URLSearchParams(window.location.search);
        const next = params.get("next");
        if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
            return next;
        }
        return "/account";
    }

    function showAlert(type, message) {
        if (!alertBox) {
            return;
        }
        alertBox.className = `auth-alert is-visible auth-alert--${type}`;
        alertBox.textContent = message;
    }

    function clearAlert() {
        if (!alertBox) {
            return;
        }
        alertBox.className = "auth-alert";
        alertBox.textContent = "";
    }

    function clearFieldErrors() {
        document.querySelectorAll(".form-group.has-error").forEach(group => {
            group.classList.remove("has-error");
        });
        document.querySelectorAll("[data-error]").forEach(el => {
            el.textContent = "";
        });
    }

    function setFieldError(fieldName, message) {
        const group = document.querySelector(`[data-field="${fieldName}"]`);
        const errorEl = document.querySelector(`[data-error="${fieldName}"]`);
        if (group) {
            group.classList.add("has-error");
        }
        if (errorEl) {
            errorEl.textContent = message;
        }
    }

    function setLoading(isLoading) {
        if (!submitBtn) {
            return;
        }
        submitBtn.disabled = isLoading;
        submitBtn.classList.toggle("is-loading", isLoading);
        if (submitLabel) {
            submitLabel.textContent = isLoading ? "Memproses..." : defaultSubmitText;
        }
    }

    function evaluatePasswordStrength(password) {
        if (!password) {
            return { level: 0, label: "" };
        }
        let score = 0;
        if (password.length >= 8) score += 1;
        if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
        if (/\d/.test(password)) score += 1;
        if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score += 1;

        const labels = ["", "Lemah", "Cukup", "Bagus", "Sangat Kuat"];
        return { level: Math.max(1, Math.min(4, score)), label: labels[Math.max(1, Math.min(4, score))] };
    }

    // Redirect if already authenticated
    fetch("/api/auth/me", { credentials: "same-origin" })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
            if (data && data.authenticated) {
                window.location.replace(getSafeRedirect());
            }
        })
        .catch(() => {});

    // Password visibility toggles
    document.querySelectorAll("[data-toggle-password]").forEach(btn => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-toggle-password");
            const input = document.getElementById(targetId);
            if (!input) {
                return;
            }
            const showing = input.type === "text";
            input.type = showing ? "password" : "text";
            btn.innerHTML = showing ? EYE_OPEN_ICON : EYE_CLOSED_ICON;
            btn.setAttribute("aria-label", showing ? "Tampilkan kata sandi" : "Sembunyikan kata sandi");
        });
    });

    // Clear individual error when typing
    document.querySelectorAll(".form-group input").forEach(input => {
        input.addEventListener("input", () => {
            const group = input.closest(".form-group");
            if (group) {
                group.classList.remove("has-error");
                const errorEl = group.querySelector("[data-error]");
                if (errorEl) {
                    errorEl.textContent = "";
                }
            }
        });
    });

    // Live strength meter on register page
    const passwordInput = document.getElementById("password");
    const strengthMeter = document.getElementById("strengthMeter");
    const strengthLabel = document.getElementById("strengthLabel");
    if (passwordInput && strengthMeter && strengthLabel) {
        passwordInput.addEventListener("input", () => {
            const { level, label } = evaluatePasswordStrength(passwordInput.value);
            strengthMeter.setAttribute("data-level", String(level));
            strengthLabel.textContent = label;
        });
    }

    if (!form) {
        return;
    }

    const mode = form.getAttribute("data-auth-mode");

    form.addEventListener("submit", async event => {
        event.preventDefault();
        clearAlert();
        clearFieldErrors();

        if (mode === "login") {
            const identifier = form.identifier.value.trim();
            const password = form.password.value;
            const remember = Boolean(form.remember && form.remember.checked);

            let hasError = false;
            if (!identifier) {
                setFieldError("identifier", "Masukkan email atau username Anda.");
                hasError = true;
            }
            if (!password) {
                setFieldError("password", "Masukkan kata sandi Anda.");
                hasError = true;
            }
            if (hasError) {
                return;
            }

            setLoading(true);
            try {
                const res = await fetch("/api/auth/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ identifier, password, remember })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    showAlert("error", data.error || "Gagal masuk. Periksa kembali data Anda.");
                    setLoading(false);
                    return;
                }
                showAlert("success", "Berhasil masuk! Mengalihkan ke halaman akun...");
                window.location.href = getSafeRedirect();
            } catch {
                showAlert("error", "Tidak dapat terhubung ke server. Coba lagi nanti.");
                setLoading(false);
            }
            return;
        }

        if (mode === "register") {
            const payload = {
                full_name: form.full_name.value.trim(),
                username: form.username.value.trim(),
                email: form.email.value.trim(),
                password: form.password.value,
                confirm_password: form.confirm_password.value
            };

            let hasError = false;
            if (payload.full_name.length < 2) {
                setFieldError("full_name", "Nama lengkap minimal 2 karakter.");
                hasError = true;
            }
            if (!USERNAME_PATTERN.test(payload.username)) {
                setFieldError("username", "Username 3-30 karakter (huruf, angka, titik, garis bawah, atau strip).");
                hasError = true;
            }
            if (!EMAIL_PATTERN.test(payload.email)) {
                setFieldError("email", "Format email tidak valid.");
                hasError = true;
            }
            if (payload.password.length < 8) {
                setFieldError("password", "Kata sandi minimal 8 karakter.");
                hasError = true;
            }
            if (payload.password !== payload.confirm_password) {
                setFieldError("confirm_password", "Konfirmasi kata sandi tidak cocok.");
                hasError = true;
            }
            if (hasError) {
                return;
            }

            setLoading(true);
            try {
                const res = await fetch("/api/auth/register", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    if (data.fields && typeof data.fields === "object") {
                        Object.entries(data.fields).forEach(([field, msg]) => setFieldError(field, msg));
                    }
                    showAlert("error", data.error || "Pendaftaran gagal. Silakan periksa data Anda.");
                    setLoading(false);
                    return;
                }
                showAlert("success", "Akun berhasil dibuat! Mengalihkan ke halaman akun...");
                window.location.href = getSafeRedirect();
            } catch {
                showAlert("error", "Tidak dapat terhubung ke server. Coba lagi nanti.");
                setLoading(false);
            }
        }
    });
})();
