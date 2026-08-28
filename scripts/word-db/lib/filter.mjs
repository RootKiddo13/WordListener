/**
 * SCOWL / word-list filtering rules.
 */

const WORD_RE = /^[a-z]+(?:-[a-z]+)?$/;
const MIN_LEN = 2;
const MAX_LEN = 24;

/**
 * Normalize and keep only acceptable lemmas.
 * @param {string} raw
 * @returns {string|null}
 */
export function normalizeLemma(raw) {
  if (!raw) return null;
  let w = String(raw).trim().toLowerCase();
  // Strip SCOWL POS / dialect markers like "word/MS"
  w = w.replace(/\/.+$/, '');
  w = w.trim();
  if (!WORD_RE.test(w)) return null;
  if (w.length < MIN_LEN || w.length > MAX_LEN) return null;
  if (w.includes('--')) return null;
  return w;
}

/**
 * Build exclude set from abbreviation / proper-name / upper lists.
 * @param {string[][]} lists
 * @returns {Set<string>}
 */
export function buildExcludeSet(lists) {
  const set = new Set();
  for (const list of lists) {
    for (const raw of list) {
      const w = normalizeLemma(raw);
      if (w) set.add(w);
      // Also exclude uppercase tokens as-is lowercased
      const lower = String(raw).trim().toLowerCase().replace(/\/.+$/, '');
      if (lower) set.add(lower);
    }
  }
  return set;
}

/**
 * Filter a raw word list against exclude set.
 * @returns {{ kept: string[], filtered: number }}
 */
export function filterWordList(rawLines, excludeSet) {
  const seen = new Set();
  const kept = [];
  let filtered = 0;

  for (const raw of rawLines) {
    const w = normalizeLemma(raw);
    if (!w) {
      filtered++;
      continue;
    }
    if (excludeSet.has(w)) {
      filtered++;
      continue;
    }
    if (seen.has(w)) {
      filtered++;
      continue;
    }
    seen.add(w);
    kept.push(w);
  }

  kept.sort((a, b) => a.localeCompare(b));
  return { kept, filtered };
}
