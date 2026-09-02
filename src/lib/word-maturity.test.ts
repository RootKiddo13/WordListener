import { describe, expect, it } from 'vitest'
import { countMaturityDistribution, resolveWordMaturity } from './word-maturity'
import type { AdaptiveWordScore } from '../learning-intelligence'

function score(overrides: Partial<AdaptiveWordScore>): AdaptiveWordScore {
  return {
    wordId: 'w1',
    adaptiveReviewScore: 50,
    exerciseScores: {},
    attempts: 1,
    ...overrides,
  }
}

describe('resolveWordMaturity', () => {
  it('returns new when score is missing or has no attempts', () => {
    expect(resolveWordMaturity(undefined)).toBe('new')
    expect(resolveWordMaturity(score({ attempts: 0 }))).toBe('new')
  })

  it('returns learning for early practice', () => {
    expect(resolveWordMaturity(score({ attempts: 2, adaptiveReviewScore: 55, intervalDays: 1 }))).toBe('learning')
    expect(resolveWordMaturity(score({ attempts: 3, adaptiveReviewScore: 75, intervalDays: 2 }))).toBe('learning')
  })

  it('returns reviewing for stable but not mastered words', () => {
    expect(resolveWordMaturity(score({ attempts: 4, adaptiveReviewScore: 78, intervalDays: 7 }))).toBe('reviewing')
  })

  it('returns mastered for high score and long interval', () => {
    expect(resolveWordMaturity(score({ attempts: 8, adaptiveReviewScore: 90, intervalDays: 30 }))).toBe('mastered')
  })
})

describe('countMaturityDistribution', () => {
  it('counts maturity levels across word ids', () => {
    const scores = {
      a: score({ wordId: 'a', attempts: 0 }),
      b: score({ wordId: 'b', attempts: 2, adaptiveReviewScore: 60, intervalDays: 1 }),
      c: score({ wordId: 'c', attempts: 5, adaptiveReviewScore: 80, intervalDays: 10 }),
      d: score({ wordId: 'd', attempts: 10, adaptiveReviewScore: 92, intervalDays: 30 }),
    }

    expect(countMaturityDistribution(['a', 'b', 'c', 'd'], scores)).toEqual({
      new: 1,
      learning: 1,
      reviewing: 1,
      mastered: 1,
    })
  })
})
