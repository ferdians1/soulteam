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
        button.setAttribute("aria-pressed", String(isDark));
        button.setAttribute(
            "aria-label",
            isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"
        );
        const label = button.querySelector("[data-theme-label]");
        if (label) {
            label.textContent = isDark ? "Light Mode" : "Dark Mode";
        }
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

const projectLightbox = document.getElementById("projectLightbox");

if (projectLightbox) {
    const lightboxImage = projectLightbox.querySelector("[data-lightbox-image]");
    const lightboxCaption = projectLightbox.querySelector("[data-lightbox-caption]");
    const closeButton = projectLightbox.querySelector("[data-lightbox-close]");
    let imageOpener = null;

    document.querySelectorAll("[data-project-image]").forEach(button => {
        button.addEventListener("click", () => {
            const image = button.querySelector("img");
            const title = button.closest(".project-card").querySelector("h2");

            if (!image || !title) {
                return;
            }

            imageOpener = button;
            lightboxImage.src = image.currentSrc || image.src;
            lightboxImage.alt = image.alt;
            lightboxCaption.textContent = title.textContent;
            projectLightbox.showModal();
            closeButton.focus();
        });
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
