import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../../types'
import type { AppDataSnapshot, AppStateParts } from '../storage/types'
import { buildConflictPreview } from './conflict-preview'
import { defaultLearningGoals } from '../learning-goals'
import { defaultSettings } from '../../settings'

function word(id: string, text: string): WordRecord {
  return {
    id,
    word: text,
    pronunciation: '',
    partOfSpeech: 'noun',
    cefr: 'B1',
    source: '',
    addedAt: '2026-01-01T00:00:00.000Z',
    meaning: text,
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

const localState: AppStateParts = {
  words: [word('1', 'alpha'), word('2', 'beta')],
  manualOrder: ['1', '2'],
  settings: defaultSettings,
  adaptiveScores: {},
  reviewsPaused: false,
  sessions: [{
    id: 's1',
    title: 'Session',
    type: 'Flashcards',
    status: 'completed',
    wordIds: [],
    currentIndex: 0,
    results: [],
    createdAt: '',
    updatedAt: '',
  }],
  presets: [],
  learningGoals: defaultLearningGoals(),
    dismissedWatchSessions: [],
    deletedWordIds: [],
    deletedWordKeys: [],
  }

const remoteSnapshot: AppDataSnapshot = {
  version: 2,
  exportedAt: '2026-01-02T00:00:00.000Z',
  app: 'wordlistener-web',
  words: [word('3', 'gamma'), word('2', 'beta-remote')],
  manualOrder: ['3', '2'],
  settings: defaultSettings,
  adaptiveScores: {},
  reviewsPaused: false,
  sessions: [],
  presets: [],
}

describe('buildConflictPreview', () => {
  it('summarizes local, cloud, and merge counts', () => {
    const preview = buildConflictPreview(localState, remoteSnapshot)
    expect(preview.localWords).toBe(2)
    expect(preview.cloudWords).toBe(2)
    expect(preview.localSessions).toBe(1)
    expect(preview.cloudSessions).toBe(0)
    expect(preview.mergeNewWords).toBeGreaterThanOrEqual(1)
    expect(preview.mergeTotalWords).toBeGreaterThanOrEqual(3)
  })
})
