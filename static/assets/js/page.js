/* =============================================================================
   ReLeaf: standard sub-page behaviour
   -----------------------------------------------------------------------------
   Everything here reads the markup that is already on the page and adds to it.
   Nothing is required for the page to make sense: with JavaScript off you get
   the same prose, the same figures and the same references, just without the
   contents rail, the numbering and the lightbox. That is deliberate. A judge
   on a locked-down machine still has to be able to read the argument.

   Six jobs:
     1. number every section and sub-section
     2. build the contents rail from those headings and follow the scroll
     3. turn [n] in the prose into a link to reference n, and back again
     4. run any tab groups
     5. open figures full-window on click
     6. keep a jumped-to heading in place while images load around it
   ========================================================================== */
(function () {
  "use strict";

  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

  const slug = (t) =>
    t.toLowerCase().trim()
      .replace(/[^\w一-鿿\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

  /* ---- 1 + 2. numbering and contents ------------------------------------ */

  function outline() {
    const body = $(".pagebody");
    const toc  = $(".toc");
    if (!body) return;

    const heads = $$("h2, h3", body).filter((h) => !h.closest(".refs") && !("noToc" in h.dataset));
    if (!heads.length) { if (toc) toc.remove(); return; }

    /* The rail is two levels. Each h2 is a numbered row, 1, 2 …, the same
       number its heading carries. The h3s under it sit in a nested list that
       stays folded until the reader reaches that section (see spy below). */
    const list = document.createElement("ol");
    list.className = "toc__list";
    list.dataset.short = "";        /* labels take a heading's data-toc here */

    let major = 0, minor = 0, subs = null;
    /* data-no-subnum on .pagebody keeps "2." but drops "2.1" (Description) */
    const subnum = !("noSubnum" in body.dataset);

    const label = (h) => {
      const span = document.createElement("span");
      span.className = "toc__label";
      span.textContent = h.dataset.toc ||
        h.textContent.replace(/¶$/, "").replace(/^[\d.]+\s*/, "").trim();
      return span;
    };

    heads.forEach((h) => {
      const isSub = h.tagName === "H3";
      if (isSub) { minor += 1; } else { major += 1; minor = 0; }
      /* an h3 before any h2 has nothing to hang off, so it stays unnumbered */
      const no = isSub ? (major && subnum ? major + "." + minor : "") : major + ".";

      /* Two headings with the same words ("The problem" under three goals)
         would share an id, and every contents link after the first would jump
         to the first one. The second becomes the-problem-2, and so on. When
         the heading's own <section> already carries the id, the link points
         there and the heading takes no id, so no id is used twice. */
      if (!h.id) {
        const base = slug(h.textContent) || "section";
        let id = base, k = 2, other;
        while ((other = document.getElementById(id)) && !other.contains(h)) id = base + "-" + k++;
        if (other && other.contains(h)) h.dataset.anchor = id; else h.id = id;
      }
      const anchor = h.id || h.dataset.anchor;

      const link = document.createElement("a");
      link.href = "#" + anchor;
      if (h.dataset.toc) link.title = h.textContent.replace(/^[\d.]+\s*/, "").trim();

      if (no) {
        const tag = document.createElement("span");
        tag.className = "sec__no";
        tag.textContent = no;
        tag.setAttribute("aria-hidden", "true");   /* screen readers read the words */
        h.prepend(tag);
      }

      const li = document.createElement("li");
      if (isSub && major) {
        li.className = "toc__sub";
        link.appendChild(label(h));
        li.appendChild(link);
        if (!subs) {
          subs = document.createElement("ol");
          subs.className = "toc__subs";
          list.lastElementChild.appendChild(subs);
          list.lastElementChild.classList.add("has-subs");
        }
        li.style.setProperty("--i", subs.children.length);   /* stagger as it unfolds */
        subs.appendChild(li);
        return;
      }
      li.className = "toc__sec";
      link.className = "toc__h";
      const n = document.createElement("span");
      n.className = "toc__no";
      n.textContent = isSub ? "" : String(major);
      link.appendChild(n);
      link.appendChild(label(h));
      li.appendChild(link);
      list.appendChild(li);
      subs = null;
    });

    /* the rail takes the colour of the page's banner: the tab it sits under */
    const nav = document.getElementById("site-nav");
    if (toc && nav && nav.dataset.tab) toc.dataset.tab = nav.dataset.tab;

    if (!toc) return;
    const inner = $(".toc__inner", toc) || toc;
    inner.appendChild(list);
    /* a navigation landmark, so the contents are not loose outside <main>
       (the <details> itself cannot take the role) */
    if (inner !== toc && !inner.hasAttribute("role")) {
      const title = $(".toc__title", inner);
      inner.setAttribute("role", "navigation");
      inner.setAttribute("aria-label", (title && title.textContent.trim()) || "On this page");
    }

    /* The markup ships the contents open, so a reader with JavaScript off
       still gets it. On a narrow screen it is a wall between the header and
       the first paragraph, so fold it away once we know we can.

       It has to follow the viewport, not just the width at load. Above
       1040px page.css hides the summary and shows .toc__inner whatever the
       details says, so a <details> left shut up there collapses to no height
       while its own contents still paint, and they land on top of whatever
       sits below it in the rail. Re-open it whenever we cross back.         */
    if (window.matchMedia) {
      var narrow = window.matchMedia("(max-width: 1039px)");
      var fold = function () { toc.open = !narrow.matches; };
      fold();
      if (narrow.addEventListener) narrow.addEventListener("change", fold);
      else if (narrow.addListener) narrow.addListener(fold);
    }

    spy(heads, list);
  }

  /* Highlight the heading the reader is looking at: the last one whose top
     has passed 40% of the way down the window. Worked out from positions on
     each scroll frame rather than from an IntersectionObserver band, which
     missed jumps, the End key and scrollbar drags and left the wrong entry
     lit (or none).                                                          */
  function spy(heads, list) {
    const links = new Map($$("a", list).map((a) => [a.getAttribute("href").slice(1), a]));
    let current, queued = false;
    const update = () => {
      queued = false;
      const line = window.innerHeight * 0.4;
      let id = null;
      for (const h of heads) {
        /* a heading inside a closed tab panel has no box; it is not where the reader is */
        if (!h.getClientRects().length) continue;
        if (h.getBoundingClientRect().top <= line) id = h.id || h.dataset.anchor; else break;
      }
      if (id === current) return;
      current = id;
      links.forEach((a, k) => a.classList.toggle("is-active", k === id));
      /* the section row lights, and its sub-sections unfold, while the reader
         is anywhere inside it, sub-sections included */
      const here = id && links.get(id) && links.get(id).closest(".toc__sec");
      $$(".toc__sec", list).forEach((li) => li.classList.toggle("is-here", li === here));
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue, { passive: true });
    update();
  }

  /* ---- 3. citations ------------------------------------------------------ */
  /* Write [3] in the prose. This finds it, links it to the third <li> in
     .refs ol, and gives that <li> a back-link to the first mention.          */

  function citations() {
    const refs = $(".refs ol");
    if (!refs) return;
    const items = $$("li", refs);
    items.forEach((li, i) => { if (!li.id) li.id = "ref-" + (i + 1); });

    const firstMention = {};
    const walker = document.createTreeWalker($(".pagebody"), NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement.closest(".refs, a, code, pre, .toc")
          ? NodeFilter.FILTER_REJECT
          : /\[\d+(\s*,\s*\d+)*\]/.test(n.nodeValue)
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_REJECT
    });

    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);

    texts.forEach((node) => {
      const frag = document.createDocumentFragment();
      let last = 0;
      node.nodeValue.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (match, nums, at) => {
        frag.append(node.nodeValue.slice(last, at));
        frag.append("[");
        nums.split(",").map((n) => n.trim()).forEach((n, i, arr) => {
          const idx = parseInt(n, 10);
          if (items[idx - 1]) {
            const a = document.createElement("a");
            a.className = "cite";
            a.href = "#ref-" + idx;
            /* only the first mention gets an id; the reference links back
               to it, and a second [1] must not steal the anchor */
            if (!firstMention[idx]) a.id = firstMention[idx] = "cite-" + idx;
            a.textContent = n;
            frag.append(a);
          } else {
            frag.append(n);   /* a number with no reference behind it stays plain */
          }
          if (i < arr.length - 1) frag.append(", ");
        });
        frag.append("]");
        last = at + match.length;
        return match;
      });
      frag.append(node.nodeValue.slice(last));
      node.replaceWith(frag);
    });

    items.forEach((li, i) => {
      const back = firstMention[i + 1];
      if (!back) return;
      const a = document.createElement("a");
      a.href = "#" + back;
      a.textContent = " ↩";
      a.setAttribute("aria-label", "Back to where this was cited");
      li.append(a);
    });
  }

  /* ---- 4. tabs ----------------------------------------------------------- */
  /* <div class="tabs"> with .tabs__btn[data-panel] and .tabs__panel[id].
     The open panel is written into the URL hash so a link can point at one.   */

  function tabs() {
    $$(".tabs").forEach((group) => {
      const btns   = $$(".tabs__btn", group);
      const panels = $$(".tabs__panel", group);
      if (!btns.length) return;

      const show = (id, push) => {
        btns.forEach((b) => {
          const on = b.dataset.panel === id;
          b.setAttribute("aria-selected", String(on));
          b.tabIndex = on ? 0 : -1;
        });
        panels.forEach((p) => { p.hidden = p.id !== id; });
        if (push && history.replaceState) history.replaceState(null, "", "#" + id);
      };

      btns.forEach((b) => b.addEventListener("click", () => show(b.dataset.panel, true)));

      /* A contents link, or a shared URL, can point at a heading that lives
         inside a closed panel. Hang the opener on the panel so the handler
         below can reach it without knowing anything about this group.        */
      panels.forEach((p) => { p.openPanel = () => show(p.id, false); });

      /* left/right arrows move between tabs, which is what a screen reader
         user will try first */
      group.querySelector(".tabs__strip").addEventListener("keydown", (e) => {
        const i = btns.findIndex((b) => b.getAttribute("aria-selected") === "true");
        let n = null;
        if (e.key === "ArrowRight") n = (i + 1) % btns.length;
        if (e.key === "ArrowLeft")  n = (i - 1 + btns.length) % btns.length;
        if (n === null) return;
        e.preventDefault();
        show(btns[n].dataset.panel, true);
        btns[n].focus();
      });

      const fromHash = panels.find((p) => "#" + p.id === location.hash);
      show(fromHash ? fromHash.id : btns[0].dataset.panel, false);
    });

    /* Open whichever panel holds the thing being linked to, then let the
       browser do the scrolling. Without this, "3.2 Hydroponics" in the
       contents jumps to a hidden element and looks broken.                   */
    const reveal = (hash) => {
      if (!hash || hash.length < 2) return;
      let target;
      try { target = document.getElementById(decodeURIComponent(hash.slice(1))); }
      catch (e) { return; }
      const panel = target && target.closest(".tabs__panel");
      if (panel && panel.openPanel) panel.openPanel();
    };

    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (a) reveal(a.getAttribute("href"));
    });
    window.addEventListener("hashchange", () => reveal(location.hash));
    reveal(location.hash);
  }

  /* ---- 5. lightbox ------------------------------------------------------- */

  function lightbox() {
    /* [data-zoom] lets a page opt a non-.fig block in: the plant page uses it
       for its stage rail and its prototype cards, whose images are cropped in
       place and are only fully visible here. */
    const imgs = $$(".fig:not(.fig--pending) img, [data-zoom] img");
    if (!imgs.length) return;

    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Enlarged figure");
    box.innerHTML =
      '<button class="lightbox__close" aria-label="Close">×</button>' +
      '<figure style="margin:0;text-align:center"><img alt="" /><figcaption></figcaption></figure>';
    document.body.appendChild(box);

    const big = $("img", box);
    const cap = $("figcaption", box);
    let opener = null;

    /* A legend of a line or two is centred under the picture; past that it is
       a paragraph and reads from a straight left edge, so page.css is told
       which one this is. Re-read on resize: the same legend is one line on a
       desk and five on a phone. (It replaces the Engagement strip's old
       one-flat-line fit, which shrank the type and then scrolled sideways.) */
    const setCaptionShape = () => {
      cap.classList.remove("is-long");
      if (!cap.textContent.trim()) return;
      const lh = parseFloat(getComputedStyle(cap).lineHeight) || 20;
      if (cap.scrollHeight > lh * 2.5) cap.classList.add("is-long");
    };
    /* Milestones and the dry lab notebook step through photographs by writing
       into this caption themselves, so read its shape again whenever it
       changes rather than only when the window opens. */
    if (window.MutationObserver) {
      let queued = false;
      new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; setCaptionShape(); });
      }).observe(cap, { childList: true, characterData: true, subtree: true });
    }

    const close = () => {
      box.classList.remove("is-open");
      document.body.style.overflow = "";
      if (opener) opener.focus();
    };

    /* The images are the buttons, so they have to take focus and answer to
       Enter and Space, or a keyboard user can never open a figure. */
    const open = (img) => {
        opener = img;
        /* with a srcset the page may hold the small copy; src is always the full file */
        big.src = img.srcset ? img.src : (img.currentSrc || img.src);
        big.alt = img.alt;
        const c = img.closest("figure") && img.closest("figure").querySelector("figcaption");
        /* Engagement captions are split into a number and a legend; the page
           hides the legend under a picture, so this is where it is read, with
           its links and italics kept */
        const legend = c && c.querySelector(".figlegend");
        if (legend) {
          const num = c.querySelector(".fignum");
          cap.innerHTML = (num ? "<b>" + num.textContent + ".</b> " : "") + legend.innerHTML;
        } else if (c) {
          /* a caption written as plain prose keeps its bold figure number, its
             bold panel letters and its italic species names here too; anything
             clickable in it belongs to the page, not to this window */
          const copy = c.cloneNode(true);
          copy.querySelectorAll("button, input, [data-src]").forEach((n) => n.remove());
          cap.innerHTML = copy.innerHTML.replace(/¶\s*$/, "");
        } else {
          cap.textContent = "";
        }
        box.classList.add("is-open");
        document.body.style.overflow = "hidden";
        setCaptionShape();
        $(".lightbox__close", box).focus();
    };
    /* The name this control answers to is built from the figure's own alt,
       which i18n.js replaces after we have run: build it again when the page
       changes language, or the label keeps the English description. */
    const zoomLabel = (img) =>
      (document.documentElement.getAttribute("data-lang") === "zh"
        ? "\u653e\u5927\u5716" : "Enlarge figure") +
      (img.alt ? (document.documentElement.getAttribute("data-lang") === "zh"
        ? "\uff1a" : ": ") + img.alt : "");
    document.addEventListener("releaf:lang", () => {
      imgs.forEach((img) => img.setAttribute("aria-label", zoomLabel(img)));
    });
    imgs.forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", zoomLabel(img));
      img.addEventListener("click", () => open(img));
      img.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(img); }
      });
    });

    window.addEventListener("resize", () => { if (box.classList.contains("is-open")) setCaptionShape(); });

    box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".lightbox__close")) close(); });
    document.addEventListener("keydown", (e) => {
      if (!box.classList.contains("is-open")) return;
      if (e.key === "Escape") close();
      /* the close button is the dialog's only control, so Tab stays on it */
      else if (e.key === "Tab") { e.preventDefault(); $(".lightbox__close", box).focus(); }
    });
  }

  /* ---- 6. hold an anchor in place while images load ------------------------ */
  /* Following a contents link scrolls to the heading, then the lazy images
     around it arrive and change the page's height, and the heading drifts
     away: on Plants and Software a jump could land thousands of pixels off.
     For a few seconds after a jump, every time the page changes size the
     heading is put back under the nav. The first wheel, touch, key or mouse
     press from the reader ends it, so it never fights them.                  */

  function anchorHold() {
    if (!("ResizeObserver" in window)) return;
    let ro = null, timer = null;
    const release = () => {
      if (ro) { ro.disconnect(); ro = null; }
      clearTimeout(timer);
      ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) => removeEventListener(ev, release, true));
    };
    const hold = (hash) => {
      let id;
      try { id = decodeURIComponent((hash || "").slice(1)); } catch (e) { return; }
      const target = id && document.getElementById(id);
      if (!target) return;
      release();
      let first = true;
      ro = new ResizeObserver(() => {
        if (first) { first = false; return; }   /* the observer's own first call */
        target.scrollIntoView({ block: "start", behavior: "instant" });   /* "auto" would inherit the CSS smooth scroll and lag behind */
      });
      ro.observe(document.body);
      timer = setTimeout(release, 4000);
      /* capture, and added after this click has finished dispatching */
      setTimeout(() => ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) =>
        addEventListener(ev, release, { capture: true, passive: true })), 0);
    };
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (a && a.getAttribute("href").length > 1) hold(a.getAttribute("href"));
    });
    if (location.hash) hold(location.hash);
  }

  const start = () => { outline(); citations(); tabs(); lightbox(); anchorHold(); };

  /* The script is loaded at the foot of the page, so the document is usually
     still parsing when this runs. If it is not, because the file was added
     late or cached oddly, run straight away rather than waiting for an event
     that has already fired.                                                  */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
