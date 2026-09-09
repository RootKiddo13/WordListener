import type { WordRecord } from '../types'
import { parseAddedAt } from '../library'

export type WatchSessionWord = {
  id: string
  word: string
  meaning: string
  addedAt: string
  favorite: boolean
  timestampSeconds?: number
}

export type WatchSession = {
  id: string
  videoId: string
  title: string
  videoUrl: string
  platform: string
  lastWatchedAt: string
  wordsSaved: number
  words: WatchSessionWord[]
}

type SessionAccumulator = WatchSession & {
  lastSortIndex: number
}

function addedAtTimestamp(value: string): number {
  const parsed = parseAddedAt(value)
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime()
}

function sessionKey(word: WordRecord): string {
  const videoId = word.videoSource?.videoId?.trim()
  if (videoId) return videoId
  const videoUrl = word.videoSource?.videoUrl?.trim()
  if (videoUrl) return videoUrl
  return word.videoSource?.platform?.trim() || 'unknown'
}

export function watchSessionIdForWord(word: Pick<WordRecord, 'videoSource'>): string | null {
  if (!word.videoSource?.platform) return null
  return sessionKey(word as WordRecord)
}

export function watchSessionHasRemainingWords(
  words: WordRecord[],
  sessionId: string,
  excludingWordIds?: ReadonlySet<string>,
): boolean {
  return words.some((word) => {
    if (!word.videoSource?.platform || word.archived || excludingWordIds?.has(word.id)) return false
    return sessionKey(word) === sessionId
  })
}

function sessionTitle(word: WordRecord, key: string): string {
  const title = word.videoSource?.title?.trim()
  if (title) return title
  if (word.videoSource?.videoId) return `YouTube · ${word.videoSource.videoId}`
  return key
}

function sessionUrl(word: WordRecord): string {
  const direct = word.videoSource?.videoUrl?.trim()
  if (direct) return direct
  const videoId = word.videoSource?.videoId?.trim()
  if (videoId) return `https://www.youtube.com/watch?v=${videoId}`
  return ''
}

export function youtubeThumbnailUrl(videoId: string): string {
  const id = videoId.trim()
  if (!id || id.includes('/') || id.includes('?')) return ''
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`
}

export function youtubeWatchUrlAt(videoId: string, videoUrl: string, timestampSeconds?: number): string {
  if (timestampSeconds === undefined || !Number.isFinite(timestampSeconds) || timestampSeconds <= 0) return ''
  const t = Math.floor(timestampSeconds)
  const id = videoId.trim()
  if (id && !id.includes('/') && !id.includes('?')) {
    return `https://www.youtube.com/watch?v=${id}&t=${t}s`
  }
  const base = videoUrl.trim()
  if (!base) return ''
  try {
    const url = new URL(base)
    url.searchParams.set('t', `${t}s`)
    return url.toString()
  } catch {
    return ''
  }
}

export function buildWatchSessions(
  words: WordRecord[],
  meaningOf: (word: WordRecord) => string,
  options?: { dismissedIds?: ReadonlySet<string> },
): WatchSession[] {
  const dismissedIds = options?.dismissedIds
  const grouped = new Map<string, SessionAccumulator>()

  words.forEach((word, wordIndex) => {
    if (!word.videoSource?.platform || word.archived) return

    const key = sessionKey(word)
    const existing = grouped.get(key)
    const entry: WatchSessionWord = {
      id: word.id,
      word: word.word,
      meaning: meaningOf(word),
      addedAt: word.addedAt,
      favorite: word.favorite,
      timestampSeconds: word.videoSource.timestampSeconds,
    }

    if (!existing) {
      grouped.set(key, {
        id: key,
        videoId: word.videoSource.videoId?.trim() || key,
        title: sessionTitle(word, key),
        videoUrl: sessionUrl(word),
        platform: word.videoSource.platform,
        lastWatchedAt: word.addedAt,
        wordsSaved: 1,
        words: [entry],
        lastSortIndex: wordIndex,
      })
      return
    }

    existing.lastSortIndex = Math.max(existing.lastSortIndex, wordIndex)

    if (!existing.words.some((candidate) => candidate.id === word.id)) {
      existing.words.push(entry)
      existing.wordsSaved += 1
    }

    if (addedAtTimestamp(word.addedAt) >= addedAtTimestamp(existing.lastWatchedAt)) {
      existing.lastWatchedAt = word.addedAt
    }

    const nextTitle = word.videoSource.title?.trim()
    if (nextTitle && (!existing.title || existing.title.startsWith('YouTube ·'))) {
      existing.title = nextTitle
    }

    const nextUrl = sessionUrl(word)
    if (nextUrl && !existing.videoUrl) {
      existing.videoUrl = nextUrl
    }
  })

  return [...grouped.values()]
    .map(({ lastSortIndex: _lastSortIndex, ...session }) => ({
      ...session,
      words: [...session.words].sort((a, b) => a.word.localeCompare(b.word, 'en')),
    }))
    .filter((session) => !dismissedIds?.has(session.id))
    .sort((left, right) => {
      const leftIndex = grouped.get(left.id)?.lastSortIndex ?? 0
      const rightIndex = grouped.get(right.id)?.lastSortIndex ?? 0
      if (rightIndex !== leftIndex) return rightIndex - leftIndex
      return addedAtTimestamp(right.lastWatchedAt) - addedAtTimestamp(left.lastWatchedAt)
    })
}
