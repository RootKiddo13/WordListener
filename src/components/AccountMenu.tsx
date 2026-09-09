import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useI18n } from '../i18n'
import { AnimatedReveal } from './AnimatedReveal'

type AccountMenuProps = {
  onOpenAuth: () => void
  onOpenAccountSettings?: () => void
  onSyncNow?: () => void
  syncLabel?: string
  syncBusy?: boolean
  showNotBackedUp?: boolean
  backupWarning?: boolean
}

export function AccountMenu({
  onOpenAuth,
  onOpenAccountSettings,
  onSyncNow,
  syncLabel,
  syncBusy = false,
  showNotBackedUp = false,
  backupWarning = false,
}: AccountMenuProps) {
  const t = useI18n()
  const { user, signOut, loading } = useAuth()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const displayName = useMemo(() => {
    if (!user) return t('auth.guest')
    return user.user_metadata?.full_name
      || user.email?.split('@')[0]
      || t('auth.account')
  }, [t, user])

  const initials = useMemo(() => displayName.slice(0, 1).toUpperCase(), [displayName])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function closeMenu() {
    setOpen(false)
  }

  function handleOpenAuth() {
    closeMenu()
    onOpenAuth()
  }

  function handleOpenAccountSettings() {
    closeMenu()
    onOpenAccountSettings?.()
  }

  function handleSyncNow() {
    closeMenu()
    onSyncNow?.()
  }

  async function handleSignOut() {
    closeMenu()
    await signOut()
  }

  if (loading) {
    return (
      <div className="profile-card">
        <div className="avatar">{initials}</div>
        <div className="profile-copy profile-copy--compact">
          <strong>{displayName}</strong>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="profile-card profile-card--menu" ref={rootRef}>
        <button
          type="button"
          className="profile-trigger"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={t('aria.profileMenu')}
          onClick={() => setOpen((isOpen) => !isOpen)}
        >
          <div className="avatar">{initials}</div>
          <div className="profile-copy profile-copy--compact">
            <strong>{displayName}</strong>
            {showNotBackedUp && (
              <span className={`profile-not-backed-up${backupWarning ? ' profile-not-backed-up--warn' : ''}`}>
                {t('auth.notBackedUp')}
              </span>
            )}
          </div>
          <span className="profile-chevron" aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>

        <AnimatedReveal show={open} variant="popoverUp" className="profile-dropdown" role="menu">
            <div className="profile-dropdown-header">
              <strong>{displayName}</strong>
              <span>{t('auth.guestMode')}</span>
            </div>
            <button
              type="button"
              className="profile-dropdown-item"
              role="menuitem"
              onClick={handleOpenAuth}
            >
              {t('auth.signIn')}
            </button>
        </AnimatedReveal>
      </div>
    )
  }

  return (
    <div className="profile-card profile-card--menu" ref={rootRef}>
      <button
        type="button"
        className="profile-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('aria.profileMenu')}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <div className="avatar">{initials}</div>
        <div className="profile-copy profile-copy--compact">
          <strong>{displayName}</strong>
        </div>
        <span className="profile-chevron" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      <AnimatedReveal show={open} variant="popoverUp" className="profile-dropdown" role="menu">
          <div className="profile-dropdown-header">
            <strong>{displayName}</strong>
            {user.email && <span className="profile-dropdown-email">{user.email}</span>}
            <span className="profile-dropdown-sync">{t('auth.signedIn')}</span>
            {syncLabel && <span className="profile-dropdown-sync">{syncLabel}</span>}
          </div>

          {onSyncNow && (
            <button
              type="button"
              className="profile-dropdown-item"
              role="menuitem"
              disabled={syncBusy}
              onClick={handleSyncNow}
            >
              {t('sync.now')}
            </button>
          )}

          {onOpenAccountSettings && (
            <button
              type="button"
              className="profile-dropdown-item"
              role="menuitem"
              onClick={handleOpenAccountSettings}
            >
              {t('settings.syncTitle')}
            </button>
          )}

          <button
            type="button"
            className="profile-dropdown-item profile-dropdown-item--danger"
            role="menuitem"
            onClick={() => void handleSignOut()}
          >
            {t('auth.signOut')}
          </button>
      </AnimatedReveal>
    </div>
  )
}
