export function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

export function isQuizable(word: string, meaning: string): boolean {
  const normalizedWord = word.trim()
  const normalizedMeaning = meaning.trim()

  return (
    normalizedWord.length >= 2 &&
    normalizedWord.length <= 25 &&
    normalizedWord.split(/\s+/).length <= 3 &&
    !normalizedWord.includes('\n') &&
    normalizedMeaning.length >= 1 &&
    normalizedMeaning.length <= 45 &&
    !normalizedMeaning.includes('\n')
  )
}

export function filterQuizableWords<T>(
  words: T[],
  getMeaning: (word: T) => string,
  getWord: (word: T) => string,
): T[] {
  return words.filter((item) => isQuizable(getWord(item), getMeaning(item)))
}

export function validateMinPool(count: number, minimum = 4): boolean {
  return count >= minimum
}

export function buildMcqOptions(
  correctMeaning: string,
  sourceMeanings: string[],
  usedDistractors: ReadonlySet<string> = new Set(),
): string[] {
  const normalizedCorrect = correctMeaning.trim()
  const uniqueMeanings = [...new Set(sourceMeanings.map((meaning) => meaning.trim()).filter(Boolean))]
  const candidates = uniqueMeanings.filter((meaning) => meaning !== normalizedCorrect)
  const fresh = shuffle(candidates.filter((meaning) => !usedDistractors.has(meaning)))
  const recycled = shuffle(candidates.filter((meaning) => usedDistractors.has(meaning)))
  const distractors = [...fresh, ...recycled].slice(0, 3)

  if (distractors.length < 3) {
    return shuffle([normalizedCorrect, ...distractors])
  }

  return shuffle([normalizedCorrect, ...distractors])
}
