import type { WordRecord } from '../types'
import { watchSessionIdForWord } from './watch-sessions'

export const DISMISSED_WATCH_SESSIONS_KEY = 'wordlistener.watch.dismissed.v1'

export function normalizeDismissedWatchSessions(ids: unknown): string[] {
  if (!Array.isArray(ids)) return []
  return [...new Set(
    ids
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .map((value) => value.trim()),
  )]
}

export function loadDismissedWatchSessions(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_WATCH_SESSIONS_KEY)
    if (!raw) return []
    return normalizeDismissedWatchSessions(JSON.parse(raw))
  } catch {
    return []
  }
}

export function saveDismissedWatchSessions(ids: string[]) {
  localStorage.setItem(DISMISSED_WATCH_SESSIONS_KEY, JSON.stringify([...new Set(ids)]))
}

export function dismissWatchSession(ids: string[], sessionId: string): string[] {
  const trimmed = sessionId.trim()
  if (!trimmed || ids.includes(trimmed)) return ids
  return [...ids, trimmed]
}

export function dismissWatchSessions(ids: string[], sessionIds: string[]): string[] {
  return sessionIds.reduce((acc, sessionId) => dismissWatchSession(acc, sessionId), ids)
}

export function restoreDismissedWatchSessions(ids: string[], sessionIds: string[]): string[] {
  if (!sessionIds.length) return ids
  const restore = new Set(sessionIds.map((id) => id.trim()).filter(Boolean))
  return ids.filter((id) => !restore.has(id))
}

export function watchSessionIdsAddedBetween(
  leftWords: readonly WordRecord[],
  rightWords: readonly WordRecord[],
): string[] {
  const leftIds = new Set(leftWords.map((word) => word.id))
  const rightIds = new Set(rightWords.map((word) => word.id))
  const sessionIds: string[] = []

  for (const word of rightWords) {
    if (leftIds.has(word.id) || word.archived) continue
    const sessionId = watchSessionIdForWord(word)
    if (sessionId) sessionIds.push(sessionId)
  }

  for (const word of leftWords) {
    if (rightIds.has(word.id) || word.archived) continue
    const sessionId = watchSessionIdForWord(word)
    if (sessionId) sessionIds.push(sessionId)
  }

  return sessionIds
}

export function mergeDismissedWatchSessions(
  localIds: readonly string[],
  remoteIds: unknown,
  restoreSessionIds: readonly string[] = [],
): string[] {
  const union = dismissWatchSessions(
    normalizeDismissedWatchSessions(localIds),
    normalizeDismissedWatchSessions(remoteIds),
  )
  return restoreDismissedWatchSessions(union, [...restoreSessionIds])
}
