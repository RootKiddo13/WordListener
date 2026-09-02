export type InboxStatus = 'new' | 'later' | 'queued' | 'dismissed'
export type WordOrigin = 'web' | 'extension'

export type WordRecord = {
  id: string
  word: string
  pronunciation: string
  partOfSpeech: string
  cefr: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  source: string
  addedAt: string
  meaning: string
  meaningLanguage?: string
  meaningTranslations?: Record<string, string>
  translation?: string
  detailedMeaning?: string
  detailedMeaningTranslations?: Record<string, string>
  otherMeanings?: string[]
  otherMeaningTranslations?: Record<string, string[]>
  examples: string[]
  synonyms: string[]
  note: string
  archived: boolean
  favorite: boolean
  inboxStatus?: InboxStatus
  tags?: string[]
  origin?: WordOrigin
  intelligenceFetched?: boolean
  ephemeral?: boolean
}

export type NewWordInput = Pick<WordRecord, 'word' | 'meaning' | 'source'> & {
  cefr?: WordRecord['cefr']
}
