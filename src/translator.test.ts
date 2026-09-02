import { describe, expect, it } from 'vitest'
import { isAcceptableTranslation, pickMyMemoryTranslation, sanitizeTranslationText } from './translator'

const sentencePayload = {
  responseData: {
    translatedText: 'Do you <g id="1">know what time is it?</g>',
    match: 0.96,
  },
  matches: [
    {
      segment: 'Do you <g id="1">know what time it is?</g>',
      translation: 'Do you <g id="1">know what time is it?</g>',
      match: 0.96,
    },
    {
      segment: 'Do you know what time it is now? ',
      translation: 'Peki şimdi ne saati biliyor musun? ',
      match: 0.92,
    },
  ],
}

describe('sanitizeTranslationText', () => {
  it('strips inline g tags from MyMemory output', () => {
    expect(sanitizeTranslationText('Do you <g id="1">know what time is it?</g>'))
      .toBe('Do you know what time is it?')
  })
})

describe('pickMyMemoryTranslation', () => {
  it('prefers a valid Turkish match over the broken primary response', () => {
    expect(pickMyMemoryTranslation(
      sentencePayload,
      'Do you know what time it is ?',
      'en',
      'tr',
    )).toBe('Peki şimdi ne saati biliyor musun?')
  })
})

describe('isAcceptableTranslation', () => {  it('rejects English-looking output for Turkish target', () => {
    expect(isAcceptableTranslation(
      'Do you know what time is it?',
      'Do you know what time it is ?',
      'en',
      'tr',
    )).toBe(false)
  })

  it('accepts real Turkish output', () => {
    expect(isAcceptableTranslation(
      'Saat kaç biliyor musun?',
      'Do you know what time it is ?',
      'en',
      'tr',
    )).toBe(true)
  })
})
