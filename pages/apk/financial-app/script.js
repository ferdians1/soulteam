const previewDialog = document.querySelector(".app-preview-dialog");
const previewDialogImage = previewDialog.querySelector("img");
const previewTitle = previewDialog.querySelector("[data-preview-title]");
const previewCounter = previewDialog.querySelector("[data-preview-counter]");
const previewButtons = document.querySelectorAll("[data-open-preview]");
const galleryMainButton = document.querySelector("[data-gallery-main]");
const galleryMainImage = galleryMainButton.querySelector("img");
const galleryThumbnails = document.querySelectorAll("[data-gallery-thumbnail]");
const closePreviewButton = document.querySelector("[data-close-preview]");
const previousPreviewButton = previewDialog.querySelector("[data-preview-previous]");
const nextPreviewButton = previewDialog.querySelector("[data-preview-next]");
const expandPreviewButton = previewDialog.querySelector("[data-preview-expand]");
let previewOpener = null;

const selectGalleryImage = index => {
    const galleryIndex = (index + galleryThumbnails.length) % galleryThumbnails.length;
    const thumbnail = galleryThumbnails[galleryIndex];
    const { imageSrc, imageAlt, imageLabel, imageTitle } = thumbnail.dataset;

    galleryMainImage.src = imageSrc;
    galleryMainImage.alt = imageAlt;
    galleryMainButton.dataset.previewSrc = imageSrc;
    galleryMainButton.dataset.previewAlt = imageAlt;
    galleryMainButton.dataset.previewTitle = imageTitle;
    galleryMainButton.dataset.previewCounter = `${galleryIndex + 1} dari ${galleryThumbnails.length}`;
    galleryMainButton.dataset.galleryIndex = String(galleryIndex);
    galleryMainButton.setAttribute("aria-label", `Perbesar ${imageLabel}`);
    galleryThumbnails.forEach((item, itemIndex) => {
        item.setAttribute("aria-pressed", String(itemIndex === galleryIndex));
    });
};

const syncPreviewWithGallery = () => {
    previewDialogImage.src = galleryMainButton.dataset.previewSrc;
    previewDialogImage.alt = galleryMainButton.dataset.previewAlt;
    previewTitle.textContent = galleryMainButton.dataset.previewTitle;
    previewCounter.textContent = galleryMainButton.dataset.previewCounter;
};

const navigateGallery = direction => {
    const currentIndex = Number(galleryMainButton.dataset.galleryIndex);
    selectGalleryImage(currentIndex + direction);
    syncPreviewWithGallery();
};

galleryThumbnails.forEach((thumbnail, index) => {
    thumbnail.addEventListener("click", () => {
        selectGalleryImage(index);
    });
});

previewButtons.forEach(button => {
    button.addEventListener("click", () => {
        const isGalleryPreview = button.hasAttribute("data-gallery-main");
        previewOpener = button;
        previewDialog.classList.toggle("is-gallery", isGalleryPreview);
        previewDialog.classList.toggle("is-standalone", !isGalleryPreview);
        previewDialog.classList.toggle(
            "is-single-image",
            isGalleryPreview && galleryThumbnails.length === 1
        );
        if (isGalleryPreview) {
            selectGalleryImage(Number(button.dataset.galleryIndex));
            syncPreviewWithGallery();
        } else {
            previewDialogImage.src = button.dataset.previewSrc;
            previewDialogImage.alt = button.dataset.previewAlt;
            previewTitle.textContent = button.dataset.previewTitle;
            previewCounter.textContent = "";
        }
        previewDialog.classList.remove("is-expanded");
        expandPreviewButton.setAttribute("aria-pressed", "false");
        expandPreviewButton.setAttribute("aria-label", "Perbesar pratinjau");
        previewDialog.showModal();
        closePreviewButton.focus();
    });
});

previousPreviewButton.addEventListener("click", () => {
    navigateGallery(-1);
});

nextPreviewButton.addEventListener("click", () => {
    navigateGallery(1);
});

expandPreviewButton.addEventListener("click", () => {
    const expanded = previewDialog.classList.toggle("is-expanded");
    expandPreviewButton.setAttribute("aria-pressed", String(expanded));
    expandPreviewButton.setAttribute(
        "aria-label",
        expanded ? "Kembalikan ukuran pratinjau" : "Perbesar pratinjau"
    );
});

closePreviewButton.addEventListener("click", () => {
    previewDialog.close();
});

document.addEventListener("keydown", event => {
    if (!previewDialog.open) {
        return;
    }

    if (event.key === "Escape") {
        event.preventDefault();
        previewDialog.close();
    } else if (event.key === "ArrowLeft"
        && previewDialog.classList.contains("is-gallery")
        && galleryThumbnails.length > 1) {
        event.preventDefault();
        navigateGallery(-1);
    } else if (event.key === "ArrowRight"
        && previewDialog.classList.contains("is-gallery")
        && galleryThumbnails.length > 1) {
        event.preventDefault();
        navigateGallery(1);
    }
}, true);

previewDialog.addEventListener("cancel", event => {
    event.preventDefault();
    previewDialog.close();
});

previewDialog.addEventListener("click", event => {
    if (event.target === previewDialog) {
        previewDialog.close();
    }
});

previewDialog.addEventListener("close", () => {
    previewDialog.classList.remove("is-expanded", "is-gallery", "is-standalone", "is-single-image");
    expandPreviewButton.setAttribute("aria-pressed", "false");
    expandPreviewButton.setAttribute("aria-label", "Perbesar pratinjau");
    previewOpener?.focus();
});

document.addEventListener("contextmenu", event => {
    if (event.target instanceof Element && event.target.closest(".app-preview-button, .app-gallery-thumbnail, .app-preview-dialog")) {
        event.preventDefault();
    }
});

document.addEventListener("dragstart", event => {
    if (event.target instanceof Element && event.target.closest(".app-preview-button, .app-gallery-thumbnail, .app-preview-dialog")) {
        event.preventDefault();
    }
});
