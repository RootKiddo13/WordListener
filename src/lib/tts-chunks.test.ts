import { describe, expect, it } from 'vitest'
import { TTS_MAX_CHARS, splitTtsText } from './tts-chunks'

describe('splitTtsText', () => {
  it('returns a single chunk when text fits the limit', () => {
    expect(splitTtsText('Hello there.')).toEqual(['Hello there.'])
  })

  it('splits on sentence boundaries without exceeding the limit', () => {
    const first = 'A'.repeat(120) + '.'
    const second = 'B'.repeat(120) + '.'
    const chunks = splitTtsText(`${first} ${second}`)
    expect(chunks).toEqual([first, second])
    expect(chunks.every((chunk) => chunk.length <= TTS_MAX_CHARS)).toBe(true)
  })

  it('splits oversized sentences by words', () => {
    const words = Array.from({ length: 80 }, () => 'word').join(' ')
    const chunks = splitTtsText(words)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((chunk) => chunk.length <= TTS_MAX_CHARS)).toBe(true)
    expect(chunks.join(' ')).toBe(words)
  })
})
