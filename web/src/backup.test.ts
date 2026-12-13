import { describe, expect, it } from 'vitest'
import {
  applyBackupImport,
  buildExportContent,
  mergeWordRecords,
  parseBackupJson,
  previewBackupImport,
  resolveExportWords,
  type ExportContext,
} from './backup'
import type { WordRecord } from './types'

const baseWord = (overrides: Partial<WordRecord> = {}): WordRecord => ({
  id: 'word-1',
  word: 'focus',
  pronunciation: '',
  partOfSpeech: 'verb',
  cefr: 'B1',
  source: 'Article',
  addedAt: '2024-01-01',
  meaning: 'concentrate',
  examples: [],
  synonyms: [],
  note: '',
  archived: false,
  favorite: false,
  tags: [],
  origin: 'web',
  ...overrides,
})

const exportContext = (overrides: Partial<ExportContext> = {}): ExportContext => ({
  words: [
    baseWord(),
    baseWord({ id: 'word-2', word: 'archive', archived: true }),
  ],
  manualOrder: ['word-1', 'word-2'],
  visibleWords: [baseWord()],
  selectedIds: ['word-1'],
  settings: {
    theme: 'dark',
    siteLanguage: 'English',
    sourceLanguage: 'English',
    targetLanguage: 'Turkish',
    dailyGoalWords: 10,
    ttsAccent: 'US',
    playbackSpeed: 1,
    pronunciationVolume: 0.8,
  },
  adaptiveScores: {
    'word-1': {
      wordId: 'word-1',
      adaptiveReviewScore: 70,
      exerciseScores: { meaning: 60 },
      attempts: 3,
    },
  },
  reviewsPaused: false,
  sessions: [],
  presets: [],
  ...overrides,
})

describe('resolveExportWords', () => {
  it('filters by scope', () => {
    const context = exportContext()
    expect(resolveExportWords('active', context)).toHaveLength(1)
    expect(resolveExportWords('archived', context)).toHaveLength(1)
    expect(resolveExportWords('selected', context)).toHaveLength(1)
    expect(resolveExportWords('filtered', context)).toHaveLength(1)
  })
})

describe('buildExportContent', () => {
  it('creates v2 full backup json', async () => {
    const result = await buildExportContent('full', 'all', {
      learning: true,
      sessions: true,
      presets: true,
      settings: true,
    }, exportContext())

    const parsed = JSON.parse(result.content as string)
    expect(parsed.version).toBe(2)
    expect(parsed.words).toHaveLength(2)
    expect(parsed.settings).toBeTruthy()
    expect(parsed.adaptiveScores['word-1']).toBeTruthy()
  })

  it('creates a pdf export with unicode font', async () => {
    const result = await buildExportContent('pdf', 'all', {
      learning: false,
      sessions: false,
      presets: false,
      settings: false,
    }, exportContext({
      words: [baseWord({ word: 'diagnose', translation: 'teşhis etmek' })],
    }))

    expect(result.mimeType).toBe('application/pdf')
    expect(result.content).toBeInstanceOf(Uint8Array)
    expect(new TextDecoder().decode((result.content as Uint8Array).slice(0, 5))).toBe('%PDF-')
  })
})

describe('mergeWordRecords', () => {
  it('merges tags, notes, and sources', () => {
    const existing = baseWord({ source: 'Article', note: 'mine', tags: ['work'] })
    const incoming = baseWord({ source: 'Podcast', note: 'imported', tags: ['study'], favorite: true })

    const merged = mergeWordRecords(existing, incoming, false)
    expect(merged.source).toContain('Article')
    expect(merged.source).toContain('Podcast')
    expect(merged.tags).toEqual(['work', 'study'])
    expect(merged.note).toContain('mine')
    expect(merged.note).toContain('imported')
    expect(merged.favorite).toBe(true)
  })

  it('keeps archive metadata when either side is archived', () => {
    const existing = baseWord({ archived: true, deletedFrom: 'library', deletedAt: '2026-09-01T00:00:00.000Z' })
    const incoming = baseWord({ archived: false })
    const merged = mergeWordRecords(existing, incoming, false)
    expect(merged.archived).toBe(true)
    expect(merged.deletedFrom).toBe('library')

    const fromRemote = mergeWordRecords(baseWord(), baseWord({ archived: true, deletedFrom: 'watch-word' }), false)
    expect(fromRemote.archived).toBe(true)
    expect(fromRemote.deletedFrom).toBe('watch-word')

    const restored = mergeWordRecords(existing, incoming, true)
    expect(restored.archived).toBe(false)
    expect(restored.deletedAt).toBeUndefined()
  })
})

describe('import preview and apply', () => {
  it('parses v1 json and imports new words', () => {
    const json = JSON.stringify({
      version: 1,
      words: [baseWord({ id: 'import-1', word: 'novel' })],
    })
    const parsed = parseBackupJson(json)
    expect(parsed.backup?.version).toBe(1)

    const preview = previewBackupImport(parsed.backup!, [baseWord()], {
      mergeExisting: false,
      restoreArchived: false,
    })
    expect(preview.items[0]?.status).toBe('new')

    const result = applyBackupImport(preview, {
      words: [baseWord()],
      manualOrder: ['word-1'],
      settings: exportContext().settings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
    }, {
      restoreArchived: false,
      mergeExisting: false,
      importLearningData: false,
      importSessionsPresets: false,
      replaceSettings: false,
    })

    expect(result.words).toHaveLength(2)
    expect(result.addedIds).toHaveLength(1)
  })

  it('merges existing words when enabled', () => {
    const json = JSON.stringify({
      version: 1,
      words: [baseWord({ note: 'from backup', tags: ['imported'] })],
    })
    const backup = parseBackupJson(json).backup!
    const preview = previewBackupImport(backup, [baseWord()], {
      mergeExisting: true,
      restoreArchived: false,
    })

    expect(preview.items[0]?.status).toBe('merged')

    const result = applyBackupImport(preview, {
      words: [baseWord()],
      manualOrder: ['word-1'],
      settings: exportContext().settings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
    }, {
      restoreArchived: false,
      mergeExisting: true,
      importLearningData: false,
      importSessionsPresets: false,
      replaceSettings: false,
    })

    expect(result.mergedIds).toEqual(['word-1'])
    expect(result.words[0]?.tags).toContain('imported')
  })
})
