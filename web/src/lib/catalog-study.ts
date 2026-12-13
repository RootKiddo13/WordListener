import { createWordRecord } from '../library'
import { formatMeaningText } from '../meaning'
import { translateText } from '../translator'
import type { WordRecord } from '../types'
import {
  pickCatalogStudyBatch,
  resolveCefrLevel,
  type CatalogEntry,
  type CefrLevel,
} from '../word-catalog'
import { filterQuizableWords } from './quiz-engine'

export async function resolveCatalogMeanings(
  entries: CatalogEntry[],
  targetLanguage: string,
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const meanings: Record<string, string> = {}

  await Promise.all(entries.map(async (entry) => {
    const key = entry.word.toLocaleLowerCase()
    if (entry.meaning) {
      if (targetLanguage === 'English') {
        meanings[key] = formatMeaningText(entry.meaning, targetLanguage)
        return
      }
      try {
        meanings[key] = formatMeaningText(await translateText({
          text: entry.meaning,
          sourceLanguage: 'English',
          targetLanguage,
          signal,
        }), targetLanguage)
      } catch {
        meanings[key] = formatMeaningText(entry.meaning, targetLanguage)
      }
      return
    }
    if (targetLanguage === 'English') {
      meanings[key] = ''
      return
    }
    try {
      meanings[key] = formatMeaningText(await translateText({
        text: entry.word,
        sourceLanguage: 'English',
        targetLanguage,
        signal,
      }), targetLanguage)
    } catch {
      meanings[key] = formatMeaningText(entry.word, targetLanguage)
    }
  }))

  return meanings
}

export function buildCatalogStudyWords(
  entries: CatalogEntry[],
  meanings: Record<string, string>,
  existingWords: WordRecord[],
  targetLanguage: string,
): WordRecord[] {
  const existingByKey = new Map(
    existingWords.map((word) => [word.word.toLocaleLowerCase(), word]),
  )

  return entries.map((entry, index) => {
    const key = entry.word.toLocaleLowerCase()
    const existing = existingByKey.get(key)
    if (existing && !existing.ephemeral) return existing

    const localizedMeaning = meanings[key] ?? formatMeaningText(entry.meaning ?? '', targetLanguage)
    const englishMeaning = entry.meaning?.trim()
      ? formatMeaningText(entry.meaning, 'English')
      : localizedMeaning || entry.word
    const resolvedCefr = resolveCefrLevel(entry.word, entry.cefrLevel)
    const record = createWordRecord({
      word: entry.word,
      meaning: englishMeaning,
      source: 'Catalog Study',
      cefr: resolvedCefr as WordRecord['cefr'] | undefined,
    })
    record.meaningLanguage = 'English'
    if (targetLanguage !== 'English' && localizedMeaning) {
      record.translation = localizedMeaning
      record.meaningTranslations = {
        ...record.meaningTranslations,
        [targetLanguage]: localizedMeaning,
      }
    }
    record.ephemeral = true
    record.id = `catalog-study-${key}-${index}-${Date.now()}`
    if (entry.phonetic) record.pronunciation = entry.phonetic
    return record
  })
}

export async function prepareCatalogStudyPool(
  levels: CefrLevel[],
  count: number,
  existingWords: WordRecord[],
  targetLanguage: string,
  getMeaning: (word: WordRecord) => string,
): Promise<WordRecord[]> {
  const minimum = Math.max(count, 4)
  let batch = await pickCatalogStudyBatch(levels, Math.max(minimum * 2, minimum + 8))

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const meanings = await resolveCatalogMeanings(batch, targetLanguage)
    const built = buildCatalogStudyWords(batch, meanings, existingWords, targetLanguage)
    const quizable = filterQuizableWords(built, getMeaning, (word) => word.word)
    if (quizable.length >= Math.min(minimum, 4)) {
      return quizable.slice(0, count)
    }
    batch = await pickCatalogStudyBatch(levels, Math.max(minimum * 3, minimum + 12), Date.now() + attempt + 1)
  }

  return []
}
