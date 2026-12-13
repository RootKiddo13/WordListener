import { describe, expect, it } from 'vitest'
import {
  answerQuestion,
  createStudySession,
  filterSessionsByStatus,
  formatStudyDuration,
  getLastSessionId,
  isParagraphListening,
  sessionProgress,
  sessionStudyDurationMs,
  sortSessionsForDisplay,
  type StudySession,
} from './sessions'

function makeSession(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 'session-1',
    title: 'Library Words',
    type: 'Flashcards',
    wordIds: ['w1', 'w2'],
    currentIndex: 0,
    results: [],
    status: 'in-progress',
    createdAt: '2026-08-29T10:00:00.000Z',
    updatedAt: '2026-08-29T10:00:00.000Z',
    ...overrides,
  }
}

describe('session display helpers', () => {
  it('sums response durations', () => {
    const session = makeSession({
      results: [
        { wordId: 'w1', exercise: 'meaning', correct: true, responseMs: 1200, score: 1, answeredAt: '' },
        { wordId: 'w2', exercise: 'meaning', correct: false, responseMs: 800, score: 0, answeredAt: '' },
      ],
    })

    expect(sessionStudyDurationMs(session)).toBe(2000)
  })

  it('formats short durations in minutes', () => {
    expect(formatStudyDuration(4 * 60 * 1000, 'en-US')).toMatch(/4/)
  })

  it('sorts in-progress sessions before completed ones', () => {
    const completed = makeSession({ id: 'completed', status: 'completed', updatedAt: '2026-08-30T10:00:00.000Z' })
    const inProgress = makeSession({ id: 'active', status: 'in-progress', updatedAt: '2026-08-28T10:00:00.000Z' })

    expect(sortSessionsForDisplay([completed, inProgress]).map((session) => session.id)).toEqual(['active', 'completed'])
  })

  it('filters sessions by status', () => {
    const sessions = [
      makeSession({ id: 'a', status: 'completed' }),
      makeSession({ id: 'b', status: 'in-progress' }),
    ]

    expect(filterSessionsByStatus(sessions, 'completed').map((session) => session.id)).toEqual(['a'])
    expect(filterSessionsByStatus(sessions, 'all')).toHaveLength(2)
  })

  it('finds the most recently updated session', () => {
    const sessions = [
      makeSession({ id: 'older', updatedAt: '2026-08-28T10:00:00.000Z' }),
      makeSession({ id: 'latest', updatedAt: '2026-08-30T10:00:00.000Z' }),
    ]

    expect(getLastSessionId(sessions)).toBe('latest')
  })
})

describe('paragraph listening sessions', () => {
  it('stores listening metadata and completes after four answers without extra fields breaking progress', () => {
    const questionIds = ['p1:q1', 'p1:q2', 'p1:q3', 'p1:q4']
    const session = createStudySession(
      questionIds,
      'The Roof Garden',
      'Listening',
      'all',
      undefined,
      ['B2'],
      false,
      { listeningKind: 'paragraph', passageId: 'b2-urban-farm', questionIds },
    )

    expect(isParagraphListening(session)).toBe(true)
    expect(session.passageId).toBe('b2-urban-farm')

    const finished = questionIds.reduce((current) => answerQuestion(current, true, 400, 1, 'listening'), session)
    expect(finished.status).toBe('completed')
    expect(sessionProgress(finished)).toMatchObject({ answered: 4, total: 4, accuracy: 100 })
    expect(finished.results.every((result) => result.wordId.startsWith('p1:'))).toBe(true)
  })
})
