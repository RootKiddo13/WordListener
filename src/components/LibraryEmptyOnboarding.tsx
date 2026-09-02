import extensionIcon from '../assets/extension-icon.png'
import { useI18n } from '../i18n'
import { ExtensionOnboardingPanel } from './ExtensionOnboardingPanel'

type LibraryEmptyOnboardingProps = {
  onSync: () => Promise<void>
  onExplore: () => void
  onAddWord: () => void
  onOpenTranslator: () => void
  extensionWordCount?: number
  syncing?: boolean
}

export function LibraryEmptyOnboarding({
  onSync,
  onExplore,
  onAddWord,
  onOpenTranslator,
  extensionWordCount = 0,
  syncing = false,
}: LibraryEmptyOnboardingProps) {
  const t = useI18n()

  return (
    <section className="library-empty-onboarding" aria-labelledby="library-empty-title">
      <div className="library-empty-onboarding-hero">
        <img src={extensionIcon} alt="" className="library-empty-onboarding-icon" />
        <div className="library-empty-onboarding-copy">
          <h2 id="library-empty-title">{t('library.emptyExtensionTitle')}</h2>
          <p>{t('library.emptyExtensionBody')}</p>
        </div>
      </div>

      <ExtensionOnboardingPanel
        variant="hero"
        onSync={onSync}
        extensionWordCount={extensionWordCount}
        syncing={syncing}
      />

      <div className="library-empty-onboarding-alt">
        <span className="library-empty-onboarding-alt-label">{t('library.emptyOrTry')}</span>
        <div className="library-empty-onboarding-alt-actions">
          <button type="button" className="secondary-button" onClick={onExplore}>
            {t('library.emptyExplore')}
          </button>
          <button type="button" className="secondary-button" onClick={onAddWord}>
            {t('library.emptyAddWord')}
          </button>
          <button type="button" className="text-link" onClick={onOpenTranslator}>
            {t('library.emptyTranslator')}
          </button>
        </div>
      </div>
    </section>
  )
}
