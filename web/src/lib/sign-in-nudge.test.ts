import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  dismissNudge,
  isNudgeDismissed,
  isStudyNudgePending,
  markStudyNudgePending,
  recordGuestStartIfNeeded,
  resolveActiveNudge,
  shouldShowWeeklyNudge,
  SIGN_IN_NUDGE_EXTENSION_THRESHOLD,
  SIGN_IN_NUDGE_WEEKLY_MS,
  SIGN_IN_NUDGE_WORD_THRESHOLD,
} from './sign-in-nudge'

function createStorage() {
  const store = new Map<string, string>()
  return {
    getItem(key: string) {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('sign-in-nudge', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage())
  })

  it('shows words nudge at threshold', () => {
    const nudge = resolveActiveNudge({
      activeWordCount: SIGN_IN_NUDGE_WORD_THRESHOLD,
      extensionWordCount: 0,
    })
    expect(nudge?.kind).toBe('words')
    expect(nudge?.count).toBe(SIGN_IN_NUDGE_WORD_THRESHOLD)
  })

  it('hides words nudge below threshold', () => {
    expect(resolveActiveNudge({
      activeWordCount: SIGN_IN_NUDGE_WORD_THRESHOLD - 1,
      extensionWordCount: 0,
    })).toBeNull()
  })

  it('dismisses nudge kinds', () => {
    dismissNudge('words')
    expect(isNudgeDismissed('words')).toBe(true)
    expect(resolveActiveNudge({
      activeWordCount: 10,
      extensionWordCount: 0,
    })).toBeNull()
  })

  it('prioritizes study nudge', () => {
    markStudyNudgePending()
    const nudge = resolveActiveNudge({
      activeWordCount: 10,
      extensionWordCount: 5,
    })
    expect(nudge?.kind).toBe('study')
  })

  it('shows extension nudge after threshold', () => {
    dismissNudge('words')
    const nudge = resolveActiveNudge({
      activeWordCount: 0,
      extensionWordCount: SIGN_IN_NUDGE_EXTENSION_THRESHOLD,
    })
    expect(nudge?.kind).toBe('extension')
  })

  it('shows weekly nudge after seven days', () => {
    dismissNudge('words')
    recordGuestStartIfNeeded()
    localStorage.setItem('wl_guest_started_at', String(Date.now() - SIGN_IN_NUDGE_WEEKLY_MS - 1))
    expect(shouldShowWeeklyNudge(2)).toBe(true)
    const nudge = resolveActiveNudge({
      activeWordCount: 2,
      extensionWordCount: 0,
    })
    expect(nudge?.kind).toBe('weekly')
  })

  it('clears study pending on dismiss', () => {
    markStudyNudgePending()
    expect(isStudyNudgePending()).toBe(true)
    dismissNudge('study')
    expect(isStudyNudgePending()).toBe(false)
  })
})
