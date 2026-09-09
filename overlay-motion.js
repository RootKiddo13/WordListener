window.WL = window.WL || {};

/**
 * @module overlay-motion
 * @role Animated show/hide for popup fullscreen views (hub, settings, translate, quiz, match).
 * @exposes WL.OverlayMotion
 */
(function (root) {
  "use strict";
  if (root.WL.OverlayMotion) return;

  const DURATION_IN = 440;
  const DURATION_OUT = 320;

  function reducedMotion() {
    return Boolean(root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  }

  function bump(el) {
    const next = (Number(el.dataset.wlMotion) || 0) + 1;
    el.dataset.wlMotion = String(next);
    return next;
  }

  function current(el) {
    return Number(el.dataset.wlMotion) || 0;
  }

  function clearAnimClasses(el) {
    el.classList.remove("wl-view-enter", "wl-view-leave", "wl-view-open");
  }

  function onSelfAnimationEnd(el, callback) {
    const handler = (event) => {
      if (event.target !== el) return;
      el.removeEventListener("animationend", handler);
      callback();
    };
    el.addEventListener("animationend", handler);
  }

  function show(el, options = {}) {
    if (!el) return;
    const display = options.display || "flex";
    const from = options.from || "right";
    const token = bump(el);
    el.dataset.wlFrom = from;
    clearAnimClasses(el);
    el.style.display = display;
    if (reducedMotion()) {
      el.classList.add("wl-view-open");
      return;
    }
    void el.offsetWidth;
    el.classList.add("wl-view-enter");
    const finish = () => {
      if (current(el) !== token) return;
      el.classList.remove("wl-view-enter");
      el.classList.add("wl-view-open");
    };
    onSelfAnimationEnd(el, finish);
    root.setTimeout(finish, DURATION_IN + 60);
  }

  function hide(el) {
    if (!el) return;
    if (el.style.display === "none") return;
    if (!el.style.display && root.getComputedStyle(el).display === "none") return;
    const token = bump(el);
    if (reducedMotion()) {
      clearAnimClasses(el);
      el.style.display = "none";
      return;
    }
    el.classList.remove("wl-view-enter", "wl-view-open");
    el.classList.add("wl-view-leave");
    const finish = () => {
      if (current(el) !== token) return;
      clearAnimClasses(el);
      el.style.display = "none";
    };
    onSelfAnimationEnd(el, finish);
    root.setTimeout(finish, DURATION_OUT + 60);
  }

  function isShown(el) {
    if (!el) return false;
    if (el.classList.contains("wl-view-leave")) return false;
    return el.style.display === "flex" || el.style.display === "block";
  }

  root.WL.OverlayMotion = Object.freeze({ show, hide, isShown });
})(window);
