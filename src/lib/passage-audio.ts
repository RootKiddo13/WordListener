import { splitTtsText } from './tts-chunks'

const TTS_PROXY_URL = (import.meta.env.VITE_TTS_PROXY_URL as string | undefined) || '/api/tts'

export type PassageAudioChunk = {
  url: string
  duration: number
}

export type PassageAudioTrack = {
  chunks: PassageAudioChunk[]
  duration: number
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

function measureDuration(url: string) {
  return new Promise<number>((resolve, reject) => {
    const audio = new Audio()
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
      resolve(duration)
    }
    audio.onerror = () => reject(new Error('Failed to read audio duration'))
    audio.src = url
  })
}

async function fetchChunkBlob(text: string, language: string) {
  const params = new URLSearchParams({ text, tl: toGoogleTl(language) })
  const response = await fetch(`${TTS_PROXY_URL}?${params}`)
  if (!response.ok) throw new Error(`TTS HTTP ${response.status}`)
  return response.blob()
}

export async function loadPassageAudioTrack(
  text: string,
  language = 'English',
): Promise<PassageAudioTrack> {
  const parts = splitTtsText(text)
  if (!parts.length) return { chunks: [], duration: 0 }

  const chunks: PassageAudioChunk[] = []
  for (const part of parts) {
    const blob = await fetchChunkBlob(part, language)
    const url = URL.createObjectURL(blob)
    try {
      const duration = await measureDuration(url)
      chunks.push({ url, duration: duration || estimateDuration(part) })
    } catch {
      URL.revokeObjectURL(url)
      throw new Error('Failed to prepare passage audio')
    }
  }

  return {
    chunks,
    duration: chunks.reduce((total, chunk) => total + chunk.duration, 0),
  }
}

export function revokePassageAudioTrack(track: PassageAudioTrack | null | undefined) {
  if (!track) return
  for (const chunk of track.chunks) URL.revokeObjectURL(chunk.url)
}

export function locatePassageTime(track: PassageAudioTrack, time: number) {
  if (!track.chunks.length) return { index: 0, offset: 0 }
  const clamped = Math.max(0, Math.min(time, track.duration))
  let remaining = clamped
  for (let index = 0; index < track.chunks.length; index += 1) {
    const chunk = track.chunks[index]
    if (remaining < chunk.duration || index === track.chunks.length - 1) {
      return { index, offset: Math.min(remaining, Math.max(chunk.duration - 0.05, 0)) }
    }
    remaining -= chunk.duration
  }
  const last = track.chunks.length - 1
  return { index: last, offset: track.chunks[last].duration }
}

export function globalPassageTime(track: PassageAudioTrack, index: number, offset: number) {
  let total = 0
  for (let i = 0; i < index; i += 1) total += track.chunks[i]?.duration ?? 0
  return total + offset
}

function estimateDuration(text: string) {
  // ~14 chars/sec at normal speaking rate; used only if metadata is missing.
  return Math.max(0.8, text.length / 14)
}

export function formatAudioClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const whole = Math.floor(seconds)
  const mins = Math.floor(whole / 60)
  const secs = whole % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}
