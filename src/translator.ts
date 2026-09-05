import { getCachedTranslation, setCachedTranslation } from './lib/translation-cache'
import { requestExtensionTranslation } from './extension-bridge'

type TranslationRequest = {
  text: string
  sourceLanguage: string
  targetLanguage: string
  signal?: AbortSignal
}

const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get'

export function sanitizeTranslationText(text: string) {
  return text
    .replace(/<\/?g\b[^>]*>/gi, '')
    .replace(/<\/?x\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function isMyMemoryWarning(text: string) {
  return /(?:mymemory warning|query length limit exceeded|please try again|used all available free translations|quota|daily limit)/i.test(text)
}

export function isAcceptableTranslation(
  translation: string,
  source: string,
  sourceCode: string,
  targetCode: string,
) {
  if (!translation || isMyMemoryWarning(translation)) return false
  if (/[<>]/.test(translation)) return false

  const norm = (value: string) => value.replace(/\s+/g, ' ').trim().toLowerCase()
  if (sourceCode !== targetCode && sourceCode !== 'auto' && norm(translation) === norm(source)) {
    return false
  }

  if (sourceCode !== targetCode && targetCode === 'tr' && source.split(/\s+/).length >= 2) {
    const hasTurkishChars = /[çğıöşüÇĞİÖŞÜ]/.test(translation)
    const hasTurkishWords = /\b(ve|bir|için|bu|de|da|mi|mı|mu|mü|saat|nedir)\b/i.test(translation)
    const looksAsciiSentence = /^[\x20-\x7E]+$/.test(translation) && translation.split(/\s+/).length >= 3
    if (!hasTurkishChars && !hasTurkishWords && looksAsciiSentence) return false
  }

  return true
}

function finalizeTranslation(
  raw: string,
  source: string,
  sourceCode: string,
  targetCode: string,
) {
  const translation = sanitizeTranslationText(raw)
  if (!isAcceptableTranslation(translation, source, sourceCode, targetCode)) {
    throw new Error('Translation provider returned no translation.')
  }
  return translation
}

export async function translateText({
  text,
  sourceLanguage,
  targetLanguage,
  signal,
}: TranslationRequest): Promise<string> {
  const q = text.trim()
  if (!q) throw new Error('Missing text to translate.')

  const source = languageCode(sourceLanguage)
  const target = languageCode(targetLanguage)
  const cached = getCachedTranslation(source, target, q)
  if (cached) {
    try {
      return finalizeTranslation(cached, q, source, target)
    } catch {
      /* stale/bad cache entry — refetch */
    }
  }

  const azure = await translateAzure(q, sourceLanguage, targetLanguage, signal)
  if (azure) {
    const translation = finalizeTranslation(azure, q, source, target)
    setCachedTranslation(source, target, q, translation)
    return translation
  }

  const viaExtension = await requestExtensionTranslation({
    text: q,
    sourceLanguage,
    targetLanguage,
    signal,
  })
  if (viaExtension) {
    try {
      const translation = finalizeTranslation(viaExtension, q, source, target)
      setCachedTranslation(source, target, q, translation)
      return translation
    } catch {
      /* extension returned junk — fall through */
    }
  }

  const myMemory = await translateMyMemory(q, source, target, signal)
  const translation = finalizeTranslation(myMemory, q, source, target)
  setCachedTranslation(source, target, q, translation)
  return translation
}

async function translateAzure(
  text: string,
  sourceLanguage: string,
  targetLanguage: string,
  signal?: AbortSignal,
) {
  const proxyUrl = (import.meta.env.VITE_TRANSLATE_PROXY_URL as string | undefined) || '/api/translate'
  try {
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLanguage, targetLanguage }),
      signal,
    })
    if (!response.ok) return ''
    const payload: unknown = await response.json()
    if (!payload || typeof payload !== 'object') return ''
    const translation = (payload as { translation?: unknown }).translation
    return typeof translation === 'string' && translation.trim() ? translation.trim() : ''
  } catch {
    return ''
  }
}

type MyMemoryPayload = {
  responseData?: { translatedText?: string; match?: number }
  matches?: Array<{ segment?: string; translation?: string; match?: number }>
}

function segmentSimilarity(segment: string, source: string) {
  const norm = (value: string) => sanitizeTranslationText(value)
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
  const a = norm(segment)
  const b = norm(source)
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.includes(b) || b.includes(a)) return 0.95
  const wordsA = a.split(' ').filter(Boolean)
  const wordsB = new Set(b.split(' ').filter(Boolean))
  if (!wordsA.length) return 0
  const overlap = wordsA.filter((word) => wordsB.has(word)).length
  return overlap / wordsA.length
}

export function pickMyMemoryTranslation(
  payload: MyMemoryPayload,
  source: string,
  sourceCode: string,
  targetCode: string,
) {
  const candidates: Array<{ text: string; score: number }> = []

  for (const match of payload.matches ?? []) {
    const text = typeof match.translation === 'string' ? match.translation.trim() : ''
    const segment = typeof match.segment === 'string' ? match.segment : source
    if (!text) continue
    const similarity = segmentSimilarity(segment, source)
    if (similarity < 0.75) continue
    candidates.push({ text, score: (match.match ?? 0) * similarity })
  }

  const primary = payload.responseData?.translatedText?.trim()
  if (primary) {
    candidates.push({
      text: primary,
      score: (payload.responseData?.match ?? 0.5) * segmentSimilarity(source, source),
    })
  }

  candidates.sort((a, b) => b.score - a.score)

  for (const candidate of candidates) {
    const sanitized = sanitizeTranslationText(candidate.text)
    if (isAcceptableTranslation(sanitized, source, sourceCode, targetCode)) {
      return sanitized
    }
  }

  throw new Error('Translation provider returned no translation.')
}

async function translateMyMemory(text: string, source: string, target: string, signal?: AbortSignal) {
  const response = await fetch(`${MYMEMORY_ENDPOINT}?${new URLSearchParams({
    q: text,
    langpair: `${source === 'auto' ? 'en' : source}|${target}`,
  })}`, { signal })
  if (!response.ok) {
    throw new Error(`Translation request failed (${response.status}).`)
  }

  const payload = await response.json() as MyMemoryPayload
  return pickMyMemoryTranslation(payload, text, source === 'auto' ? 'en' : source, target)
}

function languageCode(language: string) {
  const codes: Record<string, string> = {
    English: 'en',
    Turkish: 'tr',
    German: 'de',
    Spanish: 'es',
    French: 'fr',
    Italian: 'it',
  }
  return codes[language] ?? language.toLowerCase() ?? 'en'
}
