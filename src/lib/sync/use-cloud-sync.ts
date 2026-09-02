import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { hasLocalUserData, loadSyncMeta } from '../storage/local-store'
import {
  applyRemoteSnapshot,
  buildSnapshotFromParts,
  mergeSnapshots,
  persistSnapshot,
} from '../storage/snapshot'
import type { AppDataSnapshot, AppStateParts } from '../storage/types'
import {
  fetchRemoteSyncState,
  markSyncSuccess,
  pushRemoteSyncState,
  SyncRevisionConflict,
  type RemoteSyncState,
} from './sync-service'

export type SyncConflictChoice = 'use-local' | 'use-remote' | 'merge'

export type SyncStatus = {
  state: 'idle' | 'syncing' | 'error' | 'offline'
  lastSyncedAt: string | null
  error: string | null
}

type UseCloudSyncOptions = {
  getState: () => AppStateParts
  applyState: (state: AppStateParts) => void
  enabled?: boolean
  onFirstSyncSuccess?: () => void
}

const PUSH_DEBOUNCE_MS = 4000

export function useCloudSync({ getState, applyState, enabled = true, onFirstSyncSuccess }: UseCloudSyncOptions) {
  const { user, loading: authLoading } = useAuth()
  const [status, setStatus] = useState<SyncStatus>({
    state: 'idle',
    lastSyncedAt: loadSyncMeta().lastSyncedAt,
    error: null,
  })
  const [pendingConflict, setPendingConflict] = useState<RemoteSyncState | null>(null)
  const pushTimerRef = useRef<number | null>(null)
  const syncingRef = useRef(false)
  const initializedUserRef = useRef<string | null>(null)

  const applyRemote = useCallback((remote: AppDataSnapshot) => {
    const next = applyRemoteSnapshot(remote, getState())
    persistSnapshot(remote)
    applyState(next)
  }, [applyState, getState])

  const pushLocal = useCallback(async (userId: string, expectedRevision: number | null) => {
    const snapshot = buildSnapshotFromParts(getState())
    const remote = await pushRemoteSyncState(userId, snapshot, expectedRevision)
    markSyncSuccess(remote)
    setStatus({
      state: navigator.onLine ? 'idle' : 'offline',
      lastSyncedAt: remote.updatedAt,
      error: null,
    })
    return remote
  }, [getState])

  const syncNow = useCallback(async () => {
    if (!user || !enabled || syncingRef.current) return
    if (!navigator.onLine) {
      setStatus((current) => ({ ...current, state: 'offline' }))
      return
    }

    syncingRef.current = true
    setStatus((current) => ({ ...current, state: 'syncing', error: null }))

    try {
      const meta = loadSyncMeta()
      await pushLocal(user.id, meta.lastRevision)
    } catch (error) {
      if (error instanceof SyncRevisionConflict) {
        setPendingConflict(error.remote)
        setStatus((current) => ({ ...current, state: 'error', error: 'sync.conflict' }))
      } else {
        setStatus((current) => ({
          ...current,
          state: 'error',
          error: error instanceof Error ? error.message : 'sync.failed',
        }))
      }
    } finally {
      syncingRef.current = false
    }
  }, [enabled, pushLocal, user])

  const resolveConflict = useCallback(async (choice: SyncConflictChoice) => {
    if (!user || !pendingConflict) return

    setStatus((current) => ({ ...current, state: 'syncing', error: null }))

    try {
      if (choice === 'use-remote') {
        applyRemote(pendingConflict.payload)
        markSyncSuccess(pendingConflict)
      } else if (choice === 'use-local') {
        await pushLocal(user.id, pendingConflict.revision)
      } else {
        const merged = mergeSnapshots(getState(), pendingConflict.payload)
        const snapshot = buildSnapshotFromParts(merged)
        persistSnapshot(snapshot)
        applyState(merged)
        await pushLocal(user.id, pendingConflict.revision)
      }

      setPendingConflict(null)
      setStatus((current) => ({
        ...current,
        state: navigator.onLine ? 'idle' : 'offline',
        lastSyncedAt: loadSyncMeta().lastSyncedAt,
        error: null,
      }))
    } catch (error) {
      setStatus((current) => ({
        ...current,
        state: 'error',
        error: error instanceof Error ? error.message : 'sync.failed',
      }))
    }
  }, [applyRemote, applyState, getState, pendingConflict, pushLocal, user])

  const initializeForUser = useCallback(async (userId: string) => {
    if (syncingRef.current) return
    syncingRef.current = true
    setStatus((current) => ({ ...current, state: 'syncing', error: null }))

    try {
      const remote = await fetchRemoteSyncState(userId)
      const meta = loadSyncMeta()
      const hadLocalData = hasLocalUserData()

      if (!remote) {
        await pushLocal(userId, null)
        setPendingConflict(null)
        if (hadLocalData) onFirstSyncSuccess?.()
        return
      }

      if (!meta.lastSyncedAt && hasLocalUserData()) {
        setPendingConflict(remote)
        setStatus((current) => ({ ...current, state: 'idle', error: null }))
        return
      }

      if (!meta.lastSyncedAt || new Date(remote.updatedAt).getTime() > new Date(meta.lastSyncedAt).getTime()) {
        applyRemote(remote.payload)
        markSyncSuccess(remote)
      } else {
        await pushLocal(userId, meta.lastRevision)
      }

      setPendingConflict(null)
      setStatus({
        state: navigator.onLine ? 'idle' : 'offline',
        lastSyncedAt: loadSyncMeta().lastSyncedAt,
        error: null,
      })
    } catch (error) {
      setStatus((current) => ({
        ...current,
        state: 'error',
        error: error instanceof Error ? error.message : 'sync.failed',
      }))
    } finally {
      syncingRef.current = false
    }
  }, [applyRemote, onFirstSyncSuccess, pushLocal])

  useEffect(() => {
    if (authLoading || !enabled) return

    if (!user) {
      initializedUserRef.current = null
      setPendingConflict(null)
      setStatus((current) => ({ ...current, state: 'idle', error: null }))
      return
    }

    if (initializedUserRef.current === user.id) return
    initializedUserRef.current = user.id
    void initializeForUser(user.id)
  }, [authLoading, enabled, initializeForUser, user])

  useEffect(() => {
    if (!user || !enabled) return

    const schedulePush = () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current)
      pushTimerRef.current = window.setTimeout(() => {
        void syncNow()
      }, PUSH_DEBOUNCE_MS)
    }

    const handleOnline = () => {
      setStatus((current) => ({ ...current, state: 'idle' }))
      void syncNow()
    }

    const handleOffline = () => {
      setStatus((current) => ({ ...current, state: 'offline' }))
    }

    window.addEventListener('wordlistener:data-changed', schedulePush)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current)
      window.removeEventListener('wordlistener:data-changed', schedulePush)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [enabled, syncNow, user])

  return {
    status,
    pendingConflict,
    syncNow,
    resolveConflict,
    dismissConflict: () => setPendingConflict(null),
  }
}

export function notifyDataChanged() {
  window.dispatchEvent(new Event('wordlistener:data-changed'))
}
