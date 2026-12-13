export type InboxStatus = 'new' | 'later' | 'queued' | 'dismissed'
export type WordOrigin = 'web' | 'extension'

/** Where a word was captured from, for display in the Library. */
export type CaptureSource = 'web' | 'extension' | 'flow'
export type DeletedFrom = 'library' | 'library-bulk' | 'detail' | 'watch-word' | 'watch-session'

/** Structured YouTube context attached to words captured via WordListener Flow. */
export type VideoSource = {
  platform: string
  videoId?: string
  videoUrl?: string
  title?: string
  timestampSeconds?: number
  cueText?: string
}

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
  deletedAt?: string
  deletedFrom?: DeletedFrom
  favorite: boolean
  inboxStatus?: InboxStatus
  tags?: string[]
  origin?: WordOrigin
  videoSource?: VideoSource
  intelligenceFetched?: boolean
  ephemeral?: boolean
}

export type NewWordInput = Pick<WordRecord, 'word' | 'meaning' | 'source'> & {
  cefr?: WordRecord['cefr']
}
