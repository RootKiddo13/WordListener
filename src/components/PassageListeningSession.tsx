import { useCallback, useEffect, useRef, useState } from 'react'
import { PassageAudioBar } from './PassageAudioBar'
import { useI18n, useLocale } from '../i18n'
import type { ListeningPassage } from '../lib/listening-passages'
import type { UserSettings } from '../settings'
import {
  formatStudyDuration,
  sessionProgress,
  sessionSummary,
  type StudySession,
} from '../sessions'
import { stopTts } from '../tts'

type PassageListeningSessionProps = {
  session: StudySession
  passage: ListeningPassage
  ttsSettings: UserSettings
  onAnswer: (correct: boolean) => void
  onAbandon: () => void
  onBackToHub: () => void
  onOpenSessions: () => void
  onVolumeChange?: (volume: number) => void
}

export function PassageListeningSession({
  session,
  passage,
  ttsSettings,
  onAnswer,
  onAbandon,
  onBackToHub,
  onOpenSessions,
  onVolumeChange,
}: PassageListeningSessionProps) {
  const t = useI18n()
  const locale = useLocale()
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [phase, setPhase] = useState<'listen' | 'questions'>(() => (
    session.currentIndex > 0 ? 'questions' : 'listen'
  ))
  const [audioEnded, setAudioEnded] = useState(false)
  const [transcriptVisible, setTranscriptVisible] = useState(false)
  const [translationVisible, setTranslationVisible] = useState(false)
  const answerTimerRef = useRef<number | null>(null)
  const question = passage.questions[session.currentIndex]
  const progress = sessionProgress(session)
  const revealed = session.status === 'completed'

  useEffect(() => () => {
    stopTts()
    if (answerTimerRef.current !== null) window.clearTimeout(answerTimerRef.current)
  }, [])

  useEffect(() => {
    setSelectedIndex(null)
  }, [session.currentIndex, session.id])

  useEffect(() => {
    setPhase(session.currentIndex > 0 ? 'questions' : 'listen')
    setAudioEnded(false)
    setTranscriptVisible(false)
    setTranslationVisible(false)
    // Only a brand new session restarts the listening stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id])

  const handleAudioEnded = useCallback(() => {
    setAudioEnded(true)
  }, [])

  function choose(index: number) {
    if (revealed || selectedIndex !== null || !question) return
    setSelectedIndex(index)
    const correct = index === question.correctIndex
    if (answerTimerRef.current !== null) window.clearTimeout(answerTimerRef.current)
    answerTimerRef.current = window.setTimeout(() => {
      answerTimerRef.current = null
      onAnswer(correct)
    }, 650)
  }

  if (revealed) {
    const summary = sessionSummary(session)
    return (
      <section className="study-page study-page--reveal">
        <div className="page-heading passage-listening-reveal-heading">
          <div>
            <p className="eyebrow">{t('study.completeEyebrow')}</p>
            <h1>{passage.title}</h1>
            <p className="settings-description">{t('study.completeHint')}</p>
          </div>
        </div>
        <div className="study-complete-card passage-listening-reveal">
          <p className="section-label">{t('study.summaryTitle')}</p>
          <strong>{progress.accuracy}%</strong>
          <span>{t('study.passageScore', { correct: summary.correct, total: progress.total })}</span>
          <div className="session-stat-row">
            <span>{formatStudyDuration(summary.durationMs, locale)}</span>
            <small>{t('study.summaryDuration')}</small>
          </div>
          <p className="section-label">{t('study.passageTranscript')}</p>
          <p className="passage-listening-transcript">{passage.text}</p>
          <div className="passage-translation-help">
            <button
              type="button"
              className="passage-translation-help__toggle text-link"
              onClick={() => setTranslationVisible((current) => !current)}
              aria-expanded={translationVisible}
              aria-controls="passage-listening-translation"
            >
              {t(translationVisible ? 'study.passageHideTranslation' : 'study.passageShowTranslation')}
            </button>
            {translationVisible && (
              <div id="passage-listening-translation" className="passage-translation-help__content">
                <p>{passage.textTr}</p>
              </div>
            )}
          </div>
          <ol className="passage-listening-review">
            {passage.questions.map((item, index) => {
              const result = session.results[index]
              return (
                <li key={item.id}>
                  <p>{item.prompt}</p>
                  <small className={result?.correct ? 'is-correct' : 'is-wrong'}>
                    {item.choices[item.correctIndex]}
                  </small>
                </li>
              )
            })}
          </ol>
          <div className="study-complete-actions">
            <button type="button" className="add-button" onClick={onBackToHub}>{t('study.returnToStudy')}</button>
            <button type="button" className="secondary-button" onClick={onOpenSessions}>{t('study.history')}</button>
          </div>
        </div>
      </section>
    )
  }

  if (!question) return null

  return (
    <section className="study-page study-page--runtime">
      <div className="study-runtime-heading">
        <div>
          <button type="button" className="study-back-hub text-link" onClick={onBackToHub}>{t('study.backToHub')}</button>
          <p className="eyebrow">{t('study.now')}</p>
          <h1>{passage.title}</h1>
        </div>
        <button className="secondary-button" onClick={onAbandon}>{t('study.abandon')}</button>
      </div>
      <div className="study-progress">
        <span>{progress.answered} / {progress.total}</span>
        <div className="study-progress-track">
          <span style={{ width: `${progress.total ? (progress.answered / progress.total) * 100 : 0}%` }} />
        </div>
        <span className="study-progress-accuracy">{progress.accuracy}% {t('study.accuracy')}</span>
      </div>
      <article className="question-card passage-listening-card">
        <p className="section-label">
          {t('studyMode.Listening')} · {phase === 'listen'
            ? t('study.passageStageListen')
            : t('study.passageQuestion', { n: session.currentIndex + 1 })}
        </p>
        <p className="question-prompt listening-prompt">
          {phase === 'listen' ? t('study.passageListenPrompt') : t('study.passageListenAgainHint')}
        </p>
        <PassageAudioBar
          text={passage.text}
          settings={ttsSettings}
          language="English"
          autoPlay
          onEnded={handleAudioEnded}
          onVolumeChange={onVolumeChange}
        />
        {phase === 'listen' ? (
          <>
            <div className="passage-transcript-help">
              <button
                type="button"
                className="passage-transcript-help__toggle text-link"
                onClick={() => setTranscriptVisible((current) => !current)}
                aria-expanded={transcriptVisible}
                aria-controls="passage-listening-transcript-help"
              >
                {t(transcriptVisible ? 'study.passageHideTranscript' : 'study.passageShowTranscript')}
              </button>
              {transcriptVisible && (
                <div
                  id="passage-listening-transcript-help"
                  className="passage-transcript-help__content"
                >
                  <p>{passage.text}</p>
                </div>
              )}
            </div>
            <div className="passage-translation-help passage-translation-help--listen">
              <button
                type="button"
                className="passage-translation-help__toggle text-link"
                onClick={() => setTranslationVisible((current) => !current)}
                aria-expanded={translationVisible}
                aria-controls="passage-listening-translation-help"
              >
                {t(translationVisible ? 'study.passageHideTranslation' : 'study.passageShowTranslation')}
              </button>
              {translationVisible && (
                <div
                  id="passage-listening-translation-help"
                  className="passage-translation-help__content"
                >
                  <p>{passage.textTr}</p>
                </div>
              )}
            </div>
            <div className="passage-listening-gate">
              <button
                type="button"
                className={audioEnded ? 'add-button' : 'secondary-button'}
                onClick={() => setPhase('questions')}
              >
                {t('study.passageStartQuestions')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="question-prompt">{question.prompt}</p>
            <div className="quiz-options">
              {question.choices.map((choice, index) => {
                const isSelected = selectedIndex === index
                const showCorrect = selectedIndex !== null && index === question.correctIndex
                const showWrong = isSelected && selectedIndex !== question.correctIndex
                return (
                  <button
                    type="button"
                    className={`quiz-option${showCorrect ? ' is-correct' : ''}${showWrong ? ' is-wrong' : ''}`}
                    key={`${question.id}-${index}`}
                    disabled={selectedIndex !== null}
                    onClick={() => choose(index)}
                  >
                    <span className="quiz-option-index" aria-hidden="true">{index + 1}</span>
                    <span>{choice}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </article>
    </section>
  )
}
