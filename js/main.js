/**
 * Verdant Cuts — UI Interactions, GSAP Scroll Animations, Tilt Cards & Pre-Registration Flow
 */
(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;

  // Footer year
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Sticky Header Shadow + Active Nav Tracking
  const header = document.getElementById("site-header");
  const navLinks = document.querySelectorAll(".nav-link");
  const sections = document.querySelectorAll("main section[id]");

  function onScrollHeader() {
    if (!header) return;
    header.classList.toggle("scrolled", window.scrollY > 24);
  }
  window.addEventListener("scroll", onScrollHeader, { passive: true });
  onScrollHeader();

  if ("IntersectionObserver" in window && sections.length) {
    const navObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("id");
          navLinks.forEach(function (link) {
            link.classList.toggle("active", link.getAttribute("href") === "#" + id);
          });
        });
      },
      { rootMargin: "-35% 0px -50% 0px", threshold: 0.01 }
    );
    sections.forEach(function (sec) {
      navObserver.observe(sec);
    });
  }

  // Mobile Drawer Navigation
  const navToggle = document.getElementById("nav-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const mobileLinks = document.querySelectorAll(".mobile-nav-link");

  function setDrawerOpen(open) {
    if (!navToggle || !mobileDrawer) return;
    navToggle.setAttribute("aria-expanded", String(open));
    mobileDrawer.hidden = !open;
  }

  if (navToggle && mobileDrawer) {
    navToggle.addEventListener("click", function () {
      const isOpen = navToggle.getAttribute("aria-expanded") === "true";
      setDrawerOpen(!isOpen);
    });

    mobileLinks.forEach(function (link) {
      link.addEventListener("click", function () {
        setDrawerOpen(false);
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        closeOrderModal();
      }
    });
  }

  // Subtle 3D Hover Tilt for Showcase & Product Cards (Desktop only)
  if (!isTouchDevice && !prefersReducedMotion) {
    document.querySelectorAll("[data-tilt]").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        const rotateY = px * 7;
        const rotateX = -py * 7;
        card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-6px)`;
      });
      card.addEventListener("pointerleave", function () {
        card.style.transform = "";
      });
    });
  }

  // GSAP ScrollTrigger Animations (keep opacity visible so fast jumps never leave elements faded)
  if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined" && !prefersReducedMotion) {
    gsap.registerPlugin(ScrollTrigger);

    gsap.from(".hero-content > *", {
      y: 22,
      duration: 0.7,
      stagger: 0.08,
      ease: "power3.out",
      clearProps: "transform"
    });

    gsap.from(".hero-showcase-card", {
      scale: 0.96,
      duration: 0.85,
      delay: 0.15,
      ease: "power3.out",
      clearProps: "transform"
    });

    gsap.from(".butcher-copy > *", {
      y: 22,
      duration: 0.65,
      stagger: 0.08,
      ease: "power2.out",
      clearProps: "transform",
      scrollTrigger: {
        trigger: "#butcher-craft",
        start: "top 85%",
        once: true
      }
    });

    gsap.from(".product-card", {
      y: 26,
      duration: 0.6,
      stagger: 0.07,
      ease: "power2.out",
      clearProps: "transform",
      scrollTrigger: {
        trigger: ".products-grid",
        start: "top 86%",
        once: true
      }
    });

    gsap.from(".pillar-card", {
      y: 20,
      duration: 0.55,
      stagger: 0.08,
      ease: "power2.out",
      clearProps: "transform",
      scrollTrigger: {
        trigger: ".pillars-grid",
        start: "top 88%",
        once: true
      }
    });

    gsap.from(".qr-card", {
      y: 22,
      duration: 0.65,
      ease: "power2.out",
      clearProps: "transform",
      scrollTrigger: {
        trigger: "#qr-section",
        start: "top 88%",
        once: true
      }
    });
  }

  // Interactive Pre-Registration Order Modal & Toast
  const orderModal = document.getElementById("order-modal");
  const modalCloseBtn = document.getElementById("order-modal-close");
  const orderForm = document.getElementById("order-form");
  const productSelect = document.getElementById("order-product");
  const qtyNumInput = document.getElementById("order-qty-num");
  const quantitySelect = document.getElementById("order-quantity");
  const dateInput = document.getElementById("order-date");
  const prepSelect = document.getElementById("order-prep");
  const nameInput = document.getElementById("order-name");
  const phoneInput = document.getElementById("order-phone");
  const notesInput = document.getElementById("order-notes");
  const modalWhatsappLink = document.getElementById("modal-whatsapp-link");
  const toastEl = document.getElementById("toast");

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function initDateField() {
    if (!dateInput) return;
    const today = getTodayISO();
    dateInput.min = today;
    if (!dateInput.value) {
      dateInput.value = today;
    }
  }
  initDateField();

  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 5200);
  }

  function updateWhatsAppHref() {
    if (!modalWhatsappLink || !productSelect) return;
    const product = productSelect.value || "கோழி இறைச்சி";
    const count = qtyNumInput && qtyNumInput.value ? qtyNumInput.value : "1";
    const weight = quantitySelect ? quantitySelect.value : "500 கிராம்";
    const regDate = dateInput && dateInput.value ? dateInput.value : getTodayISO();
    const prep = prepSelect ? prepSelect.value : "சுத்தம் செய்தது";
    const cname = nameInput && nameInput.value ? nameInput.value : "வாடிக்கையாளர்";
    const notes = notesInput && notesInput.value ? " | குறிப்பு: " + notesInput.value : "";
    const msg = `வணக்கம் வெர்டன்ட் கட்ஸ்! முன்பதிவு விவரம்: ${product} - அளவு: ${count} x ${weight} (${prep}), தேதி: ${regDate}, பெயர்: ${cname}${notes}`;
    modalWhatsappLink.href = "https://wa.me/919042287734?text=" + encodeURIComponent(msg);
  }

  function openOrderModal(selectedProduct) {
    if (!orderModal) return;
    setDrawerOpen(false);
    initDateField();
    if (productSelect && selectedProduct && selectedProduct !== "Custom Order") {
      const exists = Array.from(productSelect.options).some(function (opt) {
        return opt.value === selectedProduct;
      });
      if (exists) {
        productSelect.value = selectedProduct;
      }
    }
    updateWhatsAppHref();
    orderModal.hidden = false;
    document.body.style.overflow = "hidden";
    if (nameInput) nameInput.focus();
  }

  function closeOrderModal() {
    if (!orderModal || orderModal.hidden) return;
    orderModal.hidden = true;
    document.body.style.overflow = "";
  }

  document.querySelectorAll(".open-order-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      openOrderModal(btn.getAttribute("data-product"));
    });
  });

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", closeOrderModal);
  }

  if (orderModal) {
    orderModal.addEventListener("click", function (e) {
      if (e.target === orderModal) {
        closeOrderModal();
      }
    });
  }

  [productSelect, qtyNumInput, quantitySelect, dateInput, prepSelect, nameInput, notesInput].forEach(function (el) {
    if (el) el.addEventListener("input", updateWhatsAppHref);
    if (el) el.addEventListener("change", updateWhatsAppHref);
  });

  if (orderForm) {
    orderForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const product = productSelect ? productSelect.value : "கோழி இறைச்சி";
      const count = qtyNumInput && qtyNumInput.value ? qtyNumInput.value : "1";
      const weight = quantitySelect ? quantitySelect.value : "";
      const regDate = dateInput && dateInput.value ? dateInput.value : getTodayISO();
      const customer = nameInput ? nameInput.value.trim() : "வாடிக்கையாளர்";
      closeOrderModal();
      orderForm.reset();
      if (qtyNumInput) qtyNumInput.value = "1";
      initDateField();
      showToast(`${customer} அவர்களுக்கான முன்பதிவு (${regDate}): ${count} x ${weight} ${product} வெற்றிகரமாகப் பதிவு செய்யப்பட்டது!`);
    });
  }
})();
