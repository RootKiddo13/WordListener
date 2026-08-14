window.WL = window.WL || {};

/**
 * @module saved-words
 * @role In-memory cache of words present in storage, used to sync save-star UI (including the CEFR random card) and toggle add/remove through the API layer.
 * @exposes WL.SavedWords
 * @depends-on WL.State, WL.DOM, WL.API, WL.WordList
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [SAVED WORDS SYNC — Reuse existing saved words storage] ─
  // "Saved" == word exists in API.listele() list. (Not the per-word favorite flag.)
  const SavedWords = (() => {
    /** @type {Set<string>} */
    const savedSet = new Set();
    let loaded = false;
    let inFlight = null;

    function normalize(word) {
      return (word || "").trim().toLowerCase();
    }

    function setRandomStarIcon(saved) {
      const icon = saved ? "icons/star-filled.png" : "icons/star-outline.png";
      document.documentElement.style.setProperty(
        "--cefr-random-icon-save",
        `url('${icon}')`,
      );
      if (DOM.cefrRandomBtnSave)
        DOM.cefrRandomBtnSave.setAttribute(
          "aria-pressed",
          saved ? "true" : "false",
        );
    }

    async function refresh() {
      if (inFlight) return inFlight;
      inFlight = (async () => {
        const words = await WL.API.listele();
        savedSet.clear();
        (words || []).forEach((item) => {
          const w = normalize(item?.word);
          if (w) savedSet.add(w);
        });
        loaded = true;
      })().finally(() => {
        inFlight = null;
      });
      return inFlight;
    }

    async function ensureLoaded() {
      if (loaded) return;
      await refresh();
    }

    function isSaved(word) {
      const key = normalize(word);
      return !!key && savedSet.has(key);
    }

    async function syncStarForWord(word) {
      if (!word || word === "—") {
        setRandomStarIcon(false);
        return;
      }
      await ensureLoaded();
      setRandomStarIcon(isSaved(word));
    }

    async function toggle(word) {
      const key = normalize(word);
      if (!key) return { saved: false };

      await ensureLoaded();
      const currentlySaved = savedSet.has(key);

      // Optimistic UI: instant toggle.
      if (currentlySaved) savedSet.delete(key);
      else savedSet.add(key);
      setRandomStarIcon(!currentlySaved);

      try {
        const res = currentlySaved ? await WL.API.sil(word) : await WL.API.ekle(word);
        if (!res?.ok)
          throw new Error(
            `toggle save failed (HTTP ${res?.status ?? "unknown"})`,
          );

        // Keep the main list's real star/favorites ecosystem aligned:
        // when we "save" from CEFR card, ensure the newly created list row is also favorited,
        // so the Saved Words UI (and optional favorites filter) reflects the same star intent.
        if (!currentlySaved) {
          try {
            const words = await WL.API.listele();
            const row = (words || []).find(
              (item) => normalize(item?.word) === key,
            );
            if (row && row.is_favorite !== true) {
              const favRes = await WL.API.favoriDegistir(word);
              if (!favRes?.ok) {
                console.warn("CEFR save: favori_degistir failed (non-fatal)");
              }
            }
          } catch (favErr) {
            console.warn("CEFR save: favorite sync failed (non-fatal)", favErr);
          }
        }

        await WL.WordList.render();
        return { saved: !currentlySaved };
      } catch (err) {
        // Roll back on error.
        if (currentlySaved) savedSet.add(key);
        else savedSet.delete(key);
        setRandomStarIcon(currentlySaved);
        throw err;
      }
    }

    return { refresh, isSaved, syncStarForWord, toggle, setRandomStarIcon };
  })();

  window.WL.SavedWords = SavedWords;
});
