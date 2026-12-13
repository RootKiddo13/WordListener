export const LEARNING_GOALS_STORAGE_KEY = 'wordlistener.learning-goals.v1'

export type LearningGoalsState = {
  dailyGoal: number
  todayDate: string
  wordsStudiedToday: number
  streak: number
  lastStudyDate: string | null
}

export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10)
}

export function defaultLearningGoals(dailyGoal = 10): LearningGoalsState {
  const today = todayKey()
  return {
    dailyGoal,
    todayDate: today,
    wordsStudiedToday: 0,
    streak: 0,
    lastStudyDate: null,
  }
}

export function loadLearningGoals(dailyGoal = 10): LearningGoalsState {
  try {
    const stored = localStorage.getItem(LEARNING_GOALS_STORAGE_KEY)
    if (!stored) return defaultLearningGoals(dailyGoal)

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object') return defaultLearningGoals(dailyGoal)

    const candidate = parsed as Partial<LearningGoalsState>
    const today = todayKey()
    const base: LearningGoalsState = {
      dailyGoal: typeof candidate.dailyGoal === 'number' && candidate.dailyGoal > 0
        ? candidate.dailyGoal
        : dailyGoal,
      todayDate: typeof candidate.todayDate === 'string' ? candidate.todayDate : today,
      wordsStudiedToday: typeof candidate.wordsStudiedToday === 'number' ? candidate.wordsStudiedToday : 0,
      streak: typeof candidate.streak === 'number' ? candidate.streak : 0,
      lastStudyDate: typeof candidate.lastStudyDate === 'string' ? candidate.lastStudyDate : null,
    }

    if (base.todayDate !== today) {
      return rollLearningGoalsToToday(base, today)
    }
    return base
  } catch {
    return defaultLearningGoals(dailyGoal)
  }
}

export function saveLearningGoals(state: LearningGoalsState) {
  localStorage.setItem(LEARNING_GOALS_STORAGE_KEY, JSON.stringify(state))
}

function rollLearningGoalsToToday(state: LearningGoalsState, today: string): LearningGoalsState {
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayKey = todayKey(yesterday)
  const metGoalYesterday = state.todayDate === yesterdayKey && state.wordsStudiedToday >= state.dailyGoal
  const streakBroken = state.lastStudyDate !== yesterdayKey && state.lastStudyDate !== today

  return {
    ...state,
    todayDate: today,
    wordsStudiedToday: 0,
    streak: metGoalYesterday ? state.streak + 1 : streakBroken ? 0 : state.streak,
  }
}

export function recordWordsStudied(
  state: LearningGoalsState,
  count: number,
  dailyGoal = state.dailyGoal,
): LearningGoalsState {
  if (count <= 0) return state

  const today = todayKey()
  let next = state.todayDate === today ? state : rollLearningGoalsToToday({ ...state, dailyGoal }, today)
  next = {
    ...next,
    dailyGoal,
    wordsStudiedToday: next.wordsStudiedToday + count,
    lastStudyDate: today,
  }

  if (next.wordsStudiedToday >= next.dailyGoal && state.wordsStudiedToday < next.dailyGoal && state.todayDate === today) {
    next = { ...next, streak: Math.max(next.streak, 1) }
  }

  if (next.wordsStudiedToday >= next.dailyGoal && next.todayDate === today && next.lastStudyDate === today) {
    const metToday = state.wordsStudiedToday >= state.dailyGoal
    if (!metToday && next.streak === 0) next = { ...next, streak: 1 }
  }

  return next
}

export function syncDailyGoal(state: LearningGoalsState, dailyGoal: number): LearningGoalsState {
  return { ...state, dailyGoal: dailyGoal > 0 ? dailyGoal : state.dailyGoal }
}
