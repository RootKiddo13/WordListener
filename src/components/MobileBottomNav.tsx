import inboxIcon from '../assets/inbox-icon.png'
import explorerIcon from '../assets/explorer-icon.png'
import libraryIcon from '../assets/logo-icon.png'
import studyIcon from '../assets/study-icon.png'
import settingsIcon from '../assets/settings-icon.png'
import { useI18n } from '../i18n'

export type MobileNavTab = 'library' | 'inbox' | 'study' | 'explorer' | 'more'

type MobileBottomNavProps = {
  active: MobileNavTab
  inboxBadge?: number
  onLibrary: () => void
  onInbox: () => void
  onStudy: () => void
  onExplorer: () => void
  onMore: () => void
}

const tabs: Array<{
  id: MobileNavTab
  labelKey: 'nav.Library' | 'nav.Inbox' | 'nav.Study' | 'nav.Explorer' | 'nav.mobileMore'
  icon: string
  onClick: keyof Pick<MobileBottomNavProps, 'onLibrary' | 'onInbox' | 'onStudy' | 'onExplorer' | 'onMore'>
}> = [
  { id: 'library', labelKey: 'nav.Library', icon: libraryIcon, onClick: 'onLibrary' },
  { id: 'inbox', labelKey: 'nav.Inbox', icon: inboxIcon, onClick: 'onInbox' },
  { id: 'study', labelKey: 'nav.Study', icon: studyIcon, onClick: 'onStudy' },
  { id: 'explorer', labelKey: 'nav.Explorer', icon: explorerIcon, onClick: 'onExplorer' },
  { id: 'more', labelKey: 'nav.mobileMore', icon: settingsIcon, onClick: 'onMore' },
]

export function MobileBottomNav({
  active,
  inboxBadge = 0,
  onLibrary,
  onInbox,
  onStudy,
  onExplorer,
  onMore,
}: MobileBottomNavProps) {
  const t = useI18n()
  const handlers = { onLibrary, onInbox, onStudy, onExplorer, onMore }

  return (
    <nav className="mobile-bottom-nav" aria-label={t('aria.mobileNav')}>
      {tabs.map((tab) => {
        const isActive = active === tab.id
        const showBadge = tab.id === 'inbox' && inboxBadge > 0
        return (
          <button
            key={tab.id}
            type="button"
            className={`mobile-bottom-nav-item${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={handlers[tab.onClick]}
          >
            <span className="mobile-bottom-nav-icon-wrap">
              <img src={tab.icon} alt="" className="mobile-bottom-nav-icon" />
              {showBadge && <span className="mobile-bottom-nav-badge">{inboxBadge > 99 ? '99+' : inboxBadge}</span>}
            </span>
            <span className="mobile-bottom-nav-label">{t(tab.labelKey)}</span>
          </button>
        )
      })}
    </nav>
  )
}
