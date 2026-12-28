(() => {
    const containers = document.querySelectorAll("[data-auth-nav]");
    if (containers.length === 0) {
        return;
    }

    function createAvatarNode(user) {
        const avatar = document.createElement("span");
        avatar.className = "nav-user-avatar";
        avatar.style.background = user.avatar_color || "#17baff";
        const initial = (user.full_name || user.username || "S").trim().charAt(0).toUpperCase() || "S";

        if (user.avatar_url) {
            try {
                const parsed = new URL(user.avatar_url);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                    const img = document.createElement("img");
                    img.src = user.avatar_url;
                    img.alt = "";
                    img.addEventListener("error", () => {
                        avatar.innerHTML = "";
                        avatar.textContent = initial;
                    });
                    avatar.appendChild(img);
                    return avatar;
                }
            } catch {
                // fallback to initial
            }
        }
        avatar.textContent = initial;
        return avatar;
    }

    function renderGuest(container) {
        container.innerHTML = "";
        const loginLink = document.createElement("a");
        loginLink.href = "/login";
        loginLink.className = "nav-auth-login";
        loginLink.textContent = "Masuk";

        const registerLink = document.createElement("a");
        registerLink.href = "/register";
        registerLink.className = "nav-auth-register";
        registerLink.textContent = "Daftar";

        container.append(loginLink, registerLink);
    }

    function renderUser(container, user, isAdmin) {
        container.innerHTML = "";

        if (isAdmin) {
            const adminLink = document.createElement("a");
            adminLink.href = "/admin";
            adminLink.className = "nav-admin-link";
            adminLink.title = "Buka Panel Admin SOULL";
            adminLink.textContent = "Admin";
            container.append(adminLink);
        }

        const pill = document.createElement("a");
        pill.href = "/account";
        pill.className = "nav-user-pill";
        pill.title = "Buka halaman akun";

        const name = document.createElement("span");
        name.className = "nav-user-name";
        name.textContent = user.username || user.full_name || "Akun";

        pill.append(createAvatarNode(user), name);

        const logoutBtn = document.createElement("button");
        logoutBtn.type = "button";
        logoutBtn.className = "nav-auth-logout";
        logoutBtn.textContent = "Keluar";
        logoutBtn.addEventListener("click", async () => {
            try {
                await fetch("/api/auth/logout", {
                    method: "POST",
                    credentials: "same-origin"
                });
            } finally {
                window.location.reload();
            }
        });

        container.append(pill, logoutBtn);
    }

    containers.forEach(renderGuest);

    fetch("/api/auth/me", { credentials: "same-origin" })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
            if (data && data.authenticated && data.user) {
                const role = String(data.user.role || "").toLowerCase();
                const isAdmin = Boolean(data.is_admin) || role === "admin" || role === "super_admin";
                containers.forEach(c => renderUser(c, data.user, isAdmin));
            }
        })
        .catch(() => {
            // Silently keep guest links if opened statically without backend
        });
})();
