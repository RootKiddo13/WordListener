window.WL = window.WL || {};

/**
 * @module cefr-system
 * @role Loads and caches packaged CEFR word lists (via WL.WordData), manages the selected level in state and storage, and drives the random-word card (meaning fetch, save star, TTS, shuffle). Falls back to saved library words if packaged DB is unavailable.
 * @exposes WL.CEFR, WL.RandomWordCard
 * @depends-on WL.State, WL.DOM, WL.WordData, WL.CefrRandomWordHooks, WL.SavedWords, WL.API, WL.playTts
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [CEFR LEVEL SYSTEM — level UI + saved-word pool for random/quiz] ──
  const CEFR = (() => {
    const LEVELS = Object.freeze(["A1", "A2", "B1", "B2", "C1", "C2"]);

    const STORAGE_KEY = "cefrSelectedLevel";

    /** Cached saved-word lemmas (deduped). */
    let savedWordCache = null;
    /** Single in-flight load so concurrent calls share one fetch. */
    let savedWordLoadPromise = null;

    function isValidLevel(level) {
      return LEVELS.includes(level);
    }

    async function loadSavedWords() {
      if (savedWordCache) return savedWordCache;
      if (!savedWordLoadPromise) {
        savedWordLoadPromise = (async () => {
          try {
            const words = await WL.API.listele();
            const seen = new Set();
            const out = [];
            for (const item of words) {
              const word = String(item?.word || "").trim();
              if (!word || word.split(/\s+/).length > 1) continue;
              const key = word.toLowerCase();
              if (seen.has(key)) continue;
              seen.add(key);
              out.push(word);
            }
            savedWordCache = out;
            return savedWordCache;
          } catch (err) {
            console.error("Saved word pool load failed:", err);
            savedWordCache = [];
            return savedWordCache;
          } finally {
            savedWordLoadPromise = null;
          }
        })();
      }
      return savedWordLoadPromise;
    }

    function invalidateSavedWordCache() {
      savedWordCache = null;
    }

    function setSelectedLevel(level, { persist = true, syncUI = true } = {}) {
      if (!isValidLevel(level)) return;
      State.cefr.selectedLevel = level;

      if (persist) chrome.storage.local.set({ [STORAGE_KEY]: level });
      if (syncUI) applyLevelUI(level);

      // Notify Random Word Card so the visible word always matches the selected level.
      if (typeof WL.CefrRandomWordHooks.afterLevelChange === "function") {
        WL.CefrRandomWordHooks.afterLevelChange(level);
      }
    }

    /**
     * Returns packaged CEFR words for the level.
     * Falls back to saved library words if WordData is unavailable / empty.
     */
    async function loadWordsForLevel(level) {
      if (!isValidLevel(level)) return [];

      try {
        if (WL.WordData?.getWordsForLevel) {
          const packaged = await WL.WordData.getWordsForLevel(level);
          if (Array.isArray(packaged) && packaged.length > 0) {
            return packaged;
          }
        }
      } catch (err) {
        console.error("CEFR packaged word load failed, falling back:", err);
      }

      return loadSavedWords();
    }

    function getSelectedLevel() {
      return State.cefr.selectedLevel;
    }

    function applyLevelUI(selectedLevel) {
      const group = DOM.cefrLevelGroup;
      if (group) {
        const buttons = group.querySelectorAll("[data-cefr-level]");
        buttons.forEach((btn) => {
          const btnLevel = btn.getAttribute("data-cefr-level");
          btn.classList.toggle(
            "cefr-level-btn--active",
            btnLevel === selectedLevel,
          );
        });
      }
    }

    function bindUIEvents() {
      // Level chip clicks are now handled by CefrSectionToggle
      // which calls CEFR.setSelectedLevel() and RandomWordCard.refreshForLevel()
    }

    async function init() {
      // Load persisted selection (if any), otherwise keep default A1
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        const saved = result?.[STORAGE_KEY];
        const initial = isValidLevel(saved) ? saved : State.cefr.selectedLevel;
        setSelectedLevel(initial, { persist: false, syncUI: true });
      });

      bindUIEvents();
    }

    async function loadWordsFromSelectedLevelTxt() {
      return loadWordsForLevel(getSelectedLevel());
    }

    return {
      LEVELS,
      init,
      isValidLevel,
      getSelectedLevel,
      setSelectedLevel,
      loadWordsForLevel,
      loadWordsFromSelectedLevelTxt,
      invalidateSavedWordCache,
    };
  })();

  // ── [CEFR RANDOM WORD CARD — TXT-backed word display] ───────
  const RandomWordCard = (() => {
    const LOADING_MEANING = "Anlam yükleniyor…";
    const MEANING_ERROR = "Çeviri alınamadı.";
    const HISTORY_MAX = 20;

    /** Last English token shown; used to avoid showing the same word twice in a row when possible. */
    let lastWordShown = "";
    /** Guards async meaning fetches so an older request cannot overwrite a newer word. */
    let meaningFetchSeq = 0;
    let history = [];
    let historyIndex = -1;

    function pickRandomAvoiding(words, avoid) {
      if (!words.length) return "";
      if (words.length === 1) return words[0];

      let choice = "";
      let attempts = 0;
      const maxAttempts = Math.min(80, words.length * 4);

      do {
        choice = words[Math.floor(Math.random() * words.length)];
        attempts++;
      } while (choice === avoid && attempts < maxAttempts);

      return choice;
    }

    function renderWord(word, meaningText) {
      if (DOM.cefrRandomWord) DOM.cefrRandomWord.textContent = word;
      if (DOM.cefrRandomMeaning)
        DOM.cefrRandomMeaning.textContent = WL.Translate?.formatMeaning
          ? WL.Translate.formatMeaning(meaningText, "Turkish")
          : meaningText;
    }

    function updateNavButtons() {
      if (DOM.cefrRandomBtnPrev)
        DOM.cefrRandomBtnPrev.disabled = historyIndex <= 0;
      if (DOM.cefrRandomBtnNext)
        DOM.cefrRandomBtnNext.disabled =
          historyIndex < 0 || historyIndex >= history.length - 1;
    }

    function getVisibleMeaning() {
      return (DOM.cefrRandomMeaning?.textContent || "").trim();
    }

    function upsertHistoryEntry(word, meaning, level) {
      if (!word || word === "—") return;
      const entry = {
        word,
        meaning: meaning || "",
        level: level || CEFR.getSelectedLevel(),
        timestamp: Date.now(),
      };
      const existingIndex = history.findIndex(
        (item) => item.word === word && item.level === entry.level,
      );
      if (existingIndex >= 0) {
        history[existingIndex] = { ...history[existingIndex], ...entry };
        historyIndex = existingIndex;
        updateNavButtons();
        return;
      }
      if (historyIndex < history.length - 1)
        history = history.slice(0, historyIndex + 1);
      history.push(entry);
      if (history.length > HISTORY_MAX) history.shift();
      historyIndex = history.length - 1;
      updateNavButtons();
    }

    function updateCurrentHistoryMeaning(word, meaning) {
      if (historyIndex < 0) return;
      const current = history[historyIndex];
      if (!current || current.word !== word) return;
      current.meaning = meaning || "";
      current.timestamp = Date.now();
    }

    function showHistoryAt(index) {
      if (index < 0 || index >= history.length) return;
      const entry = history[index];
      historyIndex = index;
      meaningFetchSeq++;
      lastWordShown = entry.word;
      renderWord(entry.word, entry.meaning || MEANING_ERROR);
      updateNavButtons();
      void WL.SavedWords.syncStarForWord(entry.word);
    }

    /**
     * Fetches the level list, picks a random word, updates the card.
     * Turkish meaning uses the same localhost translation stack as API.ekle (see API.cevir).
     * @param {string} level - CEFR code (e.g. "B1")
     */
    async function refreshForLevel(level) {
      const seq = ++meaningFetchSeq;

      try {
        const words = await CEFR.loadWordsForLevel(level);

        if (seq !== meaningFetchSeq) return;

        if (!words.length) {
          renderWord("—", "Kayıtlı kelime yok. Önce bir kelime kaydedin.");
          lastWordShown = "";
          void WL.SavedWords.setRandomStarIcon(false);
          return;
        }

        const next = pickRandomAvoiding(words, lastWordShown);

        lastWordShown = next;
        renderWord(next, LOADING_MEANING);
        upsertHistoryEntry(next, LOADING_MEANING, level);
        void WL.SavedWords.syncStarForWord(next);

        try {
          const meaning = await WL.API.cevir(next);
          if (seq !== meaningFetchSeq) return;
          const text = (meaning || "").trim();
          renderWord(next, text || MEANING_ERROR);
          updateCurrentHistoryMeaning(next, text || MEANING_ERROR);
        } catch (translateErr) {
          console.error("CEFR meaning (cevir):", translateErr);
          if (seq !== meaningFetchSeq) return;
          renderWord(next, MEANING_ERROR);
          updateCurrentHistoryMeaning(next, MEANING_ERROR);
        }
      } catch (err) {
        console.error("CEFR random word:", err);
        if (seq !== meaningFetchSeq) return;
        renderWord("—", "Kelime listesi yüklenemedi.");
        lastWordShown = "";
        void WL.SavedWords.setRandomStarIcon(false);
      }
    }

    /**
     * Like refreshForLevel, but draws from all six CEFR word lists combined (deduped).
     */
    async function refreshFromAllLevels() {
      const seq = ++meaningFetchSeq;

      const wordDuringLoad =
        lastWordShown || (DOM.cefrRandomWord?.textContent || "").trim() || "—";
      renderWord(wordDuringLoad, LOADING_MEANING);

      try {
        const perLevel = await Promise.all(
          CEFR.LEVELS.map((l) => CEFR.loadWordsForLevel(l)),
        );

        if (seq !== meaningFetchSeq) return;

        const combined = [...new Set(perLevel.flat())];

        if (!combined.length) {
          renderWord("—", "Kayıtlı kelime yok. Önce bir kelime kaydedin.");
          lastWordShown = "";
          void WL.SavedWords.setRandomStarIcon(false);
          return;
        }

        const next = pickRandomAvoiding(combined, lastWordShown);

        lastWordShown = next;
        renderWord(next, LOADING_MEANING);
        upsertHistoryEntry(next, LOADING_MEANING, "ALL");
        void WL.SavedWords.syncStarForWord(next);

        try {
          const meaning = await WL.API.cevir(next);
          if (seq !== meaningFetchSeq) return;
          const text = (meaning || "").trim();
          renderWord(next, text || MEANING_ERROR);
          updateCurrentHistoryMeaning(next, text || MEANING_ERROR);
        } catch (translateErr) {
          console.error("CEFR meaning (cevir, all levels):", translateErr);
          if (seq !== meaningFetchSeq) return;
          renderWord(next, MEANING_ERROR);
          updateCurrentHistoryMeaning(next, MEANING_ERROR);
        }
      } catch (err) {
        console.error("CEFR random word (all levels):", err);
        if (seq !== meaningFetchSeq) return;
        renderWord("—", "Kelime listesi yüklenemedi.");
        lastWordShown = "";
        void WL.SavedWords.setRandomStarIcon(false);
      }
    }

    function bindEvents() {
      if (DOM.cefrRandomBtnRandom) {
        DOM.cefrRandomBtnRandom.addEventListener("click", (e) => {
          e.stopPropagation();
          upsertHistoryEntry(
            lastWordShown,
            getVisibleMeaning(),
            CEFR.getSelectedLevel(),
          );
          void refreshFromAllLevels();
        });
      }

      if (DOM.cefrRandomBtnNew) {
        DOM.cefrRandomBtnNew.addEventListener("click", (e) => {
          e.stopPropagation();
          const level = CEFR.getSelectedLevel();
          upsertHistoryEntry(lastWordShown, getVisibleMeaning(), level);
          void refreshForLevel(level);
        });
      }

      if (DOM.cefrRandomBtnPrev) {
        DOM.cefrRandomBtnPrev.addEventListener("click", (e) => {
          e.stopPropagation();
          showHistoryAt(historyIndex - 1);
        });
      }

      if (DOM.cefrRandomBtnNext) {
        DOM.cefrRandomBtnNext.addEventListener("click", (e) => {
          e.stopPropagation();
          showHistoryAt(historyIndex + 1);
        });
      }

      // Keep pronunciation aligned with the random card word (same TTS approach as the main list).
      if (DOM.cefrRandomBtnPronounce) {
        DOM.cefrRandomBtnPronounce.addEventListener("click", (e) => {
          e.stopPropagation();
          const w = lastWordShown;
          if (!w || w === "—") return;

          WL.playTts(w, "en");
        });
      }

      if (DOM.cefrRandomBtnSave) {
        DOM.cefrRandomBtnSave.addEventListener("click", async (e) => {
          e.stopPropagation();
          const w = lastWordShown;
          if (!w || w === "—") return;

          // Subtle click animation (preserves existing hover/transition behavior)
          DOM.cefrRandomBtnSave.classList.remove("cefr-random-save-pop");
          void DOM.cefrRandomBtnSave.offsetWidth;
          DOM.cefrRandomBtnSave.classList.add("cefr-random-save-pop");
          setTimeout(
            () =>
              DOM.cefrRandomBtnSave?.classList.remove("cefr-random-save-pop"),
            320,
          );

          try {
            await WL.SavedWords.toggle(w);
          } catch (err) {
            console.error("CEFR save toggle failed:", err);
          }
        });
      }

      // Stop propagation on word card container so clicking anywhere inside doesn't close section
      if (DOM.cefrRandomReveal) {
        DOM.cefrRandomReveal.addEventListener("click", (e) => {
          e.stopPropagation();
        });
      }
    }

    function init() {
      WL.CefrRandomWordHooks.afterLevelChange = (level) => {
        void refreshForLevel(level);
      };

      bindEvents();
      updateNavButtons();
    }

    function getCurrentWord() {
      return lastWordShown;
    }

    return { init, refreshForLevel, getCurrentWord };
  })();

  window.WL.CEFR = CEFR;
  window.WL.RandomWordCard = RandomWordCard;
});
