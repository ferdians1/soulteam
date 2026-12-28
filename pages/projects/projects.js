const THEME_STORAGE_KEY = "soulteam_projects_theme";
const themeToggleButtons = document.querySelectorAll("[data-theme-toggle]");
const themeMeta = document.querySelector('meta[name="theme-color"]');

function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";

    if (themeMeta) {
        themeMeta.setAttribute("content", isDark ? "#020b14" : "#f5f8fc");
    }

    themeToggleButtons.forEach(button => {
        button.setAttribute("aria-checked", String(isDark));
        button.setAttribute(
            "aria-label",
            isDark ? "Nonaktifkan mode gelap" : "Aktifkan mode gelap"
        );
    });
}

applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");

themeToggleButtons.forEach(button => {
    button.addEventListener("click", () => {
        const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        applyTheme(nextTheme);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
            // Ignore storage errors (e.g., private mode restrictions)
        }
    });
});

// ==================================================
// LIGHTBOX (Event delegation so dynamic cards work)
// ==================================================

const projectLightbox = document.getElementById("projectLightbox");
let imageOpener = null;

if (projectLightbox) {
    const lightboxImage = projectLightbox.querySelector("[data-lightbox-image]");
    const lightboxCaption = projectLightbox.querySelector("[data-lightbox-caption]");
    const closeButton = projectLightbox.querySelector("[data-lightbox-close]");

    document.addEventListener("click", event => {
        const target = event.target instanceof Element ? event.target.closest("[data-project-image]") : null;
        if (!target) return;

        const image = target.querySelector("img");
        const card = target.closest(".project-card");
        const title = card ? card.querySelector("h2") : null;
        if (!image || !title) return;

        imageOpener = target;
        lightboxImage.src = image.currentSrc || image.src;
        lightboxImage.alt = image.alt;
        lightboxCaption.textContent = title.textContent;
        projectLightbox.showModal();
        closeButton.focus();

        const appId = card && card.getAttribute("data-app-id");
        if (appId) {
            fetch(`/api/store/apps/${encodeURIComponent(appId)}/view`, { method: "POST" }).catch(() => {});
        }
    });

    closeButton.addEventListener("click", () => {
        projectLightbox.close();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && projectLightbox.open) {
            event.preventDefault();
            projectLightbox.close();
        }
    }, true);

    projectLightbox.addEventListener("click", event => {
        if (event.target === projectLightbox) {
            projectLightbox.close();
        }
    });

    projectLightbox.addEventListener("close", () => {
        lightboxImage.removeAttribute("src");
        lightboxImage.alt = "";
        if (imageOpener?.isConnected) {
            imageOpener.focus();
        }
    });

    document.addEventListener("contextmenu", event => {
        if (event.target instanceof Element && event.target.closest("[data-project-image], .project-lightbox")) {
            event.preventDefault();
        }
    });

    document.addEventListener("dragstart", event => {
        if (event.target instanceof Element && event.target.closest("[data-project-image], .project-lightbox")) {
            event.preventDefault();
        }
    });
}

// ==================================================
// LIVE STORE CATALOG & CHECKOUT CONNECTED TO BACKEND
// ==================================================

(() => {
    const grid = document.querySelector(".project-grid");
    if (!grid) return;

    let currentUser = null;
    let activeApp = null;

    function formatIDR(amount) {
        return new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0
        }).format(Math.round(Number(amount) || 0));
    }

    function formatAppPrice(app) {
        if (app.priceTbd) return "Harga segera";
        if (app.isFree) return "Gratis";
        return formatIDR(app.effectivePrice);
    }

    function ensureCheckoutDialog() {
        let dialog = document.getElementById("storeCheckoutDialog");
        if (dialog) return dialog;

        dialog = document.createElement("dialog");
        dialog.id = "storeCheckoutDialog";
        dialog.className = "store-checkout-dialog";
        dialog.setAttribute("aria-label", "Pembelian Aplikasi SOULL");
        dialog.innerHTML = `
            <div class="store-checkout-card">
                <div class="store-checkout-header">
                    <div>
                        <small id="coCategory">SOULL STORE</small>
                        <h3 id="coAppName">Nama Aplikasi</h3>
                    </div>
                    <button type="button" class="store-checkout-close" data-co-close aria-label="Tutup">&times;</button>
                </div>
                <div id="coBody"></div>
            </div>
        `;
        document.body.appendChild(dialog);

        dialog.addEventListener("click", event => {
            if (event.target === dialog || (event.target instanceof Element && event.target.closest("[data-co-close]"))) {
                dialog.close();
            }
        });
        return dialog;
    }

    function openAppDetailModal(app) {
        const dialog = ensureCheckoutDialog();
        dialog.querySelector("#coCategory").textContent = app.categoryName || app.platform || "SOULL APP";
        dialog.querySelector("#coAppName").textContent = app.name;
        const body = dialog.querySelector("#coBody");
        body.innerHTML = "";

        const desc = document.createElement("p");
        desc.className = "co-summary";
        desc.textContent = app.description || app.tagline || "Aplikasi buatan SOULL Team.";
        body.appendChild(desc);

        if (Array.isArray(app.features) && app.features.length > 0) {
            const heading = document.createElement("h4");
            heading.className = "co-subheading";
            heading.textContent = "Fitur Utama";
            body.appendChild(heading);

            const list = document.createElement("ul");
            list.className = "co-features";
            app.features.forEach(feat => {
                const li = document.createElement("li");
                li.textContent = feat;
                list.appendChild(li);
            });
            body.appendChild(list);
        }

        const footer = document.createElement("div");
        footer.className = "co-footer-row";
        const priceEl = document.createElement("strong");
        priceEl.className = "co-price-big";
        priceEl.textContent = formatAppPrice(app);
        footer.appendChild(priceEl);

        if (app.canPurchase) {
            const buyBtn = document.createElement("button");
            buyBtn.type = "button";
            buyBtn.className = "co-btn-primary";
            buyBtn.textContent = app.isFree ? "Ambil Gratis" : "Lanjut Pembelian";
            buyBtn.addEventListener("click", () => openCheckoutModal(app));
            footer.appendChild(buyBtn);
        }

        body.appendChild(footer);
        dialog.showModal();
    }

    function openCheckoutModal(app) {
        activeApp = app;
        const dialog = ensureCheckoutDialog();
        dialog.querySelector("#coCategory").textContent = "CHECKOUT SOULL STORE";
        dialog.querySelector("#coAppName").textContent = `${app.name} — ${formatAppPrice(app)}`;
        const body = dialog.querySelector("#coBody");
        body.innerHTML = "";

        const form = document.createElement("form");
        form.className = "co-form";

        const errBox = document.createElement("div");
        errBox.className = "co-alert is-hidden";
        form.appendChild(errBox);

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.required = true;
        nameInput.placeholder = "Nama lengkap Anda";
        nameInput.value = (currentUser && currentUser.full_name) || "";

        const emailInput = document.createElement("input");
        emailInput.type = "email";
        emailInput.required = true;
        emailInput.placeholder = "email@domain.com";
        emailInput.value = (currentUser && currentUser.email) || "";

        const cityInput = document.createElement("input");
        cityInput.type = "text";
        cityInput.placeholder = "Kota / Domisili (opsional)";

        const fields = [
            { label: "Nama Lengkap", el: nameInput },
            { label: "Email Penerima Lisensi", el: emailInput },
            { label: "Kota (Opsional)", el: cityInput }
        ];

        fields.forEach(({ label, el }) => {
            const wrap = document.createElement("label");
            wrap.className = "co-field";
            const span = document.createElement("span");
            span.textContent = label;
            wrap.append(span, el);
            form.appendChild(wrap);
        });

        let methodSelect = null;
        if (!app.isFree) {
            const wrap = document.createElement("label");
            wrap.className = "co-field";
            const span = document.createElement("span");
            span.textContent = "Metode Pembayaran";
            methodSelect = document.createElement("select");
            methodSelect.required = true;
            (app.paymentChannels || []).forEach(ch => {
                const opt = document.createElement("option");
                opt.value = ch.id;
                opt.textContent = `${ch.label} (${ch.accountHolder})`;
                methodSelect.appendChild(opt);
            });
            wrap.append(span, methodSelect);
            form.appendChild(wrap);
        }

        const submitBtn = document.createElement("button");
        submitBtn.type = "submit";
        submitBtn.className = "co-btn-primary co-btn-full";
        submitBtn.textContent = app.isFree ? "Konfirmasi & Ambil Aplikasi" : "Buat Invoice Pembayaran";
        form.appendChild(submitBtn);

        form.addEventListener("submit", async event => {
            event.preventDefault();
            errBox.classList.add("is-hidden");
            submitBtn.disabled = true;
            submitBtn.textContent = "Memproses pesanan...";

            try {
                const res = await fetch("/api/store/orders", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({
                        appId: activeApp.id,
                        buyerName: nameInput.value.trim(),
                        buyerEmail: emailInput.value.trim(),
                        buyerCity: cityInput.value.trim(),
                        paymentMethod: methodSelect ? methodSelect.value : "free"
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.order) {
                    errBox.textContent = data.error || "Gagal membuat pesanan.";
                    errBox.classList.remove("is-hidden");
                    submitBtn.disabled = false;
                    submitBtn.textContent = app.isFree ? "Konfirmasi & Ambil Aplikasi" : "Buat Invoice Pembayaran";
                    return;
                }

                renderOrderConfirmation(body, data.order, emailInput.value.trim());
            } catch {
                errBox.textContent = "Tidak dapat terhubung ke server.";
                errBox.classList.remove("is-hidden");
                submitBtn.disabled = false;
                submitBtn.textContent = app.isFree ? "Konfirmasi & Ambil Aplikasi" : "Buat Invoice Pembayaran";
            }
        });

        body.appendChild(form);
        if (!dialog.open) dialog.showModal();
    }

    function renderOrderConfirmation(container, order, buyerEmail) {
        container.innerHTML = "";
        const box = document.createElement("div");
        box.className = "co-receipt";

        const statusBadge = document.createElement("div");
        statusBadge.className = `co-status ${order.status === "paid" ? "is-paid" : "is-pending"}`;
        statusBadge.textContent = order.status === "paid"
            ? "Pesanan Berhasil — Siap Diunduh"
            : "Invoice Dibuat — Menunggu Pembayaran";
        box.appendChild(statusBadge);

        const inv = document.createElement("div");
        inv.className = "co-invoice-code";
        inv.textContent = order.invoiceNumber;
        box.appendChild(inv);

        const amountRow = document.createElement("p");
        amountRow.className = "co-summary";
        amountRow.textContent = `Total Pembayaran: ${formatIDR(order.grossAmount)}`;
        box.appendChild(amountRow);

        if (order.paymentChannel) {
            const payBox = document.createElement("div");
            payBox.className = "co-bank-box";
            payBox.innerHTML = `
                <div><strong>${order.paymentChannel.label}</strong></div>
                <div>Atas Nama: <strong></strong></div>
                <div>No. Rekening / Akun: <strong class="co-mono"></strong></div>
            `;
            payBox.querySelectorAll("strong")[1].textContent = order.paymentChannel.accountHolder;
            payBox.querySelectorAll("strong")[2].textContent = order.paymentChannel.accountNumber;
            if (order.paymentChannel.instructions) {
                const note = document.createElement("p");
                note.className = "co-note";
                note.textContent = order.paymentChannel.instructions;
                payBox.appendChild(note);
            }
            box.appendChild(payBox);

            const hint = document.createElement("p");
            hint.className = "co-note";
            hint.textContent = "Setelah transfer, admin SOULL akan memverifikasi mutasi pada Panel Admin dan menandai invoice Anda Lunas.";
            box.appendChild(hint);
        }

        if (order.canDownload) {
            const dlLink = document.createElement("a");
            dlLink.className = "co-btn-primary co-btn-full";
            dlLink.href = `/api/store/orders/${encodeURIComponent(order.invoiceNumber)}/download?email=${encodeURIComponent(buyerEmail)}`;
            dlLink.textContent = "Unduh Paket Aplikasi";
            box.appendChild(dlLink);
        }

        container.appendChild(box);
    }

    function createCardElement(app, idx) {
        const article = document.createElement("article");
        article.className = "project-card";
        article.setAttribute("data-app-id", app.id);

        const coverSrc = (app.screenshots && app.screenshots[0]) || app.iconUrl || "/assets/logo.png";

        const imgBtn = document.createElement("button");
        imgBtn.className = "project-image";
        imgBtn.type = "button";
        imgBtn.setAttribute("data-project-image", "");
        imgBtn.setAttribute("aria-label", `Lihat gambar penuh ${app.name}`);

        const img = document.createElement("img");
        img.src = coverSrc;
        img.alt = `Tampilan aplikasi ${app.name}`;
        img.loading = "lazy";
        img.decoding = "async";
        img.draggable = false;
        imgBtn.appendChild(img);

        const content = document.createElement("div");
        content.className = "project-content";

        const header = document.createElement("div");
        header.className = "project-header";
        const catSmall = document.createElement("small");
        catSmall.textContent = app.categoryName || app.platform || "SOULL APP";
        const numDiv = document.createElement("div");
        numDiv.className = "project-number";
        numDiv.textContent = app.displayOrder || String(idx + 1).padStart(2, "0");
        header.append(catSmall, numDiv);

        const title = document.createElement("h2");
        title.textContent = app.name;

        const desc = document.createElement("p");
        desc.className = "project-description";
        desc.textContent = app.tagline || app.description || "";

        const cart = document.createElement("div");
        cart.className = "project-cart";

        const actions = document.createElement("div");
        actions.className = "project-cart-actions";

        const viewEl = app.detailUrl ? document.createElement("a") : document.createElement("button");
        viewEl.className = "project-action project-action--view";
        if (app.detailUrl) {
            viewEl.href = app.detailUrl;
            viewEl.target = "_blank";
            viewEl.rel = "noopener noreferrer";
            viewEl.addEventListener("click", () => {
                fetch(`/api/store/apps/${encodeURIComponent(app.id)}/view`, { method: "POST" }).catch(() => {});
            });
        } else {
            viewEl.type = "button";
            viewEl.addEventListener("click", () => {
                fetch(`/api/store/apps/${encodeURIComponent(app.id)}/view`, { method: "POST" }).catch(() => {});
                openAppDetailModal(app);
            });
        }
        viewEl.setAttribute("aria-label", `Lihat rincian ${app.name}`);
        viewEl.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"></path>
                <circle cx="12" cy="12" r="2.7"></circle>
            </svg>
            <span>View</span>
        `;

        const buyBtn = document.createElement("button");
        buyBtn.className = "project-action project-action--buy";
        buyBtn.type = "button";
        buyBtn.disabled = !app.canPurchase;
        buyBtn.setAttribute(
            "aria-label",
            app.canPurchase ? `Beli aplikasi ${app.name}` : `Pembelian ${app.name} belum tersedia`
        );
        buyBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 1.9-1.4L21 9H6"></path>
                <circle cx="10" cy="20" r="1"></circle>
                <circle cx="18" cy="20" r="1"></circle>
            </svg>
            <span>${app.isFree ? "Ambil gratis" : "Beli aplikasi"}</span>
        `;
        if (app.canPurchase) {
            buyBtn.addEventListener("click", () => openCheckoutModal(app));
        }

        actions.append(viewEl, buyBtn);

        const priceP = document.createElement("p");
        priceP.className = "project-price";
        priceP.setAttribute("data-project-price", "");
        const priceLabel = document.createElement("span");
        priceLabel.textContent = "Harga";
        const priceStrong = document.createElement("strong");
        priceStrong.textContent = formatAppPrice(app);
        priceP.append(priceLabel, priceStrong);

        cart.append(actions, priceP);
        content.append(header, title, desc, cart);
        article.append(imgBtn, content);
        return article;
    }

    // Load current user for checkout prefill
    fetch("/api/auth/me", { credentials: "same-origin" })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
            if (data && data.authenticated && data.user) {
                currentUser = data.user;
            }
        })
        .catch(() => {});

    // Hydrate project grid from live PostgreSQL catalog
    fetch("/api/store/apps", { credentials: "same-origin" })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
            if (!data || !Array.isArray(data.apps) || data.apps.length === 0) {
                return; // Keep static fallback cards
            }
            grid.innerHTML = "";
            data.apps.forEach((app, index) => {
                grid.appendChild(createCardElement(app, index));
            });
        })
        .catch(() => {
            // Keep static fallback cards if offline
        });
})();
