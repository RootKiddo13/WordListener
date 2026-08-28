import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const RAW_DIR = join(ROOT, 'scripts', 'catalog-raw')
const OUT = join(ROOT, 'public', 'data', 'word-catalog.json')

const SOURCES = [
  {
    url: 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/cefrj-vocabulary-profile-1.5.csv',
    file: 'cefrj-vocabulary-profile-1.5.csv',
  },
  {
    url: 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv',
    file: 'octanove-vocabulary-profile-c1c2-1.0.csv',
  },
]

const VERSION_16_ADDITIONS = ['being', 'having', 'tonne']

function parseCsvLine(line) {
  const cells = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (char === ',' && !inQuotes) {
      cells.push(current)
      current = ''
      continue
    }
    current += char
  }
  cells.push(current)
  return cells
}

export function isLemma(value) {
  const word = value.trim()
  if (!word) return false
  if (/\s/.test(word)) return false
  if (/\d/.test(word)) return false
  if (/[./(),:]/.test(word)) return false
  if (/\b(sb|sth|swh|etc)\b/i.test(word)) return false
  return /^[A-Za-z](?:[A-Za-z'-]*[A-Za-z])?$/.test(word)
}

function splitHeadword(headword) {
  return headword
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
}

async function ensureRaw(path, url) {
  mkdirSync(RAW_DIR, { recursive: true })
  if (existsSync(path)) return readFileSync(path, 'utf8')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Failed to download ${url} (${response.status})`)
  const text = await response.text()
  writeFileSync(path, text, 'utf8')
  return text
}

function readRows(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim())
  const header = parseCsvLine(lines[0]).map((cell) => cell.trim().toLowerCase())
  const headIndex = header.indexOf('headword')
  if (headIndex < 0) throw new Error('Missing headword column')

  return lines.slice(1).flatMap((line) => {
    const cells = parseCsvLine(line)
    const headword = cells[headIndex] ?? ''
    return splitHeadword(headword)
  })
}

async function main() {
  const seen = new Map()

  for (const source of SOURCES) {
    const path = join(RAW_DIR, source.file)
    const text = await ensureRaw(path, source.url)
    for (const headword of readRows(text)) {
      if (!isLemma(headword)) continue
      const key = headword.toLowerCase()
      if (!seen.has(key)) seen.set(key, headword)
    }
  }

  for (const word of VERSION_16_ADDITIONS) {
    if (!isLemma(word)) continue
    const key = word.toLowerCase()
    if (!seen.has(key)) seen.set(key, word)
  }

  const words = [...seen.values()].sort((left, right) => left.localeCompare(right))
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, `${JSON.stringify({ words }, null, 2)}\n`, 'utf8')
  console.log(`Wrote ${words.length} words to ${OUT}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
