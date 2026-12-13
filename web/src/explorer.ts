export type ExplorerEntry = {
  word: string
  pronunciation: string
  partOfSpeech: string
  meaning: string
  examples: string[]
  synonyms: string[]
}

export const explorerEntries: ExplorerEntry[] = [
  {
    word: 'serendipity',
    pronunciation: '/ˌserənˈdipitē/',
    partOfSpeech: 'noun',
    meaning: 'the occurrence and development of events by chance in a happy or beneficial way.',
    examples: ['A chance meeting led to a serendipity that changed her life.'],
    synonyms: ['chance', 'coincidence', 'luck'],
  },
  {
    word: 'ephemeral',
    pronunciation: '/əˈfem(ə)rəl/',
    partOfSpeech: 'adjective',
    meaning: 'lasting for a very short time.',
    examples: ['The beauty of the sunset was ephemeral.'],
    synonyms: ['fleeting', 'transitory', 'brief'],
  },
  {
    word: 'ubiquitous',
    pronunciation: '/yo͞oˈbikwədəs/',
    partOfSpeech: 'adjective',
    meaning: 'present, appearing, or found everywhere.',
    examples: ['Mobile phones are ubiquitous in modern life.'],
    synonyms: ['omnipresent', 'universal', 'everywhere'],
  },
  {
    word: 'meticulous',
    pronunciation: '/məˈtikyələs/',
    partOfSpeech: 'adjective',
    meaning: 'showing great attention to detail.',
    examples: ['She kept meticulous notes during the experiment.'],
    synonyms: ['careful', 'thorough', 'precise'],
  },
]

export function findExplorerEntry(query: string) {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  return explorerEntries.find((entry) => entry.word.toLocaleLowerCase() === normalizedQuery)
}
