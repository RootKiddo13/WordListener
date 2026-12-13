import type { CefrLevel } from '../word-catalog'
import { normalizeCefrLevels } from './study-pool'

export type ListeningDifficulty = 'easy' | 'medium' | 'hard'

export type ListeningQuestion = {
  id: string
  prompt: string
  choices: [string, string, string, string]
  correctIndex: 0 | 1 | 2 | 3
}

export type ListeningPassage = {
  id: string
  cefr: Extract<CefrLevel, 'A2' | 'B1' | 'B2'>
  title: string
  text: string
  textTr: string
  questions: [ListeningQuestion, ListeningQuestion, ListeningQuestion, ListeningQuestion]
}

export const LISTENING_DIFFICULTIES: ListeningDifficulty[] = ['easy', 'medium', 'hard']

export function difficultyToCefr(difficulty: ListeningDifficulty): Extract<CefrLevel, 'A2' | 'B1' | 'B2'> {
  if (difficulty === 'easy') return 'A2'
  if (difficulty === 'hard') return 'B2'
  return 'B1'
}

export function passageQuestionId(passageId: string, questionId: string) {
  return `${passageId}:${questionId}`
}

const EMBEDDED_LISTENING_PASSAGES: ListeningPassage[] = []

let easyPassages: ListeningPassage[] = []
let easyLoadPromise: Promise<ListeningPassage[]> | null = null
let mediumPassages: ListeningPassage[] = []
let mediumLoadPromise: Promise<ListeningPassage[]> | null = null
let hardPassages: ListeningPassage[] = []
let hardLoadPromise: Promise<ListeningPassage[]> | null = null

function isCorrectIndex(value: unknown): value is 0 | 1 | 2 | 3 {
  return value === 0 || value === 1 || value === 2 || value === 3
}

function normalizeQuestion(raw: unknown): ListeningQuestion | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  const prompt = typeof row.prompt === 'string' ? row.prompt.trim() : ''
  const choices = Array.isArray(row.choices) ? row.choices.map((choice) => String(choice).trim()) : []
  if (!id || !prompt || choices.length !== 4 || !isCorrectIndex(row.correctIndex)) return null
  return {
    id,
    prompt,
    choices: [choices[0], choices[1], choices[2], choices[3]],
    correctIndex: row.correctIndex,
  }
}

function normalizePassage(raw: unknown): ListeningPassage | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  const cefr = row.cefr
  const title = typeof row.title === 'string' ? row.title.trim() : ''
  const text = typeof row.text === 'string' ? row.text.trim() : ''
  const textTr = typeof row.textTr === 'string' ? row.textTr.trim() : ''
  if (!id || !title || !text || !textTr) return null
  if (cefr !== 'A2' && cefr !== 'B1' && cefr !== 'B2') return null
  const questions = Array.isArray(row.questions) ? row.questions.map(normalizeQuestion) : []
  if (questions.length !== 4 || questions.some((question) => !question)) return null
  return {
    id,
    cefr,
    title,
    text,
    textTr,
    questions: questions as ListeningPassage['questions'],
  }
}

function normalizePassages(rows: unknown): ListeningPassage[] {
  if (!Array.isArray(rows)) return []
  const passages: ListeningPassage[] = []
  for (const row of rows) {
    const passage = normalizePassage(row)
    if (passage) passages.push(passage)
  }
  return passages
}

function allPassages(): ListeningPassage[] {
  return [...easyPassages, ...mediumPassages, ...hardPassages, ...EMBEDDED_LISTENING_PASSAGES]
}

export async function loadListeningEasy(): Promise<ListeningPassage[]> {
  if (easyPassages.length) return easyPassages
  if (easyLoadPromise) return easyLoadPromise

  easyLoadPromise = (async () => {
    const response = await fetch('/data/listening/easy.json')
    if (!response.ok) throw new Error('Failed to load easy listening passages')
    easyPassages = normalizePassages(await response.json())
    return easyPassages
  })()

  try {
    return await easyLoadPromise
  } catch (error) {
    easyLoadPromise = null
    throw error
  }
}

export async function loadListeningMedium(): Promise<ListeningPassage[]> {
  if (mediumPassages.length) return mediumPassages
  if (mediumLoadPromise) return mediumLoadPromise

  mediumLoadPromise = (async () => {
    const response = await fetch('/data/listening/medium.json')
    if (!response.ok) throw new Error('Failed to load medium listening passages')
    mediumPassages = normalizePassages(await response.json())
    return mediumPassages
  })()

  try {
    return await mediumLoadPromise
  } catch (error) {
    mediumLoadPromise = null
    throw error
  }
}

export async function loadListeningHard(): Promise<ListeningPassage[]> {
  if (hardPassages.length) return hardPassages
  if (hardLoadPromise) return hardLoadPromise

  hardLoadPromise = (async () => {
    const response = await fetch('/data/listening/hard.json')
    if (!response.ok) throw new Error('Failed to load hard listening passages')
    hardPassages = normalizePassages(await response.json())
    return hardPassages
  })()

  try {
    return await hardLoadPromise
  } catch (error) {
    hardLoadPromise = null
    throw error
  }
}

export async function loadListeningCatalog(): Promise<void> {
  await Promise.all([loadListeningEasy(), loadListeningMedium(), loadListeningHard()])
}

/** Merged catalog after JSON files are loaded. */
export function getListeningPassages(): ListeningPassage[] {
  return allPassages()
}

/** @deprecated Use getListeningPassages() after loadListeningCatalog(). */
export const LISTENING_PASSAGES = EMBEDDED_LISTENING_PASSAGES

export function getPassageById(id: string | undefined) {
  if (!id) return undefined
  return allPassages().find((passage) => passage.id === id)
}

export function passagesForLevels(levels?: CefrLevel[]) {
  const filter = normalizeCefrLevels(levels)
  const passages = allPassages()
  if (!filter) return passages
  return passages.filter((passage) => filter.includes(passage.cefr))
}

export function pickPassage(
  levels?: CefrLevel[],
  excludeIds: string[] = [],
  random = Math.random,
): ListeningPassage | undefined {
  const pool = passagesForLevels(levels)
  if (!pool.length) return undefined
  const available = pool.filter((passage) => !excludeIds.includes(passage.id))
  const source = available.length ? available : pool
  return source[Math.floor(random() * source.length)]
}

/** @internal Test helper */
export function __setEasyPassagesForTests(passages: ListeningPassage[]) {
  easyPassages = passages
  easyLoadPromise = null
}

export function __setMediumPassagesForTests(passages: ListeningPassage[]) {
  mediumPassages = passages
  mediumLoadPromise = null
}

export function __setHardPassagesForTests(passages: ListeningPassage[]) {
  hardPassages = passages
  hardLoadPromise = null
}
