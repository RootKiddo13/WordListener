import { applyBackupImport, previewBackupImport, type ParsedBackup } from '../../backup'
import { loadAdaptiveScores, loadReviewsPaused, saveAdaptiveScores, saveReviewsPaused } from '../../learning-intelligence'
import { loadLearningGoals, saveLearningGoals } from '../learning-goals'
import { loadLibrary, loadManualOrder, saveLibrary, saveManualOrder } from '../../library'
import { loadPresets, savePresets } from '../../presets'
import { defaultSettings, loadSettings, saveSettings } from '../../settings'
import { loadSessions, saveSessions } from '../../sessions'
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
  }
}

export function loadLocalSnapshot(): AppDataSnapshot {
  const settings = loadSettings()
  return buildSnapshotFromParts({
    words: loadLibrary(),
    manualOrder: loadManualOrder(),
    settings,
    adaptiveScores: loadAdaptiveScores(),
    reviewsPaused: loadReviewsPaused(),
    sessions: loadSessions(),
    presets: loadPresets(),
    learningGoals: loadLearningGoals(settings.dailyGoalWords),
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
    restoreArchived: true,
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
    restoreArchived: true,
    mergeExisting: true,
    importLearningData: true,
    importSessionsPresets: true,
    replaceSettings: false,
  })

  return {
    words: result.words,
    manualOrder: result.manualOrder,
    settings: result.settings ?? local.settings,
    adaptiveScores: result.adaptiveScores ?? local.adaptiveScores,
    reviewsPaused: result.reviewsPaused ?? local.reviewsPaused,
    sessions: result.sessions ?? local.sessions,
    presets: result.presets ?? local.presets,
    learningGoals: remote.learningGoals ?? local.learningGoals,
  }
}

export function applyRemoteSnapshot(remote: AppDataSnapshot, current: AppStateParts): AppStateParts {
  return {
    words: remote.words,
    manualOrder: remote.manualOrder,
    settings: remote.settings ?? defaultSettings,
    adaptiveScores: remote.adaptiveScores ?? {},
    reviewsPaused: remote.reviewsPaused ?? false,
    sessions: remote.sessions ?? [],
    presets: remote.presets ?? [],
    learningGoals: remote.learningGoals ?? current.learningGoals,
  }
}

export function partsToReactState(parts: AppStateParts): AppStateParts {
  return { ...parts }
}
