const AZURE_ENDPOINT = 'https://api.cognitive.microsofttranslator.com/translate'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function buildGoogleTtsUrl(text, tl) {
  const params = new URLSearchParams({
    ie: 'UTF-8',
    q: text,
    tl,
    client: 'tw-ob',
  })
  return `https://translate.google.com/translate_tts?${params}`
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

function languageCode(language) {
  const codes = {
    English: 'en',
    Turkish: 'tr',
    German: 'de',
    Spanish: 'es',
    French: 'fr',
    Italian: 'it',
  }
  const value = String(language || '').trim()
  return codes[value] || value.toLowerCase() || 'en'
}

async function handleTts(request) {
  if (request.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405)
  }

  const requestUrl = new URL(request.url)
  const text = String(requestUrl.searchParams.get('text') || '').trim()
  const tl = String(requestUrl.searchParams.get('tl') || 'en').trim() || 'en'
  if (!text) return json({ error: 'Missing text' }, 400)

  const googleResponse = await fetch(buildGoogleTtsUrl(text.slice(0, 200), tl), {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Referer: 'https://translate.google.com/',
    },
  })

  if (!googleResponse.ok) {
    return json({ error: `Google TTS HTTP ${googleResponse.status}` }, 502)
  }

  return new Response(googleResponse.body, {
    status: 200,
    headers: {
      'Content-Type': googleResponse.headers.get('content-type') || 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400',
      ...CORS_HEADERS,
    },
  })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const requestUrl = new URL(request.url)
    if (requestUrl.pathname.endsWith('/tts') && request.method === 'GET') {
      return handleTts(request)
    }

    if (request.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405)
    }
    if (!env.AZURE_TRANSLATOR_KEY) {
      return json({ error: 'Azure translator is not configured' }, 503)
    }

    let payload
    try {
      payload = await request.json()
    } catch {
      return json({ error: 'Invalid JSON' }, 400)
    }

    const text = String(payload?.text || '').trim()
    if (!text) return json({ error: 'Missing text' }, 400)

    const source = languageCode(payload.sourceLanguage || payload.source || '')
    const target = languageCode(payload.targetLanguage || payload.target || 'tr')
    const params = new URLSearchParams({ 'api-version': '3.0', to: target })
    if (source && source !== 'auto') params.set('from', source)

    const azureResponse = await fetch(`${AZURE_ENDPOINT}?${params}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key': env.AZURE_TRANSLATOR_KEY,
        ...(env.AZURE_TRANSLATOR_REGION
          ? { 'Ocp-Apim-Subscription-Region': env.AZURE_TRANSLATOR_REGION }
          : {}),
      },
      body: JSON.stringify([{ Text: text }]),
    })

    if (!azureResponse.ok) {
      return json({ error: `Azure HTTP ${azureResponse.status}` }, 502)
    }

    const data = await azureResponse.json()
    const translation = data?.[0]?.translations?.[0]?.text
    const detectedSource = data?.[0]?.detectedLanguage?.language || source
    if (typeof translation !== 'string' || !translation.trim()) {
      return json({ error: 'Azure returned no translation' }, 502)
    }

    return json({
      translation: translation.trim(),
      provider: 'azure',
      detectedSource,
    })
  },
}
