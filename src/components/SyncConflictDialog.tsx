import { useI18n } from '../i18n'
import type { ConflictPreview } from '../lib/sync/conflict-preview'
import type { SyncConflictChoice } from '../lib/sync/use-cloud-sync'

type SyncConflictDialogProps = {
  open: boolean
  preview: ConflictPreview | null
  onResolve: (choice: SyncConflictChoice) => void
}

export function SyncConflictDialog({ open, preview, onResolve }: SyncConflictDialogProps) {
  const t = useI18n()

  if (!open) return null

  return (
    <div className="sync-conflict-backdrop" role="presentation">
      <div className="sync-conflict-dialog" role="dialog" aria-modal="true" aria-labelledby="sync-conflict-title">
        <p className="eyebrow">{t('sync.conflictEyebrow')}</p>
        <h2 id="sync-conflict-title">{t('sync.conflictTitle')}</h2>
        <p className="muted-copy">{t('sync.conflictBody')}</p>
        <div className="sync-conflict-actions">
          <button type="button" className="sync-conflict-option" onClick={() => onResolve('use-local')}>
            <strong>{t('sync.useLocal')}</strong>
            {preview && (
              <span>{t('sync.conflictLocalDetail', {
                words: preview.localWords,
                sessions: preview.localSessions,
              })}</span>
            )}
          </button>
          <button type="button" className="sync-conflict-option" onClick={() => onResolve('use-remote')}>
            <strong>{t('sync.useRemote')}</strong>
            {preview && (
              <span>{t('sync.conflictRemoteDetail', {
                words: preview.cloudWords,
                sessions: preview.cloudSessions,
              })}</span>
            )}
          </button>
          <button type="button" className="sync-conflict-option sync-conflict-option--primary" onClick={() => onResolve('merge')}>
            <strong>{t('sync.merge')}</strong>
            <span className="sync-conflict-recommended">{t('sync.conflictRecommended')}</span>
            {preview && (
              <span>{t('sync.conflictMergeDetail', {
                total: preview.mergeTotalWords,
                newWords: preview.mergeNewWords,
              })}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
