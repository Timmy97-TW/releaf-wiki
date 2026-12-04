/* =============================================================================
   Jamboree page
   The top's type, photograph and tiles ease up once as they come into view;
   an enlarged photograph steps to the one before or after it.
   ========================================================================== */
(function () {
  "use strict";

  /* ---- an enlarged photo steps to its neighbours ----
     page.js builds the lightbox; this adds the two arrows, the arrow keys and
     a swipe, and walks the page's photographs in reading order. */
  function gallery() {
    const box = document.querySelector(".lightbox");
    const imgs = Array.from(document.querySelectorAll("[data-zoom] img"));
    if (!box || imgs.length < 2) return;
    const chev = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d +
      '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const mk = (cls, label, d) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lightbox__nav " + cls; b.setAttribute("aria-label", label);
      b.innerHTML = chev(d); box.appendChild(b); return b;
    };
    const prev = mk("lightbox__prev", "Previous photo", "M15 5l-7 7 7 7");
    const next = mk("lightbox__next", "Next photo", "M9 5l7 7-7 7");
    let at = -1;
    imgs.forEach((im, k) => im.addEventListener("click", () => { at = k; preload(); }));
    const preload = () => [-1, 1].forEach((d) => {
      const n = imgs[(at + d + imgs.length) % imgs.length]; (new Image()).src = n.src;
    });
    const go = (d) => {
      if (at < 0 || !box.classList.contains("is-open")) return;
      imgs[(at + d + imgs.length) % imgs.length].click();
    };
    prev.addEventListener("click", (e) => { e.stopPropagation(); go(-1); });
    next.addEventListener("click", (e) => { e.stopPropagation(); go(1); });
    document.addEventListener("keydown", (e) => {
      if (!box.classList.contains("is-open")) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    });
    let x0 = null;
    box.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    });
  }
  /* page.js builds its lightbox on DOMContentLoaded, so wait for it */
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(gallery));
  else setTimeout(gallery);

  /* ---- the award tiles are lit from wherever the pointer is ----
     Every tile gets the pointer's position in its own frame, so the light
     carries across the gaps from one tile to the next. */
  const wall = document.querySelector(".jb-bento");
  if (wall && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const tiles = Array.from(wall.querySelectorAll(".jb-tile"));
    let raf = 0, px = 0, py = 0;
    const paint = () => {
      raf = 0;
      tiles.forEach((t) => {
        const r = t.getBoundingClientRect();
        t.style.setProperty("--mx", (px - r.left) + "px");
        t.style.setProperty("--my", (py - r.top) + "px");
      });
    };
    wall.addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(paint); });
    wall.addEventListener("pointerleave", () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      tiles.forEach((t) => { t.style.removeProperty("--mx"); t.style.removeProperty("--my"); });
    });
  }

  /* ---- the menu bar takes the tone of what is under it ----
     Navy glass over the navy top and over Awards night, the wiki's own light
     bar over the white sections. The bar's midline decides. */
  const nav = document.getElementById("site-nav");
  const navy = Array.from(document.querySelectorAll(".jb-top, .jb-night"));
  if (nav && navy.length) {
    let due = false;
    const tone = () => {
      due = false;
      const y = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nv-h")) || 68) / 2;
      nav.classList.toggle("is-on-navy", navy.some((z) => {
        const r = z.getBoundingClientRect(); return r.top <= y && r.bottom > y;
      }));
    };
    const ask = () => { if (!due) { due = true; requestAnimationFrame(tone); } };
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    tone();
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- things ease up once as they come into view ----
     The photographs join in here, not in the markup, so they are never left
     hidden if this script does not run. A row's frames follow one another. */
  if (!reduce && "IntersectionObserver" in window) {
    document.querySelectorAll(".jb-prow, .jb-stack").forEach((row) => {
      Array.from(row.children).forEach((f, k) => {
        if (f.tagName !== "FIGURE") return;
        f.classList.add("jb-reveal"); f.style.transitionDelay = (k * 70) + "ms";
      });
    });
    document.querySelectorAll(".jb-thanks__photo, .jb-end").forEach((f) => f.classList.add("jb-reveal"));
  }
  const els = document.querySelectorAll(".jb-reveal");
  if (reduce || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("is-in")); return; }
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  els.forEach((e) => io.observe(e));
})();
