import type { WordRecord } from './types'

const MEANING_LOCALES: Record<string, string> = {
  English: 'en',
  Turkish: 'tr',
  French: 'fr',
  German: 'de',
  Spanish: 'es',
  Italian: 'it',
}

/** Meanings are always lowercase, without punctuation. */
export function formatMeaningText(text: string, language = 'Turkish'): string {
  const raw = text.trim()
  if (!raw) return ''
  const locale = MEANING_LOCALES[language] ?? 'en'
  return raw
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^-+|-+$/g, '')
    .trim()
    .toLocaleLowerCase(locale)
}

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
  const translation = word.translation?.trim() ?? ''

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

export function meaningEchoesWord(text: string, word: string, language: string): boolean {
  const normalizedWord = formatMeaningText(word, language)
  if (!normalizedWord) return false
  const normalizedText = formatMeaningText(text, language)
  return Boolean(normalizedText) && normalizedText === normalizedWord
}

const MEANING_FALLBACKS = new Set([
  'meaning not available yet',
  'meaning imported from wordlistener extension',
  'çeviri alınamadı',
  'bu kelime için örnek cümle bulunamadı',
  'anlam wordlistener uzantısından içe aktarıldı',
  'anlam wordlistener uzantısından alındı',
])

/** Placeholder / import-junk text that must never be shown as a meaning. */
export function isMeaningFallback(text: string | undefined): boolean {
  if (!text) return false
  const normalized = text
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('tr')
  return MEANING_FALLBACKS.has(normalized)
}

function pickMeaningCandidate(text: string | undefined, word: WordRecord, targetLanguage: string): string {
  const value = text?.trim() ?? ''
  if (!value || isMeaningFallback(value) || meaningEchoesWord(value, word.word, targetLanguage)) return ''
  return formatMeaningText(value, targetLanguage)
}

export function displayedMeaning(word: WordRecord, targetLanguage: string): string {
  if (targetLanguage !== meaningLanguageOf(word)) {
    const fromTranslation = pickMeaningCandidate(word.translation, word, targetLanguage)
    if (fromTranslation) return fromTranslation
    const fromLocalized = pickMeaningCandidate(word.meaningTranslations?.[targetLanguage], word, targetLanguage)
    if (fromLocalized) return fromLocalized
    const detailed = word.detailedMeaningTranslations?.[targetLanguage]?.trim()
    if (detailed && !meaningEchoesWord(detailed, word.word, targetLanguage)) {
      const parts = formatMeaningText(detailed, targetLanguage).split(/\s+/)
      if (parts.length <= 8) return parts.join(' ')
      return `${parts.slice(0, 8).join(' ')}…`
    }
    return ''
  }

  const fromMeaning = pickMeaningCandidate(word.meaning, word, targetLanguage)
  if (fromMeaning) return fromMeaning

  const detailed = displayedDetailedMeaning(word, targetLanguage)
  if (detailed && !meaningEchoesWord(detailed, word.word, targetLanguage)) {
    const words = detailed.split(/\s+/)
    if (words.length <= 8) return detailed
    return `${words.slice(0, 8).join(' ')}…`
  }

  return ''
}

/** Spelling study prompt: prefer localized meaning and never echo the word itself. */
export function studySpellingPrompt(word: WordRecord, targetLanguage: string): string {
  const normalizedWord = word.word.trim().toLocaleLowerCase()
  const candidates = [
    targetLanguage !== meaningLanguageOf(word) ? word.translation : '',
    word.meaningTranslations?.[targetLanguage],
    targetLanguage !== meaningLanguageOf(word) ? word.meaning : '',
    word.meaning,
  ]

  for (const candidate of candidates) {
    const formatted = formatMeaningText(candidate ?? '', targetLanguage)
    if (formatted && formatted.toLocaleLowerCase() !== normalizedWord) return formatted
  }

  return ''
}

export function displayedDetailedMeaning(word: WordRecord, targetLanguage: string): string {
  const detailed = word.detailedMeaning?.trim() ?? ''
  if (!detailed) return ''
  if (targetLanguage === DICTIONARY_LANGUAGE) return formatMeaningText(detailed, targetLanguage)
  const localized = word.detailedMeaningTranslations?.[targetLanguage]?.trim()
  if (!localized) return ''
  return formatMeaningText(localized, targetLanguage)
}

export function displayedOtherMeanings(word: WordRecord, targetLanguage: string): string[] {
  const source = word.otherMeanings?.filter(Boolean) ?? []
  if (!source.length) return []
  if (targetLanguage === DICTIONARY_LANGUAGE) return source.map((meaning) => formatMeaningText(meaning, targetLanguage))
  const localized = word.otherMeaningTranslations?.[targetLanguage]
  if (!localized || localized.length !== source.length) return []
  return localized.map((meaning) => formatMeaningText(meaning, targetLanguage))
}

export function needsMeaningTranslation(word: WordRecord, targetLanguage: string): boolean {
  if (targetLanguage === meaningLanguageOf(word) && !isMeaningFallback(word.meaning) && !isMeaningFallback(word.translation)) {
    return false
  }
  if (
    word.translation?.trim()
    && !isMeaningFallback(word.translation)
    && !meaningEchoesWord(word.translation, word.word, targetLanguage)
  ) return false
  const localized = word.meaningTranslations?.[targetLanguage]
  if (
    localized?.trim()
    && !isMeaningFallback(localized)
    && !meaningEchoesWord(localized, word.word, targetLanguage)
  ) return false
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
  const formatted = formatMeaningText(meaning, language)
  return {
    ...word,
    meaningLanguage: language,
    meaningTranslations: {
      ...word.meaningTranslations,
      [language]: formatted,
    },
  }
}
