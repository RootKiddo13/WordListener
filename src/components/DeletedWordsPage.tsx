import { useMemo, useState } from 'react'
import trashRedIcon from '../assets/trash-red.png'
import {
  countDeletedByFrom,
  filterDeletedWords,
  idsOlderThanDays,
  listDeletedWords,
  type DeletedAgeRange,
  type DeletedFromFilter,
} from '../lib/deleted-words'
import type { MessageKey } from '../i18n'
import type { WordRecord } from '../types'
import { AnimatedReveal } from './AnimatedReveal'
import { ConfirmDialog } from './ConfirmDialog'

type DeletedWordsPageProps = {
  words: WordRecord[]
  locale: string
  meaningOf: (word: WordRecord) => string
  onRestore: (ids: string[]) => void
  onPermanentDelete: (ids: string[]) => void
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
  formatDate: (value: string, locale: string) => string
}

type ConfirmKind = 'forever' | 'empty' | 'older'

const FROM_FILTERS: DeletedFromFilter[] = [
  'all',
  'library',
  'library-bulk',
  'detail',
  'watch-word',
  'watch-session',
  'legacy',
]

const RANGE_FILTERS: DeletedAgeRange[] = ['all', 'today', 'week', 'older']

const FROM_LABEL: Record<DeletedFromFilter, MessageKey> = {
  all: 'deleted.from.all',
  library: 'deleted.from.library',
  'library-bulk': 'deleted.from.library-bulk',
  detail: 'deleted.from.detail',
  'watch-word': 'deleted.from.watch-word',
  'watch-session': 'deleted.from.watch-session',
  legacy: 'deleted.from.legacy',
}

const RANGE_LABEL: Record<DeletedAgeRange, MessageKey> = {
  all: 'deleted.range.all',
  today: 'deleted.range.today',
  week: 'deleted.range.week',
  older: 'deleted.range.older',
}

export function DeletedWordsPage({
  words,
  locale,
  meaningOf,
  onRestore,
  onPermanentDelete,
  t,
  formatDate,
}: DeletedWordsPageProps) {
  const [query, setQuery] = useState('')
  const [from, setFrom] = useState<DeletedFromFilter>('all')
  const [range, setRange] = useState<DeletedAgeRange>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; ids: string[] } | null>(null)

  const deleted = useMemo(() => listDeletedWords(words), [words])
  const counts = useMemo(() => countDeletedByFrom(words), [words])
  const visible = useMemo(
    () => filterDeletedWords(words, { query, from, range }),
    [words, query, from, range],
  )
  const olderIds = useMemo(() => idsOlderThanDays(words, 30), [words])

  function toggleId(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id])
  }

  function toggleAll() {
    setSelectedIds((current) => (
      visible.length > 0 && visible.every((word) => current.includes(word.id))
        ? []
        : visible.map((word) => word.id)
    ))
  }

  function restoreIds(ids: string[]) {
    if (!ids.length) return
    onRestore(ids)
    setSelectedIds((current) => current.filter((id) => !ids.includes(id)))
  }

  function requestDelete(kind: ConfirmKind, ids: string[]) {
    if (!ids.length) return
    setConfirm({ kind, ids })
  }

  const confirmCopy = confirm
    ? confirm.kind === 'empty'
      ? { title: t('deleted.confirmEmptyTitle'), body: t('deleted.confirmEmptyBody', { count: confirm.ids.length }) }
      : confirm.kind === 'older'
        ? { title: t('deleted.confirmOlderTitle'), body: t('deleted.confirmOlderBody', { count: confirm.ids.length }) }
        : { title: t('deleted.confirmForeverTitle'), body: t('deleted.confirmForeverBody', { count: confirm.ids.length }) }
    : null

  return (
    <section className="deleted-words-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('deleted.eyebrow')}</p>
          <h1>{t('deleted.title')} <span>{t('library.wordCount', { count: deleted.length })}</span></h1>
          <p className="settings-description">{t('deleted.subtitle', { count: deleted.length })}</p>
        </div>
      </div>

      <div className="deleted-words-toolbar">
        <label className="deleted-words-search">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('search.deleted')}
            aria-label={t('search.deleted')}
          />
        </label>
        <div className="deleted-words-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={!olderIds.length}
            onClick={() => requestDelete('older', olderIds)}
          >
            {t('deleted.deleteOlder')}
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={!deleted.length}
            onClick={() => requestDelete('empty', deleted.map((word) => word.id))}
          >
            {t('deleted.emptyBin')}
          </button>
        </div>
      </div>

      <div className="filter-group deleted-words-filters">
        {FROM_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={`filter-pill ${from === value ? 'selected' : ''}`}
            onClick={() => setFrom(value)}
          >
            {t(FROM_LABEL[value])}
            {value !== 'all' && counts[value] > 0 ? ` ${counts[value]}` : value === 'all' ? ` ${counts.all}` : ''}
          </button>
        ))}
      </div>
      <div className="filter-group deleted-words-filters">
        {RANGE_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={`filter-pill ${range === value ? 'selected' : ''}`}
            onClick={() => setRange(value)}
          >
            {t(RANGE_LABEL[value])}
          </button>
        ))}
      </div>

      <AnimatedReveal show={selectedIds.length > 0} variant="bar" className="library-bulk">
        <span className="selection-count">{t('inbox.selected', { count: selectedIds.length })}</span>
        <div>
          <button type="button" className="inbox-action queue" onClick={() => restoreIds(selectedIds)}>
            {t('deleted.restore')}
          </button>
          <button type="button" className="inbox-action dismiss" onClick={() => requestDelete('forever', selectedIds)}>
            {t('deleted.deleteForever')}
          </button>
        </div>
      </AnimatedReveal>

      {visible.length > 0 ? (
        <div className="deleted-words-list">
          <div className="deleted-words-list-header">
            <input
              type="checkbox"
              checked={visible.length > 0 && visible.every((word) => selectedIds.includes(word.id))}
              ref={(node) => {
                if (!node) return
                const someSelected = visible.some((word) => selectedIds.includes(word.id))
                const allSelected = visible.length > 0 && visible.every((word) => selectedIds.includes(word.id))
                node.indeterminate = someSelected && !allSelected
              }}
              onChange={toggleAll}
              aria-label={t('aria.selectAll')}
            />
            <span>{t('col.word')}</span>
            <span>{t('deleted.from.all')}</span>
            <span></span>
          </div>
          {visible.map((word) => {
            const group = word.deletedFrom && FROM_LABEL[word.deletedFrom] ? word.deletedFrom : 'legacy'
            const when = word.deletedAt || word.addedAt
            return (
              <article
                key={word.id}
                className={`deleted-words-row${selectedIds.includes(word.id) ? ' is-checked' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(word.id)}
                  onChange={() => toggleId(word.id)}
                  aria-label={t('aria.selectWord', { word: word.word })}
                />
                <div className="deleted-words-row__main">
                  <strong>{word.word}</strong>
                  <p>{meaningOf(word) || '—'}</p>
                  <span className="deleted-words-row__meta">
                    {when ? t('deleted.when', { date: formatDate(when, locale) }) : t('deleted.unknownWhen')}
                  </span>
                </div>
                <span className="deleted-words-row__from">{t(FROM_LABEL[group])}</span>
                <div className="deleted-words-row__actions">
                  <button type="button" className="secondary-button" onClick={() => restoreIds([word.id])}>
                    {t('deleted.restore')}
                  </button>
                  <button
                    type="button"
                    className="icon-button delete-button"
                    onClick={() => requestDelete('forever', [word.id])}
                    aria-label={t('aria.deleteNamed', { name: word.word })}
                  >
                    <img src={trashRedIcon} alt="" width={14} height={14} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon">⌫</span>
          <h2>{deleted.length && (query || from !== 'all' || range !== 'all') ? t('deleted.emptyFilter') : t('deleted.empty')}</h2>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirmCopy?.title ?? ''}
        message={confirmCopy?.body ?? ''}
        confirmLabel={t('deleted.deleteForever')}
        cancelLabel={t('common.cancel')}
        tone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return
          onPermanentDelete(confirm.ids)
          setSelectedIds((current) => current.filter((id) => !confirm.ids.includes(id)))
          setConfirm(null)
        }}
      />
    </section>
  )
}
