import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { savePanelLayout } from './panel-layout'

type ResizeDirection = 'sidebar' | 'context'

type UsePanelResizeOptions = {
  direction: ResizeDirection
  width: number
  onWidthChange: (width: number) => void
  min: number
  max: number
  getPersistedLayout: () => { sidebarWidth: number; contextWidth: number }
}

export function usePanelResize({
  direction,
  width,
  onWidthChange,
  min,
  max,
  getPersistedLayout,
}: UsePanelResizeOptions) {
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  const clampWidth = useCallback((nextWidth: number) => (
    Math.round(Math.min(max, Math.max(min, nextWidth)))
  ), [max, min])

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { startX: event.clientX, startWidth: width }
    document.body.classList.add('is-panel-resizing')
  }, [width])

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return

    const deltaX = event.clientX - dragRef.current.startX
    const signedDelta = direction === 'sidebar' ? deltaX : -deltaX
    onWidthChange(clampWidth(dragRef.current.startWidth + signedDelta))
  }, [clampWidth, direction, onWidthChange])

  const finishResize = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return

    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    document.body.classList.remove('is-panel-resizing')
    savePanelLayout(getPersistedLayout())
  }, [getPersistedLayout])

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    finishResize(event)
  }, [finishResize])

  const onPointerCancel = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    finishResize(event)
  }, [finishResize])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  }
}
