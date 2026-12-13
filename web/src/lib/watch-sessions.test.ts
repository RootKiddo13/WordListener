import { describe, expect, it } from 'vitest'
import type { WordRecord } from '../types'
import { buildWatchSessions, watchSessionHasRemainingWords, watchSessionIdForWord, youtubeThumbnailUrl, youtubeWatchUrlAt } from './watch-sessions'

function word(partial: Partial<WordRecord> & Pick<WordRecord, 'id' | 'word'>): WordRecord {
  return {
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
    ...partial,
  }
}

describe('buildWatchSessions', () => {
  it('groups saved Flow words by video', () => {
    const sessions = buildWatchSessions([
      word({
        id: 'a',
        word: 'river',
        addedAt: '2026-09-02',
        videoSource: {
          platform: 'youtube',
          videoId: 'abc123',
          title: 'Talk A',
          videoUrl: 'https://www.youtube.com/watch?v=abc123',
        },
      }),
      word({
        id: 'b',
        word: 'house',
        addedAt: '2026-09-03',
        videoSource: {
          platform: 'youtube',
          videoId: 'abc123',
          title: 'Talk A',
          videoUrl: 'https://www.youtube.com/watch?v=abc123',
        },
      }),
      word({
        id: 'c',
        word: 'focus',
        addedAt: '2026-09-04',
        videoSource: {
          platform: 'youtube',
          videoId: 'xyz789',
          title: 'Talk B',
        },
      }),
    ], (entry) => (entry.word === 'river' ? 'nehir' : ''))

    expect(sessions).toHaveLength(2)
    expect(sessions[0].videoId).toBe('xyz789')
    expect(sessions[0].wordsSaved).toBe(1)
    expect(sessions[1].wordsSaved).toBe(2)
    expect(sessions[1].words.find((entry) => entry.word === 'river')?.meaning).toBe('nehir')
  })

  it('carries favorite onto session words', () => {
    const sessions = buildWatchSessions([
      word({
        id: 'a',
        word: 'keep',
        favorite: true,
        videoSource: { platform: 'youtube', videoId: 'v1' },
      }),
    ], () => '')

    expect(sessions[0].words[0].favorite).toBe(true)
  })

  it('ignores archived words and non-video captures', () => {
    const sessions = buildWatchSessions([
      word({ id: 'a', word: 'keep', videoSource: { platform: 'youtube', videoId: 'v1' } }),
      word({ id: 'b', word: 'drop', archived: true, videoSource: { platform: 'youtube', videoId: 'v1' } }),
      word({ id: 'c', word: 'web', origin: 'web' }),
    ], () => '')

    expect(sessions).toHaveLength(1)
    expect(sessions[0].wordsSaved).toBe(1)
  })

  it('prefers the latest touched session when capture dates tie', () => {
    const sessions = buildWatchSessions([
      word({
        id: 'a',
        word: 'older',
        addedAt: '2026-09-06',
        videoSource: { platform: 'youtube', videoId: 'old-video', title: 'Older video' },
      }),
      word({
        id: 'b',
        word: 'newer',
        addedAt: '2026-09-06',
        videoSource: { platform: 'youtube', videoId: 'new-video', title: 'Newer video' },
      }),
    ], () => '')

    expect(sessions[0].videoId).toBe('new-video')
  })

  it('excludes dismissed watch sessions', () => {
    const sessions = buildWatchSessions([
      word({ id: 'a', word: 'keep', videoSource: { platform: 'youtube', videoId: 'keep-video' } }),
      word({ id: 'b', word: 'hide', videoSource: { platform: 'youtube', videoId: 'hide-video' } }),
    ], () => '', { dismissedIds: new Set(['hide-video']) })

    expect(sessions).toHaveLength(1)
    expect(sessions[0].videoId).toBe('keep-video')
  })

  it('resolves a watch session id from a word video source', () => {
    expect(watchSessionIdForWord({
      videoSource: { platform: 'youtube', videoId: 'abc123' },
    })).toBe('abc123')
    expect(watchSessionIdForWord({})).toBeNull()
  })

  it('builds a youtube thumbnail url from a video id', () => {
    expect(youtubeThumbnailUrl('abc123')).toBe('https://img.youtube.com/vi/abc123/hqdefault.jpg')
    expect(youtubeThumbnailUrl('bad/id')).toBe('')
  })

  it('builds a youtube url at a timestamp', () => {
    expect(youtubeWatchUrlAt('abc123', '', 48)).toBe('https://www.youtube.com/watch?v=abc123&t=48s')
    expect(youtubeWatchUrlAt('bad/id', 'https://www.youtube.com/watch?v=abc123', 51)).toBe('https://www.youtube.com/watch?v=abc123&t=51s')
    expect(youtubeWatchUrlAt('abc123', '', 0)).toBe('')
  })
})

describe('watchSessionHasRemainingWords', () => {
  const words = [
    word({ id: 'a', word: 'keep', videoSource: { platform: 'youtube', videoId: 'v1' } }),
    word({ id: 'b', word: 'drop', videoSource: { platform: 'youtube', videoId: 'v1' } }),
    word({ id: 'c', word: 'other', videoSource: { platform: 'youtube', videoId: 'v2' } }),
  ]

  it('is true while the session still has an active word', () => {
    expect(watchSessionHasRemainingWords(words, 'v1', new Set(['b']))).toBe(true)
  })

  it('is false after the last remaining word is excluded', () => {
    expect(watchSessionHasRemainingWords(words, 'v1', new Set(['a', 'b']))).toBe(false)
  })

  it('ignores already archived words', () => {
    expect(watchSessionHasRemainingWords([
      word({ id: 'a', word: 'keep', archived: true, videoSource: { platform: 'youtube', videoId: 'v1' } }),
    ], 'v1')).toBe(false)
  })
})
