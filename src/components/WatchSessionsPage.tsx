import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import trashRedIcon from '../assets/trash-red.png'
import youtubeIcon from '../assets/youtube-icon.png'
import { youtubeThumbnailUrl, youtubeWatchUrlAt, buildWatchSessions, type WatchSession } from '../lib/watch-sessions'
import { useAnimatedReveal } from '../lib/use-animated-reveal'
import { AnimatedReveal } from './AnimatedReveal'
import { TtsButton } from '../tts'
import { StarButton } from './StarButton'
import type { MessageKey } from '../i18n'
import type { UserSettings } from '../settings'
import type { WordRecord } from '../types'

type WatchSessionsPageProps = {
  words: WordRecord[]
  dismissedSessionIds: ReadonlySet<string>
  locale: string
  selectedSessionId: string | null
  extensionLoading?: boolean
  extensionError?: string
  ttsSettings: UserSettings
  meaningOf: (word: WordRecord) => string
  onSelectSession: (sessionId: string | null) => void
  onSelectWord: (wordId: string) => void
  onStudyWords: (wordIds: string[]) => void
  onRemoveSessions: (sessionIds: string[]) => void
  onArchiveSessions: (sessions: WatchSession[]) => void
  onArchiveWords: (wordIds: string[]) => void
  onToggleFavorite: (wordId: string) => void
  onRefresh: () => void
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
  formatDate: (value: string, locale: string) => string
}

type DeleteTarget =
  | { mode: 'single'; sessions: [WatchSession] }
  | { mode: 'bulk'; sessions: WatchSession[] }

function formatTimestamp(seconds?: number) {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function stopCardEvent(event: MouseEvent | PointerEvent) {
  event.stopPropagation()
}

function WatchSessionDeleteDialog({
  target,
  open,
  t,
  onCancel,
  onRemoveFromWatch,
  onArchiveWords,
}: {
  target: DeleteTarget
  open: boolean
  t: WatchSessionsPageProps['t']
  onCancel: () => void
  onRemoveFromWatch: () => void
  onArchiveWords: () => void
}) {
  const { sessions } = target
  const wordCount = sessions.reduce((total, session) => total + session.wordsSaved, 0)
  const message = target.mode === 'single'
    ? t('watch.confirmRemoveBody', { title: sessions[0].title, count: sessions[0].wordsSaved })
    : t('watch.confirmBulkRemoveBody', { count: sessions.length, words: wordCount })
  const { mounted, exiting } = useAnimatedReveal(open, 'backdrop')

  useEffect(() => {
    if (!mounted || exiting) return undefined

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mounted, exiting, onCancel])

  if (!mounted) return null

  const exitClass = exiting ? ' is-exiting' : ''

  return (
    <div
      className={`modal-backdrop reveal-surface reveal-surface--backdrop${exitClass}`}
      role="presentation"
      onClick={onCancel}
    >
      <div
        className={`confirm-dialog watch-delete-dialog reveal-surface reveal-surface--dialog${exitClass}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="watch-delete-dialog-title"
        aria-describedby="watch-delete-dialog-message"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="confirm-dialog__header">
          <h2 id="watch-delete-dialog-title">{t('watch.confirmRemoveTitle')}</h2>
        </div>
        <p id="watch-delete-dialog-message" className="confirm-dialog__message">
          {message}
        </p>
        <div className="confirm-dialog__actions watch-delete-dialog__actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" className="secondary-button" onClick={onRemoveFromWatch}>
            {t('watch.removeFromWatch')}
          </button>
          <button
            type="button"
            className="confirm-dialog__confirm confirm-dialog__confirm--danger"
            onClick={onArchiveWords}
          >
            {t('watch.archiveSessionWords')}
          </button>
        </div>
      </div>
    </div>
  )
}

function SessionDetail({
  session,
  locale,
  formatDate,
  ttsSettings,
  onSelectWord,
  onStudyWords,
  onArchiveWord,
  onToggleFavorite,
  onRequestDelete,
  t,
}: {
  session: WatchSession
  locale: string
  formatDate: (value: string, locale: string) => string
  ttsSettings: UserSettings
  onSelectWord: (wordId: string) => void
  onStudyWords: (wordIds: string[]) => void
  onArchiveWord: (wordId: string) => void
  onToggleFavorite: (wordId: string) => void
  onRequestDelete: () => void
  t: WatchSessionsPageProps['t']
}) {
  const thumbnailUrl = youtubeThumbnailUrl(session.videoId)

  return (
    <section className="watch-session-detail">
      <header className="watch-session-detail__header">
        {thumbnailUrl ? (
          session.videoUrl ? (
            <a
              className="watch-session-detail__thumb"
              href={session.videoUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t('watch.openVideo')}
            >
              <img src={thumbnailUrl} alt="" />
            </a>
          ) : (
            <div className="watch-session-detail__thumb">
              <img src={thumbnailUrl} alt="" />
            </div>
          )
        ) : null}
        <div className="watch-session-detail__copy">
          <div className="watch-session-detail__top">
            <div className="watch-session-detail__heading">
              <p className="watch-session-detail__eyebrow">{t('watch.platform', { platform: session.platform })}</p>
              <h2>{session.title}</h2>
            </div>
            {session.videoUrl ? (
              <a
                className="watch-open-video-button"
                href={session.videoUrl}
                target="_blank"
                rel="noreferrer"
              >
                {t('watch.openVideo')}
              </a>
            ) : null}
          </div>
          <p className="watch-session-detail__meta">
            {t('watch.lastWatched', { date: formatDate(session.lastWatchedAt, locale) })}
            {' · '}
            {t('watch.savedCount', { count: session.wordsSaved })}
          </p>
          <div className="watch-session-detail__links">
            <button
              type="button"
              className="watch-text-link"
              onClick={() => onStudyWords(session.words.map((entry) => entry.id))}
            >
              {t('watch.studyWords')}
            </button>
            <button
              type="button"
              className="watch-text-link watch-text-link--danger"
              onClick={onRequestDelete}
            >
              {t('watch.removeSession')}
            </button>
          </div>
        </div>
      </header>

      <div className="watch-session-words">
        {session.words.map((entry) => {
          const time = formatTimestamp(entry.timestampSeconds)
          const href = youtubeWatchUrlAt(session.videoId, session.videoUrl, entry.timestampSeconds)
          return (
          <div key={entry.id} className="watch-session-word">
            <button
              type="button"
              className="watch-session-word__main"
              onClick={() => onSelectWord(entry.id)}
            >
              <strong>{entry.word}</strong>
              <span>{entry.meaning || '—'}</span>
            </button>
            {href ? (
              <a
                className="watch-session-word__time"
                href={href}
                target="_blank"
                rel="noreferrer"
                onClick={stopCardEvent}
                onPointerDown={stopCardEvent}
                aria-label={t('watch.openAt', { time })}
              >
                {time}
              </a>
            ) : time ? (
              <em className="watch-session-word__time">{time}</em>
            ) : (
              <span className="watch-session-word__time-slot" />
            )}
            <div
              className="watch-session-word__actions"
              onClick={stopCardEvent}
              onPointerDown={stopCardEvent}
            >
              <TtsButton text={entry.word} settings={ttsSettings} compact />
              <StarButton
                favorite={entry.favorite}
                stopPropagation
                onToggle={() => onToggleFavorite(entry.id)}
                ariaLabel={t('aria.toggleFavorite')}
              />
              <button
                type="button"
                className="icon-button delete-button watch-hover-delete"
                onClick={() => onArchiveWord(entry.id)}
                aria-label={t('aria.deleteNamed', { name: entry.word })}
              >
                <img src={trashRedIcon} alt="" width={14} height={14} />
              </button>
            </div>
          </div>
          )
        })}
      </div>
    </section>
  )
}

export function WatchSessionsPage({
  words,
  dismissedSessionIds,
  locale,
  selectedSessionId,
  extensionLoading = false,
  extensionError = '',
  ttsSettings,
  meaningOf,
  onSelectSession,
  onSelectWord,
  onStudyWords,
  onRemoveSessions,
  onArchiveSessions,
  onArchiveWords,
  onToggleFavorite,
  onRefresh,
  t,
  formatDate,
}: WatchSessionsPageProps) {
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([])
  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<DeleteTarget | null>(null)
  const bulkToolbarRef = useRef<HTMLDivElement | null>(null)
  const sessions = useMemo(
    () => buildWatchSessions(words, meaningOf, { dismissedIds: dismissedSessionIds }),
    [words, meaningOf, dismissedSessionIds],
  )
  const sessionIdsKey = useMemo(() => sessions.map((session) => session.id).join('\n'), [sessions])
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? null
  const allSelected = sessions.length > 0 && selectedSessionIds.length === sessions.length

  useEffect(() => {
    const validIds = new Set(sessionIdsKey ? sessionIdsKey.split('\n') : [])
    setSelectedSessionIds((current) => current.filter((id) => validIds.has(id)))
  }, [sessionIdsKey])

  const selectedSessions = useMemo(
    () => sessions.filter((session) => selectedSessionIds.includes(session.id)),
    [sessions, selectedSessionIds],
  )

  function toggleSessionSelection(sessionId: string) {
    setSelectedSessionIds((current) => {
      const next = current.includes(sessionId)
        ? current.filter((id) => id !== sessionId)
        : [...current, sessionId]

      if (next.length === 1 && current.length === 0) {
        requestAnimationFrame(() => {
          bulkToolbarRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        })
      }

      return next
    })
  }

  function toggleAllSessions() {
    setSelectedSessionIds(allSelected ? [] : sessions.map((session) => session.id))
  }

  return (
    <section className="watch-sessions-page">
      <header className="page-header watch-sessions-page__header">
        <div className="page-header__title">
          <img src={youtubeIcon} alt="" className="page-header__watch-icon" />
          <div>
            <h1>{t('watch.title')}</h1>
            <p>{t('watch.subtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          className={`refresh-button ${extensionLoading ? 'is-syncing' : ''}`}
          onClick={() => { if (!extensionLoading) onRefresh() }}
          disabled={extensionLoading}
          aria-label={t('watch.refreshAria')}
          title={t('watch.refreshAria')}
        >
          <span className="refresh-button__glyph" aria-hidden="true">↻</span>
        </button>
      </header>

      {extensionError ? <p className="watch-sessions-page__error">{extensionError}</p> : null}

      <AnimatedReveal
        ref={bulkToolbarRef}
        show={selectedSessionIds.length > 0}
        variant="bar"
        className="watch-sessions-bulk library-bulk"
      >
          <label className="selection-count">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAllSessions}
              aria-label={t('watch.selectAll')}
            />
            {t('watch.selected', { count: selectedSessionIds.length })}
          </label>
          <div>
            <button
              type="button"
              className="sessions-action delete"
              onClick={() => setPendingDeleteTarget({ mode: 'bulk', sessions: selectedSessions })}
            >
              {t('watch.deleteSelected')}
            </button>
          </div>
      </AnimatedReveal>

      {!sessions.length ? (
        <div className="empty-state">
          <p>{t('watch.empty')}</p>
        </div>
      ) : (
        <div className="watch-sessions-layout">
          <div className="watch-session-list-panel">
            <div className="watch-session-list" role="list">
              {sessions.map((session, index) => (
                <article
                  key={session.id}
                  role="listitem"
                  className={`watch-session-card${selectedSessionId === session.id ? ' is-selected' : ''}${selectedSessionIds.includes(session.id) ? ' is-checked' : ''}`}
                  tabIndex={0}
                  onClick={() => onSelectSession(session.id)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelectSession(session.id)
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    className="session-select watch-session-card__select"
                    checked={selectedSessionIds.includes(session.id)}
                    onClick={stopCardEvent}
                    onPointerDown={stopCardEvent}
                    onChange={() => toggleSessionSelection(session.id)}
                    aria-label={session.title}
                  />
                  <div className="watch-session-card__copy">
                    {index === 0 ? (
                      <span className="watch-session-card__recently">{t('watch.recently')}</span>
                    ) : null}
                    <strong>{session.title}</strong>
                    <span>{t('watch.savedCount', { count: session.wordsSaved })}</span>
                    <span>{formatDate(session.lastWatchedAt, locale)}</span>
                  </div>
                  <button
                    type="button"
                    className="icon-button delete-button watch-hover-delete watch-session-card__delete"
                    onClick={(event) => {
                      stopCardEvent(event)
                      setPendingDeleteTarget({ mode: 'single', sessions: [session] })
                    }}
                    onPointerDown={stopCardEvent}
                    aria-label={t('watch.removeSessionAria', { title: session.title })}
                  >
                    <img src={trashRedIcon} alt="" width={14} height={14} />
                  </button>
                </article>
              ))}
            </div>
          </div>

          {selectedSession ? (
            <SessionDetail
              session={selectedSession}
              locale={locale}
              formatDate={formatDate}
              ttsSettings={ttsSettings}
              onSelectWord={onSelectWord}
              onStudyWords={onStudyWords}
              onArchiveWord={(wordId) => onArchiveWords([wordId])}
              onToggleFavorite={onToggleFavorite}
              onRequestDelete={() => setPendingDeleteTarget({ mode: 'single', sessions: [selectedSession] })}
              t={t}
            />
          ) : (
            <div className="watch-session-placeholder">
              <p>{t('watch.selectSession')}</p>
            </div>
          )}
        </div>
      )}

      {pendingDeleteTarget ? (
        <WatchSessionDeleteDialog
          target={pendingDeleteTarget}
          open
          t={t}
          onCancel={() => setPendingDeleteTarget(null)}
          onRemoveFromWatch={() => {
            onRemoveSessions(pendingDeleteTarget.sessions.map((session) => session.id))
            if (pendingDeleteTarget.mode === 'bulk') {
              setSelectedSessionIds((current) => (
                current.filter((id) => !pendingDeleteTarget.sessions.some((session) => session.id === id))
              ))
            }
            setPendingDeleteTarget(null)
          }}
          onArchiveWords={() => {
            onArchiveSessions(pendingDeleteTarget.sessions)
            if (pendingDeleteTarget.mode === 'bulk') {
              setSelectedSessionIds((current) => (
                current.filter((id) => !pendingDeleteTarget.sessions.some((session) => session.id === id))
              ))
            }
            setPendingDeleteTarget(null)
          }}
        />
      ) : null}
    </section>
  )
}
