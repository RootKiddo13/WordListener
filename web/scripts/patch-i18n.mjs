import fs from 'node:fs'

const path = 'src/i18n.ts'
let src = fs.readFileSync(path, 'utf8')
const enMatch = src.match(/const en = \{([\s\S]*?)\n\}/)
if (!enMatch) throw new Error('en not found')
const enBody = enMatch[1]

const newKeyPrefixes = [
  'filter.allLevels', 'filter.archived', 'library.restore', 'library.archivedTitle',
  'learning.goalProgress', 'review.modeLabel', 'review.modeFlashcards', 'review.modeRecall', 'review.modeSpelling',
  'extension.', 'settings.extension', 'settings.dailyGoal', 'settings.dailyGoalHint',
  'settings.syncTitle', 'settings.syncBody', 'settings.shortcutsTitle', 'settings.shortcutsBody',
  'srs.', 'study.summaryTitle', 'study.summaryDuration', 'study.summaryCorrect', 'study.summaryIncorrect',
  'explorer.tabPacks', 'explorer.tabReading', 'reading.', 'packs.',
]

const keys = [...enBody.matchAll(/'([^']+)':/g)].map((m) => m[1])
const newKeys = keys.filter((key) => newKeyPrefixes.some((prefix) => key.startsWith(prefix)))

function extractValue(body, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`'${escaped}': '((?:\\\\'|[^'])*)'`)
  const match = body.match(re)
  return match ? match[1] : ''
}

for (const lang of ['fr', 'de', 'es', 'it']) {
  const marker = `const ${lang}: Record<MessageKey, string> = {`
  const start = src.indexOf(marker)
  if (start < 0) throw new Error(`lang ${lang}`)
  const end = src.indexOf('\n}\n\nconst ', start)
  const block = src.slice(start, end)
  const missing = newKeys.filter((key) => !block.includes(`'${key}':`))
  if (!missing.length) continue
  const lines = missing.map((key) => `  '${key}': '${extractValue(enBody, key)}',`).join('\n')
  const failIdx = block.indexOf("'ext.fail':")
  const lineEnd = block.indexOf('\n', failIdx)
  const updatedBlock = `${block.slice(0, lineEnd + 1)}${lines}\n${block.slice(lineEnd + 1)}`
  src = src.slice(0, start) + updatedBlock + src.slice(end)
}

fs.writeFileSync(path, src)
console.log(`patched ${newKeys.length} keys into fr/de/es/it`)
