import { useEffect } from 'react'
import { useAnimatedReveal } from '../lib/use-animated-reveal'

type ConfirmDialogProps = {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  tone?: 'danger' | 'default'
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { mounted, exiting } = useAnimatedReveal(open, 'backdrop')

  useEffect(() => {
    if (!mounted || exiting) return undefined

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mounted, exiting, onCancel])

  if (!mounted) return null

  const exitClass = exiting ? ' is-exiting' : ''

  return (
    <div
      className={`modal-backdrop reveal-surface reveal-surface--backdrop${exitClass}`}
      role="presentation"
      onClick={onCancel}
    >
      <div
        className={`confirm-dialog reveal-surface reveal-surface--dialog${tone === 'danger' ? ' confirm-dialog--danger' : ''}${exitClass}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="confirm-dialog__header">
          <h2 id="confirm-dialog-title">{title}</h2>
        </div>
        <p id="confirm-dialog-message" className="confirm-dialog__message">{message}</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="secondary-button" onClick={onCancel}>{cancelLabel}</button>
          <button
            type="button"
            className={tone === 'danger' ? 'confirm-dialog__confirm confirm-dialog__confirm--danger' : 'add-button'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
