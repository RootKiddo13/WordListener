import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CHUNK_SIZE = 25
const START_NUMBER = 3
const END_NUMBER = 200

const root = dirname(fileURLToPath(import.meta.url))
const topicsPath = join(root, '../public/data/listening/hard-topics.json')
const outDir = join(root, '../prompts/hard')

const topics = JSON.parse(readFileSync(topicsPath, 'utf8'))
const pending = topics.filter((topic) => topic.number >= START_NUMBER && topic.number <= END_NUMBER)

if (pending.length !== END_NUMBER - START_NUMBER + 1) {
  throw new Error(`Expected ${END_NUMBER - START_NUMBER + 1} topics, got ${pending.length}`)
}

function buildPrompt(batchIndex, chunk) {
  const batchNumber = String(batchIndex + 1).padStart(2, '0')
  const first = chunk[0].number
  const last = chunk[chunk.length - 1].number
  const topicLines = chunk.map((topic) => `${topic.number} ${topic.id} — ${topic.title}`).join('\n')

  return `You are writing listening content for an English learning app (CEFR B2 / Hard).

Write exactly ${chunk.length} listening passages for topics #${first}–#${last} below.
Use each id and title EXACTLY as given.

Topics:
${topicLines}

Each passage object:
- id: exact slug from list
- cefr: "B2"
- title: exact English title from list
- text: 130–170 words, 9–12 sentences, one paragraph, B2 vocabulary, social/policy/work angle with a clear conclusion
- textTr: natural Turkish (not word-for-word)
- questions: exactly 4 MCQs with id "q1"–"q4", prompt, choices array of 4 strings, correctIndex 0–3

Question pattern:
q1 = main fact (who/where/what)
q2 = detail (number, policy, object)
q3 = time/how/process
q4 = why / light inference (answer still supported by the text)

Rules:
- Every correct answer must be clearly supported by the text
- Distractors plausible but wrong
- Choices short (1–10 words)
- No duplicate ids
- Do NOT include b2-urban-farm or b2-sleep-study

Output ONLY valid JavaScript, no markdown fences, no commentary:
export default [ ... ];

After generation, the file will be saved as:
src/lib/hard-batch-${batchNumber}.js
`
}

mkdirSync(outDir, { recursive: true })

const chunks = []
for (let i = 0; i < pending.length; i += CHUNK_SIZE) {
  chunks.push(pending.slice(i, i + CHUNK_SIZE))
}

const indexLines = [
  '# Hard (B2) — Antigravity Prompts',
  '',
  "198 passage (#3–#200). Her dosyayı sırayla Antigravity'ye yapıştır.",
  '',
  '| Batch | Topics | Prompt dosyası | Kaydet |',
  '|-------|--------|----------------|--------|',
]

chunks.forEach((chunk, index) => {
  const batchNumber = String(index + 1).padStart(2, '0')
  const first = chunk[0].number
  const last = chunk[chunk.length - 1].number
  const fileName = `antigravity-batch-${batchNumber}.txt`
  const prompt = buildPrompt(index, chunk)
  writeFileSync(join(outDir, fileName), `${prompt}\n`, 'utf8')
  indexLines.push(
    `| ${batchNumber} | #${first}–#${last} (${chunk.length}) | \`${fileName}\` | \`src/lib/hard-batch-${batchNumber}.js\` |`,
  )
})

indexLines.push(
  '',
  '## Antigravity ayarları',
  '',
  '- **İlk batch (01):** Claude Sonnet 4.6 Thinking (kalite kontrolü)',
  '- **02–08:** Gemini 3 Flash High (hız)',
  '',
  '## Bitince',
  '',
  '1. Çıktıyı `export default [ ... ]` formatında ilgili `hard-batch-XX.js` dosyasına kaydet',
  '2. Tüm batch\'ler bitince: `npm run build:listening-hard`',
  '3. Cursor\'a: "hard batch\'leri merge et, QA yap"',
  '',
)

writeFileSync(join(outDir, 'README.md'), `${indexLines.join('\n')}\n`, 'utf8')
console.log(`Wrote ${chunks.length} prompts to prompts/hard/`)
