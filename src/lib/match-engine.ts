import { shuffle } from './quiz-engine'

export type MatchPair = {
  pairId: string
  word: string
  meaning: string
}

export type MatchCard = {
  pairId: string
  text: string
  type: 'word' | 'meaning'
}

export type MatchRound = {
  pairs: MatchPair[]
  words: MatchCard[]
  meanings: MatchCard[]
}

export type MatchRoundInput = {
  id: string
  word: string
  meaning: string
}

export function generateMatchRound(words: MatchRoundInput[], pairCount = 4): MatchRound {
  const pairs = shuffle(words)
    .slice(0, Math.min(pairCount, words.length))
    .map((item) => ({
      pairId: item.id,
      word: item.word,
      meaning: item.meaning,
    }))

  const wordCards: MatchCard[] = pairs.map((pair) => ({
    pairId: pair.pairId,
    text: pair.word,
    type: 'word',
  }))
  const meaningCards: MatchCard[] = pairs.map((pair) => ({
    pairId: pair.pairId,
    text: pair.meaning,
    type: 'meaning',
  }))

  return {
    pairs,
    words: shuffle(wordCards),
    meanings: shuffle(meaningCards),
  }
}

export function cardsMatch(left: MatchCard, right: MatchCard): boolean {
  return left.pairId === right.pairId && left.type !== right.type
}

export function isValidSelection(cards: MatchCard[]): boolean {
  return cards.length === 2 && cards[0].type !== cards[1].type
}
