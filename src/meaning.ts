import type { WordRecord } from './types'

export function meaningLanguageOf(word: Pick<WordRecord, 'meaningLanguage'>): string {
  return word.meaningLanguage || 'English'
}

const DICTIONARY_LANGUAGE = 'English'

export function looksLikeDetailedDefinition(text: string): boolean {
  const value = text.trim()
  if (!value) return false
  if (value.length >= 45) return true
  if (/^to\s+/i.test(value)) return true
  if (/, especially\b/i.test(value)) return true
  return value.split(/\s+/).length >= 8
}

export function migrateMeaningFields(word: WordRecord): WordRecord {
  const meaning = word.meaning.trim()
  const existingDetailed = word.detailedMeaning?.trim() ?? ''
  const meaningTranslations = { ...(word.meaningTranslations ?? {}) }
  const detailedMeaningTranslations = { ...(word.detailedMeaningTranslations ?? {}) }
  const translation = word.id === 'abandon' ? 'bırakmak' : word.translation?.trim() ?? ''

  if (!existingDetailed && looksLikeDetailedDefinition(meaning)) {
    for (const [language, value] of Object.entries(meaningTranslations)) {
      if (!looksLikeDetailedDefinition(value) || detailedMeaningTranslations[language]) continue
      detailedMeaningTranslations[language] = value
      delete meaningTranslations[language]
    }

    return {
      ...word,
      meaning: word.word.trim() || meaning,
      meaningTranslations,
      translation,
      detailedMeaning: meaning,
      detailedMeaningTranslations,
      otherMeaningTranslations: word.otherMeaningTranslations ?? {},
    }
  }

  return {
    ...word,
    translation,
    detailedMeaning: existingDetailed,
    detailedMeaningTranslations,
    otherMeaningTranslations: word.otherMeaningTranslations ?? {},
  }
}

export function displayedMeaning(word: WordRecord, targetLanguage: string): string {
  if (targetLanguage !== meaningLanguageOf(word)) {
    if (word.translation?.trim()) return word.translation.trim()
    return word.meaningTranslations?.[targetLanguage] ?? word.meaning
  }
  return word.meaning
}

export function displayedDetailedMeaning(word: WordRecord, targetLanguage: string): string {
  const detailed = word.detailedMeaning?.trim() ?? ''
  if (!detailed) return ''
  if (targetLanguage === DICTIONARY_LANGUAGE) return detailed
  return word.detailedMeaningTranslations?.[targetLanguage]?.trim() || detailed
}

export function displayedOtherMeanings(word: WordRecord, targetLanguage: string): string[] {
  const source = word.otherMeanings?.filter(Boolean) ?? []
  if (!source.length) return []
  if (targetLanguage === DICTIONARY_LANGUAGE) return source
  const localized = word.otherMeaningTranslations?.[targetLanguage]
  return localized?.length === source.length ? localized : source
}

export function needsMeaningTranslation(word: WordRecord, targetLanguage: string): boolean {
  if (targetLanguage === meaningLanguageOf(word)) return false
  if (word.translation?.trim()) return false
  if (word.meaningTranslations?.[targetLanguage]?.trim()) return false
  return Boolean(word.word.trim())
}

export function needsDetailedMeaningTranslation(word: WordRecord, targetLanguage: string): boolean {
  if (!word.detailedMeaning?.trim()) return false
  if (targetLanguage === DICTIONARY_LANGUAGE) return false
  return !word.detailedMeaningTranslations?.[targetLanguage]?.trim()
}

export function needsOtherMeaningsTranslation(word: WordRecord, targetLanguage: string): boolean {
  const source = word.otherMeanings?.filter(Boolean) ?? []
  if (!source.length) return false
  if (targetLanguage === DICTIONARY_LANGUAGE) return false
  const localized = word.otherMeaningTranslations?.[targetLanguage]
  return !localized || localized.length !== source.length
}

export function withLocalizedMeaning(word: WordRecord, language: string, meaning = word.meaning): WordRecord {
  return {
    ...word,
    meaningLanguage: language,
    meaningTranslations: {
      ...word.meaningTranslations,
      [language]: meaning,
    },
  }
}
