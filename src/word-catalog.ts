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

export async function loadWordCatalogEntries(): Promise<CatalogEntry[]> {
  if (cachedEntries) return cachedEntries

  const response = await fetch('/data/word-catalog.json')
  if (!response.ok) {
    throw new Error('Failed to load word catalog')
  }

  const payload = (await response.json()) as CatalogPayload
  const raw = Array.isArray(payload.words) ? payload.words : []
  const entries: CatalogEntry[] = []
  for (const item of raw) {
    const entry = normalizeEntry(item)
    if (entry) entries.push(entry)
  }

  cachedEntries = entries
  cachedWords = entries.map((e) => e.word)
  entryByKey = new Map(entries.map((e) => [e.word.toLocaleLowerCase(), e]))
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
