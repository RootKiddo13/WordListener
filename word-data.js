window.WL = window.WL || {};

/**
 * @module word-data
 * @role Packaged word DB lookup: CEFR level, frequency rank, optional enrichment cache (lazy-loaded JSON shards).
 * @exposes WL.WordData
 * @depends-on none
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  // ── [WORD DATA — packaged CEFR / frequency DB] ─────────────
  const WordData = (() => {
    const LEVELS = Object.freeze(["A1", "A2", "B1", "B2", "C1", "C2"]);

    /** @type {object|null} */
    let index = null;
    /** @type {Promise<object>|null} */
    let indexPromise = null;
    /** @type {Record<string, object[]|null>} */
    const levelCache = Object.fromEntries(LEVELS.map((l) => [l, null]));
    /** @type {Record<string, Promise<object[]>|null>} */
    const levelPromises = Object.fromEntries(LEVELS.map((l) => [l, null]));
    /** @type {Map<string, object>} lowercase word → entry */
    const lookupMap = new Map();
    let ready = false;

    function dataUrl(relPath) {
      try {
        if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
          return chrome.runtime.getURL(relPath);
        }
      } catch {
        /* ignore */
      }
      return relPath;
    }

    async function fetchJson(relPath) {
      const url = dataUrl(relPath);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`WordData fetch failed ${relPath}: HTTP ${res.status}`);
      }
      return res.json();
    }

    function expandEntry(compact) {
      return {
        word: compact.w,
        frequencyRank: compact.r ?? null,
        cefrLevel: compact.l,
        phonetic: compact.p || null,
        definitions: Array.isArray(compact.d) ? compact.d : [],
        synonyms: Array.isArray(compact.s) ? compact.s : [],
      };
    }

    function indexLevelEntries(level, entries) {
      for (const compact of entries) {
        const entry = expandEntry(compact);
        const key = String(entry.word || "")
          .trim()
          .toLowerCase();
        if (!key) continue;
        if (!lookupMap.has(key)) lookupMap.set(key, entry);
      }
    }

    async function loadIndex() {
      if (index) return index;
      if (!indexPromise) {
        indexPromise = (async () => {
          try {
            index = await fetchJson("data/words/index.json");
            ready = true;
            return index;
          } catch (err) {
            console.error("WordData index load failed:", err);
            index = null;
            ready = false;
            throw err;
          } finally {
            indexPromise = null;
          }
        })();
      }
      return indexPromise;
    }

    async function ensureLevelLoaded(level) {
      if (!LEVELS.includes(level)) return [];
      if (levelCache[level]) return levelCache[level];
      if (!levelPromises[level]) {
        levelPromises[level] = (async () => {
          try {
            await loadIndex();
            const data = await fetchJson(`data/words/levels/${level}.json`);
            const entries = Array.isArray(data) ? data : [];
            levelCache[level] = entries;
            indexLevelEntries(level, entries);
            return entries;
          } catch (err) {
            console.error(`WordData level ${level} load failed:`, err);
            levelCache[level] = [];
            return [];
          } finally {
            levelPromises[level] = null;
          }
        })();
      }
      return levelPromises[level];
    }

    async function ensureAllLevelsLoaded() {
      await Promise.all(LEVELS.map((l) => ensureLevelLoaded(l)));
    }

    async function init() {
      try {
        await loadIndex();
      } catch {
        /* CEFR falls back to saved words */
      }
    }

    async function getWordsForLevel(level) {
      const entries = await ensureLevelLoaded(level);
      return entries
        .map((e) => String(e.w || "").trim())
        .filter(Boolean);
    }

    async function lookup(word) {
      const key = String(word || "")
        .trim()
        .toLowerCase();
      if (!key) return null;
      if (lookupMap.has(key)) return lookupMap.get(key);

      // Load levels lazily until found (or all loaded)
      for (const level of LEVELS) {
        if (!levelCache[level]) await ensureLevelLoaded(level);
        if (lookupMap.has(key)) return lookupMap.get(key);
      }
      return null;
    }

    async function getLevel(word) {
      const entry = await lookup(word);
      return entry?.cefrLevel || null;
    }

    async function getFrequencyRank(word) {
      const entry = await lookup(word);
      return entry?.frequencyRank ?? null;
    }

    function isReady() {
      return ready;
    }

    function getIndex() {
      return index;
    }

    return {
      LEVELS,
      init,
      ensureLevelLoaded,
      ensureAllLevelsLoaded,
      getWordsForLevel,
      lookup,
      getLevel,
      getFrequencyRank,
      isReady,
      getIndex,
    };
  })();

  window.WL.WordData = WordData;
});
