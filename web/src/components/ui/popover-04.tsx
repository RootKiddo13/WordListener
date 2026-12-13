'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2Icon, VolumeXIcon } from 'lucide-react'
import { Button } from '../base-ui/button'
import { AnimatedReveal } from '../AnimatedReveal'
import { cn } from '../../lib/utils'

type Popover4Props = {
  value?: number
  onValueChange?: (value: number) => void
}

const Popover4 = ({ value, onValueChange }: Popover4Props) => {
  const [open, setOpen] = useState(false)
  const [internalValue, setInternalValue] = useState(45)
  const rootRef = useRef<HTMLDivElement>(null)
  const volume = value ?? internalValue

  useEffect(() => {
    if (!open) return

    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handleOutsidePointer)
    return () => document.removeEventListener('pointerdown', handleOutsidePointer)
  }, [open])

  function updateVolume(nextValue: number) {
    const clampedValue = Math.min(100, Math.max(0, nextValue))
    if (value === undefined) setInternalValue(clampedValue)
    onValueChange?.(clampedValue)
  }

  return (
    <div className="volume-popover" ref={rootRef}>
      <Button
        variant="outline"
        className={cn('volume-trigger', open && 'open')}
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Volume control"
        title="Volume control"
      >
        <Volume2Icon aria-hidden="true" />
      </Button>
      <AnimatedReveal show={open} variant="popoverDown" className="volume-popover-content" role="dialog" aria-label="Audio output">
          <div className="volume-popover-heading">
            <div>
              <strong>Audio Output</strong>
              <span>Master session volume</span>
            </div>
            <output>{volume}%</output>
          </div>
          <div className="volume-slider-row">
            <VolumeXIcon aria-hidden="true" />
            <input
              type="range"
              min="0"
              max="100"
              value={volume}
              onChange={(event) => updateVolume(Number(event.target.value))}
              aria-label="Volume"
            />
            <Volume2Icon aria-hidden="true" />
          </div>
          <div className="volume-preset-actions">
            <button onClick={() => updateVolume(0)}>Mute</button>
            <button onClick={() => updateVolume(100)}>Maximum</button>
          </div>
      </AnimatedReveal>
    </div>
  )
}

export default Popover4
