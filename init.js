window.WL = window.WL || {};

/**
 * @module init
 * @role Popup bootstrap: runs all module init() routines in a guarded sequence, renders the word list on load, and triggers failed-translation repair via the API.
 * @exposes none
 * @depends-on WL.State, WL.DOM, WL.BootMotion, WL.WordData, WL.RecentlyDeleted, WL.RecentlyDeletedTags, WL.ThemeEngine, WL.CefrSectionToggle, WL.QuizSectionReveal, WL.RandomWordCard, WL.CEFR, WL.QuizCefrMiniPanel, WL.QuizCountSelector, WL.QuizTagMiniPanel, WL.Search, WL.TranslateEngine, WL.TagManager, WL.WordList, WL.API
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  WL.BootMotion.playChrome();

  // ── [INITIALIZATION] ───────────────────────────────────────
  const initializers = [
    ["WordData.init", () => WL.WordData.init()],
    ["RecentlyDeleted.init", () => WL.RecentlyDeleted.init()],
    ["RecentlyDeletedTags.init", () => WL.RecentlyDeletedTags.init()],
    ["ThemeEngine.init", () => WL.ThemeEngine.init()],
    ["CefrSectionToggle.init", () => WL.CefrSectionToggle.init()],
    ["QuizSectionReveal.init", () => WL.QuizSectionReveal.init()],
    ["RandomWordCard.init", () => WL.RandomWordCard.init()],
    ["CEFR.init", () => WL.CEFR.init()],
    ["QuizCefrMiniPanel.init", () => WL.QuizCefrMiniPanel.init()],
    ["QuizCountSelector.init", () => WL.QuizCountSelector.init()],
    ["QuizTagMiniPanel.init", () => WL.QuizTagMiniPanel.init()],
    ["Search.init", () => WL.Search.init()],
    ["TranslateEngine.init", () => WL.TranslateEngine.init()],
    ["TagManager.init", () => WL.TagManager.init()],
  ];

  initializers.forEach(([name, run]) => {
    try {
      run();
    } catch (err) {
      console.error(`WordListener popup init failed in ${name}:`, err);
    }
  });

  WL.WordList.render()
    .then(() => WL.BootMotion.playList(DOM.listDiv))
    .catch((err) => {
      console.error("WordListener WordList.render failed:", err);
      if (DOM.listDiv) {
        DOM.listDiv.innerHTML = `<p style="color:red; font-size:11px; text-align:center; margin-top:20px;">Popup yüklenirken bir hata oluştu.</p>`;
      }
      WL.BootMotion.playList(DOM.listDiv);
    });

  // Popup her açıldığında daha önce başarısız olmuş çevirileri sırayla onar.
  void WL.API.repairFailedTranslations()
    .then(({ repaired, failed }) => {
      if (failed) {
        console.warn(`WordListener: ${failed} başarısız çeviri henüz onarılamadı.`);
        WL.API.showRepairNotice(`${failed} kartın çevirisi henüz onarılamadı.`);
      }
      if (repaired) return WL.WordList.render();
    })
    .catch((err) => console.error("WordListener failed-translation repair failed:", err));
});
