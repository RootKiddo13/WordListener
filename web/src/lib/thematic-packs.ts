import type { CefrLevel } from '../word-catalog'

export type ThematicPack = {
  id: string
  titleKey: string
  descriptionKey: string
  cefr?: CefrLevel
  words: string[]
}

export const THEMATIC_PACKS: ThematicPack[] = [
  {
    id: 'business-verbs',
    titleKey: 'packs.businessVerbs',
    descriptionKey: 'packs.businessVerbsDesc',
    cefr: 'B2',
    words: [
      'negotiate', 'delegate', 'collaborate', 'implement', 'prioritize',
      'streamline', 'outsource', 'forecast', 'benchmark', 'leverage',
      'facilitate', 'coordinate', 'supervise', 'allocate', 'optimize',
    ],
  },
  {
    id: 'ielts-b2',
    titleKey: 'packs.ieltsB2',
    descriptionKey: 'packs.ieltsB2Desc',
    cefr: 'B2',
    words: [
      'ambiguous', 'comprehensive', 'contemporary', 'deteriorate', 'emphasize',
      'facilitate', 'hypothesis', 'inevitable', 'phenomenon', 'significant',
      'substantial', 'undertake', 'widespread', 'acknowledge', 'consequence',
    ],
  },
  {
    id: 'travel-a2',
    titleKey: 'packs.travelA2',
    descriptionKey: 'packs.travelA2Desc',
    cefr: 'A2',
    words: [
      'airport', 'boarding', 'luggage', 'passport', 'reservation',
      'departure', 'arrival', 'ticket', 'customs', 'souvenir',
      'guidebook', 'hostel', 'itinerary', 'landmark', 'currency',
    ],
  },
  {
    id: 'academic-c1',
    titleKey: 'packs.academicC1',
    descriptionKey: 'packs.academicC1Desc',
    cefr: 'C1',
    words: [
      'paradigm', 'empirical', 'corroborate', 'juxtapose', 'nuance',
      'scrutinize', 'synthesize', 'tenuous', 'ubiquitous', 'underpin',
      'contentious', 'discourse', 'extrapolate', 'heuristic', 'pragmatic',
    ],
  },
]

export function getPackById(id: string) {
  return THEMATIC_PACKS.find((pack) => pack.id === id)
}
