import fs from 'node:fs';
import path from 'node:path';
import { log, warn } from './log.mjs';

const MAX_RETRIES = 3;
const RETRY_MS = 1500;

/**
 * Download a URL to cachePath. Uses cache if present and non-empty.
 * @returns {Promise<string>} absolute path to cached file
 */
export async function downloadToCache(url, cachePath, { force = false, retries = MAX_RETRIES } = {}) {
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });

  if (!force && fs.existsSync(cachePath) && fs.statSync(cachePath).size > 0) {
    log(`cache hit ${path.basename(cachePath)}`);
    return cachePath;
  }

  let lastErr;
  const attempts = Math.max(1, retries);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      log(`download (${attempt}/${attempts}) ${url}`);
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WordListener-word-db/1.0' },
        redirect: 'follow',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
      }
      const text = await res.text();
      if (!text || text.trim().length < 10) {
        throw new Error(`Empty or invalid response from ${url}`);
      }
      fs.writeFileSync(cachePath, text, 'utf8');
      log(`saved ${path.basename(cachePath)} (${text.length} bytes)`);
      return cachePath;
    } catch (err) {
      lastErr = err;
      warn(`download failed: ${err.message}`);
      if (attempt < attempts) {
        await new Promise((r) => setTimeout(r, RETRY_MS * attempt));
      }
    }
  }

  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 0) {
    warn(`using stale cache for ${path.basename(cachePath)}`);
    return cachePath;
  }

  throw lastErr || new Error(`Failed to download ${url}`);
}

export function readLines(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const text = fs.readFileSync(filePath, 'utf8');
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
}
