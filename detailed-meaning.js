window.WL = window.WL || {};

/**
 * @module detailed-meaning
 * @role Fetches and caches a longer Turkish explanation per eligible word from dictionary definitions, rendered as an expandable detailed-meaning block on word cards.
 * @exposes WL.DetailedMeaning
 * @depends-on WL.State, WL.DOM, WL.escapeHtml
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [DETAILED MEANING — uzun Türkçe açıklama] ──────────────
  // Free Dictionary API → MyMemory translate; cached per-word in chrome.storage.local.
  // Reuses OtherMeanings.isEligible (≤3 words).
  const DetailedMeaning = (() => {
    const MAX_DEFS = 3;
    const FETCH_TIMEOUT_MS = 4000;
    const STORAGE_PREFIX = "detailedMeaning_";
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
            if (!entry || typeof entry.text !== "string") {
              resolve(null);
              return;
            }
            // v1 empty was often a failed fetch cached as "not found".
            if (!entry.text && entry.v !== 2) {
              resolve(null);
              return;
            }
            resolve(entry.text);
          });
        } catch {
          resolve(null);
        }
      });
    }

    function saveToStorage(word, text) {
      try {
        const key = storageKey(word);
        chrome.storage.local.set({
          [key]: { word: word.trim(), text: String(text || ""), v: 2 },
        });
      } catch {
        /* ignore */
      }
    }

    function collectDefinitions(data) {
      const out = [];
      const seen = new Set();
      if (!Array.isArray(data)) return out;
      for (const entry of data) {
        const meanings = entry && entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const m of meanings) {
          const pos =
            m && typeof m.partOfSpeech === "string"
              ? m.partOfSpeech.trim()
              : "";
          const defs = m && m.definitions;
          if (!Array.isArray(defs)) continue;
          for (const d of defs) {
            const def =
              d && typeof d.definition === "string" ? d.definition.trim() : "";
            if (!def) continue;
            const key = def.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ pos, def });
            if (out.length >= MAX_DEFS) return out;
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

    // Maps English part-of-speech to Turkish equivalent
    function posToTurkish(pos) {
      const map = {
        verb: "fiil",
        noun: "isim",
        adjective: "sıfat",
        adverb: "zarf",
        preposition: "edat",
        conjunction: "bağlaç",
        pronoun: "zamir",
        interjection: "ünlem",
        determiner: "belirteç",
        article: "belirteç",
        modal: "kip",
        auxiliary: "yardımcı",
      };
      return map[(pos || "").toLowerCase()] || pos;
    }

    // Returns CSS class suffix for the POS color
    function posColorClass(pos) {
      const map = {
        verb: "fiil",
        fiil: "fiil",
        noun: "isim",
        isim: "isim",
        adjective: "sıfat",
        sıfat: "sıfat",
        adverb: "zarf",
        zarf: "zarf",
        preposition: "edat",
        edat: "edat",
        conjunction: "baglac",
        bağlaç: "baglac",
      };
      return map[(pos || "").toLowerCase()] || "default";
    }

    // Returns:
    //   { ok: true, html: "..." }  — HTML with colored type at end; may be empty string if no defs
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
      const defs = collectDefinitions(data);
      if (!defs.length) return { ok: true, html: "" };
      const translated = await Promise.all(
        defs.map((d) => translateToTr(d.def)),
      );
      const paragraphs = translated
        .map((t, i) => {
          const pos = defs[i].pos;
          const posTr = posToTurkish(pos);
          const posClass = posColorClass(pos);
          const meaningText = (t || "").trim();
          if (!meaningText) return "";
          if (posTr) {
            return `${WL.escapeHtml(meaningText)}<span class="meaning-type meaning-type--${posClass}">(${WL.escapeHtml(posTr)})</span>`;
          }
          return WL.escapeHtml(meaningText);
        })
        .filter(Boolean);
      return { ok: true, html: paragraphs.join("<br><br>") };
    }

    async function getOrFetch(word) {
      const trimmed = word.trim();
      if (!trimmed) return { ok: true, html: "" };
      const lk = trimmed.toLowerCase();
      if (memCache.has(lk)) return { ok: true, html: memCache.get(lk) };
      if (inflight.has(lk)) return inflight.get(lk);
      const promise = (async () => {
        const stored = await loadFromStorage(trimmed);
        if (typeof stored === "string") {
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

    function renderText(panelEl, html) {
      panelEl.innerHTML = "";
      if (!html || !html.trim()) {
        const empty = document.createElement("div");
        empty.className = "detailed-meaning-empty";
        empty.textContent = "Detaylı anlam bulunamadı";
        panelEl.appendChild(empty);
        return;
      }
      panelEl.innerHTML = html;
    }

    function renderError(panelEl, message) {
      panelEl.innerHTML = "";
      const err = document.createElement("div");
      err.className = "detailed-meaning-empty";
      err.textContent = message;
      panelEl.appendChild(err);
    }

    function findPanelFor(triggerEl) {
      const row = triggerEl.closest(".word-item");
      if (!row) return null;
      return row.querySelector(".detailed-meaning-panel");
    }

    async function handleTriggerClick(triggerEl) {
      const word = triggerEl.dataset.word;
      if (!word) return;
      const panelEl = findPanelFor(triggerEl);
      if (!panelEl) return;

      // Toggle close
      if (panelEl.classList.contains("is-open")) {
        panelEl.classList.remove("is-open");
        triggerEl.classList.remove("is-open");
        return;
      }

      if (triggerEl.dataset.loaded === "1") {
        panelEl.classList.add("is-open");
        triggerEl.classList.add("is-open");
        return;
      }

      triggerEl.classList.add("is-loading");
      try {
        const result = await getOrFetch(word);
        if (!result.ok) {
          renderError(panelEl, "Detaylı anlam bulunamadı");
        } else {
          renderText(panelEl, result.html);
          triggerEl.dataset.loaded = "1";
        }
        panelEl.classList.add("is-open");
        triggerEl.classList.add("is-open");
      } finally {
        triggerEl.classList.remove("is-loading");
      }
    }

    return { handleTriggerClick };
  })();

  window.WL.DetailedMeaning = DetailedMeaning;
});
