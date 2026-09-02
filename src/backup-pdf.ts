import { jsPDF } from 'jspdf'
import { PDF_FONT_FAMILY, registerPdfFonts } from './lib/pdf-font'
import type { WordRecord } from './types'

function localDateStamp(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function exportLibraryPdf(words: WordRecord[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  registerPdfFonts(doc)
  const marginX = 16
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - marginX * 2
  const lineGap = 5.5
  let y = 18

  doc.setFont(PDF_FONT_FAMILY, 'bold')
  doc.setFontSize(15)
  doc.text('WordListener Library', marginX, y)

  y += 7
  doc.setFont(PDF_FONT_FAMILY, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(110)
  doc.text(`${words.length} words · ${localDateStamp()}`, marginX, y)

  y += 8
  doc.setDrawColor(210)
  doc.line(marginX, y, pageWidth - marginX, y)
  y += 7
  doc.setTextColor(30)

  for (const word of words) {
    const meaning = (word.translation?.trim() || word.meaning?.trim() || '—')
    const meta = [word.cefr, word.partOfSpeech !== 'word' ? word.partOfSpeech : ''].filter(Boolean).join(' · ')
    const wordLine = meta ? `${word.word}  (${meta})` : word.word
    const meaningLines = doc.splitTextToSize(meaning, contentWidth - 8)
    const blockHeight = lineGap + meaningLines.length * 4.2 + 3

    if (y + blockHeight > pageHeight - 14) {
      doc.addPage()
      y = 18
    }

    doc.setFont(PDF_FONT_FAMILY, 'bold')
    doc.setFontSize(10.5)
    doc.text(wordLine, marginX, y)

    y += lineGap
    doc.setFont(PDF_FONT_FAMILY, 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(70)
    doc.text(meaningLines, marginX + 2, y)
    y += meaningLines.length * 4.2 + 3
    doc.setTextColor(30)
  }

  return new Uint8Array(doc.output('arraybuffer'))
}
