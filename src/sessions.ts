import type { PresetPool } from './presets'
import type { CefrLevel } from './word-catalog'

export type SessionStatus = 'in-progress' | 'completed' | 'abandoned'
export type ExerciseType = 'meaning' | 'recall' | 'spelling' | 'listening'
export type StudyMode = 'Flashcards' | 'Classic Quiz' | 'Match Game' | 'Reverse Recall' | 'Spelling' | 'Listening'
export type ListeningKind = 'word' | 'paragraph'

export type QuestionResult = {
  wordId: string
  exercise: ExerciseType
  correct: boolean
  responseMs: number
  score: number
  answeredAt: string
}

export type StudySession = {
  id: string
  title: string
  type: StudyMode
  wordIds: string[]
  currentIndex: number
  results: QuestionResult[]
  status: SessionStatus
  createdAt: string
  updatedAt: string
  pool?: PresetPool
  poolTag?: string
  cefrLevels?: CefrLevel[]
  isDailyReview?: boolean
  listeningKind?: ListeningKind
  passageId?: string
  questionIds?: string[]
}

export const SESSIONS_STORAGE_KEY = 'wordlistener.study-sessions.v1'
export const MAX_ACTIVE_SESSIONS = 5

export function loadSessions(): StudySession[] {
  try {
    const stored = localStorage.getItem(SESSIONS_STORAGE_KEY)
    if (!stored) return []

    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed.filter(isStudySession) : []
  } catch {
    return []
  }
}

export function saveSessions(sessions: StudySession[]) {
  localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions))
}

export type CreateStudySessionOptions = {
  listeningKind?: ListeningKind
  passageId?: string
  questionIds?: string[]
}

export function createStudySession(
  wordIds: string[],
  title = 'Library Words',
  type: StudyMode = 'Flashcards',
  pool: PresetPool = 'all',
  poolTag?: string,
  cefrLevels?: CefrLevel[],
  isDailyReview = false,
  options?: CreateStudySessionOptions,
): StudySession {
  const now = new Date().toISOString()
  return {
    id: `session-${Date.now()}`,
    title,
    type,
    wordIds,
    currentIndex: 0,
    results: [],
    status: 'in-progress',
    createdAt: now,
    updatedAt: now,
    pool,
    ...(poolTag ? { poolTag } : {}),
    ...(cefrLevels?.length ? { cefrLevels } : {}),
    ...(isDailyReview ? { isDailyReview: true } : {}),
    ...(options?.listeningKind ? { listeningKind: options.listeningKind } : {}),
    ...(options?.passageId ? { passageId: options.passageId } : {}),
    ...(options?.questionIds?.length ? { questionIds: options.questionIds } : {}),
  }
}

export function isParagraphListening(session: StudySession) {
  return session.type === 'Listening' && session.listeningKind === 'paragraph'
}

export function answerQuestion(session: StudySession, correct: boolean, responseMs = 0, score = 0, exercise: ExerciseType = 'meaning'): StudySession {
  if (session.status !== 'in-progress') return session

  const currentWordId = session.wordIds[session.currentIndex]
  if (!currentWordId) return session

  const currentResult: QuestionResult = {
    wordId: currentWordId,
    exercise,
    correct,
    responseMs,
    score,
    answeredAt: new Date().toISOString(),
  }
  const currentIndex = session.currentIndex + 1

  return {
    ...session,
    currentIndex,
    results: [...session.results, currentResult],
    status: currentIndex >= session.wordIds.length ? 'completed' : 'in-progress',
    updatedAt: new Date().toISOString(),
  }
}

export function answerQuestions(
  session: StudySession,
  answers: Array<{ correct: boolean; responseMs?: number; score?: number; exercise?: ExerciseType }>,
): StudySession {
  return answers.reduce(
    (currentSession, answer) => answerQuestion(
      currentSession,
      answer.correct,
      answer.responseMs ?? 0,
      answer.score ?? 0,
      answer.exercise ?? 'meaning',
    ),
    session,
  )
}

export function sessionProgress(session: StudySession) {
  return {
    answered: session.results.length,
    total: session.wordIds.length,
    accuracy: session.results.length
      ? Math.round((session.results.filter((result) => result.correct).length / session.results.length) * 100)
      : 0,
  }
}

export function sessionSummary(session: StudySession) {
  const progress = sessionProgress(session)
  const correct = session.results.filter((result) => result.correct).length
  const incorrect = session.results.length - correct
  const durationMs = sessionStudyDurationMs(session)
  return {
    ...progress,
    correct,
    incorrect,
    durationMs,
  }
}

export type SessionStatusFilter = 'all' | SessionStatus

const SESSION_STATUS_ORDER: Record<SessionStatus, number> = {
  'in-progress': 0,
  abandoned: 1,
  completed: 2,
}

export function sessionStudyDurationMs(session: StudySession) {
  return session.results.reduce((total, result) => total + Math.max(result.responseMs, 0), 0)
}

export function formatStudyDuration(ms: number, locale = 'en-US') {
  const totalMinutes = Math.max(1, Math.round(ms / 60000))
  if (totalMinutes < 60) {
    return new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' }).format(totalMinutes)
  }

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  const hourLabel = new Intl.NumberFormat(locale, { style: 'unit', unit: 'hour', unitDisplay: 'narrow' }).format(hours)
  if (!minutes) return hourLabel

  const minuteLabel = new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' }).format(minutes)
  return `${hourLabel} ${minuteLabel}`
}

export function sortSessionsForDisplay(sessions: StudySession[]) {
  return [...sessions].sort((left, right) => {
    const statusDiff = SESSION_STATUS_ORDER[left.status] - SESSION_STATUS_ORDER[right.status]
    if (statusDiff !== 0) return statusDiff
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  })
}

export function filterSessionsByStatus(sessions: StudySession[], status: SessionStatusFilter) {
  if (status === 'all') return sessions
  return sessions.filter((session) => session.status === status)
}

export function pickDefaultSessionId(sessions: StudySession[]) {
  const sorted = sortSessionsForDisplay(sessions)
  return sorted[0]?.id ?? null
}

export function getLastSessionId(sessions: StudySession[]) {
  if (!sessions.length) return null

  return sessions.reduce((latest, session) => (
    new Date(session.updatedAt).getTime() > new Date(latest.updatedAt).getTime() ? session : latest
  )).id
}

function isStudySession(value: unknown): value is StudySession {
  if (!value || typeof value !== 'object') return false

  const session = value as Partial<StudySession>
  return (
    typeof session.id === 'string' &&
    typeof session.title === 'string' &&
    (session.type === 'Flashcards' || session.type === 'Classic Quiz' || session.type === 'Match Game' || session.type === 'Reverse Recall' || session.type === 'Spelling' || session.type === 'Listening') &&
    Array.isArray(session.wordIds) &&
    session.wordIds.every((id) => typeof id === 'string') &&
    typeof session.currentIndex === 'number' &&
    Array.isArray(session.results) &&
    (session.status === 'in-progress' || session.status === 'completed' || session.status === 'abandoned') &&
    typeof session.createdAt === 'string' &&
    typeof session.updatedAt === 'string'
  )
}
