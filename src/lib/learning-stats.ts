import type { AdaptiveWordScore } from '../learning-intelligence'
import type { LearningGoalsState } from './learning-goals'
import { countMaturityDistribution } from './word-maturity'
import type { StudyMode, StudySession } from '../sessions'
import type { WordRecord } from '../types'
import { CEFR_LEVELS, resolveCefrLevel } from '../word-catalog'

export type ActivityDay = {
  date: string
  answers: number
}

export type LearningDashboard = {
  weeklyAccuracy: number
  weeklyWordsStudied: number
  currentStreak: number
  dailyGoal: number
  wordsStudiedToday: number
  weakestMode: StudyMode | null
  weakestModeAccuracy: number | null
  cefrDistribution: Record<string, number>
  maturityDistribution: Record<'new' | 'learning' | 'reviewing' | 'mastered', number>
  activityLast7Days: ActivityDay[]
}

type BuildLearningDashboardInput = {
  sessions: StudySession[]
  words: WordRecord[]
  scores: Record<string, AdaptiveWordScore>
  goals: LearningGoalsState
  now?: Date
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

function isWithinLastDays(dateIso: string, now: Date, days: number) {
  const date = startOfDay(new Date(dateIso))
  const cutoff = startOfDay(now)
  cutoff.setDate(cutoff.getDate() - (days - 1))
  return date >= cutoff && date <= startOfDay(now)
}

function buildActivityLast7Days(sessions: StudySession[], now: Date): ActivityDay[] {
  const days: ActivityDay[] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = startOfDay(now)
    date.setDate(date.getDate() - offset)
    const key = dayKey(date)
    const answers = sessions
      .filter((session) => session.status === 'completed' && dayKey(new Date(session.updatedAt)) === key)
      .reduce((total, session) => total + session.results.length, 0)
    days.push({ date: key, answers })
  }
  return days
}

function buildWeakestMode(sessions: StudySession[], now: Date) {
  const totals = new Map<StudyMode, { correct: number; total: number }>()

  for (const session of sessions) {
    if (session.status !== 'completed') continue
    if (!isWithinLastDays(session.updatedAt, now, 7)) continue

    const bucket = totals.get(session.type) ?? { correct: 0, total: 0 }
    for (const result of session.results) {
      bucket.total += 1
      if (result.correct) bucket.correct += 1
    }
    totals.set(session.type, bucket)
  }

  let weakestMode: StudyMode | null = null
  let weakestModeAccuracy: number | null = null

  for (const [mode, bucket] of totals.entries()) {
    if (bucket.total < 3) continue
    const accuracy = Math.round((bucket.correct / bucket.total) * 100)
    if (weakestModeAccuracy === null || accuracy < weakestModeAccuracy) {
      weakestMode = mode
      weakestModeAccuracy = accuracy
    }
  }

  return { weakestMode, weakestModeAccuracy }
}

function buildCefrDistribution(words: WordRecord[]) {
  const distribution = Object.fromEntries(CEFR_LEVELS.map((level) => [level, 0])) as Record<string, number>
  let unknown = 0

  for (const word of words) {
    const level = resolveCefrLevel(word.word, word.cefr)
    if (level && level in distribution) distribution[level] += 1
    else unknown += 1
  }

  if (unknown > 0) distribution.Unknown = unknown
  return distribution
}

export function buildLearningDashboard({
  sessions,
  words,
  scores,
  goals,
  now = new Date(),
}: BuildLearningDashboardInput): LearningDashboard {
  const completedRecent = sessions.filter(
    (session) => session.status === 'completed' && isWithinLastDays(session.updatedAt, now, 7),
  )

  const recentResults = completedRecent.flatMap((session) => session.results)
  const weeklyWordsStudied = recentResults.length
  const weeklyAccuracy = weeklyWordsStudied
    ? Math.round((recentResults.filter((result) => result.correct).length / weeklyWordsStudied) * 100)
    : 0

  const activeWordIds = words.filter((word) => !word.archived && !word.ephemeral).map((word) => word.id)
  const { weakestMode, weakestModeAccuracy } = buildWeakestMode(sessions, now)

  return {
    weeklyAccuracy,
    weeklyWordsStudied,
    currentStreak: goals.streak,
    dailyGoal: goals.dailyGoal,
    wordsStudiedToday: goals.wordsStudiedToday,
    weakestMode,
    weakestModeAccuracy,
    cefrDistribution: buildCefrDistribution(words.filter((word) => !word.archived && !word.ephemeral)),
    maturityDistribution: countMaturityDistribution(activeWordIds, scores),
    activityLast7Days: buildActivityLast7Days(sessions, now),
  }
}
