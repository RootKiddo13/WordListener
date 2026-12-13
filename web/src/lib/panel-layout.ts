export const PANEL_LAYOUT_KEY = 'wordlistener.layout.v1'

export const DEFAULT_SIDEBAR_WIDTH = 180
export const DEFAULT_CONTEXT_WIDTH = 352

export const SIDEBAR_WIDTH_MIN = 152
export const SIDEBAR_WIDTH_MAX = 320
export const CONTEXT_WIDTH_MIN = 280
export const CONTEXT_WIDTH_MAX = 560

export type PanelLayout = {
  sidebarWidth: number
  contextWidth: number
}

export function clampSidebarWidth(width: number) {
  return Math.round(Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, width)))
}

export function clampContextWidth(width: number) {
  return Math.round(Math.min(CONTEXT_WIDTH_MAX, Math.max(CONTEXT_WIDTH_MIN, width)))
}

export function loadPanelLayout(): PanelLayout {
  try {
    const stored = localStorage.getItem(PANEL_LAYOUT_KEY)
    if (!stored) {
      return {
        sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
        contextWidth: DEFAULT_CONTEXT_WIDTH,
      }
    }

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object') {
      return {
        sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
        contextWidth: DEFAULT_CONTEXT_WIDTH,
      }
    }

    const candidate = parsed as Partial<PanelLayout>
    return {
      sidebarWidth: typeof candidate.sidebarWidth === 'number'
        ? clampSidebarWidth(candidate.sidebarWidth)
        : DEFAULT_SIDEBAR_WIDTH,
      contextWidth: typeof candidate.contextWidth === 'number'
        ? clampContextWidth(candidate.contextWidth)
        : DEFAULT_CONTEXT_WIDTH,
    }
  } catch {
    return {
      sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
      contextWidth: DEFAULT_CONTEXT_WIDTH,
    }
  }
}

export function savePanelLayout(layout: PanelLayout) {
  localStorage.setItem(PANEL_LAYOUT_KEY, JSON.stringify({
    sidebarWidth: clampSidebarWidth(layout.sidebarWidth),
    contextWidth: clampContextWidth(layout.contextWidth),
  }))
}
