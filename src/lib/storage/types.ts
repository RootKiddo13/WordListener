import type { AdaptiveWordScore } from '../../learning-intelligence'
import type { LearningGoalsState } from '../learning-goals'
import type { StudyPreset } from '../../presets'
import type { UserSettings } from '../../settings'
import type { StudySession } from '../../sessions'
import type { WordRecord } from '../../types'
import type { WordListenerBackupV2 } from '../../backup'

export type AppDataSnapshot = WordListenerBackupV2 & {
  learningGoals?: LearningGoalsState
  dismissedWatchSessions?: string[]
  deletedWordIds?: string[]
  deletedWordKeys?: string[]
}

export type AppStateParts = {
  words: WordRecord[]
  manualOrder: string[]
  settings: UserSettings
  adaptiveScores: Record<string, AdaptiveWordScore>
  reviewsPaused: boolean
  sessions: StudySession[]
  presets: StudyPreset[]
  learningGoals: LearningGoalsState
  dismissedWatchSessions: string[]
  deletedWordIds: string[]
  deletedWordKeys: string[]
}

export type SyncMeta = {
  deviceId: string
  lastSyncedAt: string | null
  lastRevision: number | null
}

export const SYNC_META_STORAGE_KEY = 'wordlistener.sync-meta.v1'
