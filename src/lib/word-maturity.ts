import type { AdaptiveWordScore } from '../learning-intelligence'

export type WordMaturity = 'new' | 'learning' | 'reviewing' | 'mastered'

export function resolveWordMaturity(score?: AdaptiveWordScore): WordMaturity {
  if (!score || score.attempts === 0) return 'new'

  const intervalDays = score.intervalDays ?? 0
  const reviewScore = score.adaptiveReviewScore

  if (reviewScore >= 85 && intervalDays >= 21) return 'mastered'
  if (reviewScore >= 70 && intervalDays >= 3) return 'reviewing'
  return 'learning'
}

export function countMaturityDistribution(
  wordIds: string[],
  scores: Record<string, AdaptiveWordScore>,
): Record<WordMaturity, number> {
  const distribution: Record<WordMaturity, number> = {
    new: 0,
    learning: 0,
    reviewing: 0,
    mastered: 0,
  }

  for (const wordId of wordIds) {
    const maturity = resolveWordMaturity(scores[wordId])
    distribution[maturity] += 1
  }

  return distribution
}
