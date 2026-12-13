import type { PresetPool } from '../presets'
import type { WordRecord } from '../types'
import { CEFR_LEVELS, resolveCefrLevel, type CefrLevel } from '../word-catalog'
import { filterQuizableWords } from './quiz-engine'

export function normalizeCefrLevels(levels?: CefrLevel[]): CefrLevel[] | null {
  if (!levels?.length || levels.length >= CEFR_LEVELS.length) return null
  return levels
}

export function matchesCefrFilter(word: WordRecord, cefrLevels: CefrLevel[] | null): boolean {
  if (!cefrLevels) return true
  const level = resolveCefrLevel(word.word, word.cefr)
  return level !== null && cefrLevels.includes(level as CefrLevel)
}

export function resolvePoolWords(
  pool: PresetPool,
  poolTag: string,
  orderedActiveWords: WordRecord[],
  queuedWords: WordRecord[],
  mistakeWords: WordRecord[],
): WordRecord[] {
  if (pool === 'catalog') return []
  if (pool === 'queued') return queuedWords
  if (pool === 'mistakes') return mistakeWords
  if (pool === 'favorites') return orderedActiveWords.filter((word) => word.favorite)
  if (pool === 'tag') return poolTag ? orderedActiveWords.filter((word) => (word.tags ?? []).includes(poolTag)) : []
  return orderedActiveWords
}

export function filterStudyPoolWords(
  poolWords: WordRecord[],
  cefrLevels: CefrLevel[] | null,
  getMeaning: (word: WordRecord) => string,
): WordRecord[] {
  const cefrFiltered = cefrLevels
    ? poolWords.filter((word) => matchesCefrFilter(word, cefrLevels))
    : poolWords
  return filterQuizableWords(cefrFiltered, getMeaning, (word) => word.word)
}
