window.WL = window.WL || {};

/**
 * @module translate
 * @role Standalone translate panel: language pair selection, debounced MyMemory translation with caching, TTS for source/target text, and save-to-word-list from translated results.
 * @exposes WL.TranslateEngine
 * @depends-on WL.State, WL.DOM, WL.playTts, WL.SavedWords, WL.API
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [TRANSLATE ENGINE MODULE] ────────────────────────────────
  const TranslateEngine = (() => {
    const CACHE_PREFIX = "translate_cache_";
    const TTL_MS = 24 * 60 * 60 * 1000;
    const DEBOUNCE_MS = 400;

    let debounceTimer = null;
    let lastSourceText = "";
    let currentDirection = "en-tr";

    // Language configuration
    const LANGUAGES = {
      en: { name: "English", flag: "🇬🇧", ttsName: "en" },
      tr: { name: "Türkçe", flag: "🇹🇷", ttsName: "tr" },
      de: { name: "Deutsch", flag: "🇩🇪", ttsName: "de" },
      fr: { name: "Français", flag: "🇫🇷", ttsName: "fr" },
      es: { name: "Español", flag: "🇪🇸", ttsName: "es" },
      it: { name: "Italiano", flag: "🇮🇹", ttsName: "it" },
      ru: { name: "Русский", flag: "🇷🇺", ttsName: "ru" },
      ar: { name: "العربية", flag: "🇸🇦", ttsName: "ar" },
    };

    // Google TTS supported languages
    const TTS_SUPPORTED_LANGS = [
      "en",
      "tr",
      "de",
      "fr",
      "es",
      "it",
      "ru",
      "ar",
      "ja",
      "ko",
      "zh",
      "pt",
    ];

    async function loadLanguageSettings() {
      try {
        const result = await chrome.storage.local.get(["translateLanguages"]);
        if (result.translateLanguages) {
          State.translate.sourceLang =
            result.translateLanguages.sourceLang || "en";
          State.translate.targetLang =
            result.translateLanguages.targetLang || "tr";
        }
        updateLanguageUI();
      } catch (err) {
        console.warn("Failed to load language settings:", err);
      }
    }

    async function saveLanguageSettings() {
      try {
        await chrome.storage.local.set({
          translateLanguages: {
            sourceLang: State.translate.sourceLang,
            targetLang: State.translate.targetLang,
          },
        });
      } catch (err) {
        console.warn("Failed to save language settings:", err);
      }
    }

    function updateLanguageUI() {
      updateLanguageButton("source", State.translate.sourceLang);
      updateLanguageButton("target", State.translate.targetLang);
      updateTTSButtons();
    }

    function updateLanguageButton(type, langCode) {
      const btn =
        type === "source"
          ? DOM.translateSourceLangBtn
          : DOM.translateTargetLangBtn;
      const menu =
        type === "source"
          ? DOM.translateSourceLangMenu
          : DOM.translateTargetLangMenu;

      if (!btn || !menu) return;

      const lang = LANGUAGES[langCode];
      if (!lang) return;

      // Update button with compact format (flag + code)
      btn.querySelector(".translate-lang-flag").textContent = lang.flag;
      btn.querySelector(".translate-lang-name").textContent =
        langCode.toUpperCase();
      btn.dataset.lang = langCode;

      // Update menu selection
      menu.querySelectorAll(".translate-lang-option").forEach((option) => {
        option.classList.toggle("selected", option.dataset.lang === langCode);
      });
    }

    function updateTTSButtons() {
      // Update source TTS button
      if (DOM.translateSourceSoundBtn) {
        const sourceSupported = TTS_SUPPORTED_LANGS.includes(
          State.translate.sourceLang,
        );
        DOM.translateSourceSoundBtn.style.display = sourceSupported
          ? "flex"
          : "none";
        DOM.translateSourceSoundBtn.disabled = !sourceSupported;
      }

      // Update target TTS button
      if (DOM.translateTargetSoundBtn) {
        const targetSupported = TTS_SUPPORTED_LANGS.includes(
          State.translate.targetLang,
        );
        DOM.translateTargetSoundBtn.style.display = targetSupported
          ? "flex"
          : "none";
        DOM.translateTargetSoundBtn.disabled = !targetSupported;
      }
    }

    function hashText(text, direction) {
      const base = text
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9ğüşıöç]/g, "");
      return base + "_" + direction;
    }

    function isOpen() {
      return DOM.translateOverlay?.style.display === "flex";
    }

    function open() {
      if (!DOM.translateOverlay || !DOM.translateBtn) return;
      DOM.translateOverlay.style.display = "flex";
      DOM.translateBtn.classList.add("is-active");
      setTimeout(() => DOM.translateSource?.focus(), 100);
      renderHistory();
    }

    function close() {
      if (!DOM.translateOverlay || !DOM.translateBtn) return;
      DOM.translateOverlay.style.display = "none";
      DOM.translateBtn.classList.remove("is-active");
      // Hide history dropdown when closing
      if (DOM.translateHistoryDropdown) {
        DOM.translateHistoryDropdown.style.display = "none";
      }
    }

    function toggle() {
      if (isOpen()) close();
      else open();
    }

    function clearCache(text, direction) {
      try {
        const key = CACHE_PREFIX + hashText(text, direction);
        chrome.storage.local.remove([key]);
      } catch {
        /* ignore */
      }
    }

    async function readCache(text, direction) {
      return new Promise((resolve) => {
        try {
          const key = CACHE_PREFIX + hashText(text, direction);
          chrome.storage.local.get([key], (res) => {
            const entry = res?.[key];
            if (
              entry &&
              typeof entry.tr === "string" &&
              typeof entry.ts === "number"
            ) {
              const age = Date.now() - entry.ts;
              if (age < TTL_MS && entry.q === text) {
                resolve(entry.tr);
                return;
              }
            }
            resolve(null);
          });
        } catch {
          resolve(null);
        }
      });
    }

    function writeCache(text, tr, direction) {
      try {
        const key = CACHE_PREFIX + hashText(text, direction);
        chrome.storage.local.set({ [key]: { q: text, tr, ts: Date.now() } });
      } catch {
        /* ignore */
      }
    }

    async function fetchTranslation(text, direction) {
      const tl = State.translate.targetLang;
      const url = `https://translate.google.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;

      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();

      // Google returns: [[["translated","original",null,null,1]],null,"sourceLang"]
      let translated = "";
      if (Array.isArray(data) && Array.isArray(data[0])) {
        for (const sentence of data[0]) {
          if (Array.isArray(sentence) && typeof sentence[0] === "string") {
            translated += sentence[0];
          }
        }
      }

      // Extract detected source language (data[2])
      const detectedLang = data[2] || State.translate.sourceLang;

      // Update source language if auto-detected differs from selected
      if (
        detectedLang !== State.translate.sourceLang &&
        LANGUAGES[detectedLang]
      ) {
        const previousSource = State.translate.sourceLang;
        State.translate.sourceLang = detectedLang;

        // Update currentDirection for compatibility
        currentDirection = `${State.translate.sourceLang}-${State.translate.targetLang}`;

        // Update UI to show the detected language
        updateLanguageUI();
        showAutoDetectNotification(detectedLang, previousSource);
      }

      if (!translated.trim()) throw new Error("Empty translation");
      return translated.trim();
    }

    function showAutoDetectNotification(detectedLang, previousSource) {
      const container = DOM.translateOverlay?.querySelector(
        ".translate-engine-container",
      );
      if (!container) return;

      // Remove existing notification
      const existing = container.querySelector(".auto-detect-notification");
      if (existing) existing.remove();

      // Create notification element
      const notification = document.createElement("div");
      notification.className = "auto-detect-notification";

      const detectedName =
        LANGUAGES[detectedLang]?.name || detectedLang.toUpperCase();
      notification.textContent = `Algılanan: ${detectedName}`;

      // Insert before the panels row
      const panelsRow = container.querySelector(".translate-panels-row");
      if (panelsRow) {
        container.insertBefore(notification, panelsRow);
      } else {
        container.appendChild(notification);
      }

      // Auto-remove after 2 seconds
      setTimeout(() => {
        if (notification.parentNode) {
          notification.remove();
        }
      }, 2000);

      // Add pulse animation to source dropdown
      if (DOM.translateSourceLangBtn) {
        DOM.translateSourceLangBtn.classList.add("auto-detected");
        setTimeout(() => {
          DOM.translateSourceLangBtn.classList.remove("auto-detected");
        }, 2000);
      }
    }

    function updatePanelClasses() {
      const panels = document.querySelectorAll(".translate-panel-half");
      if (panels.length >= 2) {
        const leftPanel = panels[0];
        if (State.translate.sourceLang === "tr") {
          leftPanel.classList.add("is-source-tr");
          leftPanel.classList.remove("is-source-en");
        } else {
          leftPanel.classList.add("is-source-en");
          leftPanel.classList.remove("is-source-tr");
        }
      }
    }

    function setTarget(text, isLoading = false) {
      if (!DOM.translateTarget) return;
      DOM.translateTarget.value = text || "";
      DOM.translateTarget.classList.toggle("has-result", !!text && !isLoading);
      DOM.translateTarget.classList.toggle("is-loading", isLoading);
    }

    function setSource(text) {
      if (!DOM.translateSource) return;
      DOM.translateSource.value = text || "";
      updateCharCounter();
    }

    function updateCharCounter() {
      const counter = document.querySelector(".char-counter");
      if (!counter || !DOM.translateSource) return;
      const len = DOM.translateSource.value.length;
      const limit = 5000;
      counter.textContent = `${len} / ${limit}`;
      counter.classList.toggle("is-limit", len >= limit);
    }

    async function performTranslation(text) {
      if (!text || text === lastSourceText) return;

      if (!text.trim()) {
        setTarget("");
        return;
      }

      // Just update indicator, don't auto-swap
      updateLangIndicator();

      lastSourceText = text;
      const direction = `${State.translate.sourceLang}|${State.translate.targetLang}`;

      const cached = await readCache(text, direction);
      if (cached) {
        setTarget(cached);
        return;
      }

      setTarget("Çevriliyor...", true);

      try {
        const translation = await fetchTranslation(text, direction);
        writeCache(text, translation, direction);
        setTarget(translation);
        await saveHistoryItem(text, translation, direction);
      } catch (err) {
        console.warn("Translation failed:", err);
        setTarget("Çeviri başarısız.");
      }
      checkAndUpdateStars();
    }

    // ── [TRANSLATION HISTORY] ──
    const HISTORY_KEY = "translate_history";
    const HISTORY_MAX = 10;

    async function loadHistory() {
      const result = await chrome.storage.local.get([HISTORY_KEY]);
      return result[HISTORY_KEY] || [];
    }

    async function saveHistoryItem(source, target, direction) {
      if (
        !source ||
        !target ||
        target === "Çevriliyor..." ||
        target === "Çeviri başarısız."
      )
        return;
      const history = await loadHistory();
      const newItem = {
        source: source.substring(0, 50),
        target: target.substring(0, 50),
        direction,
        timestamp: Date.now(),
      };
      const filtered = history.filter((item) => item.source !== newItem.source);
      filtered.unshift(newItem);
      const trimmed = filtered.slice(0, HISTORY_MAX);
      await chrome.storage.local.set({ [HISTORY_KEY]: trimmed });
      renderHistory();
    }

    async function clearHistory() {
      await chrome.storage.local.remove([HISTORY_KEY]);
      renderHistory();
    }

    async function renderHistory() {
      const list = document.querySelector(".translate-history-list");
      if (!list) return;
      const history = await loadHistory();
      list.innerHTML = "";
      if (history.length === 0) {
        list.innerHTML =
          '<div class="translate-history-empty">Henüz çeviri yok</div>';
        return;
      }
      history.forEach((item) => {
        const div = document.createElement("div");
        div.className = "translate-history-item";
        div.innerHTML = `
                                <span class="translate-history-item-source">${escapeHtml(item.source)}</span>
                                <span class="translate-history-item-arrow">→</span>
                                <span class="translate-history-item-target">${escapeHtml(item.target)}</span>
                                `;
        div.addEventListener("click", () => {
          setSource(item.source);
          setTarget(item.target);
          currentDirection = item.direction;

          // Update State.translate based on direction
          if (item.direction === "tr-en") {
            State.translate.sourceLang = "tr";
            State.translate.targetLang = "en";
          } else {
            State.translate.sourceLang = "en";
            State.translate.targetLang = "tr";
          }

          // Update currentDirection for compatibility
          currentDirection = `${State.translate.sourceLang}-${State.translate.targetLang}`;

          updateLanguageUI();
          updatePanelClasses();
          if (DOM.translateHistoryDropdown) {
            DOM.translateHistoryDropdown.style.display = "none";
          }
          performTranslation(item.source);
        });
        list.appendChild(div);
      });
    }

    function escapeHtml(text) {
      const div = document.createElement("div");
      div.textContent = text;
      return div.innerHTML;
    }

    // ── [LANGUAGE DETECTION] ──
    function detectLanguage(text) {
      if (!text || text.length < 2) return null;

      // Turkish specific chars
      const turkishChars = /[çğıöşüÇĞİÖŞÜ]/;
      // Common Turkish words
      const turkishWords =
        /\b(ve|bir|bu|için|çok|ile|ben|sen|o|de|da|ki|mi|ama|ya|hiç|şey|tamam|naber|merhaba|evet|hayır)\b/i;

      // English specific patterns
      const englishChars = /^[a-zA-Z\s\d\W]*$/;

      if (turkishChars.test(text)) return "tr";
      if (turkishWords.test(text)) return "tr";
      if (englishChars.test(text) && text.trim().length > 0) return "en";

      return null; // ambiguous, keep current
    }

    function updateLangIndicator() {
      // Language detection and suggestion functionality removed
      // Translation now works automatically via input events
      return;
    }

    function onSourceInput() {
      if (!DOM.translateSource) return;
      const text = DOM.translateSource.value;

      // Update language indicator (debounced visual feedback)
      updateLangIndicator();
      updateCharCounter();

      if (!text.trim()) {
        setTarget("");
        lastSourceText = "";
        return;
      }

      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        performTranslation(text);
      }, DEBOUNCE_MS);
    }

    function swapLanguages() {
      if (!DOM.translateSource || !DOM.translateTarget) return;
      const source = DOM.translateSource.value;
      const target = DOM.translateTarget.value;

      // Swap languages in State
      const temp = State.translate.sourceLang;
      State.translate.sourceLang = State.translate.targetLang;
      State.translate.targetLang = temp;

      // Update currentDirection for compatibility
      currentDirection = `${State.translate.sourceLang}-${State.translate.targetLang}`;

      // Update UI and save
      updateLanguageUI();
      saveLanguageSettings();

      setSource(target);
      setTarget(source);
      updatePanelClasses();
      updateCharCounter();

      if (target.trim()) {
        // Clear lastSourceText to force re-translation after manual swap
        lastSourceText = "";
        const direction = `${State.translate.sourceLang}|${State.translate.targetLang}`;
        clearCache(target, direction);
        performTranslation(target);
      }
      checkAndUpdateStars();
    }

    function copySource() {
      if (!DOM.translateSource) return;
      const text = DOM.translateSource.value;
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
        const btn = DOM.translateSourceCopyBtn;
        if (!btn) return;
        const original = btn.innerHTML;
        btn.innerHTML = "✓";
        setTimeout(() => (btn.innerHTML = original), 800);
      });
    }

    function copyTarget() {
      if (!DOM.translateTarget) return;
      const text = DOM.translateTarget.value;
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
        const btn = DOM.translateTargetCopyBtn;
        if (!btn) return;
        const original = btn.innerHTML;
        btn.innerHTML = "✓";
        setTimeout(() => (btn.innerHTML = original), 800);
      });
    }

    function speakSource() {
      if (!DOM.translateSource) return;
      const text = DOM.translateSource.value;
      if (!text) return;
      const lang =
        LANGUAGES[State.translate.sourceLang]?.ttsName ||
        State.translate.sourceLang;
      WL.playTts(text, lang);
    }

    function speakTarget() {
      if (!DOM.translateTarget) return;
      const text = DOM.translateTarget.value;
      if (!text) return;
      const lang =
        LANGUAGES[State.translate.targetLang]?.ttsName ||
        State.translate.targetLang;
      WL.playTts(text, lang);
    }

    function updateStarIcon(btn, isSaved) {
      if (!btn) return;
      const img = btn.querySelector(".translate-star-icon");
      if (img) {
        img.src = isSaved ? "icons/star-filled.png" : "icons/star-outline.png";
      }
    }

    function getTranslationKey(word) {
      return "trans_" + word.toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    function checkAndUpdateStars() {
      const sourceText = DOM.translateSource?.value.trim() || "";
      updateStarIcon(
        DOM.translateSourceSaveBtn,
        WL.SavedWords.isSaved(sourceText),
      );
    }

    async function toggleSaveSource() {
      const text = DOM.translateSource?.value.trim();
      const translation = DOM.translateTarget?.value.trim();
      if (!text) return;
      const isSaved = WL.SavedWords.isSaved(text);
      const transKey = getTranslationKey(text);
      if (isSaved) {
        await WL.API.sil(text);
        try {
          await chrome.storage.local.remove(transKey);
        } catch {}
        updateStarIcon(DOM.translateSourceSaveBtn, false);
        WL.API.showRepairNotice("Silindi");
      } else {
        await WL.API.ekle(text);
        if (translation) {
          try {
            await chrome.storage.local.set({ [transKey]: translation });
          } catch {}
        }
        updateStarIcon(DOM.translateSourceSaveBtn, true);
        WL.API.showRepairNotice("Kaydedildi");
      }
      await WL.SavedWords.refresh();
      await WL.WordList.render();
    }

    function init() {
      // Load language settings and update UI
      loadLanguageSettings();

      if (DOM.translateBtn) {
        DOM.translateBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
      }

      // Language dropdown handlers
      if (DOM.translateSourceLangBtn) {
        DOM.translateSourceLangBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleLanguageDropdown("source");
        });
      }

      if (DOM.translateTargetLangBtn) {
        DOM.translateTargetLangBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleLanguageDropdown("target");
        });
      }

      if (DOM.translateSwapLangBtn) {
        DOM.translateSwapLangBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          swapLanguages();
        });
      }

      // Language option handlers
      if (DOM.translateSourceLangMenu) {
        DOM.translateSourceLangMenu.addEventListener("click", (e) => {
          const option = e.target.closest(".translate-lang-option");
          if (option) {
            e.stopPropagation();
            selectLanguage("source", option.dataset.lang);
          }
        });
      }

      if (DOM.translateTargetLangMenu) {
        DOM.translateTargetLangMenu.addEventListener("click", (e) => {
          const option = e.target.closest(".translate-lang-option");
          if (option) {
            e.stopPropagation();
            selectLanguage("target", option.dataset.lang);
          }
        });
      }

      if (DOM.translateSource) {
        DOM.translateSource.addEventListener("input", onSourceInput);
      }

      if (DOM.translateSwapBtn) {
        DOM.translateSwapBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          swapLanguages();
        });
      }

      if (DOM.translateSourceCopyBtn) {
        DOM.translateSourceCopyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          copySource();
        });
      }

      if (DOM.translateTargetCopyBtn) {
        DOM.translateTargetCopyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          copyTarget();
        });
      }

      if (DOM.translateSourceSoundBtn) {
        DOM.translateSourceSoundBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          speakSource();
        });
      }

      if (DOM.translateTargetSoundBtn) {
        DOM.translateTargetSoundBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          speakTarget();
        });
      }

      if (DOM.translateSourceSaveBtn) {
        DOM.translateSourceSaveBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await toggleSaveSource();
        });
      }

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen()) close();
      });

      // History toggle button
      if (DOM.translateHistoryToggleBtn) {
        DOM.translateHistoryToggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleHistoryDropdown();
        });
      }

      // History clear button
      document
        .querySelector(".translate-history-clear-btn")
        ?.addEventListener("click", (e) => {
          e.stopPropagation();
          clearHistory();
        });

      // Overlay close button
      if (DOM.translateOverlayClose) {
        DOM.translateOverlayClose.addEventListener("click", (e) => {
          e.stopPropagation();
          close();
        });
      }

      // Close history dropdown when clicking outside (but not the overlay itself)
      document.addEventListener("click", (e) => {
        if (!isOpen()) return;
        // Close history dropdown when clicking outside of it
        if (DOM.translateHistoryDropdown && DOM.translateHistoryToggleBtn) {
          if (
            !DOM.translateHistoryDropdown.contains(e.target) &&
            !DOM.translateHistoryToggleBtn.contains(e.target)
          ) {
            DOM.translateHistoryDropdown.style.display = "none";
          }
        }
      });

      // Initial render of history (dropdown hidden by default)
      renderHistory();
    }

    function toggleHistoryDropdown() {
      if (!DOM.translateHistoryDropdown) return;
      const isHidden = DOM.translateHistoryDropdown.style.display === "none";
      if (isHidden) {
        DOM.translateHistoryDropdown.style.display = "block";
        renderHistory();
      } else {
        DOM.translateHistoryDropdown.style.display = "none";
      }
    }

    function toggleLanguageDropdown(type) {
      const btn =
        type === "source"
          ? DOM.translateSourceLangBtn
          : DOM.translateTargetLangBtn;
      const menu =
        type === "source"
          ? DOM.translateSourceLangMenu
          : DOM.translateTargetLangMenu;

      if (!btn || !menu) return;

      // Close other dropdown
      const otherType = type === "source" ? "target" : "source";
      const otherBtn =
        otherType === "source"
          ? DOM.translateSourceLangBtn
          : DOM.translateTargetLangBtn;
      const otherMenu =
        otherType === "source"
          ? DOM.translateSourceLangMenu
          : DOM.translateTargetLangMenu;

      if (otherBtn && otherMenu) {
        otherBtn.classList.remove("active");
        otherMenu.classList.remove("show");
      }

      // Toggle current dropdown
      const isActive = btn.classList.toggle("active");
      menu.classList.toggle("show", isActive);
    }

    function selectLanguage(type, langCode) {
      if (!LANGUAGES[langCode]) return;

      const otherType = type === "source" ? "target" : "source";
      const otherLang = State.translate[otherType + "Lang"];

      // Don't allow same language for both
      if (langCode === otherLang) {
        // Swap languages instead
        State.translate[type + "Lang"] = otherLang;
        State.translate[otherType + "Lang"] = langCode;
      } else {
        State.translate[type + "Lang"] = langCode;
      }

      // Update currentDirection for compatibility
      currentDirection = `${State.translate.sourceLang}-${State.translate.targetLang}`;

      // Update UI and save
      updateLanguageUI();
      saveLanguageSettings();

      // Close dropdown
      const btn =
        type === "source"
          ? DOM.translateSourceLangBtn
          : DOM.translateTargetLangBtn;
      const menu =
        type === "source"
          ? DOM.translateSourceLangMenu
          : DOM.translateTargetLangMenu;
      if (btn && menu) {
        btn.classList.remove("active");
        menu.classList.remove("show");
      }

      // Re-translate if there's text
      const sourceText = DOM.translateSource?.value?.trim();
      if (sourceText) {
        lastSourceText = ""; // Force re-translation
        performTranslation(sourceText);
      }
    }

    // Close dropdowns when clicking outside
    document.addEventListener("click", (e) => {
      if (!isOpen()) return;

      const sourceBtn = DOM.translateSourceLangBtn;
      const targetBtn = DOM.translateTargetLangBtn;
      const sourceMenu = DOM.translateSourceLangMenu;
      const targetMenu = DOM.translateTargetLangMenu;

      let shouldCloseSource = false;
      let shouldCloseTarget = false;

      if (
        sourceBtn &&
        sourceMenu &&
        !sourceBtn.contains(e.target) &&
        !sourceMenu.contains(e.target)
      ) {
        shouldCloseSource = true;
      }

      if (
        targetBtn &&
        targetMenu &&
        !targetBtn.contains(e.target) &&
        !targetMenu.contains(e.target)
      ) {
        shouldCloseTarget = true;
      }

      if (shouldCloseSource && sourceBtn && sourceMenu) {
        sourceBtn.classList.remove("active");
        sourceMenu.classList.remove("show");
      }

      if (shouldCloseTarget && targetBtn && targetMenu) {
        targetBtn.classList.remove("active");
        targetMenu.classList.remove("show");
      }
    });

    async function translateText(text) {
      if (!text) return "";
      const direction = `${State.translate.sourceLang}|${State.translate.targetLang}`;
      const cached = await readCache(text, direction);
      if (cached) return cached;
      const tr = await fetchTranslation(text, direction);
      writeCache(text, tr, direction);
      return tr;
    }

    return { init, open, close, toggle, translateText };
  })();

  window.WL.TranslateEngine = TranslateEngine;
});
