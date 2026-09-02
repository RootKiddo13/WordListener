import type { SyncMeta } from './types'
import { SYNC_META_STORAGE_KEY } from './types'

const DEVICE_ID_KEY = 'wordlistener.device-id.v1'

export function getOrCreateDeviceId(): string {
  try {
    const stored = localStorage.getItem(DEVICE_ID_KEY)
    if (stored) return stored
  } catch {
    // ignore
  }

  const deviceId = crypto.randomUUID()
  try {
    localStorage.setItem(DEVICE_ID_KEY, deviceId)
  } catch {
    // ignore
  }
  return deviceId
}

export function loadSyncMeta(): SyncMeta {
  const deviceId = getOrCreateDeviceId()
  try {
    const stored = localStorage.getItem(SYNC_META_STORAGE_KEY)
    if (!stored) return { deviceId, lastSyncedAt: null, lastRevision: null }

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object') {
      return { deviceId, lastSyncedAt: null, lastRevision: null }
    }

    const candidate = parsed as Partial<SyncMeta>
    return {
      deviceId: typeof candidate.deviceId === 'string' ? candidate.deviceId : deviceId,
      lastSyncedAt: typeof candidate.lastSyncedAt === 'string' ? candidate.lastSyncedAt : null,
      lastRevision: typeof candidate.lastRevision === 'number' ? candidate.lastRevision : null,
    }
  } catch {
    return { deviceId, lastSyncedAt: null, lastRevision: null }
  }
}

export function saveSyncMeta(meta: SyncMeta) {
  localStorage.setItem(SYNC_META_STORAGE_KEY, JSON.stringify(meta))
}

export function hasLocalUserData(): boolean {
  const keys = [
    'wordlistener.library.v1',
    'wordlistener.study-sessions.v1',
    'wordlistener.learning-scores.v1',
    'wordlistener.study-presets.v1',
    'wordlistener.learning-goals.v1',
  ]

  return keys.some((key) => {
    try {
      return Boolean(localStorage.getItem(key))
    } catch {
      return false
    }
  })
}
