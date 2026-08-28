const REQUEST_SOURCE = 'wordlistener-web'
const RESPONSE_SOURCE = 'wordlistener-extension'
const REQUEST_TYPE = 'GET_EXTENSION_WORDS'
const RESPONSE_TYPE = 'EXTENSION_WORDS_RESPONSE'

export function requestExtensionWords(timeoutMs = 5000): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID()
    const timeout = window.setTimeout(() => {
      window.removeEventListener('message', handleMessage)
      reject(new Error('WordListener extension did not respond. Is it enabled on this page?'))
    }, timeoutMs)

    function handleMessage(event: MessageEvent) {
      const payload = event.data
      if (
        event.source !== window ||
        payload?.source !== RESPONSE_SOURCE ||
        payload?.type !== RESPONSE_TYPE ||
        payload?.requestId !== requestId
      ) return

      window.clearTimeout(timeout)
      window.removeEventListener('message', handleMessage)
      resolve(Array.isArray(payload.words) ? payload.words : [])
    }

    window.addEventListener('message', handleMessage)
    window.postMessage({ source: REQUEST_SOURCE, type: REQUEST_TYPE, requestId }, window.location.origin)
  })
}
