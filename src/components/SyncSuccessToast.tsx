import { useEffect } from 'react'
import { useI18n } from '../i18n'

type SyncSuccessToastProps = {
  open: boolean
  onClose: () => void
}

export function SyncSuccessToast({ open, onClose }: SyncSuccessToastProps) {
  const t = useI18n()

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(onClose, 4000)
    return () => window.clearTimeout(timer)
  }, [onClose, open])

  if (!open) return null

  return (
    <div className="sync-success-toast" role="status" aria-live="polite">
      <span>{t('sync.firstBackupSuccess')}</span>
      <button
        type="button"
        className="sync-success-toast-dismiss icon-button"
        aria-label={t('nudge.dismiss')}
        onClick={onClose}
      >
        ×
      </button>
    </div>
  )
}
