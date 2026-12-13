import type { StudyMode } from './sessions'
import type { MessageKey } from './i18n'

export type StudyModeDefinition = {
  id: StudyMode
  titleKey: MessageKey
  descKey: MessageKey
  featured: boolean
  icon: string
}

export const studyModeDefinitions: StudyModeDefinition[] = [
  {
    id: 'Flashcards',
    titleKey: 'studyMode.Flashcards',
    descKey: 'studyModeDesc.Flashcards',
    featured: true,
    icon: '◫',
  },
  {
    id: 'Classic Quiz',
    titleKey: 'studyMode.Classic Quiz',
    descKey: 'studyModeDesc.Classic Quiz',
    featured: true,
    icon: '◎',
  },
  {
    id: 'Match Game',
    titleKey: 'studyMode.Match Game',
    descKey: 'studyModeDesc.Match Game',
    featured: true,
    icon: '⇄',
  },
  {
    id: 'Reverse Recall',
    titleKey: 'studyMode.Reverse Recall',
    descKey: 'studyModeDesc.Reverse Recall',
    featured: false,
    icon: '↺',
  },
  {
    id: 'Spelling',
    titleKey: 'studyMode.Spelling',
    descKey: 'studyModeDesc.Spelling',
    featured: false,
    icon: '✎',
  },
  {
    id: 'Listening',
    titleKey: 'studyMode.Listening',
    descKey: 'studyModeDesc.Listening',
    featured: false,
    icon: '♫',
  },
]

export function studyModeTitleKey(mode: StudyMode): MessageKey {
  return `studyMode.${mode}` as MessageKey
}
