import { beforeAll, describe, expect, it } from 'vitest'
import easyFixture from '../../public/data/listening/easy.json'
import mediumFixture from '../../public/data/listening/medium.json'
import hardFixture from '../../public/data/listening/hard.json'
import {
  LISTENING_PASSAGES,
  __setEasyPassagesForTests,
  __setHardPassagesForTests,
  __setMediumPassagesForTests,
  difficultyToCefr,
  getListeningPassages,
  getPassageById,
  passageQuestionId,
  passagesForLevels,
  pickPassage,
} from './listening-passages'
import type { ListeningPassage } from './listening-passages'

function wordRangeFor(passage: ListeningPassage) {
  if (passage.cefr === 'A2') return [80, 150] as const
  if (passage.cefr === 'B1') return [100, 150] as const
  return [120, 180] as const
}

describe('listening passages', () => {
  beforeAll(() => {
    __setEasyPassagesForTests(easyFixture as ListeningPassage[])
    __setMediumPassagesForTests(mediumFixture as ListeningPassage[])
    __setHardPassagesForTests(hardFixture as ListeningPassage[])
  })

  it('ships easy, medium, and hard passages with four questions each', () => {
    const passages = getListeningPassages()
    expect(passages.length).toBeGreaterThanOrEqual(164)
    const levels = passages.map((passage) => passage.cefr)
    expect(levels.filter((level) => level === 'A2').length).toBeGreaterThanOrEqual(60)
    expect(levels.filter((level) => level === 'B1').length).toBeGreaterThanOrEqual(100)
    expect(levels.filter((level) => level === 'B2').length).toBeGreaterThanOrEqual(2)

    for (const passage of passages) {
      const words = passage.text.trim().split(/\s+/).length
      const [minWords, maxWords] = wordRangeFor(passage)
      expect(words).toBeGreaterThanOrEqual(minWords)
      expect(words).toBeLessThanOrEqual(maxWords)
      expect(passage.questions).toHaveLength(4)
      for (const question of passage.questions) {
        expect(question.choices).toHaveLength(4)
        expect(question.correctIndex).toBeGreaterThanOrEqual(0)
        expect(question.correctIndex).toBeLessThan(4)
        expect(question.choices[question.correctIndex]).toBeTruthy()
      }
    }
  })

  it('maps difficulty labels to CEFR levels', () => {
    expect(difficultyToCefr('easy')).toBe('A2')
    expect(difficultyToCefr('medium')).toBe('B1')
    expect(difficultyToCefr('hard')).toBe('B2')
  })

  it('filters by CEFR and recycles when every passage is excluded', () => {
    expect(passagesForLevels(['A1', 'C1'])).toEqual([])
    expect(passagesForLevels(['A2']).every((passage) => passage.cefr === 'A2')).toBe(true)

    const first = pickPassage(['B1'], [], () => 0)
    expect(first?.cefr).toBe('B1')
    const recycled = pickPassage(['B1'], getListeningPassages().map((passage) => passage.id), () => 0)
    expect(recycled?.cefr).toBe('B1')
  })

  it('builds synthetic question ids', () => {
    expect(passageQuestionId('a2-cafe-umbrella', 'q1')).toBe('a2-cafe-umbrella:q1')
    expect(getPassageById('a2-cafe-umbrella')?.title).toBe('The Missing Umbrella')
    expect(getPassageById('b1-remote-week')?.title).toBe('A Week at Home')
    expect(getPassageById('b2-urban-farm')?.title).toBe('The Roof Garden')
  })

  it('has no embedded passages left in code', () => {
    expect(LISTENING_PASSAGES).toHaveLength(0)
  })
})
