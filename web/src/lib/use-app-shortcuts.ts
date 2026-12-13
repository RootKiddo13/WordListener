import { useEffect } from 'react'

type AppShortcutHandlers = {
  onLibrarySearch?: () => void
  onEscape?: () => void
}

export function useAppShortcuts(handlers: AppShortcutHandlers, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    function onKeyDown(event: KeyboardEvent) {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
        if (event.key === 'Escape' && handlers.onEscape) {
          handlers.onEscape()
        }
        return
      }

      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        handlers.onLibrarySearch?.()
        return
      }

      if (event.key === 'Escape') {
        handlers.onEscape?.()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled, handlers.onEscape, handlers.onLibrarySearch])
}
