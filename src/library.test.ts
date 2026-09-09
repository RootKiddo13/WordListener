import { describe, expect, it } from 'vitest'
import { captureSourceOf, hydrateSeedTranslations, mergeExtensionWords } from './library'
import type { WordRecord } from './types'

function storedSeed(overrides: Partial<WordRecord> = {}): WordRecord {
  return {
    id: 'affect',
    word: 'affect',
    pronunciation: '/əˈfekt/',
    partOfSpeech: 'verb',
    cefr: 'B1',
    source: 'Article',
    addedAt: '2024-05-08',
    meaning: 'affect',
    meaningLanguage: 'English',
    meaningTranslations: {},
    translation: '',
    detailedMeaning: 'to cause a change in someone or something.',
    detailedMeaningTranslations: {},
    examples: [],
    synonyms: [],
    note: '',
    archived: false,
    favorite: false,
    tags: [],
    origin: 'web',
    ...overrides,
  }
}

describe('hydrateSeedTranslations', () => {
  it('fills missing Turkish translations for seed words already in localStorage', () => {
    const hydrated = hydrateSeedTranslations(storedSeed())
    expect(hydrated.translation).toBe('etkilemek')
    expect(hydrated.meaningTranslations?.Turkish).toBe('etkilemek')
    expect(hydrated.detailedMeaningTranslations?.Turkish).toBe('birinde veya bir şeyde değişikliğe yol açmak.')
  })

  it('does not overwrite a real user translation', () => {
    const hydrated = hydrateSeedTranslations(storedSeed({ translation: 'tesir etmek' }))
    expect(hydrated.translation).toBe('tesir etmek')
  })
})

describe('captureSourceOf', () => {
  it('splits Flow captures from ordinary extension captures', () => {
    expect(captureSourceOf({ origin: 'extension', videoSource: { platform: 'youtube' } })).toBe('flow')
    expect(captureSourceOf({ origin: 'extension' })).toBe('extension')
    expect(captureSourceOf({ origin: 'web' })).toBe('web')
  })
})

describe('mergeExtensionWords', () => {
  it('moves a recaptured word onto the latest Flow video', () => {
    const existing = storedSeed({
      origin: 'extension',
      videoSource: {
        platform: 'youtube',
        videoId: 'old-video',
        title: 'Old talk',
      },
    })
    const { words, updatedIds } = mergeExtensionWords(existing ? [existing] : [], [{
      word: 'affect',
      translation: 'etkilemek',
      videoSource: {
        platform: 'youtube',
        videoId: 'new-video',
        title: 'New talk',
      },
      created_at: Date.now(),
    }])

    expect(updatedIds).toHaveLength(1)
    expect(words[0].videoSource?.videoId).toBe('new-video')
    expect(words[0].videoSource?.title).toBe('New talk')
  })
})
