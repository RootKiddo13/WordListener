import { describe, expect, it } from 'vitest'
import { isSupabaseConfigured } from '../supabase'

describe('supabase config', () => {
  it('reports whether env vars are present', () => {
    expect(typeof isSupabaseConfigured()).toBe('boolean')
  })
})
