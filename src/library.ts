import type { InboxStatus, NewWordInput, WordOrigin, WordRecord } from './types'
import { normalizeWordIntelligence } from './intelligence'

export function parseAddedAt(value: string) {
  if (/^\d+$/.test(value)) return new Date(Number(value))
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (dateOnly) return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed
}

export function localDateStamp(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const LIBRARY_STORAGE_KEY = 'wordlistener.library.v1'
export const MANUAL_ORDER_STORAGE_KEY = 'wordlistener.library.order.v1'

const seedWords: WordRecord[] = [
  {
    id: 'abandon',
    word: 'abandon',
    pronunciation: '/əˈbændən/',
    partOfSpeech: 'verb',
    cefr: 'B2',
    source: 'youtube.com',
    addedAt: '2024-05-12',
    meaning: 'abandon',
    translation: 'bırakmak',
    detailedMeaning: 'to leave someone or something completely, especially when this is not planned.',
    detailedMeaningTranslations: {
      Turkish: 'özellikle bu planlanmadığında, birisini veya bir şeyi tamamen bırakmak.',
    },
    otherMeanings: ['to give up or stop supporting something'],
    otherMeaningTranslations: {
      Turkish: ['bir şeyden vazgeçmek veya desteklemeyi bırakmak'],
    },
    examples: [
      'The hikers had to abandon their plan because of the weather.',
      'She felt abandoned by her friends.',
      'The project was abandoned due to lack of funding.',
    ],
    synonyms: ['desert', 'leave', 'forsake', 'give up', 'renounce'],
    note: 'Often used in passive: be abandoned (e.g. The house was abandoned.)',
    archived: false,
    favorite: true,
  },
  {
    id: 'achieve',
    word: 'achieve',
    pronunciation: '/əˈtʃiːv/',
    partOfSpeech: 'verb',
    cefr: 'B1',
    source: 'Article',
    addedAt: '2024-05-11',
    meaning: 'to succeed in reaching a particular goal or standard.',
    examples: ['She worked hard to achieve her goal.'],
    synonyms: ['accomplish', 'attain', 'reach'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'acknowledge',
    word: 'acknowledge',
    pronunciation: '/əkˈnɒlɪdʒ/',
    partOfSpeech: 'verb',
    cefr: 'B2',
    source: 'youtube.com',
    addedAt: '2024-05-10',
    meaning: 'to accept or admit that something exists or is true.',
    examples: ['He acknowledged that the work was difficult.'],
    synonyms: ['accept', 'admit', 'recognize'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'adequate',
    word: 'adequate',
    pronunciation: '/ˈædɪkwət/',
    partOfSpeech: 'adjective',
    cefr: 'C1',
    source: 'Podcast',
    addedAt: '2024-05-10',
    meaning: 'good enough for a particular purpose or need.',
    examples: ['The room was small but adequate for one person.'],
    synonyms: ['sufficient', 'enough', 'acceptable'],
    note: '',
    archived: false,
    favorite: true,
  },
  {
    id: 'adjust',
    word: 'adjust',
    pronunciation: '/əˈdʒʌst/',
    partOfSpeech: 'verb',
    cefr: 'B1',
    source: 'Article',
    addedAt: '2024-05-09',
    meaning: 'to change something slightly to make it work better.',
    examples: ['You can adjust the brightness from the settings.'],
    synonyms: ['adapt', 'alter', 'modify'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'adopt',
    word: 'adopt',
    pronunciation: '/əˈdɒpt/',
    partOfSpeech: 'verb',
    cefr: 'B2',
    source: 'youtube.com',
    addedAt: '2024-05-09',
    meaning: 'to start to use a particular method, idea, or plan.',
    examples: ['The team adopted a more flexible approach.'],
    synonyms: ['embrace', 'accept', 'take on'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'advance',
    word: 'advance',
    pronunciation: '/ədˈvɑːns/',
    partOfSpeech: 'verb',
    cefr: 'B2',
    source: 'Podcast',
    addedAt: '2024-05-08',
    meaning: 'to develop or improve something successfully.',
    examples: ['The research advanced our understanding of the subject.'],
    synonyms: ['progress', 'develop', 'promote'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'affect',
    word: 'affect',
    pronunciation: '/əˈfekt/',
    partOfSpeech: 'verb',
    cefr: 'B1',
    source: 'Article',
    addedAt: '2024-05-08',
    meaning: 'to cause a change in someone or something.',
    examples: ['The weather can affect your mood.'],
    synonyms: ['influence', 'change', 'impact'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'allocate',
    word: 'allocate',
    pronunciation: '/ˈæləkeɪt/',
    partOfSpeech: 'verb',
    cefr: 'C1',
    source: 'Document',
    addedAt: '2024-05-07',
    meaning: 'to officially give something to someone or for a particular purpose.',
    examples: ['We need to allocate more time to testing.'],
    synonyms: ['assign', 'distribute', 'apportion'],
    note: '',
    archived: false,
    favorite: false,
  },
  {
    id: 'analyse',
    word: 'analyse',
    pronunciation: '/ˈænəlaɪz/',
    partOfSpeech: 'verb',
    cefr: 'C1',
    source: 'Article',
    addedAt: '2024-05-07',
    meaning: 'to examine something carefully in order to understand it.',
    examples: ['The report analyses recent changes in the market.'],
    synonyms: ['examine', 'study', 'inspect'],
    note: '',
    archived: false,
    favorite: false,
  },
]

export function loadLibrary(): WordRecord[] {
  try {
    const stored = localStorage.getItem(LIBRARY_STORAGE_KEY)
    if (!stored) return seedWords.map(normalizeWordIntelligence)

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return seedWords.map(normalizeWordIntelligence)

    return parsed.filter(isWordRecord).map((word) => normalizeWordIntelligence({
      ...word,
      inboxStatus: word.inboxStatus ?? 'dismissed',
      tags: word.tags ?? [],
      translation: word.translation ?? '',
      otherMeanings: word.otherMeanings ?? [],
      origin: word.origin ?? 'web',
    }))
  } catch {
    return seedWords.map(normalizeWordIntelligence)
  }
}

export function saveLibrary(words: WordRecord[]) {
  localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(words))
}

export function loadManualOrder(): string[] {
  try {
    const stored = localStorage.getItem(MANUAL_ORDER_STORAGE_KEY)
    if (!stored) return []

    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function saveManualOrder(order: string[]) {
  localStorage.setItem(MANUAL_ORDER_STORAGE_KEY, JSON.stringify(order))
}

export type ExtensionMergeResult = {
  words: WordRecord[]
  importedIds: string[]
  updatedIds: string[]
}

export function mergeExtensionWords(existingWords: WordRecord[], rawWords: unknown[]): ExtensionMergeResult {
  const words = existingWords.map((word) => ({ ...word }))
  const importedIds: string[] = []
  const updatedIds: string[] = []

  for (const rawWord of rawWords) {
    const extensionWord = normalizeExtensionWord(rawWord)
    if (!extensionWord) continue

    const existingIndex = words.findIndex((word) => word.word.toLocaleLowerCase() === extensionWord.word.toLocaleLowerCase())
    if (existingIndex >= 0) {
      const existingWord = words[existingIndex]
      const nextSource = existingWord.source || extensionWord.source
      if (existingWord.origin !== 'extension' || existingWord.source !== nextSource) {
        words[existingIndex] = { ...existingWord, origin: 'extension', source: nextSource }
        updatedIds.push(words[existingIndex].id)
      }
      continue
    }

    words.push(extensionWord)
    importedIds.push(extensionWord.id)
  }

  return { words, importedIds, updatedIds }
}

export function applyManualOrder(words: WordRecord[], order: string[]) {
  const wordsById = new Map(words.map((word) => [word.id, word]))
  const orderedWords = order.flatMap((id) => {
    const word = wordsById.get(id)
    if (!word) return []
    wordsById.delete(id)
    return [word]
  })

  return [...orderedWords, ...wordsById.values()]
}

export type ImportStatus = 'new' | 'existing' | 'archived' | 'invalid'

export type ImportPreviewItem = {
  status: ImportStatus
  record?: WordRecord
  label: string
  reason?: string
}

export type ImportPreview = {
  items: ImportPreviewItem[]
  error?: string
}

export type ImportResult = {
  words: WordRecord[]
  addedIds: string[]
  restoredIds: string[]
}

export function previewJsonImport(json: string, existingWords: WordRecord[]): ImportPreview {
  let parsed: unknown

  try {
    parsed = JSON.parse(json)
  } catch {
    return { items: [], error: 'This file is not valid JSON.' }
  }

  const records = getImportRecords(parsed)
  if (!records) {
    return { items: [], error: 'Use a WordListener JSON export or a JSON array of word records.' }
  }

  const previewWords = [...existingWords]
  return {
    items: records.map((value, index) => {
      const record = normalizeImportedWord(value, index)
      if (!record) {
        return {
          status: 'invalid',
          label: `Record ${index + 1}`,
          reason: 'Missing a valid word or contains unsupported field values.',
        }
      }

      const existing = findMatchingWord(record, previewWords)
      if (existing) {
        return {
          status: existing.archived ? 'archived' : 'existing',
          record,
          label: record.word,
          reason: existing.archived ? 'Already archived in this Library.' : 'Already exists in this Library.',
        }
      }

      previewWords.push(record)
      return {
        status: record.archived ? 'archived' : 'new',
        record,
        label: record.word,
      }
    }),
  }
}

export function importPreviewItems(
  preview: ImportPreview,
  existingWords: WordRecord[],
  restoreArchived: boolean,
): ImportResult {
  const words = [...existingWords]
  const addedIds: string[] = []
  const restoredIds: string[] = []

  for (const item of preview.items) {
    if (!item.record || item.status === 'invalid') continue

    const existing = findMatchingWord(item.record, words)
    if (existing) {
      if (existing.archived && restoreArchived) {
        const existingIndex = words.findIndex((word) => word.id === existing.id)
        words[existingIndex] = { ...existing, archived: false }
        restoredIds.push(existing.id)
      }
      continue
    }

    const record = restoreArchived && item.status === 'archived'
      ? { ...item.record, archived: false }
      : item.record
    words.push(record)
    addedIds.push(record.id)
  }

  return { words, addedIds, restoredIds }
}

export function exportLibraryJson(words: WordRecord[]) {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), words }, null, 2)
}

export function exportLibraryCsv(words: WordRecord[]) {
  const headers = ['id', 'word', 'pronunciation', 'partOfSpeech', 'cefr', 'source', 'addedAt', 'meaning', 'translation', 'otherMeanings', 'examples', 'synonyms', 'note', 'archived', 'favorite', 'inboxStatus', 'tags', 'origin']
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
    String(word.favorite),
    word.inboxStatus ?? 'dismissed',
    JSON.stringify(word.tags ?? []),
    word.origin ?? 'web',
  ])

  return [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n')
}

export function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function createWordRecord(input: NewWordInput): WordRecord {
  const normalizedWord = input.word.trim()
  const cefr = input.cefr && isCefrLevel(input.cefr) ? input.cefr : 'B1'

  return {
    id: `${normalizedWord.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
    word: normalizedWord,
    pronunciation: '',
    partOfSpeech: 'word',
    cefr,
    source: input.source.trim(),
    addedAt: localDateStamp(),
    meaning: input.meaning.trim() || 'Meaning not added yet.',
    meaningLanguage: 'English',
    meaningTranslations: {},
    examples: [],
    synonyms: [],
    note: '',
    translation: '',
    detailedMeaning: '',
    detailedMeaningTranslations: {},
    otherMeanings: [],
    otherMeaningTranslations: {},
    archived: false,
    favorite: false,
    inboxStatus: 'new',
    tags: [],
    origin: 'web',
  }
}

function isWordRecord(value: unknown): value is WordRecord {
  if (!value || typeof value !== 'object') return false

  const record = value as Partial<WordRecord>
  return (
    typeof record.id === 'string' &&
    typeof record.word === 'string' &&
    typeof record.meaning === 'string' &&
    typeof record.archived === 'boolean' &&
    typeof record.favorite === 'boolean' &&
    (record.tags === undefined || Array.isArray(record.tags)) &&
    (record.translation === undefined || typeof record.translation === 'string') &&
    (record.otherMeanings === undefined || Array.isArray(record.otherMeanings)) &&
    (record.origin === undefined || isWordOrigin(record.origin))
  )
}

function getImportRecords(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value
  if (!value || typeof value !== 'object') return null

  const records = (value as { words?: unknown }).words
  return Array.isArray(records) ? records : null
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
    favorite: candidate.favorite ?? false,
    inboxStatus: candidate.inboxStatus ?? 'dismissed',
    tags: candidate.tags ?? [],
    origin: candidate.origin ?? 'web',
  }
}

function isMeaningTranslations(value: unknown): value is Record<string, string> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as Record<string, unknown>).every((entry) => typeof entry === 'string')
}

function isOtherMeaningTranslations(value: unknown): value is Record<string, string[]> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as Record<string, unknown>).every((entry) => (
    Array.isArray(entry) && entry.every((item) => typeof item === 'string')
  ))
}

function findMatchingWord(record: WordRecord, words: WordRecord[]) {
  const normalizedWord = record.word.toLocaleLowerCase()
  return words.find((word) => word.id === record.id || word.word.toLocaleLowerCase() === normalizedWord)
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

function sourceFromUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    return new URL(value).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function normalizeExtensionWord(value: unknown): WordRecord | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const word = typeof row.word === 'string' ? row.word.trim() : ''
  if (!word) return null

  const examples = Array.isArray(row.examples)
    ? row.examples.filter((example): example is string => typeof example === 'string')
    : typeof row.example === 'string' && row.example.trim()
      ? [row.example.trim()]
      : []
  const meaning = typeof row.meaning === 'string'
    ? row.meaning.trim()
    : typeof row.translation === 'string'
      ? row.translation.trim()
      : ''
  const createdAt = typeof row.created_at === 'number'
    ? localDateStamp(new Date(row.created_at))
    : typeof row.created_at === 'string' && row.created_at
      ? localDateStamp(parseAddedAt(row.created_at))
      : localDateStamp()

  return normalizeWordIntelligence({
    id: `extension-${slugify(word)}`,
    word,
    pronunciation: typeof row.pronunciation === 'string' ? row.pronunciation : '',
    partOfSpeech: typeof row.partOfSpeech === 'string' ? row.partOfSpeech : 'word',
    cefr: isCefrLevel(row.cefr) ? row.cefr : 'B1',
    source: sourceFromUrl(row.sourceUrl),
    addedAt: createdAt,
    meaning: meaning || 'Meaning imported from WordListener extension.',
    translation: typeof row.translation === 'string' ? row.translation : meaning,
    detailedMeaning: typeof row.detailedMeaning === 'string' ? row.detailedMeaning : '',
    otherMeanings: [],
    examples,
    synonyms: Array.isArray(row.synonyms) ? row.synonyms.filter((synonym): synonym is string => typeof synonym === 'string') : [],
    note: typeof row.note === 'string' ? row.note : '',
    archived: Boolean(row.archived),
    favorite: Boolean(row.is_favorite ?? row.favorite),
    inboxStatus: 'new',
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    origin: 'extension',
  })
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'word'
}

function escapeCsv(value: string) {
  return `"${value.replaceAll('"', '""')}"`
}
