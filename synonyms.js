window.WL = window.WL || {};

/**
 * @module synonyms
 * @role Loads synonym lists and bilingual example sentences for word cards via dictionary and translation APIs, with session/storage caching and shuffleable example display.
 * @exposes WL.Synonyms
 * @depends-on WL.State, WL.DOM, WL.escapeHtml, WL.API
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [SYNONYMS MODULE] ──────────────────────────────────────
  const Synonyms = (() => {
    const MAX_SYNONYMS = 7;
    const FETCH_TIMEOUT_MS = 4000;
    const STORAGE_PREFIX = "synonyms_";
    const memCache = new Map();
    const inflight = new Map();

    function storageKey(word) {
      return STORAGE_PREFIX + word.trim().toLowerCase();
    }

    function loadFromStorage(word) {
      return new Promise((resolve) => {
        try {
          const key = storageKey(word);
          chrome.storage.local.get([key], (res) => {
            const entry = res && res[key];
            if (!entry || typeof entry.html !== "string") {
              resolve(null);
              return;
            }
            // v1 empty was often a failed fetch cached as "not found".
            if (!entry.html && entry.v !== 2) {
              resolve(null);
              return;
            }
            resolve(entry.html);
          });
        } catch {
          resolve(null);
        }
      });
    }

    function saveToStorage(word, html) {
      try {
        const key = storageKey(word);
        chrome.storage.local.set({
          [key]: { word: word.trim(), html: String(html || ""), v: 2 },
        });
      } catch {
        /* ignore */
      }
    }

    // Collect synonyms from Free Dictionary API response
    function collectSynonyms(data) {
      const out = [];
      const seen = new Set();
      if (!Array.isArray(data)) return out;
      for (const entry of data) {
        const meanings = entry && entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const m of meanings) {
          // Top-level synonyms on the meaning
          if (Array.isArray(m && m.synonyms)) {
            for (const s of m.synonyms) {
              if (typeof s === "string") {
                const key = s.trim().toLowerCase();
                if (key && !seen.has(key)) {
                  seen.add(key);
                  out.push(s.trim());
                  if (out.length >= MAX_SYNONYMS) return out;
                }
              }
            }
          }
          const defs = m && m.definitions;
          if (!Array.isArray(defs)) continue;
          for (const d of defs) {
            // Per-definition synonyms
            if (Array.isArray(d && d.synonyms)) {
              for (const s of d.synonyms) {
                if (typeof s === "string") {
                  const key = s.trim().toLowerCase();
                  if (key && !seen.has(key)) {
                    seen.add(key);
                    out.push(s.trim());
                    if (out.length >= MAX_SYNONYMS) return out;
                  }
                }
              }
            }
          }
        }
      }
      return out;
    }

    async function translateToTr(text) {
      try {
        const result = await WL.Translate.translate({ text, source: "en", target: "tr" });
        return result.ok ? result.translation : text;
      } catch {
        return text;
      }
    }

    // Returns:
    //   { ok: true, html: "..." }  — may be empty string if no synonyms
    //   { ok: false }              — Free Dictionary API failed (do not cache)
    async function fetchFromAPIs(word) {
      let data;
      try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        let res;
        try {
          res = await fetch(url, { signal: controller.signal });
        } finally {
          clearTimeout(timeoutId);
        }
        if (res.status === 404) return { ok: true, html: "" };
        if (!res.ok) return { ok: false };
        data = await res.json().catch(() => null);
        if (!data) return { ok: false };
      } catch {
        return { ok: false };
      }
      const synonyms = collectSynonyms(data);
      if (!synonyms.length) return { ok: true, html: "" };

      // Translate each synonym to Turkish for tooltips
      const translated = await Promise.all(
        synonyms.map((s) => translateToTr(s)),
      );

      // Build translations map and filter out synonyms without a valid Turkish
      // translation (empty, null, or identical to the English source).
      const translationKey = `synonymTranslations_${word.trim().toLowerCase()}`;
      const translations = {};
      const visibleSynonyms = [];
      synonyms.forEach((synonym, i) => {
        const tr = (translated[i] || "").trim();
        if (tr && tr.toLowerCase() !== synonym.toLowerCase()) {
          translations[synonym.toLowerCase()] = tr;
          visibleSynonyms.push(synonym);
        }
      });
      chrome.storage.local.set({ [translationKey]: translations });

      if (!visibleSynonyms.length) return { ok: true, html: "" };

      // Render only synonyms with valid translations.
      const items = visibleSynonyms.map((s) => {
        const tr = translations[s.toLowerCase()];
        return `• <span class="synonym-word" data-turkish="${WL.escapeHtml(tr)}">${WL.escapeHtml(s.trim())}</span>`;
      });

      return { ok: true, html: items.join("<br>") };
    }

    async function getOrFetch(word) {
      const trimmed = word.trim();
      if (!trimmed) return { ok: true, html: "" };
      const lk = trimmed.toLowerCase();
      if (memCache.has(lk)) return { ok: true, html: memCache.get(lk) };
      if (inflight.has(lk)) return inflight.get(lk);
      const promise = (async () => {
        const stored = await loadFromStorage(trimmed);
        // Use cached HTML only if it has the new tooltip-enabled format (synonym-word spans).
        // Otherwise re-fetch so translations get added.
        if (
          typeof stored === "string" &&
          (stored === "" || stored.includes('class="synonym-word"'))
        ) {
          memCache.set(lk, stored);
          return { ok: true, html: stored };
        }
        const result = await fetchFromAPIs(trimmed);
        if (result.ok) {
          memCache.set(lk, result.html);
          saveToStorage(trimmed, result.html);
        }
        return result;
      })();
      inflight.set(lk, promise);
      try {
        return await promise;
      } finally {
        inflight.delete(lk);
      }
    }

    function renderSynonyms(listEl, html) {
      listEl.innerHTML = "";
      if (!html || !html.trim()) {
        listEl.innerHTML =
          '<span class="synonym-empty">Eşanlamlı bulunamadı</span>';
        return;
      }
      listEl.innerHTML = html;

      // Add tooltip event listeners to synonym words
      const synonymWords = listEl.querySelectorAll(".synonym-word");
      synonymWords.forEach((word) => {
        word.addEventListener("mouseenter", showTooltip);
        word.addEventListener("mouseleave", hideTooltip);
      });
    }

    // Track active tooltip by reference (not by id) so fast hover transitions
    // don't accidentally remove the new tooltip during the old one's fade-out.
    let activeTooltip = null;
    let activeRemovalTimer = null;

    function showTooltip(e) {
      const word = e.target;
      const turkish = word.dataset.turkish;
      if (!turkish) return;

      // Remove existing tooltip immediately (synchronous) before creating a new one.
      hideTooltip(true);

      // Create tooltip element
      const tooltip = document.createElement("div");
      tooltip.className = "synonym-tooltip";
      tooltip.textContent = turkish;

      // Add to DOM first to get proper measurements
      document.body.appendChild(tooltip);
      activeTooltip = tooltip;

      // Position tooltip
      const rect = word.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();

      // Position above the word, fallback to below if not enough space
      let top = rect.top - tooltipRect.height - 8;
      let left = rect.left + rect.width / 2 - tooltipRect.width / 2;

      // Adjust if tooltip would go above viewport
      if (top < 10) {
        top = rect.bottom + 8;
      }

      // Adjust horizontal position if tooltip would go outside viewport
      if (left < 10) {
        left = 10;
      } else if (left + tooltipRect.width > window.innerWidth - 10) {
        left = window.innerWidth - tooltipRect.width - 10;
      }

      tooltip.style.top = `${top}px`;
      tooltip.style.left = `${left}px`;

      // Trigger animation
      requestAnimationFrame(() => {
        if (tooltip.parentNode) tooltip.classList.add("is-visible");
      });
    }

    function hideTooltip(immediate) {
      const tip = activeTooltip;
      if (!tip) return;
      activeTooltip = null;

      // Cancel any pending removal from a prior hide call.
      if (activeRemovalTimer) {
        clearTimeout(activeRemovalTimer);
        activeRemovalTimer = null;
      }

      if (immediate) {
        if (tip.parentNode) tip.parentNode.removeChild(tip);
        return;
      }

      // Fade out then remove. Force opacity:0 inline as a belt-and-suspenders fix
      // in case the .is-visible class somehow stays applied.
      tip.classList.remove("is-visible");
      tip.style.opacity = "0";
      tip.style.pointerEvents = "none";

      activeRemovalTimer = setTimeout(() => {
        activeRemovalTimer = null;
        if (tip.parentNode) tip.parentNode.removeChild(tip);
      }, 200);
    }

    function renderError(listEl) {
      listEl.innerHTML = '<span class="synonym-empty">Eşanlamlı bulunamadı</span>';
    }

    function findElementsFor(triggerEl) {
      const row = triggerEl.closest(".word-item");
      if (!row) return null;
      const listEl = row.querySelector(".synonyms-list");
      return { row, listEl };
    }

    async function handleTriggerClick(triggerEl) {
      const word = triggerEl.dataset.word;
      if (!word) return;
      const { listEl } = findElementsFor(triggerEl) || {};
      if (!listEl) return;

      // Toggle close
      if (listEl.classList.contains("is-open")) {
        listEl.classList.remove("is-open");
        triggerEl.classList.remove("is-open");
        return;
      }

      if (triggerEl.dataset.loaded === "1") {
        listEl.classList.add("is-open");
        triggerEl.classList.add("is-open");
        return;
      }

      triggerEl.classList.add("is-loading");
      try {
        const result = await getOrFetch(word);
        if (!result.ok) {
          renderError(listEl);
        } else {
          renderSynonyms(listEl, result.html);
          triggerEl.dataset.loaded = "1";
        }
        listEl.classList.add("is-open");
        triggerEl.classList.add("is-open");
      } finally {
        triggerEl.classList.remove("is-loading");
      }
    }

    // Eligibility: only for eligible words (same as OtherMeanings/DetailedMeaning)
    function isEligible(word) {
      if (!word || typeof word !== "string") return false;
      const w = word.trim();
      if (!w) return false;
      if (w.split(/\s+/).length > 1) return false;
      return true;
    }

    return { handleTriggerClick, isEligible };
  })();

  const Examples = (() => {
    const MAX_EXAMPLES = 3;
    const STORAGE_PREFIX = "examples_";
    const memCache = new Map();
    const inflight = new Map();
    const currentIndexes = new Map();

    function storageKey(word) {
      return STORAGE_PREFIX + word.trim().toLowerCase();
    }

    function loadFromStorage(word) {
      return new Promise((resolve) => {
        try {
          const key = storageKey(word);
          chrome.storage.local.get([key], (res) => {
            const entry = res && res[key];
            resolve(Array.isArray(entry) ? entry : null);
          });
        } catch {
          resolve(null);
        }
      });
    }

    function saveToStorage(word, examples) {
      try {
        chrome.storage.local.set({ [storageKey(word)]: examples });
      } catch {}
    }

    function normalizeExamples(examples) {
      if (!Array.isArray(examples)) return [];
      return examples
        .map((item) => {
          if (typeof item === "string") return { en: item.trim(), tr: "" };
          if (!item || typeof item !== "object") return null;
          const en = typeof item.en === "string" ? item.en.trim() : "";
          const tr = typeof item.tr === "string" ? item.tr.trim() : "";
          return en ? { en, tr } : null;
        })
        .filter(Boolean)
        .slice(0, MAX_EXAMPLES);
    }

    function collectExamples(data) {
      const out = [];
      const seen = new Set();
      if (!Array.isArray(data)) return out;
      for (const entry of data) {
        const meanings = entry && entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const meaning of meanings) {
          const defs = meaning && meaning.definitions;
          if (!Array.isArray(defs)) continue;
          for (const def of defs) {
            const example =
              def && typeof def.example === "string" ? def.example.trim() : "";
            const key = example.toLowerCase();
            if (example && !seen.has(key)) {
              seen.add(key);
              out.push(example);
              if (out.length >= MAX_EXAMPLES) return out;
            }
          }
        }
      }
      return out;
    }

    function fallbackExamples(word) {
      const safeWord = word.trim();
      return [
        `I learned the word "${safeWord}" today.`,
        `Can you use "${safeWord}" in a sentence?`,
        `The word "${safeWord}" is useful in English.`,
      ];
    }

    async function fetchExamples(word) {
      let englishExamples = [];
      try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json().catch(() => null);
          englishExamples = collectExamples(data);
        }
      } catch {
        englishExamples = [];
      }
      if (!englishExamples.length) englishExamples = fallbackExamples(word);
      englishExamples = englishExamples.slice(0, MAX_EXAMPLES);
      const translated = await Promise.all(
        englishExamples.map((example) => WL.API.cevir(example)),
      );
      return englishExamples.map((en, i) => ({
        en,
        tr: (translated[i] || "").trim() || "Çeviri alınamadı",
      }));
    }

    async function getOrFetch(word) {
      const trimmed = word.trim();
      if (!trimmed) return [];
      const lk = trimmed.toLowerCase();
      if (memCache.has(lk)) return memCache.get(lk);
      if (inflight.has(lk)) return inflight.get(lk);
      const promise = (async () => {
        const stored = await loadFromStorage(trimmed);
        const normalized = normalizeExamples(stored);
        if (normalized.length) {
          memCache.set(lk, normalized);
          return normalized;
        }
        const examples = await fetchExamples(trimmed);
        memCache.set(lk, examples);
        saveToStorage(trimmed, examples);
        return examples;
      })();
      inflight.set(lk, promise);
      try {
        return await promise;
      } finally {
        inflight.delete(lk);
      }
    }

    function renderExamples(listEl, examples) {
      if (!examples.length) {
        listEl.innerHTML =
          '<span class="examples-empty">Örnek cümle bulunamadı</span>';
        return;
      }
      const word = listEl.dataset.word || "";
      const lk = word.trim().toLowerCase();
      const index = currentIndexes.get(lk) || 0;
      const item = examples[index] || examples[0];
      listEl.dataset.index = String(index);
      listEl.innerHTML = `
                            <div class="example-item is-active" data-index="${index}">
                            <div class="example-en">• "${WL.escapeHtml(item.en)}"</div>
                            <div class="example-tr-row">
                            <span class="example-tr">→ ${WL.escapeHtml(item.tr || "Çeviri alınamadı")}</span>
                            <button type="button" class="shuffle-btn ${examples.length <= 1 ? "shuffle-hidden" : ""}" data-word="${WL.escapeHtml(word)}" title="Başka örnek göster" aria-label="Başka örnek göster">
                            <img src="icons/shuffle.png" alt="shuffle">
                            </button>
                            </div>
                            </div>
                            `;
    }

    function findElementsFor(triggerEl) {
      const row = triggerEl.closest(".word-item");
      if (!row) return null;
      const listEl = row.querySelector(".examples-list");
      return { row, listEl };
    }

    async function handleTriggerClick(triggerEl) {
      const word = triggerEl.dataset.word;
      if (!word) return;
      const { listEl } = findElementsFor(triggerEl) || {};
      if (!listEl) return;
      if (listEl.classList.contains("is-open")) {
        listEl.classList.remove("is-open");
        triggerEl.classList.remove("is-open");
        return;
      }
      if (triggerEl.dataset.loaded === "1") {
        listEl.classList.add("is-open");
        triggerEl.classList.add("is-open");
        return;
      }
      triggerEl.classList.add("is-loading");
      listEl.innerHTML = '<span class="examples-empty">Yükleniyor…</span>';
      listEl.classList.add("is-open");
      try {
        const examples = await getOrFetch(word);
        renderExamples(listEl, examples);
        triggerEl.dataset.loaded = "1";
        triggerEl.classList.add("is-open");
      } finally {
        triggerEl.classList.remove("is-loading");
      }
    }

    async function shuffle(shuffleBtn) {
      const word = shuffleBtn.dataset.word;
      if (!word) return;
      const row = shuffleBtn.closest(".word-item");
      const listEl = row?.querySelector(".examples-list");
      const itemEl = listEl?.querySelector(".example-item");
      if (!listEl || !itemEl) return;
      const examples = await getOrFetch(word);
      if (examples.length <= 1) {
        shuffleBtn.classList.add("shuffle-hidden");
        return;
      }
      const lk = word.trim().toLowerCase();
      const current =
        currentIndexes.get(lk) || Number(listEl.dataset.index || 0) || 0;
      const next = (current + 1) % examples.length;
      currentIndexes.set(lk, next);
      itemEl.style.opacity = "0";
      setTimeout(() => {
        renderExamples(listEl, examples);
        const nextEl = listEl.querySelector(".example-item");
        if (!nextEl) return;
        nextEl.style.opacity = "0";
        requestAnimationFrame(() => {
          nextEl.style.opacity = "1";
        });
      }, 200);
    }

    return { handleTriggerClick, shuffle };
  })();

  window.WL.Synonyms = Synonyms;
  window.WL.Examples = Examples;
});
