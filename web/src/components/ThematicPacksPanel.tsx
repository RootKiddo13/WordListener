import { useI18n, type MessageKey } from '../i18n'
import { THEMATIC_PACKS } from '../lib/thematic-packs'
import type { CefrLevel } from '../word-catalog'

type ThematicPacksPanelProps = {
  savedWordKeys: Set<string>
  onAddPack: (words: string[], packTitle: string, cefr?: CefrLevel) => void
}

export function ThematicPacksPanel({ savedWordKeys, onAddPack }: ThematicPacksPanelProps) {
  const t = useI18n()

  return (
    <div className="thematic-packs">
      {THEMATIC_PACKS.map((pack) => {
        const unsaved = pack.words.filter((word) => !savedWordKeys.has(word.toLocaleLowerCase()))
        return (
          <article className="thematic-pack-card" key={pack.id}>
            <div className="thematic-pack-card__head">
              <div>
                <h3>{t(pack.titleKey as MessageKey)}</h3>
                <p className="muted-copy">{t(pack.descriptionKey as MessageKey)}</p>
              </div>
              {pack.cefr && <span className="cefr-tag">{pack.cefr}</span>}
            </div>
            <p className="thematic-pack-card__meta">
              {t('packs.wordCount', { count: pack.words.length })}
              {unsaved.length < pack.words.length && (
                <> · {t('packs.alreadySaved', { count: pack.words.length - unsaved.length })}</>
              )}
            </p>
            <div className="thematic-pack-card__preview">
              {pack.words.slice(0, 8).map((word) => (
                <span key={word} className="thematic-pack-chip">{word}</span>
              ))}
              {pack.words.length > 8 && <span className="muted-copy">+{pack.words.length - 8}</span>}
            </div>
            <button
              type="button"
              className="add-button"
              disabled={!unsaved.length}
              onClick={() => onAddPack(unsaved, t(pack.titleKey as MessageKey), pack.cefr)}
            >
              {unsaved.length ? t('packs.addToInbox', { count: unsaved.length }) : t('packs.allSaved')}
            </button>
          </article>
        )
      })}
    </div>
  )
}
