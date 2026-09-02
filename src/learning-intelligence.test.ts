import { describe, expect, it } from 'vitest'
import { recordSrsRating } from './learning-intelligence'

describe('recordSrsRating', () => {
  it('marks again as incorrect and increases interval for easy', () => {
    const again = recordSrsRating({}, { wordId: 'w1', rating: 'again', responseMs: 1000 })
    const easy = recordSrsRating(again.scores, { wordId: 'w1', rating: 'easy', responseMs: 1000 })

    expect(again.correct).toBe(false)
    expect(easy.correct).toBe(true)
    expect((easy.scores.w1?.intervalDays ?? 0)).toBeGreaterThan(0)
    expect((easy.scores.w1?.easeFactor ?? 0)).toBeGreaterThan(again.scores.w1?.easeFactor ?? 0)
  })
})
