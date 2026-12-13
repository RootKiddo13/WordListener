'use client'

import { useEffect, useState, type MouseEvent } from 'react'
import { IoCheckmarkOutline } from 'react-icons/io5'
import { Button } from '../base-ui/button'
import { copyText } from '../../lib/clipboard'
import { cn } from '../../lib/utils'
import copyIcon from '../../assets/copy-icon.png'
import { useI18n } from '../../i18n'

type Button34Props = {
  value: string
  compact?: boolean
  stopPropagation?: boolean
  disabled?: boolean
}

const Button34 = ({ value, stopPropagation = false, disabled = false }: Button34Props) => {
  const [copied, setCopied] = useState(false)
  const t = useI18n()

  useEffect(() => () => setCopied(false), [])

  const handleCopy = async (event: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) event.stopPropagation()
    if (disabled || !value.trim()) return

    const didCopy = await copyText(value)
    if (!didCopy) return

    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Button
      variant="outline"
      className="copy-icon-button"
      onClick={handleCopy}
      disabled={copied || disabled || !value.trim()}
      aria-label={copied ? t('copy.copied') : t('copy.copy', { value })}
      title={copied ? t('copy.copied') : t('copy.copy', { value })}
    >
      <span className={cn('copy-icon-state', copied && 'is-success')}>
        {copied ? (
          <IoCheckmarkOutline aria-hidden="true" />
        ) : (
          <img src={copyIcon} alt="" width={14} height={14} className="copy-asset-icon" />
        )}
      </span>
    </Button>
  )
}

export default Button34
