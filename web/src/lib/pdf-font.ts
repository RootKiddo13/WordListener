import type { jsPDF } from 'jspdf'
import {
  NOTO_SANS_BOLD_BASE64,
  NOTO_SANS_BOLD_VFS,
  NOTO_SANS_REGULAR_BASE64,
  NOTO_SANS_REGULAR_VFS,
  PDF_FONT_FAMILY,
} from './pdf-font-data'

export function registerPdfFonts(doc: jsPDF) {
  doc.addFileToVFS(NOTO_SANS_REGULAR_VFS, NOTO_SANS_REGULAR_BASE64)
  doc.addFileToVFS(NOTO_SANS_BOLD_VFS, NOTO_SANS_BOLD_BASE64)
  doc.addFont(NOTO_SANS_REGULAR_VFS, PDF_FONT_FAMILY, 'normal')
  doc.addFont(NOTO_SANS_BOLD_VFS, PDF_FONT_FAMILY, 'bold')
  doc.setFont(PDF_FONT_FAMILY, 'normal')
}

export { PDF_FONT_FAMILY }
