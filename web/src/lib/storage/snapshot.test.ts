import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../../types'
import {
  applyRemoteSnapshot,
  buildSnapshotFromParts,
  mergeSnapshots,
} from './snapshot'
import { defaultLearningGoals } from '../learning-goals'
import { defaultSettings } from '../../settings'
import type { AppStateParts } from './types'

function word(id: string, videoId?: string): WordRecord {
  return {
    id,
    word: id,
    pronunciation: '',
    partOfSpeech: 'noun',
    cefr: 'B1',
    source: '',
    addedAt: '2026-01-01',
    meaning: 'meaning',
    examples: [],
    synonyms: [],
    note: '',
    archived: false,
    favorite: false,
    inboxStatus: 'dismissed',
    tags: [],
    translation: '',
    otherMeanings: [],
    origin: 'web',
    ...(videoId ? { videoSource: { platform: 'youtube', videoId } } : {}),
  }
}

function parts(overrides: Partial<AppStateParts> = {}): AppStateParts {
  return {
    words: [word('alpha')],
    manualOrder: ['alpha'],
    settings: defaultSettings,
    adaptiveScores: {},
    reviewsPaused: false,
    sessions: [],
    presets: [],
    learningGoals: defaultLearningGoals(10),
    dismissedWatchSessions: [],
    deletedWordIds: [],
    deletedWordKeys: [],
    ...overrides,
  }
}

describe('storage snapshot', () => {
  it('builds a v2 snapshot from app state parts', () => {
    const snapshot = buildSnapshotFromParts(parts())

    expect(snapshot.version).toBe(2)
    expect(snapshot.words).toHaveLength(1)
    expect(snapshot.learningGoals?.dailyGoal).toBe(10)
    expect(snapshot.dismissedWatchSessions).toEqual([])
    expect(snapshot.deletedWordIds).toEqual([])
    expect(snapshot.deletedWordKeys).toEqual([])
  })

  it('includes dismissed watch sessions in the snapshot', () => {
    const snapshot = buildSnapshotFromParts(parts({
      dismissedWatchSessions: ['video-a', 'video-a', ''],
    }))

    expect(snapshot.dismissedWatchSessions).toEqual(['video-a'])
  })

  it('replaces local state from remote snapshot', () => {
    const local = parts({
      words: [word('local')],
      manualOrder: ['local'],
      dismissedWatchSessions: ['video-local'],
    })

    const remote = buildSnapshotFromParts(parts({
      words: [word('remote')],
      manualOrder: ['remote'],
      dismissedWatchSessions: ['video-remote'],
    }))

    const applied = applyRemoteSnapshot(remote, local)
    expect(applied.words[0]?.id).toBe('remote')
    expect(applied.manualOrder).toEqual(['remote'])
    expect(applied.dismissedWatchSessions).toEqual(['video-remote'])
  })

  it('keeps local dismissed sessions when remote snapshot omits them', () => {
    const local = parts({ dismissedWatchSessions: ['video-local'] })
    const remote = buildSnapshotFromParts(local)
    delete remote.dismissedWatchSessions

    const applied = applyRemoteSnapshot(remote, local)
    expect(applied.dismissedWatchSessions).toEqual(['video-local'])
  })

  it('merges remote words into local library', () => {
    const local = parts({
      words: [word('local')],
      manualOrder: ['local'],
    })

    const remote = buildSnapshotFromParts(parts({
      words: [word('local'), word('remote')],
      manualOrder: ['local', 'remote'],
    }))

    const merged = mergeSnapshots(local, remote)
    expect(merged.words.map((entry) => entry.id)).toEqual(['local', 'remote'])
  })

  it('unions dismissed watch sessions and restores sessions with new captures', () => {
    const local = parts({
      words: [word('keep', 'video-a')],
      manualOrder: ['keep'],
      dismissedWatchSessions: ['video-a', 'video-b'],
    })
    const remote = buildSnapshotFromParts(parts({
      words: [word('keep', 'video-a'), word('new-word', 'video-a')],
      manualOrder: ['keep', 'new-word'],
      dismissedWatchSessions: ['video-a', 'video-c'],
    }))

    const merged = mergeSnapshots(local, remote)
    expect(merged.dismissedWatchSessions).toEqual(['video-b', 'video-c'])
  })

  it('keeps archived words archived during merge', () => {
    const local = parts({
      words: [{ ...word('alpha'), archived: true, deletedFrom: 'library', deletedAt: '2026-09-07T00:00:00.000Z' }],
    })
    const remote = buildSnapshotFromParts(parts({
      words: [word('alpha'), word('beta')],
    }))

    const merged = mergeSnapshots(local, remote)
    expect(merged.words.find((entry) => entry.id === 'alpha')?.archived).toBe(true)
    expect(merged.words.find((entry) => entry.id === 'alpha')?.deletedFrom).toBe('library')
  })

  it('drops tombstoned words on merge', () => {
    const local = parts({
      words: [word('alpha'), word('beta')],
      deletedWordIds: ['alpha'],
      deletedWordKeys: ['alpha'],
    })
    const remote = buildSnapshotFromParts(parts({
      words: [word('alpha'), word('beta')],
    }))

    const merged = mergeSnapshots(local, remote)
    expect(merged.words.map((entry) => entry.id)).toEqual(['beta'])
    expect(merged.deletedWordIds).toEqual(['alpha'])
  })
})
