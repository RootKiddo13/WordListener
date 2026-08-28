import { normalizeLemma } from './filter.mjs';
import { isA1Essential } from './a1-essentials.mjs';

/**
 * Rank → approximate CEFR (pedagogical heuristic).
 * @param {number|null} rank
 * @returns {'A1'|'A2'|'B1'|'B2'|'C1'|'C2'}
 */
export function cefrFromRank(rank) {
  if (rank == null || !Number.isFinite(rank)) return 'C2';
  if (rank <= 1500) return 'A1';
  if (rank <= 3500) return 'A2';
  if (rank <= 7000) return 'B1';
  if (rank <= 18000) return 'B2';
  if (rank <= 35000) return 'C1';
  return 'C2';
}

const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function clampLevel(level, maxLevel) {
  const i = LEVEL_ORDER.indexOf(level);
  const m = LEVEL_ORDER.indexOf(maxLevel);
  if (i < 0) return maxLevel;
  if (m < 0) return level;
  return LEVEL_ORDER[Math.min(i, m)];
}

/**
 * Parse Oxford-style word lists into a Map word → { level|null, list:'3000'|'5000' }.
 */
export function parseOxfordList(lines, { list = '3000' } = {}) {
  const map = new Map();

  for (const raw of lines) {
    let line = String(raw).trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    let level = null;
    const levelPrefix = line.match(/^(A[12]|B[12]|C[12])\s+(.+)$/i);
    if (levelPrefix) {
      level = levelPrefix[1].toUpperCase();
      line = levelPrefix[2];
    }

    const head = line.split(/[\t—–(]/)[0].trim();
    // Strip trailing POS markers like "n.", "v."
    const cleaned = head.replace(/\s+[a-z]\.?$/i, '').trim();
    const w = normalizeLemma(cleaned) || normalizeLemma(head);
    if (!w) continue;

    if (!map.has(w)) map.set(w, { level, list });
  }

  return map;
}

/**
 * Apply CEFR labels with Oxford override.
 * Oxford without explicit level: keep rank-based label, clamped to B2 (3000) / C1 (5000).
 * Unranked Oxford 3000 words → B1; Oxford 5000 → B2.
 * @param {{ word: string, frequency_rank: number|null }[]} ranked
 * @param {Map<string, { level: string|null, list: string }>} oxfordMap
 */
export function applyCefr(ranked, oxfordMap) {
  let overridden = 0;
  const out = ranked.map(({ word, frequency_rank }) => {
    if (isA1Essential(word)) {
      return { word, frequency_rank, cefr_level: 'A1', source: 'essential' };
    }

    let cefr_level = cefrFromRank(frequency_rank);
    let source = 'rank';

    if (oxfordMap.has(word)) {
      const ox = oxfordMap.get(word);
      source = 'oxford';
      overridden++;
      if (ox.level) {
        cefr_level = ox.level;
      } else if (ox.list === '5000') {
        const base = frequency_rank != null ? cefrFromRank(frequency_rank) : 'B2';
        cefr_level = clampLevel(base, 'C1');
      } else {
        const base = frequency_rank != null ? cefrFromRank(frequency_rank) : 'B1';
        cefr_level = clampLevel(base, 'B2');
      }
    }

    return { word, frequency_rank, cefr_level, source };
  });
  return { rows: out, overridden };
}
