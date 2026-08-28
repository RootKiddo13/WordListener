import { log, warn } from './log.mjs';

const DICT_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const DATAMUSE_URL = 'https://api.datamuse.com/words';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { retries = 2, timeoutMs = 8000 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WordListener-word-db/1.0' },
        signal: controller.signal,
      });
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) {
        await sleep(1500 * (i + 1));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(400 * (i + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/**
 * @returns {Promise<{ phonetic: string|null, definitions: string[], synonyms: string[] }>}
 */
export async function enrichWord(word) {
  let phonetic = null;
  const definitions = [];
  let synonyms = [];

  try {
    const dict = await fetchJson(DICT_URL + encodeURIComponent(word));
    if (Array.isArray(dict) && dict[0]) {
      const entry = dict[0];
      phonetic =
        entry.phonetic ||
        entry.phonetics?.find((p) => p.text)?.text ||
        null;
      for (const m of entry.meanings || []) {
        for (const d of m.definitions || []) {
          if (d.definition && definitions.length < 3) {
            definitions.push(d.definition);
          }
          if (Array.isArray(d.synonyms)) {
            for (const s of d.synonyms) {
              if (synonyms.length < 8 && !synonyms.includes(s)) synonyms.push(s);
            }
          }
        }
      }
    }
  } catch (err) {
    warn(`dict fail ${word}: ${err.message}`);
  }

  if (synonyms.length < 3) {
    try {
      const dm = await fetchJson(
        `${DATAMUSE_URL}?rel_syn=${encodeURIComponent(word)}&max=8`,
      );
      if (Array.isArray(dm)) {
        for (const item of dm) {
          const w = item?.word;
          if (w && !synonyms.includes(w) && synonyms.length < 8) synonyms.push(w);
        }
      }
    } catch (err) {
      warn(`datamuse fail ${word}: ${err.message}`);
    }
  }

  return { phonetic, definitions, synonyms };
}

/**
 * Enrich top-N words by frequency; checkpoint/resume via enrichment table.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ limit: number, delayMs: number }} opts
 */
export async function runEnrichment(db, { limit = 10000, delayMs = 120 } = {}) {
  const candidates = db
    .prepare(
      `SELECT w.word
       FROM words w
       LEFT JOIN enrichment e ON e.word = w.word
       WHERE e.fetched_at IS NULL
       ORDER BY COALESCE(w.frequency_rank, 999999), w.word
       LIMIT ?`,
    )
    .all(limit);

  const insert = db.prepare(
    `INSERT INTO enrichment (word, phonetic, definitions_json, synonyms_json, fetched_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(word) DO UPDATE SET
       phonetic = excluded.phonetic,
       definitions_json = excluded.definitions_json,
       synonyms_json = excluded.synonyms_json,
       fetched_at = excluded.fetched_at`,
  );

  let enriched = 0;
  let failed = 0;
  const total = candidates.length;
  log(`enriching ${total} words (limit=${limit})`);

  for (let i = 0; i < candidates.length; i++) {
    const word = candidates[i].word;
    try {
      const data = await enrichWord(word);
      insert.run(
        word,
        data.phonetic,
        JSON.stringify(data.definitions),
        JSON.stringify(data.synonyms),
        Date.now(),
      );
      enriched++;
    } catch (err) {
      failed++;
      warn(`enrich skip ${word}: ${err.message}`);
      // Mark as attempted so we don't loop forever
      insert.run(word, null, '[]', '[]', Date.now());
    }

    if ((i + 1) % 50 === 0 || i + 1 === total) {
      log(`enrich progress ${i + 1}/${total} (ok=${enriched} fail=${failed})`);
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  return { enriched, failed, total };
}
