/* ==========================================================================
   NOIR CRÈME — Ultra-Smooth Frame-by-Frame Scroll Animation Engine
   ========================================================================== */

(() => {
  "use strict";

  const TOTAL_FRAMES = 31;
  const getFrameSrc = (num) =>
    `Frames/ezgif-frame-${String(num).padStart(3, "0")}.jpg`;

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // DOM References
  const preloader = document.getElementById("preloader");
  const preloaderFill = document.getElementById("preloader-fill");
  const preloaderText = document.getElementById("preloader-text");

  const canvas = document.getElementById("icecream-canvas");
  const ctx = canvas ? canvas.getContext("2d", { alpha: false }) : null;

  const topProgressBar = document.getElementById("top-progress-bar");
  const mainNav = document.getElementById("mainNav");
  const scrollIndicator = document.getElementById("scroll-indicator");
  const navLinks = document.querySelectorAll(".luxury-nav .nav-link");

  // ========================================================================
  // 1. PERSISTENT CANVAS GEOMETRY & HIGH-CLARITY RENDERING PIPELINE
  // ========================================================================
  // Stores decoded ImageBitmap (when supported) or pre-decoded HTMLImageElement
  const decodedFrames = new Array(TOTAL_FRAMES).fill(null);

  let viewWidth = 0;
  let viewHeight = 0;
  let naturalWidth = 1280;
  let naturalHeight = 720;

  let drawRect = { x: 0, y: 0, w: 0, h: 0 };
  let drawCoversCanvas = false;

  let targetFrameIndex = 0;
  let lastRenderedIndex = -1;
  let rafScheduled = false;
  let forceDraw = true;
  let maxDocScroll = 1;

  function computeDrawRect() {
    if (!viewWidth || !viewHeight) return;

    const imgRatio = naturalWidth / naturalHeight;
    const canvasRatio = viewWidth / viewHeight;

    let drawW, drawH;

    if (canvasRatio >= 1) {
      if (canvasRatio > imgRatio) {
        drawW = viewWidth;
        drawH = drawW / imgRatio;
      } else {
        drawH = viewHeight;
        drawW = drawH * imgRatio;
      }
      const maxW = naturalWidth * 1.45;
      if (drawW > maxW) {
        drawW = maxW;
        drawH = drawW / imgRatio;
      }
    } else {
      drawW = Math.max(viewWidth * 1.18, viewHeight * 0.72 * imgRatio);
      drawH = drawW / imgRatio;
    }

    const x = (viewWidth - drawW) * 0.5;
    const y =
      canvasRatio < 1 ? (viewHeight - drawH) * 0.4 : (viewHeight - drawH) * 0.5;

    drawRect = { x, y, w: drawW, h: drawH };
    drawCoversCanvas =
      x <= 0.5 &&
      y <= 0.5 &&
      x + drawW >= viewWidth - 0.5 &&
      y + drawH >= viewHeight - 0.5;
  }

  function resizeStage() {
    maxDocScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );

    if (!canvas || !ctx) return;

    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;

    // Smart high-DPI budget: crisp Retina detail without upscaling 1280x720 to 8M+ pixels
    const rawDpr = window.devicePixelRatio || 1;
    const maxNativeDpr = (naturalWidth * 1.5) / Math.max(1, viewWidth);
    const dpr = Math.max(1, Math.min(rawDpr, 2, Math.max(1.25, maxNativeDpr)));

    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    computeDrawRect();
    forceDraw = true;
    scheduleDraw();
  }

  function paintCanvas() {
    rafScheduled = false;
    if (!ctx || !viewWidth || !viewHeight) return;

    if (!forceDraw && targetFrameIndex === lastRenderedIndex) return;

    const frameSource = decodedFrames[targetFrameIndex];
    if (!frameSource) return;

    if (!drawCoversCanvas) {
      ctx.fillStyle = "#090807";
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    ctx.drawImage(
      frameSource,
      drawRect.x,
      drawRect.y,
      drawRect.w,
      drawRect.h
    );

    lastRenderedIndex = targetFrameIndex;
    forceDraw = false;
  }

  function scheduleDraw() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(paintCanvas);
  }

  let resizeTimer = null;
  window.addEventListener(
    "resize",
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resizeStage, 100);
    },
    { passive: true }
  );

  resizeStage();

  // ========================================================================
  // 2. SEQUENTIAL PRELOADING & PRE-DECODING (ImageBitmap + decode())
  // ========================================================================
  document.body.classList.add("is-preloading");

  let readyCount = 0;
  let animationInitialized = false;

  function playHeroIntro() {
    if (typeof gsap === "undefined" || prefersReducedMotion) return;
    gsap.fromTo(
      ".hero-anim",
      { y: 18, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.75,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      }
    );
  }

  function startExperience() {
    if (animationInitialized) return;
    animationInitialized = true;

    document.body.classList.remove("is-preloading");
    if (preloader) preloader.classList.add("is-done");

    maxDocScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );

    initFrameScroll();
    forceDraw = true;
    scheduleDraw();
    playHeroIntro();
  }

  function updatePreloadProgress() {
    readyCount++;
    const pct = Math.round((readyCount / TOTAL_FRAMES) * 100);
    if (preloaderFill) preloaderFill.style.width = `${pct}%`;
    if (preloaderText) preloaderText.textContent = `${pct}%`;

    if (readyCount >= TOTAL_FRAMES) {
      startExperience();
    }
  }

  // Fallback timeout so slow networks never trap the user on the preloader
  setTimeout(startExperience, 5000);

  async function loadAndDecodeFrame(indexZeroBased) {
    const frameNumber = indexZeroBased + 1;
    const img = new Image();
    img.decoding = "async";

    await new Promise((resolve) => {
      img.onload = resolve;
      img.onerror = resolve;
      img.src = getFrameSrc(frameNumber);
    });

    if (img.naturalWidth === 0) {
      updatePreloadProgress();
      return;
    }

    if (indexZeroBased === 0) {
      naturalWidth = img.naturalWidth;
      naturalHeight = img.naturalHeight;
      computeDrawRect();
    }

    // Ensure JPEG is fully decoded off-thread before scroll begins
    if (typeof img.decode === "function") {
      try {
        await img.decode();
      } catch (_) {
        // Fallback to standard decoded image element
      }
    }

    // Upgrade to GPU-ready ImageBitmap when supported for <0.3ms drawImage
    if (typeof createImageBitmap === "function") {
      try {
        decodedFrames[indexZeroBased] = await createImageBitmap(img);
      } catch (_) {
        decodedFrames[indexZeroBased] = img;
      }
    } else {
      decodedFrames[indexZeroBased] = img;
    }

    if (indexZeroBased === 0) {
      forceDraw = true;
      scheduleDraw();
    }

    updatePreloadProgress();
  }

  // Load frames in controlled batches of 6 in numerical order so frame 0..5 decode first
  (async function preloadAllSequentially() {
    const BATCH_SIZE = 6;
    for (let start = 0; start < TOTAL_FRAMES; start += BATCH_SIZE) {
      const batch = [];
      for (
        let idx = start;
        idx < Math.min(TOTAL_FRAMES, start + BATCH_SIZE);
        idx++
      ) {
        batch.push(loadAndDecodeFrame(idx));
      }
      await Promise.all(batch);
    }
  })();

  // ========================================================================
  // 3. EXACT 1:1 SCROLL-TO-FRAME SYNCHRONIZATION (GSAP ScrollTrigger)
  // ========================================================================
  function syncFrameFromProgress(progress) {
    const clamped = Math.max(0, Math.min(1, progress));
    const nextIndex = Math.max(
      0,
      Math.min(TOTAL_FRAMES - 1, Math.round(clamped * (TOTAL_FRAMES - 1)))
    );

    if (nextIndex !== targetFrameIndex) {
      targetFrameIndex = nextIndex;
      scheduleDraw();
    }
  }

  function initFrameScroll() {
    if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
      gsap.registerPlugin(ScrollTrigger);

      const st = ScrollTrigger.create({
        trigger: "#story-stage",
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          syncFrameFromProgress(self.progress);
        },
      });
      syncFrameFromProgress(st.progress);
    } else {
      const stage = document.getElementById("story-stage");
      let fallbackTick = false;
      window.addEventListener(
        "scroll",
        () => {
          if (fallbackTick || !stage) return;
          fallbackTick = true;
          requestAnimationFrame(() => {
            const rect = stage.getBoundingClientRect();
            const max = Math.max(1, stage.offsetHeight - window.innerHeight);
            syncFrameFromProgress(-rect.top / max);
            fallbackTick = false;
          });
        },
        { passive: true }
      );
    }
  }

  // ========================================================================
  // 4. LIGHTWEIGHT PASSIVE SCROLL UI (PROGRESS BAR & NAV STATE)
  // ========================================================================
  let uiScrollPending = false;

  function updateScrollChrome() {
    uiScrollPending = false;
    const y = window.scrollY;

    if (topProgressBar) {
      const ratio = Math.max(0, Math.min(1, y / maxDocScroll));
      topProgressBar.style.transform = `scaleX(${ratio})`;
    }
    if (mainNav) {
      mainNav.classList.toggle("scrolled", y > 40);
    }
    if (scrollIndicator) {
      scrollIndicator.classList.toggle("is-hidden", y > 65);
    }
  }

  window.addEventListener(
    "scroll",
    () => {
      if (uiScrollPending) return;
      uiScrollPending = true;
      requestAnimationFrame(updateScrollChrome);
    },
    { passive: true }
  );

  // ========================================================================
  // 5. INTERSECTION OBSERVER FOR SUBTLE REVEALS & NAV SCROLL-SPY
  // ========================================================================
  if ("IntersectionObserver" in window) {
    const revealEls = document.querySelectorAll("[data-reveal]");
    if (!prefersReducedMotion) {
      const revealObs = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.14, rootMargin: "0px 0px -24px 0px" }
      );
      revealEls.forEach((el) => revealObs.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    }

    const sections = document.querySelectorAll(".story-section");
    const spyObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle(
              "active",
              link.getAttribute("href") === `#${id}`
            );
          });
        });
      },
      { rootMargin: "-42% 0px -48% 0px", threshold: 0 }
    );
    sections.forEach((sec) => spyObs.observe(sec));
  }

  // Smooth anchor scrolling & mobile collapse
  const navCollapseEl = document.getElementById("navMenu");
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const targetId = anchor.getAttribute("href");
      if (!targetId || targetId === "#") return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;

      e.preventDefault();
      targetEl.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });

      if (
        navCollapseEl &&
        navCollapseEl.classList.contains("show") &&
        window.bootstrap
      ) {
        const bsCollapse =
          bootstrap.Collapse.getInstance(navCollapseEl) ||
          new bootstrap.Collapse(navCollapseEl, { toggle: false });
        bsCollapse.hide();
      }
    });
  });

  // ========================================================================
  // 6. INTERACTIVE FLAVOUR NOTES & SHOP RESERVE MODALS
  // ========================================================================
  const FLAVOURS = {
    "almond-creme": {
      tag: "HOUSE SIGNATURE",
      title: "Toasted Almond Crème",
      desc: "Double-steeped Madagascar Bourbon vanilla custard folded with brown butter and kettle-toasted Spanish Marcona almonds.",
      softness: "10 / 10 Velvet Silk",
      temp: "-11.5°C Spoon-Ready",
      pairing: "Single-Origin Cortado or Aged Amontillado",
      selectVal: "Toasted Almond Crème",
    },
    "velvet-noir": {
      tag: "72% DARK CACAO",
      title: "Velvet Noir Ganache",
      desc: "Silky sweet cream marbled with slow-poured 72% Belgian dark chocolate ganache and roasted cacao nibs.",
      softness: "9.5 / 10 Satin Plush",
      temp: "-11.0°C",
      pairing: "Spiced Chai or Tawny Port",
      selectVal: "Velvet Noir Ganache",
    },
    "madagascar-silk": {
      tag: "PURE CUSTARD",
      title: "Madagascar Silk",
      desc: "Whole split Bourbon vanilla beans steeped 24 hours in pasture double cream for an effortless cloud-soft melt.",
      softness: "10 / 10 Cloud Melt",
      temp: "-11.5°C",
      pairing: "Warm Brioche or Golden Oolong",
      selectVal: "Madagascar Silk",
    },
    "amber-praline": {
      tag: "CARAMELIZED",
      title: "Amber Sea-Salt Praline",
      desc: "Copper-kettle burnt caramel ribbons spun through velvety cream with flaky Maldon sea salt and crisp almond brittle.",
      softness: "9.7 / 10 Supple Cream",
      temp: "-11.5°C",
      pairing: "Cold Brew Tonic or Roasted Espresso",
      selectVal: "Amber Sea-Salt Praline",
    },
  };

  const flavourModalEl = document.getElementById("flavourModal");
  const shopModalEl = document.getElementById("shopModal");
  const flavourModal =
    flavourModalEl && window.bootstrap
      ? new bootstrap.Modal(flavourModalEl)
      : null;
  const shopModal =
    shopModalEl && window.bootstrap ? new bootstrap.Modal(shopModalEl) : null;

  let selectedFlavourForOrder = "Toasted Almond Crème";

  document.querySelectorAll(".flavour-entry").forEach((entry) => {
    const openFlavour = () => {
      const data = FLAVOURS[entry.dataset.flavour];
      if (!data || !flavourModal) return;

      document.getElementById("flavourModalTag").textContent = data.tag;
      document.getElementById("flavourModalTitle").textContent = data.title;
      document.getElementById("flavourModalDesc").textContent = data.desc;
      document.getElementById("flavourModalSoftness").textContent =
        data.softness;
      document.getElementById("flavourModalTemp").textContent = data.temp;
      document.getElementById("flavourModalPairing").textContent = data.pairing;
      selectedFlavourForOrder = data.selectVal;

      flavourModal.show();
    };

    entry.addEventListener("click", openFlavour);
    entry.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFlavour();
      }
    });
  });

  const modalOrderBtn = document.getElementById("modalOrderBtn");
  const orderFlavourSelect = document.getElementById("orderFlavour");

  if (modalOrderBtn) {
    modalOrderBtn.addEventListener("click", () => {
      if (flavourModal) flavourModal.hide();
      if (orderFlavourSelect) orderFlavourSelect.value = selectedFlavourForOrder;
      if (shopModal) shopModal.show();
    });
  }

  const orderForm = document.getElementById("orderForm");
  const orderToastEl = document.getElementById("orderToast");
  const orderToast =
    orderToastEl && window.bootstrap
      ? new bootstrap.Toast(orderToastEl, { delay: 4800 })
      : null;

  if (orderForm) {
    orderForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("orderName").value.trim();
      const email = document.getElementById("orderEmail").value.trim();
      const flavour = document.getElementById("orderFlavour").value;

      if (!name || !email || !email.includes("@")) {
        orderForm.classList.add("was-validated");
        return;
      }

      document.getElementById(
        "orderToastBody"
      ).textContent = `Thank you, ${name}. Your ${flavour} chilled Tasting Box confirmation has been sent to ${email}.`;

      if (shopModal) shopModal.hide();
      if (orderToast) orderToast.show();
      orderForm.classList.remove("was-validated");
      orderForm.reset();
    });
  }
})();
