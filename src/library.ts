import type { CaptureSource, InboxStatus, NewWordInput, VideoSource, WordOrigin, WordRecord } from './types'
import { normalizeWordIntelligence } from './intelligence'
import { formatMeaningText, isMeaningFallback, meaningEchoesWord } from './meaning'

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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'bırakmak' },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'başarmak' },
    translation: 'başarmak',
    detailedMeaning: 'to succeed in reaching a particular goal or standard.',
    detailedMeaningTranslations: {
      Turkish: 'belirli bir hedefe veya standarda ulaşmayı başarmak.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'kabul etmek' },
    translation: 'kabul etmek',
    detailedMeaning: 'to accept or admit that something exists or is true.',
    detailedMeaningTranslations: {
      Turkish: 'bir şeyin var olduğunu veya doğru olduğunu kabul etmek.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'yeterli' },
    translation: 'yeterli',
    detailedMeaning: 'good enough for a particular purpose or need.',
    detailedMeaningTranslations: {
      Turkish: 'belirli bir amaç veya ihtiyaç için yeterince iyi.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'ayarlamak' },
    translation: 'ayarlamak',
    detailedMeaning: 'to change something slightly to make it work better.',
    detailedMeaningTranslations: {
      Turkish: 'daha iyi çalışması için bir şeyi hafifçe değiştirmek.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'benimsemek' },
    translation: 'benimsemek',
    detailedMeaning: 'to start to use a particular method, idea, or plan.',
    detailedMeaningTranslations: {
      Turkish: 'belirli bir yöntemi, fikri veya planı kullanmaya başlamak.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'ilerlemek' },
    translation: 'ilerlemek',
    detailedMeaning: 'to develop or improve something successfully.',
    detailedMeaningTranslations: {
      Turkish: 'bir şeyi başarıyla geliştirmek veya ilerletmek.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'etkilemek' },
    translation: 'etkilemek',
    detailedMeaning: 'to cause a change in someone or something.',
    detailedMeaningTranslations: {
      Turkish: 'birinde veya bir şeyde değişikliğe yol açmak.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'tahsis etmek' },
    translation: 'tahsis etmek',
    detailedMeaning: 'to officially give something to someone or for a particular purpose.',
    detailedMeaningTranslations: {
      Turkish: 'bir şeyi resmi olarak birine veya belirli bir amaca vermek.',
    },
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
    meaningLanguage: 'English',
    meaningTranslations: { Turkish: 'analiz etmek' },
    translation: 'analiz etmek',
    detailedMeaning: 'to examine something carefully in order to understand it.',
    detailedMeaningTranslations: {
      Turkish: 'anlamak için bir şeyi dikkatle incelemek.',
    },
    examples: ['The report analyses recent changes in the market.'],
    synonyms: ['examine', 'study', 'inspect'],
    note: '',
    archived: false,
    favorite: false,
  },
]

function isMissingTranslation(value: string | undefined, word: string) {
  const text = value?.trim() ?? ''
  if (!text) return true
  return meaningEchoesWord(text, word, 'Turkish') || meaningEchoesWord(text, word, 'English')
}

export function hydrateSeedTranslations(word: WordRecord): WordRecord {
  const seed = seedWords.find((candidate) => (
    candidate.id === word.id || candidate.word.toLocaleLowerCase() === word.word.toLocaleLowerCase()
  ))
  if (!seed) return word

  const translation = isMissingTranslation(word.translation, word.word)
    ? (seed.translation ?? word.translation ?? '')
    : word.translation
  const meaningTranslations = {
    ...(seed.meaningTranslations ?? {}),
    ...(word.meaningTranslations ?? {}),
  }
  if (isMissingTranslation(meaningTranslations.Turkish, word.word) && seed.meaningTranslations?.Turkish) {
    meaningTranslations.Turkish = seed.meaningTranslations.Turkish
  }
  const detailedMeaningTranslations = {
    ...(seed.detailedMeaningTranslations ?? {}),
    ...(word.detailedMeaningTranslations ?? {}),
  }
  if (!detailedMeaningTranslations.Turkish?.trim() && seed.detailedMeaningTranslations?.Turkish) {
    detailedMeaningTranslations.Turkish = seed.detailedMeaningTranslations.Turkish
  }
  const otherMeaningTranslations = {
    ...(seed.otherMeaningTranslations ?? {}),
    ...(word.otherMeaningTranslations ?? {}),
  }

  return {
    ...word,
    translation,
    meaningTranslations,
    detailedMeaning: word.detailedMeaning?.trim() || seed.detailedMeaning || word.detailedMeaning,
    detailedMeaningTranslations,
    otherMeaningTranslations,
  }
}

export function loadLibrary(): WordRecord[] {
  try {
    const stored = localStorage.getItem(LIBRARY_STORAGE_KEY)
    if (!stored) return seedWords.map((word) => normalizeWordIntelligence(word))

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return seedWords.map((word) => normalizeWordIntelligence(word))

    return parsed.filter(isWordRecord).map((word) => normalizeWordIntelligence(hydrateSeedTranslations({
      ...word,
      inboxStatus: word.inboxStatus ?? 'dismissed',
      tags: word.tags ?? [],
      translation: word.translation ?? '',
      otherMeanings: word.otherMeanings ?? [],
      origin: word.origin ?? 'web',
    })))
  } catch {
    return seedWords.map((word) => normalizeWordIntelligence(word))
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
      const nextVideoSource = pickLatestVideoSource(existingWord.videoSource, extensionWord.videoSource)
      // Backfill content that earlier imports left as placeholders: a re-sync
      // should repair meaning/examples once the extension has real data.
      const incomingMeaning = isPlaceholderMeaning(extensionWord.meaning) ? '' : extensionWord.meaning
      const nextMeaning = isPlaceholderMeaning(existingWord.meaning) && incomingMeaning
        ? incomingMeaning
        : existingWord.meaning
      const nextTranslation = existingWord.translation?.trim()
        ? existingWord.translation
        : extensionWord.translation
      const nextExamples = existingWord.examples.length ? existingWord.examples : extensionWord.examples
      if (
        existingWord.origin !== 'extension'
        || existingWord.source !== nextSource
        || existingWord.videoSource !== nextVideoSource
        || existingWord.meaning !== nextMeaning
        || existingWord.translation !== nextTranslation
        || existingWord.examples !== nextExamples
      ) {
        words[existingIndex] = {
          ...existingWord,
          origin: 'extension',
          source: nextSource,
          meaning: nextMeaning,
          translation: nextTranslation,
          examples: nextExamples,
          ...(nextVideoSource ? { videoSource: nextVideoSource } : {}),
        }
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

export {
  type ImportApplyResult,
  type ImportPreview,
  type ImportPreviewItem,
  type ImportStatus,
  exportLibraryCsv,
  exportLibraryJson,
  importPreviewItems,
  previewJsonImport,
} from './backup'

export function downloadTextFile(content: string | Uint8Array, filename: string, mimeType: string) {
  const blob = new Blob([content as BlobPart], { type: mimeType })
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
    meaning: input.meaning.trim() ? formatMeaningText(input.meaning, 'English') : 'meaning not added yet',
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

function normalizeVideoSource(value: unknown): VideoSource | undefined {
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  const platform = typeof row.platform === 'string' ? row.platform.trim() : ''
  if (!platform) return undefined

  const timestamp = Number(row.timestampSeconds)
  return {
    platform,
    videoId: typeof row.videoId === 'string' ? row.videoId : undefined,
    videoUrl: typeof row.videoUrl === 'string' ? row.videoUrl : undefined,
    title: typeof row.title === 'string' ? row.title : undefined,
    timestampSeconds: Number.isFinite(timestamp) ? timestamp : undefined,
    cueText: typeof row.cueText === 'string' ? row.cueText : undefined,
  }
}

function pickLatestVideoSource(
  existing: WordRecord['videoSource'],
  incoming: WordRecord['videoSource'],
) {
  const incomingId = incoming?.videoId?.trim()
  const existingId = existing?.videoId?.trim()
  if (incomingId && incomingId !== existingId) return incoming
  return existing || incoming
}

/** Determines which surface a word was captured from, for the Library badge. */
export function captureSourceOf(word: Pick<WordRecord, 'origin' | 'videoSource'>): CaptureSource {
  if (word.videoSource && typeof word.videoSource.platform === 'string' && word.videoSource.platform) {
    return 'flow'
  }
  return word.origin === 'extension' ? 'extension' : 'web'
}

function isPlaceholderMeaning(value: string) {
  return !value.trim() || isMeaningFallback(value)
}

function normalizeExtensionWord(value: unknown): WordRecord | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const word = typeof row.word === 'string' ? row.word.trim() : ''
  if (!word) return null

  const rawExamples = Array.isArray(row.examples)
    ? row.examples.filter((example): example is string => typeof example === 'string')
    : typeof row.example === 'string' && row.example.trim()
      ? [row.example.trim()]
      : []
  const examples = rawExamples.filter((example) => example.trim() && !isMeaningFallback(example))

  // The sentence the word was captured from (Flow subtitle cue or page
  // selection) is the most authentic example available — surface it first.
  const sourceSentence = typeof row.sourceSentence === 'string' ? row.sourceSentence.trim() : ''
  if (sourceSentence && !isMeaningFallback(sourceSentence)
    && !examples.some((example) => example.trim().toLocaleLowerCase() === sourceSentence.toLocaleLowerCase())) {
    examples.unshift(sourceSentence)
  }

  const rawMeaning = typeof row.meaning === 'string'
    ? row.meaning.trim()
    : typeof row.translation === 'string'
      ? row.translation.trim()
      : ''
  const meaning = isMeaningFallback(rawMeaning) ? '' : rawMeaning
  const rawTranslation = typeof row.translation === 'string' ? row.translation.trim() : meaning
  const translation = isMeaningFallback(rawTranslation) ? '' : rawTranslation
  const videoSource = normalizeVideoSource(row.videoSource)
  const createdAt = typeof row.created_at === 'number'
    ? new Date(row.created_at).toISOString()
    : typeof row.created_at === 'string' && row.created_at
      ? parseAddedAt(row.created_at).toISOString()
      : new Date().toISOString()

  return normalizeWordIntelligence({
    id: `extension-${slugify(word)}`,
    word,
    pronunciation: typeof row.pronunciation === 'string' ? row.pronunciation : '',
    partOfSpeech: typeof row.partOfSpeech === 'string' ? row.partOfSpeech : 'word',
    cefr: isCefrLevel(row.cefr) ? row.cefr : 'B1',
    source: sourceFromUrl(row.sourceUrl),
    addedAt: createdAt,
    // No fabricated fallback here: an empty meaning lets the app's own
    // translation pipeline fill in the real meaning of the word.
    meaning,
    translation,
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
    ...(videoSource ? { videoSource } : {}),
  })
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'word'
}
