import { translateText } from './translator'
import { formatMeaningText } from './meaning'
import {
  pickExplorerBatch,
} from './word-catalog'

export type ExplorerFeed = {
  seed: number
  targetLanguage: string
  words: string[]
  meanings: Record<string, string>
}

let inflight: Promise<ExplorerFeed> | null = null
let currentFeed: ExplorerFeed | null = null
let feedToken = 0

function nextSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1
}

async function buildFeed(seed: number, targetLanguage: string, signal?: AbortSignal): Promise<ExplorerFeed> {
  const batch = await pickExplorerBatch(seed)
  const meanings: Record<string, string> = {}

  await Promise.all(batch.map(async (entry) => {
    const key = entry.word.toLocaleLowerCase()
    if (entry.meaning) {
      meanings[key] = formatMeaningText(entry.meaning, targetLanguage)
      return
    }
    if (targetLanguage === 'English') {
      meanings[key] = formatMeaningText(entry.word, targetLanguage)
      return
    }
    try {
      meanings[key] = formatMeaningText(await translateText({
        text: entry.word,
        sourceLanguage: 'English',
        targetLanguage,
        signal,
      }), targetLanguage)
    } catch {
      meanings[key] = formatMeaningText(entry.word, targetLanguage)
    }
  }))

  return {
    seed,
    targetLanguage,
    words: batch.map((entry) => entry.word),
    meanings,
  }
}

export function getExplorerFeed(): ExplorerFeed | null {
  return currentFeed
}

export async function ensureExplorerFeed(options: {
  targetLanguage: string
  refresh?: boolean
  signal?: AbortSignal
}): Promise<ExplorerFeed> {
  const { targetLanguage, refresh = false, signal } = options
  if (!refresh && currentFeed && currentFeed.targetLanguage === targetLanguage) {
    return currentFeed
  }
  if (inflight && !refresh) return inflight

  const seed = refresh || !currentFeed ? nextSeed() : currentFeed.seed
  const token = ++feedToken
  inflight = buildFeed(seed, targetLanguage, signal)
    .then((feed) => {
      if (token !== feedToken) return currentFeed ?? feed
      currentFeed = feed
      return feed
    })
    .finally(() => {
      if (token === feedToken) inflight = null
    })

  return inflight
}

export function peekExplorerWords(): string[] {
  return currentFeed?.words ?? []
}
