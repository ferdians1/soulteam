const menuButton = document.getElementById("menuButton");
const mobileNav = document.getElementById("mobileNav");
const mobileLinks = document.querySelectorAll(".mobile-nav a");

function setMenuOpen(isOpen) {
    mobileNav.classList.toggle("is-open", isOpen);
    menuButton.classList.toggle("is-open", isOpen);
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Tutup menu" : "Buka menu");
}

menuButton.addEventListener("click", () => {
    setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true");
});

mobileLinks.forEach(link => {
    link.addEventListener("click", () => setMenuOpen(false));
});

document.addEventListener("click", event => {
    if (
        menuButton.getAttribute("aria-expanded") === "true" &&
        event.target instanceof Node &&
        !mobileNav.contains(event.target) &&
        !menuButton.contains(event.target)
    ) {
        setMenuOpen(false);
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
        setMenuOpen(false);
        menuButton.focus();
    }
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 700) {
        setMenuOpen(false);
    }
});

const revealElements = document.querySelectorAll(
    ".section-heading, .about-grid, .skill-card, .project-card, .contact-box"
);

if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("visible");
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.15 });

    revealElements.forEach((element, index) => {
        if (element.matches(".skill-card, .project-card")) {
            element.style.setProperty("--reveal-delay", `${(index % 3) * 90}ms`);
        }

        element.classList.add("reveal");
        revealObserver.observe(element);
    });
} else {
    revealElements.forEach(element => element.classList.add("visible"));
}

const skillCards = document.querySelectorAll(".skill-card");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (finePointer.matches && !reducedMotion.matches) {
    skillCards.forEach(card => {
        card.addEventListener("pointermove", event => {
            if (event.pointerType === "touch") {
                return;
            }

            const bounds = card.getBoundingClientRect();
            const horizontalPosition = (event.clientX - bounds.left) / bounds.width - 0.5;
            const verticalPosition = (event.clientY - bounds.top) / bounds.height - 0.5;

            card.style.setProperty("--cursor-offset-x", `${(-horizontalPosition * 28).toFixed(1)}px`);
            card.style.setProperty("--cursor-offset-y", `${(-verticalPosition * 20).toFixed(1)}px`);
        });

        card.addEventListener("pointerleave", () => {
            card.style.removeProperty("--cursor-offset-x");
            card.style.removeProperty("--cursor-offset-y");
        });
    });
}

const sections = document.querySelectorAll("main section[id]");
const navLinks = document.querySelectorAll(".desktop-nav a");

function updateActiveLink() {
    let current = sections[0].id;
    const activationPoint = window.scrollY + document.querySelector(".navbar").offsetHeight + 84;

    sections.forEach(section => {
        if (activationPoint >= section.offsetTop) {
            current = section.id;
        }
    });

    [...navLinks, ...mobileLinks].forEach(link => {
        const isCurrent = link.getAttribute("href") === `#${current}`;
        link.classList.toggle("active", isCurrent);

        if (isCurrent) {
            link.setAttribute("aria-current", "location");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

window.addEventListener("scroll", updateActiveLink, { passive: true });
updateActiveLink();

const typewriterSection = document.querySelector("#about");

function collectTypewriterCharacters(node, isEmphasized, characters) {
    node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
            Array.from(child.textContent).forEach(character => {
                characters.push({ character, isEmphasized });
            });
        } else {
            collectTypewriterCharacters(
                child,
                isEmphasized || child.nodeName === "EM",
                characters
            );
        }
    });
}

const typewriterItems = Array.from(document.querySelectorAll("[data-typewriter]"))
    .map(paragraph => {
        const textElement = paragraph.querySelector("[data-typewriter-text]");

        if (!textElement) {
            return null;
        }

        const characters = [];
        collectTypewriterCharacters(textElement, false, characters);
        const accessibleText = characters
            .map(({ character }) => character)
            .join("")
            .trim()
            .replace(/\s+/g, " ");
        const sourceContent = Array.from(textElement.childNodes, node => node.cloneNode(true));
        paragraph.setAttribute("aria-label", accessibleText);

        return { paragraph, textElement, characters, sourceContent };
    })
    .filter(Boolean);

if (
    typewriterSection &&
    typewriterItems.length > 0 &&
    "IntersectionObserver" in window &&
    !reducedMotion.matches
) {
    const typingTimeouts = new Set();

    typewriterItems.forEach(({ textElement }) => {
        textElement.replaceChildren();
    });

    function scheduleTyping(callback, delay) {
        const timeout = window.setTimeout(() => {
            typingTimeouts.delete(timeout);
            callback();
        }, delay);
        typingTimeouts.add(timeout);
    }

    function completeTyping() {
        typingTimeouts.forEach(timeout => window.clearTimeout(timeout));
        typingTimeouts.clear();
        typewriterItems.forEach(({ paragraph, textElement, sourceContent }) => {
            textElement.replaceChildren(...sourceContent.map(node => node.cloneNode(true)));
            paragraph.classList.remove("is-typing");
        });
    }

    function typeParagraph(index) {
        const item = typewriterItems[index];

        if (!item) {
            return;
        }

        let characterIndex = 0;
        let currentEmphasis = null;
        let currentContainer = item.textElement;
        let currentTextNode = null;
        item.paragraph.classList.add("is-typing");

        function appendCharacter(token) {
            if (token.isEmphasized !== currentEmphasis) {
                currentEmphasis = token.isEmphasized;
                currentContainer = currentEmphasis
                    ? document.createElement("em")
                    : item.textElement;

                if (currentEmphasis) {
                    item.textElement.append(currentContainer);
                }

                currentTextNode = null;
            }

            if (!currentTextNode) {
                currentTextNode = document.createTextNode("");
                currentContainer.append(currentTextNode);
            }

            currentTextNode.appendData(token.character);
        }

        function typeNextCharacter() {
            if (reducedMotion.matches) {
                completeTyping();
                return;
            }

            if (characterIndex >= item.characters.length) {
                item.paragraph.classList.remove("is-typing");
                scheduleTyping(() => typeParagraph(index + 1), 260);
                return;
            }

            const token = item.characters[characterIndex];
            appendCharacter(token);
            characterIndex += 1;
            scheduleTyping(typeNextCharacter, /[,.]/.test(token.character) ? 110 : 26);
        }

        typeNextCharacter();
    }

    const typewriterObserver = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) {
            typewriterObserver.disconnect();
            typeParagraph(0);
        }
    }, { threshold: 0.25 });

    typewriterObserver.observe(typewriterSection);

    if (typeof reducedMotion.addEventListener === "function") {
        reducedMotion.addEventListener("change", event => {
            if (event.matches) {
                typewriterObserver.disconnect();
                completeTyping();
            }
        });
    } else {
        reducedMotion.addListener(event => {
            if (event.matches) {
                typewriterObserver.disconnect();
                completeTyping();
            }
        });
    }
}

const projectCarousel = document.querySelector("[data-project-carousel]");

if (projectCarousel && projectCarousel.querySelector(".project-card")) {
    const projectTrack = projectCarousel.querySelector(".project-grid");
    const projectCards = Array.from(projectTrack.querySelectorAll(".project-card"));
    const previousButton = projectCarousel.querySelector("[data-project-previous]");
    const nextButton = projectCarousel.querySelector("[data-project-next]");
    let activeProjectIndex = 0;
    let autoplayTimer;
    let isTransitioning = false;
    let isVisible = false;

    function updateAutoplay() {
        window.clearInterval(autoplayTimer);

        if (!isVisible || document.hidden || reducedMotion.matches || projectCards.length < 2) {
            return;
        }

        autoplayTimer = window.setInterval(() => {
            moveCarousel(1);
        }, 5500);
    }

    function setCardPositions() {
        projectCards.forEach((card, index) => {
            const relativeIndex = (index - activeProjectIndex + projectCards.length) % projectCards.length;
            let position = "is-hidden";

            if (relativeIndex === 0) {
                position = "is-center";
            } else if (relativeIndex === 1) {
                position = "is-right";
            } else if (relativeIndex === projectCards.length - 1) {
                position = "is-left";
            }

            card.classList.remove("is-center", "is-left", "is-right", "is-hidden");
            card.classList.add(position);
            card.setAttribute("aria-hidden", String(position !== "is-center"));
        });
    }

    function finishTransition(direction) {
        projectCarousel.classList.add("is-resetting");
        projectCarousel.classList.remove(
            direction > 0 ? "is-moving-left" : "is-moving-right"
        );
        activeProjectIndex = (activeProjectIndex + direction + projectCards.length) % projectCards.length;
        setCardPositions();
        projectTrack.offsetWidth;

        window.requestAnimationFrame(() => {
            projectCarousel.classList.remove("is-resetting");
            isTransitioning = false;
            updateAutoplay();
        });
    }

    function moveCarousel(direction) {
        if (isTransitioning || projectCards.length < 2) {
            return;
        }

        window.clearInterval(autoplayTimer);
        isTransitioning = true;
        projectCarousel.classList.add(direction > 0 ? "is-moving-left" : "is-moving-right");

        if (reducedMotion.matches) {
            finishTransition(direction);
        } else {
            window.setTimeout(() => finishTransition(direction), 1300);
        }
    }

    function handleSwipe(event) {
        if (swipeStartX === null) {
            return;
        }

        const swipeDistance = event.clientX - swipeStartX;
        swipeStartX = null;

        if (Math.abs(swipeDistance) > 45) {
            moveCarousel(swipeDistance < 0 ? 1 : -1);
        }
    }

    previousButton.addEventListener("click", () => {
        moveCarousel(-1);
    });

    nextButton.addEventListener("click", () => {
        moveCarousel(1);
    });

    let swipeStartX = null;

    projectTrack.addEventListener("pointerdown", event => {
        swipeStartX = event.pointerType === "touch" ? event.clientX : null;
    });

    projectTrack.addEventListener("pointerup", handleSwipe);
    projectTrack.addEventListener("pointercancel", () => {
        swipeStartX = null;
    });

    document.addEventListener("visibilitychange", updateAutoplay);
    if (typeof reducedMotion.addEventListener === "function") {
        reducedMotion.addEventListener("change", updateAutoplay);
    } else {
        reducedMotion.addListener(updateAutoplay);
    }

    previousButton.disabled = projectCards.length < 2;
    nextButton.disabled = projectCards.length < 2;
    setCardPositions();

    if ("IntersectionObserver" in window) {
        const carouselObserver = new IntersectionObserver(entries => {
            isVisible = entries[0].isIntersecting;
            updateAutoplay();
        }, { threshold: 0.2 });

        carouselObserver.observe(projectCarousel);
    } else {
        isVisible = true;
        updateAutoplay();
    }
}
