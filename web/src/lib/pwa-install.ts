const PWA_INSTALL_DISMISSED_KEY = 'wl_pwa_install_dismissed'

export function isPwaInstallDismissed(): boolean {
  try {
    return localStorage.getItem(PWA_INSTALL_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissPwaInstall() {
  try {
    localStorage.setItem(PWA_INSTALL_DISMISSED_KEY, '1')
  } catch {
    // ignore
  }
}
