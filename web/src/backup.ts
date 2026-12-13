import type { AdaptiveWordScore } from './learning-intelligence'
import type { StudyPreset } from './presets'
import type { UserSettings } from './settings'
import type { StudySession } from './sessions'
import type { InboxStatus, WordOrigin, WordRecord } from './types'
import { clearSoftDelete, isDeletedFrom, mergeDeletedState } from './lib/deleted-words'

export type ExportScope = 'all' | 'active' | 'archived' | 'filtered' | 'selected'
export type ExportFormat = 'full' | 'words' | 'csv' | 'pdf'

export type ExportBuildResult = {
  content: string | Uint8Array
  filename: string
  mimeType: string
  count: number
}

export type ExportIncludeFlags = {
  learning: boolean
  sessions: boolean
  presets: boolean
  settings: boolean
}

export type ExportContext = {
  words: WordRecord[]
  manualOrder: string[]
  visibleWords: WordRecord[]
  selectedIds: string[]
  settings: UserSettings
  adaptiveScores: Record<string, AdaptiveWordScore>
  reviewsPaused: boolean
  sessions: StudySession[]
  presets: StudyPreset[]
}

export type WordListenerBackupV2 = {
  version: 2
  exportedAt: string
  app: 'wordlistener-web'
  words: WordRecord[]
  manualOrder: string[]
  settings?: UserSettings
  adaptiveScores?: Record<string, AdaptiveWordScore>
  reviewsPaused?: boolean
  sessions?: StudySession[]
  presets?: StudyPreset[]
}

export type ImportStatus = 'new' | 'existing' | 'archived' | 'invalid' | 'merged' | 'skipped'

export type ImportPreviewItem = {
  status: ImportStatus
  record?: WordRecord
  label: string
  reason?: string
}

export type ImportPreview = {
  items: ImportPreviewItem[]
  error?: string
  bundle?: ParsedBackup
}

export type ImportOptions = {
  restoreArchived: boolean
  mergeExisting: boolean
  importLearningData: boolean
  importSessionsPresets: boolean
  replaceSettings: boolean
}

export type ImportApplyResult = {
  words: WordRecord[]
  manualOrder: string[]
  addedIds: string[]
  restoredIds: string[]
  mergedIds: string[]
  settings?: UserSettings
  adaptiveScores?: Record<string, AdaptiveWordScore>
  reviewsPaused?: boolean
  sessions?: StudySession[]
  presets?: StudyPreset[]
}

export type ParsedBackup = {
  version: 1 | 2
  words: WordRecord[]
  manualOrder: string[]
  settings?: UserSettings
  adaptiveScores?: Record<string, AdaptiveWordScore>
  reviewsPaused?: boolean
  sessions?: StudySession[]
  presets?: StudyPreset[]
}

export const MAX_IMPORT_BYTES = 50 * 1024 * 1024

function localDateStamp(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const INBOX_PRIORITY: Record<InboxStatus, number> = {
  new: 4,
  queued: 3,
  later: 2,
  dismissed: 1,
}

export function resolveExportWords(scope: ExportScope, context: ExportContext): WordRecord[] {
  const { words, visibleWords, selectedIds } = context
  const selectedSet = new Set(selectedIds)

  switch (scope) {
    case 'active':
      return words.filter((word) => !word.archived)
    case 'archived':
      return words.filter((word) => word.archived)
    case 'filtered':
      return visibleWords
    case 'selected':
      return words.filter((word) => selectedSet.has(word.id))
    default:
      return words
  }
}

export function resolveExportManualOrder(exportedWords: WordRecord[], manualOrder: string[]) {
  const exportedIds = new Set(exportedWords.map((word) => word.id))
  return manualOrder.filter((id) => exportedIds.has(id))
}

export async function buildExportContent(
  format: ExportFormat,
  scope: ExportScope,
  include: ExportIncludeFlags,
  context: ExportContext,
): Promise<ExportBuildResult> {
  const exportedWords = resolveExportWords(scope, context)
  const exportedOrder = resolveExportManualOrder(exportedWords, context.manualOrder)

  if (format === 'csv') {
    return {
      content: exportLibraryCsv(exportedWords),
      filename: 'wordlistener-library.csv',
      mimeType: 'text/csv',
      count: exportedWords.length,
    }
  }

  if (format === 'pdf') {
    const { exportLibraryPdf } = await import('./backup-pdf')
    return {
      content: exportLibraryPdf(exportedWords),
      filename: 'wordlistener-library.pdf',
      mimeType: 'application/pdf',
      count: exportedWords.length,
    }
  }

  if (format === 'words') {
    return {
      content: exportLibraryJson(exportedWords),
      filename: 'wordlistener-library.json',
      mimeType: 'application/json',
      count: exportedWords.length,
    }
  }

  const bundle: WordListenerBackupV2 = {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'wordlistener-web',
    words: exportedWords,
    manualOrder: exportedOrder,
  }

  if (include.settings) bundle.settings = context.settings
  if (include.learning) {
    bundle.adaptiveScores = filterScoresForWords(context.adaptiveScores, exportedWords)
    bundle.reviewsPaused = context.reviewsPaused
  }
  if (include.sessions) {
    bundle.sessions = filterSessionsForWords(context.sessions, exportedWords)
  }
  if (include.presets) bundle.presets = context.presets

  return {
    content: JSON.stringify(bundle, null, 2),
    filename: 'wordlistener-backup.json',
    mimeType: 'application/json',
    count: exportedWords.length,
  }
}

export function parseBackupJson(json: string): { backup?: ParsedBackup; error?: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return { error: 'invalid_json' }
  }

  const backup = normalizeParsedBackup(parsed)
  if (!backup) return { error: 'invalid_format' }
  return { backup }
}

export function previewBackupImport(
  backup: ParsedBackup,
  existingWords: WordRecord[],
  options: Pick<ImportOptions, 'mergeExisting' | 'restoreArchived'>,
): ImportPreview {
  const previewWords = existingWords.map((word) => ({ ...word }))
  const items = backup.words.map((value, index) => {
    const record = normalizeImportedWord(value, index)
    if (!record) {
      return {
        status: 'invalid' as const,
        label: `Record ${index + 1}`,
        reason: 'invalid_record',
      }
    }

    const existing = findMatchingWord(record, previewWords)
    if (existing) {
      if (existing.archived) {
        return {
          status: 'archived' as const,
          record,
          label: record.word,
          reason: options.restoreArchived ? 'restore_archived' : 'archived_existing',
        }
      }

      if (options.mergeExisting) {
        const merged = mergeWordRecords(existing, record, options.restoreArchived)
        const existingIndex = previewWords.findIndex((word) => word.id === existing.id)
        previewWords[existingIndex] = merged
        return {
          status: 'merged' as const,
          record,
          label: record.word,
          reason: 'will_merge',
        }
      }

      return {
        status: 'skipped' as const,
        record,
        label: record.word,
        reason: 'already_exists',
      }
    }

    const nextRecord = options.restoreArchived && record.archived
      ? clearSoftDelete(record)
      : record

    previewWords.push(nextRecord)
    return {
      status: record.archived && !options.restoreArchived ? 'archived' as const : 'new' as const,
      record: nextRecord,
      label: record.word,
      reason: record.archived && !options.restoreArchived ? 'archived_new' : undefined,
    }
  })

  return { items, bundle: backup }
}

export function previewJsonImport(json: string, existingWords: WordRecord[], options?: Partial<ImportOptions>): ImportPreview {
  const parsed = parseBackupJson(json)
  if (parsed.error === 'invalid_json') {
    return { items: [], error: 'invalid_json' }
  }
  if (parsed.error || !parsed.backup) {
    return { items: [], error: 'invalid_format' }
  }

  return previewBackupImport(parsed.backup, existingWords, {
    mergeExisting: options?.mergeExisting ?? false,
    restoreArchived: options?.restoreArchived ?? false,
  })
}

export function applyBackupImport(
  preview: ImportPreview,
  context: {
    words: WordRecord[]
    manualOrder: string[]
    settings: UserSettings
    adaptiveScores: Record<string, AdaptiveWordScore>
    reviewsPaused: boolean
    sessions: StudySession[]
    presets: StudyPreset[]
  },
  options: ImportOptions,
): ImportApplyResult {
  const words = context.words.map((word) => ({ ...word }))
  const addedIds: string[] = []
  const restoredIds: string[] = []
  const mergedIds: string[] = []

  for (const item of preview.items) {
    if (!item.record || item.status === 'invalid') continue

    const existing = findMatchingWord(item.record, words)
    if (existing) {
      if (existing.archived && options.restoreArchived) {
        const index = words.findIndex((word) => word.id === existing.id)
        words[index] = options.mergeExisting
          ? mergeWordRecords(clearSoftDelete(existing), item.record, true)
          : clearSoftDelete(existing)
        restoredIds.push(existing.id)
        continue
      }

      if (options.mergeExisting) {
        const index = words.findIndex((word) => word.id === existing.id)
        words[index] = mergeWordRecords(existing, item.record, options.restoreArchived)
        mergedIds.push(existing.id)
      }
      continue
    }

    if (item.status === 'archived' && !options.restoreArchived) continue

    const record = options.restoreArchived && item.record.archived
      ? clearSoftDelete(item.record)
      : item.record
    words.push(record)
    addedIds.push(record.id)
  }

  let manualOrder = [...context.manualOrder]
  const bundle = preview.bundle
  if (bundle?.manualOrder?.length) {
    const validImportedOrder = bundle.manualOrder.filter((id) => words.some((word) => word.id === id))
    manualOrder = [...new Set([...validImportedOrder, ...addedIds, ...manualOrder.filter((id) => !addedIds.includes(id))])]
  } else {
    manualOrder = [...addedIds, ...manualOrder.filter((id) => !addedIds.includes(id))]
  }

  const wordIdMap = buildWordIdMap(bundle?.words ?? [], words)
  const result: ImportApplyResult = {
    words,
    manualOrder,
    addedIds,
    restoredIds,
    mergedIds,
  }

  if (options.importLearningData && bundle) {
    result.adaptiveScores = mergeAdaptiveScores(
      context.adaptiveScores,
      bundle.adaptiveScores ?? {},
      wordIdMap,
    )
    if (typeof bundle.reviewsPaused === 'boolean') {
      result.reviewsPaused = bundle.reviewsPaused
    }
  }

  if (options.importSessionsPresets && bundle) {
    if (bundle.sessions) {
      result.sessions = mergeSessions(context.sessions, remapSessions(bundle.sessions, wordIdMap))
    }
    if (bundle.presets) {
      result.presets = mergePresets(context.presets, bundle.presets)
    }
  }

  if (options.replaceSettings && bundle?.settings) {
    result.settings = bundle.settings
  }

  return result
}

export function importPreviewItems(
  preview: ImportPreview,
  existingWords: WordRecord[],
  restoreArchived: boolean,
): ImportApplyResult {
  return applyBackupImport(
    preview,
    {
      words: existingWords,
      manualOrder: [],
      settings: {} as UserSettings,
      adaptiveScores: {},
      reviewsPaused: false,
      sessions: [],
      presets: [],
    },
    {
      restoreArchived,
      mergeExisting: false,
      importLearningData: false,
      importSessionsPresets: false,
      replaceSettings: false,
    },
  )
}

export function mergeWordRecords(existing: WordRecord, incoming: WordRecord, restoreArchived: boolean): WordRecord {
  const deletedState = mergeDeletedState(existing, incoming, restoreArchived)
  const next: WordRecord = {
    ...existing,
    pronunciation: pickRicherText(existing.pronunciation, incoming.pronunciation),
    partOfSpeech: pickRicherText(existing.partOfSpeech, incoming.partOfSpeech, 'word'),
    cefr: incoming.cefr || existing.cefr,
    source: mergeSources(existing.source, incoming.source),
    meaning: pickRicherText(existing.meaning, incoming.meaning),
    meaningLanguage: incoming.meaningLanguage || existing.meaningLanguage,
    meaningTranslations: mergeStringMap(existing.meaningTranslations, incoming.meaningTranslations),
    translation: pickRicherText(existing.translation ?? '', incoming.translation ?? ''),
    detailedMeaning: pickRicherText(existing.detailedMeaning ?? '', incoming.detailedMeaning ?? ''),
    detailedMeaningTranslations: mergeStringMap(existing.detailedMeaningTranslations, incoming.detailedMeaningTranslations),
    otherMeanings: mergeUniqueStrings(existing.otherMeanings ?? [], incoming.otherMeanings ?? []),
    otherMeaningTranslations: mergeOtherMeaningTranslations(existing.otherMeaningTranslations, incoming.otherMeaningTranslations),
    examples: mergeUniqueStrings(existing.examples, incoming.examples),
    synonyms: mergeUniqueStrings(existing.synonyms, incoming.synonyms),
    note: mergeNotes(existing.note, incoming.note),
    favorite: existing.favorite || incoming.favorite,
    inboxStatus: pickInboxStatus(existing.inboxStatus, incoming.inboxStatus),
    tags: mergeUniqueStrings(existing.tags ?? [], incoming.tags ?? []),
    origin: existing.origin === 'extension' || incoming.origin === 'extension' ? 'extension' : (incoming.origin ?? existing.origin),
    archived: deletedState.archived,
    intelligenceFetched: existing.intelligenceFetched || incoming.intelligenceFetched,
  }
  if (deletedState.archived) {
    if (deletedState.deletedAt) next.deletedAt = deletedState.deletedAt
    if (deletedState.deletedFrom) next.deletedFrom = deletedState.deletedFrom
  } else {
    delete next.deletedAt
    delete next.deletedFrom
  }
  return next
}

export function exportLibraryJson(words: WordRecord[]) {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), words }, null, 2)
}

export function exportLibraryCsv(words: WordRecord[]) {
  const headers = ['id', 'word', 'pronunciation', 'partOfSpeech', 'cefr', 'source', 'addedAt', 'meaning', 'translation', 'otherMeanings', 'examples', 'synonyms', 'note', 'archived', 'deletedAt', 'deletedFrom', 'favorite', 'inboxStatus', 'tags', 'origin']
  const rows = words.map((word) => [
    word.id,
    word.word,
    word.pronunciation,
    word.partOfSpeech,
    word.cefr,
    word.source,
    word.addedAt,
    word.meaning,
    word.translation ?? '',
    JSON.stringify(word.otherMeanings ?? []),
    JSON.stringify(word.examples),
    JSON.stringify(word.synonyms),
    word.note,
    String(word.archived),
    word.deletedAt ?? '',
    word.deletedFrom ?? '',
    String(word.favorite),
    word.inboxStatus ?? 'dismissed',
    JSON.stringify(word.tags ?? []),
    word.origin ?? 'web',
  ])

  return [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n')
}

function normalizeParsedBackup(value: unknown): ParsedBackup | null {
  if (Array.isArray(value)) {
    const words = value
      .map((record, index) => normalizeImportedWord(record, index))
      .filter((record): record is WordRecord => Boolean(record))
    return { version: 1, words, manualOrder: words.map((word) => word.id) }
  }

  if (!value || typeof value !== 'object') return null
  const candidate = value as {
    version?: number
    app?: string
    words?: unknown
    manualOrder?: unknown
    settings?: UserSettings
    adaptiveScores?: Record<string, AdaptiveWordScore>
    reviewsPaused?: boolean
    sessions?: unknown
    presets?: unknown
  }

  if (candidate.version === 2 && candidate.app === 'wordlistener-web' && Array.isArray(candidate.words)) {
    const words = candidate.words
      .map((record, index) => normalizeImportedWord(record, index))
      .filter((record): record is WordRecord => Boolean(record))
    return {
      version: 2,
      words,
      manualOrder: Array.isArray(candidate.manualOrder)
        ? candidate.manualOrder.filter((id): id is string => typeof id === 'string')
        : words.map((word) => word.id),
      settings: candidate.settings,
      adaptiveScores: candidate.adaptiveScores,
      reviewsPaused: candidate.reviewsPaused,
      sessions: Array.isArray(candidate.sessions) ? candidate.sessions.filter(isStudySession) : undefined,
      presets: Array.isArray(candidate.presets) ? candidate.presets.filter(isStudyPreset) : undefined,
    }
  }

  if ((candidate.version === 1 || candidate.version === undefined) && Array.isArray(candidate.words)) {
    const words = candidate.words
      .map((record, index) => normalizeImportedWord(record, index))
      .filter((record): record is WordRecord => Boolean(record))
    return {
      version: 1,
      words,
      manualOrder: words.map((word) => word.id),
    }
  }

  return null
}

function normalizeImportedWord(value: unknown, index: number): WordRecord | null {
  if (!value || typeof value !== 'object') return null

  const candidate = value as Partial<WordRecord>
  if (typeof candidate.word !== 'string' || !candidate.word.trim()) return null
  if (candidate.pronunciation !== undefined && typeof candidate.pronunciation !== 'string') return null
  if (candidate.partOfSpeech !== undefined && typeof candidate.partOfSpeech !== 'string') return null
  if (candidate.source !== undefined && typeof candidate.source !== 'string') return null
  if (candidate.meaning !== undefined && typeof candidate.meaning !== 'string') return null
  if (candidate.translation !== undefined && typeof candidate.translation !== 'string') return null
  if (candidate.otherMeanings !== undefined && (!Array.isArray(candidate.otherMeanings) || !candidate.otherMeanings.every((meaning) => typeof meaning === 'string'))) return null
  if (candidate.note !== undefined && typeof candidate.note !== 'string') return null
  if (candidate.archived !== undefined && typeof candidate.archived !== 'boolean') return null
  if (candidate.favorite !== undefined && typeof candidate.favorite !== 'boolean') return null
  if (candidate.inboxStatus !== undefined && !isInboxStatus(candidate.inboxStatus)) return null
  if (candidate.origin !== undefined && !isWordOrigin(candidate.origin)) return null
  if (candidate.examples !== undefined && (!Array.isArray(candidate.examples) || !candidate.examples.every((example) => typeof example === 'string'))) return null
  if (candidate.synonyms !== undefined && (!Array.isArray(candidate.synonyms) || !candidate.synonyms.every((synonym) => typeof synonym === 'string'))) return null
  if (candidate.tags !== undefined && (!Array.isArray(candidate.tags) || !candidate.tags.every((tag) => typeof tag === 'string'))) return null

  const cefr = candidate.cefr === undefined ? 'B1' : candidate.cefr
  if (!isCefrLevel(cefr)) return null

  const normalizedWord = candidate.word.trim()
  return {
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : `import-${slugify(normalizedWord)}-${index}`,
    word: normalizedWord,
    pronunciation: candidate.pronunciation ?? '',
    partOfSpeech: candidate.partOfSpeech ?? 'word',
    cefr,
    source: candidate.source ?? '',
    addedAt: typeof candidate.addedAt === 'string' && candidate.addedAt ? candidate.addedAt : localDateStamp(),
    meaning: candidate.meaning ?? 'Meaning not added yet.',
    meaningLanguage: typeof candidate.meaningLanguage === 'string' ? candidate.meaningLanguage : 'English',
    meaningTranslations: isMeaningTranslations(candidate.meaningTranslations) ? candidate.meaningTranslations : {},
    examples: candidate.examples ?? [],
    synonyms: candidate.synonyms ?? [],
    note: candidate.note ?? '',
    translation: candidate.translation ?? '',
    detailedMeaning: typeof candidate.detailedMeaning === 'string' ? candidate.detailedMeaning : '',
    detailedMeaningTranslations: isMeaningTranslations(candidate.detailedMeaningTranslations) ? candidate.detailedMeaningTranslations : {},
    otherMeanings: candidate.otherMeanings ?? [],
    otherMeaningTranslations: isOtherMeaningTranslations(candidate.otherMeaningTranslations) ? candidate.otherMeaningTranslations : {},
    archived: candidate.archived ?? false,
    deletedAt: typeof candidate.deletedAt === 'string' && candidate.deletedAt ? candidate.deletedAt : undefined,
    deletedFrom: isDeletedFrom(candidate.deletedFrom) ? candidate.deletedFrom : undefined,
    favorite: candidate.favorite ?? false,
    inboxStatus: candidate.inboxStatus ?? 'dismissed',
    tags: candidate.tags ?? [],
    origin: candidate.origin ?? 'web',
    intelligenceFetched: candidate.intelligenceFetched,
  }
}

function findMatchingWord(record: WordRecord, words: WordRecord[]) {
  const normalizedWord = record.word.toLocaleLowerCase()
  return words.find((word) => word.id === record.id || word.word.toLocaleLowerCase() === normalizedWord)
}

function buildWordIdMap(backupWords: WordRecord[], currentWords: WordRecord[]) {
  const currentByWord = new Map(currentWords.map((word) => [word.word.toLocaleLowerCase(), word.id]))
  const map = new Map<string, string>()

  for (const word of backupWords) {
    const targetId = currentByWord.get(word.word.toLocaleLowerCase())
    if (targetId) map.set(word.id, targetId)
  }

  return map
}

function filterScoresForWords(scores: Record<string, AdaptiveWordScore>, words: WordRecord[]) {
  const ids = new Set(words.map((word) => word.id))
  return Object.fromEntries(Object.entries(scores).filter(([wordId]) => ids.has(wordId)))
}

function filterSessionsForWords(sessions: StudySession[], words: WordRecord[]) {
  const ids = new Set(words.map((word) => word.id))
  return sessions
    .map((session) => ({
      ...session,
      wordIds: session.wordIds.filter((wordId) => ids.has(wordId)),
    }))
    .filter((session) => session.wordIds.length > 0)
}

function remapSessions(sessions: StudySession[], wordIdMap: Map<string, string>) {
  return sessions
    .map((session) => ({
      ...session,
      wordIds: session.wordIds
        .map((wordId) => wordIdMap.get(wordId))
        .filter((wordId): wordId is string => Boolean(wordId)),
    }))
    .filter((session) => session.wordIds.length > 0)
}

function mergeAdaptiveScores(
  current: Record<string, AdaptiveWordScore>,
  incoming: Record<string, AdaptiveWordScore>,
  wordIdMap: Map<string, string>,
) {
  const next = { ...current }
  for (const [oldId, score] of Object.entries(incoming)) {
    const mappedId = wordIdMap.get(oldId) ?? oldId
    const previous = next[mappedId]
    if (!previous || (score.attempts ?? 0) >= (previous.attempts ?? 0)) {
      next[mappedId] = { ...score, wordId: mappedId }
    }
  }
  return next
}

function mergeSessions(current: StudySession[], incoming: StudySession[]) {
  const byId = new Map(current.map((session) => [session.id, session]))
  for (const session of incoming) {
    if (!byId.has(session.id)) byId.set(session.id, session)
  }
  return [...byId.values()]
}

function mergePresets(current: StudyPreset[], incoming: StudyPreset[]) {
  const byId = new Map(current.map((preset) => [preset.id, preset]))
  for (const preset of incoming) {
    if (!byId.has(preset.id)) byId.set(preset.id, preset)
  }
  return [...byId.values()]
}

function mergeSources(existing: string, incoming: string) {
  const parts = [...splitSources(existing), ...splitSources(incoming)]
  return [...new Set(parts.filter(Boolean))].join(', ')
}

function splitSources(value: string) {
  return value.split(',').map((part) => part.trim()).filter(Boolean)
}

function mergeNotes(existing: string, incoming: string) {
  const left = existing.trim()
  const right = incoming.trim()
  if (!left) return right
  if (!right) return left
  if (left.includes(right) || right.includes(left)) return left.length >= right.length ? left : right
  return `${left}\n---\n${right}`
}

function mergeUniqueStrings(existing: string[], incoming: string[]) {
  return [...new Set([...existing, ...incoming].map((value) => value.trim()).filter(Boolean))]
}

function mergeStringMap(existing?: Record<string, string>, incoming?: Record<string, string>) {
  return { ...(existing ?? {}), ...(incoming ?? {}) }
}

function mergeOtherMeaningTranslations(
  existing?: Record<string, string[]>,
  incoming?: Record<string, string[]>,
) {
  const next: Record<string, string[]> = { ...(existing ?? {}) }
  for (const [language, values] of Object.entries(incoming ?? {})) {
    next[language] = mergeUniqueStrings(next[language] ?? [], values)
  }
  return next
}

function pickRicherText(existing: string, incoming: string, fallback = '') {
  const left = existing.trim()
  const right = incoming.trim()
  if (!left) return right || fallback
  if (!right) return left
  return right.length > left.length ? right : left
}

function pickInboxStatus(existing?: InboxStatus, incoming?: InboxStatus): InboxStatus {
  const left = existing ?? 'dismissed'
  const right = incoming ?? 'dismissed'
  return INBOX_PRIORITY[left] >= INBOX_PRIORITY[right] ? left : right
}

function isCefrLevel(value: unknown): value is WordRecord['cefr'] {
  return value === 'A1' || value === 'A2' || value === 'B1' || value === 'B2' || value === 'C1' || value === 'C2'
}

function isInboxStatus(value: unknown): value is InboxStatus {
  return value === 'new' || value === 'later' || value === 'queued' || value === 'dismissed'
}

function isWordOrigin(value: unknown): value is WordOrigin {
  return value === 'web' || value === 'extension'
}

function isMeaningTranslations(value: unknown): value is Record<string, string> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as Record<string, unknown>).every((entry) => typeof entry === 'string')
}

function isOtherMeaningTranslations(value: unknown): value is Record<string, string[]> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as Record<string, unknown>).every((entry) => (
    Array.isArray(entry) && entry.every((item) => typeof item === 'string')
  ))
}

function isStudySession(value: unknown): value is StudySession {
  if (!value || typeof value !== 'object') return false
  const session = value as Partial<StudySession>
  return (
    typeof session.id === 'string' &&
    typeof session.title === 'string' &&
    Array.isArray(session.wordIds) &&
    Array.isArray(session.results)
  )
}

function isStudyPreset(value: unknown): value is StudyPreset {
  if (!value || typeof value !== 'object') return false
  const preset = value as Partial<StudyPreset>
  return typeof preset.id === 'string' && typeof preset.name === 'string' && typeof preset.size === 'number'
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'word'
}

function escapeCsv(value: string) {
  return `"${value.replaceAll('"', '""')}"`
}
