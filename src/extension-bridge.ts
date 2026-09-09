const REQUEST_SOURCE = 'wordlistener-web'
const RESPONSE_SOURCE = 'wordlistener-extension'
const REQUEST_TYPE = 'GET_EXTENSION_WORDS'
const RESPONSE_TYPE = 'EXTENSION_WORDS_RESPONSE'
const DELETE_TYPE = 'DELETE_EXTENSION_WORDS'
const DELETE_RESPONSE_TYPE = 'DELETE_EXTENSION_WORDS_RESPONSE'
const TRANSLATE_TYPE = 'TRANSLATE_TEXT'
const TRANSLATE_RESPONSE_TYPE = 'TRANSLATE_TEXT_RESPONSE'
const FLOW_WORD_SAVED_TYPE = 'FLOW_WORD_SAVED'
const REPOST_INTERVAL_MS = 700

export type ExtensionBridgeErrorCode = 'timeout' | 'reloaded' | 'storage'

export class ExtensionBridgeError extends Error {
  code: ExtensionBridgeErrorCode

  constructor(code: ExtensionBridgeErrorCode) {
    super(`WordListener extension bridge error: ${code}`)
    this.name = 'ExtensionBridgeError'
    this.code = code
  }
}

export function requestExtensionWords(timeoutMs = 5000): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID()

    const post = () => {
      window.postMessage({ source: REQUEST_SOURCE, type: REQUEST_TYPE, requestId }, window.location.origin)
    }

    const cleanup = () => {
      window.clearTimeout(timeout)
      window.clearInterval(repostTimer)
      window.removeEventListener('message', handleMessage)
    }

    const timeout = window.setTimeout(() => {
      cleanup()
      reject(new ExtensionBridgeError('timeout'))
    }, timeoutMs)

    // The content script may register late (or a message may get lost during
    // page transitions), so keep re-posting until we get an answer or time out.
    // Responses are matched by requestId, so duplicates are harmless.
    const repostTimer = window.setInterval(post, REPOST_INTERVAL_MS)

    function handleMessage(event: MessageEvent) {
      const payload = event.data
      if (
        event.source !== window ||
        payload?.source !== RESPONSE_SOURCE ||
        payload?.type !== RESPONSE_TYPE ||
        payload?.requestId !== requestId
      ) return

      cleanup()
      if (payload.error) {
        reject(new ExtensionBridgeError(payload.error === 'reloaded' ? 'reloaded' : 'storage'))
        return
      }
      resolve(Array.isArray(payload.words) ? payload.words : [])
    }

    window.addEventListener('message', handleMessage)
    post()
  })
}

/** Listen for Flow saves pushed by the extension while this site is open. */
export function subscribeToFlowWordSaved(onWord: (word: unknown) => void): () => void {
  const handleMessage = (event: MessageEvent) => {
    const payload = event.data
    if (event.source !== window || payload?.source !== RESPONSE_SOURCE || payload?.type !== FLOW_WORD_SAVED_TYPE) return
    onWord(payload.word)
  }

  window.addEventListener('message', handleMessage)
  return () => window.removeEventListener('message', handleMessage)
}

/** Ask the installed extension to remove saved words. Resolves false if unavailable. */
export function requestExtensionDelete(words: string[], timeoutMs = 4000): Promise<boolean> {
  const keys = [...new Set(words.map((word) => word.trim()).filter(Boolean))]
  if (!keys.length) return Promise.resolve(true)

  return new Promise((resolve) => {
    const requestId = crypto.randomUUID()

    const post = () => {
      window.postMessage({
        source: REQUEST_SOURCE,
        type: DELETE_TYPE,
        requestId,
        words: keys,
      }, window.location.origin)
    }

    const cleanup = () => {
      window.clearTimeout(timeout)
      window.clearInterval(repostTimer)
      window.removeEventListener('message', handleMessage)
    }

    const timeout = window.setTimeout(() => {
      cleanup()
      resolve(false)
    }, timeoutMs)

    const repostTimer = window.setInterval(post, REPOST_INTERVAL_MS)

    function handleMessage(event: MessageEvent) {
      const payload = event.data
      if (
        event.source !== window
        || payload?.source !== RESPONSE_SOURCE
        || payload?.type !== DELETE_RESPONSE_TYPE
        || payload?.requestId !== requestId
      ) return

      cleanup()
      resolve(payload.ok === true)
    }

    window.addEventListener('message', handleMessage)
    post()
  })
}

let extensionTranslateState: 'unknown' | 'up' | 'down' = 'unknown'

/** Ask the installed extension to translate via its Azure proxy + cache. Returns '' if unavailable. */
export function requestExtensionTranslation(options: {
  text: string
  sourceLanguage: string
  targetLanguage: string
  timeoutMs?: number
  signal?: AbortSignal
}): Promise<string> {
  const { text, sourceLanguage, targetLanguage, timeoutMs = 8000, signal } = options
  const q = text.trim()
  if (!q || extensionTranslateState === 'down') return Promise.resolve('')

  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve('')
      return
    }

    const requestId = crypto.randomUUID()
    let settled = false

    const finish = (value: string) => {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      window.removeEventListener('message', handleMessage)
      signal?.removeEventListener('abort', onAbort)
      if (value) extensionTranslateState = 'up'
      else if (extensionTranslateState === 'unknown') extensionTranslateState = 'down'
      resolve(value)
    }

    const onAbort = () => finish('')

    const timeout = window.setTimeout(() => finish(''), timeoutMs)

    function handleMessage(event: MessageEvent) {
      const payload = event.data
      if (
        event.source !== window ||
        payload?.source !== RESPONSE_SOURCE ||
        payload?.type !== TRANSLATE_RESPONSE_TYPE ||
        payload?.requestId !== requestId
      ) return

      if (payload.ok && typeof payload.translation === 'string' && payload.translation.trim()) {
        finish(payload.translation.trim())
        return
      }
      // Extension answered but could not translate — keep trying later words.
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      window.removeEventListener('message', handleMessage)
      signal?.removeEventListener('abort', onAbort)
      extensionTranslateState = 'up'
      resolve('')
    }

    signal?.addEventListener('abort', onAbort, { once: true })
    window.addEventListener('message', handleMessage)
    // Single shot — do not retry; each post would fire a real translation request.
    window.postMessage({
      source: REQUEST_SOURCE,
      type: TRANSLATE_TYPE,
      requestId,
      text: q,
      sourceLanguage,
      targetLanguage,
    }, window.location.origin)
  })
}
