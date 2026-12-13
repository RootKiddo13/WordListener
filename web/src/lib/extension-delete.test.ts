import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../types'
import { extensionWordsToDelete } from './extension-delete'

function word(partial: Partial<WordRecord> & Pick<WordRecord, 'id' | 'word'>): WordRecord {
  return {
    pronunciation: '',
    partOfSpeech: 'word',
    cefr: 'B1',
    source: 'youtube.com',
    addedAt: '2026-09-01',
    meaning: '',
    examples: [],
    synonyms: [],
    note: '',
    archived: false,
    favorite: false,
    origin: 'web',
    ...partial,
  }
}

describe('extensionWordsToDelete', () => {
  it('returns extension-origin words for the archived ids', () => {
    expect(extensionWordsToDelete([
      word({ id: 'a', word: 'river', origin: 'extension' }),
      word({ id: 'b', word: 'house', origin: 'web' }),
      word({ id: 'c', word: 'focus', origin: 'extension' }),
    ], ['a', 'b'])).toEqual(['river'])
  })

  it('deduplicates the same word text', () => {
    expect(extensionWordsToDelete([
      word({ id: 'a', word: 'River', origin: 'extension' }),
      word({ id: 'b', word: 'river', origin: 'extension' }),
    ], ['a', 'b'])).toEqual(['River'])
  })

  it('ignores empty and unmatched ids', () => {
    expect(extensionWordsToDelete([
      word({ id: 'a', word: '   ', origin: 'extension' }),
    ], ['a', 'missing'])).toEqual([])
  })
})
