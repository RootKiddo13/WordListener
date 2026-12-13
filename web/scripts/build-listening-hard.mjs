import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const seedB2 = [
  {
    id: 'b2-urban-farm',
    cefr: 'B2',
    title: 'The Roof Garden',
    text: 'A community group in Leeds turned the roof of an old car park into a small farm. They grow salad leaves, herbs, and tomatoes, and they sell boxes to nearby restaurants once a week. The project started after a local chef complained that fresh herbs were expensive and often travelled a long distance. Volunteers water the plants in the early morning, before the roof becomes too hot. Last summer a storm damaged several wooden beds, so the group raised money for stronger materials. Some residents still worry about noise and extra traffic on delivery days. The organisers argue that the farm reduces waste because restaurants order only what they need. They also run Saturday workshops where teenagers learn how food is grown. The city council has now offered a second roof if the first year proves successful.',
    textTr:
      'Leeds’teki bir topluluk grubu, eski bir otoparkın çatısını küçük bir çiftliğe dönüştürdü. Salata yaprakları, otlar ve domates yetiştiriyorlar ve haftada bir kez yakındaki restoranlara kutular satıyorlar. Proje, yerel bir aşçının taze otların pahalı ve genellikle uzun yol geldiği şikayetinden sonra başladı. Gönüllüler, çatı fazla ısınmadan önce sabah erken saatlerde bitkileri suluyor. Geçen yaz bir fırtına birkaç ahşap yatağı hasara uğrattı, bu yüzden grup daha sağlam malzemeler için para topladı. Bazı sakinler teslimat günlerindeki gürültü ve ekstra trafik konusunda hâlâ endişeli. Düzenleyiciler, restoranlar yalnızca ihtiyaç duydukları kadar sipariş verdiği için çiftliğin israfı azalttığını savunuyor. Ayrıca gençlerin yiyeceklerin nasıl yetiştirildiğini öğrendiği cumartesi atölyeleri düzenliyorlar. Belediye, ilk yıl başarılı olursa ikinci bir çatı önermeyi de taahhüt etti.',
    questions: [
      {
        id: 'q1',
        prompt: 'What did the community group build?',
        choices: ['A new car park', 'A restaurant kitchen', 'A small farm on a roof', 'A storm shelter'],
        correctIndex: 2,
      },
      {
        id: 'q2',
        prompt: 'Why did the project begin?',
        choices: ['The council banned imported food', 'A chef said fresh herbs were costly and travelled far', 'Teenagers needed weekend jobs', 'Residents wanted more traffic'],
        correctIndex: 1,
      },
      {
        id: 'q3',
        prompt: 'What happened last summer?',
        choices: ['The farm closed permanently', 'A storm damaged several wooden beds', 'Restaurants stopped ordering', 'The council refused all funding'],
        correctIndex: 1,
      },
      {
        id: 'q4',
        prompt: 'What have organisers been offered if the first year goes well?',
        choices: ['A second roof', 'A new car park', 'Free restaurant meals', 'A ban on workshops'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'b2-sleep-study',
    cefr: 'B2',
    title: 'The Sleep Experiment',
    text: 'Researchers at a university invited office workers to a two-week sleep study. In the first week, participants kept their usual habits, which often meant checking a phone in bed. In the second week, they left their phones outside the bedroom and used a simple alarm clock. Most people fell asleep faster in week two, but a few said they felt anxious without the phone nearby. The team also measured concentration at ten in the morning. Scores improved for people who gained at least forty minutes of sleep, yet they barely changed for those who still went to bed after midnight. The lead scientist warned that one study cannot prove phones are the only problem. She recommended a longer trial with students as well as office workers. Several companies have already asked for a summary to use in workplace health talks.',
    textTr:
      'Bir üniversitedeki araştırmacılar ofis çalışanlarını iki haftalık bir uyku çalışmasına davet etti. İlk hafta katılımcılar alışkanlıklarını korudu; bu çoğu zaman yatakta telefon kontrol etmek anlamına geliyordu. İkinci hafta telefonlarını yatak odasının dışında bıraktılar ve basit bir çalar saat kullandılar. Çoğu kişi ikinci haftada daha hızlı uyuyakaldı, ama birkaçı telefonu yakında olmadan için endişeli hissettiklerini söyledi. Ekip ayrıca sabah onda konsantrasyonu ölçtü. En az kırk dakika daha fazla uyuyanların puanları iyileşti, ama gece yarısından sonra yatmaya devam edenlerde pek değişmedi. Baş bilim insanı tek bir çalışmanın telefonların tek sorun olduğunu kanıtlayamayacağı konusunda uyardı. Ofis çalışanlarının yanı sıra öğrencilerle de daha uzun bir deney önerdi. Birkaç şirket hâlihazırda iş yeri sağlık konuşmalarında kullanmak için bir özet istedi.',
    questions: [
      {
        id: 'q1',
        prompt: 'What changed in the second week of the study?',
        choices: ['Participants worked night shifts', 'Phones were left outside the bedroom', 'Everyone went to bed after midnight', 'The university closed the lab'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        prompt: 'How did most people sleep in week two?',
        choices: ['They fell asleep faster', 'They slept much worse', 'They stopped using alarm clocks', 'They checked phones more often'],
        correctIndex: 0,
      },
      {
        id: 'q3',
        prompt: 'Who improved most on the morning concentration test?',
        choices: ['People who still went to bed after midnight', 'People who gained at least forty minutes of sleep', 'People who felt anxious without a phone', 'People who skipped the second week'],
        correctIndex: 1,
      },
      {
        id: 'q4',
        prompt: 'What did the lead scientist say about the results?',
        choices: ['Phones are proven to be the only problem', 'The study is enough to change the law', 'One study cannot prove phones are the only problem', 'Companies should ban all alarm clocks'],
        correctIndex: 2,
      },
    ],
  },
]

const root = dirname(fileURLToPath(import.meta.url))
const libDir = join(root, '../src/lib')
const batchFiles = readdirSync(libDir)
  .filter((name) => /^hard-batch-\d+\.js$/.test(name))
  .sort()

const batchPassages = []
for (const file of batchFiles) {
  const mod = await import(pathToFileURL(join(libDir, file)).href)
  if (!Array.isArray(mod.default)) {
    throw new Error(`${file} must export default [ ... ]`)
  }
  batchPassages.push(...mod.default)
}

const seen = new Set(seedB2.map((passage) => passage.id))
const hard = [...seedB2]
for (const passage of batchPassages) {
  if (seen.has(passage.id)) {
    console.warn(`Skipping duplicate id: ${passage.id}`)
    continue
  }
  seen.add(passage.id)
  hard.push(passage)
}

const outDir = join(root, '../public/data/listening')
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'hard.json'), `${JSON.stringify(hard, null, 2)}\n`, 'utf8')
console.log(`Merged ${batchFiles.length} batch file(s), ${hard.length} hard passages → public/data/listening/hard.json`)
