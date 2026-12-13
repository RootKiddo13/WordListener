import { useState, type MouseEvent } from 'react'
import starFilledIcon from '../assets/star-filled.png'
import starOutlineIcon from '../assets/star-outline.png'

export function FavoriteIcon({ favorite }: { favorite: boolean }) {
  return (
    <img
      src={favorite ? starFilledIcon : starOutlineIcon}
      alt=""
      width={14}
      height={14}
      className="favorite-icon"
    />
  )
}

type StarButtonProps = {
  favorite: boolean
  onToggle: () => void
  className?: string
  stopPropagation?: boolean
  ariaLabel: string
}

export function StarButton({ favorite, onToggle, className = '', stopPropagation = false, ariaLabel }: StarButtonProps) {
  const [isAnimating, setIsAnimating] = useState(false)

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (stopPropagation) event.stopPropagation()
    setIsAnimating(true)
    onToggle()
    window.setTimeout(() => setIsAnimating(false), 300)
  }

  return (
    <button
      type="button"
      className={`star-button ${favorite ? 'favorite' : ''} ${isAnimating ? 'is-animating' : ''} ${className}`.trim()}
      onClick={handleClick}
      aria-label={ariaLabel}
    >
      <FavoriteIcon favorite={favorite} />
    </button>
  )
}
