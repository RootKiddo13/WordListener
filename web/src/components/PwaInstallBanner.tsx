import { useI18n } from '../i18n'

type PwaInstallBannerProps = {
  onInstall: () => void
  onDismiss: () => void
}

export function PwaInstallBanner({ onInstall, onDismiss }: PwaInstallBannerProps) {
  const t = useI18n()

  return (
    <div className="pwa-install-banner" role="region" aria-label={t('pwa.installTitle')}>
      <div className="pwa-install-banner-copy">
        <strong>{t('pwa.installTitle')}</strong>
        <span>{t('pwa.installBody')}</span>
      </div>
      <div className="pwa-install-banner-actions">
        <button type="button" className="pwa-install-banner-cta" onClick={onInstall}>
          {t('pwa.install')}
        </button>
        <button
          type="button"
          className="pwa-install-banner-dismiss icon-button"
          aria-label={t('nudge.dismiss')}
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
    </div>
  )
}
