import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getOrCreateDeviceId, hasLocalUserData, loadSyncMeta, saveSyncMeta } from './local-store'
import { SYNC_META_STORAGE_KEY } from './types'

function createStorage() {
  const store = new Map<string, string>()
  return {
    getItem(key: string) {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('local-store', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage())
  })

  it('creates and persists a device id', () => {
    const first = getOrCreateDeviceId()
    const second = getOrCreateDeviceId()
    expect(first).toBe(second)
  })

  it('tracks sync metadata', () => {
    const deviceId = getOrCreateDeviceId()
    saveSyncMeta({
      deviceId,
      lastSyncedAt: '2026-01-01T00:00:00.000Z',
      lastRevision: 3,
    })

    expect(loadSyncMeta()).toEqual({
      deviceId,
      lastSyncedAt: '2026-01-01T00:00:00.000Z',
      lastRevision: 3,
    })
  })

  it('detects whether local user data exists', () => {
    expect(hasLocalUserData()).toBe(false)
    localStorage.setItem('wordlistener.library.v1', '[]')
    expect(hasLocalUserData()).toBe(true)
    localStorage.removeItem('wordlistener.library.v1')
    localStorage.setItem(SYNC_META_STORAGE_KEY, '{}')
    expect(hasLocalUserData()).toBe(false)
  })
})
