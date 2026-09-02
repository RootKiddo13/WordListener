import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../types'
import type { CatalogEntry } from '../word-catalog'
import { buildCatalogStudyWords } from './catalog-study'

const existingWord = (overrides: Partial<WordRecord> = {}): WordRecord => ({
  id: 'library-focus',
  word: 'focus',
  pronunciation: '',
  partOfSpeech: 'verb',
  cefr: 'B1',
  source: 'Library',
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

describe('buildCatalogStudyWords', () => {
  const entries: CatalogEntry[] = [
    { word: 'focus', cefrLevel: 'B1' },
    { word: 'glimpse', cefrLevel: 'C1', meaning: 'a quick look' },
  ]

  it('reuses an existing library word instead of creating an ephemeral copy', () => {
    const library = [existingWord()]
    const built = buildCatalogStudyWords(
      [entries[0]],
      { focus: 'concentrate' },
      library,
      'Turkish',
    )

    expect(built).toHaveLength(1)
    expect(built[0].id).toBe('library-focus')
    expect(built[0].ephemeral).toBeUndefined()
  })

  it('creates ephemeral catalog words for entries not in the library', () => {
    const built = buildCatalogStudyWords(
      [entries[1]],
      { glimpse: 'hızlı bakış' },
      [],
      'Turkish',
    )

    expect(built).toHaveLength(1)
    expect(built[0].word).toBe('glimpse')
    expect(built[0].ephemeral).toBe(true)
    expect(built[0].source).toBe('Catalog Study')
    expect(built[0].translation).toBe('hızlı bakış')
    expect(built[0].meaningLanguage).toBe('English')
  })
})
