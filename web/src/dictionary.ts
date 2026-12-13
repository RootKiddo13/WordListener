export type DictionaryEnrichment = {
  pronunciation: string
  partOfSpeech: string
  examples: string[]
  synonyms: string[]
  detailedMeaning: string
  otherMeanings: string[]
}

const MAX_EXAMPLES = 3
const MAX_SYNONYMS = 7

export async function fetchWordIntelligence(word: string, signal?: AbortSignal): Promise<DictionaryEnrichment | null> {
  const trimmed = word.trim()
  if (!trimmed || trimmed.split(/\s+/).length > 1) return null

  const response = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(trimmed)}`,
    { signal },
  )
  if (!response.ok) return null

  const payload: unknown = await response.json()
  if (!Array.isArray(payload) || !payload.length) return null

  const examples: string[] = []
  const synonyms: string[] = []
  const otherMeanings: string[] = []
  const seenExamples = new Set<string>()
  const seenSynonyms = new Set<string>()
  let pronunciation = ''
  let partOfSpeech = ''

  for (const entry of payload) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as {
      phonetic?: unknown
      phonetics?: { text?: unknown }[]
      meanings?: {
        partOfSpeech?: unknown
        synonyms?: unknown[]
        definitions?: { definition?: unknown; example?: unknown; synonyms?: unknown[] }[]
      }[]
    }

    if (!pronunciation && typeof record.phonetic === 'string') pronunciation = record.phonetic
    if (!pronunciation) {
      const phonetic = record.phonetics?.find((item) => typeof item.text === 'string' && item.text)
      if (typeof phonetic?.text === 'string') pronunciation = phonetic.text
    }

    for (const meaning of record.meanings ?? []) {
      if (!partOfSpeech && typeof meaning.partOfSpeech === 'string') partOfSpeech = meaning.partOfSpeech
      pushUnique(synonyms, seenSynonyms, meaning.synonyms, MAX_SYNONYMS)

      for (const definition of meaning.definitions ?? []) {
        if (typeof definition.example === 'string') {
          const example = definition.example.trim()
          const key = example.toLowerCase()
          if (example && !seenExamples.has(key) && examples.length < MAX_EXAMPLES) {
            seenExamples.add(key)
            examples.push(example)
          }
        }
        if (typeof definition.definition === 'string') {
          const text = definition.definition.trim()
          if (text && otherMeanings.length < 3 && !otherMeanings.includes(text)) otherMeanings.push(text)
        }
        pushUnique(synonyms, seenSynonyms, definition.synonyms, MAX_SYNONYMS)
      }
    }
  }

  return {
    pronunciation,
    partOfSpeech,
    examples,
    synonyms,
    detailedMeaning: otherMeanings[0] || '',
    otherMeanings: otherMeanings.slice(1),
  }
}

function pushUnique(target: string[], seen: Set<string>, values: unknown[] | undefined, limit: number) {
  if (!Array.isArray(values) || target.length >= limit) return
  for (const value of values) {
    if (typeof value !== 'string') continue
    const item = value.trim()
    const key = item.toLowerCase()
    if (!item || seen.has(key)) continue
    seen.add(key)
    target.push(item)
    if (target.length >= limit) return
  }
}

export function needsDictionaryEnrichment(word: { examples: string[]; synonyms: string[]; pronunciation: string; intelligenceFetched?: boolean }) {
  if (word.intelligenceFetched) return false
  return word.examples.length === 0 || word.synonyms.length === 0 || !word.pronunciation.trim()
}
