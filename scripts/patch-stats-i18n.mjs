import fs from 'node:fs'

const path = 'src/i18n.ts'
let src = fs.readFileSync(path, 'utf8')
const enMatch = src.match(/const en = \{([\s\S]*?)\n\}/)
if (!enMatch) throw new Error('en not found')
const enBody = enMatch[1]

const newKeys = [
  'stats.weeklyAccuracy', 'stats.wordsThisWeek', 'stats.weakestMode', 'stats.cefrDistribution',
  'stats.maturityDistribution', 'stats.noData', 'stats.activityTitle', 'stats.streakDays',
  'maturity.new', 'maturity.learning', 'maturity.reviewing', 'maturity.mastered',
]

function extractValue(body, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`'${escaped}': '((?:\\\\'|[^'])*)'`)
  const match = body.match(re)
  return match ? match[1] : ''
}

for (const lang of ['tr', 'fr', 'de', 'es', 'it']) {
  const marker = `const ${lang}: Record<MessageKey, string> = {`
  const start = src.indexOf(marker)
  if (start < 0) throw new Error(`lang ${lang}`)
  const end = src.indexOf('\n}\n\nconst ', start)
  const block = src.slice(start, end)
  const missing = newKeys.filter((key) => !block.includes(`'${key}':`))
  if (!missing.length) continue
  const lines = missing.map((key) => `  '${key}': '${extractValue(enBody, key)}',`).join('\n')
  const anchor = "'sessions.tab.abandoned':"
  const anchorIdx = block.indexOf(anchor)
  const lineEnd = block.indexOf('\n', anchorIdx)
  const updatedBlock = `${block.slice(0, lineEnd + 1)}${lines}\n${block.slice(lineEnd + 1)}`
  src = src.slice(0, start) + updatedBlock + src.slice(end)
}

// Turkish overrides
const trOverrides = {
  'stats.weeklyAccuracy': 'Haftalık doğruluk',
  'stats.wordsThisWeek': 'Bu hafta {count} cevap',
  'stats.weakestMode': 'En zayıf mod',
  'stats.cefrDistribution': 'CEFR dağılımı',
  'stats.maturityDistribution': 'Olgunluk dağılımı',
  'stats.noData': 'Henüz yeterli veri yok',
  'stats.activityTitle': 'Son 7 gün',
  'stats.streakDays': 'gün seri',
  'maturity.new': 'Yeni',
  'maturity.learning': 'Öğreniliyor',
  'maturity.reviewing': 'Tekrar',
  'maturity.mastered': 'Ustalaşıldı',
}

for (const [key, value] of Object.entries(trOverrides)) {
  src = src.replace(new RegExp(`('${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}': ')[^']*(')`), `$1${value}$2`)
}

fs.writeFileSync(path, src)
console.log('patched stats/maturity i18n')
