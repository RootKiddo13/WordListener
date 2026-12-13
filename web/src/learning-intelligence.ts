export type ExerciseType = 'meaning' | 'recall' | 'spelling' | 'listening'

export type SrsRating = 'again' | 'hard' | 'good' | 'easy'

export type AdaptiveWordScore = {
  wordId: string
  adaptiveReviewScore: number
  exerciseScores: Partial<Record<ExerciseType, number>>
  attempts: number
  lastAnsweredAt?: string
  nextReviewAt?: string
  intervalDays?: number
  easeFactor?: number
}

export const LEARNING_SCORES_STORAGE_KEY = 'wordlistener.learning-scores.v1'
export const SRS_PAUSED_STORAGE_KEY = 'wordlistener.srs-paused.v1'

export function loadAdaptiveScores(): Record<string, AdaptiveWordScore> {
  try {
    const stored = localStorage.getItem(LEARNING_SCORES_STORAGE_KEY)
    if (!stored) return {}

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object') return {}

    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => isAdaptiveWordScore(value)),
    )
  } catch {
    return {}
  }
}

export function saveAdaptiveScores(scores: Record<string, AdaptiveWordScore>) {
  localStorage.setItem(LEARNING_SCORES_STORAGE_KEY, JSON.stringify(scores))
}

export function loadReviewsPaused() {
  return localStorage.getItem(SRS_PAUSED_STORAGE_KEY) === 'true'
}

export function saveReviewsPaused(paused: boolean) {
  localStorage.setItem(SRS_PAUSED_STORAGE_KEY, String(paused))
}

export function calculateExerciseScore(
  correct: boolean,
  responseMs: number,
  previousScore = 50,
  lastAnsweredAt?: string,
) {
  const isRapidRetry = Boolean(lastAnsweredAt) && Date.now() - new Date(lastAnsweredAt as string).getTime() < 10_000
  if (isRapidRetry) return previousScore

  const responseSeconds = Math.max(responseMs, 0) / 1000
  const speedFactor = responseSeconds < 1
    ? 0.65
    : responseSeconds <= 8
      ? 1
      : Math.max(0.5, 1 - (responseSeconds - 8) / 30)
  const rawScore = correct ? 70 + (30 * speedFactor) : 20 * speedFactor
  return Math.round(rawScore)
}

export function recordLearningResult(
  scores: Record<string, AdaptiveWordScore>,
  input: {
    wordId: string
    exercise: ExerciseType
    correct: boolean
    responseMs: number
    answeredAt?: string
  },
) {
  const previous = scores[input.wordId] ?? {
    wordId: input.wordId,
    adaptiveReviewScore: 50,
    exerciseScores: {},
    attempts: 0,
  }
  const previousExerciseScore = previous.exerciseScores[input.exercise] ?? 50
  const exerciseScore = calculateExerciseScore(
    input.correct,
    input.responseMs,
    previousExerciseScore,
    previous.lastAnsweredAt,
  )
  const answeredAt = input.answeredAt ?? new Date().toISOString()
  const rapidRetry = Boolean(previous.lastAnsweredAt) && Date.parse(answeredAt) - Date.parse(previous.lastAnsweredAt as string) < 10_000
  const previousInterval = previous.intervalDays ?? 0
  const intervalDays = rapidRetry
    ? previousInterval
    : input.correct
      ? Math.min(60, Math.max(1, previousInterval ? previousInterval * 2 : 1))
      : Math.max(1, Math.round(previousInterval * 0.5) || 1)
  const nextReviewAt = new Date(Date.parse(answeredAt) + intervalDays * 24 * 60 * 60 * 1000).toISOString()
  const nextScore: AdaptiveWordScore = {
    ...previous,
    exerciseScores: { ...previous.exerciseScores, [input.exercise]: exerciseScore },
    adaptiveReviewScore: Math.round((previous.adaptiveReviewScore * 0.7) + (exerciseScore * 0.3)),
    attempts: previous.attempts + 1,
    lastAnsweredAt: answeredAt,
    intervalDays,
    nextReviewAt,
  }

  return { score: exerciseScore, scores: { ...scores, [input.wordId]: nextScore } }
}

const SRS_INTERVALS: Record<SrsRating, number> = {
  again: 0,
  hard: 1,
  good: 3,
  easy: 7,
}

const SRS_EASE_DELTA: Record<SrsRating, number> = {
  again: -0.2,
  hard: -0.05,
  good: 0,
  easy: 0.15,
}

export function recordSrsRating(
  scores: Record<string, AdaptiveWordScore>,
  input: {
    wordId: string
    rating: SrsRating
    exercise?: ExerciseType
    responseMs?: number
    answeredAt?: string
  },
) {
  const exercise = input.exercise ?? 'meaning'
  const correct = input.rating !== 'again'
  const responseMs = input.responseMs ?? 0
  const answeredAt = input.answeredAt ?? new Date().toISOString()
  const previous = scores[input.wordId] ?? {
    wordId: input.wordId,
    adaptiveReviewScore: 50,
    exerciseScores: {},
    attempts: 0,
    easeFactor: 2.5,
  }
  const previousExerciseScore = previous.exerciseScores[exercise] ?? 50
  const exerciseScore = calculateExerciseScore(correct, responseMs, previousExerciseScore, previous.lastAnsweredAt)
  const previousEase = previous.easeFactor ?? 2.5
  const easeFactor = Math.min(3, Math.max(1.3, previousEase + SRS_EASE_DELTA[input.rating]))
  const baseInterval = SRS_INTERVALS[input.rating]
  const intervalDays = input.rating === 'again'
    ? 0
    : Math.min(90, Math.max(1, Math.round((previous.intervalDays || 1) * easeFactor * (baseInterval / 3))))
  const nextReviewAt = new Date(
    Date.parse(answeredAt) + Math.max(intervalDays, input.rating === 'again' ? 0 : 1) * 24 * 60 * 60 * 1000,
  ).toISOString()
  const nextScore: AdaptiveWordScore = {
    ...previous,
    exerciseScores: { ...previous.exerciseScores, [exercise]: exerciseScore },
    adaptiveReviewScore: Math.round((previous.adaptiveReviewScore * 0.7) + (exerciseScore * 0.3)),
    attempts: previous.attempts + 1,
    lastAnsweredAt: answeredAt,
    intervalDays,
    easeFactor,
    nextReviewAt: input.rating === 'again'
      ? answeredAt
      : nextReviewAt,
  }

  return { score: exerciseScore, scores: { ...scores, [input.wordId]: nextScore }, correct }
}

export function clearExerciseWeaknesses(
  scores: Record<string, AdaptiveWordScore>,
  items: Array<{ wordId: string; exercise: ExerciseType }>,
): Record<string, AdaptiveWordScore> {
  if (!items.length) return scores

  const nextScores = { ...scores }
  for (const item of items) {
    const previous = nextScores[item.wordId]
    if (!previous) continue

    nextScores[item.wordId] = {
      ...previous,
      exerciseScores: { ...previous.exerciseScores, [item.exercise]: 100 },
    }
  }

  return nextScores
}

function isAdaptiveWordScore(value: unknown): value is AdaptiveWordScore {
  if (!value || typeof value !== 'object') return false
  const score = value as Partial<AdaptiveWordScore>
  return (
    typeof score.wordId === 'string' &&
    typeof score.adaptiveReviewScore === 'number' &&
    typeof score.attempts === 'number' &&
    Boolean(score.exerciseScores && typeof score.exerciseScores === 'object')
  )
}
