import { getCachedTranslation, setCachedTranslation } from './lib/translation-cache'

type TranslationRequest = {
  text: string
  sourceLanguage: string
  targetLanguage: string
  signal?: AbortSignal
}

const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get'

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
  if (cached) return cached

  const azure = await translateAzure(q, sourceLanguage, targetLanguage, signal)
  if (azure) {
    setCachedTranslation(source, target, q, azure)
    return azure
  }

  const myMemory = await translateMyMemory(q, source, target, signal)
  setCachedTranslation(source, target, q, myMemory)
  return myMemory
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

async function translateMyMemory(text: string, source: string, target: string, signal?: AbortSignal) {
  const response = await fetch(`${MYMEMORY_ENDPOINT}?${new URLSearchParams({
    q: text,
    langpair: `${source === 'auto' ? 'en' : source}|${target}`,
  })}`, { signal })
  if (!response.ok) {
    throw new Error(`Translation request failed (${response.status}).`)
  }

  const payload: unknown = await response.json()
  const translation = payload
    && typeof payload === 'object'
    && (payload as { responseData?: { translatedText?: unknown } }).responseData
    && typeof (payload as { responseData: { translatedText?: unknown } }).responseData.translatedText === 'string'
    ? (payload as { responseData: { translatedText: string } }).responseData.translatedText.trim()
    : ''

  if (!translation || /^(?:mymemory warning|query length limit exceeded|please try again)/i.test(translation)) {
    throw new Error('Translation provider returned no translation.')
  }
  return translation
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
