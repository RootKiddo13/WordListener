const AZURE_ENDPOINT = 'https://api.cognitive.microsofttranslator.com/translate'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => { raw += chunk })
    req.on('end', () => resolve(raw))
    req.on('error', reject)
  })
}

function sendJson(res, status, body) {
  res.statusCode = status
  for (const [key, value] of Object.entries(CORS)) res.setHeader(key, value)
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function translateAzure(text, source, target) {
  const key = process.env.AZURE_TRANSLATOR_KEY
  if (!key) return ''

  const params = new URLSearchParams({ 'api-version': '3.0', to: target })
  if (source && source !== 'auto') params.set('from', source)

  const headers = {
    'Content-Type': 'application/json',
    'Ocp-Apim-Subscription-Key': key,
  }
  if (process.env.AZURE_TRANSLATOR_REGION) {
    headers['Ocp-Apim-Subscription-Region'] = process.env.AZURE_TRANSLATOR_REGION
  }

  const azureResponse = await fetch(`${AZURE_ENDPOINT}?${params}`, {
    method: 'POST',
    headers,
    body: JSON.stringify([{ Text: text }]),
  })
  if (!azureResponse.ok) return ''

  const data = await azureResponse.json()
  const translation = data?.[0]?.translations?.[0]?.text
  return typeof translation === 'string' ? translation.trim() : ''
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

async function handleTranslate(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    for (const [key, value] of Object.entries(CORS)) res.setHeader(key, value)
    res.end()
    return
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON' })
    return
  }

  const text = String(payload.text || '').trim()
  if (!text) {
    sendJson(res, 400, { error: 'Missing text' })
    return
  }

  const source = languageCode(payload.sourceLanguage || payload.source)
  const target = languageCode(payload.targetLanguage || payload.target || 'tr')

  let translation = ''
  let provider = ''

  try {
    translation = await translateAzure(text, source, target)
    if (translation) provider = 'azure'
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
    sendJson(res, 502, { error: 'No translation provider returned a result' })
    return
  }

  sendJson(res, 200, { translation, provider, detectedSource: source })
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

async function handleTts(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    for (const [key, value] of Object.entries(CORS)) res.setHeader(key, value)
    res.end()
    return
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const requestUrl = new URL(req.url, 'http://localhost')
  const text = String(requestUrl.searchParams.get('text') || '').trim()
  const tl = String(requestUrl.searchParams.get('tl') || 'en').trim() || 'en'
  if (!text) {
    sendJson(res, 400, { error: 'Missing text' })
    return
  }

  const googleUrl = buildGoogleTtsUrl(text.slice(0, 200), tl)

  try {
    const googleResponse = await fetch(googleUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
      },
    })

    if (!googleResponse.ok) {
      sendJson(res, 502, { error: `Google TTS HTTP ${googleResponse.status}` })
      return
    }

    const body = Buffer.from(await googleResponse.arrayBuffer())
    res.statusCode = 200
    for (const [key, value] of Object.entries(CORS)) res.setHeader(key, value)
    res.setHeader('Content-Type', googleResponse.headers.get('content-type') || 'audio/mpeg')
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.end(body)
  } catch {
    sendJson(res, 502, { error: 'TTS proxy failed' })
  }
}

function attachMiddleware(middlewares) {
  middlewares.use('/api/translate', (req, res, next) => {
    void handleTranslate(req, res).catch(next)
  })
  middlewares.use('/api/tts', (req, res, next) => {
    void handleTts(req, res).catch(next)
  })
}

export function azureTranslateProxy() {
  return {
    name: 'azure-translate-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}
