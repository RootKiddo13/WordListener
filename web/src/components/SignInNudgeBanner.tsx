import { useI18n, type MessageKey } from '../i18n'
import type { SignInNudgeKind } from '../lib/sign-in-nudge'

type SignInNudgeBannerProps = {
  kind: SignInNudgeKind
  count?: number
  onSignIn: () => void
  onDismiss: () => void
}

function messageKeys(kind: SignInNudgeKind): { title: MessageKey; body: MessageKey } {
  switch (kind) {
    case 'study':
      return { title: 'nudge.studyTitle', body: 'nudge.studyBody' }
    case 'extension':
      return { title: 'nudge.extensionTitle', body: 'nudge.extensionBody' }
    case 'weekly':
      return { title: 'nudge.weeklyTitle', body: 'nudge.weeklyBody' }
    default:
      return { title: 'nudge.signInTitle', body: 'nudge.signInBody' }
  }
}

export function SignInNudgeBanner({ kind, count, onSignIn, onDismiss }: SignInNudgeBannerProps) {
  const t = useI18n()
  const keys = messageKeys(kind)
  const vars = count !== undefined ? { count } : undefined

  return (
    <div className="sign-in-nudge" role="region" aria-label={t(keys.title, vars)}>
      <div className="sign-in-nudge-copy">
        <strong>{t(keys.title, vars)}</strong>
        <span>{t(keys.body, vars)}</span>
      </div>
      <div className="sign-in-nudge-actions">
        <button type="button" className="sign-in-nudge-cta" onClick={onSignIn}>
          {t('auth.signIn')}
        </button>
        <button
          type="button"
          className="sign-in-nudge-dismiss icon-button"
          aria-label={t('nudge.dismiss')}
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
    </div>
  )
}
