window.WL = window.WL || {};

/**
 * @module quiz
 * @role Full-screen quiz overlay: builds question sets from saved, favorite, CEFR, or tag sources, scores answers, and applies theme-aware dynamic styles.
 * @exposes WL.QuizEngine
 * @depends-on WL.State, WL.DOM, WL.API, WL.QuizCefrMiniPanel, WL.CEFR, WL.QuizCountSelector, WL.escapeHtml
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [QUIZ ENGINE — Self-Contained State] ───────────────────
  const QuizEngine = {
    initStyles() {
      if (document.getElementById("quiz-dynamic-styles")) return;

      const style = document.createElement("style");
      style.id = "quiz-dynamic-styles";
      style.textContent = `
                            @keyframes quiz-correct-pop {
                                0%   { transform: scale(1); }
                                40%  { transform: scale(1.04); }
                                100% { transform: scale(1); }
                            }
                            @keyframes quiz-wrong-shake {
                                0%,100% { transform: translateX(0); }
                                20%     { transform: translateX(-7px); }
                                40%     { transform: translateX(7px); }
                                60%     { transform: translateX(-4px); }
                                80%     { transform: translateX(4px); }
                            }
                            @keyframes quiz-slide-up {
                                from { opacity: 0; transform: translateY(8px); }
                                to   { opacity: 1; transform: translateY(0); }
                            }
                            .quiz-opt-correct {
                                border-color: #a6da95 !important;
                                background: rgba(166,218,149,0.15) !important;
                                color: #a6da95 !important;
                                animation: quiz-correct-pop 0.35s ease-out forwards;
                            }
                            .quiz-opt-wrong {
                                border-color: #ed8796 !important;
                                background: rgba(237,135,150,0.12) !important;
                                color: #ed8796 !important;
                                animation: quiz-wrong-shake 0.4s ease-out forwards;
                            }
                            .quiz-opt-correct .quiz-opt-icon { color: #a6da95 !important; }
                            .quiz-opt-wrong   .quiz-opt-icon { color: #ed8796 !important; }
                            .quiz-slide-up { animation: quiz-slide-up 0.25s ease-out; }
                            `;
      document.head.appendChild(style);

      if (!document.querySelector('link[href*="tabler-icons"]')) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href =
          "https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@latest/tabler-icons.min.css";
        document.head.appendChild(link);
      }
    },

    isQuizable(item) {
      const word = (item.word || "").trim();
      const meaning = (item.meaning || item.translation || "").trim();
      return (
        word.length >= 2 &&
        word.length <= 25 &&
        word.split(" ").length <= 3 &&
        !word.includes("\n") &&
        meaning.length >= 1 &&
        meaning.length <= 45 &&
        !meaning.includes("\n")
      );
    },

    syncModeSelectorUI() {
      /* no-op: mode buttons share one style; quiz mode lives in State.quiz.mode */
    },

    shuffle(arr) {
      return [...arr].sort(() => Math.random() - 0.5);
    },

    async start(mode = "saved", modeParam = null) {
      this.initStyles();

      const quizMode =
        mode === "favorites"
          ? "favorites"
          : mode === "cefr"
            ? "cefr"
            : mode === "tag"
              ? "tag"
              : "saved";

      try {
        let valid = [];
        let sourceWords = [];

        if (quizMode === "tag") {
          const tagName = modeParam || "";
          if (!tagName) {
            alert("Etiket seçilmedi!");
            return;
          }
          const allWords = await WL.API.listele();
          const pool = allWords.filter(
            (item) => Array.isArray(item.tags) && item.tags.includes(tagName),
          );
          valid = pool.filter((item) => this.isQuizable(item));
          sourceWords = valid;
          if (valid.length < 4) {
            alert(`"${tagName}" etiketi için en az 4 quiz kelimesi gerekli!`);
            return;
          }
        } else if (quizMode === "cefr") {
          const level = WL.QuizCefrMiniPanel.getQuizLevel();
          const cefrWords = await WL.CEFR.loadWordsForLevel(level);
          const shuffledLevel = this.shuffle(
            cefrWords
              .map((w) =>
                typeof w === "string" ? w.trim() : String(w || "").trim(),
              )
              .filter(Boolean),
          );

          if (!shuffledLevel.length) {
            alert("Quiz için en az 4 kayıtlı kelime gerekli!");
            return;
          }

          const selectedCount = WL.QuizCountSelector.get();
          const sampleN = Math.min(shuffledLevel.length, selectedCount);
          const sample = shuffledLevel.slice(0, sampleN);

          const rawItems = await Promise.all(
            sample.map(async (word) => {
              const meaning = (await WL.API.cevir(word)).trim();
              return {
                word,
                meaning,
                translation: meaning,
                example: "",
                is_favorite: false,
              };
            }),
          );

          valid = rawItems.filter((item) => this.isQuizable(item));
          sourceWords = valid;

          if (valid.length < 4) {
            alert("Quiz için en az 4 kayıtlı kelime gerekli!");
            return;
          }
        } else {
          const allWords = await WL.API.listele();
          let pool = allWords;
          if (quizMode === "favorites") {
            pool = allWords.filter((item) => item.is_favorite === true);
          }
          valid = pool.filter((item) => this.isQuizable(item));
          sourceWords = valid;

          if (valid.length < 4) {
            alert(
              quizMode === "favorites"
                ? "Favoriler quiz'i için en az 4 favori kelime gerekli!"
                : "Quiz için en az 4 uygun kelime gerekli!",
            );
            return;
          }
        }

        State.quiz.mode = quizMode;
        State.quiz.sourceWords = sourceWords;
        const qCount = WL.QuizCountSelector.get();
        State.quiz.words =
          quizMode === "cefr"
            ? valid
            : this.shuffle(valid).slice(0, Math.min(qCount, valid.length));
        State.quiz.index = 0;
        State.quiz.correct = 0;
        State.quiz.answers = [];
        State.quiz.active = true;

        WL.OverlayMotion.show(DOM.quizOverlay, { from: "up" });
        if (DOM.quizOverlayBody) DOM.quizOverlayBody.scrollTop = 0;
        DOM.quizResult.style.display = "none";
        DOM.quizFeedback.style.display = "none";
        if (DOM.quizNav) DOM.quizNav.style.display = "flex";
        DOM.quizOptions.style.display = "grid";
        DOM.quizQuestionBox.style.display = "block";

        this.syncModeSelectorUI(quizMode);

        if (DOM.quizModeSubtitle) {
          DOM.quizModeSubtitle.textContent =
            quizMode === "tag" && modeParam ? `— ${WL.escapeHtml(modeParam)}` : "";
        }

        this.loadQuestion();
      } catch (err) {
        alert("Sunucu bağlantısı yok!");
      }
    },

    recomputeScore() {
      State.quiz.correct = (State.quiz.answers || []).reduce(
        (sum, a) => sum + (a?.isCorrect ? 1 : 0),
        0,
      );
    },

    applyAnsweredUI(answer, current) {
        const currentMeaning = WL.Translate.formatMeaning(current.meaning || current.translation || "", "Turkish");
        const selectedMeaning = answer?.selectedMeaning;

      document.querySelectorAll("#quiz-options button").forEach((btn) => {
        const icon = btn.querySelector(".quiz-opt-icon");
        const span = btn.querySelector("span");
        const meaning = span?.textContent ?? "";

        btn.dataset.answered = "true";
        btn.style.cursor = "default";
        btn.style.transform = "scale(1)";
        btn.style.boxShadow = "none";

        if (meaning === currentMeaning) {
          btn.classList.add("quiz-opt-correct");
          if (icon) icon.className = "ti ti-circle-check quiz-opt-icon";
          return;
        }

        if (meaning === selectedMeaning && selectedMeaning !== currentMeaning) {
          btn.classList.add("quiz-opt-wrong");
          if (icon) icon.className = "ti ti-circle-x quiz-opt-icon";
          return;
        }

        if (icon) icon.className = "ti ti-circle quiz-opt-icon";
      });

      this.showFeedback(!!answer?.isCorrect, current);
    },

    updateNav() {
      const isFirst = State.quiz.index === 0;

      if (DOM.quizNav) DOM.quizNav.style.display = "flex";
      if (DOM.quizPrevBtn) DOM.quizPrevBtn.disabled = isFirst;

      if (DOM.quizNextBtn) {
        const isLast = State.quiz.index === State.quiz.words.length - 1;
        DOM.quizNextBtn.textContent = isLast
          ? "Sonuçları Gör →"
          : "Sonraki Soru →";
      }
    },

    async loadQuestion() {
      if (State.quiz.index >= State.quiz.words.length) {
        this.showResult();
        return;
      }

      // Reset per-question UI so previous feedback/result never leaks
      if (DOM.quizResult) DOM.quizResult.style.display = "none";
      if (DOM.quizFeedback) DOM.quizFeedback.style.display = "none";
      if (DOM.quizFeedbackTitle) DOM.quizFeedbackTitle.textContent = "";
      if (DOM.quizFeedbackExample) DOM.quizFeedbackExample.textContent = "";
      if (DOM.quizNav) DOM.quizNav.style.display = "flex";
      if (DOM.quizOptions) DOM.quizOptions.style.display = "grid";
      if (DOM.quizQuestionBox) DOM.quizQuestionBox.style.display = "block";

      const current = State.quiz.words[State.quiz.index];
      DOM.quizWord.textContent = current.word;
      DOM.quizCounter.textContent = `Soru ${State.quiz.index + 1} / ${State.quiz.words.length}`;

      const pct = (State.quiz.index / State.quiz.words.length) * 100;
      DOM.quizProgressFill.style.width = pct + "%";

      try {
        const pool = Array.isArray(State.quiz.sourceWords)
          ? State.quiz.sourceWords
          : [];
        const currentMeaning = WL.Translate.formatMeaning(current.meaning || current.translation || "", "Turkish");
        const others = pool.filter(
          (w) =>
            WL.Translate.formatMeaning(w.meaning || w.translation || "", "Turkish") !== currentMeaning &&
            this.isQuizable(w),
        );
        const options = this.shuffle([
          current,
          ...this.shuffle(others).slice(0, 3),
        ]);

        DOM.quizOptions.innerHTML = "";

        options.forEach((opt) => {
          const optMeaning = WL.Translate.formatMeaning(opt.meaning || opt.translation || "", "Turkish");
          const btn = document.createElement("button");
          btn.className = "quiz-opt-btn";
          btn.innerHTML = `
                                    <i class="ti ti-circle quiz-opt-icon" style="font-size:15px; flex-shrink:0;"></i>
                                    <span>${optMeaning}</span>
                                    `;

          btn.style.cssText = `
                                    background: var(--surface);
                                    border: 1.5px solid var(--border);
                                    border-radius: 50px;
                                    padding: 11px 16px;
                                    color: var(--text-main);
                                    font-size: 13px;
                                    font-weight: 600;
                                    cursor: pointer;
                                    text-align: left;
                                    font-family: inherit;
                                    display: flex;
                                    align-items: center;
                                    gap: 9px;
                                    width: 100%;
                                    transition: transform 0.2s cubic-bezier(0.34,1.56,0.64,1),
                                                border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
                                                `;

          btn.addEventListener("mouseenter", () => {
            if (btn.dataset.answered) return;
            btn.style.borderColor = "var(--toggle-on)";
            btn.style.background = "var(--footer-bg)";
            btn.style.transform = "scale(1.02)";
            btn.style.boxShadow = "0 4px 14px rgba(0,0,0,0.1)";
          });

          btn.addEventListener("mouseleave", () => {
            if (btn.dataset.answered) return;
            btn.style.borderColor = "var(--border)";
            btn.style.background = "var(--surface)";
            btn.style.transform = "scale(1)";
            btn.style.boxShadow = "none";
          });

          btn.addEventListener("mousedown", () => {
            if (!btn.dataset.answered) btn.style.transform = "scale(0.96)";
          });

          btn.addEventListener("mouseup", () => {
            if (!btn.dataset.answered) btn.style.transform = "scale(1.02)";
          });

          btn.addEventListener("click", () => {
            this.handleAnswer(
              optMeaning,
              optMeaning === currentMeaning,
              current,
            );
          });

          DOM.quizOptions.appendChild(btn);
        });

        const answer = State.quiz.answers?.[State.quiz.index];
        if (answer) {
          this.applyAnsweredUI(answer, current);
        }
        this.updateNav();
      } catch (err) {
        console.error("Quiz loading error:", err);
      }
    },

    handleAnswer(selectedMeaning, isCorrect, current) {
      if (!State.quiz.answers) State.quiz.answers = [];
      if (!State.quiz.answers[State.quiz.index]) {
        State.quiz.answers[State.quiz.index] = { selectedMeaning, isCorrect };
        this.recomputeScore();
      } else {
        // Prevent changing past answers to keep scoring stable
        return;
      }

      const answer = State.quiz.answers[State.quiz.index];
      this.applyAnsweredUI(answer, current);
      this.updateNav();

      if (DOM.quizNav) {
        DOM.quizNav.classList.remove("quiz-slide-up");
        void DOM.quizNav.offsetWidth;
        DOM.quizNav.classList.add("quiz-slide-up");
      }
    },

    showFeedback(isCorrect, word) {
      DOM.quizFeedback.style.background = "var(--surface)";
      DOM.quizFeedback.style.borderLeftColor = isCorrect
        ? "#a6da95"
        : "#ed8796";
      DOM.quizFeedbackTitle.style.color = isCorrect ? "#a6da95" : "#ed8796";
      DOM.quizFeedbackTitle.textContent = isCorrect ? "✓ Doğru!" : "✗ Yanlış!";
      DOM.quizFeedbackExample.style.color = "var(--text-mute)";
      DOM.quizFeedbackExample.textContent = word.example
        ? `"${word.example}"`
        : `${word.word} → ${word.meaning || word.translation}`;

      DOM.quizFeedback.style.display = "block";
      DOM.quizFeedback.classList.remove("quiz-slide-up");
      void DOM.quizFeedback.offsetWidth;
      DOM.quizFeedback.classList.add("quiz-slide-up");
    },

    showResult() {
      DOM.quizOptions.style.display = "none";
      DOM.quizFeedback.style.display = "none";
      if (DOM.quizNav) DOM.quizNav.style.display = "none";
      DOM.quizQuestionBox.style.display = "none";

      const pct = Math.round(
        (State.quiz.correct / State.quiz.words.length) * 100,
      );

      DOM.quizResult.style.display = "flex";
      DOM.quizResult.classList.remove("quiz-slide-up");
      void DOM.quizResult.offsetWidth;
      DOM.quizResult.classList.add("quiz-slide-up");
      if (DOM.quizOverlayBody) DOM.quizOverlayBody.scrollTop = 0;

      DOM.quizProgressFill.style.width = "100%";
      DOM.quizCounter.textContent = "Quiz Bitti!";
      DOM.quizScoreLabel.textContent = "";
      DOM.quizResultEmoji.textContent =
        pct >= 80 ? "🎉" : pct >= 50 ? "💪" : "📚";
      DOM.quizResultTitle.textContent =
        pct >= 80 ? "Harika!" : pct >= 50 ? "Fena Değil!" : "Daha Çok Çalış!";
      DOM.quizResultSub.textContent = `${State.quiz.correct} / ${State.quiz.words.length} doğru — %${pct} başarı`;

      State.quiz.active = false;
    },

    close() {
      WL.OverlayMotion.hide(DOM.quizOverlay);
      if (DOM.quizOverlayBody) DOM.quizOverlayBody.scrollTop = 0;
      State.quiz.active = false;
      if (DOM.quizModeSubtitle) DOM.quizModeSubtitle.textContent = "";
    },

    refreshTheme() {
      if (!DOM.quizOverlay) return;

      DOM.quizOverlay.style.background = "var(--bg)";

      if (DOM.quizQuestionBox) {
        DOM.quizQuestionBox.style.background = "var(--surface)";
        DOM.quizQuestionBox.style.borderColor = "var(--border)";
        const hint = DOM.quizQuestionBox.querySelector("div:first-child");
        if (hint) hint.style.color = "var(--text-mute)";
      }

      if (DOM.quizWord) DOM.quizWord.style.color = "var(--text-word)";
      if (DOM.quizCounter) DOM.quizCounter.style.color = "var(--text-mute)";
      if (DOM.quizScoreLabel) DOM.quizScoreLabel.style.color = "var(--btn-bg)";

      const progBg = DOM.quizOverlay.querySelector('[style*="height:4px"]');
      if (progBg) progBg.style.background = "var(--surface)";

      if (DOM.quizFeedback)
        DOM.quizFeedback.style.background = "var(--surface)";
      if (DOM.quizFeedbackExample)
        DOM.quizFeedbackExample.style.color = "var(--text-mute)";

      if (DOM.quizResultTitle)
        DOM.quizResultTitle.style.color = "var(--text-word)";
      if (DOM.quizResultSub) DOM.quizResultSub.style.color = "var(--text-mute)";

      document
        .querySelectorAll("#quiz-options .quiz-opt-btn")
        .forEach((btn) => {
          if (btn.dataset.answered) return;
          btn.style.background = "var(--surface)";
          btn.style.borderColor = "var(--border)";
          btn.style.color = "var(--text-main)";
        });

      const header = DOM.quizOverlay.querySelector(".quiz-overlay-header");
      if (header) header.style.borderBottomColor = "var(--border)";

      const title = header?.querySelector("span");
      if (title) title.style.color = "var(--accent)";

      if (DOM.closeQuizBtn) DOM.closeQuizBtn.style.color = "var(--text-mute)";
    },
  };

  window.WL.QuizEngine = QuizEngine;
});
