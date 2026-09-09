window.WL = window.WL || {};

/**
 * @module match-game
 * @role Prepares word–translation pairs from saved words (CEFR fill if needed) and manages match-game overlay state.
 * @exposes WL.MatchEngine
 * @depends-on WL.State, WL.DOM, WL.CEFR, WL.API
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [MATCH ENGINE — Word Match Game (data prep only)] ────────
  // Prepares card data from quiz words; no DOM rendering.
  const MatchEngine = (() => {
    const PAIR_COUNT = 4;

    const OVERLAY_ID = "match-game-overlay";
    const GRID_ID = "match-game-grid";
    const RESULT_ID = "match-game-result";

    const state = {
      cefrLevel: null,
      pairs: [],
      activeCards: [],
      selectedCards: [],
      locked: false,
      matchedPairs: 0,
    };
    let runId = 0;

    function resetState() {
      state.cefrLevel = null;
      state.pairs = [];
      state.activeCards = [];
      state.selectedCards = [];
      state.locked = false;
      state.matchedPairs = 0;
    }

    function normalizeWord(word) {
      return (word || "").trim().toLowerCase();
    }

    function isValidTranslation(word, translation) {
      const text = (translation || "").trim();
      if (!text) return false;
      if (text.toLowerCase() === (word || "").trim().toLowerCase()) return false;
      if (/^(\d+[,.]?\d*|\d{1,2})$/.test(text)) return false;
      return true;
    }

    function makePair(word, translation, index) {
      return {
        pairId:
          "pair-" +
          index +
          "-" +
          Date.now() +
          "-" +
          word.toLowerCase().replace(/\s+/g, "-"),
        word,
        translation,
      };
    }

    function applyPairs(pairs) {
      state.pairs = pairs;
      state.activeCards = generateCards(pairs);
    }

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    function pickRandom(list, count) {
      const pool = [...list];
      shuffle(pool);
      return pool.slice(0, Math.min(count, pool.length));
    }

    function generateCards(pairs) {
      // Create separate arrays for words and translations
      const wordCards = [];
      const translationCards = [];
      for (const p of pairs) {
        wordCards.push({ pairId: p.pairId, text: p.word, type: "word" });
        translationCards.push({
          pairId: p.pairId,
          text: WL.Translate.formatMeaning(p.translation, "Turkish"),
          type: "translation",
        });
      }
      // Shuffle each column independently
      return {
        words: shuffle(wordCards),
        translations: shuffle(translationCards),
      };
    }

    async function pairsFromSaved() {
      const words = await WL.API.listele();
      const eligible = [];
      const seen = new Set();
      for (const item of words || []) {
        const word = (item.word || "").trim();
        const translation = WL.Translate.formatMeaning(
          (item.meaning || item.translation || "").trim(),
          "Turkish",
        );
        if (word.length < 2 || !isValidTranslation(word, translation)) continue;
        const key = normalizeWord(word);
        if (seen.has(key)) continue;
        seen.add(key);
        eligible.push(makePair(word, translation, eligible.length));
      }
      return pickRandom(eligible, PAIR_COUNT);
    }

    async function translateWord(word) {
      try {
        const result = await WL.Translate.translate({
          text: word,
          source: "en",
          target: "tr",
        });
        return WL.Translate.formatMeaning(
          (result.ok ? result.translation : "").trim(),
          "Turkish",
        );
      } catch (err) {
        console.warn("[MatchEngine] Translate error for", word, err);
        return "";
      }
    }

    async function pairsFromCefr(level, needed, excludeWords) {
      if (needed <= 0) return [];
      const cefrWords = await WL.CEFR.loadWordsForLevel(level);
      if (!cefrWords?.length) return [];
      const exclude = new Set(
        (excludeWords || []).map((word) => normalizeWord(word)),
      );
      const candidates = shuffle(
        cefrWords
          .map((item) =>
            typeof item === "string" ? item.trim() : String(item || "").trim(),
          )
          .filter((word) => word && !exclude.has(normalizeWord(word))),
      );
      const batch = candidates.slice(0, Math.max(needed * 3, needed));
      const results = await Promise.all(
        batch.map(async (word) => ({
          word,
          translation: await translateWord(word),
        })),
      );
      const pairs = [];
      for (const { word, translation } of results) {
        if (!isValidTranslation(word, translation)) continue;
        pairs.push(makePair(word, translation, 100 + pairs.length));
        if (pairs.length >= needed) break;
      }
      return pairs;
    }

    function renderSkeleton() {
      const wordsCol = document.getElementById("match-game-words");
      const meaningsCol = document.getElementById("match-game-meanings");
      if (!wordsCol || !meaningsCol) return;
      wordsCol.innerHTML = "";
      meaningsCol.innerHTML = "";
      for (let i = 0; i < PAIR_COUNT; i++) {
        const wordEl = document.createElement("div");
        wordEl.className = "match-card match-card--skeleton";
        wordsCol.appendChild(wordEl);
        const meaningEl = document.createElement("div");
        meaningEl.className = "match-card match-card--skeleton";
        meaningsCol.appendChild(meaningEl);
      }
    }

    async function start(level) {
      const token = ++runId;
      const resolvedLevel =
        level ||
        State.quiz?.cefrLevel ||
        (typeof WL.CEFR?.getSelectedLevel === "function"
          ? WL.CEFR.getSelectedLevel()
          : "") ||
        "A1";

      resetState();
      state.cefrLevel = resolvedLevel;
      state.locked = true;

      const overlay = document.getElementById(OVERLAY_ID);
      const grid = document.getElementById(GRID_ID);
      const result = document.getElementById(RESULT_ID);
      if (overlay) WL.OverlayMotion.show(overlay, { from: "up" });
      if (grid) grid.style.display = "";
      if (result) result.style.display = "none";
      renderSkeleton();

      try {
        const saved = await pairsFromSaved();
        if (token !== runId) return;

        if (saved.length >= PAIR_COUNT) {
          applyPairs(saved);
          state.locked = false;
          renderGrid();
          return;
        }

        const extra = await pairsFromCefr(
          resolvedLevel,
          PAIR_COUNT - saved.length,
          saved.map((pair) => pair.word),
        );
        if (token !== runId) return;

        const pairs = [...saved, ...extra].slice(0, PAIR_COUNT);
        if (!pairs.length) {
          state.activeCards = { words: [], translations: [] };
          state.locked = false;
          renderGrid();
          return;
        }
        applyPairs(pairs);
        state.locked = false;
        renderGrid();
      } catch (err) {
        console.error("[MatchEngine] Error during start:", err);
        if (token !== runId) return;
        state.locked = false;
        renderGrid();
      }
    }

    function close() {
      runId += 1;
      const overlay = document.getElementById(OVERLAY_ID);
      const grid = document.getElementById(GRID_ID);
      const result = document.getElementById(RESULT_ID);
      const wordsCol = document.getElementById("match-game-words");
      const meaningsCol = document.getElementById("match-game-meanings");

      if (overlay) WL.OverlayMotion.hide(overlay);
      // Clear column contents, not the grid structure!
      if (wordsCol) wordsCol.innerHTML = "";
      if (meaningsCol) meaningsCol.innerHTML = "";
      if (grid) grid.style.display = "";
      if (result) result.style.display = "none";

      resetState();
    }

    /** Shows the result screen when all pairs are matched. */
    function showResult() {
      const grid = document.getElementById(GRID_ID);
      const result = document.getElementById(RESULT_ID);
      if (grid) grid.style.display = "none";
      if (result) result.style.display = "flex";
    }

    /**
     * Renders cards into two columns: English words on left, Turkish meanings on right.
     */
    function renderGrid() {
      const wordsCol = document.getElementById("match-game-words");
      const meaningsCol = document.getElementById("match-game-meanings");

      if (!wordsCol || !meaningsCol) {
        console.warn("[MatchEngine] Columns not found");
        return;
      }

      wordsCol.innerHTML = "";
      meaningsCol.innerHTML = "";

      if (
        !state.activeCards?.words?.length ||
        !state.activeCards?.translations?.length
      ) {
        // Show error in columns instead of destroying the grid structure
        wordsCol.innerHTML =
          '<div class="match-card" style="opacity:0.6;cursor:default;border:2px dashed #ef4444;">Kartlar yüklenemedi</div>';
        meaningsCol.innerHTML =
          '<div class="match-card" style="opacity:0.6;cursor:default;border:2px dashed #ef4444;">Lütfen konsolu kontrol edin</div>';
        console.error(
          "[MatchEngine] No cards to render. activeCards:",
          JSON.stringify(state.activeCards),
        );
        console.error("[MatchEngine] pairs:", state.pairs);
        return;
      }

      // Render English words in left column
      console.log("[MatchEngine] Rendering words:", state.activeCards.words);
      for (const card of state.activeCards.words) {
        const el = document.createElement("div");
        el.className = "match-card";
        el.dataset.pairId = card.pairId;
        el.dataset.type = "word";
        el.textContent = card.text;
        el.addEventListener("click", () => handleCardClick(el));
        wordsCol.appendChild(el);
      }

      // Render Turkish meanings in right column
      console.log(
        "[MatchEngine] Rendering translations:",
        state.activeCards.translations,
      );
      for (const card of state.activeCards.translations) {
        const el = document.createElement("div");
        el.className = "match-card";
        el.dataset.pairId = card.pairId;
        el.dataset.type = "meaning";
        el.textContent = card.text;
        el.addEventListener("click", () => handleCardClick(el));
        meaningsCol.appendChild(el);
      }

      const stampEnter = (col) => {
        Array.from(col.children).forEach((el, index) => {
          el.style.setProperty("--i", String(index));
          el.classList.add("wl-match-enter");
        });
      };
      stampEnter(wordsCol);
      stampEnter(meaningsCol);
      setTimeout(() => {
        wordsCol.querySelectorAll(".wl-match-enter").forEach((el) => {
          el.classList.remove("wl-match-enter");
          el.style.removeProperty("--i");
        });
        meaningsCol.querySelectorAll(".wl-match-enter").forEach((el) => {
          el.classList.remove("wl-match-enter");
          el.style.removeProperty("--i");
        });
      }, 700);
    }

    /**
     * Handles click on a match card.
     * Toggles .active, compares pairIds when 2 selected, shows feedback.
     * @param {HTMLElement} cardEl
     */
    function handleCardClick(cardEl) {
      if (!cardEl || state.locked) return;
      if (cardEl.classList.contains("matched")) return;
      if (cardEl.classList.contains("active")) return;
      if (state.selectedCards.length >= 2) return;

      cardEl.classList.add("active");
      state.selectedCards.push(cardEl);

      if (state.selectedCards.length === 2) {
        checkMatch();
      }
    }

    /**
     * Compares the two selected cards by pairId.
     * On match: adds .matched, clears selection, increments counter.
     * On mismatch: adds .shake, waits 600ms, clears selection.
     */
    function checkMatch() {
      const [first, second] = state.selectedCards;
      const isMatch = first.dataset.pairId === second.dataset.pairId;

      if (isMatch) {
        first.classList.add("matched");
        second.classList.add("matched");
        first.classList.remove("active");
        second.classList.remove("active");
        state.selectedCards = [];
        state.matchedPairs++;

        // Check for game completion
        if (state.matchedPairs >= PAIR_COUNT) {
          setTimeout(showResult, 350);
        }
      } else {
        state.locked = true;
        first.classList.add("shake");
        second.classList.add("shake");
        setTimeout(() => {
          first.classList.remove("active", "shake");
          second.classList.remove("active", "shake");
          state.selectedCards = [];
          state.locked = false;
        }, 600);
      }
    }

    return {
      start,
      close,
      renderGrid,
      handleCardClick,
      checkMatch,
      showResult,
      generateCards,
      shuffle,
      state,
    };
  })();

  // Expose for debugging / cross-module integration in later phases.
  window.MatchEngine = MatchEngine;

  // ── [MATCH ENGINE — UI bindings] ───────────────────────────
  const hubMatchBtn = document.getElementById("hubMatchBtn");
  console.log("[MatchEngine] hubMatchBtn found:", !!hubMatchBtn);
  if (hubMatchBtn) {
    hubMatchBtn.addEventListener("click", () => {
      console.log("[MatchEngine] hubMatchBtn clicked");
      const level =
        (typeof WL.CEFR?.getSelectedLevel === "function"
          ? WL.CEFR.getSelectedLevel()
          : "A1") || "A1";
      console.log("[MatchEngine] Starting with level:", level);
      void MatchEngine.start(level);
    });
  }

  const matchCloseBtn = document.getElementById("match-game-close-btn");
  if (matchCloseBtn) {
    matchCloseBtn.addEventListener("click", () => MatchEngine.close());
  }

  const matchPlayAgainBtn = document.getElementById(
    "match-game-play-again-btn",
  );
  if (matchPlayAgainBtn) {
    matchPlayAgainBtn.addEventListener("click", () => {
      const level =
        MatchEngine.state.cefrLevel ||
        (typeof WL.CEFR?.getSelectedLevel === "function"
          ? WL.CEFR.getSelectedLevel()
          : "A1") ||
        "A1";
      void MatchEngine.start(level);
    });
  }

  window.WL.MatchEngine = MatchEngine;
});
