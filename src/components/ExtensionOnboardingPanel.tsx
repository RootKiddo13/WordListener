import { useState } from 'react'

import { useI18n } from '../i18n'

import { ExtensionBridgeError, requestExtensionWords } from '../extension-bridge'
import { getExtensionStoreUrl } from '../lib/extension-store'



type ExtensionOnboardingPanelProps = {

  onSync: () => Promise<void>

  extensionWordCount?: number

  variant?: 'settings' | 'hero'

  storeUrl?: string | null

  syncing?: boolean

}



export function ExtensionOnboardingPanel({

  onSync,

  extensionWordCount = 0,

  variant = 'settings',

  storeUrl: storeUrlProp = null,

  syncing = false,

}: ExtensionOnboardingPanelProps) {

  const t = useI18n()

  const storeUrl = storeUrlProp ?? getExtensionStoreUrl()

  const [checking, setChecking] = useState(false)

  const [status, setStatus] = useState<'idle' | 'connected' | 'missing'>('idle')

  const [message, setMessage] = useState('')

  const busy = checking || syncing



  async function checkExtension() {

    setChecking(true)

    setMessage('')

    try {

      const words = await requestExtensionWords(3000)

      setStatus(words.length ? 'connected' : 'missing')

      setMessage(words.length ? t('extension.connected', { count: words.length }) : t('ext.none'))

    } catch (error) {

      setStatus('missing')

      setMessage(error instanceof ExtensionBridgeError && error.code === 'reloaded' ? t('ext.reloaded') : t('ext.fail'))

    } finally {

      setChecking(false)

    }

  }



  return (

    <section className={`extension-onboarding extension-onboarding--${variant}`}>

      <ol className="extension-onboarding-steps">

        <li>

          {storeUrl ? (

            <>

              <a href={storeUrl} target="_blank" rel="noreferrer" className="extension-onboarding-link">

                {t('extension.install')}

              </a>

              {' — '}

              {t('extension.stepInstallShort')}

            </>

          ) : (

            t('extension.stepInstall')

          )}

        </li>

        <li>{t('extension.stepPin')}</li>

        <li>{t('extension.stepBrowse')}</li>

        <li>{t('extension.stepSync')}</li>

      </ol>

      <div className="extension-onboarding-actions">

        {storeUrl && (

          <a

            href={storeUrl}

            target="_blank"

            rel="noreferrer"

            className={variant === 'hero' ? 'add-button extension-onboarding-install' : 'secondary-button extension-onboarding-install'}

          >

            {t('extension.install')}

          </a>

        )}

        <button type="button" className="secondary-button" onClick={() => void checkExtension()} disabled={busy}>

          {checking ? t('filter.syncing') : t('extension.testConnection')}

        </button>

        <button type="button" className="add-button" onClick={() => void onSync()} disabled={busy}>

          {syncing ? t('filter.syncing') : t('extension.syncNow')}

        </button>

      </div>

      {extensionWordCount > 0 && (

        <p className="muted-copy">{t('extension.inLibrary', { count: extensionWordCount })}</p>

      )}

      {message && <p className={`extension-onboarding-status extension-onboarding-status--${status}`}>{message}</p>}

    </section>

  )

}

