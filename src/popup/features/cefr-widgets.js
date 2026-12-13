window.WL = window.WL || {};

/**
 * @module cefr-widgets
 * @role UI widgets for the CEFR section and quiz mini-panels: toggling the random-word card, level chips, question-count selector, and tag-based quiz launcher. Wires click handlers that delegate word loading and quiz starts to other modules.
 * @exposes WL.CefrSectionToggle, WL.CefrRandomWordHooks, WL.QuizCefrMiniPanel, WL.QuizCountSelector, WL.QuizTagMiniPanel
 * @depends-on WL.State, WL.DOM, WL.RandomWordCard, WL.CEFR, WL.QuizSectionReveal, WL.QuizEngine, WL.API, WL.escapeHtml
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [CEFR Section — Click to toggle chips AND word card] ───
  // Replaces CefrRevealFlow (hover-based) with click-only control
  const CefrSectionToggle = (() => {
    let isOpen = false;
    let enterTimer = null;

    function syncChips() {
      const chips = DOM.cefrSectionCard?.querySelector(
        ".cefr-section-card__chips",
      );
      if (!chips) return;
      chips.classList.toggle("cefr-section-card__chips--open", isOpen);
      if (!isOpen) chips.classList.remove("cefr-random-entering");
      chips.setAttribute("aria-hidden", isOpen ? "false" : "true");
    }

    function syncCard() {
      const reveal = DOM.cefrRandomReveal;
      if (!reveal) return;
      reveal.classList.toggle("is-open", isOpen);
      if (!isOpen) reveal.classList.remove("cefr-random-entering");
      reveal.setAttribute("aria-hidden", isOpen ? "false" : "true");
    }

    function playEnter() {
      const chips = DOM.cefrSectionCard?.querySelector(
        ".cefr-section-card__chips",
      );
      const reveal = DOM.cefrRandomReveal;
      if (enterTimer) {
        clearTimeout(enterTimer);
        enterTimer = null;
      }
      chips?.classList.remove("cefr-random-entering");
      reveal?.classList.remove("cefr-random-entering");
      if (reveal) void reveal.offsetWidth;
      chips?.classList.add("cefr-random-entering");
      reveal?.classList.add("cefr-random-entering");
      enterTimer = setTimeout(() => {
        chips?.classList.remove("cefr-random-entering");
        reveal?.classList.remove("cefr-random-entering");
        enterTimer = null;
      }, 560);
    }

    function open() {
      if (isOpen) return;
      isOpen = true;
      syncChips();
      syncCard();
      playEnter();
      // Load initial word if needed
      const currentWord = WL.RandomWordCard.getCurrentWord();
      if (!currentWord || currentWord === "—") {
        const level = WL.CEFR.getSelectedLevel();
        void WL.RandomWordCard.refreshForLevel(level);
      }
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      syncChips();
      syncCard();
    }

    function toggle() {
      if (isOpen) close();
      else open();
    }

    function onDocumentClick(e) {
      if (!isOpen) return;
      const card = DOM.cefrSectionCard;
      const quizCard = DOM.quizSectionCard;

      // Check if click is inside CEFR section
      const isInsideCefr =
        (card && card.contains(e.target)) ||
        (DOM.cefrRandomReveal && DOM.cefrRandomReveal.contains(e.target));
      // Check if click is inside Quiz section
      const isInsideQuiz = quizCard && quizCard.contains(e.target);

      // Only close if click is outside BOTH sections
      if (!isInsideCefr && !isInsideQuiz) {
        close();
      }
      // If inside Quiz section, do NOT close CEFR section (independent toggles)
    }

    function onLevelChipClick(e) {
      const btn = e.target.closest("[data-cefr-level]");
      if (!btn) return;

      // Stop propagation to prevent section toggle
      e.stopPropagation();

      const level = btn.getAttribute("data-cefr-level");
      if (!WL.CEFR.isValidLevel(level)) return;

      // Select the level
      WL.CEFR.setSelectedLevel(level);

      // Refresh word card with new level
      void WL.RandomWordCard.refreshForLevel(level);

      // Keep section open
    }

    function init() {
      const trigger = DOM.cefrSectionCard?.querySelector(
        "#cefr-random-word-trigger",
      );
      if (!trigger) return;

      collapse();

      // Click trigger to toggle everything
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        toggle();
      });

      // Level chip clicks - select level and refresh word
      if (DOM.cefrLevelGroup) {
        DOM.cefrLevelGroup.addEventListener("click", onLevelChipClick);
      }

      // Stop propagation on chips container to prevent section from closing
      const chips = DOM.cefrSectionCard?.querySelector(
        ".cefr-section-card__chips",
      );
      if (chips) {
        chips.addEventListener("click", (e) => {
          e.stopPropagation();
        });
      }

      // Close when clicking outside
      document.addEventListener("click", onDocumentClick);
    }

    function collapse() {
      if (enterTimer) {
        clearTimeout(enterTimer);
        enterTimer = null;
      }
      isOpen = false;
      syncChips();
      syncCard();
    }

    return { init, open, close, collapse, toggle, isOpen: () => isOpen };
  })();

  // ── [CEFR ↔ Random Word Card bridge] ───────────────────────
  // Assigned by RandomWordCard.init() before CEFR restores persisted level.
  const CefrRandomWordHooks = {
    afterLevelChange: null,
  };

  // ── [Quiz CEFR mini-panel — independent from main CEFR selector] ─
  const QuizCefrMiniPanel = (() => {
    let isOpen = false;

    function getQuizLevel() {
      const level = State.quiz.cefrLevel;
      return WL.CEFR.isValidLevel(level) ? level : "A1";
    }

    function setQuizLevel(level) {
      if (!WL.CEFR.isValidLevel(level)) return;
      State.quiz.cefrLevel = level;
    }

    const COUNT_OPTIONS = [5, 10, 20, 30, 50];
    const COUNT_STORAGE_KEY = "quizCefrQuestionCount";

    function getQuizCount() {
      const c = State.quiz.cefrQuestionCount;
      return COUNT_OPTIONS.includes(c) ? c : 10;
    }

    function setQuizCount(n, { persist = true } = {}) {
      State.quiz.cefrQuestionCount = n;
      if (persist) chrome.storage.local.set({ [COUNT_STORAGE_KEY]: n });
      syncCountUI();
    }

    function syncCountUI() {
      if (!DOM.quizCefrMiniPanel) return;
      const count = getQuizCount();
      DOM.quizCefrMiniPanel
        .querySelectorAll("[data-quiz-cefr-count]")
        .forEach((btn) => {
          const v = parseInt(btn.getAttribute("data-quiz-cefr-count"), 10);
          const isActive = v === count;
          btn.classList.toggle("quiz-cefr-mini-btn--active", isActive);
          btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        });
    }

    function syncLevelUI() {
      const level = getQuizLevel();
      if (DOM.quizModeCefrLabel) {
        DOM.quizModeCefrLabel.textContent = `CEFR Words (${level})`;
      }
      if (!DOM.quizCefrMiniPanel) return;
      DOM.quizCefrMiniPanel
        .querySelectorAll("[data-quiz-cefr-level]")
        .forEach((btn) => {
          const btnLevel = btn.getAttribute("data-quiz-cefr-level");
          const isActive = btnLevel === level;
          btn.classList.toggle("quiz-cefr-mini-btn--active", isActive);
          btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        });
      syncCountUI();
    }

    function updateArrow() {
      if (DOM.quizModeCefrArrow) {
        DOM.quizModeCefrArrow.textContent = isOpen ? "▲" : "▼";
      }
      if (DOM.quizModeCefrToggle) {
        DOM.quizModeCefrToggle.setAttribute(
          "aria-expanded",
          isOpen ? "true" : "false",
        );
        DOM.quizModeCefrToggle.classList.toggle(
          "quiz-mode-cefr-toggle--open",
          isOpen,
        );
      }
    }

    function collapse() {
      isOpen = false;
      if (DOM.quizCefrMiniPanel) {
        DOM.quizCefrMiniPanel.classList.remove("quiz-cefr-mini-panel--open");
        DOM.quizCefrMiniPanel.setAttribute("aria-hidden", "true");
      }
      updateArrow();
    }

    function expand() {
      isOpen = true;
      syncLevelUI();
      if (DOM.quizCefrMiniPanel) {
        DOM.quizCefrMiniPanel.classList.add("quiz-cefr-mini-panel--open");
        DOM.quizCefrMiniPanel.setAttribute("aria-hidden", "false");
      }
      updateArrow();
    }

    function toggle() {
      if (isOpen) collapse();
      else expand();
    }

    function selectQuizLevel(level) {
      if (!WL.CEFR.isValidLevel(level)) return;
      setQuizLevel(level);
      syncLevelUI();
      setTimeout(collapse, 150);
    }

    function startQuizNow() {
      collapse();
      WL.QuizSectionReveal.collapse();
      void WL.QuizEngine.start("cefr");
    }

    function bindEvents() {
      if (DOM.quizModeCefrStart) {
        DOM.quizModeCefrStart.addEventListener("click", (e) => {
          e.stopPropagation();
          startQuizNow();
        });
      }

      if (DOM.quizModeCefrToggle) {
        DOM.quizModeCefrToggle.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
      }

      if (DOM.quizCefrMiniPanel) {
        DOM.quizCefrMiniPanel.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-quiz-cefr-level]");
          if (!btn) return;
          e.stopPropagation();
          const level = btn.getAttribute("data-quiz-cefr-level");
          selectQuizLevel(level);
        });
      }
    }

    function init() {
      if (!WL.CEFR.isValidLevel(State.quiz.cefrLevel)) {
        State.quiz.cefrLevel = "A1";
      }
      collapse();
      syncLevelUI();
      bindEvents();
    }

    return {
      init,
      collapse,
      expand,
      toggle,
      syncLevelUI,
      getQuizLevel,
      isOpen: () => isOpen,
    };
  })();

  function syncQuizCefrLevelUI() {
    QuizCefrMiniPanel.syncLevelUI();
  }

  // ── [GLOBAL QUIZ COUNT SELECTOR] ─────────────────────────────
  const QuizCountSelector = (() => {
    const COUNT_OPTIONS = [5, 10, 20, 30, 50];
    const STORAGE_KEY = "quizQuestionCount";

    function get() {
      const c = State.quiz.questionCount;
      return COUNT_OPTIONS.includes(c) ? c : 10;
    }

    function set(n, { persist = true } = {}) {
      State.quiz.questionCount = n;
      if (persist) chrome.storage.local.set({ [STORAGE_KEY]: n });
      syncUI();
    }

    function syncUI() {
      if (!DOM.quizGlobalCountRow) return;
      const count = get();
      DOM.quizGlobalCountRow
        .querySelectorAll("[data-quiz-count]")
        .forEach((btn) => {
          const v = parseInt(btn.getAttribute("data-quiz-count"), 10);
          btn.classList.toggle("quiz-cefr-mini-btn--active", v === count);
        });
    }

    function init() {
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        const saved = result?.[STORAGE_KEY];
        if (COUNT_OPTIONS.includes(saved)) State.quiz.questionCount = saved;
        syncUI();
      });
      if (DOM.quizGlobalCountRow) {
        DOM.quizGlobalCountRow.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-quiz-count]");
          if (!btn) return;
          const n = parseInt(btn.getAttribute("data-quiz-count"), 10);
          if (COUNT_OPTIONS.includes(n)) set(n);
        });
      }
    }

    return { init, get, set, syncUI };
  })();

  // ── [QUIZ TAG MINI PANEL — Tag-based quiz mode selector] ───────
  const QuizTagMiniPanel = (() => {
    let isOpen = false;

    function updateArrow() {
      if (DOM.quizModeTagsArrow) {
        DOM.quizModeTagsArrow.textContent = isOpen ? "▲" : "▼";
      }
      if (DOM.quizModeTagsToggle) {
        DOM.quizModeTagsToggle.setAttribute(
          "aria-expanded",
          isOpen ? "true" : "false",
        );
      }
    }

    function collapse() {
      isOpen = false;
      if (DOM.quizTagsMiniPanel) {
        DOM.quizTagsMiniPanel.classList.remove("quiz-cefr-mini-panel--open");
        DOM.quizTagsMiniPanel.setAttribute("aria-hidden", "true");
      }
      updateArrow();
    }

    async function expand() {
      isOpen = true;
      if (DOM.quizTagsMiniPanel) {
        DOM.quizTagsMiniPanel.classList.add("quiz-cefr-mini-panel--open");
        DOM.quizTagsMiniPanel.setAttribute("aria-hidden", "false");
      }
      updateArrow();
      await renderChips();
    }

    function toggle() {
      if (isOpen) collapse();
      else expand();
    }

    async function renderChips() {
      if (!DOM.quizTagsChipRow) return;
      let allTags, allWords;
      try {
        [allTags, allWords] = await Promise.all([
          WL.API.etiketListele(),
          WL.API.listele(),
        ]);
      } catch (_) {
        DOM.quizTagsChipRow.innerHTML =
          '<span style="font-size:10px; color:var(--text-mute);">Yüklenemedi.</span>';
        return;
      }
      if (!allTags.length) {
        DOM.quizTagsChipRow.innerHTML =
          '<span style="font-size:10px; color:var(--text-mute);">Henüz etiket yok. Kelime kartlarından etiket ekleyin.</span>';
        return;
      }
      DOM.quizTagsChipRow.innerHTML = "";
      allTags.forEach((tag) => {
        const count = allWords.filter(
          (w) => Array.isArray(w.tags) && w.tags.includes(tag),
        ).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-tag-chip";
        btn.innerHTML =
          WL.escapeHtml(tag) +
          '<span class="quiz-tag-chip__count">•' +
          count +
          "</span>";
        btn.setAttribute("data-quiz-tag", tag);
        DOM.quizTagsChipRow.appendChild(btn);
      });
    }

    function bindEvents() {
      if (DOM.quizModeTagsToggle) {
        DOM.quizModeTagsToggle.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
      }
      if (DOM.quizModeTagsStart) {
        DOM.quizModeTagsStart.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
      }
      if (DOM.quizTagsChipRow) {
        DOM.quizTagsChipRow.addEventListener("click", (e) => {
          const chip = e.target.closest("[data-quiz-tag]");
          if (!chip) return;
          const tag = chip.getAttribute("data-quiz-tag");
          collapse();
          WL.QuizSectionReveal.collapse();
          WL.QuizEngine.start("tag", tag);
        });
      }
    }

    function init() {
      collapse();
      bindEvents();
    }

    return { init, collapse, expand, toggle, isOpen: () => isOpen };
  })();

  window.WL.CefrSectionToggle = CefrSectionToggle;
  window.WL.CefrRandomWordHooks = CefrRandomWordHooks;
  window.WL.QuizCefrMiniPanel = QuizCefrMiniPanel;
  window.WL.QuizCountSelector = QuizCountSelector;
  window.WL.QuizTagMiniPanel = QuizTagMiniPanel;
  window.WL.syncQuizCefrLevelUI = syncQuizCefrLevelUI;
});
