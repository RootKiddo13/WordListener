window.WL = window.WL || {};

/**
 * @module core
 * @role Defines the popup's shared application state object and a one-time DOM element cache used by all other modules. Also provides global TTS playback and the tag-delete confirmation modal helper.
 * @exposes WL.State, WL.DOM
 * @depends-on WL.escapeHtml
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  // ── [STATE MANAGER — Single Source of Truth] ───────────────
  const State = {
    theme: "dark",
    playbackSpeed: 1.0,
    pronunciationVolume: 0.8,
    showNotifications: true,
    showSourceDomain: false,
    flowEnabled: true,
    flowKeepInPopup: true,
    isFilterActive: false,
    activeTag: "",
    showTaggedOnly: false,
    lastDeletedWord: "",
    undoTimeout: null,
    search: {
      isOpen: false,
      text: "",
    },
    cefr: {
      // Main CEFR selector — random word card only (independent from quiz)
      selectedLevel: "A1",
    },
    quiz: {
      words: [],
      sourceWords: [],
      index: 0,
      correct: 0,
      total: 5,
      active: false,
      mode: "saved",
      cefrLevel: "A1",
      cefrQuestionCount: 10,
      questionCount: 10,
    },
    translate: {
      sourceLang: "en",
      targetLang: "tr",
    },
  };

  // ── [DOM CACHE — Query once, reuse everywhere] ─────────────
  const DOM = {
    listDiv: document.getElementById("word-list"),
    settingsOverlay: document.getElementById("settings-overlay"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    themeBtn: document.getElementById("themeBtn"),
    speechSpeed: document.getElementById("speechSpeed"),
    speedValue: document.getElementById("speedValue"),
    pronunciationVolume: document.getElementById("pronunciationVolume"),
    volumeValue: document.getElementById("volumeValue"),
    filterFavBtn: document.getElementById("filterFavBtn"),
    tagFilterBtn: document.getElementById("tagFilterBtn"),
    tagFilterStrip: document.getElementById("tagFilterStrip"),
    undoToast: document.getElementById("undo-toast"),
    undoBtn: document.getElementById("undoBtn"),
    progressBar: document.getElementById("undo-progress"),
    exportJsonBtn: document.getElementById("exportJson"),
    exportTxtBtn: document.getElementById("exportTxt"),
    exportMdBtn: document.getElementById("exportMdBtn"),
    exportPdfBtn: document.getElementById("exportPdfBtn"),
    importFileInput: document.getElementById("importFile"),
    importLabel: document.querySelector('label[for="importFile"]'),
    hubBtn: document.getElementById("hubBtn"),
    hubPanel: document.getElementById("hubPanel"),
    hubPanelBody: document.querySelector(".hub-panel-body"),
    closeHubBtn: document.getElementById("closeHubBtn"),
    hubQuizBtn: document.getElementById("hubQuizBtn"),
    quizSectionCard: document.querySelector(".quiz-section-card"),
    quizModeSelector: document.getElementById("quiz-mode-selector"),
    quizModeSavedBtn: document.getElementById("quizModeSavedBtn"),
    quizModeFavoritesBtn: document.getElementById("quizModeFavoritesBtn"),
    quizModeCefrBtn: document.getElementById("quizModeCefrBtn"),
    quizModeCefrStart: document.getElementById("quizModeCefrStart"),
    quizModeCefrToggle: document.getElementById("quizModeCefrToggle"),
    quizModeCefrLabel: document.querySelector(".quiz-mode-cefr-label"),
    quizModeCefrArrow: document.querySelector(".quiz-mode-cefr-arrow"),
    quizCefrMiniPanel: document.getElementById("quiz-cefr-mini-panel"),
    quizModeTagsBtn: document.getElementById("quizModeTagsBtn"),
    quizModeTagsStart: document.getElementById("quizModeTagsStart"),
    quizModeTagsToggle: document.getElementById("quizModeTagsToggle"),
    quizModeTagsArrow: document.querySelector(".quiz-mode-tags-arrow"),
    quizTagsMiniPanel: document.getElementById("quiz-tags-mini-panel"),
    quizGlobalCountRow: document.getElementById("quiz-global-count-row"),
    quizTagsChipRow: document.getElementById("quiz-tags-chip-row"),
    quizModeSubtitle: document.getElementById("quiz-mode-subtitle"),
    cefrControllerArea: document.getElementById("cefr-controller-area"),
    cefrSectionCard: document.querySelector(".cefr-section-card"),
    cefrRandomWordTrigger: document.getElementById("cefr-random-word-trigger"),
    cefrRandomReveal: document.getElementById("cefr-random-reveal"),
    cefrLevelGroup: document.getElementById("cefr-level-group"),
    quizOverlay: document.getElementById("quiz-overlay"),
    quizOverlayBody: document.querySelector(".quiz-overlay-body"),
    closeQuizBtn: document.getElementById("closeQuizBtn"),
    quizNav: document.getElementById("quiz-nav"),
    quizPrevBtn: document.getElementById("quiz-prev-btn"),
    quizNextBtn: document.getElementById("quiz-next-btn"),
    quizRestartBtn: document.getElementById("quiz-restart-btn"),
    quizCounter: document.getElementById("quiz-counter"),
    quizScoreLabel: document.getElementById("quiz-score-label"),
    quizProgressFill: document.getElementById("quiz-progress-fill"),
    quizQuestionBox: document.getElementById("quiz-question-box"),
    quizWord: document.getElementById("quiz-word"),
    quizOptions: document.getElementById("quiz-options"),
    quizFeedback: document.getElementById("quiz-feedback"),
    quizFeedbackTitle: document.getElementById("quiz-feedback-title"),
    quizFeedbackExample: document.getElementById("quiz-feedback-example"),
    quizResult: document.getElementById("quiz-result"),
    quizResultEmoji: document.getElementById("quiz-result-emoji"),
    quizResultTitle: document.getElementById("quiz-result-title"),
    quizResultSub: document.getElementById("quiz-result-sub"),
    notifyToggle: document.getElementById("notifyToggle"),
    showSourceDomainToggle: document.getElementById("showSourceDomainToggle"),
    flowEnabledToggle: document.getElementById("flowEnabledToggle"),
    flowKeepInPopupToggle: document.getElementById("flowKeepInPopupToggle"),
    hubQuizIcon: document.getElementById("hubQuizIcon"),
    cefrRandomWord: document.getElementById("cefr-random-demo-word"),
    cefrRandomMeaning: document.getElementById("cefr-random-demo-meaning"),
    cefrRandomBtnNew: document.getElementById("cefr-random-btn-new"),
    cefrRandomBtnRandom: document.getElementById("cefr-random-btn-random"),
    cefrRandomBtnPronounce: document.getElementById(
      "cefr-random-btn-pronounce",
    ),
    cefrRandomBtnSave: document.getElementById("cefr-random-btn-save"),
    cefrRandomBtnPrev: document.getElementById("cefr-random-btn-prev"),
    cefrRandomBtnNext: document.getElementById("cefr-random-btn-next"),
    searchInput: document.getElementById("search-input"),
    translateBtn: document.getElementById("translateBtn"),
    translateOverlay: document.getElementById("translateOverlay"),
    translateSource: document.getElementById("translateSource"),
    translateTarget: document.getElementById("translateTarget"),
    translateSwapBtn: document.getElementById("translateSwapBtn"),
    translateSourceCopyBtn: document.getElementById("translateSourceCopyBtn"),
    translateTargetCopyBtn: document.getElementById("translateTargetCopyBtn"),
    translateSourceSoundBtn: document.getElementById("translateSourceSoundBtn"),
    translateTargetSoundBtn: document.getElementById("translateTargetSoundBtn"),
    translateSourceSaveBtn: document.getElementById("translateSourceSaveBtn"),
    translateSourceLangBtn: document.getElementById("translateSourceLangBtn"),
    translateTargetLangBtn: document.getElementById("translateTargetLangBtn"),
    translateSwapLangBtn: document.getElementById("translateSwapLangBtn"),
    translateSourceLangMenu: document.getElementById("translateSourceLangMenu"),
    translateTargetLangMenu: document.getElementById("translateTargetLangMenu"),
    translateHistoryToggleBtn: document.querySelector(
      ".translate-history-toggle-btn",
    ),
    translateHistoryDropdown: document.querySelector(
      ".translate-history-dropdown",
    ),
    translateOverlayClose: document.getElementById("translateOverlayClose"),
    openRecentlyDeletedBtn: document.getElementById("openRecentlyDeletedBtn"),
    recentlyDeletedOverlay: document.getElementById("recently-deleted-overlay"),
    recentlyDeletedList: document.getElementById("recently-deleted-list"),
    closeRecentlyDeletedBtn: document.getElementById("closeRecentlyDeletedBtn"),
    tagDeleteConfirmEl: document.getElementById("tag-delete-confirm"),
    tagDeleteConfirmMsg: document.getElementById("tag-delete-confirm-msg"),
    tagDeleteConfirmBtn: document.getElementById("tagDeleteConfirmBtn"),
    tagDeleteCancelBtn: document.getElementById("tagDeleteCancelBtn"),
    tagDeleteWordsBtn: document.getElementById("tagDeleteWordsBtn"),
    openRecentlyDeletedTagsBtn: document.getElementById(
      "openRecentlyDeletedTagsBtn",
    ),
    recentlyDeletedTagsOverlay: document.getElementById(
      "recently-deleted-tags-overlay",
    ),
    recentlyDeletedTagsList: document.getElementById(
      "recently-deleted-tags-list",
    ),
    closeRecentlyDeletedTagsBtn: document.getElementById(
      "closeRecentlyDeletedTagsBtn",
    ),
  };

  /**
   * Show custom inline tag-delete confirmation modal.
   * Returns a Promise<'cancel'|'tag'|'words'>.
   *   'cancel' — Hayır or Escape/backdrop
   *   'tag'    — Evet, Sil (remove tag from all words, keep words)
   *   'words'  — Kelimeleri de Sil (remove tag AND delete words that only had this tag)
   */
  function showTagDeleteConfirm(tagName) {
    return new Promise((resolve) => {
      const el = DOM.tagDeleteConfirmEl;
      const msg = DOM.tagDeleteConfirmMsg;
      if (!el || !msg) {
        resolve("cancel");
        return;
      }

      msg.innerHTML = `<strong>“${WL.escapeHtml(tagName)}”</strong> etiketi tüm kelimelerden silinecek. Emin misiniz?`;
      el.classList.add("is-open");
      DOM.tagDeleteConfirmBtn.focus();

      function finish(result) {
        el.classList.remove("is-open");
        document.removeEventListener("keydown", onKey);
        el.removeEventListener("click", onBackdrop);
        resolve(result);
      }

      function onKey(e) {
        if (e.key === "Escape") {
          e.preventDefault();
          finish("cancel");
        }
      }
      function onBackdrop(e) {
        if (e.target === el) finish("cancel");
      }

      DOM.tagDeleteConfirmBtn.onclick = () => finish("tag");
      DOM.tagDeleteCancelBtn.onclick = () => finish("cancel");
      DOM.tagDeleteWordsBtn.onclick = () => finish("words");
      document.addEventListener("keydown", onKey);
      el.addEventListener("click", onBackdrop);
    });
  }

  /** TTS: apply persisted volume and speed before play (single place for all play buttons). */
  function prepareTtsAudio(audio) {
    if (!audio) return;
    const vol = Number(State.pronunciationVolume);
    audio.volume = Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 0.8;
    audio.playbackRate = State.playbackSpeed;
  }

  function playTts(word, lang = "en") {
    if (!word) return;
    if (window.currentAudio) window.currentAudio.pause();
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(word)}&tl=${lang}&client=tw-ob`;
    const audio = new Audio(url);
    window.currentAudio = audio;
    prepareTtsAudio(audio);
    audio.play();
  }

  window.WL.State = State;
  window.WL.DOM = DOM;
  window.WL.playTts = playTts;
  window.WL.showTagDeleteConfirm = showTagDeleteConfirm;
});
