window.WL = window.WL || {};

/**
 * @module other-meanings
 * @role Fetches and caches up to three short alternative Turkish meanings per eligible word (Free Dictionary + MyMemory), with expandable inline triggers on word cards.
 * @exposes WL.OtherMeanings
 * @depends-on WL.State, WL.DOM
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [OTHER MEANINGS — alternatif Türkçe anlamlar] ──────────
  // Free Dictionary API → MyMemory translate; cached per-word in chrome.storage.local.
  const OtherMeanings = (() => {
    const MAX_MEANINGS = 3;
    const MAX_WORD_COUNT = 3;
    // Short alternative meanings (1-2 words ideal). Detailed long text lives under DetailedMeaning.
    const STORAGE_PREFIX = "shortMeanings_";
    // In-memory cache of completed fetches/loads to avoid repeated work in this session.
    const memCache = new Map();
    // Track in-flight requests so duplicate clicks don't double-fetch.
    const inflight = new Map();

    function isEligible(word) {
      if (typeof word !== "string") return false;
      const parts = word.trim().split(/\s+/).filter(Boolean);
      return parts.length >= 1 && parts.length <= MAX_WORD_COUNT;
    }

    function storageKey(word) {
      return STORAGE_PREFIX + word.trim().toLowerCase();
    }

    function loadFromStorage(word) {
      return new Promise((resolve) => {
        try {
          const key = storageKey(word);
          chrome.storage.local.get([key], (res) => {
            const entry = res && res[key];
            if (entry && Array.isArray(entry.meanings)) {
              resolve(entry.meanings.slice(0, MAX_MEANINGS));
            } else {
              resolve(null);
            }
          });
        } catch {
          resolve(null);
        }
      });
    }

    function saveToStorage(word, meanings) {
      try {
        const key = storageKey(word);
        chrome.storage.local.set({
          [key]: {
            word: word.trim(),
            meanings: meanings.slice(0, MAX_MEANINGS),
          },
        });
      } catch {
        /* ignore */
      }
    }

    // Shortens a definition string into a 1-3 word fragment suitable as a "short meaning".
    // Strategy: take first clause (before , ; : ( "of " or "the act of ..." prefix), then keep ≤3 words.
    function shortenDefinition(def) {
      if (typeof def !== "string") return "";
      let s = def.trim();
      if (!s) return "";
      // Take only the first clause.
      s = s.split(/[,;:(]/)[0].trim();
      // Strip common verbose prefixes that bloat short summaries.
      s = s.replace(
        /^(?:to\s+|a\s+|an\s+|the\s+act\s+of\s+|the\s+state\s+of\s+(?:being\s+)?|something\s+(?:that|which)\s+|that\s+which\s+)/i,
        "",
      );
      // Keep at most 3 words to stay "short".
      const words = s.split(/\s+/).filter(Boolean).slice(0, 3);
      return words.join(" ").trim();
    }

    // Walks dictionary data: prefers `synonyms` arrays (single short words),
    // falls back to shortened first-clause of definitions when no synonyms are present.
    function collectShortSources(data) {
      const synonyms = [];
      const synSeen = new Set();
      const fallbacks = [];
      const fbSeen = new Set();
      const pushUnique = (arr, seen, val) => {
        if (!val) return;
        const key = val.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        arr.push(val);
      };
      if (!Array.isArray(data)) return { synonyms, fallbacks };
      for (const entry of data) {
        const meanings = entry && entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const m of meanings) {
          // Top-level synonyms on the meaning.
          if (Array.isArray(m && m.synonyms)) {
            for (const s of m.synonyms) {
              if (typeof s === "string")
                pushUnique(synonyms, synSeen, s.trim());
            }
          }
          const defs = m && m.definitions;
          if (!Array.isArray(defs)) continue;
          for (const d of defs) {
            // Per-definition synonyms.
            if (Array.isArray(d && d.synonyms)) {
              for (const s of d.synonyms) {
                if (typeof s === "string")
                  pushUnique(synonyms, synSeen, s.trim());
              }
            }
            // Build a fallback short fragment from the definition.
            const def =
              d && typeof d.definition === "string" ? d.definition : "";
            const frag = shortenDefinition(def);
            if (frag) pushUnique(fallbacks, fbSeen, frag);
          }
        }
      }
      return { synonyms, fallbacks };
    }

    async function translateToTr(text) {
      try {
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|tr`;
        const res = await fetch(url);
        if (!res.ok) return text;
        const data = await res.json().catch(() => null);
        const t = data && data.responseData && data.responseData.translatedText;
        if (typeof t !== "string" || !t.trim()) return text;
        return t.trim();
      } catch {
        return text;
      }
    }

    // Returns:
    //   { ok: true, meanings: [...] }  — short Turkish fragments; may be empty
    //   { ok: false }                  — Free Dictionary API failed
    async function fetchFromAPIs(word) {
      let data;
      try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`;
        const res = await fetch(url);
        if (!res.ok) return { ok: true, meanings: [] };
        data = await res.json().catch(() => null);
      } catch {
        return { ok: true, meanings: [] };
      }
      const { synonyms, fallbacks } = collectShortSources(data);
      // Prefer synonyms (already short single words). Top up with shortened definition fragments
      // only if we don't have enough synonyms.
      const sources = [];
      const seen = new Set();
      const pushSrc = (val) => {
        if (!val) return;
        const k = val.toLowerCase();
        if (seen.has(k)) return;
        seen.add(k);
        sources.push(val);
      };
      for (const s of synonyms) {
        if (sources.length >= MAX_MEANINGS) break;
        pushSrc(s);
      }
      if (sources.length < MAX_MEANINGS) {
        for (const f of fallbacks) {
          if (sources.length >= MAX_MEANINGS) break;
          pushSrc(f);
        }
      }
      if (!sources.length) return { ok: true, meanings: [] };
      const translated = await Promise.all(
        sources.map((s) => translateToTr(s)),
      );
      // Post-process translated outputs: trim, drop final punctuation, dedupe.
      const cleaned = [];
      const trSeen = new Set();
      for (const t of translated) {
        if (typeof t !== "string") continue;
        const trimmed = t
          .trim()
          .replace(/[.,;:!?]+$/g, "")
          .trim();
        if (!trimmed) continue;
        const k = trimmed.toLowerCase();
        if (trSeen.has(k)) continue;
        trSeen.add(k);
        cleaned.push(trimmed);
        if (cleaned.length >= MAX_MEANINGS) break;
      }
      return { ok: true, meanings: cleaned };
    }

    // Returns the same shape as fetchFromAPIs. Uses storage + memory cache first.
    async function getOrFetch(word) {
      const trimmed = word.trim();
      if (!trimmed) return { ok: true, meanings: [] };
      if (memCache.has(trimmed.toLowerCase())) {
        return { ok: true, meanings: memCache.get(trimmed.toLowerCase()) };
      }
      if (inflight.has(trimmed.toLowerCase())) {
        return inflight.get(trimmed.toLowerCase());
      }
      const promise = (async () => {
        const stored = await loadFromStorage(trimmed);
        if (Array.isArray(stored)) {
          memCache.set(trimmed.toLowerCase(), stored);
          return { ok: true, meanings: stored };
        }
        const result = await fetchFromAPIs(trimmed);
        if (result.ok) {
          memCache.set(trimmed.toLowerCase(), result.meanings);
          // Persist even empty arrays so we don't refetch a known-empty word.
          saveToStorage(trimmed, result.meanings);
        }
        return result;
      })();
      inflight.set(trimmed.toLowerCase(), promise);
      try {
        return await promise;
      } finally {
        inflight.delete(trimmed.toLowerCase());
      }
    }

    function renderMeanings(listEl, meanings) {
      listEl.innerHTML = "";
      if (!meanings.length) {
        const empty = document.createElement("div");
        empty.className = "other-meanings-empty";
        empty.textContent = "Diğer anlam bulunamadı";
        listEl.appendChild(empty);
        return;
      }
      for (const m of meanings) {
        const item = document.createElement("div");
        item.className = "other-meanings-item";
        const text = document.createElement("span");
        text.textContent = m;
        item.appendChild(text);
        listEl.appendChild(item);
      }
    }

    function renderError(listEl, message) {
      listEl.innerHTML = "";
      const err = document.createElement("div");
      err.className = "other-meanings-empty";
      err.textContent = message;
      listEl.appendChild(err);
    }

    async function handleTriggerClick(triggerEl) {
      const word = triggerEl.dataset.word;
      if (!word) return;
      const listEl = triggerEl.nextElementSibling;
      if (!listEl || !listEl.classList.contains("other-meanings-list")) return;

      // Toggle close
      if (listEl.classList.contains("is-open")) {
        listEl.classList.remove("is-open");
        return;
      }

      // If already populated, just open.
      if (triggerEl.dataset.loaded === "1") {
        listEl.classList.add("is-open");
        return;
      }

      triggerEl.classList.add("is-loading");
      try {
        const result = await getOrFetch(word);
        if (!result.ok) {
          renderError(listEl, "Yüklenemedi");
        } else {
          renderMeanings(listEl, result.meanings);
          triggerEl.dataset.loaded = "1";
        }
        listEl.classList.add("is-open");
      } finally {
        triggerEl.classList.remove("is-loading");
      }
    }

    return { isEligible, handleTriggerClick };
  })();

  window.WL.OtherMeanings = OtherMeanings;
});
