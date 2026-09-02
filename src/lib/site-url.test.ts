import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPublicSiteUrl } from './site-url'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getPublicSiteUrl', () => {
  it('uses VITE_PUBLIC_SITE_URL without a trailing slash', () => {
    vi.stubEnv('VITE_PUBLIC_SITE_URL', 'https://app.example.com/')
    expect(getPublicSiteUrl()).toBe('https://app.example.com')
  })

  it('returns empty in node when env is unset', () => {
    vi.stubEnv('VITE_PUBLIC_SITE_URL', '')
    expect(getPublicSiteUrl()).toBe('')
  })
})
