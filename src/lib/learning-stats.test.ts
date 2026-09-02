import { describe, expect, it } from 'vitest'
import { buildLearningDashboard } from './learning-stats'
import type { StudySession } from '../sessions'

const now = new Date('2026-08-31T12:00:00.000Z')

function session(overrides: Partial<StudySession>): StudySession {
  return {
    id: 'session-1',
    title: 'Test',
    type: 'Flashcards',
    wordIds: ['w1'],
    currentIndex: 1,
    results: [{ wordId: 'w1', exercise: 'meaning', correct: true, responseMs: 1000, score: 80, answeredAt: now.toISOString() }],
    status: 'completed',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...overrides,
  }
}

describe('buildLearningDashboard', () => {
  it('returns empty-state metrics when there is no data', () => {
    const dashboard = buildLearningDashboard({
      sessions: [],
      words: [],
      scores: {},
      goals: {
        dailyGoal: 10,
        todayDate: '2026-08-31',
        wordsStudiedToday: 0,
        streak: 0,
        lastStudyDate: null,
      },
      now,
    })

    expect(dashboard.weeklyAccuracy).toBe(0)
    expect(dashboard.weeklyWordsStudied).toBe(0)
    expect(dashboard.weakestMode).toBeNull()
    expect(dashboard.activityLast7Days).toHaveLength(7)
  })

  it('computes weekly accuracy and weakest mode', () => {
    const dashboard = buildLearningDashboard({
      sessions: [
        session({
          id: 's1',
          type: 'Flashcards',
          results: [
            { wordId: 'w1', exercise: 'meaning', correct: true, responseMs: 1000, score: 80, answeredAt: now.toISOString() },
            { wordId: 'w2', exercise: 'meaning', correct: false, responseMs: 1000, score: 20, answeredAt: now.toISOString() },
            { wordId: 'w3', exercise: 'meaning', correct: false, responseMs: 1000, score: 20, answeredAt: now.toISOString() },
          ],
        }),
        session({
          id: 's2',
          type: 'Spelling',
          results: [
            { wordId: 'w1', exercise: 'spelling', correct: true, responseMs: 1000, score: 90, answeredAt: now.toISOString() },
            { wordId: 'w2', exercise: 'spelling', correct: true, responseMs: 1000, score: 90, answeredAt: now.toISOString() },
            { wordId: 'w3', exercise: 'spelling', correct: true, responseMs: 1000, score: 90, answeredAt: now.toISOString() },
          ],
        }),
      ],
      words: [{ id: 'w1', word: 'alpha', archived: false } as never],
      scores: {},
      goals: {
        dailyGoal: 10,
        todayDate: '2026-08-31',
        wordsStudiedToday: 4,
        streak: 3,
        lastStudyDate: '2026-08-31',
      },
      now,
    })

    expect(dashboard.weeklyAccuracy).toBe(67)
    expect(dashboard.weeklyWordsStudied).toBe(6)
    expect(dashboard.weakestMode).toBe('Flashcards')
    expect(dashboard.weakestModeAccuracy).toBe(33)
    expect(dashboard.currentStreak).toBe(3)
    expect(dashboard.wordsStudiedToday).toBe(4)
  })
})
