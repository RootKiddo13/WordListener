export const TTS_MAX_CHARS = 200

export function splitTtsText(text: string, maxChars = TTS_MAX_CHARS): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (trimmed.length <= maxChars) return [trimmed]

  const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean)
  const chunks: string[] = []
  let current = ''

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current)
        current = ''
      }
      chunks.push(...splitByWords(sentence, maxChars))
      continue
    }

    const next = current ? `${current} ${sentence}` : sentence
    if (next.length <= maxChars) {
      current = next
    } else {
      chunks.push(current)
      current = sentence
    }
  }

  if (current) chunks.push(current)
  return chunks
}

function splitByWords(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const chunks: string[] = []
  let current = ''

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        chunks.push(current)
        current = ''
      }
      for (let index = 0; index < word.length; index += maxChars) {
        chunks.push(word.slice(index, index + maxChars))
      }
      continue
    }

    const next = current ? `${current} ${word}` : word
    if (next.length <= maxChars) {
      current = next
    } else {
      chunks.push(current)
      current = word
    }
  }

  if (current) chunks.push(current)
  return chunks
}
