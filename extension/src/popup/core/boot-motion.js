window.WL = window.WL || {};

/**
 * @module boot-motion
 * @role Popup-open reveal, plus the same card stagger when entering the favorites list.
 * @exposes WL.BootMotion
 */
(function (root) {
  "use strict";
  if (root.WL.BootMotion) return;

  const CARD_STAGGER = 6;
  const CARD_GAP_MS = 42;
  const CARD_WAIT_MS = 190;
  const CARD_DURATION_MS = 520;
  const SAFETY_MS = 1600;

  let finished = false;
  let listPlayed = false;
  let chromeAt = 0;
  let finishTimer = 0;
  let replayToken = 0;
  let replayTimer = 0;

  function reducedMotion() {
    return Boolean(root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  }

  function rootEl() {
    return root.document.documentElement;
  }

  function clearBootMarks(scope) {
    const host = scope || root.document;
    host
      .querySelectorAll(".wl-boot-card, .wl-boot-card-rest, .wl-boot-empty")
      .forEach((el) => {
        el.classList.remove("wl-boot-card", "wl-boot-card-rest", "wl-boot-empty");
        el.style.removeProperty("--wl-boot-i");
        el.style.removeProperty("--wl-boot-base");
      });
  }

  function visibleCards(container) {
    return Array.from(container.querySelectorAll(".word-item")).filter(
      (el) => el.style.display !== "none",
    );
  }

  function stampCards(container, baseMs) {
    const items = visibleCards(container);
    items.forEach((el, index) => {
      el.style.setProperty("--wl-boot-base", `${baseMs}ms`);
      if (index < CARD_STAGGER) {
        el.style.setProperty("--wl-boot-i", String(index));
        el.classList.add("wl-boot-card");
      } else {
        el.classList.add("wl-boot-card-rest");
      }
    });
    Array.from(container.children).forEach((el) => {
      if (el.tagName === "P" || el.classList.contains("search-no-results")) {
        el.style.setProperty("--wl-boot-base", `${baseMs}ms`);
        el.classList.add("wl-boot-empty");
      }
    });
    return items.length;
  }

  function listDuration(count, baseMs) {
    const wave = count ? Math.min(count, CARD_STAGGER) - 1 : 0;
    return baseMs + wave * CARD_GAP_MS + CARD_DURATION_MS + 80;
  }

  function finish() {
    if (finished) return;
    finished = true;
    listPlayed = true;
    root.clearTimeout(finishTimer);
    rootEl().classList.remove("wl-boot", "wl-boot-play");
    clearBootMarks();
  }

  function finishSoon(ms) {
    root.clearTimeout(finishTimer);
    finishTimer = root.setTimeout(finish, Math.max(0, ms));
  }

  function playChrome() {
    if (finished) return;
    const html = rootEl();
    html.classList.add("wl-boot");
    if (reducedMotion()) {
      finish();
      return;
    }
    chromeAt = root.performance.now();
    root.requestAnimationFrame(() => {
      root.requestAnimationFrame(() => {
        if (finished) return;
        html.classList.add("wl-boot-play");
      });
    });
    finishSoon(SAFETY_MS);
  }

  function playList(container) {
    if (listPlayed || finished) return;
    listPlayed = true;
    if (!container || reducedMotion() || !rootEl().classList.contains("wl-boot")) {
      finish();
      return;
    }

    const elapsed = chromeAt ? root.performance.now() - chromeAt : CARD_WAIT_MS;
    const baseMs = Math.max(0, CARD_WAIT_MS - elapsed);
    const count = stampCards(container, baseMs);
    finishSoon(listDuration(count, baseMs));
  }

  function armList(container) {
    if (!container || reducedMotion()) return;
    container.classList.add("wl-list-enter-pending");
  }

  function consumeArm(container) {
    if (!container) return;
    if (!container.classList.contains("wl-list-enter-pending")) return;
    container.classList.remove("wl-list-enter-pending");
    if (reducedMotion()) return;
    container.classList.add("wl-list-enter");
  }

  function replayList(container) {
    if (!container) return;
    if (reducedMotion() || !container.classList.contains("wl-list-enter")) {
      container.classList.remove("wl-list-enter", "wl-list-enter-pending");
      return;
    }
    const token = ++replayToken;
    const count = stampCards(container, 0);
    root.clearTimeout(replayTimer);
    replayTimer = root.setTimeout(() => {
      if (token !== replayToken) return;
      container.classList.remove("wl-list-enter");
      clearBootMarks(container);
    }, listDuration(count, 0));
  }

  function cancelList(container) {
    replayToken += 1;
    root.clearTimeout(replayTimer);
    if (!container) return;
    container.classList.remove("wl-list-enter", "wl-list-enter-pending");
    clearBootMarks(container);
  }

  root.WL.BootMotion = Object.freeze({
    playChrome,
    playList,
    armList,
    consumeArm,
    replayList,
    cancelList,
  });
})(window);
