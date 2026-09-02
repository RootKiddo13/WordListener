import { previewBackupImport } from '../../backup'
import type { AppDataSnapshot, AppStateParts } from '../storage/types'
import { mergeSnapshots, snapshotToParsedBackup } from '../storage/snapshot'

export type ConflictPreview = {
  localWords: number
  cloudWords: number
  localSessions: number
  cloudSessions: number
  mergeTotalWords: number
  mergeNewWords: number
}

export function buildConflictPreview(local: AppStateParts, remote: AppDataSnapshot): ConflictPreview {
  const localWords = local.words.filter((word) => !word.archived).length
  const cloudWords = remote.words.filter((word) => !word.archived).length
  const localSessions = local.sessions.length
  const cloudSessions = remote.sessions?.length ?? 0

  const importPreview = previewBackupImport(snapshotToParsedBackup(remote), local.words, {
    mergeExisting: true,
    restoreArchived: true,
  })

  const mergeNewWords = importPreview.items.filter((item) => item.status === 'new').length
  const merged = mergeSnapshots(local, remote)
  const mergeTotalWords = merged.words.filter((word) => !word.archived).length

  return {
    localWords,
    cloudWords,
    localSessions,
    cloudSessions,
    mergeTotalWords,
    mergeNewWords,
  }
}
