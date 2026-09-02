export type CatalogEntry = {
  word: string
  frequencyRank?: number | null
  cefrLevel?: string | null
  meaning?: string
  phonetic?: string
}

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type CefrLevel = typeof CEFR_LEVELS[number]
const CEFR_LEVEL_SET = new Set<string>(CEFR_LEVELS)

type CompactRow = {
  w?: string
  r?: number | null
  l?: string | null
  p?: string
  m?: string
}

type CatalogIndex = {
  total?: number
  counts?: Partial<Record<CefrLevel, number>>
}

let catalogSize = 0
let indexPromise: Promise<number> | null = null
const levelCache: Partial<Record<CefrLevel, CatalogEntry[]>> = {}
const levelPromises: Partial<Record<CefrLevel, Promise<CatalogEntry[]>>> = {}
const entryByKey = new Map<string, CatalogEntry>()

function expandCompact(row: CompactRow): CatalogEntry | null {
  const word = typeof row.w === 'string' ? row.w.trim() : ''
  if (!word) return null
  return {
    word,
    frequencyRank: row.r ?? null,
    cefrLevel: row.l ?? null,
    meaning: row.m || undefined,
    phonetic: row.p || undefined,
  }
}

function remember(entry: CatalogEntry) {
  const key = entry.word.toLocaleLowerCase()
  if (!entryByKey.has(key)) entryByKey.set(key, entry)
}

export async function loadCatalogIndex(): Promise<number> {
  if (catalogSize > 0) return catalogSize
  if (indexPromise) return indexPromise

  indexPromise = (async () => {
    const response = await fetch('/data/words/index.json')
    if (!response.ok) throw new Error('Failed to load word catalog index')
    const payload = (await response.json()) as CatalogIndex
    catalogSize = Number(payload.total) || 0
    return catalogSize
  })()

  try {
    return await indexPromise
  } catch {
    indexPromise = null
    throw new Error('Failed to load word catalog index')
  }
}

async function loadLevel(level: CefrLevel): Promise<CatalogEntry[]> {
  const cached = levelCache[level]
  if (cached) return cached
  if (levelPromises[level]) return levelPromises[level] as Promise<CatalogEntry[]>

  levelPromises[level] = (async () => {
    const response = await fetch(`/data/words/levels/${level}.json`)
    if (!response.ok) throw new Error(`Failed to load ${level} catalog`)
    const rows = (await response.json()) as CompactRow[]
    const entries: CatalogEntry[] = []
    for (const row of Array.isArray(rows) ? rows : []) {
      const entry = expandCompact(row)
      if (!entry) continue
      entries.push(entry)
      remember(entry)
    }
    levelCache[level] = entries
    return entries
  })()

  try {
    return await levelPromises[level]
  } finally {
    delete levelPromises[level]
  }
}

export async function loadWordCatalogEntries(): Promise<CatalogEntry[]> {
  await loadCatalogIndex().catch(() => 0)
  const levels = await Promise.all(CEFR_LEVELS.map((level) => loadLevel(level)))
  return levels.flat()
}

export async function loadWordCatalog(): Promise<string[]> {
  const batch = await pickExplorerBatch(1)
  return batch.map((entry) => entry.word)
}

export function getCatalogEntry(word: string): CatalogEntry | null {
  return entryByKey.get(word.trim().toLocaleLowerCase()) || null
}

/** Prefer packaged catalog level; fall back to stored WordRecord.cefr. */
export function resolveCefrLevel(word: string, stored?: string | null): string | null {
  const fromCatalog = getCatalogEntry(word)?.cefrLevel
  if (fromCatalog && CEFR_LEVEL_SET.has(fromCatalog)) return fromCatalog
  if (stored && CEFR_LEVEL_SET.has(stored)) return stored
  return null
}

export function isCatalogReady(): boolean {
  return catalogSize > 0 || entryByKey.size > 0
}

export const EXPLORER_BATCH_COUNTS: Record<CefrLevel, number> = {
  A1: 5,
  A2: 5,
  B1: 10,
  B2: 15,
  C1: 8,
  C2: 10,
}

export const EXPLORER_BATCH_SIZE = Object.values(EXPLORER_BATCH_COUNTS).reduce((sum, n) => sum + n, 0)

export function getCatalogSize(): number {
  return catalogSize || entryByKey.size
}

function mulberry32(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function shuffleWith<T>(items: T[], next: () => number): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(next() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function sampleN<T>(items: T[], count: number, next: () => number): T[] {
  if (count <= 0 || items.length === 0) return []
  if (count >= items.length) return [...items]

  const picked: T[] = []
  const used = new Set<number>()
  let attempts = 0
  while (picked.length < count && attempts < count * 24) {
    const index = Math.floor(next() * items.length)
    attempts += 1
    if (used.has(index)) continue
    used.add(index)
    picked.push(items[index])
  }
  return picked
}

export async function pickExplorerBatch(seed: number): Promise<CatalogEntry[]> {
  const next = mulberry32(seed)
  const picked: CatalogEntry[] = []

  for (const level of CEFR_LEVELS) {
    const pool = await loadLevel(level)
    picked.push(...sampleN(pool, EXPLORER_BATCH_COUNTS[level], next))
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  return shuffleWith(picked, next)
}

export async function pickCatalogStudyBatch(
  levels: CefrLevel[],
  count: number,
  seed = Date.now(),
): Promise<CatalogEntry[]> {
  const activeLevels = levels.length ? levels : [...CEFR_LEVELS]
  const next = mulberry32(seed >>> 0 || 1)
  const merged: CatalogEntry[] = []

  for (const level of activeLevels) {
    merged.push(...await loadLevel(level))
  }

  if (!merged.length || count <= 0) return []
  const picked = sampleN(merged, count, next)
  return shuffleWith(picked, next)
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

export async function pickRandomCatalogEntry(
  level: CefrLevel | 'all',
  avoid = '',
): Promise<CatalogEntry | null> {
  const levels = level === 'all' ? [...CEFR_LEVELS] : [level]
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1
  const batch = await pickCatalogStudyBatch(levels, 48, seed)
  if (!batch.length) return null

  const avoidKey = avoid.trim().toLocaleLowerCase()
  const candidates = batch.filter((entry) => entry.word.toLocaleLowerCase() !== avoidKey)
  const pool = candidates.length ? candidates : batch
  const word = pickRandomCatalogWord(pool.map((entry) => entry.word), avoid)
  return pool.find((entry) => entry.word.toLocaleLowerCase() === word.toLocaleLowerCase()) ?? pool[0] ?? null
}
