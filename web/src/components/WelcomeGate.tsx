import { useState } from 'react'
import { SiX } from 'react-icons/si'
import logoIcon from '../assets/logo-icon.png'
import { useAuth } from '../auth/AuthProvider'
import { useI18n } from '../i18n'

type WelcomeGateProps = {
  onSignIn: () => void
  onContinueGuest: () => void
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2C6.48 2 2 6.58 2 12.26c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.48 0-.24-.01-.87-.01-1.7-2.78.62-3.37-1.36-3.37-1.36-.45-1.18-1.12-1.5-1.12-1.5-.92-.64.07-.63.07-.63 1.02.07 1.55 1.07 1.55 1.07.9 1.57 2.36 1.12 2.94.86.09-.67.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.32.1-2.74 0 0 .84-.27 2.75 1.05A9.2 9.2 0 0 1 12 6.84c.85.004 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.42.2 2.48.1 2.74.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.8 0 .27.18.59.69.48A10.03 10.03 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
    </svg>
  )
}

export function WelcomeGate({ onSignIn, onContinueGuest }: WelcomeGateProps) {
  const t = useI18n()
  const { configured, signInWithOAuth } = useAuth()
  const [error, setError] = useState('')

  async function handleOAuth(provider: 'google' | 'github' | 'x') {
    setError('')
    const result = await signInWithOAuth(provider)
    if (result === 'auth.notConfigured') setError(t('auth.notConfigured'))
    else if (result) setError(result)
  }

  return (
    <section className="auth-page welcome-page">
      <div className="auth-shell">
        <div className="auth-brand auth-reveal auth-reveal--1">
          <img src={logoIcon} alt="" className="auth-logo" />
          <h1>{t('welcome.title')}</h1>
          <p className="auth-hero-copy">{t('welcome.body')}</p>
        </div>

        {!configured && (
          <p className="auth-alert auth-reveal auth-reveal--2">{t('auth.notConfigured')}</p>
        )}

        <div className="welcome-actions auth-reveal auth-reveal--3">
          <button
            type="button"
            className="auth-primary-button"
            onClick={onSignIn}
          >
            <span>{t('welcome.signIn')}</span>
            <span aria-hidden="true">→</span>
          </button>

          <div className="auth-social-row">
            <button
              type="button"
              className="auth-social-button"
              disabled={!configured}
              onClick={() => void handleOAuth('google')}
            >
              <GoogleIcon />
              <span>{t('auth.googleShort')}</span>
            </button>
            <button
              type="button"
              className="auth-social-button"
              disabled={!configured}
              onClick={() => void handleOAuth('github')}
            >
              <GitHubIcon />
              <span>{t('auth.github')}</span>
            </button>
            <button
              type="button"
              className="auth-social-button"
              disabled={!configured}
              onClick={() => void handleOAuth('x')}
            >
              <SiX aria-hidden="true" />
              <span>{t('auth.x')}</span>
            </button>
          </div>

          {error && <p className="auth-error auth-error--center">{error}</p>}

          <button
            type="button"
            className="text-link welcome-guest-link"
            onClick={onContinueGuest}
          >
            {t('welcome.continueGuest')}
          </button>
        </div>

        <p className="auth-legal auth-reveal auth-reveal--5">
          {t('auth.termsPrefix')}{' '}
          <a href="#" onClick={(event) => event.preventDefault()}>{t('auth.termsOfService')}</a>
          {' '}{t('auth.termsAnd')}{' '}
          <a href="#" onClick={(event) => event.preventDefault()}>{t('auth.privacyPolicy')}</a>.
        </p>
      </div>
    </section>
  )
}
