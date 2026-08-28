import fs from 'node:fs';
import path from 'node:path';
import { EXPORT_DIR, EXT_WORDS_DIR, LEVELS, WEB_CATALOG, WEB_WORDS_DIR } from './paths.mjs';
import { countByLevel, getEnrichmentMap, getWordsOrdered } from './db.mjs';
import { log } from './log.mjs';

/**
 * Export SQLite → JSON shards + web catalog.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ includeEnrichment?: boolean }} opts
 */
export function exportAll(db, { includeEnrichment = true } = {}) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  const levelsDir = path.join(EXPORT_DIR, 'levels');
  fs.mkdirSync(levelsDir, { recursive: true });

  const words = getWordsOrdered(db);
  const enrichMap = includeEnrichment ? getEnrichmentMap(db) : new Map();
  const counts = countByLevel(db);

  /** @type {Record<string, object[]>} */
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, []]));

  const catalogWords = [];

  for (const row of words) {
    const enrich = enrichMap.get(row.word);
    const compact = {
      w: row.word,
      r: row.frequency_rank,
      l: row.cefr_level,
    };
    if (enrich?.phonetic) compact.p = enrich.phonetic;
    if (enrich?.definitions?.length) compact.d = enrich.definitions.slice(0, 2);
    if (enrich?.synonyms?.length) compact.s = enrich.synonyms.slice(0, 5);

    if (byLevel[row.cefr_level]) byLevel[row.cefr_level].push(compact);

    const catalogEntry = {
      word: row.word,
      frequencyRank: row.frequency_rank,
      cefrLevel: row.cefr_level,
    };
    if (enrich?.definitions?.[0]) catalogEntry.meaning = enrich.definitions[0];
    if (enrich?.phonetic) catalogEntry.phonetic = enrich.phonetic;
    catalogWords.push(catalogEntry);
  }

  for (const level of LEVELS) {
    const file = path.join(levelsDir, `${level}.json`);
    fs.writeFileSync(file, JSON.stringify(byLevel[level]), 'utf8');
    log(`export ${level}.json (${byLevel[level].length} words)`);
  }

  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    schema: 'compact',
    levels: LEVELS,
    counts,
    total: words.length,
    approximateCefr: true,
    note: 'CEFR levels are approximate (frequency + Oxford override).',
  };
  fs.writeFileSync(path.join(EXPORT_DIR, 'index.json'), JSON.stringify(index, null, 2), 'utf8');

  const catalog = {
    version: 1,
    generatedAt: index.generatedAt,
    approximateCefr: true,
    total: catalogWords.length,
    words: catalogWords,
  };
  fs.writeFileSync(path.join(EXPORT_DIR, 'word-catalog.json'), JSON.stringify(catalog), 'utf8');
  log(`export word-catalog.json (${catalogWords.length} words)`);

  return { index, counts, total: words.length };
}

/**
 * Copy export → extension data/words + web public/data
 */
export function deployExport() {
  const srcIndex = path.join(EXPORT_DIR, 'index.json');
  if (!fs.existsSync(srcIndex)) {
    throw new Error('No export found. Run build without --deploy-only first.');
  }

  // Extension
  fs.mkdirSync(EXT_WORDS_DIR, { recursive: true });
  fs.mkdirSync(path.join(EXT_WORDS_DIR, 'levels'), { recursive: true });
  fs.copyFileSync(srcIndex, path.join(EXT_WORDS_DIR, 'index.json'));
  for (const level of LEVELS) {
    fs.copyFileSync(
      path.join(EXPORT_DIR, 'levels', `${level}.json`),
      path.join(EXT_WORDS_DIR, 'levels', `${level}.json`),
    );
  }
  log(`deployed → ${EXT_WORDS_DIR}`);

  // Web catalog
  fs.mkdirSync(path.dirname(WEB_CATALOG), { recursive: true });
  fs.copyFileSync(path.join(EXPORT_DIR, 'word-catalog.json'), WEB_CATALOG);
  log(`deployed → ${WEB_CATALOG}`);

  // Web level shards (optional, for future CEFR filters)
  fs.mkdirSync(WEB_WORDS_DIR, { recursive: true });
  fs.mkdirSync(path.join(WEB_WORDS_DIR, 'levels'), { recursive: true });
  fs.copyFileSync(srcIndex, path.join(WEB_WORDS_DIR, 'index.json'));
  for (const level of LEVELS) {
    fs.copyFileSync(
      path.join(EXPORT_DIR, 'levels', `${level}.json`),
      path.join(WEB_WORDS_DIR, 'levels', `${level}.json`),
    );
  }
  log(`deployed → ${WEB_WORDS_DIR}`);
}
