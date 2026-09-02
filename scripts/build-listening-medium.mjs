import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const seedB1 = [
  {
    id: 'b1-remote-week',
    cefr: 'B1',
    title: 'A Week at Home',
    text: 'Maya’s company asked her team to work from home for a week while the office was being painted. On Monday she felt productive, but by Wednesday she was answering messages late at night and skipping lunch. Her manager, Daniel, noticed the change during a video call and suggested a simple rule: no work after seven in the evening. Maya also started taking a short walk after lunch. On Friday the team met online to present their progress. Maya finished her report on time, and Daniel said the quality was better than the week before. When the office reopened, Maya kept the evening limit. She told a colleague that working from home was useful, but only if people protected their free time.',
    textTr:
      'Maya’nın şirketi, ofis boyanırken ekibine bir hafta boyunca evden çalışmasını söyledi. Pazartesi günü verimli hissetti, ama çarşamba gününe kadar mesajlara gece geç cevap veriyor ve öğle yemeğini atlıyordu. Yöneticisi Daniel, bir görüntülü görüşme sırasında bu değişimi fark etti ve basit bir kural önerdi: akşam yediden sonra iş yok. Maya ayrıca öğle yemeğinden sonra kısa bir yürüyüşe çıkmaya başladı. Cuma günü ekip ilerlemelerini sunmak için çevrimiçi toplandı. Maya raporunu zamanında bitirdi ve Daniel kalitenin bir hafta öncesinden daha iyi olduğunu söyledi. Ofis yeniden açıldığında Maya akşam sınırını korudu. Bir meslektaşına evden çalışmanın yararlı olduğunu, ama insanların boş zamanlarını koruması şartıyla olduğunu söyledi.',
    questions: [
      {
        id: 'q1',
        prompt: 'Why did Maya’s team work from home?',
        choices: ['The company closed forever', 'The office was being painted', 'Daniel was on holiday', 'Maya asked for a quieter week'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        prompt: 'What problem did Maya have by Wednesday?',
        choices: ['She could not join video calls', 'She finished work too early', 'She worked late and skipped lunch', 'She lost her report'],
        correctIndex: 2,
      },
      {
        id: 'q3',
        prompt: 'What rule did Daniel suggest?',
        choices: ['No meetings on Friday', 'No work after seven in the evening', 'A longer lunch every day', 'Working only in the office'],
        correctIndex: 1,
      },
      {
        id: 'q4',
        prompt: 'What did Maya decide after the office reopened?',
        choices: ['To stop remote work completely', 'To keep the evening limit', 'To answer messages all night', 'To change managers'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'b1-library-nights',
    cefr: 'B1',
    title: 'Thursday at the Library',
    text: 'The city library started a Thursday evening programme for adults who wanted to improve their English. Each session lasted ninety minutes and included a short talk, then a discussion in small groups. Last week the topic was travel. A guest speaker described getting lost in Rome and asking strangers for help. After the talk, one group argued that phones make travel too easy, while another group said maps on a phone can still fail. Karim, who had joined for the first time, admitted he was nervous about speaking. By the end he had told a story about missing a train in Berlin. The librarian asked everyone to write three new phrases in a notebook before the next meeting. Karim wrote them on the bus home and planned to come back.',
    textTr:
      'Şehir kütüphanesi, İngilizcesini geliştirmek isteyen yetişkinler için perşembe akşamı bir program başlattı. Her oturum doksan dakika sürüyor ve kısa bir konuşmanın ardından küçük gruplarda tartışmayı içeriyordu. Geçen haftanın konusu seyahatti. Konuk bir konuşmacı Roma’da kaybolup yabancılardan yardım istemesini anlattı. Konuşmadan sonra bir grup telefonların seyahati fazla kolaylaştırdığını savunurken, diğer grup telefon haritalarının yine de başarısız olabileceğini söyledi. İlk kez katılan Karim konuşmaktan gergin olduğunu itiraf etti. Sonunda Berlin’de bir treni kaçırdığı bir hikaye anlattı. Kütüphaneci herkesten bir sonraki buluşmadan önce defterine üç yeni ifade yazmasını istedi. Karim onları eve giden otobüste yazdı ve geri gelmeyi planladı.',
    questions: [
      {
        id: 'q1',
        prompt: 'What was the library programme for?',
        choices: ['Children’s story time', 'Adults improving their English', 'Training new librarians', 'A travel company event'],
        correctIndex: 1,
      },
      {
        id: 'q2',
        prompt: 'What was last week’s topic?',
        choices: ['Food', 'Trains', 'Travel', 'Phones'],
        correctIndex: 2,
      },
      {
        id: 'q3',
        prompt: 'How did Karim feel at the start?',
        choices: ['Bored', 'Angry', 'Confident', 'Nervous about speaking'],
        correctIndex: 3,
      },
      {
        id: 'q4',
        prompt: 'What did the librarian ask people to do?',
        choices: ['Buy a ticket to Rome', 'Write three new phrases before the next meeting', 'Stop using phones in the library', 'Give a talk next Thursday'],
        correctIndex: 1,
      },
    ],
  },
]

const root = dirname(fileURLToPath(import.meta.url))
const libDir = join(root, '../src/lib')
const batchFiles = readdirSync(libDir)
  .filter((name) => /^medium-batch-\d+\.js$/.test(name))
  .sort()

const batchPassages = []
for (const file of batchFiles) {
  const mod = await import(pathToFileURL(join(libDir, file)).href)
  if (!Array.isArray(mod.default)) {
    throw new Error(`${file} must export default [ ... ]`)
  }
  batchPassages.push(...mod.default)
}

const seen = new Set(seedB1.map((passage) => passage.id))
const medium = [...seedB1]
for (const passage of batchPassages) {
  if (seen.has(passage.id)) {
    console.warn(`Skipping duplicate id: ${passage.id}`)
    continue
  }
  seen.add(passage.id)
  medium.push(passage)
}

const outDir = join(root, '../public/data/listening')
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'medium.json'), `${JSON.stringify(medium, null, 2)}\n`, 'utf8')
console.log(`Merged ${batchFiles.length} batch file(s), ${medium.length} medium passages → public/data/listening/medium.json`)
