import { describe, expect, it } from 'vitest'
import {
  formatAudioClock,
  globalPassageTime,
  locatePassageTime,
  type PassageAudioTrack,
} from './passage-audio'

const track: PassageAudioTrack = {
  chunks: [
    { url: 'a', duration: 10 },
    { url: 'b', duration: 20 },
    { url: 'c', duration: 5 },
  ],
  duration: 35,
}

describe('passage audio helpers', () => {
  it('formats clock values', () => {
    expect(formatAudioClock(0)).toBe('0:00')
    expect(formatAudioClock(65)).toBe('1:05')
  })

  it('locates chunk offsets across the timeline', () => {
    expect(locatePassageTime(track, 0)).toEqual({ index: 0, offset: 0 })
    expect(locatePassageTime(track, 12)).toEqual({ index: 1, offset: 2 })
    expect(locatePassageTime(track, 34)).toEqual({ index: 2, offset: 4 })
  })

  it('converts chunk time back to global time', () => {
    expect(globalPassageTime(track, 1, 2)).toBe(12)
  })
})
