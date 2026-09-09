window.WL = window.WL || {};

/**
 * @module events
 * @role Central DOM event wiring for settings, theme, filters, hub/quiz controls, export/import buttons, and word-list interactions; also exposes quiz section reveal and mode-selector FX helpers.
 * @exposes WL.QuizSectionReveal, WL.QuizModeSelectorFX
 * @depends-on WL.State, WL.DOM, WL.ThemeEngine, WL.WordList, WL.NoteManager, WL.DataManager, WL.QuizCefrMiniPanel, WL.syncQuizCefrLevelUI, WL.QuizEngine
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [EVENT BINDINGS] ───────────────────────────────────────

  if (DOM.themeBtn) {
    DOM.themeBtn.addEventListener("click", () => WL.ThemeEngine.toggle());
  }

  if (DOM.openSettingsBtn) {
    DOM.openSettingsBtn.addEventListener("click", () => {
      WL.OverlayMotion.show(DOM.settingsOverlay, { from: "right" });
    });
  }
  if (DOM.closeSettingsBtn) {
    DOM.closeSettingsBtn.addEventListener("click", () => {
      WL.OverlayMotion.hide(DOM.settingsOverlay);
    });
  }

  const settingsBtn = document.getElementById("settingsBtn");
  if (settingsBtn) {
    settingsBtn.addEventListener("click", () => {
      chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
    });
  }

  if (DOM.speechSpeed) {
    DOM.speechSpeed.addEventListener("input", () => {
      const val = parseFloat(DOM.speechSpeed.value);
      State.playbackSpeed = val;
      DOM.speedValue.textContent = val + "x";
      chrome.storage.local.set({ playbackSpeed: val });
    });
  }

  if (DOM.pronunciationVolume) {
    DOM.pronunciationVolume.addEventListener("input", () => {
      const val = parseFloat(DOM.pronunciationVolume.value);
      const clamped = Number.isFinite(val)
        ? Math.min(1, Math.max(0, val))
        : 0.8;
      State.pronunciationVolume = clamped;
      if (DOM.volumeValue) {
        DOM.volumeValue.textContent = Math.round(clamped * 100) + "%";
      }
      chrome.storage.local.set({ pronunciationVolume: clamped });
    });
  }

  if (DOM.showSourceDomainToggle) {
    DOM.showSourceDomainToggle.addEventListener("change", () => {
      State.showSourceDomain = DOM.showSourceDomainToggle.checked;
      chrome.storage.local.set({ showSourceDomain: State.showSourceDomain });
      // Re-render word list to show/hide source domain
      WL.WordList.render();
    });
  }

  function readFlowState(value) {
    if (typeof value === "boolean") {
      return { enabled: value, keepInPopup: true, preferences: {} };
    }
    const preferences = value && typeof value === "object" && value.preferences
      ? value.preferences
      : {};
    return {
      enabled: value?.enabled !== false,
      keepInPopup: preferences.keepInPopup !== false,
      preferences,
    };
  }

  function saveFlowState(patch) {
    chrome.storage.local.get(["wordListenerFlow"], (result) => {
      const current = readFlowState(result.wordListenerFlow);
      chrome.storage.local.set({
        wordListenerFlow: {
          enabled: patch.enabled ?? current.enabled,
          preferences: {
            ...current.preferences,
            ...(patch.keepInPopup === undefined ? {} : { keepInPopup: patch.keepInPopup }),
          },
        },
      });
    });
  }

  if (DOM.flowEnabledToggle) {
    DOM.flowEnabledToggle.addEventListener("change", () => {
      State.flowEnabled = DOM.flowEnabledToggle.checked;
      saveFlowState({ enabled: State.flowEnabled });
    });
  }

  if (DOM.flowKeepInPopupToggle) {
    DOM.flowKeepInPopupToggle.addEventListener("change", () => {
      State.flowKeepInPopup = DOM.flowKeepInPopupToggle.checked;
      saveFlowState({ keepInPopup: State.flowKeepInPopup });
      WL.WordList.render();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.wordListenerFlow) return;
    const next = readFlowState(changes.wordListenerFlow.newValue);
    const keepChanged = State.flowKeepInPopup !== next.keepInPopup;
    State.flowEnabled = next.enabled;
    State.flowKeepInPopup = next.keepInPopup;
    if (DOM.flowEnabledToggle) DOM.flowEnabledToggle.checked = next.enabled;
    if (DOM.flowKeepInPopupToggle) DOM.flowKeepInPopupToggle.checked = next.keepInPopup;
    if (keepChanged) WL.WordList.render();
  });

  if (DOM.filterFavBtn) {
    DOM.filterFavBtn.addEventListener("click", () => {
      State.isFilterActive = !State.isFilterActive;
      DOM.filterFavBtn.style.backgroundImage = State.isFilterActive
        ? "url('icons/star-filled.png')"
        : "url('icons/star-outline.png')";
      if (State.isFilterActive) WL.BootMotion.armList(DOM.listDiv);
      else WL.BootMotion.cancelList(DOM.listDiv);
      WL.WordList.render().then(() => {
        if (State.isFilterActive) WL.BootMotion.replayList(DOM.listDiv);
      });
    });
  }

  if (DOM.listDiv) {
    DOM.listDiv.addEventListener("click", (e) => WL.WordList.handleClick(e));

    // Add textarea auto-resize functionality
    DOM.listDiv.addEventListener("input", (e) => {
      if (e.target.classList.contains("note-textarea")) {
        WL.NoteManager.autoResizeTextarea(e.target);
      }
    });

    // Enter saves note, Shift+Enter inserts newline
    DOM.listDiv.addEventListener("keydown", (e) => {
      if (
        e.target.classList.contains("note-textarea") &&
        e.key === "Enter" &&
        !e.shiftKey
      ) {
        e.preventDefault();
        const word = e.target.closest(".note-area")?.dataset.word;
        if (word) WL.NoteManager.saveNoteFromInput(word);
      }
    });
  }

  if (DOM.undoBtn) {
    DOM.undoBtn.addEventListener("click", () => WL.WordList.undoDelete());
  }

  if (DOM.exportJsonBtn)
    DOM.exportJsonBtn.addEventListener("click", () => WL.DataManager.exportJson());
  if (DOM.exportTxtBtn)
    DOM.exportTxtBtn.addEventListener("click", () => WL.DataManager.exportTxt());
  if (DOM.exportMdBtn)
    DOM.exportMdBtn.addEventListener("click", () => WL.DataManager.exportMd());
  if (DOM.exportPdfBtn)
    DOM.exportPdfBtn.addEventListener("click", () => WL.DataManager.exportPdf());
  if (DOM.importFileInput)
    DOM.importFileInput.addEventListener("change", (e) =>
      WL.DataManager.import(e),
    );

  // ── [Quiz section — hover reveal + lock on MİNİ QUİZ click] ─
  const QuizSectionReveal = (() => {
    let isRevealed = false;
    let isLocked = false;
    let closeTimeout = null;

    function clearCloseTimer() {
      if (!closeTimeout) return;
      clearTimeout(closeTimeout);
      closeTimeout = null;
    }

    function syncDOM() {
      const sel = DOM.quizModeSelector;
      const card = DOM.quizSectionCard;
      if (!sel) return;
      const show = isRevealed || isLocked;
      sel.classList.toggle("quiz-mode-selector--revealed", show);
      if (!show) sel.classList.remove("quiz-mode-selector--entering");
      sel.setAttribute("aria-hidden", show ? "false" : "true");
      if (card) card.classList.toggle("quiz-section-card--locked", isLocked);
    }

    function open({ animate = true } = {}) {
      clearCloseTimer();
      const wasVisible = isRevealed || isLocked;
      isRevealed = true;
      syncDOM();
      if (animate && !wasVisible) {
        WL.QuizCefrMiniPanel.collapse();
        WL.syncQuizCefrLevelUI();
        requestAnimationFrame(() => {
          QuizModeSelectorFX.playEntrance();
          requestAnimationFrame(hintHubScrollBelowQuizSelector);
        });
      }
    }

    function close(immediate = false) {
      if (isLocked) return;

      const doClose = () => {
        isRevealed = false;
        syncDOM();
        WL.QuizCefrMiniPanel.collapse();
      };

      if (immediate) {
        clearCloseTimer();
        doClose();
        return;
      }

      clearCloseTimer();
      closeTimeout = setTimeout(() => {
        closeTimeout = null;
        doClose();
      }, 150);
    }

    function collapse() {
      clearCloseTimer();
      isLocked = false;
      isRevealed = false;
      syncDOM();
      WL.QuizCefrMiniPanel.collapse();
    }

    function toggleLock() {
      if (isLocked) {
        isLocked = false;
        close(true);
        return;
      }
      isLocked = true;
      open({ animate: true });
    }

    function onDocumentClick(e) {
      // Only close if locked (opened by click) and clicking outside
      if (!isLocked) return;
      const card = DOM.quizSectionCard;
      const cefrCard = DOM.cefrSectionCard;

      // Check if click is inside Quiz section
      const isInsideQuiz = card && card.contains(e.target);
      // Check if click is inside CEFR section
      const isInsideCefr = cefrCard && cefrCard.contains(e.target);

      // Only close if click is outside BOTH sections
      if (!isInsideQuiz && !isInsideCefr) {
        toggleLock(); // Close it
      }
      // If inside CEFR section, do NOT close Quiz section (independent toggles)
    }

    function init() {
      const card = DOM.quizSectionCard;
      if (!card || !DOM.quizModeSelector) return;

      collapse();

      // Stop propagation on quiz selector container so clicking inside
      // doesn't close the CEFR section (independent toggles)
      if (DOM.quizModeSelector) {
        DOM.quizModeSelector.addEventListener("click", (e) => {
          e.stopPropagation();
        });
      }

      // Click outside to close
      document.addEventListener("click", onDocumentClick);
    }

    return {
      init,
      open,
      close,
      collapse,
      toggleLock,
      isLocked: () => isLocked,
    };
  })();

  // ── [Quiz mode selector — entrance animation] ─
  const QuizModeSelectorFX = (() => {
    let entranceTimer = null;

    function playEntrance() {
      const root = DOM.quizModeSelector;
      if (!root) return;

      if (entranceTimer) {
        clearTimeout(entranceTimer);
        entranceTimer = null;
      }

      root.classList.remove("quiz-mode-selector--entering");
      void root.offsetWidth;
      root.classList.add("quiz-mode-selector--entering");

      entranceTimer = setTimeout(() => {
        root.classList.remove("quiz-mode-selector--entering");
        entranceTimer = null;
      }, 520);
    }

    return { playEntrance };
  })();

  /** Gentle scroll hint when quiz selector expands (CEFR area below). */
  function hintHubScrollBelowQuizSelector() {
    const body = DOM.hubPanelBody;
    if (!body) return;

    const maxScroll = body.scrollHeight - body.clientHeight;
    if (maxScroll <= 0) return;

    const delta = 88;
    body.scrollTo({
      top: Math.min(body.scrollTop + delta, maxScroll),
      behavior: "smooth",
    });
  }

  if (DOM.hubBtn) {
    DOM.hubBtn.addEventListener("click", () => {
      WL.OverlayMotion.show(DOM.hubPanel, { from: "left" });
      if (DOM.hubPanelBody) DOM.hubPanelBody.scrollTop = 0;
    });
  }
  if (DOM.closeHubBtn) {
    DOM.closeHubBtn.addEventListener("click", () => {
      WL.OverlayMotion.hide(DOM.hubPanel);
    });
  }
  if (DOM.hubQuizBtn) {
    DOM.hubQuizBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (DOM.quizSectionCard && DOM.quizModeSelector) {
        QuizSectionReveal.toggleLock();
      } else {
        WL.QuizEngine.start();
      }
    });
  }

  if (DOM.quizModeSavedBtn) {
    DOM.quizModeSavedBtn.addEventListener("click", () => {
      QuizSectionReveal.collapse();
      WL.QuizEngine.start("saved");
    });
  }

  if (DOM.quizModeFavoritesBtn) {
    DOM.quizModeFavoritesBtn.addEventListener("click", () => {
      QuizSectionReveal.collapse();
      WL.QuizEngine.start("favorites");
    });
  }

  if (DOM.closeQuizBtn)
    DOM.closeQuizBtn.addEventListener("click", () => WL.QuizEngine.close());
  if (DOM.quizPrevBtn) {
    DOM.quizPrevBtn.addEventListener("click", () => {
      if (State.quiz.index > 0) {
        State.quiz.index--;
        WL.QuizEngine.loadQuestion();
      }
    });
  }
  if (DOM.quizNextBtn) {
    DOM.quizNextBtn.addEventListener("click", () => {
      // Allow skipping: persist unanswered questions as null
      if (!State.quiz.answers) State.quiz.answers = [];
      if (typeof State.quiz.answers[State.quiz.index] === "undefined") {
        State.quiz.answers[State.quiz.index] = null;
      }
      State.quiz.index++;
      WL.QuizEngine.loadQuestion();
    });
  }
  if (DOM.quizRestartBtn) {
    DOM.quizRestartBtn.addEventListener("click", () => {
      WL.QuizEngine.start(State.quiz.mode || "saved");
    });
  }

  window.WL.QuizSectionReveal = QuizSectionReveal;
  window.WL.QuizModeSelectorFX = QuizModeSelectorFX;
});
