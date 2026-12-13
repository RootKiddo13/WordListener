import { describe, expect, it } from 'vitest'
import type { WordRecord } from './types'
import { displayedMeaning, needsMeaningTranslation, studySpellingPrompt } from './meaning'

const word = (overrides: Partial<WordRecord> = {}): WordRecord => ({
  id: 'word-1',
  word: 'enjoyment',
  pronunciation: '',
  partOfSpeech: 'noun',
  cefr: 'B2',
  source: 'Catalog Study',
  addedAt: '2024-01-01',
  meaning: 'enjoyment',
  meaningLanguage: 'English',
  meaningTranslations: { Turkish: 'zevk' },
  translation: 'zevk',
  examples: [],
  synonyms: [],
  note: '',
  archived: false,
  favorite: false,
  tags: [],
  origin: 'web',
  ephemeral: true,
  ...overrides,
})

describe('studySpellingPrompt', () => {
  it('returns localized meaning instead of repeating the word', () => {
    expect(studySpellingPrompt(word(), 'Turkish')).toBe('zevk')
  })

  it('returns empty string when only the word itself is available', () => {
    expect(studySpellingPrompt(word({ translation: '', meaningTranslations: {} }), 'English')).toBe('')
  })
})

describe('displayedMeaning', () => {
  it('does not echo the headword when translation is missing', () => {
    const migrated: WordRecord = {
      id: 'achieve',
      word: 'achieve',
      pronunciation: '',
      partOfSpeech: 'verb',
      cefr: 'B1',
      source: '',
      addedAt: '2024-01-01',
      meaning: 'achieve',
      meaningLanguage: 'English',
      meaningTranslations: {},
      translation: '',
      detailedMeaning: 'to succeed in reaching a particular goal or standard',
      detailedMeaningTranslations: { Turkish: 'belirli bir hedefe ulaşmak' },
      examples: [],
      synonyms: [],
      note: '',
      archived: false,
      favorite: false,
      tags: [],
      origin: 'web',
    }
    expect(displayedMeaning(migrated, 'Turkish')).toBe('belirli bir hedefe ulaşmak')
  })

  it('prefers a real short translation over detailed text', () => {
    expect(displayedMeaning(word(), 'Turkish')).toBe('zevk')
  })

  it('does not show English definitions as the Turkish meaning', () => {
    const englishOnly: WordRecord = {
      id: 'affect',
      word: 'affect',
      pronunciation: '',
      partOfSpeech: 'verb',
      cefr: 'B1',
      source: '',
      addedAt: '2024-01-01',
      meaning: 'affect',
      meaningLanguage: 'English',
      meaningTranslations: {},
      translation: '',
      detailedMeaning: 'to cause a change in someone or something',
      detailedMeaningTranslations: {},
      examples: [],
      synonyms: [],
      note: '',
      archived: false,
      favorite: false,
      tags: [],
      origin: 'web',
    }
    expect(displayedMeaning(englishOnly, 'Turkish')).toBe('')
  })

  it('hides import placeholder text instead of showing it as a meaning', () => {
    expect(displayedMeaning(word({
      meaning: 'Meaning imported from WordListener extension.',
      meaningLanguage: 'English',
      meaningTranslations: { Turkish: 'anlam wordlistener uzantısından içe aktarıldı' },
      translation: 'anlam wordlistener uzantısından içe aktarıldı',
    }), 'Turkish')).toBe('')
  })
})

describe('needsMeaningTranslation', () => {
  it('retries when stored translation only echoes the headword', () => {
    const echoed = word({ translation: 'enjoyment', meaningTranslations: {} })
    expect(needsMeaningTranslation(echoed, 'Turkish')).toBe(true)
  })

  it('retries when the stored meaning is an import placeholder', () => {
    const imported = word({
      meaning: 'Meaning not available yet.',
      meaningLanguage: 'Turkish',
      translation: 'anlam wordlistener uzantısından içe aktarıldı',
      meaningTranslations: {},
    })
    expect(needsMeaningTranslation(imported, 'Turkish')).toBe(true)
  })
})
