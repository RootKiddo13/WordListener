const FIRST_SYNC_TOAST_KEY = 'wl_first_sync_toast_shown'

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export function shouldShowFirstSyncToast(): boolean {
  return storageGet(FIRST_SYNC_TOAST_KEY) !== '1'
}

export function markFirstSyncToastShown() {
  storageSet(FIRST_SYNC_TOAST_KEY, '1')
}
