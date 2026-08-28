import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, DIST } from './paths.mjs';
import { log } from './log.mjs';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS words (
  word TEXT PRIMARY KEY,
  frequency_rank INTEGER,
  cefr_level TEXT NOT NULL,
  source TEXT DEFAULT 'pipeline'
);
CREATE INDEX IF NOT EXISTS idx_words_cefr ON words(cefr_level);
CREATE INDEX IF NOT EXISTS idx_words_rank ON words(frequency_rank);

CREATE TABLE IF NOT EXISTS enrichment (
  word TEXT PRIMARY KEY,
  phonetic TEXT,
  definitions_json TEXT,
  synonyms_json TEXT,
  fetched_at INTEGER,
  FOREIGN KEY (word) REFERENCES words(word)
);
`;

/**
 * Open (or recreate) the build SQLite database.
 * @param {{ reset?: boolean }} opts
 */
export function openDb({ reset = false } = {}) {
  fs.mkdirSync(DIST, { recursive: true });
  if (reset && fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
    log('removed existing words.db');
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec(SCHEMA);
  return db;
}

/**
 * Replace all rows in words table.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ word: string, frequency_rank: number|null, cefr_level: string, source: string }[]} rows
 */
export function upsertWords(db, rows) {
  db.exec('DELETE FROM words');
  const insert = db.prepare(
    'INSERT INTO words (word, frequency_rank, cefr_level, source) VALUES (?, ?, ?, ?)',
  );
  db.exec('BEGIN');
  try {
    for (const r of rows) {
      insert.run(r.word, r.frequency_rank, r.cefr_level, r.source);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  log(`wrote ${rows.length} words to SQLite`);
}

export function countByLevel(db) {
  const rows = db
    .prepare(
      'SELECT cefr_level AS level, COUNT(*) AS n FROM words GROUP BY cefr_level ORDER BY level',
    )
    .all();
  const out = {};
  for (const r of rows) out[r.level] = r.n;
  return out;
}

export function getWordsOrdered(db) {
  return db
    .prepare(
      `SELECT word, frequency_rank, cefr_level, source
       FROM words
       ORDER BY COALESCE(frequency_rank, 999999), word`,
    )
    .all();
}

export function getEnrichmentMap(db) {
  const rows = db
    .prepare(
      'SELECT word, phonetic, definitions_json, synonyms_json FROM enrichment WHERE fetched_at IS NOT NULL',
    )
    .all();
  const map = new Map();
  for (const r of rows) {
    map.set(r.word, {
      phonetic: r.phonetic || null,
      definitions: safeJson(r.definitions_json, []),
      synonyms: safeJson(r.synonyms_json, []),
    });
  }
  return map;
}

function safeJson(s, fallback) {
  if (!s) return fallback;
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}
