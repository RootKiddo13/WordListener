import { applyBackupImport, previewBackupImport, type ParsedBackup } from '../../backup'
import { loadAdaptiveScores, loadReviewsPaused, saveAdaptiveScores, saveReviewsPaused } from '../../learning-intelligence'
import { loadLearningGoals, saveLearningGoals } from '../learning-goals'
import { loadLibrary, loadManualOrder, saveLibrary, saveManualOrder } from '../../library'
import { loadPresets, savePresets } from '../../presets'
import { defaultSettings, loadSettings, saveSettings } from '../../settings'
import { loadSessions, saveSessions } from '../../sessions'
import {
  loadDismissedWatchSessions,
  mergeDismissedWatchSessions,
  normalizeDismissedWatchSessions,
  saveDismissedWatchSessions,
  watchSessionIdsAddedBetween,
} from '../watch-dismissed'
import {
  loadDeletedWordTombstones,
  mergeTombstones,
  applyTombstonesToWords,
  saveDeletedWordTombstones,
  normalizeTombstoneList,
} from '../deleted-words'
import type { AppDataSnapshot, AppStateParts } from './types'

export function buildSnapshotFromParts(parts: AppStateParts): AppDataSnapshot {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'wordlistener-web',
    words: parts.words,
    manualOrder: parts.manualOrder,
    settings: parts.settings,
    adaptiveScores: parts.adaptiveScores,
    reviewsPaused: parts.reviewsPaused,
    sessions: parts.sessions,
    presets: parts.presets,
    learningGoals: parts.learningGoals,
    dismissedWatchSessions: normalizeDismissedWatchSessions(parts.dismissedWatchSessions),
    deletedWordIds: normalizeTombstoneList(parts.deletedWordIds),
    deletedWordKeys: normalizeTombstoneList(parts.deletedWordKeys),
  }
}

export function loadLocalSnapshot(): AppDataSnapshot {
  const settings = loadSettings()
  const tombstones = loadDeletedWordTombstones()
  return buildSnapshotFromParts({
    words: loadLibrary(),
    manualOrder: loadManualOrder(),
    settings,
    adaptiveScores: loadAdaptiveScores(),
    reviewsPaused: loadReviewsPaused(),
    sessions: loadSessions(),
    presets: loadPresets(),
    learningGoals: loadLearningGoals(settings.dailyGoalWords),
    dismissedWatchSessions: loadDismissedWatchSessions(),
    deletedWordIds: tombstones.ids,
    deletedWordKeys: tombstones.keys,
  })
}

export function persistSnapshot(snapshot: AppDataSnapshot) {
  saveLibrary(snapshot.words)
  saveManualOrder(snapshot.manualOrder)
  if (snapshot.settings) saveSettings(snapshot.settings)
  if (snapshot.adaptiveScores) saveAdaptiveScores(snapshot.adaptiveScores)
  if (typeof snapshot.reviewsPaused === 'boolean') saveReviewsPaused(snapshot.reviewsPaused)
  if (snapshot.sessions) saveSessions(snapshot.sessions)
  if (snapshot.presets) savePresets(snapshot.presets)
  if (snapshot.learningGoals) {
    saveLearningGoals(snapshot.learningGoals)
  }
  if (snapshot.dismissedWatchSessions !== undefined) {
    saveDismissedWatchSessions(normalizeDismissedWatchSessions(snapshot.dismissedWatchSessions))
  }
  if (snapshot.deletedWordIds !== undefined || snapshot.deletedWordKeys !== undefined) {
    const current = loadDeletedWordTombstones()
    saveDeletedWordTombstones({
      ids: snapshot.deletedWordIds !== undefined ? normalizeTombstoneList(snapshot.deletedWordIds) : current.ids,
      keys: snapshot.deletedWordKeys !== undefined ? normalizeTombstoneList(snapshot.deletedWordKeys) : current.keys,
    })
  }
}

export function snapshotToParsedBackup(snapshot: AppDataSnapshot): ParsedBackup {
  return {
    version: 2,
    words: snapshot.words,
    manualOrder: snapshot.manualOrder,
    settings: snapshot.settings,
    adaptiveScores: snapshot.adaptiveScores,
    reviewsPaused: snapshot.reviewsPaused,
    sessions: snapshot.sessions,
    presets: snapshot.presets,
  }
}

export function mergeSnapshots(local: AppStateParts, remote: AppDataSnapshot): AppStateParts {
  const preview = previewBackupImport(snapshotToParsedBackup(remote), local.words, {
    mergeExisting: true,
    restoreArchived: false,
  })

  const result = applyBackupImport(preview, {
    words: local.words,
    manualOrder: local.manualOrder,
    settings: local.settings,
    adaptiveScores: local.adaptiveScores,
    reviewsPaused: local.reviewsPaused,
    sessions: local.sessions,
    presets: local.presets,
  }, {
    restoreArchived: false,
    mergeExisting: true,
    importLearningData: true,
    importSessionsPresets: true,
    replaceSettings: false,
  })

  const tombstones = mergeTombstones(
    { ids: local.deletedWordIds, keys: local.deletedWordKeys },
    { ids: remote.deletedWordIds, keys: remote.deletedWordKeys },
  )
  const words = applyTombstonesToWords(result.words, tombstones)

  return {
    words,
    manualOrder: result.manualOrder.filter((id) => words.some((word) => word.id === id)),
    settings: result.settings ?? local.settings,
    adaptiveScores: result.adaptiveScores ?? local.adaptiveScores,
    reviewsPaused: result.reviewsPaused ?? local.reviewsPaused,
    sessions: result.sessions ?? local.sessions,
    presets: result.presets ?? local.presets,
    learningGoals: remote.learningGoals ?? local.learningGoals,
    dismissedWatchSessions: mergeDismissedWatchSessions(
      local.dismissedWatchSessions,
      remote.dismissedWatchSessions,
      watchSessionIdsAddedBetween(local.words, remote.words ?? []),
    ),
    deletedWordIds: tombstones.ids,
    deletedWordKeys: tombstones.keys,
  }
}

export function applyRemoteSnapshot(remote: AppDataSnapshot, current: AppStateParts): AppStateParts {
  const remoteTombstones = remote.deletedWordIds !== undefined || remote.deletedWordKeys !== undefined
    ? { ids: normalizeTombstoneList(remote.deletedWordIds), keys: normalizeTombstoneList(remote.deletedWordKeys) }
    : { ids: current.deletedWordIds, keys: current.deletedWordKeys }
  const words = applyTombstonesToWords(remote.words, remoteTombstones)

  return {
    words,
    manualOrder: remote.manualOrder,
    settings: remote.settings ?? defaultSettings,
    adaptiveScores: remote.adaptiveScores ?? {},
    reviewsPaused: remote.reviewsPaused ?? false,
    sessions: remote.sessions ?? [],
    presets: remote.presets ?? [],
    learningGoals: remote.learningGoals ?? current.learningGoals,
    dismissedWatchSessions: remote.dismissedWatchSessions !== undefined
      ? normalizeDismissedWatchSessions(remote.dismissedWatchSessions)
      : current.dismissedWatchSessions,
    deletedWordIds: remoteTombstones.ids,
    deletedWordKeys: remoteTombstones.keys,
  }
}

export function partsToReactState(parts: AppStateParts): AppStateParts {
  return { ...parts }
}
