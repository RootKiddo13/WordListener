import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { useI18n } from '../i18n'

export type SearchSuggestion = {
  id: string
  label: string
  hint?: string
}

type SearchFieldProps = {
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel: string
  disabled?: boolean
  suggestions?: SearchSuggestion[]
  onSelectSuggestion?: (id: string) => void
  resultCount?: number
  inputRef?: Ref<HTMLInputElement>
}

export function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  disabled = false,
  suggestions = [],
  onSelectSuggestion,
  resultCount,
  inputRef,
}: SearchFieldProps) {
  const t = useI18n()
  const rootRef = useRef<HTMLDivElement>(null)
  const localInputRef = useRef<HTMLInputElement>(null)
  const [isFocused, setIsFocused] = useState(false)

  const query = value.trim()
  const showSuggestions = isFocused && !disabled && query.length >= 1
  const hasSuggestions = suggestions.length > 0

  useEffect(() => {
    if (!showSuggestions) return

    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setIsFocused(false)
      }
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFocused(false)
    }

    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [showSuggestions])

  const setRefs = (node: HTMLInputElement | null) => {
    localInputRef.current = node
    if (typeof inputRef === 'function') {
      inputRef(node)
    } else if (inputRef && 'current' in inputRef) {
      inputRef.current = node
    }
  }

  const handleSelect = (id: string) => {
    onSelectSuggestion?.(id)
    onChange('')
    setIsFocused(false)
    localInputRef.current?.blur()
  }

  return (
    <div className="search-field-wrap" ref={rootRef}>
      <label
        className={`search-field${isFocused ? ' is-focused' : ''}${value ? ' has-value' : ''}${disabled ? ' is-disabled' : ''}`}
      >
        <span className="search-field-icon" aria-hidden="true">⌕</span>
        <input
          ref={setRefs}
          type="search"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            window.setTimeout(() => {
              if (!rootRef.current?.contains(document.activeElement)) {
                setIsFocused(false)
              }
            }, 0)
          }}
          aria-label={ariaLabel}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
        />
        {resultCount !== undefined && value && (
          <span className="search-result-count">{t('search.resultCount', { count: resultCount })}</span>
        )}
        {value && !disabled && (
          <button
            type="button"
            className="search-clear"
            aria-label={t('aria.clearSearch')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onChange('')}
          >
            ×
          </button>
        )}
        {!value && !isFocused && !disabled && (
          <kbd className="search-kbd">Ctrl K</kbd>
        )}
      </label>
      {showSuggestions && (
        <div className="search-suggestions-panel filter-menu-panel is-open" role="listbox" aria-label={ariaLabel}>
          {hasSuggestions ? suggestions.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              className="filter-menu-option search-suggestion-option"
              style={{ '--i': Math.min(index, 7) } as CSSProperties}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleSelect(item.id)}
            >
              <span className="search-suggestion-label">{item.label}</span>
              {item.hint && <span className="search-suggestion-hint">{item.hint}</span>}
            </button>
          )) : (
            <p className="search-suggestions-empty">{t('search.noResults')}</p>
          )}
        </div>
      )}
    </div>
  )
}
