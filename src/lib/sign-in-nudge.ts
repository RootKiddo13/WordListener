export const SIGN_IN_NUDGE_WORD_THRESHOLD = 5
export const SIGN_IN_NUDGE_EXTENSION_THRESHOLD = 3
export const SIGN_IN_NUDGE_WEEKLY_MS = 7 * 24 * 60 * 60 * 1000

export type SignInNudgeKind = 'words' | 'study' | 'extension' | 'weekly'

const DISMISS_PREFIX = 'wl_signin_nudge_dismissed_'
const STUDY_PENDING_KEY = 'wl_signin_nudge_study_pending'
const GUEST_START_KEY = 'wl_guest_started_at'

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export function isNudgeDismissed(kind: SignInNudgeKind): boolean {
  return storageGet(`${DISMISS_PREFIX}${kind}`) === '1'
}

export function dismissNudge(kind: SignInNudgeKind) {
  storageSet(`${DISMISS_PREFIX}${kind}`, '1')
  if (kind === 'study') {
    storageSet(STUDY_PENDING_KEY, '0')
  }
}

export function markStudyNudgePending() {
  if (isNudgeDismissed('study')) return
  storageSet(STUDY_PENDING_KEY, '1')
}

export function isStudyNudgePending(): boolean {
  return storageGet(STUDY_PENDING_KEY) === '1' && !isNudgeDismissed('study')
}

export function recordGuestStartIfNeeded() {
  if (storageGet(GUEST_START_KEY)) return
  storageSet(GUEST_START_KEY, String(Date.now()))
}

export function shouldShowWeeklyNudge(activeWordCount: number): boolean {
  if (activeWordCount <= 0 || isNudgeDismissed('weekly')) return false
  const startedAt = storageGet(GUEST_START_KEY)
  if (!startedAt) return false
  const elapsed = Date.now() - Number(startedAt)
  return Number.isFinite(elapsed) && elapsed >= SIGN_IN_NUDGE_WEEKLY_MS
}

export type ActiveNudge = {
  kind: SignInNudgeKind
  count?: number
}

export function resolveActiveNudge(options: {
  activeWordCount: number
  extensionWordCount: number
}): ActiveNudge | null {
  if (isStudyNudgePending()) {
    return { kind: 'study' }
  }

  if (
    options.activeWordCount >= SIGN_IN_NUDGE_WORD_THRESHOLD
    && !isNudgeDismissed('words')
  ) {
    return { kind: 'words', count: options.activeWordCount }
  }

  if (
    options.extensionWordCount >= SIGN_IN_NUDGE_EXTENSION_THRESHOLD
    && !isNudgeDismissed('extension')
  ) {
    return { kind: 'extension', count: options.extensionWordCount }
  }

  if (shouldShowWeeklyNudge(options.activeWordCount)) {
    return { kind: 'weekly', count: options.activeWordCount }
  }

  return null
}
