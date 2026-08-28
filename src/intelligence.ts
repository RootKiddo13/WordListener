import { migrateMeaningFields } from './meaning'
import type { WordRecord } from './types'

export function normalizeWordIntelligence(word: WordRecord): WordRecord {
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
