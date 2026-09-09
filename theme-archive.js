window.WL = window.WL || {};

/**
 * @module theme-archive
 * @role Applies and persists light/dark theme and related settings, and maintains chrome.storage archives for recently deleted words and tags with restore/permanent-delete UI panels.
 * @exposes WL.ThemeEngine, WL.DeletedWords, WL.RecentlyDeleted, WL.DeletedTags, WL.RecentlyDeletedTags
 * @depends-on WL.State, WL.DOM, WL.QuizEngine, WL.escapeHtml, WL.API, WL.WordList, WL.TagManager
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [THEME ENGINE — Reactive & Persistent] ─────────────────
  const ThemeEngine = {
    init() {
      chrome.storage.local.get(
        [
          "theme",
          "playbackSpeed",
          "pronunciationVolume",
          "showNotifications",
          "showSourceDomain",
          "wordListenerFlow",
        ],
        (result) => {
          State.theme = result.theme || "dark";
          State.playbackSpeed = parseFloat(result.playbackSpeed) || 1.0;
          const pv = parseFloat(result.pronunciationVolume);
          State.pronunciationVolume = Number.isFinite(pv)
            ? Math.min(1, Math.max(0, pv))
            : 0.8;
          State.showNotifications = result.showNotifications !== false;
          State.showSourceDomain = result.showSourceDomain === true;
          const flow = result.wordListenerFlow;
          State.flowEnabled = typeof flow === "boolean" ? flow : flow?.enabled !== false;
          State.flowKeepInPopup = flow?.preferences?.keepInPopup !== false;

          this.apply(State.theme);
          this.syncUI();
        },
      );
    },

    apply(theme) {
      State.theme = theme;
      document.documentElement.setAttribute("data-theme", theme);
      chrome.storage.local.set({ theme: theme });

      if (DOM.hubQuizIcon) {
        DOM.hubQuizIcon.src =
          theme === "dark" ? "icons/quiz-dark.png" : "icons/quiz-light.png";
      }

      if (State.quiz.active && DOM.quizOverlay.style.display !== "none") {
        WL.QuizEngine.refreshTheme();
      }
    },

    toggle() {
      const next = State.theme === "dark" ? "light" : "dark";
      this.apply(next);
    },

    syncUI() {
      if (DOM.speechSpeed) {
        DOM.speechSpeed.value = State.playbackSpeed;
        DOM.speedValue.textContent = State.playbackSpeed + "x";
      }
      if (DOM.pronunciationVolume && DOM.volumeValue) {
        DOM.pronunciationVolume.value = String(State.pronunciationVolume);
        DOM.volumeValue.textContent =
          Math.round(State.pronunciationVolume * 100) + "%";
      }
      if (DOM.notifyToggle) {
        DOM.notifyToggle.checked = State.showNotifications;
      }
      if (DOM.showSourceDomainToggle) {
        DOM.showSourceDomainToggle.checked = State.showSourceDomain;
      }
      if (DOM.flowEnabledToggle) {
        DOM.flowEnabledToggle.checked = State.flowEnabled !== false;
      }
      if (DOM.flowKeepInPopupToggle) {
        DOM.flowKeepInPopupToggle.checked = State.flowKeepInPopup !== false;
      }
    },
  };

  // ── [DELETED WORDS ARCHIVE — chrome.storage backed] ────────
  const DeletedWords = (() => {
    const STORAGE_KEY = "recently_deleted_words";
    const MAX_ENTRIES = 50;

    async function getAll() {
      const res = await chrome.storage.local.get([STORAGE_KEY]);
      const arr = res[STORAGE_KEY];
      return Array.isArray(arr) ? arr : [];
    }

    async function setAll(list) {
      await chrome.storage.local.set({ [STORAGE_KEY]: list });
    }

    async function add(wordRow) {
      if (!wordRow?.word) return;
      const all = await getAll();
      const exists = all.some(
        (r) => r.word?.toLowerCase() === wordRow.word.toLowerCase(),
      );
      if (exists) return;
      all.unshift({ ...wordRow, deleted_at: Date.now() });
      if (all.length > MAX_ENTRIES) all.splice(MAX_ENTRIES);
      await setAll(all);
    }

    async function remove(word) {
      const all = await getAll();
      await setAll(
        all.filter((r) => r.word?.toLowerCase() !== word.toLowerCase()),
      );
    }

    return { getAll, setAll, add, remove };
  })();

  // ── [RECENTLY DELETED UI MODULE] ────────────────────────────
  const RecentlyDeleted = (() => {
    function isOpen() {
      return DOM.recentlyDeletedOverlay?.classList.contains("is-open");
    }

    function open() {
      if (!DOM.recentlyDeletedOverlay) return;
      DOM.recentlyDeletedOverlay.classList.add("is-open");
      DOM.recentlyDeletedOverlay.setAttribute("aria-hidden", "false");
      void render();
    }

    function close() {
      if (!DOM.recentlyDeletedOverlay) return;
      DOM.recentlyDeletedOverlay.classList.remove("is-open");
      DOM.recentlyDeletedOverlay.setAttribute("aria-hidden", "true");
    }

    async function render() {
      const list = DOM.recentlyDeletedList;
      if (!list) return;
      const all = await DeletedWords.getAll();
      list.innerHTML = "";
      if (!all.length) {
        list.innerHTML =
          '<div class="recently-deleted-empty">Son silinen kelime yok.</div>';
        return;
      }
      all.forEach((row) => {
        const item = document.createElement("div");
        item.className = "recently-deleted-item";
        item.innerHTML = `
                                <span class="recently-deleted-item__word">${WL.escapeHtml(row.word || "")}</span>
                                <span class="recently-deleted-item__meaning">${WL.escapeHtml(row.meaning || "")}</span>
                                <div class="recently-deleted-item__actions">
                                <button class="recently-deleted-item__btn recently-deleted-item__btn--restore" data-word="${WL.escapeHtml(row.word || "")}">Geri Yükle</button>
                                <button class="recently-deleted-item__btn recently-deleted-item__btn--delete" data-word="${WL.escapeHtml(row.word || "")}">Sil</button>
                                </div>
                                `;
        list.appendChild(item);
      });
    }

    async function handleClick(e) {
      const restoreBtn = e.target.closest(
        ".recently-deleted-item__btn--restore",
      );
      const deleteBtn = e.target.closest(".recently-deleted-item__btn--delete");

      if (restoreBtn) {
        const word = restoreBtn.dataset.word;
        if (!word) return;
        const all = await DeletedWords.getAll();
        const row = all.find(
          (r) => r.word?.toLowerCase() === word.toLowerCase(),
        );
        if (row) {
          await WL.API.ekle(row.word, row.meaning, row.example);
          await DeletedWords.remove(word);
          await WL.WordList.render();
          await render();
        }
        return;
      }

      if (deleteBtn) {
        const word = deleteBtn.dataset.word;
        if (!word) return;
        await DeletedWords.remove(word);
        await render();
      }
    }

    function init() {
      if (DOM.closeRecentlyDeletedBtn) {
        DOM.closeRecentlyDeletedBtn.addEventListener("click", close);
      }
      if (DOM.recentlyDeletedOverlay) {
        DOM.recentlyDeletedOverlay.addEventListener("click", (e) => {
          if (e.target === DOM.recentlyDeletedOverlay) close();
        });
        DOM.recentlyDeletedList?.addEventListener("click", handleClick);
      }
      if (DOM.openRecentlyDeletedBtn) {
        DOM.openRecentlyDeletedBtn.addEventListener("click", () => {
          if (isOpen()) close();
          else open();
        });
      }
    }

    return { init, open, close, isOpen, render };
  })();

  // ── [DELETED TAGS ARCHIVE — chrome.storage backed] ─────────
  const DeletedTags = (() => {
    const STORAGE_KEY = "recently_deleted_tags";
    const MAX_ENTRIES = 50;

    async function getAll() {
      const res = await chrome.storage.local.get([STORAGE_KEY]);
      const arr = res[STORAGE_KEY];
      return Array.isArray(arr) ? arr : [];
    }

    async function setAll(list) {
      await chrome.storage.local.set({ [STORAGE_KEY]: list });
    }

    async function add(tagName, deletedWordRows) {
      if (!tagName) return;
      const all = await getAll();
      const entry = {
        tag: tagName,
        deletedWords: deletedWordRows || [],
        deleted_at: Date.now(),
      };
      const idx = all.findIndex((r) => r.tag === tagName);
      if (idx !== -1) {
        all[idx] = entry;
      } else {
        all.unshift(entry);
        if (all.length > MAX_ENTRIES) all.splice(MAX_ENTRIES);
      }
      await setAll(all);
    }

    async function remove(tagName) {
      const all = await getAll();
      await setAll(all.filter((r) => r.tag !== tagName));
    }

    async function restore(tagName) {
      const all = await getAll();
      const entry = all.find((r) => r.tag === tagName);
      if (!entry) return;
      for (const row of entry.deletedWords || []) {
        const wordName = typeof row === "string" ? row : row.word;
        if (!wordName) continue;
        if (typeof row === "object" && row.word) {
          await WL.API.restoreRow(row);
          await DeletedWords.remove(row.word);
        } else {
          await WL.API.etiketEkle(wordName, tagName);
        }
      }
      await remove(tagName);
    }

    return { getAll, add, remove, restore };
  })();

  // ── [RECENTLY DELETED TAGS UI MODULE] ───────────────────────
  const RecentlyDeletedTags = (() => {
    function isOpen() {
      return DOM.recentlyDeletedTagsOverlay?.classList.contains("is-open");
    }

    function open() {
      if (!DOM.recentlyDeletedTagsOverlay) return;
      DOM.recentlyDeletedTagsOverlay.classList.add("is-open");
      DOM.recentlyDeletedTagsOverlay.setAttribute("aria-hidden", "false");
      void render();
    }

    function close() {
      if (!DOM.recentlyDeletedTagsOverlay) return;
      DOM.recentlyDeletedTagsOverlay.classList.remove("is-open");
      DOM.recentlyDeletedTagsOverlay.setAttribute("aria-hidden", "true");
    }

    function formatTimeAgo(ts) {
      if (!ts) return "";
      const diffMs = Date.now() - ts;
      const diffMin = Math.floor(diffMs / 60000);
      if (diffMin < 1) return "Az önce";
      if (diffMin < 60) return `${diffMin} dk önce`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr} sa önce`;
      return `${Math.floor(diffHr / 24)} gün önce`;
    }

    async function render() {
      const list = DOM.recentlyDeletedTagsList;
      if (!list) return;
      const all = await DeletedTags.getAll();
      list.innerHTML = "";
      if (!all.length) {
        list.innerHTML =
          '<div class="recently-deleted-empty">Henüz silinen etiket yok.</div>';
        return;
      }
      all.forEach((entry) => {
        const c = WL.TagManager.colorForTag(entry.tag);
        const item = document.createElement("div");
        item.className = "recently-deleted-item";
        item.innerHTML = `
                                <span class="deleted-tag-chip" style="background:${c.bg};color:${c.text}">${WL.escapeHtml(entry.tag)}</span>
                                <span class="deleted-tag-time">${formatTimeAgo(entry.deleted_at)}</span>
                                <div class="recently-deleted-item__actions">
                                <button class="recently-deleted-item__btn recently-deleted-item__btn--restore" data-tag="${WL.escapeHtml(entry.tag)}">Geri Getir</button>
                                <button class="recently-deleted-item__btn recently-deleted-item__btn--delete" data-tag="${WL.escapeHtml(entry.tag)}">Kalıcı Sil</button>
                                </div>
                                `;
        list.appendChild(item);
      });
    }

    async function handleClick(e) {
      const restoreBtn = e.target.closest(
        ".recently-deleted-item__btn--restore",
      );
      const deleteBtn = e.target.closest(".recently-deleted-item__btn--delete");

      if (restoreBtn) {
        const tag = restoreBtn.dataset.tag;
        if (!tag) return;
        await DeletedTags.restore(tag);
        await WL.TagManager.refreshFilterStrip();
        WL.WordList.render();
        await render();
        return;
      }

      if (deleteBtn) {
        const tag = deleteBtn.dataset.tag;
        if (!tag) return;
        await DeletedTags.remove(tag);
        await render();
      }
    }

    function init() {
      if (DOM.closeRecentlyDeletedTagsBtn) {
        DOM.closeRecentlyDeletedTagsBtn.addEventListener("click", close);
      }
      if (DOM.recentlyDeletedTagsOverlay) {
        DOM.recentlyDeletedTagsOverlay.addEventListener("click", (e) => {
          if (e.target === DOM.recentlyDeletedTagsOverlay) close();
        });
        DOM.recentlyDeletedTagsList?.addEventListener("click", handleClick);
      }
      if (DOM.openRecentlyDeletedTagsBtn) {
        DOM.openRecentlyDeletedTagsBtn.addEventListener("click", () => {
          if (isOpen()) close();
          else open();
        });
      }
    }

    return { init, open, close, isOpen, render };
  })();

  window.WL.ThemeEngine = ThemeEngine;
  window.WL.DeletedWords = DeletedWords;
  window.WL.RecentlyDeleted = RecentlyDeleted;
  window.WL.DeletedTags = DeletedTags;
  window.WL.RecentlyDeletedTags = RecentlyDeletedTags;
});
