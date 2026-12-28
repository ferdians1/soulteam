(() => {
    const loadingEl = document.getElementById("accountLoading");
    const contentEl = document.getElementById("accountContent");
    const toastContainer = document.getElementById("toastContainer");

    const heroAvatar = document.getElementById("heroAvatar");
    const previewAvatar = document.getElementById("previewAvatar");
    const heroFullName = document.getElementById("heroFullName");
    const heroRole = document.getElementById("heroRole");
    const heroUsername = document.getElementById("heroUsername");
    const heroEmail = document.getElementById("heroEmail");
    const heroBio = document.getElementById("heroBio");
    const statJoined = document.getElementById("statJoined");
    const statLastLogin = document.getElementById("statLastLogin");
    const statSessions = document.getElementById("statSessions");

    const profileForm = document.getElementById("profileForm");
    const passwordForm = document.getElementById("passwordForm");
    const saveProfileBtn = document.getElementById("saveProfileBtn");
    const savePasswordBtn = document.getElementById("savePasswordBtn");
    const avatarColorInput = document.getElementById("avatar_color");
    const sessionList = document.getElementById("sessionList");
    const activityList = document.getElementById("activityList");

    let currentUser = null;

    // Mobile navbar toggle (standalone on account page)
    const menuButton = document.getElementById("menuButton");
    const mobileNav = document.getElementById("mobileNav");
    if (menuButton && mobileNav) {
        menuButton.addEventListener("click", () => {
            const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
            mobileNav.classList.toggle("is-open", isOpen);
            menuButton.classList.toggle("is-open", isOpen);
            menuButton.setAttribute("aria-expanded", String(isOpen));
        });
        mobileNav.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                mobileNav.classList.remove("is-open");
                menuButton.classList.remove("is-open");
                menuButton.setAttribute("aria-expanded", "false");
            });
        });
    }

    function showToast(message, type = "success") {
        const toast = document.createElement("div");
        toast.className = `toast toast--${type}`;
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(8px)";
            toast.style.transition = "opacity 0.25s ease, transform 0.25s ease";
            setTimeout(() => toast.remove(), 260);
        }, 3600);
    }

    function formatDate(dateString, includeTime = false) {
        if (!dateString) {
            return "-";
        }
        const date = new Date(dateString);
        if (Number.isNaN(date.getTime())) {
            return "-";
        }
        return date.toLocaleString("id-ID", includeTime
            ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
            : { day: "2-digit", month: "short", year: "numeric" });
    }

    function parseUserAgent(ua) {
        if (!ua) {
            return "Perangkat tidak dikenal";
        }
        let browser = "Browser";
        if (ua.includes("Edg/")) browser = "Microsoft Edge";
        else if (ua.includes("Chrome/")) browser = "Google Chrome";
        else if (ua.includes("Firefox/")) browser = "Mozilla Firefox";
        else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";
        else if (ua.includes("curl/")) browser = "cURL Client";

        let os = "OS lain";
        if (ua.includes("Windows")) os = "Windows";
        else if (ua.includes("Android")) os = "Android";
        else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
        else if (ua.includes("Mac OS")) os = "macOS";
        else if (ua.includes("Linux")) os = "Linux";

        return `${browser} di ${os}`;
    }

    function renderAvatar(el, fullName, avatarUrl, avatarColor) {
        el.innerHTML = "";
        const initial = (fullName || "S").trim().charAt(0).toUpperCase() || "S";
        el.style.background = avatarColor || "#17baff";

        if (avatarUrl) {
            try {
                const parsed = new URL(avatarUrl);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                    const img = document.createElement("img");
                    img.src = avatarUrl;
                    img.alt = fullName || "Avatar";
                    img.addEventListener("error", () => {
                        el.innerHTML = "";
                        el.textContent = initial;
                    });
                    el.appendChild(img);
                    return;
                }
            } catch {
                // fallback to initial
            }
        }
        el.textContent = initial;
    }

    function syncSwatches(selectedColor) {
        const normalized = (selectedColor || "#17baff").toLowerCase();
        document.querySelectorAll(".swatch-btn").forEach(btn => {
            btn.classList.toggle("is-selected", btn.getAttribute("data-color").toLowerCase() === normalized);
        });
    }

    function renderHero(user, sessionCount) {
        renderAvatar(heroAvatar, user.full_name, user.avatar_url, user.avatar_color);
        heroFullName.textContent = user.full_name;
        heroRole.textContent = (user.role || "member").toUpperCase();
        heroUsername.textContent = `@${user.username}`;
        heroEmail.textContent = user.email;

        const adminPanelLink = document.getElementById("adminPanelLink");
        if (adminPanelLink) {
            const role = String(user.role || "").toLowerCase();
            const isAdmin = role === "admin" || role === "super_admin";
            adminPanelLink.classList.toggle("is-hidden", !isAdmin);
        }

        if (user.bio) {
            heroBio.textContent = user.bio;
            heroBio.classList.remove("is-hidden");
        } else {
            heroBio.classList.add("is-hidden");
        }

        statJoined.textContent = formatDate(user.created_at);
        statLastLogin.textContent = formatDate(user.last_login_at, true);
        if (typeof sessionCount === "number") {
            statSessions.textContent = `${sessionCount} perangkat`;
        }
    }

    function populateProfileForm(user) {
        profileForm.full_name.value = user.full_name || "";
        profileForm.username.value = user.username || "";
        document.getElementById("email").value = user.email || "";
        profileForm.phone.value = user.phone || "";
        profileForm.organization.value = user.organization || "";
        profileForm.website.value = user.website || "";
        profileForm.avatar_url.value = user.avatar_url || "";
        profileForm.bio.value = user.bio || "";
        avatarColorInput.value = user.avatar_color || "#17baff";

        renderAvatar(previewAvatar, user.full_name, user.avatar_url, user.avatar_color);
        syncSwatches(user.avatar_color);
    }

    function renderSessions(sessions) {
        sessionList.innerHTML = "";
        statSessions.textContent = `${sessions.length} perangkat`;

        if (sessions.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";
            empty.textContent = "Tidak ada sesi aktif ditemukan.";
            sessionList.appendChild(empty);
            return;
        }

        sessions.forEach(session => {
            const card = document.createElement("div");
            card.className = `session-card${session.is_current ? " is-current" : ""}`;

            const info = document.createElement("div");
            info.className = "session-info";

            const icon = document.createElement("div");
            icon.className = "session-icon";
            icon.innerHTML = `
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2"></rect>
                    <path d="M8 21h8m-4-4v4"></path>
                </svg>`;

            const details = document.createElement("div");
            const titleRow = document.createElement("div");
            titleRow.className = "session-title-row";

            const title = document.createElement("strong");
            title.textContent = parseUserAgent(session.user_agent);
            titleRow.appendChild(title);

            if (session.is_current) {
                const badge = document.createElement("span");
                badge.className = "current-badge";
                badge.textContent = "Sesi Ini";
                titleRow.appendChild(badge);
            }

            const meta = document.createElement("div");
            meta.className = "session-meta";
            meta.textContent = `IP: ${session.ip_address} • Terakhir aktif: ${formatDate(session.last_seen_at, true)} • Kedaluwarsa: ${formatDate(session.expires_at)}`;

            details.appendChild(titleRow);
            details.appendChild(meta);
            info.appendChild(icon);
            info.appendChild(details);
            card.appendChild(info);

            if (!session.is_current) {
                const revokeBtn = document.createElement("button");
                revokeBtn.type = "button";
                revokeBtn.className = "btn-outline btn-outline--danger";
                revokeBtn.textContent = "Cabut Sesi";
                revokeBtn.addEventListener("click", () => revokeSession(session.id, revokeBtn));
                card.appendChild(revokeBtn);
            }

            sessionList.appendChild(card);
        });
    }

    function renderActivity(activities) {
        activityList.innerHTML = "";
        if (!activities || activities.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";
            empty.textContent = "Belum ada riwayat aktivitas.";
            activityList.appendChild(empty);
            return;
        }

        activities.forEach(item => {
            const row = document.createElement("div");
            row.className = "activity-item";

            const dot = document.createElement("span");
            dot.className = "activity-dot";
            dot.setAttribute("aria-hidden", "true");

            const body = document.createElement("div");
            body.className = "activity-body";

            const desc = document.createElement("p");
            desc.textContent = item.description;

            const meta = document.createElement("span");
            meta.className = "activity-meta";
            const ipLabel = item.ip_address ? ` • IP ${item.ip_address}` : "";
            meta.textContent = `${formatDate(item.created_at, true)}${ipLabel}`;

            body.appendChild(desc);
            body.appendChild(meta);
            row.appendChild(dot);
            row.appendChild(body);
            activityList.appendChild(row);
        });
    }

    function clearFormErrors(form) {
        form.querySelectorAll(".field.has-error").forEach(f => f.classList.remove("has-error"));
        form.querySelectorAll("[data-error]").forEach(el => { el.textContent = ""; });
    }

    function applyFormErrors(form, fields) {
        if (!fields || typeof fields !== "object") {
            return;
        }
        Object.entries(fields).forEach(([fieldName, message]) => {
            const wrapper = form.querySelector(`[data-field="${fieldName}"]`);
            const errorEl = form.querySelector(`[data-error="${fieldName}"]`);
            if (wrapper) wrapper.classList.add("has-error");
            if (errorEl) errorEl.textContent = message;
        });
    }

    function evaluatePasswordStrength(password) {
        if (!password) return { level: 0, label: "" };
        let score = 0;
        if (password.length >= 8) score += 1;
        if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
        if (/\d/.test(password)) score += 1;
        if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score += 1;
        const labels = ["", "Lemah", "Cukup", "Bagus", "Sangat Kuat"];
        const level = Math.max(1, Math.min(4, score));
        return { level, label: labels[level] };
    }

    async function loadOverview() {
        try {
            const res = await fetch("/api/account/overview", { credentials: "same-origin" });
            if (res.status === 401) {
                window.location.replace("/login?next=/account");
                return;
            }
            if (!res.ok) {
                throw new Error("Gagal memuat akun.");
            }
            const data = await res.json();
            currentUser = data.user;
            renderHero(data.user, data.sessions.length);
            populateProfileForm(data.user);
            renderSessions(data.sessions);
            renderActivity(data.activity);

            loadingEl.classList.add("is-hidden");
            contentEl.classList.remove("is-hidden");
        } catch {
            loadingEl.innerHTML = "<p>Gagal terhubung ke server. Pastikan database PostgreSQL aktif lalu muat ulang halaman.</p>";
        }
    }

    async function revokeSession(sessionId, btn) {
        btn.disabled = true;
        try {
            const res = await fetch(`/api/account/sessions/${encodeURIComponent(sessionId)}`, {
                method: "DELETE",
                credentials: "same-origin"
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showToast(data.error || "Gagal mencabut sesi.", "error");
                btn.disabled = false;
                return;
            }
            showToast(data.message || "Sesi berhasil dicabut.", "success");
            loadOverview();
        } catch {
            showToast("Terjadi kesalahan jaringan.", "error");
            btn.disabled = false;
        }
    }

    async function revokeAllOtherSessions(btn) {
        btn.disabled = true;
        try {
            const res = await fetch("/api/account/sessions", {
                method: "DELETE",
                credentials: "same-origin"
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showToast(data.error || "Gagal menutup sesi lainnya.", "error");
                return;
            }
            showToast(data.message || "Sesi lainnya berhasil ditutup.", "success");
            loadOverview();
        } catch {
            showToast("Terjadi kesalahan jaringan.", "error");
        } finally {
            btn.disabled = false;
        }
    }

    async function handleLogout() {
        try {
            await fetch("/api/auth/logout", {
                method: "POST",
                credentials: "same-origin"
            });
        } finally {
            window.location.href = "/login";
        }
    }

    // Tab Switching
    document.querySelectorAll("[data-tab-target]").forEach(btn => {
        btn.addEventListener("click", () => {
            const target = btn.getAttribute("data-tab-target");
            document.querySelectorAll("[data-tab-target]").forEach(b => {
                const active = b === btn;
                b.classList.toggle("is-active", active);
                b.setAttribute("aria-selected", String(active));
            });
            document.querySelectorAll("[data-tab-panel]").forEach(panel => {
                panel.classList.toggle("is-active", panel.getAttribute("data-tab-panel") === target);
            });
        });
    });

    // Avatar live preview & swatch picker
    document.querySelectorAll(".swatch-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const color = btn.getAttribute("data-color");
            avatarColorInput.value = color;
            syncSwatches(color);
            renderAvatar(
                previewAvatar,
                profileForm.full_name.value || (currentUser && currentUser.full_name),
                profileForm.avatar_url.value.trim(),
                color
            );
        });
    });

    profileForm.avatar_url.addEventListener("input", () => {
        renderAvatar(
            previewAvatar,
            profileForm.full_name.value || (currentUser && currentUser.full_name),
            profileForm.avatar_url.value.trim(),
            avatarColorInput.value
        );
    });

    profileForm.full_name.addEventListener("input", () => {
        if (!profileForm.avatar_url.value.trim()) {
            renderAvatar(previewAvatar, profileForm.full_name.value, "", avatarColorInput.value);
        }
    });

    // Save Profile
    profileForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearFormErrors(profileForm);

        const payload = {
            full_name: profileForm.full_name.value.trim(),
            username: profileForm.username.value.trim(),
            phone: profileForm.phone.value.trim(),
            organization: profileForm.organization.value.trim(),
            website: profileForm.website.value.trim(),
            avatar_url: profileForm.avatar_url.value.trim(),
            avatar_color: avatarColorInput.value,
            bio: profileForm.bio.value.trim()
        };

        saveProfileBtn.disabled = true;
        saveProfileBtn.textContent = "Menyimpan...";
        try {
            const res = await fetch("/api/account/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 401) {
                window.location.replace("/login?next=/account");
                return;
            }
            if (!res.ok) {
                applyFormErrors(profileForm, data.fields);
                showToast(data.error || "Gagal memperbarui profil.", "error");
                return;
            }
            currentUser = data.user;
            renderHero(data.user);
            populateProfileForm(data.user);
            showToast(data.message || "Profil berhasil diperbarui.", "success");
            // Refresh activity log
            loadOverview();
        } catch {
            showToast("Tidak dapat terhubung ke server.", "error");
        } finally {
            saveProfileBtn.disabled = false;
            saveProfileBtn.textContent = "Simpan Perubahan";
        }
    });

    // Security Strength Meter
    const newPasswordInput = document.getElementById("new_password");
    const secMeter = document.getElementById("securityStrengthMeter");
    const secLabel = document.getElementById("securityStrengthLabel");
    newPasswordInput.addEventListener("input", () => {
        const { level, label } = evaluatePasswordStrength(newPasswordInput.value);
        secMeter.setAttribute("data-level", String(level));
        secLabel.textContent = label;
    });

    // Change Password
    passwordForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearFormErrors(passwordForm);

        const payload = {
            current_password: passwordForm.current_password.value,
            new_password: passwordForm.new_password.value,
            confirm_password: passwordForm.confirm_password.value
        };

        savePasswordBtn.disabled = true;
        savePasswordBtn.textContent = "Memperbarui...";
        try {
            const res = await fetch("/api/account/password", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 401) {
                window.location.replace("/login?next=/account");
                return;
            }
            if (!res.ok) {
                applyFormErrors(passwordForm, data.fields);
                showToast(data.error || "Gagal mengubah kata sandi.", "error");
                return;
            }
            passwordForm.reset();
            secMeter.setAttribute("data-level", "0");
            secLabel.textContent = "";
            showToast(data.message || "Kata sandi berhasil diperbarui.", "success");
            loadOverview();
        } catch {
            showToast("Tidak dapat terhubung ke server.", "error");
        } finally {
            savePasswordBtn.disabled = false;
            savePasswordBtn.textContent = "Ubah Kata Sandi";
        }
    });

    // Logout & Revoke All buttons
    document.querySelectorAll("[data-logout-btn]").forEach(btn => {
        btn.addEventListener("click", handleLogout);
    });

    const revokeAllBtn = document.getElementById("revokeAllBtn");
    const revokeAllBtnTop = document.getElementById("revokeAllBtnTop");
    if (revokeAllBtn) revokeAllBtn.addEventListener("click", () => revokeAllOtherSessions(revokeAllBtn));
    if (revokeAllBtnTop) revokeAllBtnTop.addEventListener("click", () => revokeAllOtherSessions(revokeAllBtnTop));

    loadOverview();
})();
