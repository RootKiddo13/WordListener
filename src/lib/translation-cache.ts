const CACHE_KEY = 'wordlistener.translationCache.v1'
const MAX_ENTRIES = 400

type CacheEntry = { text: string; ts: number }
type CacheMap = Record<string, CacheEntry>

export function cacheKey(source: string, target: string, text: string) {
  return `${source}|${target}|${text.trim().toLocaleLowerCase()}`
}

function readCache(): CacheMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed as CacheMap : {}
  } catch {
    return {}
  }
}

function writeCache(cache: CacheMap) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* quota */
  }
}

export function getCachedTranslation(source: string, target: string, text: string) {
  const entry = readCache()[cacheKey(source, target, text)]
  return entry?.text || ''
}

export function setCachedTranslation(source: string, target: string, text: string, translation: string) {
  const cache = readCache()
  cache[cacheKey(source, target, text)] = { text: translation, ts: Date.now() }
  const keys = Object.keys(cache)
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((key) => { delete cache[key] })
  }
  writeCache(cache)
}
