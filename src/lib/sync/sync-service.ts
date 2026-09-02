import type { AppDataSnapshot } from '../storage/types'
import { getOrCreateDeviceId, loadSyncMeta, saveSyncMeta } from '../storage/local-store'
import { getSupabaseClient } from '../supabase'

export type RemoteSyncState = {
  userId: string
  payload: AppDataSnapshot
  revision: number
  updatedAt: string
  deviceId: string | null
}

type SyncRow = {
  user_id: string
  payload: AppDataSnapshot
  revision: number
  updated_at: string
  device_id: string | null
}

function isAppDataSnapshot(value: unknown): value is AppDataSnapshot {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<AppDataSnapshot>
  return candidate.version === 2 && Array.isArray(candidate.words) && Array.isArray(candidate.manualOrder)
}

export async function fetchRemoteSyncState(userId: string): Promise<RemoteSyncState | null> {
  const supabase = getSupabaseClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('user_sync_state')
    .select('user_id, payload, revision, updated_at, device_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  if (!data || !isAppDataSnapshot(data.payload)) return null

  return {
    userId: data.user_id,
    payload: data.payload,
    revision: data.revision,
    updatedAt: data.updated_at,
    deviceId: data.device_id,
  }
}

export async function pushRemoteSyncState(
  userId: string,
  payload: AppDataSnapshot,
  expectedRevision: number | null,
): Promise<RemoteSyncState> {
  const supabase = getSupabaseClient()
  if (!supabase) throw new Error('Supabase is not configured')

  const deviceId = getOrCreateDeviceId()
  const nextRevision = (expectedRevision ?? 0) + 1

  if (expectedRevision === null) {
    const { data, error } = await supabase
      .from('user_sync_state')
      .insert({
        user_id: userId,
        payload,
        revision: 1,
        device_id: deviceId,
      })
      .select('user_id, payload, revision, updated_at, device_id')
      .single()

    if (error) throw error
    return mapRow(data as SyncRow)
  }

  const { data, error } = await supabase
    .from('user_sync_state')
    .update({
      payload,
      revision: nextRevision,
      device_id: deviceId,
    })
    .eq('user_id', userId)
    .eq('revision', expectedRevision)
    .select('user_id, payload, revision, updated_at, device_id')
    .maybeSingle()

  if (error) throw error
  if (!data) {
    const conflict = await fetchRemoteSyncState(userId)
    if (conflict) throw new SyncRevisionConflict(conflict)
    throw new Error('Sync update failed')
  }

  return mapRow(data as SyncRow)
}

export class SyncRevisionConflict extends Error {
  remote: RemoteSyncState

  constructor(remote: RemoteSyncState) {
    super('sync_revision_conflict')
    this.name = 'SyncRevisionConflict'
    this.remote = remote
  }
}

export function markSyncSuccess(remote: RemoteSyncState) {
  const meta = loadSyncMeta()
  saveSyncMeta({
    ...meta,
    lastSyncedAt: remote.updatedAt,
    lastRevision: remote.revision,
  })
}

function mapRow(row: SyncRow): RemoteSyncState {
  if (!isAppDataSnapshot(row.payload)) {
    throw new Error('invalid_remote_payload')
  }

  return {
    userId: row.user_id,
    payload: row.payload,
    revision: row.revision,
    updatedAt: row.updated_at,
    deviceId: row.device_id,
  }
}
