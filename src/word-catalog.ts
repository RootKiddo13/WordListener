let cachedWords: string[] | null = null

export async function loadWordCatalog(): Promise<string[]> {
  if (cachedWords) return cachedWords

  const response = await fetch('/data/word-catalog.json')
  if (!response.ok) {
    throw new Error('Failed to load word catalog')
  }

  const payload = await response.json() as { words?: unknown }
  cachedWords = Array.isArray(payload.words)
    ? payload.words.filter((word): word is string => typeof word === 'string' && word.trim().length > 0)
    : []

  return cachedWords
}

export function pickRandomCatalogWord(words: string[], avoid = ''): string {
  if (!words.length) return ''
  if (words.length === 1) return words[0]

  let choice = words[Math.floor(Math.random() * words.length)]
  let attempts = 0
  while (choice === avoid && attempts < Math.min(80, words.length * 4)) {
    choice = words[Math.floor(Math.random() * words.length)]
    attempts += 1
  }

  return choice
}
