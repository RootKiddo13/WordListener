const WELCOME_DISMISSED_KEY = 'wl_welcome_dismissed'

export function isWelcomeDismissed(): boolean {
  try {
    return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissWelcome() {
  try {
    localStorage.setItem(WELCOME_DISMISSED_KEY, '1')
  } catch {
    // ignore
  }
}
