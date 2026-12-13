import { useEffect, useState } from 'react'
import type { AdaptiveWordScore, ExerciseType } from '../learning-intelligence'
import type { PresetPool } from '../presets'
import type { StudyMode } from '../sessions'
import type { UserSettings } from '../settings'
import type { InboxStatus, WordRecord } from '../types'
import { displayedMeaning } from '../meaning'
import { resolveCefrLevel } from '../word-catalog'
import { ConfirmDialog } from './ConfirmDialog'
import { AnimatedReveal } from './AnimatedReveal'
import { TtsButton } from '../tts'
import { useI18n, useLocale, type MessageKey } from '../i18n'
import { parseAddedAt } from '../library'

function formatHubDate(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(parseAddedAt(date))
}

function CefrBadge({ level }: { level?: string | null }) {
  if (!level) return null
  const advanced = level === 'C1' || level === 'C2'
  return (
    <span className={`cefr-tag${advanced ? ' advanced' : ''}`} title={`CEFR ${level}`}>
      {level}
    </span>
  )
}

export type LearningHubTab = 'new' | 'later' | 'due' | 'weak' | 'queue'

type InboxTab = 'new' | 'later'

const LEARNING_HUB_TABS: LearningHubTab[] = ['new', 'later', 'due', 'weak', 'queue']
const WEAKNESS_EXERCISES: ExerciseType[] = ['meaning', 'recall', 'spelling', 'listening']

function weaknessRowKey(wordId: string, exercise: ExerciseType) {
  return `${wordId}-${exercise}`
}

function parseWeaknessRowKey(key: string): { wordId: string; exercise: ExerciseType } | null {
  for (const exercise of WEAKNESS_EXERCISES) {
    const suffix = `-${exercise}`
    if (key.endsWith(suffix)) {
      return { wordId: key.slice(0, -suffix.length), exercise }
    }
  }
  return null
}

function SourceLogo({ source }: { source: string }) {
  const normalizedSource = source.toLocaleLowerCase()
  if (normalizedSource.includes('x.com')) return <span aria-hidden="true">𝕏</span>
  return <span aria-hidden="true">◎</span>
}

function sourceLogoClass(source: string) {
  const normalizedSource = source.toLocaleLowerCase()
  if (normalizedSource.includes('x.com')) return 'source-x'
  return 'source-site'
}

const REVIEW_MODES: StudyMode[] = ['Flashcards', 'Reverse Recall', 'Spelling']

export type LearningHubPageProps = {
  activeTab: LearningHubTab
  counts: Record<LearningHubTab, number>
  triageWords: WordRecord[]
  selectedInboxIds: string[]
  selectedWordId?: string
  ttsSettings: UserSettings
  meaningOf: (word: WordRecord) => string
  dueWords: WordRecord[]
  reviewsPaused: boolean
  targetLanguage: string
  queueWords: WordRecord[]
  words: WordRecord[]
  scores: Record<string, AdaptiveWordScore>
  onTabChange: (tab: LearningHubTab) => void
  onSelectWord: (id: string) => void
  onToggleInboxSelect: (id: string) => void
  onToggleAllInbox: () => void
  onBulkTriageAction: (status: InboxStatus) => void
  onToggleReviewsPaused: () => void
  onStartReview: (mode: StudyMode, wordIds?: string[]) => void
  onStartStudy: (mode: StudyMode, pool: PresetPool) => void
  onDismissWeaknesses: (items: Array<{ wordId: string; exercise: ExerciseType }>) => void
  onStudyQueue: () => void
  dailyGoal: number
  wordsStudiedToday: number
  streak: number
}

export function LearningHubPage({
  activeTab,
  counts,
  triageWords,
  selectedInboxIds,
  selectedWordId,
  ttsSettings,
  meaningOf,
  dueWords,
  reviewsPaused,
  targetLanguage,
  queueWords,
  words,
  scores,
  onTabChange,
  onSelectWord,
  onToggleInboxSelect,
  onToggleAllInbox,
  onBulkTriageAction,
  onToggleReviewsPaused,
  onStartReview,
  onStartStudy,
  onDismissWeaknesses,
  onStudyQueue,
  dailyGoal,
  wordsStudiedToday,
  streak,
}: LearningHubPageProps) {
  const t = useI18n()
  const locale = useLocale()
  const [reviewMode, setReviewMode] = useState<StudyMode>('Flashcards')
  const [hiddenDueIds, setHiddenDueIds] = useState<string[]>([])
  const [selectedWeaknessKeys, setSelectedWeaknessKeys] = useState<string[]>([])
  const [pendingDelete, setPendingDelete] = useState<'selected' | 'all' | null>(null)
  const visibleDueWords = dueWords.filter((word) => !hiddenDueIds.includes(word.id))
  const triageTab: InboxTab = activeTab === 'later' ? 'later' : 'new'
  const allTriageSelected = triageWords.length > 0 && selectedInboxIds.length === triageWords.length

  const scoreRows = words.flatMap((word) => {
    const score = scores[word.id]
    if (!score) return []
    return (Object.entries(score.exerciseScores) as [ExerciseType, number][])
      .filter(([, exerciseScore]) => score.attempts >= 2)
      .map(([exercise, exerciseScore]) => ({ word, exercise, exerciseScore, attempts: score.attempts }))
  })
  const weaknessRows = scoreRows.filter(({ exerciseScore }) => exerciseScore < 80)
  const weaknessKeys = weaknessRows.map(({ word, exercise }) => weaknessRowKey(word.id, exercise))
  const allWeaknessesSelected = weaknessKeys.length > 0 && selectedWeaknessKeys.length === weaknessKeys.length

  useEffect(() => {
    setSelectedWeaknessKeys((current) => current.filter((key) => weaknessKeys.includes(key)))
  }, [weaknessKeys])

  function toggleWeaknessSelection(rowKey: string) {
    setSelectedWeaknessKeys((current) => (
      current.includes(rowKey)
        ? current.filter((key) => key !== rowKey)
        : [...current, rowKey]
    ))
  }

  function confirmPendingDelete() {
    const keys = pendingDelete === 'all' ? weaknessKeys : selectedWeaknessKeys
    const items = keys
      .map((key) => parseWeaknessRowKey(key))
      .filter((item): item is { wordId: string; exercise: ExerciseType } => Boolean(item))
    if (items.length) onDismissWeaknesses(items)
    setSelectedWeaknessKeys([])
    setPendingDelete(null)
  }

  function handleStartReview() {
    if (counts.due > 0) {
      onTabChange('due')
      if (visibleDueWords.length) onStartReview(reviewMode, visibleDueWords.map((word) => word.id))
    }
  }

  const reviewModeLabelKey = reviewMode === 'Reverse Recall'
    ? 'review.modeRecall'
    : reviewMode === 'Spelling'
      ? 'review.modeSpelling'
      : 'review.modeFlashcards'

  return (
    <section className="learning-hub-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('learning.hubEyebrow')}</p>
          <h1>{t('learning.hubTitle')}</h1>
          <p className="settings-description">{t('learning.hubSubtitle')}</p>
        </div>
        {activeTab === 'due' && (
          <button type="button" className="secondary-button" onClick={onToggleReviewsPaused}>
            {reviewsPaused ? t('review.resume') : t('review.pause')}
          </button>
        )}
      </div>

      <div className="learning-hub-summary">
        <p className="learning-hub-summary-copy">
          {t('learning.summaryToday', { due: counts.due, new: counts.new, weak: counts.weak })}
        </p>
        <p className="learning-hub-goal-copy">
          {t('learning.goalProgress', { done: wordsStudiedToday, goal: dailyGoal, streak })}
        </p>
        <div className="learning-hub-summary-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={handleStartReview}
            disabled={reviewsPaused || counts.due === 0}
          >
            {t('learning.startReview')}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => onTabChange('queue')}
            disabled={counts.queue === 0}
          >
            {t('learning.studyQueue')}
          </button>
          <button
            type="button"
            className="add-button"
            onClick={() => onTabChange('new')}
            disabled={counts.new === 0}
          >
            {t('learning.triageNew')}
          </button>
        </div>
      </div>

      <div className="learning-hub-tabs" role="tablist" aria-label={t('learning.hubTitle')}>
        {LEARNING_HUB_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? 'active' : ''}
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => onTabChange(tab)}
          >
            {t(`learning.tab.${tab}` as MessageKey)} <span>{counts[tab]}</span>
          </button>
        ))}
      </div>

      {(activeTab === 'new' || activeTab === 'later') && (
        <>
          <div className="inbox-actions">
            <label className="selection-count">
              <input type="checkbox" checked={allTriageSelected} onChange={onToggleAllInbox} disabled={!triageWords.length} />
              {t('inbox.selected', { count: selectedInboxIds.length })}
            </label>
            <AnimatedReveal show={selectedInboxIds.length > 0} variant="bar" className="inbox-actions__bulk">
                <button type="button" className="inbox-action queue" onClick={() => onBulkTriageAction('queued')}>☷ {t('inbox.addQueue')}</button>
                {activeTab === 'new' && (
                  <button type="button" className="inbox-action later" onClick={() => onBulkTriageAction('later')}>◷ {t('inbox.later')}</button>
                )}
                <button type="button" className="inbox-action dismiss" onClick={() => onBulkTriageAction('dismissed')}>⊘ {t('inbox.dismiss')}</button>
            </AnimatedReveal>
          </div>
          <div className="inbox-list">
            {triageWords.length > 0 ? triageWords.map((word) => (
              <div className={`inbox-row inbox-row--selectable ${selectedWordId === word.id ? 'selected' : ''}`} key={word.id} onClick={() => onSelectWord(word.id)}>
                <input
                  type="checkbox"
                  checked={selectedInboxIds.includes(word.id)}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => onToggleInboxSelect(word.id)}
                  aria-label={t('aria.selectWord', { word: word.word })}
                />
                <div className="inbox-word-cell">
                  <div className="inbox-word-line">
                    <strong title={word.word}>{word.word}</strong>
                    <span className="learning-status-chip">{t(`learning.tab.${triageTab}` as MessageKey)}</span>
                    <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                    <TtsButton text={word.word} settings={ttsSettings} compact />
                  </div>
                  <p className="inbox-word-meaning" title={meaningOf(word)}>{meaningOf(word)}</p>
                  <p className="inbox-word-meta">
                    {word.source && (
                      <span className="source-cell">
                        <span className={`source-icon ${sourceLogoClass(word.source)}`}><SourceLogo source={word.source} /></span>
                        {word.source}
                      </span>
                    )}
                    {word.source && <span aria-hidden="true"> · </span>}
                    <span>{formatHubDate(word.addedAt, locale)}</span>
                  </p>
                </div>
              </div>
            )) : (
              <div className="empty-state inbox-empty">
                <span className="empty-icon">✓</span>
                <h2>{activeTab === 'new' ? t('inbox.clear') : t('inbox.noTab', { tab: t(`status.${activeTab}` as MessageKey) })}</h2>
                <p>{t('inbox.emptyBody')}</p>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'due' && (
        reviewsPaused ? (
          <div className="review-paused">
            <h2>{t('review.pausedTitle')}</h2>
            <p>{t('review.pausedBody')}</p>
            <button type="button" className="add-button" onClick={onToggleReviewsPaused}>{t('review.resume')}</button>
          </div>
        ) : visibleDueWords.length ? (
          <>
            <div className="review-summary">
              <strong>{visibleDueWords.length}</strong><span>{t('review.ready')}</span>
              <div className="review-mode-picker" role="group" aria-label={t('review.modeLabel')}>
                {REVIEW_MODES.map((mode) => {
                  const labelKey = mode === 'Reverse Recall'
                    ? 'review.modeRecall'
                    : mode === 'Spelling'
                      ? 'review.modeSpelling'
                      : 'review.modeFlashcards'
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={`filter-pill${reviewMode === mode ? ' selected' : ''}`}
                      onClick={() => setReviewMode(mode)}
                    >
                      {t(labelKey as MessageKey)}
                    </button>
                  )
                })}
              </div>
              <button type="button" className="add-button" onClick={() => onStartReview(reviewMode, visibleDueWords.map((word) => word.id))}>
                {t('review.start')} · {t(reviewModeLabelKey as MessageKey)}
              </button>
            </div>
            <div className="due-list">
              {visibleDueWords.map((word) => (
                <div className="due-row" key={word.id} onClick={() => onSelectWord(word.id)}>
                  <div>
                    <div className="due-word-line">
                      <strong>{word.word}</strong>
                      <span className="learning-status-chip">{t('learning.chipDue')}</span>
                      <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                    </div>
                    <span>{displayedMeaning(word, targetLanguage)}</span>
                  </div>
                  <span className="due-score">{t('review.dueLabel')}</span>
                  <button type="button" className="text-link" onClick={(event) => { event.stopPropagation(); setHiddenDueIds((ids) => [...ids, word.id]) }}>{t('inbox.later')}</button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">✓</span>
            <h2>{t('review.emptyTitle')}</h2>
            <p>{t('review.emptyBody')}</p>
          </div>
        )
      )}

      {activeTab === 'weak' && (
        <>
          {weaknessRows.length > 0 && (
            <div className="weaknesses-toolbar">
              <label className="selection-count">
                <input type="checkbox" checked={allWeaknessesSelected} onChange={() => setSelectedWeaknessKeys(allWeaknessesSelected ? [] : weaknessKeys)} aria-label={t('mistakes.selectAll')} />
                {t('mistakes.selected', { count: selectedWeaknessKeys.length })}
              </label>
              <div className="learning-hub-weak-actions">
                <AnimatedReveal show={selectedWeaknessKeys.length > 0} variant="bar" className="sessions-action-reveal">
                  <button type="button" className="weaknesses-action delete" onClick={() => setPendingDelete('selected')}>
                    {t('mistakes.deleteSelected')}
                  </button>
                </AnimatedReveal>
                <button type="button" className="text-link delete-link" onClick={() => setPendingDelete('all')}>{t('mistakes.deleteAll')}</button>
                <button type="button" className="add-button" onClick={() => onStartStudy('Flashcards', 'mistakes')} disabled={!weaknessRows.length}>{t('mistakes.review')}</button>
              </div>
            </div>
          )}
          <div className="weakness-list">
            {weaknessRows.length ? weaknessRows.map(({ word, exercise, exerciseScore, attempts }) => {
              const rowKey = weaknessRowKey(word.id, exercise)
              const status = attempts < 2 ? 'recent' : exerciseScore < 50 ? 'active' : 'improving'
              const mode = exercise === 'recall' ? 'Reverse Recall' : exercise === 'spelling' ? 'Spelling' : exercise === 'listening' ? 'Listening' : 'Classic Quiz'
              return (
                <article
                  className={`weakness-row${selectedWeaknessKeys.includes(rowKey) ? ' is-selected' : ''}`}
                  key={rowKey}
                  onClick={() => onSelectWord(word.id)}
                >
                  <input
                    type="checkbox"
                    className="weakness-select"
                    checked={selectedWeaknessKeys.includes(rowKey)}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggleWeaknessSelection(rowKey)}
                    aria-label={t('aria.selectWeakness', { word: word.word, exercise: t(`exercise.${exercise}` as MessageKey) })}
                  />
                  <div className="weakness-word">
                    <strong>{word.word}</strong>
                    <span className="learning-status-chip">{t(`exercise.${exercise}` as MessageKey)}</span>
                    <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                  </div>
                  <div className="weakness-reason">
                    <span className={`weakness-status ${status}`}>{status === 'recent' ? t('mistakes.recent') : status === 'active' ? t('mistakes.active') : t('mistakes.improving')}</span>
                    <small>{t('mistakes.scoreAttempts', { score: exerciseScore, attempts })}</small>
                  </div>
                  <button type="button" className="secondary-button" onClick={(event) => { event.stopPropagation(); onStartStudy(mode, 'mistakes') }}>{t('mistakes.practice', { mode: t(`mode.${mode}` as MessageKey) })}</button>
                </article>
              )
            }) : (
              <div className="empty-state">
                <span className="empty-icon">✓</span>
                <h2>{t('mistakes.emptyTitle')}</h2>
                <p>{t('mistakes.emptyBody')}</p>
              </div>
            )}
          </div>
          <ConfirmDialog
            open={pendingDelete !== null}
            title={pendingDelete === 'all' ? t('mistakes.deleteAll') : t('mistakes.deleteSelected')}
            message={pendingDelete === 'all'
              ? t('mistakes.confirmDeleteAll', { count: weaknessRows.length })
              : t('mistakes.confirmDeleteSelected', { count: selectedWeaknessKeys.length })}
            confirmLabel={t('common.delete')}
            cancelLabel={t('common.cancel')}
            tone="danger"
            onConfirm={confirmPendingDelete}
            onCancel={() => setPendingDelete(null)}
          />
        </>
      )}

      {activeTab === 'queue' && (
        queueWords.length > 0 ? (
          <>
            <div className="review-summary">
              <strong>{queueWords.length}</strong><span>{t('learning.queueReady')}</span>
              <button type="button" className="add-button" onClick={onStudyQueue}>{t('learning.queueStart')}</button>
            </div>
            <div className="inbox-list">
              {queueWords.map((word) => (
                <div className={`inbox-row ${selectedWordId === word.id ? 'selected' : ''}`} key={word.id} onClick={() => onSelectWord(word.id)}>
                  <div className="inbox-word-cell">
                    <div className="inbox-word-line">
                      <strong title={word.word}>{word.word}</strong>
                      <span className="learning-status-chip">{t('learning.chipQueued')}</span>
                      <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                      <TtsButton text={word.word} settings={ttsSettings} compact />
                    </div>
                    <p className="inbox-word-meaning" title={meaningOf(word)}>{meaningOf(word)}</p>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state inbox-empty">
            <span className="empty-icon">✓</span>
            <h2>{t('learning.queueEmpty')}</h2>
            <p>{t('learning.queueEmptyBody')}</p>
          </div>
        )
      )}
    </section>
  )
}
