import { useEffect, useRef, type CSSProperties } from 'react'
import { AnimatedReveal } from './AnimatedReveal'

export type FilterMenuOption = {
  value: string
  label: string
}

type FilterMenuProps = {
  menuId: string
  label: string
  value: string
  options: FilterMenuOption[]
  defaultValue: string
  onChange: (value: string) => void
  ariaLabel: string
  openMenuId: string | null
  onOpenMenuIdChange: (id: string | null) => void
  fieldLabel?: string
  variant?: 'filter' | 'settings'
}

export function FilterMenu({
  menuId,
  label,
  value,
  options,
  defaultValue,
  onChange,
  ariaLabel,
  openMenuId,
  onOpenMenuIdChange,
  fieldLabel,
  variant = 'filter',
}: FilterMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const isOpen = openMenuId === menuId
  const isSettings = variant === 'settings'
  const isActive = value !== defaultValue
  const selectedOption = options.find((option) => option.value === value)
  const triggerLabel = isSettings
    ? (selectedOption?.label ?? label)
    : (isActive && selectedOption ? selectedOption.label : label)

  useEffect(() => {
    if (!isOpen) return

    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        onOpenMenuIdChange(null)
      }
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenMenuIdChange(null)
    }

    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isOpen, onOpenMenuIdChange])

  const menu = (
    <div className={isSettings ? 'settings-menu filter-menu' : 'filter-menu'} ref={rootRef}>
      <button
        type="button"
        className={
          isSettings
            ? `settings-menu-trigger${isOpen ? ' open' : ''}`
            : `filter-pill ${isActive ? 'selected' : ''} ${isOpen ? 'open' : ''}`
        }
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={() => onOpenMenuIdChange(isOpen ? null : menuId)}
      >
        <span className="filter-menu-label">{triggerLabel}</span>
        <span className="filter-menu-chevron" aria-hidden="true">⌄</span>
      </button>
      <AnimatedReveal show={isOpen} variant="popoverDown" className={`filter-menu-panel is-open${isSettings ? ' settings-menu-panel' : ''}`} role="listbox" aria-label={ariaLabel}>
          {options.map((option, index) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className={`filter-menu-option ${option.value === value ? 'selected' : ''}`}
              style={{ '--i': Math.min(index, 7) } as CSSProperties}
              onClick={() => {
                onChange(option.value)
                onOpenMenuIdChange(null)
              }}
            >
              {option.label}
            </button>
          ))}
      </AnimatedReveal>
    </div>
  )

  if (!fieldLabel) return menu

  return (
    <div className="toolbar-filters-field">
      <span className="toolbar-filters-field-label">{fieldLabel}</span>
      {menu}
    </div>
  )
}
