import { describe, expect, it } from 'vitest'
import { loadLearningGoals, recordWordsStudied, todayKey } from './learning-goals'

describe('learning-goals', () => {
  it('tracks words studied today', () => {
    const initial = loadLearningGoals(10)
    const next = recordWordsStudied(initial, 3, 10)
    expect(next.wordsStudiedToday).toBe(3)
    expect(next.todayDate).toBe(todayKey())
  })

  it('increments streak after meeting daily goal', () => {
    const initial = {
      dailyGoal: 2,
      todayDate: todayKey(),
      wordsStudiedToday: 1,
      streak: 0,
      lastStudyDate: null,
    }
    const next = recordWordsStudied(initial, 1, 2)
    expect(next.wordsStudiedToday).toBe(2)
    expect(next.streak).toBeGreaterThanOrEqual(1)
  })
})
