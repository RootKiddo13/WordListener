import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const seedA2 = [
  {
    id: 'a2-cafe-umbrella',
    cefr: 'A2',
    title: 'The Missing Umbrella',
    text: 'Last Tuesday, Anna walked to a small cafe near her office. It was raining, so she took a green umbrella with her. She ordered tea and sat by the window. After twenty minutes, her friend Tom arrived. They talked about a film they wanted to see on Friday. When Anna stood up to leave, her umbrella was gone. The waiter looked under the tables and found a black umbrella, but it was not hers. Tom remembered seeing a man take a green umbrella from the stand. Anna left her phone number at the cafe. The next morning, the waiter called. A woman had returned the umbrella after taking it by mistake.',
    textTr:
      'Geçen salı günü Anna, ofisinin yakınındaki küçük bir kafeye yürüdü. Yağmur yağıyordu, bu yüzden yanına yeşil bir şemsiye aldı. Çay ısmarladı ve pencere kenarına oturdu. Yirmi dakika sonra arkadaşı Tom geldi. Cuma günü görmek istedikleri bir film hakkında konuştular. Anna kalkıp gitmek üzere ayağa kalktığında şemsiyesi kaybolmuştu. Garson masaların altına baktı ve siyah bir şemsiye buldu, ama bu onun değildi. Tom, bir adamın askıdan yeşil bir şemsiye aldığını hatırladı. Anna telefon numarasını kafede bıraktı. Ertesi sabah garson aradı. Bir kadın şemsiyeyi yanlışlıkla aldığını söyleyip geri getirmişti.',
    questions: [
      {
        id: 'q1',
        prompt: 'Where did Anna go on Tuesday?',
        choices: ['To a cinema', 'To a small cafe', 'To Tom’s office', 'To a film festival'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        prompt: 'What colour was Anna’s umbrella?',
        choices: ['Black', 'Blue', 'Green', 'Red'],
        correctIndex: 2,
      },
      {
        id: 'q3',
        prompt: 'When did the waiter call Anna?',
        choices: ['That evening', 'On Friday', 'The next morning', 'After the film'],
        correctIndex: 2,
      },
      {
        id: 'q4',
        prompt: 'Why was the umbrella missing?',
        choices: [
          'Tom hid it as a joke',
          'The waiter sold it',
          'A man stole it from Anna’s bag',
          'Someone took it by mistake',
        ],
        correctIndex: 3,
      },
    ],
  },
  {
    id: 'a2-saturday-market',
    cefr: 'A2',
    title: 'Saturday Market',
    text: 'Every Saturday, Omar goes to the outdoor market with his sister Lina. They usually buy fruit, bread, and cheese for the week. This week the market was busier than usual because of a cooking event. A chef was making soup and giving small cups to visitors. Omar tried the soup and said it was too salty. Lina bought strawberries and a loaf of bread. Then they heard music from the end of the street. A group of students was playing guitar to collect money for a school trip. Omar put some coins in their box. Before they left, Lina realised she had forgotten the cheese. They went back to the dairy stall, but it was already closed. They decided to buy cheese from the shop near home instead.',
    textTr:
      'Her cumartesi Omar, kız kardeşi Lina ile birlikte açık hava pazarına gider. Genellikle haftalık meyve, ekmek ve peynir alırlar. Bu hafta bir yemek etkinliği nedeniyle pazar her zamankinden daha kalabalıktı. Bir aşçı çorba yapıyor ve ziyaretçilere küçük bardaklar dağıtıyordu. Omar çorbadan tattı ve fazla tuzlu olduğunu söyledi. Lina çilek ve bir somun ekmek aldı. Sonra sokağın sonundan müzik sesi duydular. Bir grup öğrenci okul gezisi için para toplamak amacıyla gitar çalıyordu. Omar kutularına birkaç bozuk para bıraktı. Ayrılmadan önce Lina peyniri unuttuğunu fark etti. Süt ürünleri tezgahına geri döndüler, ama tezgah çoktan kapanmıştı. Bunun yerine peyniri eve yakın marketten almaya karar verdiler.',
    questions: [
      {
        id: 'q1',
        prompt: 'What do Omar and Lina usually buy?',
        choices: ['Soup and tickets', 'Fruit, bread, and cheese', 'Guitars and coins', 'Only strawberries'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        prompt: 'Why was the market busier than usual?',
        choices: ['There was a cooking event', 'The shops were closed', 'It was a public holiday', 'A school trip was leaving'],
        correctIndex: 0,
      },
      {
        id: 'q3',
        prompt: 'What did Omar think of the soup?',
        choices: ['It was too salty', 'It was perfect', 'It was too sweet', 'He did not try it'],
        correctIndex: 0,
      },
      {
        id: 'q4',
        prompt: 'Why didn’t they buy cheese at the market?',
        choices: [
          'Cheese was too expensive',
          'Omar does not eat cheese',
          'The dairy stall had already closed',
          'Lina bought cheese earlier',
        ],
        correctIndex: 2,
      },
    ],
  },
]

const root = dirname(fileURLToPath(import.meta.url))
const libDir = join(root, '../src/lib')
const batchFiles = readdirSync(libDir)
  .filter((name) => /^easy-batch-\d+\.js$/.test(name))
  .sort()

const batchPassages = []
for (const file of batchFiles) {
  const mod = await import(pathToFileURL(join(libDir, file)).href)
  if (!Array.isArray(mod.default)) {
    throw new Error(`${file} must export default [ ... ]`)
  }
  batchPassages.push(...mod.default)
}

const seen = new Set(seedA2.map((passage) => passage.id))
const easy = [...seedA2]
for (const passage of batchPassages) {
  if (seen.has(passage.id)) {
    console.warn(`Skipping duplicate id: ${passage.id}`)
    continue
  }
  seen.add(passage.id)
  easy.push(passage)
}

const outDir = join(root, '../public/data/listening')
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'easy.json'), `${JSON.stringify(easy, null, 2)}\n`, 'utf8')
console.log(`Merged ${batchFiles.length} batch file(s), ${easy.length} easy passages → public/data/listening/easy.json`)
