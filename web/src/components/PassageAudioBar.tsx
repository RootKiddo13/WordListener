import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { PauseIcon, PlayIcon, Volume2Icon, VolumeXIcon } from 'lucide-react'
import { useI18n } from '../i18n'
import { snapPronunciationVolume, type UserSettings } from '../settings'

const PASSAGE_SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const
const PASSAGE_SPEED_MIN = PASSAGE_SPEED_OPTIONS[0]
const PASSAGE_SPEED_MAX = PASSAGE_SPEED_OPTIONS[PASSAGE_SPEED_OPTIONS.length - 1]

function clampSpeed(value: number) {
  if (!Number.isFinite(value)) return 1
  return Math.min(PASSAGE_SPEED_MAX, Math.max(PASSAGE_SPEED_MIN, value))
}

function formatSpeed(value: number) {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? `${rounded}×` : `${rounded}×`
}
import { stopTts } from '../tts'
import {
  formatAudioClock,
  globalPassageTime,
  loadPassageAudioTrack,
  locatePassageTime,
  revokePassageAudioTrack,
  type PassageAudioTrack,
} from '../lib/passage-audio'

type PassageAudioBarProps = {
  text: string
  settings: UserSettings
  language?: string
  autoPlay?: boolean
  onEnded?: () => void
  onVolumeChange?: (volume: number) => void
}

type PlaybackStatus = 'loading' | 'ready' | 'playing' | 'paused' | 'error'

export function PassageAudioBar({
  text,
  settings,
  language = 'English',
  autoPlay = true,
  onEnded,
  onVolumeChange,
}: PassageAudioBarProps) {
  const t = useI18n()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const trackRef = useRef<PassageAudioTrack | null>(null)
  const chunkIndexRef = useRef(0)
  const currentSrcRef = useRef('')
  const seekingRef = useRef(false)
  const autoPlayedRef = useRef(false)
  // Separate tokens: loading a new passage must not be invalidated by playback changes.
  const loadTokenRef = useRef(0)
  const playTokenRef = useRef(0)
  const settingsRef = useRef(settings)
  const mutedRef = useRef(false)
  const onEndedRef = useRef(onEnded)

  const [track, setTrack] = useState<PassageAudioTrack | null>(null)
  const [status, setStatus] = useState<PlaybackStatus>('loading')
  const [currentTime, setCurrentTime] = useState(0)
  const [failed, setFailed] = useState(false)
  const [muted, setMuted] = useState(false)
  const [speed, setSpeed] = useState<number>(() => clampSpeed(settings.playbackSpeed))
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false)
  const speedRef = useRef(speed)
  const speedMenuAnchorRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    onEndedRef.current = onEnded
  }, [onEnded])

  useEffect(() => {
    settingsRef.current = settings
    mutedRef.current = muted
    speedRef.current = speed
    applyLiveSettings(audioRef.current)
  }, [muted, settings, speed])

  useEffect(() => {
    if (!speedMenuOpen) return
    function onDocPointer(event: PointerEvent) {
      const anchor = speedMenuAnchorRef.current
      if (anchor && !anchor.contains(event.target as Node)) setSpeedMenuOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setSpeedMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDocPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDocPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [speedMenuOpen])

  useEffect(() => () => {
    playTokenRef.current += 1
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.ontimeupdate = null
      audio.pause()
      audio.removeAttribute('src')
    }
    audioRef.current = null
  }, [])

  useEffect(() => {
    const loadToken = (loadTokenRef.current += 1)
    playTokenRef.current += 1
    stopTts()
    autoPlayedRef.current = false
    chunkIndexRef.current = 0
    currentSrcRef.current = ''

    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.ontimeupdate = null
      audio.pause()
      audio.removeAttribute('src')
    }

    setStatus('loading')
    setFailed(false)
    setCurrentTime(0)
    setTrack(null)

    void loadPassageAudioTrack(text, language)
      .then((nextTrack) => {
        if (loadTokenRef.current !== loadToken) {
          revokePassageAudioTrack(nextTrack)
          return
        }
        trackRef.current = nextTrack
        setTrack(nextTrack)
        setStatus('ready')
      })
      .catch(() => {
        if (loadTokenRef.current !== loadToken) return
        setFailed(true)
        setStatus('error')
      })

    return () => {
      loadTokenRef.current += 1
      playTokenRef.current += 1
      const element = audioRef.current
      if (element) {
        element.onended = null
        element.ontimeupdate = null
        element.pause()
      }
      revokePassageAudioTrack(trackRef.current)
      trackRef.current = null
    }
  }, [language, text])

  useEffect(() => {
    if (!track || !autoPlay || status !== 'ready' || autoPlayedRef.current) return
    autoPlayedRef.current = true
    void playFrom(0, { silentFailure: true })
  }, [autoPlay, status, track])

  function applyLiveSettings(audio: HTMLAudioElement | null) {
    if (!audio) return
    audio.playbackRate = clampSpeed(speedRef.current)
    audio.volume = mutedRef.current ? 0 : settingsRef.current.pronunciationVolume
  }

  function ensureAudio() {
    if (!audioRef.current) audioRef.current = new Audio()
    return audioRef.current
  }

  function waitUntilReady(audio: HTMLAudioElement) {
    if (audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve()
    return new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        audio.removeEventListener('canplay', onReady)
        audio.removeEventListener('error', onError)
      }
      const onReady = () => {
        cleanup()
        resolve()
      }
      const onError = () => {
        cleanup()
        reject(new Error('Audio failed to load'))
      }
      audio.addEventListener('canplay', onReady)
      audio.addEventListener('error', onError)
      audio.load()
    })
  }

  function bindAudio(playToken: number, audio: HTMLAudioElement, activeTrack: PassageAudioTrack) {
    audio.ontimeupdate = () => {
      if (playTokenRef.current !== playToken || seekingRef.current) return
      setCurrentTime(globalPassageTime(activeTrack, chunkIndexRef.current, audio.currentTime || 0))
    }
    audio.onended = () => {
      if (playTokenRef.current !== playToken) return
      const nextIndex = chunkIndexRef.current + 1
      if (nextIndex < activeTrack.chunks.length) {
        chunkIndexRef.current = nextIndex
        void playChunk(playToken, activeTrack, nextIndex, 0)
        return
      }
      setCurrentTime(activeTrack.duration)
      setStatus('paused')
      onEndedRef.current?.()
    }
  }

  async function playChunk(
    playToken: number,
    activeTrack: PassageAudioTrack,
    index: number,
    offset: number,
  ) {
    if (playTokenRef.current !== playToken) return
    const chunk = activeTrack.chunks[index]
    if (!chunk) return

    const audio = ensureAudio()
    bindAudio(playToken, audio, activeTrack)

    if (currentSrcRef.current !== chunk.url) {
      audio.src = chunk.url
      currentSrcRef.current = chunk.url
      await waitUntilReady(audio)
      if (playTokenRef.current !== playToken) {
        audio.pause()
        return
      }
    }

    try {
      audio.currentTime = Math.max(0, Math.min(offset, Math.max(chunk.duration - 0.05, 0)))
    } catch {
      // Some browsers throw if the seek lands before the media is seekable.
    }

    applyLiveSettings(audio)
    await audio.play()
    if (playTokenRef.current !== playToken) audio.pause()
  }

  async function playFrom(time: number, options?: { silentFailure?: boolean }) {
    const activeTrack = trackRef.current
    if (!activeTrack?.chunks.length) return
    stopTts()

    const playToken = (playTokenRef.current += 1)
    const { index, offset } = locatePassageTime(activeTrack, time)
    chunkIndexRef.current = index
    setStatus('playing')

    try {
      await playChunk(playToken, activeTrack, index, offset)
    } catch {
      if (playTokenRef.current !== playToken) return
      if (options?.silentFailure) {
        setStatus('ready')
        return
      }
      setFailed(true)
      setStatus('error')
    }
  }

  function pausePlayback() {
    playTokenRef.current += 1
    audioRef.current?.pause()
    setStatus('paused')
  }

  async function togglePlay() {
    const activeTrack = trackRef.current
    if (!activeTrack?.chunks.length) return

    if (status === 'playing') {
      pausePlayback()
      return
    }

    const resumeAt = currentTime >= activeTrack.duration - 0.15 ? 0 : currentTime
    await playFrom(resumeAt)
  }

  async function seekTo(nextTime: number) {
    const activeTrack = trackRef.current
    if (!activeTrack?.chunks.length) return
    const wasPlaying = status === 'playing'
    seekingRef.current = true
    setCurrentTime(nextTime)

    try {
      if (wasPlaying) {
        await playFrom(nextTime)
        return
      }

      const playToken = (playTokenRef.current += 1)
      const { index, offset } = locatePassageTime(activeTrack, nextTime)
      chunkIndexRef.current = index
      const chunk = activeTrack.chunks[index]
      const audio = ensureAudio()
      bindAudio(playToken, audio, activeTrack)
      if (currentSrcRef.current !== chunk.url) {
        audio.src = chunk.url
        currentSrcRef.current = chunk.url
        await waitUntilReady(audio)
        if (playTokenRef.current !== playToken) return
      }
      try {
        audio.currentTime = offset
      } catch {
        // ignore seek race
      }
      applyLiveSettings(audio)
      setStatus('paused')
    } catch {
      // A failed seek should not break the bar; the user can press play again.
    } finally {
      seekingRef.current = false
    }
  }

  function handleVolumeInput(raw: number) {
    const next = snapPronunciationVolume(raw)
    if (muted && next > 0) setMuted(false)
    onVolumeChange?.(next)
  }

  const duration = track?.duration ?? 0
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const busy = status === 'loading'
  const disabled = busy || status === 'error' || !track?.chunks.length
  const displayVolume = muted ? 0 : settings.pronunciationVolume

  return (
    <div className={`passage-audio-bar ${status === 'playing' ? 'is-playing' : ''}`}>
      <button
        type="button"
        className="passage-audio-bar__play"
        onClick={() => void togglePlay()}
        disabled={disabled}
        aria-label={status === 'playing' ? t('study.passagePause') : t('study.passagePlay')}
        title={status === 'playing' ? t('study.passagePause') : t('study.passagePlay')}
      >
        {status === 'playing' ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
      </button>

      <div className="passage-audio-bar__timeline">
        <input
          type="range"
          className="passage-audio-bar__scrubber"
          min={0}
          max={duration || 1}
          step={0.01}
          value={Math.min(currentTime, duration || 0)}
          disabled={disabled}
          aria-label={t('study.passageScrubber')}
          style={{ '--passage-audio-progress': `${progress}%` } as CSSProperties}
          onChange={(event) => {
            setCurrentTime(Number(event.target.value))
          }}
          onPointerUp={(event) => {
            void seekTo(Number((event.target as HTMLInputElement).value))
          }}
          onKeyUp={(event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
              void seekTo(Number((event.target as HTMLInputElement).value))
            }
          }}
        />
        <div className="passage-audio-bar__times">
          <span>{busy ? t('study.passageLoading') : formatAudioClock(currentTime)}</span>
          <span>{busy ? '—' : formatAudioClock(duration)}</span>
        </div>
      </div>

      <div className="passage-audio-bar__controls">
        <div
          className={`passage-audio-bar__speed ${speedMenuOpen ? 'is-open' : ''}`}
          ref={speedMenuAnchorRef}
        >
          <button
            type="button"
            className="passage-audio-bar__speed-toggle"
            onClick={() => setSpeedMenuOpen((current) => !current)}
            aria-haspopup="listbox"
            aria-expanded={speedMenuOpen}
            aria-label={t('study.passageSpeed')}
            title={t('study.passageSpeed')}
          >
            {formatSpeed(speed)}
          </button>
          {speedMenuOpen && (
            <ul className="passage-audio-bar__speed-menu" role="listbox" aria-label={t('study.passageSpeed')}>
              {PASSAGE_SPEED_OPTIONS.map((option) => {
                const selected = Math.abs(option - speed) < 0.01
                return (
                  <li key={option}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`passage-audio-bar__speed-option ${selected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSpeed(option)
                        setSpeedMenuOpen(false)
                      }}
                    >
                      {formatSpeed(option)}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="passage-audio-bar__volume">
          <button
            type="button"
            className="passage-audio-bar__mute"
            onClick={() => setMuted((current) => !current)}
            aria-label={muted ? t('study.passageUnmute') : t('study.passageMute')}
            title={muted ? t('study.passageUnmute') : t('study.passageMute')}
          >
            {muted || displayVolume === 0 ? <VolumeXIcon aria-hidden="true" /> : <Volume2Icon aria-hidden="true" />}
          </button>
          <input
            type="range"
            className="passage-audio-bar__volume-slider"
            min={0}
            max={1}
            step={0.1}
            value={displayVolume}
            aria-label={t('study.passageVolume')}
            onChange={(event) => handleVolumeInput(Number(event.target.value))}
          />
        </div>
      </div>

      {failed && <p className="passage-audio-bar__error">{t('study.passageAudioError')}</p>}
    </div>
  )
}
