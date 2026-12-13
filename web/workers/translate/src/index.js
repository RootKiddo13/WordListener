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

function normalizeAzureRegion(region) {
  return String(region || '').trim().toLowerCase().replace(/\s+/g, '')
}

async function translateAzure(text, source, target, env) {
  const key = String(env.AZURE_TRANSLATOR_KEY || '').trim()
  if (!key) return { translation: '', detectedSource: source, status: 0 }

  const azureRegion = normalizeAzureRegion(env.AZURE_TRANSLATOR_REGION)
  const params = new URLSearchParams({ 'api-version': '3.0', to: target })
  if (source && source !== 'auto') params.set('from', source)

  const azureResponse = await fetch(`${AZURE_ENDPOINT}?${params}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Ocp-Apim-Subscription-Key': key,
      ...(azureRegion ? { 'Ocp-Apim-Subscription-Region': azureRegion } : {}),
    },
    body: JSON.stringify([{ Text: text }]),
  })
  if (!azureResponse.ok) {
    return { translation: '', detectedSource: source, status: azureResponse.status }
  }

  const data = await azureResponse.json()
  const translation = data?.[0]?.translations?.[0]?.text
  const detectedSource = data?.[0]?.detectedLanguage?.language || source
  return {
    translation: typeof translation === 'string' ? translation.trim() : '',
    detectedSource,
    status: azureResponse.status,
  }
}

async function translateGoogle(text, source, target) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: source === 'auto' ? 'auto' : source,
    tl: target,
    dt: 't',
    q: text,
  })
  const response = await fetch(`https://translate.googleapis.com/translate_a/single?${params}`)
  if (!response.ok) return ''
  const data = await response.json()
  if (!Array.isArray(data?.[0])) return ''
  return data[0].map((part) => (Array.isArray(part) ? part[0] : '')).filter(Boolean).join('').trim()
}

async function translateMyMemory(text, source, target) {
  const params = new URLSearchParams({
    q: text,
    langpair: `${source === 'auto' ? 'en' : source}|${target}`,
  })
  const response = await fetch(`https://api.mymemory.translated.net/get?${params}`)
  if (!response.ok) return ''
  const payload = await response.json()
  const translation = payload?.responseData?.translatedText
  if (typeof translation !== 'string' || !translation.trim()) return ''
  if (/mymemory warning|query length limit exceeded|please try again|quota|daily limit/i.test(translation)) return ''
  return translation.trim()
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

async function handleTranslate(request, env) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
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

  let translation = ''
  let provider = ''
  let detectedSource = source

  let azureStatus = 0

  try {
    const azure = await translateAzure(text, source, target, env)
    azureStatus = azure.status || 0
    if (azure.translation) {
      translation = azure.translation
      provider = 'azure'
      detectedSource = azure.detectedSource || source
    }
  } catch {
    translation = ''
  }

  if (!translation) {
    try {
      translation = await translateGoogle(text, source, target)
      if (translation) provider = 'google'
    } catch {
      translation = ''
    }
  }

  if (!translation) {
    try {
      translation = await translateMyMemory(text, source, target)
      if (translation) provider = 'mymemory'
    } catch {
      translation = ''
    }
  }

  if (!translation) {
    return json({
      error: 'No translation provider returned a result',
      azureStatus,
      hasAzureKey: Boolean(String(env.AZURE_TRANSLATOR_KEY || '').trim()),
      azureRegion: normalizeAzureRegion(env.AZURE_TRANSLATOR_REGION) || null,
    }, 502)
  }

  return json({ translation, provider, detectedSource })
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

    return handleTranslate(request, env)
  },
}
