import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../types'
import {
  filterStudyPoolWords,
  matchesCefrFilter,
  normalizeCefrLevels,
  resolvePoolWords,
} from './study-pool'

const word = (overrides: Partial<WordRecord> = {}): WordRecord => ({
  id: 'word-1',
  word: 'focus',
  pronunciation: '',
  partOfSpeech: 'verb',
  cefr: 'B1',
  source: 'Article',
  addedAt: '2024-01-01',
  meaning: 'concentrate',
  examples: [],
  synonyms: [],
  note: '',
  archived: false,
  favorite: false,
  tags: [],
  origin: 'web',
  ...overrides,
})

describe('normalizeCefrLevels', () => {
  it('returns null when all levels are selected', () => {
    expect(normalizeCefrLevels(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])).toBeNull()
  })

  it('returns the subset when fewer than all levels are selected', () => {
    expect(normalizeCefrLevels(['A1', 'B2'])).toEqual(['A1', 'B2'])
  })
})

describe('matchesCefrFilter', () => {
  it('matches stored cefr on the word record', () => {
    expect(matchesCefrFilter(word({ cefr: 'B2' }), ['B2'])).toBe(true)
    expect(matchesCefrFilter(word({ cefr: 'B1' }), ['B2'])).toBe(false)
  })
})

describe('resolvePoolWords', () => {
  const library = [
    word({ id: 'all-1' }),
    word({ id: 'fav-1', favorite: true }),
    word({ id: 'queued-1', inboxStatus: 'queued' }),
    word({ id: 'tag-1', tags: ['verbs'] }),
  ]
  const queued = library.filter((entry) => entry.inboxStatus === 'queued')
  const mistakes = [word({ id: 'mistake-1' })]

  it('returns an empty list for catalog pool', () => {
    expect(resolvePoolWords('catalog', '', library, queued, mistakes)).toEqual([])
  })

  it('returns favorites from the library', () => {
    expect(resolvePoolWords('favorites', '', library, queued, mistakes).map((entry) => entry.id)).toEqual(['fav-1'])
  })
})

describe('filterStudyPoolWords', () => {
  const pool = [
    word({ id: 'b1', cefr: 'B1', meaning: 'one' }),
    word({ id: 'b2', cefr: 'B2', meaning: 'two' }),
    word({ id: 'bad', cefr: 'A1', meaning: '' }),
  ]

  it('filters by cefr and quizability', () => {
    const filtered = filterStudyPoolWords(pool, ['B1'], (entry) => entry.meaning)
    expect(filtered.map((entry) => entry.id)).toEqual(['b1'])
  })
})
