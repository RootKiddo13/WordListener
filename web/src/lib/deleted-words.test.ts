import { describe, expect, it, beforeEach, vi } from 'vitest'
import type { WordRecord } from '../types'
import {
  addTombstones,
  applyTombstonesToWords,
  countDeletedByFrom,
  deletedFromGroupOf,
  deletedWordKey,
  filterDeletedWords,
  idsOlderThanDays,
  liftTombstonesForWords,
  loadDeletedWordTombstones,
  mergeDeletedState,
  mergeTombstones,
  permanentlyDeleteByIds,
  restoreDeletedByIds,
  saveDeletedWordTombstones,
  softDeleteByIds,
  stampSoftDelete,
  DELETED_WORD_IDS_KEY,
  DELETED_WORD_KEYS_KEY,
} from './deleted-words'

function word(overrides: Partial<WordRecord> = {}): WordRecord {
  return {
    id: 'alpha',
    word: 'alpha',
    pronunciation: '',
    partOfSpeech: 'word',
    cefr: 'B1',
    source: '',
    addedAt: '2026-01-01T00:00:00.000Z',
    meaning: 'first',
    examples: [],
    synonyms: [],
    note: '',
    archived: false,
    favorite: false,
    inboxStatus: 'dismissed',
    tags: [],
    translation: 'birinci',
    otherMeanings: [],
    origin: 'web',
    ...overrides,
  }
}

function createStorage() {
  const store = new Map<string, string>()
  return {
    getItem(key: string) {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('deleted-words', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage())
  })

  it('stamps archive metadata and clears it on restore', () => {
    const stamped = stampSoftDelete(word(), 'watch-word', '2026-09-07T00:00:00.000Z')
    expect(stamped.archived).toBe(true)
    expect(stamped.deletedFrom).toBe('watch-word')
    expect(stamped.deletedAt).toBe('2026-09-07T00:00:00.000Z')

    const restored = restoreDeletedByIds([stamped], ['alpha'])[0]
    expect(restored?.archived).toBe(false)
    expect(restored?.deletedAt).toBeUndefined()
    expect(restored?.deletedFrom).toBeUndefined()
  })

  it('groups legacy archived words without deletedFrom', () => {
    expect(deletedFromGroupOf(word({ archived: true }))).toBe('legacy')
    expect(deletedFromGroupOf(word({ archived: true, deletedFrom: 'library' }))).toBe('library')
  })

  it('filters by source, age, and query', () => {
    const now = new Date('2026-09-07T12:00:00.000Z')
    const words = [
      word({ id: 'a', word: 'keep', archived: true, deletedFrom: 'library', deletedAt: '2026-09-07T08:00:00.000Z', meaning: 'tutmak' }),
      word({ id: 'b', word: 'old', archived: true, deletedFrom: 'detail', deletedAt: '2026-08-01T00:00:00.000Z' }),
      word({ id: 'c', word: 'live', archived: false }),
    ]

    expect(filterDeletedWords(words, { from: 'library', now }).map((entry) => entry.id)).toEqual(['a'])
    expect(filterDeletedWords(words, { range: 'today', now }).map((entry) => entry.id)).toEqual(['a'])
    expect(filterDeletedWords(words, { range: 'older', now }).map((entry) => entry.id)).toEqual(['b'])
    expect(filterDeletedWords(words, { query: 'tutmak', now }).map((entry) => entry.id)).toEqual(['a'])
    expect(countDeletedByFrom(words).all).toBe(2)
    expect(countDeletedByFrom(words).legacy).toBe(0)
  })

  it('soft-deletes by id and permanently removes records', () => {
    const next = softDeleteByIds([word(), word({ id: 'beta', word: 'beta' })], ['alpha'], 'library-bulk')
    expect(next[0]?.archived).toBe(true)
    expect(next[0]?.deletedFrom).toBe('library-bulk')
    expect(next[1]?.archived).toBe(false)

    const purged = permanentlyDeleteByIds(next, ['alpha'])
    expect(purged.words.map((entry) => entry.id)).toEqual(['beta'])
    expect(purged.removed.map((entry) => entry.id)).toEqual(['alpha'])
  })

  it('selects ids older than 30 days', () => {
    const now = new Date('2026-09-07T00:00:00.000Z')
    const words = [
      word({ id: 'old', archived: true, deletedAt: '2026-07-01T00:00:00.000Z' }),
      word({ id: 'new', archived: true, deletedAt: '2026-09-01T00:00:00.000Z' }),
    ]
    expect(idsOlderThanDays(words, 30, now)).toEqual(['old'])
  })

  it('tombstones block resurrect and recapture lifts the key', () => {
    const tombstones = addTombstones({ ids: [], keys: [] }, [word({ id: 'gone', word: 'Alpha' })])
    expect(tombstones.ids).toEqual(['gone'])
    expect(tombstones.keys).toEqual(['alpha'])

    const blocked = applyTombstonesToWords([
      word({ id: 'gone', word: 'Alpha' }),
      word({ id: 'fresh', word: 'beta' }),
    ], tombstones)
    expect(blocked.map((entry) => entry.id)).toEqual(['fresh'])

    const lifted = liftTombstonesForWords(tombstones, [{ id: 'new-id', word: 'ALPHA' }])
    expect(lifted.ids).toEqual(['gone'])
    expect(lifted.keys).toEqual([])
  })

  it('persists and merges tombstones', () => {
    saveDeletedWordTombstones({ ids: ['a', 'a'], keys: [' Hello ', 'hello'] })
    expect(loadDeletedWordTombstones()).toEqual({ ids: ['a'], keys: ['hello'] })
    expect(localStorage.getItem(DELETED_WORD_IDS_KEY)).toContain('a')
    expect(localStorage.getItem(DELETED_WORD_KEYS_KEY)).toContain('hello')

    const merged = mergeTombstones(
      { ids: ['a'], keys: ['alpha'] },
      { ids: ['b'], keys: ['beta'] },
    )
    expect(merged.ids).toEqual(['a', 'b'])
    expect(merged.keys).toEqual(['alpha', 'beta'])
  })

  it('keeps archived state when merging unless restore is requested', () => {
    const existing = word({ archived: true, deletedFrom: 'library', deletedAt: '2026-09-01T00:00:00.000Z' })
    const incoming = word({ archived: false })
    const kept = mergeDeletedState(existing, incoming, false)
    expect(kept.archived).toBe(true)
    expect(kept.deletedFrom).toBe('library')

    const revived = mergeDeletedState(existing, incoming, true)
    expect(revived.archived).toBe(false)
    expect(revived.deletedAt).toBeUndefined()
  })

  it('takes remote archive when local is still active', () => {
    const existing = word()
    const incoming = word({ archived: true, deletedFrom: 'watch-word', deletedAt: '2026-09-06T00:00:00.000Z' })
    const merged = mergeDeletedState(existing, incoming, false)
    expect(merged.archived).toBe(true)
    expect(merged.deletedFrom).toBe('watch-word')
    expect(deletedWordKey(' Alpha ')).toBe('alpha')
  })
})
