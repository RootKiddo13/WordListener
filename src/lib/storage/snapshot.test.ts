import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../../types'
import {
  applyRemoteSnapshot,
  buildSnapshotFromParts,
  mergeSnapshots,
} from './snapshot'
import { defaultLearningGoals } from '../learning-goals'
import { defaultSettings } from '../../settings'

function word(id: string): WordRecord {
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
  }
}

describe('storage snapshot', () => {
  it('builds a v2 snapshot from app state parts', () => {
    const snapshot = buildSnapshotFromParts({
      words: [word('alpha')],
      manualOrder: ['alpha'],
      settings: defaultSettings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
      learningGoals: defaultLearningGoals(10),
    })

    expect(snapshot.version).toBe(2)
    expect(snapshot.words).toHaveLength(1)
    expect(snapshot.learningGoals?.dailyGoal).toBe(10)
  })

  it('replaces local state from remote snapshot', () => {
    const local = {
      words: [word('local')],
      manualOrder: ['local'],
      settings: defaultSettings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
      learningGoals: defaultLearningGoals(10),
    }

    const remote = buildSnapshotFromParts({
      ...local,
      words: [word('remote')],
      manualOrder: ['remote'],
    })

    const applied = applyRemoteSnapshot(remote, local)
    expect(applied.words[0]?.id).toBe('remote')
    expect(applied.manualOrder).toEqual(['remote'])
  })

  it('merges remote words into local library', () => {
    const local = {
      words: [word('local')],
      manualOrder: ['local'],
      settings: defaultSettings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
      learningGoals: defaultLearningGoals(10),
    }

    const remote = buildSnapshotFromParts({
      ...local,
      words: [word('local'), word('remote')],
      manualOrder: ['local', 'remote'],
    })

    const merged = mergeSnapshots(local, remote)
    expect(merged.words.map((entry) => entry.id)).toEqual(['local', 'remote'])
  })
})
