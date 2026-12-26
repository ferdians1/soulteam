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
