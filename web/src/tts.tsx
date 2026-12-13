import { useEffect, useRef, useState } from 'react'
import { Volume2Icon } from 'lucide-react'
import type { UserSettings } from './settings'
import { useI18n } from './i18n'
import { splitTtsText } from './lib/tts-chunks'

const TTS_PROXY_URL = (import.meta.env.VITE_TTS_PROXY_URL as string | undefined) || '/api/tts'

type ActiveSpeech = {
  owner: symbol
  speech: symbol
  stop: () => void
}

type PlayTtsOptions = {
  language?: string
  owner?: symbol
}

let activeSpeech: ActiveSpeech | null = null
let currentAudio: HTMLAudioElement | null = null
let currentUtterance: SpeechSynthesisUtterance | null = null
let ttsRunId = 0

type TtsButtonProps = {
  text: string
  settings: UserSettings
  compact?: boolean
  language?: string
  disabled?: boolean
}

export function TtsButton({ text, settings, compact = false, language = 'English', disabled = false }: TtsButtonProps) {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const ownerToken = useRef(Symbol())

  useEffect(() => () => {
    if (activeSpeech?.owner === ownerToken.current) {
      stopTts()
      activeSpeech = null
    }
  }, [])

  async function handleSpeak() {
    if (disabled || !text.trim()) return

    if (isSpeaking) {
      stopTts()
      if (activeSpeech?.owner === ownerToken.current) activeSpeech = null
      setIsSpeaking(false)
      return
    }

    activeSpeech?.stop()
    const speechToken = Symbol(text)
    const finish = () => {
      if (activeSpeech?.speech !== speechToken) return
      activeSpeech = null
      setIsSpeaking(false)
    }

    const stop = () => {
      stopTts()
      finish()
    }

    activeSpeech = { owner: ownerToken.current, speech: speechToken, stop }
    setIsSpeaking(true)

    try {
      await playTts(text, settings, { language, owner: ownerToken.current })
      finish()
    } catch {
      finish()
    }
  }

  const t = useI18n()
  const label = isSpeaking ? t('tts.stop', { word: text }) : t('tts.play', { word: text })

  return (
    <button
      className={`tts-button ${compact ? 'compact' : ''} ${isSpeaking ? 'speaking' : ''}`}
      onClick={(event) => { event.stopPropagation(); void handleSpeak() }}
      disabled={disabled || !text.trim()}
      aria-label={label}
      title={label}
    >
      <Volume2Icon aria-hidden="true" />
    </button>
  )
}

export function stopTts() {
  ttsRunId += 1
  if (currentAudio) {
    currentAudio.onended = null
    currentAudio.onerror = null
    currentAudio.pause()
    currentAudio.removeAttribute('src')
    currentAudio.load()
    currentAudio = null
  }
  if (currentUtterance) {
    currentUtterance.onend = null
    currentUtterance.onerror = null
    currentUtterance = null
  }
  window.speechSynthesis?.cancel()
}

/** Extension parity: Google TTS via proxy, speechSynthesis only as fallback. */
export async function playTts(text: string, settings: UserSettings, options: PlayTtsOptions = {}) {
    const chunks = splitTtsText(text)
    if (!chunks.length) return

    stopTts()
  const runId = ttsRunId
  const language = options.language ?? 'English'

  for (const chunk of chunks) {
    if (runId !== ttsRunId) return
    if (activeSpeech && options.owner && activeSpeech.owner !== options.owner) return

    try {
      await playTtsChunk(chunk, settings, language)
    } catch {
      if (runId !== ttsRunId) return
      await playSpeechSynthesisFallback(chunk, language, settings)
    }
  }
}

async function playTtsChunk(chunk: string, settings: UserSettings, language: string) {
  const tl = toGoogleTl(language)
  const params = new URLSearchParams({ text: chunk, tl })
  const audio = new Audio(`${TTS_PROXY_URL}?${params}`)
  audio.preload = 'auto'
  currentAudio = audio
  audio.volume = settings.pronunciationVolume
  audio.playbackRate = settings.playbackSpeed
  await waitForAudio(audio)
}

function waitForAudio(audio: HTMLAudioElement) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      audio.onended = null
      audio.onerror = null
    }

    audio.onended = () => {
      cleanup()
      if (currentAudio === audio) currentAudio = null
      resolve()
    }

    audio.onerror = () => {
      cleanup()
      if (currentAudio === audio) currentAudio = null
      reject(new Error('Audio playback failed'))
    }

    void audio.play().catch((error) => {
      cleanup()
      if (currentAudio === audio) currentAudio = null
      reject(error)
    })
  })
}

function toGoogleTl(language: string) {
  const codes: Record<string, string> = {
    English: 'en',
    Turkish: 'tr',
    German: 'de',
    Spanish: 'es',
    French: 'fr',
    Italian: 'it',
  }
  return codes[language] ?? 'en'
}

function playSpeechSynthesisFallback(
  text: string,
  language: string,
  settings: UserSettings,
) {
  if (!('speechSynthesis' in window)) {
    return Promise.resolve()
  }

  ensureVoicesLoaded()

  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text)
    currentUtterance = utterance
    const languageCode = getLanguageCode(language, settings.ttsAccent)
    utterance.lang = languageCode
    utterance.rate = settings.playbackSpeed
    utterance.volume = settings.pronunciationVolume
    const selectedVoice = pickVoice(window.speechSynthesis.getVoices(), languageCode)
    if (selectedVoice) utterance.voice = selectedVoice

    const finish = () => {
      if (currentUtterance === utterance) currentUtterance = null
      resolve()
    }

    utterance.onend = finish
    utterance.onerror = finish
    window.speechSynthesis.speak(utterance)
  })
}

let voicesListenerAttached = false

function ensureVoicesLoaded() {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.getVoices()
  if (voicesListenerAttached) return
  voicesListenerAttached = true
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    window.speechSynthesis.getVoices()
  })
}

function normalizeVoiceLang(lang: string) {
  return lang.replace('_', '-')
}

function pickVoice(voices: SpeechSynthesisVoice[], languageCode: string) {
  const exact = voices.find((voice) => normalizeVoiceLang(voice.lang) === languageCode)
  if (exact) return exact

  if (languageCode === 'en-GB') {
    return voices.find((voice) => normalizeVoiceLang(voice.lang).startsWith('en-GB') || /UK|British|United Kingdom/i.test(voice.name))
      ?? voices.find((voice) => normalizeVoiceLang(voice.lang).startsWith('en'))
      ?? null
  }

  if (languageCode === 'en-US') {
    return voices.find((voice) => normalizeVoiceLang(voice.lang).startsWith('en-US') || /US|American|United States/i.test(voice.name))
      ?? voices.find((voice) => normalizeVoiceLang(voice.lang).startsWith('en'))
      ?? null
  }

  return voices.find((voice) => {
    const lang = normalizeVoiceLang(voice.lang)
    return lang.startsWith(languageCode) || lang.startsWith(languageCode.split('-')[0])
  }) ?? null
}

function getLanguageCode(language: string, accent: UserSettings['ttsAccent']) {
  if (language === 'English') return accent === 'UK' ? 'en-GB' : 'en-US'
  if (language === 'Turkish') return 'tr-TR'
  if (language === 'German') return 'de-DE'
  if (language === 'Spanish') return 'es-ES'
  if (language === 'French') return 'fr-FR'
  if (language === 'Italian') return 'it-IT'
  return 'en-US'
}
