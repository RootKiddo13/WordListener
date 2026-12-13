import { describe, expect, it } from 'vitest'
import { buildMcqOptions } from './quiz-engine'

describe('buildMcqOptions', () => {
  const pool = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']

  it('prefers distractors that were not used in earlier questions', () => {
    const used = new Set(['beta', 'gamma'])
    const options = buildMcqOptions('alpha', pool, used)
    const wrong = options.filter((option) => option !== 'alpha')

    expect(options).toContain('alpha')
    expect(wrong).toHaveLength(3)
    expect(wrong.every((option) => !used.has(option))).toBe(true)
  })

  it('reuses distractors only when the pool is too small', () => {
    const used = new Set(['beta', 'gamma', 'delta', 'epsilon', 'zeta'])
    const options = buildMcqOptions('alpha', pool, used)

    expect(options).toContain('alpha')
    expect(options.length).toBeGreaterThanOrEqual(2)
  })
})
