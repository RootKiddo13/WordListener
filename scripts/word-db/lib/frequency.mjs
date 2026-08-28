import { normalizeLemma } from './filter.mjs';

/**
 * Build frequency rank map from ordered word lists (most frequent first).
 * Earlier lists / earlier positions win.
 * Supports plain words or "word count" lines (FrequencyWords format).
 * @param {string[][]} orderedLists
 * @returns {Map<string, number>}
 */
export function buildFrequencyMap(orderedLists) {
  const map = new Map();
  let rank = 1;

  for (const list of orderedLists) {
    for (const raw of list) {
      const head = String(raw).trim().split(/\s+/)[0];
      const w = normalizeLemma(head);
      if (!w) continue;
      if (map.has(w)) continue;
      map.set(w, rank);
      rank++;
    }
  }

  return map;
}

/**
 * Assign frequency_rank to each word (null if unranked).
 * @param {string[]} words
 * @param {Map<string, number>} freqMap
 * @returns {{ word: string, frequency_rank: number|null }[]}
 */
export function assignRanks(words, freqMap) {
  return words.map((word) => ({
    word,
    frequency_rank: freqMap.has(word) ? freqMap.get(word) : null,
  }));
}
