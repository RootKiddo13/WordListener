import { useMemo, useState } from 'react'
import type { WordRecord } from '../types'
import { useI18n } from '../i18n'

type ReadingModePanelProps = {
  knownWords: WordRecord[]
  onAddWord: (word: string) => void
}

function tokenizeText(text: string) {
  const matches = text.match(/[A-Za-zÀ-ÖØ-öø-ÿ'-]+/g) ?? []
  return matches.map((token) => ({
    raw: token,
    normalized: token.toLocaleLowerCase().replace(/^'+|'+$/g, ''),
  }))
}

export function ReadingModePanel({ knownWords, onAddWord }: ReadingModePanelProps) {
  const t = useI18n()
  const [text, setText] = useState('')

  const knownSet = useMemo(
    () => new Set(knownWords.map((word) => word.word.toLocaleLowerCase())),
    [knownWords],
  )

  const tokens = useMemo(() => tokenizeText(text), [text])
  const unknownTokens = useMemo(
    () => [...new Set(tokens.map((token) => token.normalized).filter((word) => word.length > 1 && !knownSet.has(word)))],
    [tokens, knownSet],
  )

  return (
    <div className="reading-mode">
      <label className="reading-mode-input">
        <span className="section-label">{t('reading.pasteLabel')}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t('reading.placeholder')}
          rows={8}
        />
      </label>

      {text.trim() ? (
        <>
          <p className="reading-mode-summary muted-copy">
            {t('reading.summary', { unknown: unknownTokens.length, total: tokens.length })}
          </p>
          <div className="reading-mode-preview" aria-label={t('reading.preview')}>
            {tokens.map((token, index) => {
              const isUnknown = token.normalized.length > 1 && !knownSet.has(token.normalized)
              if (!isUnknown) {
                return <span key={`${token.raw}-${index}`}>{token.raw} </span>
              }
              return (
                <button
                  key={`${token.raw}-${index}`}
                  type="button"
                  className="reading-token"
                  onClick={() => onAddWord(token.normalized)}
                  title={t('reading.addToInbox')}
                >
                  {token.raw}
                </button>
              )
            })}
          </div>
          {unknownTokens.length > 0 && (
            <div className="reading-mode-list">
              <p className="section-label">{t('reading.unknownWords')}</p>
              <div className="reading-mode-chips">
                {unknownTokens.map((word) => (
                  <button key={word} type="button" className="filter-pill" onClick={() => onAddWord(word)}>
                    + {word}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="muted-copy">{t('reading.emptyHint')}</p>
      )}
    </div>
  )
}
