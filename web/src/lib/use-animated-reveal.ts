import { useEffect, useState } from 'react'

const REVEAL_DURATIONS = {
  bar: 200,
  dialog: 220,
  backdrop: 180,
  popoverUp: 200,
  popoverDown: 200,
} as const

export type RevealVariant = keyof typeof REVEAL_DURATIONS

export function revealDuration(variant: RevealVariant): number {
  return REVEAL_DURATIONS[variant]
}

type RevealState = 'hidden' | 'visible' | 'exiting'

export function useAnimatedReveal(visible: boolean, variant: RevealVariant = 'bar') {
  const duration = REVEAL_DURATIONS[variant]
  const [state, setState] = useState<RevealState>(() => (visible ? 'visible' : 'hidden'))

  useEffect(() => {
    if (visible) {
      setState('visible')
      return
    }

    setState((current) => (current === 'hidden' ? 'hidden' : 'exiting'))
  }, [visible])

  useEffect(() => {
    if (state !== 'exiting') return

    const timer = window.setTimeout(() => setState('hidden'), duration)
    return () => window.clearTimeout(timer)
  }, [state, duration])

  return {
    mounted: state !== 'hidden',
    exiting: state === 'exiting',
    duration,
  }
}
