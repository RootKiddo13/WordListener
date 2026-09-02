import type { CefrLevel } from './word-catalog'
import type { StudyMode } from './sessions'

export type PresetPool = 'all' | 'queued' | 'mistakes' | 'favorites' | 'tag' | 'catalog'

export type StudyPreset = {
  id: string
  name: string
  pool: PresetPool
  mode: StudyMode
  size: number
  tag?: string
  cefrLevels?: CefrLevel[]
}

export const PRESETS_STORAGE_KEY = 'wordlistener.study-presets.v1'

export function loadPresets(): StudyPreset[] {
  try {
    const stored = localStorage.getItem(PRESETS_STORAGE_KEY)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed.filter(isPreset) : []
  } catch {
    return []
  }
}

export function savePresets(presets: StudyPreset[]) {
  localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets))
}

export function createPreset(
  name: string,
  pool: PresetPool,
  mode: StudyMode,
  size: number,
  tag?: string,
  cefrLevels?: CefrLevel[],
): StudyPreset {
  return {
    id: `preset-${Date.now()}`,
    name: name.trim() || 'Untitled preset',
    pool,
    mode,
    size,
    ...(tag ? { tag } : {}),
    ...(cefrLevels?.length ? { cefrLevels } : {}),
  }
}

const VALID_POOLS = new Set<PresetPool>(['all', 'queued', 'mistakes', 'favorites', 'tag', 'catalog'])

function isPreset(value: unknown): value is StudyPreset {
  if (!value || typeof value !== 'object') return false
  const preset = value as Partial<StudyPreset>
  return (
    typeof preset.id === 'string' &&
    typeof preset.name === 'string' &&
    typeof preset.pool === 'string' &&
    VALID_POOLS.has(preset.pool as PresetPool) &&
    typeof preset.mode === 'string' &&
    typeof preset.size === 'number' &&
    (preset.cefrLevels === undefined || (
      Array.isArray(preset.cefrLevels) &&
      preset.cefrLevels.every((level) => typeof level === 'string')
    ))
  )
}
