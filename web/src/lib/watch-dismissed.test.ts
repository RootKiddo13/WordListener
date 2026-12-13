import { describe, expect, it, beforeEach, vi } from 'vitest'
import {
  dismissWatchSession,
  dismissWatchSessions,
  loadDismissedWatchSessions,
  mergeDismissedWatchSessions,
  normalizeDismissedWatchSessions,
  restoreDismissedWatchSessions,
  saveDismissedWatchSessions,
  watchSessionIdsAddedBetween,
  DISMISSED_WATCH_SESSIONS_KEY,
} from './watch-dismissed'
import type { WordRecord } from '../types'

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

function wordRecord(id: string, videoId: string): WordRecord {
  return {
    id,
    word: id,
    pronunciation: '',
    partOfSpeech: 'word',
    cefr: 'B1',
    source: 'youtube.com',
    addedAt: '2026-09-01',
    meaning: '',
    examples: [],
    synonyms: [],
    note: '',
    archived: false,
    favorite: false,
    videoSource: {
      platform: 'youtube',
      videoId,
    },
  }
}

describe('watch-dismissed', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage())
  })

  it('loads and saves dismissed session ids', () => {
    saveDismissedWatchSessions(['video-a', 'video-b'])
    expect(loadDismissedWatchSessions()).toEqual(['video-a', 'video-b'])
  })

  it('deduplicates dismissed session ids on save', () => {
    saveDismissedWatchSessions(['video-a', 'video-a'])
    expect(loadDismissedWatchSessions()).toEqual(['video-a'])
  })

  it('dismisses a session without duplicates', () => {
    expect(dismissWatchSession(['video-a'], 'video-b')).toEqual(['video-a', 'video-b'])
    expect(dismissWatchSession(['video-a'], 'video-a')).toEqual(['video-a'])
  })

  it('dismisses multiple sessions in one pass', () => {
    expect(dismissWatchSessions(['video-a'], ['video-b', 'video-c', 'video-b'])).toEqual(['video-a', 'video-b', 'video-c'])
  })

  it('restores dismissed sessions for newly imported video ids', () => {
    const next = restoreDismissedWatchSessions(['video-a', 'video-b'], ['video-b', 'video-c'])
    expect(next).toEqual(['video-a'])
  })

  it('returns empty list when storage is invalid', () => {
    localStorage.setItem(DISMISSED_WATCH_SESSIONS_KEY, '{bad json')
    expect(loadDismissedWatchSessions()).toEqual([])
  })

  it('normalizes unknown dismissed session payloads', () => {
    expect(normalizeDismissedWatchSessions([' video-a ', '', 1, 'video-a'])).toEqual(['video-a'])
    expect(normalizeDismissedWatchSessions(null)).toEqual([])
  })

  it('unions dismissed ids and restores sessions with new words', () => {
    const merged = mergeDismissedWatchSessions(
      ['video-a', 'video-b'],
      ['video-b', 'video-c'],
      ['video-b'],
    )
    expect(merged).toEqual(['video-a', 'video-c'])
  })

  it('restores a dismissed session when the other side added a capture', () => {
    const localWords = [
      wordRecord('keep', 'video-a'),
    ]
    const remoteWords = [
      wordRecord('keep', 'video-a'),
      wordRecord('new-word', 'video-a'),
    ]

    expect(watchSessionIdsAddedBetween(localWords, remoteWords)).toEqual(['video-a'])
    expect(mergeDismissedWatchSessions(['video-a'], ['video-a'], watchSessionIdsAddedBetween(localWords, remoteWords))).toEqual([])
  })
})
