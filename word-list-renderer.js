window.WL = window.WL || {};

/**
 * @module word-list-renderer
 * @role Renders the main saved-word list with filters, inline features (tags, notes, synonyms, examples), card click routing, delete/undo, and favorite/TTS actions.
 * @exposes WL.WordList
 * @depends-on WL.State, WL.DOM, WL.API, WL.SavedWords, WL.RandomWordCard, WL.Search, WL.TagManager, WL.OtherMeanings, WL.escapeHtml, WL.renderContextHtml, WL.NoteManager, WL.Examples, WL.DetailedMeaning, WL.Synonyms, WL.playTts, WL.DeletedWords
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;
  let orderInFlight = false;

  function isManualOrderingAllowed() {
    return !State.isFilterActive &&
      !State.search.text &&
      !State.activeTag &&
      !State.showTaggedOnly;
  }

  function normalizeWord(word) {
    return (word || "").trim().toLowerCase();
  }

  // ── [WORD LIST RENDERER] ───────────────────────────────────
  const WordList = {
    async render() {
      if (!DOM.listDiv) return;

      try {
        const words = await WL.API.listele();
        // Keep saved-state cache + random card icon consistent with the underlying list.
        void WL.SavedWords.refresh().then(() =>
          WL.SavedWords.syncStarForWord(WL.RandomWordCard.getCurrentWord()),
        );

        if (!words || words.length === 0) {
          DOM.listDiv.innerHTML = `<p style="font-size:12px; color:gray; text-align:center; margin-top:20px;">Henüz kelime yok.</p>`;
          WL.Search.showNoResults(false);
          return;
        }

        DOM.listDiv.innerHTML = "";
        let visibleCount = 0;

        words.forEach((item, index) => {
          const isFav = item.is_favorite;
          const word = item.word || "Bilinmiyor";
          const meaning = item.meaning || item.translation || "";
          const displayMeaning = WL.Translate?.formatMeaning
            ? WL.Translate.formatMeaning(meaning, "Turkish")
            : meaning;
          const tags = Array.isArray(item.tags) ? item.tags : [];

          // Apply favorite filter
          let shouldDisplay = !(State.isFilterActive && !isFav);

          // Apply tag filter
          if (shouldDisplay) {
            shouldDisplay = WL.TagManager.matchesTagFilter(item);
          }

          // Apply search filter if active
          if (shouldDisplay && State.search.text) {
            shouldDisplay = WL.Search.matchesSearch(word, meaning);
          }

          if (shouldDisplay) visibleCount++;

          const row = document.createElement("div");
          row.className = "word-item";
          row.dataset.word = word;
          row.style.display = shouldDisplay ? "flex" : "none";

          const favIcon = isFav
            ? "icons/star-filled.png"
            : "icons/star-outline.png";

          const showInlineFeatures = WL.OtherMeanings.isEligible(word);
          const escapedWord = WL.escapeHtml(word);
          const detailedTriggerHtml = showInlineFeatures
            ? `<button type="button" class="detailed-meaning-trigger" data-word="${escapedWord}" title="Detaylı anlam" aria-label="Detaylı anlam"></button>`
            : "";
          const otherMeaningsHtml = showInlineFeatures
            ? `
                                    <span class="other-meanings-trigger" data-word="${escapedWord}">+3 diğer anlam</span>
                                    <div class="other-meanings-list" data-word="${escapedWord}"></div>`
            : "";
          const detailedPanelHtml = showInlineFeatures
            ? `<div class="detailed-meaning-panel" data-word="${escapedWord}"></div>`
            : "";
          const synonymsTriggerHtml = showInlineFeatures
            ? `<button type="button" class="synonyms-trigger" data-word="${escapedWord}" title="Eşanlamlı kelimeler" aria-label="Eşanlamlı kelimeler"></button>`
            : "";
          const synonymsListHtml = showInlineFeatures
            ? `<div class="synonyms-list" data-word="${escapedWord}"></div>`
            : "";
          const examplesPanelHtml = `
                                    <div class="examples-panel">
                                    <div class="examples-list" data-word="${escapedWord}"></div>
                                    </div>`;
          const tagChipsHtml = WL.TagManager.renderTagChipsHtml(tags, word);
          const tagPickerHtml = WL.TagManager.renderTagPickerHtml(word);
          const addTagBtnHtml = WL.TagManager.renderAddTagBtnHtml(word);
          const orderingAllowed = isManualOrderingAllowed();
          const orderControlsHtml = orderingAllowed
            ? `
              <div class="manual-order-controls" aria-label="Kelime sırasını değiştir">
                <button type="button" class="manual-order-btn" data-order-direction="up"
                  data-word="${escapedWord}" ${index === 0 ? "disabled" : ""}
                  aria-label="Move up" title="Move up">↑</button>
                <button type="button" class="manual-order-btn" data-order-direction="down"
                  data-word="${escapedWord}" ${index === words.length - 1 ? "disabled" : ""}
                  aria-label="Move down" title="Move down">↓</button>
              </div>`
            : "";

          // Context information display
          const contextHtml = WL.renderContextHtml(item);

          row.innerHTML = `
                                    <div class="word-main-row" style="display:flex; justify-content:space-between; align-items:flex-start; width:100%;">
                                    ${orderControlsHtml}
                                    <div class="word-info">
                                    <div class="word-line">
                                    <span class="word-text" title="Kopyalamak için tıkla">${word}</span>
                                    </div>
                                    ${displayMeaning ? `<span class="meaning-text">${displayMeaning}</span>` : ""}
                                    ${contextHtml}
                                    ${tagChipsHtml}
                                    ${otherMeaningsHtml}
                                    ${examplesPanelHtml}
                                    ${synonymsListHtml}
                                    </div>
                                    <div class="actions" style="display:flex; flex-direction:column; align-items:center; gap:8px;">
                                    <div style="display:flex; gap:8px; align-items:center;">
                                    <button class="fav-btn" data-word="${escapedWord}" style="background-image: url('${favIcon}')" title="Favori"></button>
                                    <button class="play-btn" data-word="${escapedWord}" title="Dinle"></button>
                                    <button class="delete-btn" data-word="${escapedWord}" title="Çöpe At"></button>
                                    </div>
                                    </div>
                                    </div>
                                    <div class="card-bottom-row">
                                    <div class="card-bottom-spacer"></div>
                                    <div class="expand-trigger" data-word="${escapedWord}"></div>
                                    <div class="card-bottom-actions">
                                    ${addTagBtnHtml}
                                    ${synonymsTriggerHtml}
                                    ${detailedTriggerHtml}
                                    <button class="note-btn" data-word="${escapedWord}" title="Not Ekle"></button>
                                    </div>
                                    </div>
                                    <div class="note-area" data-word="${escapedWord}" style="display:none;">
                                        <div class="note-preview"></div>
                                        <div class="note-input-area" style="display:none;">
                                            <textarea class="note-textarea" placeholder="Bu kelimeyle ilgili not ekle..." rows="2" maxlength="500"></textarea>
                                            <div class="note-actions">
                                                <button class="note-save-btn">Kaydet</button>
                                                <button class="note-cancel-btn">Vazgeç</button>
                                            </div>
                                        </div>
                                    </div>
                                    ${detailedPanelHtml}
                                    `;
          DOM.listDiv.appendChild(row);

          // Load and render note for this word if it exists
          WL.NoteManager.renderNotePreview(word, item);
        });

        // Show "no results" if search is active but nothing matches
        WL.Search.showNoResults(State.search.text && visibleCount === 0);
      } catch (err) {
        DOM.listDiv.innerHTML = `<p style="color:red; font-size:11px; text-align:center; margin-top:20px;">Sunucu bağlantısı yok!</p>`;
        WL.Search.showNoResults(false);
      }
    },

    async moveWord(word, direction) {
      if (
        orderInFlight ||
        !isManualOrderingAllowed() ||
        !word ||
        !["up", "down"].includes(direction)
      ) {
        return;
      }

      orderInFlight = true;
      try {
        const words = await WL.API.listele();
        const currentIndex = words.findIndex(
          (item) => normalizeWord(item?.word) === normalizeWord(word),
        );
        const targetIndex = direction === "up"
          ? currentIndex - 1
          : currentIndex + 1;
        if (
          currentIndex < 0 ||
          targetIndex < 0 ||
          targetIndex >= words.length
        ) {
          return;
        }

        const order = words.map((item) => item.word);
        [order[currentIndex], order[targetIndex]] = [
          order[targetIndex],
          order[currentIndex],
        ];
        await WL.API.saveManualOrder(order);

        const rows = Array.from(DOM.listDiv.querySelectorAll(".word-item"));
        const row = rows.find(
          (item) => normalizeWord(item.dataset.word) === normalizeWord(word),
        );
        const neighbor = rows.find(
          (item) =>
            normalizeWord(item.dataset.word) ===
            normalizeWord(words[targetIndex]?.word),
        );
        if (!row || !neighbor) {
          await this.render();
          return;
        }

        if (direction === "up") {
          DOM.listDiv.insertBefore(row, neighbor);
        } else {
          DOM.listDiv.insertBefore(row, neighbor.nextSibling);
        }
        row.classList.remove("manual-order-moved");
        void row.offsetWidth;
        row.classList.add("manual-order-moved");
        setTimeout(() => row.classList.remove("manual-order-moved"), 260);

        const controls = DOM.listDiv.querySelectorAll(".manual-order-btn");
        controls.forEach((button) => {
          const buttonRow = button.closest(".word-item");
          const rowIndex = Array.from(
            DOM.listDiv.querySelectorAll(".word-item"),
          ).indexOf(buttonRow);
          button.disabled = button.dataset.orderDirection === "up"
            ? rowIndex === 0
            : rowIndex === rows.length - 1;
        });
      } catch (error) {
        console.warn("Manual word ordering failed:", error);
      } finally {
        orderInFlight = false;
      }
    },

    replaceExampleWithFade(textEl, newText) {
      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };

        let fadeInStarted = false;
        const runFadeIn = () => {
          if (fadeInStarted) return;
          fadeInStarted = true;
          textEl.removeEventListener("transitionend", onFadeOutEnd);
          clearTimeout(fallbackOut);
          textEl.classList.remove("is-example-fading-out");
          textEl.classList.add("is-example-swapping");
          textEl.textContent = newText;
          void textEl.offsetWidth;
          textEl.classList.remove("is-example-swapping");
          textEl.classList.add("is-example-fading-in");
          let cleaned = false;
          const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            clearTimeout(fallbackIn);
            textEl.classList.remove("is-example-fading-in");
            textEl.removeEventListener("animationend", onAnimEnd);
            finish();
          };
          const onAnimEnd = () => cleanup();
          const fallbackIn = setTimeout(cleanup, 450);
          textEl.addEventListener("animationend", onAnimEnd, { once: true });
        };

        const onFadeOutEnd = (ev) => {
          if (ev.propertyName !== "opacity") return;
          runFadeIn();
        };

        const fallbackOut = setTimeout(() => {
          textEl.removeEventListener("transitionend", onFadeOutEnd);
          runFadeIn();
        }, 450);

        textEl.addEventListener("transitionend", onFadeOutEnd);
        textEl.classList.add("is-example-fading-out");
      });
    },

    flashRegenerateError(btn) {
      btn.classList.remove("example-regenerate-btn--error");
      void btn.offsetWidth;
      btn.classList.add("example-regenerate-btn--error");
      const remove = () =>
        btn.classList.remove("example-regenerate-btn--error");
      btn.addEventListener("animationend", remove, { once: true });
      setTimeout(remove, 550);
    },

    handleClick(e) {
      // Tag system clicks (chips, remove, add-tag button)
      if (WL.TagManager.handleCardClick(e)) return;

      const target = e.target;
      const btn = target.closest("button");
      const wordText = target.closest(".word-text");
      const expandTrigger = target.closest(".expand-trigger");
      const otherMeaningsTrigger = target.closest(".other-meanings-trigger");
      const detailedMeaningTrigger = target.closest(
        ".detailed-meaning-trigger",
      );
      const synonymsTrigger = target.closest(".synonyms-trigger");
      const shuffleBtn = target.closest(".shuffle-btn");
      const noteBtn = target.closest(".note-btn");
      const notePreview = target.closest(".note-preview");
      const noteSaveBtn = target.closest(".note-save-btn");
      const noteCancelBtn = target.closest(".note-cancel-btn");
      const manualOrderBtn = target.closest(".manual-order-btn");

      if (manualOrderBtn) {
        e.preventDefault();
        e.stopPropagation();
        if (!manualOrderBtn.disabled) {
          void this.moveWord(
            manualOrderBtn.dataset.word,
            manualOrderBtn.dataset.orderDirection,
          );
        }
        return;
      }

      if (shuffleBtn) {
        WL.Examples.shuffle(shuffleBtn);
        return;
      }

      if (noteBtn) {
        const word = noteBtn.dataset.word;
        console.log("Note button clicked for word:", word);
        WL.NoteManager.showNoteInput(word);
        return;
      }

      if (notePreview) {
        const noteArea = notePreview.closest(".note-area");
        const word = noteArea?.dataset.word;
        if (word) WL.NoteManager.showNoteInput(word);
        return;
      }

      if (noteSaveBtn) {
        const noteArea = noteSaveBtn.closest(".note-area");
        const word = noteArea?.dataset.word;
        if (word) WL.NoteManager.saveNoteFromInput(word);
        return;
      }

      if (noteCancelBtn) {
        const noteArea = noteCancelBtn.closest(".note-area");
        const word = noteArea?.dataset.word;
        if (word) WL.NoteManager.hideNoteInput(word);
        return;
      }

      if (detailedMeaningTrigger) {
        WL.DetailedMeaning.handleTriggerClick(detailedMeaningTrigger);
        return;
      }

      if (otherMeaningsTrigger) {
        WL.OtherMeanings.handleTriggerClick(otherMeaningsTrigger);
        return;
      }

      if (synonymsTrigger) {
        WL.Synonyms.handleTriggerClick(synonymsTrigger);
        return;
      }

      if (btn?.classList.contains("example-regenerate-btn")) {
        const word = btn.dataset.word;
        const panel = btn.closest(".example-panel");
        const textEl = panel?.querySelector(".example-panel__text");
        if (!word || !textEl) return;
        btn.disabled = true;
        (async () => {
          try {
            const example = await WL.API.ornekYenile(word);
            await WordList.replaceExampleWithFade(textEl, example);
          } catch (err) {
            console.warn("ornek_yenile failed", err);
            WordList.flashRegenerateError(btn);
          } finally {
            btn.disabled = false;
          }
        })();
        return;
      }

      if (btn?.classList.contains("fav-btn")) {
        const word = btn.dataset.word;
        WL.API.favoriDegistir(word).then(() => this.render());
        return;
      }

      if (btn?.classList.contains("play-btn")) {
        const word = btn.dataset.word;
        WL.playTts(word, "en");
        return;
      }

      if (btn?.classList.contains("delete-btn")) {
        const word = btn.dataset.word;
        console.log("[delete-btn] click", {
          word,
          length: (word || "").length,
        });
        if (!word) {
          console.warn("[delete-btn] empty data-word; aborting delete");
          return;
        }
        State.lastDeletedWord = word;
        WL.API.listele()
          .then(async (words) => {
            const row = words.find(
              (r) => r.word?.toLowerCase() === word.toLowerCase(),
            );
            if (row) await WL.DeletedWords.add(row);
          })
          .catch(() => {});
        WL.API.sil(word)
          .then((res) => {
            console.log("[delete-btn] API.sil result", {
              word,
              ok: res?.ok,
              status: res?.status,
            });
            if (res.ok) {
              this.render();
              this.showUndoToast();
            } else {
              console.warn("[delete-btn] delete failed", {
                word,
                status: res?.status,
              });
            }
          })
          .catch((err) => {
            console.error("[delete-btn] API.sil threw", { word, err });
          });
        return;
      }

      if (wordText) {
        const originalText = wordText.innerText;
        navigator.clipboard.writeText(originalText).then(() => {
          wordText.style.color = "#a6da95";
          wordText.innerText = "Kopyalandı!";
          setTimeout(() => {
            wordText.style.color = "";
            wordText.innerText = originalText;
          }, 800);
        });
        return;
      }

      if (expandTrigger) {
        const list = expandTrigger
          .closest(".word-item")
          ?.querySelector(".examples-list");
        if (list) {
          WL.Examples.handleTriggerClick(expandTrigger).finally(() => {
            expandTrigger.style.opacity = list.classList.contains("is-open")
              ? "0.8"
              : "0.3";
          });
        }
      }
    },

    showUndoToast() {
      clearTimeout(State.undoTimeout);
      DOM.undoToast.style.display = "flex";

      if (DOM.progressBar) {
        DOM.progressBar.style.transition = "none";
        DOM.progressBar.style.width = "100%";
        requestAnimationFrame(() => {
          DOM.progressBar.style.transition = "width 5s linear";
          DOM.progressBar.style.width = "0%";
        });
      }

      State.undoTimeout = setTimeout(() => {
        DOM.undoToast.style.display = "none";
      }, 5000);
    },

    async undoDelete() {
      if (!State.lastDeletedWord) return;

      const res = await WL.API.ekle(State.lastDeletedWord);
      if (res.ok) {
        await this.render();
        setTimeout(() => {
          const firstCard = DOM.listDiv?.querySelector(".word-item");
          if (firstCard) {
            firstCard.classList.add("undo-animation");
            setTimeout(() => firstCard.classList.remove("undo-animation"), 800);
          }
        }, 100);
        DOM.undoToast.style.display = "none";
        clearTimeout(State.undoTimeout);
        State.lastDeletedWord = "";
      }
    },
  };

  window.WL.WordList = WordList;
});
