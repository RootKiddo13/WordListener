window.WL = window.WL || {};

/**
 * @module tags
 * @role Tag CRUD on words, filter strip UI, tag picker on cards, bulk tag deletion with confirmation, and coordination with deleted-word/tag archives.
 * @exposes WL.TagManager
 * @depends-on WL.State, WL.DOM, WL.escapeHtml, WL.API, WL.WordList, WL.showTagDeleteConfirm, WL.DeletedTags, WL.DeletedWords
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [TAG MANAGER — Etiket Sistemi] ─────────────────────────
  const TagManager = (() => {
    // Pastel colors — readable in both dark and light themes
    const PALETTE = [
      { bg: "rgba(138,173,244,0.25)", text: "#8aadf4" },
      { bg: "rgba(166,218,149,0.25)", text: "#a6da95" },
      { bg: "rgba(245,169,127,0.25)", text: "#f5a97f" },
      { bg: "rgba(237,135,150,0.25)", text: "#ed8796" },
      { bg: "rgba(198,160,246,0.25)", text: "#c6a0f6" },
      { bg: "rgba(240,198,198,0.3)", text: "#c07070" },
      { bg: "rgba(145,215,227,0.25)", text: "#91d7e3" },
      { bg: "rgba(238,212,159,0.25)", text: "#b08040" },
    ];

    const colorCache = {};

    function colorForTag(tag) {
      if (colorCache[tag]) return colorCache[tag];
      let hash = 0;
      for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
      }
      const idx = Math.abs(hash) % PALETTE.length;
      colorCache[tag] = PALETTE[idx];
      return PALETTE[idx];
    }

    function renderTagChipsHtml(tags, word) {
      if (!Array.isArray(tags) || !tags.length) return "";
      const escapedWord = WL.escapeHtml(word);
      let html = '<div class="word-tags-row">';
      tags.forEach((tag) => {
        const c = colorForTag(tag);
        const escapedTag = WL.escapeHtml(tag);
        html += `<span class="word-tag-chip" data-tag="${escapedTag}" data-word="${escapedWord}" style="background:${c.bg};color:${c.text}" title="Filtrele: ${escapedTag}">${escapedTag}<span class="word-tag-chip__remove" data-tag="${escapedTag}" data-word="${escapedWord}" title="Etiketi kaldır">×</span></span>`;
      });
      html += "</div>";
      return html;
    }

    function renderAddTagBtnHtml(word) {
      const escapedWord = WL.escapeHtml(word);
      return `<button type="button" class="addtag-trigger" data-word="${escapedWord}" title="Etiket ekle" aria-label="Etiket ekle"></button>`;
    }

    function renderTagPickerHtml() {
      return "";
    }

    async function refreshFilterStrip() {
      const strip = DOM.tagFilterStrip;
      if (!strip) return;
      const allTags = await WL.API.etiketListele();
      strip.innerHTML = "";
      if (!allTags.length) {
        strip.classList.remove("is-open");
        if (DOM.tagFilterBtn) DOM.tagFilterBtn.classList.remove("is-active");
        State.activeTag = "";
        return;
      }
      // "Tümü" chip
      const allChip = document.createElement("span");
      allChip.className =
        "tag-filter-chip tag-filter-chip--all" +
        (!State.activeTag && !State.showTaggedOnly ? " is-active" : "");
      allChip.textContent = "Tümü";
      allChip.addEventListener("click", () => {
        State.activeTag = "";
        State.showTaggedOnly = false;
        refreshFilterStrip();
        WL.WordList.render();
      });
      strip.appendChild(allChip);
      // "#" (tagged only) chip
      const taggedChip = document.createElement("span");
      taggedChip.className =
        "tag-filter-chip tag-filter-chip--all" +
        (State.showTaggedOnly ? " is-active" : "");
      taggedChip.textContent = "#";
      taggedChip.title = "Etiketli Kelimeler";
      taggedChip.addEventListener("click", () => {
        State.activeTag = "";
        State.showTaggedOnly = !State.showTaggedOnly;
        refreshFilterStrip();
        WL.WordList.render();
      });
      strip.appendChild(taggedChip);
      // Tag chips
      allTags.forEach((tag) => {
        const c = colorForTag(tag);
        const chip = document.createElement("span");
        chip.className =
          "tag-filter-chip" + (State.activeTag === tag ? " is-active" : "");
        chip.style.background = c.bg;
        chip.style.color = c.text;

        const label = document.createElement("span");
        label.className = "tag-filter-chip__label";
        label.textContent = tag;
        label.addEventListener("click", () => {
          State.activeTag = State.activeTag === tag ? "" : tag;
          State.showTaggedOnly = false;
          refreshFilterStrip();
          WL.WordList.render();
        });

        const del = document.createElement("span");
        del.className = "tag-filter-chip__delete";
        del.textContent = "×";
        del.title = `"${tag}" etiketini tüm kelimelerden sil`;
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          deleteTagFromAllWords(tag);
        });

        chip.appendChild(label);
        chip.appendChild(del);
        strip.appendChild(chip);
      });
    }

    function toggleFilterStrip() {
      const strip = DOM.tagFilterStrip;
      if (!strip) return;
      const isOpen = strip.classList.contains("is-open");
      if (isOpen) {
        strip.classList.remove("is-open");
        if (DOM.tagFilterBtn) DOM.tagFilterBtn.classList.remove("is-active");
      } else {
        refreshFilterStrip();
        strip.classList.add("is-open");
        if (DOM.tagFilterBtn) DOM.tagFilterBtn.classList.add("is-active");
      }
    }

    async function deleteTagFromAllWords(tag) {
      const choice = await WL.showTagDeleteConfirm(tag);
      if (choice === "cancel") return;

      const allWords = await WL.API.listele();
      const affected = allWords.filter(
        (r) => Array.isArray(r.tags) && r.tags.includes(tag),
      );
      if (choice === "tag") {
        await WL.DeletedTags.add(tag, []);
        for (const row of affected) {
          await WL.API.etiketSil(row.word, tag);
        }
      } else if (choice === "words") {
        const wordsToDelete = [];
        for (const row of affected) {
          const remainingTags = (row.tags || []).filter((t) => t !== tag);
          if (remainingTags.length === 0) {
            wordsToDelete.push(row);
          }
        }
        await WL.DeletedTags.add(tag, wordsToDelete);
        let deletedCount = 0;
        for (const row of affected) {
          const remainingTags = (row.tags || []).filter((t) => t !== tag);
          if (remainingTags.length === 0) {
            await WL.DeletedWords.add(row);
            await WL.API.sil(row.word);
            deletedCount++;
          } else {
            await WL.API.etiketSil(row.word, tag);
          }
        }
        if (deletedCount > 0 && DOM.undoToast) {
          State.lastDeletedWord = "";
          DOM.undoToast.style.display = "flex";
          const span = DOM.undoToast.querySelector("span");
          if (span) span.textContent = `${deletedCount} kelime silindi.`;
          clearTimeout(State.undoTimeout);
          State.undoTimeout = setTimeout(() => {
            DOM.undoToast.style.display = "none";
            if (span) span.textContent = "Çöpe atıldı.";
          }, 4000);
        }
      }

      if (State.activeTag === tag) {
        State.activeTag = "";
        State.showTaggedOnly = false;
      }
      await refreshFilterStrip();
      WL.WordList.render();
    }

    async function addTag(word, tag) {
      await WL.API.etiketEkle(word, tag);
      refreshFilterStrip();
      // Surgical in-place update: only re-render tag chips on the affected card
      const card =
        DOM.listDiv &&
        DOM.listDiv.querySelector(
          `.word-item[data-word="${WL.escapeHtml(word)}"]`,
        );
      if (card) {
        const allWords = await WL.API.listele();
        const item = allWords.find((r) => (r.word || "") === word);
        const newTags = Array.isArray(item && item.tags) ? item.tags : [];
        const newHtml = renderTagChipsHtml(newTags, word);
        const existingRow = card.querySelector(".word-tags-row");
        if (existingRow) {
          existingRow.outerHTML = newHtml || "";
        } else if (newHtml) {
          const meaningEl = card.querySelector(".meaning-text");
          if (meaningEl) meaningEl.insertAdjacentHTML("afterend", newHtml);
        }
      } else {
        await WL.WordList.render();
      }
    }

    async function removeTag(word, tag) {
      await WL.API.etiketSil(word, tag);
      refreshFilterStrip();
      // Surgical in-place update: only re-render tag chips on the affected card
      const card =
        DOM.listDiv &&
        DOM.listDiv.querySelector(
          `.word-item[data-word="${WL.escapeHtml(word)}"]`,
        );
      if (card) {
        const allWords = await WL.API.listele();
        const item = allWords.find((r) => (r.word || "") === word);
        const newTags = Array.isArray(item && item.tags) ? item.tags : [];
        const existingRow = card.querySelector(".word-tags-row");
        const newHtml = renderTagChipsHtml(newTags, word);
        if (existingRow) {
          existingRow.outerHTML = newHtml || "";
        } else if (newHtml) {
          const meaningEl = card.querySelector(".meaning-text");
          if (meaningEl) meaningEl.insertAdjacentHTML("afterend", newHtml);
        }
      } else {
        await WL.WordList.render();
      }
    }

    function handleCardClick(e) {
      // Tag chip click → filter
      const tagChip = e.target.closest(".word-tag-chip");
      const removeBtn = e.target.closest(".word-tag-chip__remove");

      if (removeBtn) {
        e.stopPropagation();
        const word = removeBtn.dataset.word;
        const tag = removeBtn.dataset.tag;
        if (word && tag) removeTag(word, tag);
        return true;
      }

      if (tagChip && !removeBtn) {
        e.stopPropagation();
        const tag = tagChip.dataset.tag;
        if (tag) {
          State.activeTag = State.activeTag === tag ? "" : tag;
          State.showTaggedOnly = false;
          const strip = DOM.tagFilterStrip;
          if (strip && !strip.classList.contains("is-open")) {
            strip.classList.add("is-open");
            if (DOM.tagFilterBtn) DOM.tagFilterBtn.classList.add("is-active");
          }
          refreshFilterStrip();
          WL.WordList.render();
        }
        return true;
      }

      // Add-tag button → toggle inline tag picker panel
      const addTagBtn = e.target.closest(".addtag-trigger");
      if (addTagBtn) {
        e.stopPropagation();
        const word = addTagBtn.dataset.word;
        const card = addTagBtn.closest(".word-item");
        if (!card) return true;
        openPicker(card, word);
        return true;
      }

      // Picker chip click
      const pickerChip = e.target.closest(".tag-picker__chip");
      if (pickerChip) {
        e.stopPropagation();
        const word = pickerChip.dataset.word;
        const tag = pickerChip.dataset.tag;
        if (word && tag) {
          const panel = pickerChip.closest(".tag-picker-panel");
          if (panel) closePanelAnimated(panel);
          addTag(word, tag);
        }
        return true;
      }

      return false;
    }

    function closeAllPickers() {
      document.querySelectorAll(".tag-picker-panel.is-open").forEach((p) => {
        p.classList.remove("is-open");
        // Remove after transition
        p.addEventListener("transitionend", () => p.remove(), { once: true });
      });
    }

    async function openPicker(card, word) {
      // Toggle: if picker already exists on this card, close and remove it
      const existing = card.querySelector(".tag-picker-panel");
      if (existing) {
        closePanelAnimated(existing);
        return;
      }

      // Close pickers on other cards
      document
        .querySelectorAll(".tag-picker-panel")
        .forEach((p) => closePanelAnimated(p));

      // Fetch tags
      const allTags = await WL.API.etiketListele();
      const words = await WL.API.listele();
      const wordRow = words.find(
        (r) => (r.word || "").toLowerCase() === (word || "").toLowerCase(),
      );
      const assignedTags = Array.isArray(wordRow && wordRow.tags)
        ? wordRow.tags
        : [];
      const available = allTags.filter((t) => !assignedTags.includes(t));

      // Build picker panel
      const panel = document.createElement("div");
      panel.className = "tag-picker-panel";
      panel.dataset.word = word;

      const inner = document.createElement("div");
      inner.className = "tag-picker-panel__inner";

      const body = document.createElement("div");
      body.className = "tag-picker-panel__body";

      if (available.length) {
        const chipsRow = document.createElement("div");
        chipsRow.className = "tag-picker__existing";
        available.forEach((tag) => {
          const c = colorForTag(tag);
          const chip = document.createElement("span");
          chip.className = "tag-picker__chip";
          chip.dataset.word = word;
          chip.dataset.tag = tag;
          chip.textContent = tag;
          chip.style.background = c.bg;
          chip.style.color = c.text;
          chipsRow.appendChild(chip);
        });
        body.appendChild(chipsRow);

        const divider = document.createElement("div");
        divider.className = "tag-picker__divider";
        body.appendChild(divider);
      }

      const input = document.createElement("input");
      input.type = "text";
      input.className = "tag-picker__input";
      input.placeholder = "Yeni etiket…";
      input.maxLength = 20;
      input.dataset.word = word;
      body.appendChild(input);

      inner.appendChild(body);
      panel.appendChild(inner);

      // Capture scroll position before any DOM change
      const scroller = DOM.listDiv;
      const scrollBefore = scroller ? scroller.scrollTop : 0;

      // Insert after card-bottom-row
      const bottomRow = card.querySelector(".card-bottom-row");
      if (bottomRow) {
        bottomRow.after(panel);
      } else {
        card.appendChild(panel);
      }

      // Restore scroll immediately — prevents browser from adjusting for new content
      if (scroller) scroller.scrollTop = scrollBefore;

      // Trigger open animation on next frame
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          panel.classList.add("is-open");

          // After the height transition settles, scroll down ONLY if the
          // expanded card's bottom is below the visible area.
          // Never scroll up — that would push top cards out of view.
          panel.addEventListener(
            "transitionend",
            () => {
              if (!scroller) return;
              const cardRect = card.getBoundingClientRect();
              const listRect = scroller.getBoundingClientRect();
              const overflowBelow = cardRect.bottom - listRect.bottom;
              if (overflowBelow > 0) {
                scroller.scrollBy({
                  top: overflowBelow + 8,
                  behavior: "smooth",
                });
              }
            },
            { once: true },
          );
        });
      });

      input.focus();
    }

    function closePanelAnimated(panel) {
      panel.classList.remove("is-open");
      panel.addEventListener("transitionend", () => panel.remove(), {
        once: true,
      });
    }

    function initInputListener() {
      if (!DOM.listDiv) return;
      // Enter → save new tag from picker input
      DOM.listDiv.addEventListener("keydown", (e) => {
        const input = e.target.closest(".tag-picker__input");
        if (!input) return;
        if (e.key === "Enter") {
          e.preventDefault();
          const word = input.dataset.word;
          const tag = input.value.trim();
          const panel = input.closest(".tag-picker-panel");
          if (panel) closePanelAnimated(panel);
          if (word && tag) addTag(word, tag);
        } else if (e.key === "Escape") {
          e.preventDefault();
          const panel = input.closest(".tag-picker-panel");
          if (panel) closePanelAnimated(panel);
        }
      });
      // Click outside → close any open picker
      document.addEventListener(
        "click",
        (e) => {
          if (
            !e.target.closest(".tag-picker-panel") &&
            !e.target.closest(".addtag-trigger")
          ) {
            document
              .querySelectorAll(".tag-picker-panel")
              .forEach((p) => closePanelAnimated(p));
          }
        },
        true,
      );
    }

    function matchesTagFilter(item) {
      if (State.activeTag)
        return Array.isArray(item.tags) && item.tags.includes(State.activeTag);
      if (State.showTaggedOnly)
        return Array.isArray(item.tags) && item.tags.length > 0;
      return true;
    }

    function init() {
      if (DOM.tagFilterBtn) {
        DOM.tagFilterBtn.addEventListener("click", () => toggleFilterStrip());
      }
      initInputListener();
    }

    return {
      init,
      colorForTag,
      renderTagChipsHtml,
      renderAddTagBtnHtml,
      renderTagPickerHtml,
      refreshFilterStrip,
      handleCardClick,
      matchesTagFilter,
    };
  })();

  window.WL.TagManager = TagManager;
});
