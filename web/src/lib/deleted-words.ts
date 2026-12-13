import type { AdaptiveWordScore } from '../learning-intelligence'
import type { DeletedFrom, WordRecord } from '../types'

export type { DeletedFrom }
export type DeletedFromFilter = DeletedFrom | 'legacy' | 'all'
export type DeletedAgeRange = 'all' | 'today' | 'week' | 'older'

export type DeletedWordTombstones = {
  ids: string[]
  keys: string[]
}

export const DELETED_WORD_IDS_KEY = 'wordlistener.deleted-word-ids.v1'
export const DELETED_WORD_KEYS_KEY = 'wordlistener.deleted-word-keys.v1'
export const DELETED_FROM_VALUES: readonly DeletedFrom[] = [
  'library',
  'library-bulk',
  'detail',
  'watch-word',
  'watch-session',
]

export function isDeletedFrom(value: unknown): value is DeletedFrom {
  return typeof value === 'string' && (DELETED_FROM_VALUES as readonly string[]).includes(value)
}

export function deletedWordKey(word: string): string {
  return word.trim().toLocaleLowerCase()
}

export function normalizeTombstoneList(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return [...new Set(
    values
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .map((value) => value.trim()),
  )]
}

export function emptyTombstones(): DeletedWordTombstones {
  return { ids: [], keys: [] }
}

export function normalizeTombstones(value: unknown): DeletedWordTombstones {
  if (!value || typeof value !== 'object') return emptyTombstones()
  const row = value as { ids?: unknown; keys?: unknown; deletedWordIds?: unknown; deletedWordKeys?: unknown }
  return {
    ids: normalizeTombstoneList(row.ids ?? row.deletedWordIds),
    keys: normalizeTombstoneList(row.keys ?? row.deletedWordKeys).map((key) => deletedWordKey(key)),
  }
}

function readTombstoneStorage(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    return normalizeTombstoneList(JSON.parse(raw))
  } catch {
    return []
  }
}

export function loadDeletedWordTombstones(): DeletedWordTombstones {
  return {
    ids: readTombstoneStorage(DELETED_WORD_IDS_KEY),
    keys: readTombstoneStorage(DELETED_WORD_KEYS_KEY).map((key) => deletedWordKey(key)),
  }
}

export function saveDeletedWordTombstones(tombstones: DeletedWordTombstones) {
  const next = normalizeTombstones(tombstones)
  localStorage.setItem(DELETED_WORD_IDS_KEY, JSON.stringify(next.ids))
  localStorage.setItem(DELETED_WORD_KEYS_KEY, JSON.stringify(next.keys))
}

export function mergeTombstones(
  local: DeletedWordTombstones,
  remote: unknown,
): DeletedWordTombstones {
  const right = normalizeTombstones(remote)
  return {
    ids: normalizeTombstoneList([...local.ids, ...right.ids]),
    keys: normalizeTombstoneList([...local.keys, ...right.keys]).map((key) => deletedWordKey(key)),
  }
}

export function addTombstones(
  current: DeletedWordTombstones,
  words: readonly Pick<WordRecord, 'id' | 'word'>[],
): DeletedWordTombstones {
  const ids = [...current.ids]
  const keys = [...current.keys]
  for (const word of words) {
    if (word.id && !ids.includes(word.id)) ids.push(word.id)
    const key = deletedWordKey(word.word)
    if (key && !keys.includes(key)) keys.push(key)
  }
  return { ids, keys }
}

export function liftTombstonesForWords(
  current: DeletedWordTombstones,
  words: readonly Pick<WordRecord, 'id' | 'word'>[],
): DeletedWordTombstones {
  if (!words.length) return current
  const liftIds = new Set(words.map((word) => word.id).filter(Boolean))
  const liftKeys = new Set(words.map((word) => deletedWordKey(word.word)).filter(Boolean))
  return {
    ids: current.ids.filter((id) => !liftIds.has(id)),
    keys: current.keys.filter((key) => !liftKeys.has(key)),
  }
}

export function isTombstoned(
  word: Pick<WordRecord, 'id' | 'word'>,
  tombstones: DeletedWordTombstones,
): boolean {
  if (word.id && tombstones.ids.includes(word.id)) return true
  const key = deletedWordKey(word.word)
  return Boolean(key) && tombstones.keys.includes(key)
}

export function applyTombstonesToWords(
  words: readonly WordRecord[],
  tombstones: DeletedWordTombstones,
): WordRecord[] {
  if (!tombstones.ids.length && !tombstones.keys.length) return [...words]
  return words.filter((word) => !isTombstoned(word, tombstones))
}

export function stampSoftDelete(
  word: WordRecord,
  from: DeletedFrom,
  at = new Date().toISOString(),
): WordRecord {
  return {
    ...word,
    archived: true,
    deletedAt: at,
    deletedFrom: from,
  }
}

export function clearSoftDelete(word: WordRecord): WordRecord {
  const next = { ...word, archived: false }
  delete next.deletedAt
  delete next.deletedFrom
  return next
}

export function softDeleteByIds(
  words: readonly WordRecord[],
  ids: readonly string[],
  from: DeletedFrom,
  at = new Date().toISOString(),
): WordRecord[] {
  const idSet = new Set(ids)
  return words.map((word) => (idSet.has(word.id) ? stampSoftDelete(word, from, at) : word))
}

export function restoreDeletedByIds(words: readonly WordRecord[], ids: readonly string[]): WordRecord[] {
  const idSet = new Set(ids)
  return words.map((word) => (idSet.has(word.id) ? clearSoftDelete(word) : word))
}

export function permanentlyDeleteByIds(
  words: readonly WordRecord[],
  ids: readonly string[],
): { words: WordRecord[]; removed: WordRecord[] } {
  const idSet = new Set(ids)
  const next: WordRecord[] = []
  const removed: WordRecord[] = []
  for (const word of words) {
    if (idSet.has(word.id)) removed.push(word)
    else next.push(word)
  }
  return { words: next, removed }
}

export function listDeletedWords(words: readonly WordRecord[]): WordRecord[] {
  return words.filter((word) => word.archived && !word.ephemeral)
}

export function deletedFromGroupOf(word: WordRecord): DeletedFromFilter {
  if (!word.archived) return 'all'
  return isDeletedFrom(word.deletedFrom) ? word.deletedFrom : 'legacy'
}

function deletedAtMs(word: WordRecord): number {
  const raw = word.deletedAt || word.addedAt
  const time = Date.parse(raw)
  return Number.isFinite(time) ? time : 0
}

export function sortDeletedWords(words: readonly WordRecord[]): WordRecord[] {
  return [...words].sort((left, right) => deletedAtMs(right) - deletedAtMs(left) || left.word.localeCompare(right.word))
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function matchesDeletedAge(word: WordRecord, range: DeletedAgeRange, now = new Date()): boolean {
  if (range === 'all') return true
  const time = deletedAtMs(word)
  const today = startOfDay(now).getTime()
  const weekAgo = today - 7 * 24 * 60 * 60 * 1000
  if (range === 'today') return time >= today
  if (range === 'week') return time >= weekAgo
  return time < weekAgo
}

export function idsOlderThanDays(
  words: readonly WordRecord[],
  days: number,
  now = new Date(),
): string[] {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000
  return listDeletedWords(words)
    .filter((word) => deletedAtMs(word) > 0 && deletedAtMs(word) < cutoff)
    .map((word) => word.id)
}

export function filterDeletedWords(
  words: readonly WordRecord[],
  options: {
    query?: string
    from?: DeletedFromFilter
    range?: DeletedAgeRange
    now?: Date
  } = {},
): WordRecord[] {
  const query = options.query?.trim().toLocaleLowerCase() ?? ''
  const from = options.from ?? 'all'
  const range = options.range ?? 'all'
  const now = options.now ?? new Date()

  return sortDeletedWords(listDeletedWords(words).filter((word) => {
    if (from !== 'all' && deletedFromGroupOf(word) !== from) return false
    if (!matchesDeletedAge(word, range, now)) return false
    if (!query) return true
    return word.word.toLocaleLowerCase().includes(query)
      || word.meaning.toLocaleLowerCase().includes(query)
      || (word.translation ?? '').toLocaleLowerCase().includes(query)
  }))
}

export function countDeletedByFrom(words: readonly WordRecord[]): Record<DeletedFromFilter, number> {
  const counts: Record<DeletedFromFilter, number> = {
    all: 0,
    library: 0,
    'library-bulk': 0,
    detail: 0,
    'watch-word': 0,
    'watch-session': 0,
    legacy: 0,
  }
  for (const word of listDeletedWords(words)) {
    counts.all += 1
    counts[deletedFromGroupOf(word)] += 1
  }
  return counts
}

export function dropAdaptiveScores(
  scores: Record<string, AdaptiveWordScore>,
  ids: readonly string[],
): Record<string, AdaptiveWordScore> {
  if (!ids.length) return scores
  const drop = new Set(ids)
  return Object.fromEntries(Object.entries(scores).filter(([id]) => !drop.has(id)))
}

export function dropManualOrderIds(order: readonly string[], ids: readonly string[]): string[] {
  if (!ids.length) return [...order]
  const drop = new Set(ids)
  return order.filter((id) => !drop.has(id))
}

export function mergeDeletedState(
  existing: WordRecord,
  incoming: WordRecord,
  restoreArchived: boolean,
): Pick<WordRecord, 'archived' | 'deletedAt' | 'deletedFrom'> {
  if (restoreArchived) return { archived: false }
  const archived = existing.archived || incoming.archived
  if (!archived) return { archived: false }

  const existingAt = existing.archived ? existing.deletedAt : undefined
  const incomingAt = incoming.archived ? incoming.deletedAt : undefined
  const existingTime = existingAt ? Date.parse(existingAt) : Number.POSITIVE_INFINITY
  const incomingTime = incomingAt ? Date.parse(incomingAt) : Number.POSITIVE_INFINITY
  const deletedAt = existingTime <= incomingTime
    ? (existingAt ?? incomingAt)
    : (incomingAt ?? existingAt)

  const deletedFrom = (existing.archived && isDeletedFrom(existing.deletedFrom) ? existing.deletedFrom : undefined)
    ?? (incoming.archived && isDeletedFrom(incoming.deletedFrom) ? incoming.deletedFrom : undefined)

  return {
    archived: true,
    ...(deletedAt ? { deletedAt } : {}),
    ...(deletedFrom ? { deletedFrom } : {}),
  }
}
