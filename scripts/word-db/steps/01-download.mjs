import path from 'node:path';
import { downloadToCache, readLines } from '../lib/download.mjs';
import {
  SCOWL_EXCLUDE_KINDS,
  SCOWL_EXCLUDE_SIZES,
  SCOWL_SIZES,
  SCOWL_WORD_KINDS,
  SOURCE_URLS,
  SOURCES,
  scowlCachePath,
  scowlUrl,
} from '../lib/paths.mjs';
import { step, warn } from '../lib/log.mjs';

async function downloadOptional(url, dest, { force }) {
  try {
    return await downloadToCache(url, dest, { force, retries: 1 });
  } catch (err) {
    // Empty files / 404s are common for missing SCOWL size shards
    if (/HTTP 404|Empty or invalid/i.test(err.message)) return null;
    warn(`optional download failed: ${err.message}`);
    return null;
  }
}

/**
 * Step 1: download cumulative SCOWL shards + frequency + Oxford.
 */
export async function stepDownload({ force = false, totalSteps = 6 } = {}) {
  step(1, totalSteps, 'download', 'fetching SCOWL shards + frequency + Oxford');

  /** @type {{ wordFiles: string[], excludeFiles: string[], google10k: string|null, freq50k: string|null, oxford3000: string|null }} */
  const files = {
    wordFiles: [],
    excludeFiles: [],
    google10k: null,
    freq50k: null,
    oxford3000: null,
  };

  for (const kind of SCOWL_WORD_KINDS) {
    for (const size of SCOWL_SIZES) {
      const p = await downloadOptional(scowlUrl(kind, size), scowlCachePath(kind, size), {
        force,
      });
      if (p) files.wordFiles.push(p);
    }
  }

  for (const kind of SCOWL_EXCLUDE_KINDS) {
    for (const size of SCOWL_EXCLUDE_SIZES) {
      const p = await downloadOptional(scowlUrl(kind, size), scowlCachePath(kind, size), {
        force,
      });
      if (p) files.excludeFiles.push(p);
    }
  }

  if (files.wordFiles.length === 0) {
    throw new Error('Could not download any SCOWL word lists');
  }

  try {
    files.google10k = await downloadToCache(
      SOURCE_URLS.google10k,
      path.join(SOURCES, 'google10k.txt'),
      { force },
    );
  } catch (err) {
    throw new Error(`Could not download Google 10000 list: ${err.message}`);
  }

  files.freq50k = await downloadOptional(
    SOURCE_URLS.freq50k,
    path.join(SOURCES, 'freq50k.txt'),
    { force },
  );

  files.oxford3000 = await downloadOptional(
    SOURCE_URLS.oxford3000,
    path.join(SOURCES, 'oxford3000.txt'),
    { force },
  );

  step(
    1,
    totalSteps,
    'download',
    `wordShards=${files.wordFiles.length} excludeShards=${files.excludeFiles.length}`,
  );
  return files;
}

/**
 * Load all downloaded sources into line arrays.
 */
export function loadSourceLines(files) {
  const wordLines = [];
  for (const f of files.wordFiles) {
    wordLines.push(...readLines(f));
  }

  const excludeLines = [];
  for (const f of files.excludeFiles) {
    excludeLines.push(...readLines(f));
  }

  return {
    words: wordLines,
    exclude: excludeLines,
    google10k: files.google10k ? readLines(files.google10k) : [],
    freq50k: files.freq50k ? readLines(files.freq50k) : [],
    oxford3000: files.oxford3000 ? readLines(files.oxford3000) : [],
    oxford5000: [],
  };
}
