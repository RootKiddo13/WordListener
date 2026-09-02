import type { WordMaturity } from '../lib/word-maturity'
import { useI18n, type MessageKey } from '../i18n'

const MATURITY_LABEL_KEYS: Record<WordMaturity, MessageKey> = {
  new: 'maturity.new',
  learning: 'maturity.learning',
  reviewing: 'maturity.reviewing',
  mastered: 'maturity.mastered',
}

const MATURITY_SHORT_LABEL_KEYS: Record<WordMaturity, MessageKey> = {
  new: 'maturity.newShort',
  learning: 'maturity.learningShort',
  reviewing: 'maturity.reviewingShort',
  mastered: 'maturity.masteredShort',
}

type MaturityBadgeProps = {
  level: WordMaturity
  compact?: boolean
}

export function MaturityBadge({ level, compact = false }: MaturityBadgeProps) {
  const t = useI18n()
  const labelKey = compact ? MATURITY_SHORT_LABEL_KEYS[level] : MATURITY_LABEL_KEYS[level]
  return (
    <span
      className={`maturity-badge maturity-badge--${level}${compact ? ' maturity-badge--compact' : ''}`}
      title={t(MATURITY_LABEL_KEYS[level])}
    >
      {t(labelKey)}
    </span>
  )
}
