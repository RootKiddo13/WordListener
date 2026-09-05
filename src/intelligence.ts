import { isMeaningFallback, migrateMeaningFields } from './meaning'
import type { WordRecord } from './types'

function withoutJunkEntries(record: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(record ?? {}).filter(([, value]) => !isMeaningFallback(value)))
}

function scrubPlaceholderJunk(word: WordRecord): WordRecord {
  const meaningJunk = isMeaningFallback(word.meaning)
  const detailedJunk = isMeaningFallback(word.detailedMeaning)
  return {
    ...word,
    meaning: meaningJunk ? '' : word.meaning,
    meaningTranslations: meaningJunk ? {} : withoutJunkEntries(word.meaningTranslations),
    detailedMeaning: detailedJunk ? '' : word.detailedMeaning,
    detailedMeaningTranslations: detailedJunk ? {} : withoutJunkEntries(word.detailedMeaningTranslations),
    translation: isMeaningFallback(word.translation) ? '' : word.translation,
    examples: word.examples.filter((example) => !isMeaningFallback(example)),
  }
}

export function normalizeWordIntelligence(rawWord: WordRecord): WordRecord {
  const word = scrubPlaceholderJunk(rawWord)
  const migrated = migrateMeaningFields({
    ...word,
    pronunciation: word.pronunciation.trim(),
    source: normalizeSource(word.source),
    meaning: word.meaning.trim() || 'Meaning not available yet.',
    meaningLanguage: word.meaningLanguage || 'English',
    meaningTranslations: word.meaningTranslations ?? {},
    translation: word.translation?.trim() ?? '',
    detailedMeaning: word.detailedMeaning?.trim() ?? '',
    detailedMeaningTranslations: word.detailedMeaningTranslations ?? {},
    otherMeanings: word.otherMeanings?.filter(Boolean) ?? [],
    otherMeaningTranslations: word.otherMeaningTranslations ?? {},
    examples: word.examples.filter(Boolean),
    synonyms: word.synonyms.filter(Boolean),
    tags: word.tags?.filter(Boolean) ?? [],
    origin: word.origin ?? 'web',
    intelligenceFetched: word.intelligenceFetched ?? false,
  })

  return migrated
}

function normalizeSource(source: string) {
  const value = source.trim()
  if (!value) return ''

  const lower = value.toLocaleLowerCase()
  if (lower === 'youtube' || lower.endsWith('youtube.com')) {
    return 'youtube.com'
  }

  const nonSiteSources = new Set(['article', 'podcast', 'document', 'extension', 'explorer', 'translator', 'manual', 'library'])
  return nonSiteSources.has(lower) ? '' : value
}
