import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** scripts/word-db */
export const ROOT = path.resolve(__dirname, '..');
/** Word_Listener repo root */
export const REPO = path.resolve(ROOT, '../..');
/** Word_Listener_Web sibling */
export const WEB_REPO = path.resolve(REPO, '../Word_Listener_Web');

export const SOURCES = path.join(ROOT, 'sources');
export const DIST = path.join(ROOT, 'dist');
export const DB_PATH = path.join(DIST, 'words.db');
export const EXPORT_DIR = path.join(DIST, 'export');

export const EXT_WORDS_DIR = path.join(REPO, 'data', 'words');
export const WEB_CATALOG = path.join(WEB_REPO, 'public', 'data', 'word-catalog.json');
export const WEB_WORDS_DIR = path.join(WEB_REPO, 'public', 'data', 'words');

export const LEVELS = Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

/** SCOWL size tiers — files are incremental; merge through 60 for ~60k. */
export const SCOWL_SIZES = ['10', '20', '35', '40', '50', '55', '60'];

export const SCOWL_WORD_KINDS = ['english-words', 'american-words'];

export const SCOWL_EXCLUDE_KINDS = [
  'english-abbreviations',
  'english-proper-names',
  'english-upper',
];

export const SCOWL_EXCLUDE_SIZES = [
  '10',
  '20',
  '35',
  '40',
  '50',
  '55',
  '60',
  '70',
  '80',
  '95',
];

const MIRROR =
  'https://raw.githubusercontent.com/rdeits/SCOWL-mirror/master/final';

export function scowlUrl(kind, size) {
  return `${MIRROR}/${kind}.${size}`;
}

export function scowlCachePath(kind, size) {
  return path.join(SOURCES, 'scowl', `${kind}.${size}.txt`);
}

export const SOURCE_URLS = {
  google10k:
    'https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english-usa.txt',
  /** Extended frequency ranks (word freq count) — used after Google 10k */
  freq50k:
    'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt',
  oxford3000:
    'https://raw.githubusercontent.com/sapbmw/The-Oxford-3000/master/The_Oxford_3000.txt',
};
