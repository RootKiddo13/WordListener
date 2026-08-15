window.WL = window.WL || {};

/**
 * @module match-game
 * @role Prepares CEFR-level word–translation pairs and manages match-game overlay state (card selection, pairing logic, win detection) without owning list rendering.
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

    function resetState() {
      state.cefrLevel = null;
      state.pairs = [];
      state.activeCards = [];
      state.selectedCards = [];
      state.locked = false;
      state.matchedPairs = 0;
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
          text: p.translation,
          type: "translation",
        });
      }
      // Shuffle each column independently
      return {
        words: shuffle(wordCards),
        translations: shuffle(translationCards),
      };
    }

    async function init(level) {
      resetState();
      state.cefrLevel = level;

      try {
        // Load words from CEFR data (data/cefr.json)
        console.log("[MatchEngine] Loading CEFR words for level:", level);
        const cefrWords = await WL.CEFR.loadWordsForLevel(level);
        console.log(
          "[MatchEngine] CEFR words count:",
          cefrWords?.length || 0,
          "for level:",
          level,
        );

        if (!cefrWords?.length) {
          console.error("[MatchEngine] No CEFR words found for level", level);
          return;
        }

        // CEFR words are simple strings, convert to objects
        const pool = cefrWords.map((w) => ({ word: w }));
        console.log("[MatchEngine] Pool sample:", pool.slice(0, 3));

        const chosen = pickRandom(pool, PAIR_COUNT);
        console.log("[MatchEngine] Chosen words:", chosen);

        if (!chosen.length) {
          console.warn(
            "[MatchEngine] No eligible words found for level",
            level,
          );
          return;
        }

        const pairs = [];
        for (const item of chosen) {
          const word = item?.word || "";
          console.log("[MatchEngine] Translating word:", word);
          // Translate CEFR word using Google Translate API
          let translation = "";
          try {
            // Use Google Translate API (same as main translate feature)
            const url = `https://translate.google.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(word)}`;
            const res = await fetch(url);
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data) && Array.isArray(data[0])) {
                for (const sentence of data[0]) {
                  if (
                    Array.isArray(sentence) &&
                    typeof sentence[0] === "string"
                  ) {
                    translation += sentence[0];
                  }
                }
              }
            }
            translation = translation.trim();
            console.log(
              "[MatchEngine] Google translate for",
              word,
              ":",
              translation,
            );
          } catch (err) {
            console.error(
              "[MatchEngine] Google translate error for",
              word,
              ":",
              err,
            );
            // Fallback to mymemory API
            try {
              translation = await WL.API.cevir(word, "en", "tr");
              translation = (translation || "").trim();
              console.log(
                "[MatchEngine] Fallback mymemory for",
                word,
                ":",
                translation,
              );
            } catch (err2) {
              translation = "";
            }
          }
          // Validate translation - reject if it looks like garbage
          if (
            !translation ||
            translation.toLowerCase() === word.toLowerCase() ||
            /^(\d+[,.]?\d*|\d{1,2})$/.test(translation)
          ) {
            console.warn(
              "[MatchEngine] Invalid translation for",
              word,
              ":",
              translation,
            );
            translation = "";
          }
          // Skip if no valid translation found
          if (!word || !translation) {
            console.warn("[MatchEngine] Skipping word - no translation:", word);
            continue;
          }
          pairs.push({
            pairId:
              "pair-" +
              Date.now() +
              "-" +
              pairs.length +
              "-" +
              word.toLowerCase().replace(/\s+/g, "-"),
            word,
            translation,
          });
          if (pairs.length >= PAIR_COUNT) break;
        }
        console.log("[MatchEngine] Final pairs:", pairs);

        state.pairs = pairs;
        state.activeCards = generateCards(pairs);
        console.log("[MatchEngine] activeCards:", state.activeCards);
      } catch (err) {
        console.error("[MatchEngine] init() error:", err);
      }
    }

    async function start(level) {
      console.log("[MatchEngine] start() called with level:", level);
      const resolvedLevel =
        level ||
        State.quiz?.cefrLevel ||
        (typeof WL.CEFR?.getSelectedLevel === "function"
          ? WL.CEFR.getSelectedLevel()
          : "");
      console.log("[MatchEngine] resolvedLevel:", resolvedLevel);

      // Show overlay and reset UI
      const overlay = document.getElementById(OVERLAY_ID);
      const grid = document.getElementById(GRID_ID);
      const result = document.getElementById(RESULT_ID);
      console.log(
        "[MatchEngine] overlay element:",
        !!overlay,
        "grid element:",
        !!grid,
      );
      if (overlay) overlay.style.display = "flex";
      if (grid) grid.style.display = "";
      if (result) result.style.display = "none";

      try {
        await init(resolvedLevel);
        console.log("[MatchEngine] activeCards", state.activeCards);
        renderGrid();
      } catch (err) {
        console.error("[MatchEngine] Error during start:", err);
      }
    }

    function close() {
      const overlay = document.getElementById(OVERLAY_ID);
      const grid = document.getElementById(GRID_ID);
      const result = document.getElementById(RESULT_ID);
      const wordsCol = document.getElementById("match-game-words");
      const meaningsCol = document.getElementById("match-game-meanings");

      if (overlay) overlay.style.display = "none";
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
      init,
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
