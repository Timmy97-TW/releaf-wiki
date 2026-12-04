/* =============================================================================
   Homepage: the Jamboree results on the hero (home-awards.css draws them).
   On the narrower layout this lines the small tag up under the Jamboree
   button; and while the results are pointed at, the button takes a gold rim.
   ========================================================================== */
(function () {
  "use strict";
  var tag = document.querySelector(".jbn");
  if (!tag) return;
  var root = document.documentElement, btn = null;
  var wide = window.matchMedia("(min-width: 1360px) and (min-height: 640px)");

  /* the small tag ends where the Jamboree button ends */
  function seat() {
    btn = btn || document.querySelector(".sitenav__tablink");
    var b = btn && btn.offsetParent !== null ? btn.getBoundingClientRect() : null;
    if (b && !wide.matches) tag.style.setProperty("--jbn-r", Math.max(8, root.clientWidth - b.right) + "px");
    else tag.style.removeProperty("--jbn-r");
  }
  seat();
  window.addEventListener("resize", seat);
  window.addEventListener("load", seat);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(seat);

  function hint(on) {
    btn = btn || document.querySelector(".sitenav__tablink");
    if (btn) btn.classList.toggle("is-hinted", on);
  }
  tag.addEventListener("pointerenter", function () { hint(true); });
  tag.addEventListener("pointerleave", function () { hint(false); });
  tag.addEventListener("focus", function () { hint(true); });
  tag.addEventListener("blur", function () { hint(false); });

  /* the entrance plays once: when the list is drawn again later (the language
     switch rewrites it), it is simply there */
  tag.addEventListener("animationend", function () { tag.classList.add("is-in"); });
})();
