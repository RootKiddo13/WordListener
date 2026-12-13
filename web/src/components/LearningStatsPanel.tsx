import { useMemo } from 'react'
import type { AdaptiveWordScore } from '../learning-intelligence'
import { buildLearningDashboard } from '../lib/learning-stats'
import type { LearningGoalsState } from '../lib/learning-goals'
import type { WordMaturity } from '../lib/word-maturity'
import type { StudySession } from '../sessions'
import type { WordRecord } from '../types'
import { CEFR_LEVELS } from '../word-catalog'
import { useI18n, type MessageKey } from '../i18n'
import { MaturityBadge } from './MaturityBadge'

type LearningStatsPanelProps = {
  sessions: StudySession[]
  words: WordRecord[]
  scores: Record<string, AdaptiveWordScore>
  goals: LearningGoalsState
}

const MATURITY_ORDER: WordMaturity[] = ['new', 'learning', 'reviewing', 'mastered']

function studyModeLabelKey(mode: string): MessageKey {
  return `mode.${mode}` as MessageKey
}

export function LearningStatsPanel({ sessions, words, scores, goals }: LearningStatsPanelProps) {
  const t = useI18n()
  const dashboard = useMemo(
    () => buildLearningDashboard({ sessions, words, scores, goals }),
    [sessions, words, scores, goals],
  )

  const maxActivity = Math.max(1, ...dashboard.activityLast7Days.map((day) => day.answers))
  const cefrEntries = [
    ...CEFR_LEVELS.map((level) => [level, dashboard.cefrDistribution[level] ?? 0] as const),
    ...(dashboard.cefrDistribution.Unknown ? [['Unknown', dashboard.cefrDistribution.Unknown] as const] : []),
  ]

  return (
    <section className="learning-stats-panel" aria-label={t('stats.activityTitle')}>
      <div className="learning-stats-grid">
        <article className="learning-stats-card">
          <p className="section-label">{t('stats.weeklyAccuracy')}</p>
          <strong>{dashboard.weeklyWordsStudied ? `${dashboard.weeklyAccuracy}%` : '—'}</strong>
          <span className="muted-copy">
            {dashboard.weeklyWordsStudied
              ? t('stats.wordsThisWeek', { count: dashboard.weeklyWordsStudied })
              : t('stats.noData')}
          </span>
        </article>

        <article className="learning-stats-card">
          <p className="section-label">{t('stats.streakDays')}</p>
          <strong>{dashboard.currentStreak}</strong>
          <span className="muted-copy">{t('learning.goalProgress', {
            done: dashboard.wordsStudiedToday,
            goal: dashboard.dailyGoal,
            streak: dashboard.currentStreak,
          })}</span>
        </article>

        <article className="learning-stats-card">
          <p className="section-label">{t('stats.weakestMode')}</p>
          {dashboard.weakestMode ? (
            <>
              <strong>{dashboard.weakestModeAccuracy}%</strong>
              <span className="muted-copy">{t(studyModeLabelKey(dashboard.weakestMode))}</span>
            </>
          ) : (
            <span className="muted-copy">{t('stats.noData')}</span>
          )}
        </article>

        <article className="learning-stats-card learning-stats-card--wide">
          <p className="section-label">{t('stats.activityTitle')}</p>
          <div className="activity-bars" role="img" aria-label={t('stats.activityTitle')}>
            {dashboard.activityLast7Days.map((day) => (
              <div className="activity-bar" key={day.date}>
                <span
                  className="activity-bar__fill"
                  style={{ height: `${Math.max(8, (day.answers / maxActivity) * 100)}%` }}
                />
                <small>{day.date.slice(5)}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="learning-stats-card learning-stats-card--wide">
          <p className="section-label">{t('stats.cefrDistribution')}</p>
          <div className="distribution-row">
            {cefrEntries.map(([level, count]) => (
              <span key={level} className="distribution-chip">
                {level} <strong>{count}</strong>
              </span>
            ))}
          </div>
        </article>

        <article className="learning-stats-card learning-stats-card--wide">
          <p className="section-label">{t('stats.maturityDistribution')}</p>
          <div className="distribution-row">
            {MATURITY_ORDER.map((level) => (
              <span key={level} className="distribution-chip">
                <MaturityBadge level={level} compact />
                <strong>{dashboard.maturityDistribution[level]}</strong>
              </span>
            ))}
          </div>
        </article>
      </div>
    </section>
  )
}
