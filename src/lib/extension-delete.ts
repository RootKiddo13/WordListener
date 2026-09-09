import type { WordRecord } from '../types'

export function extensionWordsToDelete(
  words: readonly WordRecord[],
  ids: readonly string[],
): string[] {
  const idSet = new Set(ids)
  const seen = new Set<string>()
  const keys: string[] = []

  for (const word of words) {
    if (!idSet.has(word.id) || word.origin !== 'extension') continue
    const key = word.word.trim()
    if (!key) continue
    const normalized = key.toLocaleLowerCase()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    keys.push(key)
  }

  return keys
}
