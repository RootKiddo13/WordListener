import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  Check,
  Download,
  FileArchive,
  FileJson,
  FileText,
  Lock,
  Shield,
  Table,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import {
  MAX_IMPORT_BYTES,
  type ExportBuildResult,
  type ExportFormat,
  type ExportIncludeFlags,
  type ExportScope,
  type ImportOptions,
  type ImportPreview,
  type ImportStatus,
  resolveExportWords,
  type ExportContext,
} from '../backup'
import { downloadTextFile } from '../library'
import { useI18n, type MessageKey } from '../i18n'
import type { WordRecord } from '../types'
import { ConfirmDialog } from './ConfirmDialog'

type ImportExportPageProps = {
  words: WordRecord[]
  visibleWords: WordRecord[]
  selectedLibraryIds: string[]
  hasActiveLibraryFilters: boolean
  exportContext: ExportContext
  importPreview: ImportPreview | null
  importFeedback: string
  importOptions: ImportOptions
  onBackToSettings: () => void
  onExport: (scope: ExportScope, format: ExportFormat, include: ExportIncludeFlags) => ExportBuildResult | Promise<ExportBuildResult>
  onImportFile: (file: File) => void
  onImportOptionsChange: (options: ImportOptions) => void
  onImport: () => void
}

type FormatOption = {
  value: ExportFormat
  Icon: LucideIcon
  titleKey: MessageKey
  hintKey: MessageKey
  badgeKey?: MessageKey
}

const FORMAT_OPTIONS: FormatOption[] = [
  { value: 'full', Icon: FileArchive, titleKey: 'import.format.full', hintKey: 'import.format.fullHint', badgeKey: 'import.format.recommended' },
  { value: 'words', Icon: FileJson, titleKey: 'import.format.words', hintKey: 'import.format.wordsHint' },
  { value: 'csv', Icon: Table, titleKey: 'import.format.csv', hintKey: 'import.format.csvHint', badgeKey: 'import.format.readOnly' },
  { value: 'pdf', Icon: FileText, titleKey: 'import.format.pdf', hintKey: 'import.format.pdfHint', badgeKey: 'import.format.readOnly' },
]

type PreviewCountVariant = 'new' | 'merged' | 'skipped' | 'archived' | 'invalid'

function PreviewCount({ label, value, variant }: { label: string; value: number; variant: PreviewCountVariant }) {
  return (
    <div className={`preview-count ${variant}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

function previewStatusLabel(status: ImportStatus, t: (key: MessageKey) => string) {
  if (status === 'new') return t('import.new')
  if (status === 'merged') return t('import.merged')
  if (status === 'skipped') return t('import.existing')
  if (status === 'archived') return t('import.archived')
  return t('import.invalid')
}

function previewReasonLabel(reason: string | undefined, t: (key: MessageKey, vars?: Record<string, string | number>) => string) {
  if (!reason) return t('import.ready')
  const key = `import.reason.${reason}` as MessageKey
  return t(key)
}

export function ImportExportPage({
  words,
  visibleWords,
  selectedLibraryIds,
  hasActiveLibraryFilters,
  exportContext,
  importPreview,
  importFeedback,
  importOptions,
  onBackToSettings,
  onExport,
  onImportFile,
  onImportOptionsChange,
  onImport,
}: ImportExportPageProps) {
  const t = useI18n()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [exportScope, setExportScope] = useState<ExportScope>('all')
  const [exportFormat, setExportFormat] = useState<ExportFormat>('full')
  const [includeFlags, setIncludeFlags] = useState<ExportIncludeFlags>({
    learning: true,
    sessions: true,
    presets: true,
    settings: true,
  })
  const [dragActive, setDragActive] = useState(false)
  const [fileError, setFileError] = useState('')
  const [showAllPreview, setShowAllPreview] = useState(false)
  const [pendingImport, setPendingImport] = useState(false)

  const exportCount = useMemo(
    () => resolveExportWords(exportScope, exportContext).length,
    [exportContext, exportScope],
  )

  const previewCounts = useMemo(() => ({
    new: importPreview?.items.filter((item) => item.status === 'new').length ?? 0,
    merged: importPreview?.items.filter((item) => item.status === 'merged').length ?? 0,
    skipped: importPreview?.items.filter((item) => item.status === 'skipped' || item.status === 'existing').length ?? 0,
    archived: importPreview?.items.filter((item) => item.status === 'archived').length ?? 0,
    invalid: importPreview?.items.filter((item) => item.status === 'invalid').length ?? 0,
  }), [importPreview])

  const previewItems = importPreview?.items ?? []
  const visiblePreviewItems = showAllPreview ? previewItems : previewItems.slice(0, 100)
  const canImport = previewCounts.new > 0
    || previewCounts.merged > 0
    || (previewCounts.archived > 0 && importOptions.restoreArchived)

  const importNeedsConfirm = importOptions.replaceSettings
    || previewCounts.new + previewCounts.merged >= 50

  const activeCount = words.filter((word) => !word.archived).length
  const archivedCount = words.filter((word) => word.archived).length

  function updateImportOption<K extends keyof ImportOptions>(key: K, value: ImportOptions[K]) {
    onImportOptionsChange({ ...importOptions, [key]: value })
  }

  async function handleExportClick() {
    const result = await onExport(exportScope, exportFormat, includeFlags)
    downloadTextFile(result.content, result.filename, result.mimeType)
  }

  function processFile(file: File) {
    setFileError('')
    if (!file.name.toLowerCase().endsWith('.json')) {
      setFileError(t('import.error.csvNotSupported'))
      return
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setFileError(t('import.error.fileTooLarge', { size: 50 }))
      return
    }
    onImportFile(file)
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) processFile(file)
    event.target.value = ''
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragActive(false)
    const file = event.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  function handleImportClick() {
    if (!canImport) return
    if (importNeedsConfirm) {
      setPendingImport(true)
      return
    }
    onImport()
  }

  function openFilePicker() {
    fileInputRef.current?.click()
  }

  const scopeOptions: Array<{ value: ExportScope; labelKey: MessageKey; count: number; disabled?: boolean }> = [
    { value: 'all', labelKey: 'import.scope.all', count: words.length },
    { value: 'active', labelKey: 'import.scope.active', count: activeCount },
    { value: 'filtered', labelKey: 'import.scope.filtered', count: visibleWords.length, disabled: !hasActiveLibraryFilters },
    { value: 'selected', labelKey: 'import.scope.selected', count: selectedLibraryIds.length, disabled: selectedLibraryIds.length === 0 },
    { value: 'archived', labelKey: 'import.scope.archived', count: archivedCount },
  ]

  const exportLabel = exportFormat === 'csv'
    ? t('import.exportCsv')
    : exportFormat === 'pdf'
      ? t('import.exportPdf')
      : exportFormat === 'words'
        ? t('import.exportJson')
        : t('import.exportFull')

  return (
    <section className="settings-page import-export-page">
      <div className="page-heading settings-heading">
        <div>
          <p className="eyebrow">{t('import.eyebrow')}</p>
          <h1>{t('import.title')}</h1>
          <p className="settings-description">{t('import.subtitle')}</p>
        </div>
      </div>

      <div className="import-export-layout">
        <section className="settings-card import-export-panel import-export-panel-export">
          <div className="ie-export-steps">
          <div className="ie-step">
            <div className="ie-step-marker" aria-hidden="true">1</div>
            <div className="ie-step-body">
              <h3 className="ie-step-title">{t('import.step.chooseData')}</h3>
              <div className="export-scope-list" role="radiogroup" aria-label={t('import.step.chooseData')}>
                {scopeOptions.map((option) => (
                  <label
                    key={option.value}
                    className={`export-scope-option${exportScope === option.value ? ' selected' : ''}${option.disabled ? ' disabled' : ''}`}
                  >
                    <span className="export-scope-option-main">
                      <input
                        type="radio"
                        name="export-scope"
                        value={option.value}
                        checked={exportScope === option.value}
                        disabled={option.disabled}
                        onChange={() => setExportScope(option.value)}
                      />
                      <span>{t(option.labelKey)}</span>
                    </span>
                    <span className="ie-count-badge">{option.count}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="ie-step">
            <div className="ie-step-marker" aria-hidden="true">2</div>
            <div className="ie-step-body">
              <h3 className="ie-step-title">{t('import.step.chooseFormat')}</h3>
              <div className="export-format-grid">
                {FORMAT_OPTIONS.map((option) => {
                  const Icon = option.Icon
                  const selected = exportFormat === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`export-format-card${selected ? ' selected' : ''}`}
                      onClick={() => setExportFormat(option.value)}
                    >
                      {selected && (
                        <span className="export-format-check" aria-hidden="true"><Check size={12} strokeWidth={2.5} /></span>
                      )}
                      <span className="export-format-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.75} /></span>
                      <strong>{t(option.titleKey)}</strong>
                      <span>{t(option.hintKey)}</span>
                      {option.badgeKey && <em className="export-format-badge">{t(option.badgeKey)}</em>}
                    </button>
                  )
                })}
              </div>

              {exportFormat === 'full' && (
                <div className="ie-include-box">
                  <p className="ie-include-title">{t('import.includeTitle')}</p>
                  <div className="export-include-options">
                    <label><input type="checkbox" checked={includeFlags.learning} onChange={(event) => setIncludeFlags((current) => ({ ...current, learning: event.target.checked }))} />{t('import.include.learning')}</label>
                    <label><input type="checkbox" checked={includeFlags.sessions} onChange={(event) => setIncludeFlags((current) => ({ ...current, sessions: event.target.checked }))} />{t('import.include.sessions')}</label>
                    <label><input type="checkbox" checked={includeFlags.presets} onChange={(event) => setIncludeFlags((current) => ({ ...current, presets: event.target.checked }))} />{t('import.include.presets')}</label>
                    <label><input type="checkbox" checked={includeFlags.settings} onChange={(event) => setIncludeFlags((current) => ({ ...current, settings: event.target.checked }))} />{t('import.include.settings')}</label>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ie-step">
            <div className="ie-step-marker" aria-hidden="true">3</div>
            <div className="ie-step-body">
              <h3 className="ie-step-title">{t('import.step.export')}</h3>
              <button type="button" className="ie-export-button" onClick={handleExportClick} disabled={exportCount === 0}>
                <span className="ie-export-button-main">
                  <Download size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{exportLabel}</span>
                </span>
                <span className="ie-export-count-pill">{t('import.exportCount', { count: exportCount })}</span>
              </button>
              <p className="import-export-privacy">
                <Lock size={11} strokeWidth={2} aria-hidden="true" />
                <span>{t('import.privacyNote')}</span>
              </p>
            </div>
          </div>
          </div>
        </section>

        <section className="settings-card import-export-panel import-export-panel-import">
          <div className="ie-import-header">
            <span className="ie-import-header-icon" aria-hidden="true"><Upload size={16} strokeWidth={1.75} /></span>
            <h2>{t('import.importTitle')}</h2>
          </div>

          <div className="ie-import-body">
          <div
            className={`import-dropzone${dragActive ? ' is-dragging' : ''}`}
            onDragEnter={(event) => { event.preventDefault(); setDragActive(true) }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => { event.preventDefault(); setDragActive(false) }}
            onDrop={handleDrop}
            onClick={openFilePicker}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                openFilePicker()
              }
            }}
            role="button"
            tabIndex={0}
          >
            <span className="ie-dropzone-icon" aria-hidden="true"><Upload size={22} strokeWidth={1.75} /></span>
            <p className="ie-dropzone-text">
              <span>{t('import.dropPrefix')}</span>
              <button
                type="button"
                className="ie-browse-button"
                onClick={(event) => {
                  event.stopPropagation()
                  openFilePicker()
                }}
              >
                {t('import.browseFiles')}
              </button>
            </p>
            <span className="import-file-limit">{t('import.fileLimit', { size: 50 })}</span>
            <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleFileInput} tabIndex={-1} />
          </div>

          {!importPreview && (
            <div className="ie-before-import">
              <span className="ie-before-import-icon" aria-hidden="true"><Shield size={16} strokeWidth={1.75} /></span>
              <div>
                <strong>{t('import.beforeImport')}</strong>
                <p>{t('import.beforeImportBody')}</p>
              </div>
            </div>
          )}

          {(fileError || importPreview?.error) && (
            <p className="import-error">{fileError || (
              importPreview?.error === 'invalid_json' ? t('import.error.invalidJson')
                : importPreview?.error === 'invalid_format' ? t('import.error.invalidFormat')
                  : importPreview?.error
            )}</p>
          )}

          {importPreview && !importPreview.error && (
            <div className="import-preview ie-preview-panel ie-animate-in">
              <div className="preview-summary">
                <PreviewCount label={t('import.new')} value={previewCounts.new} variant="new" />
                <PreviewCount label={t('import.merged')} value={previewCounts.merged} variant="merged" />
                <PreviewCount label={t('import.existing')} value={previewCounts.skipped} variant="skipped" />
                <PreviewCount label={t('import.archived')} value={previewCounts.archived} variant="archived" />
                <PreviewCount label={t('import.invalid')} value={previewCounts.invalid} variant="invalid" />
              </div>

              <div className="import-option-list">
                <label className="restore-option">
                  <input type="checkbox" checked={importOptions.restoreArchived} onChange={(event) => updateImportOption('restoreArchived', event.target.checked)} />
                  {t('import.restore')}
                </label>
                <label className="restore-option">
                  <input type="checkbox" checked={importOptions.mergeExisting} onChange={(event) => updateImportOption('mergeExisting', event.target.checked)} />
                  {t('import.mergeExisting')}
                </label>
                <label className="restore-option">
                  <input type="checkbox" checked={importOptions.importLearningData} onChange={(event) => updateImportOption('importLearningData', event.target.checked)} />
                  {t('import.importLearning')}
                </label>
                <label className="restore-option">
                  <input type="checkbox" checked={importOptions.importSessionsPresets} onChange={(event) => updateImportOption('importSessionsPresets', event.target.checked)} />
                  {t('import.importSessions')}
                </label>
                <label className="restore-option">
                  <input type="checkbox" checked={importOptions.replaceSettings} onChange={(event) => updateImportOption('replaceSettings', event.target.checked)} />
                  {t('import.replaceSettings')}
                </label>
              </div>

              <div className="preview-list">
                {visiblePreviewItems.map((item, index) => (
                  <div className="preview-row" key={`${item.label}-${index}`}>
                    <span className={`preview-status ${item.status}`}>{previewStatusLabel(item.status, t)}</span>
                    <strong>{item.label}</strong>
                    <span>{previewReasonLabel(item.reason, t)}</span>
                  </div>
                ))}
              </div>

              {previewItems.length > 100 && (
                <button type="button" className="text-link import-preview-toggle" onClick={() => setShowAllPreview((current) => !current)}>
                  {showAllPreview ? t('import.showLess') : t('import.showMore', { count: previewItems.length - 100 })}
                </button>
              )}

              <div className="import-warning-box">
                <p>{t('import.warning')}</p>
              </div>

              <button type="button" className="add-button import-button" onClick={handleImportClick} disabled={!canImport}>
                {t('import.submit')}
              </button>
            </div>
          )}

          {importFeedback && <p className="import-success">{importFeedback}</p>}
          </div>
        </section>
      </div>

      <button type="button" className="secondary-button back-settings-button" onClick={onBackToSettings}>← {t('import.back')}</button>

      <ConfirmDialog
        open={pendingImport}
        title={t('import.confirmTitle')}
        message={importOptions.replaceSettings
          ? t('import.confirmReplaceSettings')
          : t('import.confirmLargeImport', { count: previewCounts.new + previewCounts.merged })}
        confirmLabel={t('import.submit')}
        cancelLabel={t('common.cancel')}
        tone="danger"
        onConfirm={() => {
          setPendingImport(false)
          onImport()
        }}
        onCancel={() => setPendingImport(false)}
      />
    </section>
  )
}
