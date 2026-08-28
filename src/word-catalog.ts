export type CatalogEntry = {
  word: string
  frequencyRank?: number | null
  cefrLevel?: string | null
  meaning?: string
  phonetic?: string
}

type CatalogPayload = {
  version?: number
  words?: Array<string | CatalogEntry>
}

let cachedWords: string[] | null = null
let cachedEntries: CatalogEntry[] | null = null
let entryByKey: Map<string, CatalogEntry> | null = null

function normalizeEntry(item: string | CatalogEntry): CatalogEntry | null {
  if (typeof item === 'string') {
    const word = item.trim()
    return word ? { word } : null
  }
  if (item && typeof item === 'object' && typeof item.word === 'string') {
    const word = item.word.trim()
    if (!word) return null
    return {
      word,
      frequencyRank: item.frequencyRank ?? null,
      cefrLevel: item.cefrLevel ?? null,
      meaning: item.meaning || undefined,
      phonetic: item.phonetic || undefined,
    }
  }
  return null
}

/** Prefer words-only payload when present (faster Explorer load). */
export async function loadWordCatalogEntries(): Promise<CatalogEntry[]> {
  if (cachedEntries) return cachedEntries

  const response = await fetch('/data/word-catalog.json')
  if (!response.ok) {
    throw new Error('Failed to load word catalog')
  }

  const payload = (await response.json()) as CatalogPayload & { wordsOnly?: string[] }
  // Fast path: if a future build ships wordsOnly, use it
  if (Array.isArray(payload.wordsOnly) && payload.wordsOnly.length) {
    const entries = payload.wordsOnly
      .filter((word): word is string => typeof word === 'string' && word.trim().length > 0)
      .map((word) => ({ word: word.trim() }))
    cachedEntries = entries
    cachedWords = entries.map((e) => e.word)
    entryByKey = new Map(entries.map((e) => [e.word.toLocaleLowerCase(), e]))
    return cachedEntries
  }

  const raw = Array.isArray(payload.words) ? payload.words : []
  const entries: CatalogEntry[] = []
  const map = new Map<string, CatalogEntry>()
  const words: string[] = []

  for (const item of raw) {
    const entry = normalizeEntry(item)
    if (!entry) continue
    entries.push(entry)
    words.push(entry.word)
    map.set(entry.word.toLocaleLowerCase(), entry)
  }

  cachedEntries = entries
  cachedWords = words
  entryByKey = map
  return cachedEntries
}

/** Back-compat: returns string[] of words. */
export async function loadWordCatalog(): Promise<string[]> {
  if (cachedWords) return cachedWords
  const entries = await loadWordCatalogEntries()
  return entries.map((e) => e.word)
}

export function getCatalogEntry(word: string): CatalogEntry | null {
  if (!entryByKey) return null
  return entryByKey.get(word.trim().toLocaleLowerCase()) || null
}

const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])

/** Prefer packaged catalog level; fall back to stored WordRecord.cefr. */
export function resolveCefrLevel(word: string, stored?: string | null): string | null {
  const fromCatalog = getCatalogEntry(word)?.cefrLevel
  if (fromCatalog && CEFR_LEVELS.has(fromCatalog)) return fromCatalog
  if (stored && CEFR_LEVELS.has(stored)) return stored
  return null
}

export function isCatalogReady(): boolean {
  return entryByKey != null
}

export function pickRandomCatalogWord(words: string[], avoid = ''): string {
  if (!words.length) return ''
  if (words.length === 1) return words[0]

  let choice = words[Math.floor(Math.random() * words.length)]
  let attempts = 0
  while (choice === avoid && attempts < Math.min(80, words.length * 4)) {
    choice = words[Math.floor(Math.random() * words.length)]
    attempts += 1
  }

  return choice
}
