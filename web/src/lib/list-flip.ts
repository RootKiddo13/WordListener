const FLIP_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const FLIP_DURATION_MS = 220

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function captureRowPositions(container: HTMLElement): Map<string, number> {
  const positions = new Map<string, number>()
  container.querySelectorAll('[data-word-id]').forEach((element) => {
    const wordId = element.getAttribute('data-word-id')
    if (!wordId) return
    positions.set(wordId, element.getBoundingClientRect().top)
  })
  return positions
}

export function playListFlip(container: HTMLElement, previousPositions: Map<string, number>): void {
  if (prefersReducedMotion() || previousPositions.size === 0) return

  const elements: HTMLElement[] = []

  container.querySelectorAll<HTMLElement>('[data-word-id]').forEach((element) => {
    const wordId = element.getAttribute('data-word-id')
    if (!wordId) return

    const oldTop = previousPositions.get(wordId)
    if (oldTop === undefined) return

    const delta = oldTop - element.getBoundingClientRect().top
    if (Math.abs(delta) < 1) return

    element.style.willChange = 'transform'
    element.style.transform = `translateY(${delta}px)`
    element.style.transition = 'none'
    elements.push(element)
  })

  if (elements.length === 0) return

  requestAnimationFrame(() => {
    elements.forEach((element) => {
      element.style.transition = `transform ${FLIP_DURATION_MS}ms ${FLIP_EASE}`
      element.style.transform = ''
    })

    const cleanup = () => {
      elements.forEach((element) => {
        element.style.transition = ''
        element.style.transform = ''
        element.style.willChange = ''
      })
    }

    let cleaned = false
    const finish = () => {
      if (cleaned) return
      cleaned = true
      cleanup()
    }

    let remaining = elements.length
    const onEnd = (event: TransitionEvent) => {
      if (event.propertyName !== 'transform') return
      remaining -= 1
      if (remaining <= 0) finish()
    }

    elements.forEach((element) => {
      element.addEventListener('transitionend', onEnd)
    })

    window.setTimeout(finish, FLIP_DURATION_MS + 50)
  })
}
