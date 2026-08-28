import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, startTransition, type ChangeEvent, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { fetchWordIntelligence, needsDictionaryEnrichment } from './dictionary'
import { normalizeWordIntelligence } from './intelligence'
import {
  applyManualOrder,
  createWordRecord,
  downloadTextFile,
  exportLibraryCsv,
  exportLibraryJson,
  importPreviewItems,
  loadManualOrder,
  loadLibrary,
  localDateStamp,
  mergeExtensionWords,
  parseAddedAt,
  previewJsonImport,
  saveManualOrder,
  saveLibrary,
  type ImportPreview,
} from './library'
import {
  languageOptions,
  loadSettings,
  playbackSpeedOptions,
  pronunciationVolumeOptions,
  resetSettings,
  saveSettings,
  siteLanguageOptions,
  type SiteLanguage,
  type UserSettings,
} from './settings'
import type { InboxStatus, WordRecord } from './types'
import { CopyButton } from './copy-actions'
import { TtsButton, playTts, stopTts } from './tts'
import trashRedIcon from './assets/trash-red.png'
import starFilledIcon from './assets/star-filled.png'
import starOutlineIcon from './assets/star-outline.png'
import libraryIcon from './assets/library-icon.png'
import inboxIcon from './assets/inbox-icon.png'
import reviewIcon from './assets/review-icon.png'
import mistakesIcon from './assets/mistakes-icon.png'
import explorerIcon from './assets/explorer-icon.png'
import translatorIcon from './assets/translator-icon.jpg'
import studyIcon from './assets/study-icon.png'
import sessionsIcon from './assets/sessions-icon.png'
import settingsIcon from './assets/settings-icon.png'
import importExportIcon from './assets/import-export-icon.png'
import logoIcon from './assets/logo-icon.png'
import extensionIcon from './assets/extension-icon.png'
import moveUpIcon from './assets/move-up-icon.png'
import moveDownIcon from './assets/move-down-icon.png'
import addIcon from './assets/add-icon.png'
import {
  answerQuestion,
  answerQuestions,
  createStudySession,
  loadSessions,
  MAX_ACTIVE_SESSIONS,
  saveSessions,
  sessionProgress,
  type ExerciseType,
  type StudyMode,
  type StudySession,
} from './sessions'
import {
  loadAdaptiveScores,
  loadReviewsPaused,
  recordLearningResult,
  saveAdaptiveScores,
  saveReviewsPaused,
  type AdaptiveWordScore,
} from './learning-intelligence'
import { translateText } from './translator'
import {
  displayedDetailedMeaning,
  displayedMeaning,
  displayedOtherMeanings,
  needsDetailedMeaningTranslation,
  needsMeaningTranslation,
  needsOtherMeaningsTranslation,
  withLocalizedMeaning,
} from './meaning'
import { findExplorerEntry, explorerEntries, type ExplorerEntry } from './explorer'
import { getCatalogEntry, getCatalogSize, loadWordCatalog, loadWordCatalogEntries, resolveCefrLevel, type CefrLevel } from './word-catalog'
import { ensureExplorerFeed, getExplorerFeed } from './explorer-feed'
import { createPreset, loadPresets, savePresets, type PresetPool, type StudyPreset } from './presets'
import { requestExtensionWords } from './extension-bridge'
import { I18nProvider, createTranslator, languageLabelKey, localeTag, useI18n, useLocale, type MessageKey } from './i18n'
import { SiGithub, SiX, SiYoutube } from 'react-icons/si'
import { BotIcon } from 'lucide-react'
import { FilterMenu, type FilterMenuOption } from './components/FilterMenu'
import { SearchField } from './components/SearchField'
import { captureRowPositions, playListFlip } from './lib/list-flip'
import {
  DEFAULT_CONTEXT_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  CONTEXT_WIDTH_MAX,
  CONTEXT_WIDTH_MIN,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  loadPanelLayout,
  savePanelLayout,
} from './lib/panel-layout'
import { usePanelResize } from './lib/use-panel-resize'
import { buildMcqOptions, filterQuizableWords, shuffle, validateMinPool } from './lib/quiz-engine'
import { cardsMatch, generateMatchRound, isValidSelection, type MatchCard, type MatchRound } from './lib/match-engine'
import { studyModeDefinitions, studyModeTitleKey } from './study-modes'
import '@fontsource-variable/instrument-sans'
import './styles.css'

type ViewMode = 'list' | 'grid'
type Page = 'library' | 'detail' | 'explorer' | 'inbox' | 'mistakes' | 'review' | 'study' | 'sessions' | 'translator' | 'settings' | 'import-export'
type InboxTab = 'new' | 'later'
type DateFilter = 'all' | '7' | '30' | 'older'
type ContextTab = 'overview' | 'examples' | 'synonyms' | 'notes' | 'history'

const contextTabs: ContextTab[] = ['overview', 'examples', 'synonyms', 'notes', 'history']

const navSections = [
  {
    label: '',
    items: [
      { label: 'Library', icon: '▣', count: 'library' },
      { label: 'Favorites', icon: '☆', count: 'favorites' },
      { label: 'Inbox', icon: '□', count: 'inbox' },
      { label: 'Review', icon: '◷', count: 'review' },
      { label: 'Mistakes', icon: '⊘', count: 'mistakes' },
    ],
  },
  {
    label: 'Explore',
    items: [
      { label: 'Explorer', icon: '◈' },
      { label: 'Translator', icon: '文' },
    ],
  },
  {
    label: 'Learning',
    items: [
      { label: 'Study', icon: '▤' },
      { label: 'Sessions', icon: '◴' },
    ],
  },
  {
    label: 'Settings',
    items: [
      { label: 'Settings', icon: '⚙' },
      { label: 'Import / Export', icon: '⇄' },
    ],
  },
]

const navAssetIcons: Record<string, string> = {
  Library: libraryIcon,
  Favorites: starFilledIcon,
  Inbox: inboxIcon,
  Review: reviewIcon,
  Mistakes: mistakesIcon,
  Explorer: explorerIcon,
  Translator: translatorIcon,
  Study: studyIcon,
  Sessions: sessionsIcon,
  Settings: settingsIcon,
  'Import / Export': importExportIcon,
}

function SourceLogo({ source }: { source: string }) {
  const normalizedSource = source.toLocaleLowerCase()

  if (normalizedSource.includes('x.com')) return <SiX aria-hidden="true" />
  if (normalizedSource.includes('chatgpt.com') || normalizedSource.includes('openai.com')) return <BotIcon aria-hidden="true" />
  if (normalizedSource.includes('youtube.com') || normalizedSource === 'youtube') return <SiYoutube aria-hidden="true" />
  if (normalizedSource.includes('github.com') || normalizedSource === 'github') return <SiGithub aria-hidden="true" />
  return <span aria-hidden="true">◎</span>
}

function sourceLogoClass(source: string) {
  const normalizedSource = source.toLocaleLowerCase()
  if (normalizedSource.includes('x.com')) return 'source-x'
  if (normalizedSource.includes('chatgpt.com') || normalizedSource.includes('openai.com')) return 'source-chatgpt'
  if (normalizedSource.includes('youtube.com') || normalizedSource === 'youtube') return 'source-youtube'
  if (normalizedSource.includes('github.com') || normalizedSource === 'github') return 'source-github'
  return 'source-site'
}

function App() {
  const [words, setWords] = useState<WordRecord[]>(loadLibrary)
  const [manualOrder, setManualOrder] = useState<string[]>(loadManualOrder)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [contextPanelOpen, setContextPanelOpen] = useState(true)
  const [panelLayout, setPanelLayout] = useState(loadPanelLayout)
  const panelLayoutRef = useRef(panelLayout)
  panelLayoutRef.current = panelLayout
  const [search, setSearch] = useState('')
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'favorites'>('all')
  const [originFilter, setOriginFilter] = useState<'all' | 'extension'>('all')
  const [extensionLoading, setExtensionLoading] = useState(false)
  const [extensionError, setExtensionError] = useState('')
  const [sourceFilter, setSourceFilter] = useState('All')
  const [tagFilter, setTagFilter] = useState('All')
  const [learningFilter, setLearningFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [isAdvancedFiltersOpen, setIsAdvancedFiltersOpen] = useState(false)
  const [openFilterMenuId, setOpenFilterMenuId] = useState<string | null>(null)
  const [isToolbarFiltersOpen, setIsToolbarFiltersOpen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [draggedWordId, setDraggedWordId] = useState<string | null>(null)
  const [reorderFlashIds, setReorderFlashIds] = useState<string[]>([])
  const wordListRef = useRef<HTMLDivElement>(null)
  const flipPositionsRef = useRef<Map<string, number>>(new Map())
  const [selectedId, setSelectedId] = useState<string | null>(() => loadLibrary()[0]?.id ?? null)
  const [isAddFormOpen, setIsAddFormOpen] = useState(false)
  const [isAddingWord, setIsAddingWord] = useState(false)
  const [addWordError, setAddWordError] = useState('')
  const [isEditingNote, setIsEditingNote] = useState(false)
  const [previewedSynonym, setPreviewedSynonym] = useState<string | null>(null)
  const [contextTab, setContextTab] = useState<ContextTab>('overview')
  const [tabDirection, setTabDirection] = useState<1 | -1>(1)
  const [tagInput, setTagInput] = useState('')
  const [page, setPage] = useState<Page>('library')
  const [explorerQuery, setExplorerQuery] = useState('')
  const [sessions, setSessions] = useState<StudySession[]>(loadSessions)
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [studyHubVisible, setStudyHubVisible] = useState(true)
  const [studyMode, setStudyMode] = useState<StudyMode>('Flashcards')
  const [studySize, setStudySize] = useState(10)
  const [studyPool, setStudyPool] = useState<PresetPool>('all')
  const [studyPoolTag, setStudyPoolTag] = useState('')
  const [studyStartError, setStudyStartError] = useState('')
  const [adaptiveScores, setAdaptiveScores] = useState<Record<string, AdaptiveWordScore>>(loadAdaptiveScores)
  const [reviewsPaused, setReviewsPaused] = useState(loadReviewsPaused)
  const [presets, setPresets] = useState<StudyPreset[]>(loadPresets)
  const [questionStartedAt, setQuestionStartedAt] = useState(Date.now)
  const [inboxTab, setInboxTab] = useState<InboxTab>('new')
  const [selectedInboxIds, setSelectedInboxIds] = useState<string[]>([])
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>([])
  const [settings, setSettings] = useState<UserSettings>(loadSettings)
  const [settingsSection, setSettingsSection] = useState('General')
  const [translatorInput, setTranslatorInput] = useState('')
  const [translation, setTranslation] = useState('')
  const [translationLoading, setTranslationLoading] = useState(false)
  const [translationError, setTranslationError] = useState('')
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [restoreArchived, setRestoreArchived] = useState(false)
  const [importFeedback, setImportFeedback] = useState('')
  const t = useMemo(() => createTranslator(settings.siteLanguage), [settings.siteLanguage])
  const getPersistedLayout = useCallback(() => panelLayoutRef.current, [])
  const sidebarResize = usePanelResize({
    direction: 'sidebar',
    width: panelLayout.sidebarWidth,
    onWidthChange: (width) => setPanelLayout((current) => {
      const next = { ...current, sidebarWidth: width }
      panelLayoutRef.current = next
      return next
    }),
    min: SIDEBAR_WIDTH_MIN,
    max: SIDEBAR_WIDTH_MAX,
    getPersistedLayout,
  })
  const contextResize = usePanelResize({
    direction: 'context',
    width: panelLayout.contextWidth,
    onWidthChange: (width) => setPanelLayout((current) => {
      const next = { ...current, contextWidth: width }
      panelLayoutRef.current = next
      return next
    }),
    min: CONTEXT_WIDTH_MIN,
    max: CONTEXT_WIDTH_MAX,
    getPersistedLayout,
  })
  const resetSidebarWidth = useCallback(() => {
    setPanelLayout((current) => {
      const next = { ...current, sidebarWidth: DEFAULT_SIDEBAR_WIDTH }
      savePanelLayout(next)
      return next
    })
  }, [])
  const resetContextWidth = useCallback(() => {
    setPanelLayout((current) => {
      const next = { ...current, contextWidth: DEFAULT_CONTEXT_WIDTH }
      savePanelLayout(next)
      return next
    })
  }, [])
  const wordsRef = useRef(words)
  wordsRef.current = words
  const primaryNavRef = useRef<HTMLElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Partial<Record<ContextTab, HTMLButtonElement>>>({})
  const [navPill, setNavPill] = useState({ top: 0, height: 0, visible: false, active: false })
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0, visible: false })
  const [catalogVersion, setCatalogVersion] = useState(0)

  const selectContextTab = (nextTab: ContextTab) => {
    const currentIndex = contextTabs.indexOf(contextTab)
    const nextIndex = contextTabs.indexOf(nextTab)
    if (nextIndex !== currentIndex) {
      setTabDirection(nextIndex > currentIndex ? 1 : -1)
    }
    setContextTab(nextTab)
  }

  const showNavPill = (item: HTMLElement) => {
    const nav = primaryNavRef.current
    if (!nav || !sidebarOpen) return
    const navRect = nav.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    setNavPill({
      top: itemRect.top - navRect.top,
      height: itemRect.height,
      visible: true,
      active: item.classList.contains('active'),
    })
  }

  const hideNavPill = () => {
    setNavPill((current) => ({ ...current, visible: false }))
  }

  useEffect(() => {
    saveLibrary(words)
  }, [words])

  useEffect(() => {
    void loadWordCatalogEntries()
      .then(() => {
        setCatalogVersion((version) => version + 1)
        return ensureExplorerFeed({ targetLanguage: settings.targetLanguage })
      })
      .catch(() => {})
  }, [settings.targetLanguage])

  useEffect(() => {
    saveManualOrder(manualOrder)
  }, [manualOrder])

  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  useEffect(() => {
    saveAdaptiveScores(adaptiveScores)
  }, [adaptiveScores])

  useEffect(() => {
    saveReviewsPaused(reviewsPaused)
  }, [reviewsPaused])

  useEffect(() => {
    savePresets(presets)
  }, [presets])

  useEffect(() => {
    if (!sidebarOpen) hideNavPill()
  }, [sidebarOpen])

  useEffect(() => {
    saveSettings(settings)
    document.documentElement.lang = localeTag(settings.siteLanguage)
    const colorScheme = window.matchMedia('(prefers-color-scheme: light)')
    const applyTheme = () => {
      document.documentElement.dataset.theme =
        settings.theme === 'system' ? (colorScheme.matches ? 'light' : 'dark') : settings.theme
    }

    applyTheme()
    if (settings.theme === 'system') {
      colorScheme.addEventListener('change', applyTheme)
      return () => colorScheme.removeEventListener('change', applyTheme)
    }
  }, [settings])

  const activeWords = useMemo(
    () => words.filter((word) => !word.archived),
    [words],
  )

  const orderedActiveWords = useMemo(
    () => applyManualOrder(activeWords, manualOrder),
    [activeWords, manualOrder],
  )

  const libraryWords = useMemo(
    () => libraryFilter === 'favorites'
      ? orderedActiveWords.filter((word) => word.favorite)
      : orderedActiveWords,
    [libraryFilter, orderedActiveWords],
  )

  const visibleWords = useMemo(() => {
    const query = search.trim().toLowerCase()

    const filteredWords = libraryWords.filter((word) => {
      const matchesSearch =
        !query ||
        word.word.toLowerCase().includes(query) ||
        word.meaning.toLowerCase().includes(query) ||
        (word.translation ?? '').toLowerCase().includes(query) ||
        (word.detailedMeaning ?? '').toLowerCase().includes(query) ||
        Object.values(word.meaningTranslations ?? {}).some((meaning) => meaning.toLowerCase().includes(query)) ||
        Object.values(word.detailedMeaningTranslations ?? {}).some((meaning) => meaning.toLowerCase().includes(query)) ||
        (word.otherMeanings ?? []).some((meaning) => meaning.toLowerCase().includes(query)) ||
        Object.values(word.otherMeaningTranslations ?? {}).some((meanings) => meanings.some((meaning) => meaning.toLowerCase().includes(query))) ||
        word.note.toLowerCase().includes(query) ||
        word.source.toLowerCase().includes(query) ||
        (word.tags ?? []).some((tag) => tag.toLowerCase().includes(query))
      const matchesSource = sourceFilter === 'All' || word.source === sourceFilter
      const matchesTag = tagFilter === 'All' || (word.tags ?? []).includes(tagFilter)
      const matchesLearning = learningFilter === 'All' || (word.inboxStatus ?? 'dismissed') === learningFilter
      const matchesDate = matchesDateFilter(word.addedAt, dateFilter)
      const matchesOrigin = originFilter === 'all' || word.origin === 'extension'

      return matchesSearch && matchesSource && matchesTag && matchesLearning && matchesDate && matchesOrigin
    })

    return filteredWords
  }, [dateFilter, libraryWords, learningFilter, originFilter, search, sourceFilter, tagFilter])

  const beginListReorder = useCallback((flashIds: string[]) => {
    if (wordListRef.current) {
      flipPositionsRef.current = captureRowPositions(wordListRef.current)
    }
    setReorderFlashIds(flashIds)
  }, [])

  useLayoutEffect(() => {
    if (flipPositionsRef.current.size === 0 || !wordListRef.current) return
    playListFlip(wordListRef.current, flipPositionsRef.current)
    flipPositionsRef.current = new Map()
  }, [visibleWords, viewMode])

  useEffect(() => {
    if (reorderFlashIds.length === 0) return
    const timeout = window.setTimeout(() => setReorderFlashIds([]), 450)
    return () => window.clearTimeout(timeout)
  }, [reorderFlashIds])

  useEffect(() => {
    const visibleIds = new Set(visibleWords.map((word) => word.id))
    setSelectedLibraryIds((currentIds) => {
      const nextIds = currentIds.filter((id) => visibleIds.has(id))
      return nextIds.length === currentIds.length ? currentIds : nextIds
    })
  }, [visibleWords])

  useEffect(() => {
    if (page !== 'library') setSelectedLibraryIds([])
  }, [page])

  const selectedWord = libraryWords.find((word) => word.id === selectedId) ?? visibleWords[0]
  const selectedScore = selectedWord ? adaptiveScores[selectedWord.id] : undefined
  const selectedSessions = selectedWord ? sessions.filter((session) => session.wordIds.includes(selectedWord.id)) : []

  const updateTabIndicator = useCallback(() => {
    const tabsEl = tabsRef.current
    const activeButton = tabButtonRefs.current[contextTab]
    if (!tabsEl || !activeButton) {
      setTabIndicator((current) => ({ ...current, visible: false }))
      return
    }
    const tabsRect = tabsEl.getBoundingClientRect()
    const buttonRect = activeButton.getBoundingClientRect()
    setTabIndicator({
      left: buttonRect.left - tabsRect.left + tabsEl.scrollLeft,
      width: buttonRect.width,
      visible: true,
    })
  }, [contextTab])

  useLayoutEffect(() => {
    updateTabIndicator()
  }, [
    updateTabIndicator,
    selectedId,
    contextPanelOpen,
    settings.siteLanguage,
    selectedWord?.examples.length,
    selectedWord?.synonyms.length,
  ])

  useEffect(() => {
    const handleIndicatorSync = () => updateTabIndicator()
    window.addEventListener('resize', handleIndicatorSync)
    const tabsEl = tabsRef.current
    tabsEl?.addEventListener('scroll', handleIndicatorSync)
    return () => {
      window.removeEventListener('resize', handleIndicatorSync)
      tabsEl?.removeEventListener('scroll', handleIndicatorSync)
    }
  }, [updateTabIndicator])

  const favoriteCount = activeWords.filter((word) => word.favorite).length
  const inboxNewCount = activeWords.filter((word) => (word.inboxStatus ?? 'dismissed') === 'new').length
  const inboxCounts = {
    new: inboxNewCount,
    later: activeWords.filter((word) => word.inboxStatus === 'later').length,
  }
  const sources = [...new Set(activeWords.map((word) => word.source))].filter(Boolean)
  const tags = [...new Set(activeWords.flatMap((word) => word.tags ?? []))]

  const sourceOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'All', label: t('filter.all') },
    ...sources.map((source) => ({ value: source, label: source })),
  ], [sources, t])

  const tagOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'All', label: t('filter.allTags') },
    ...tags.map((tag) => ({ value: tag, label: tag })),
  ], [tags, t])

  const learningOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'All', label: t('filter.allStatuses') },
    { value: 'new', label: t('status.new') },
    { value: 'later', label: t('status.later') },
    { value: 'queued', label: t('status.queued') },
    { value: 'dismissed', label: t('status.dismissed') },
  ], [t])

  const dateOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'all', label: t('filter.anyTime') },
    { value: '7', label: t('filter.last7') },
    { value: '30', label: t('filter.last30') },
    { value: 'older', label: t('filter.older30') },
  ], [t])

  const visibleInboxWords = useMemo(() => {
    const query = search.trim().toLowerCase()
    return orderedActiveWords.filter((word) => {
      const status = word.inboxStatus ?? 'dismissed'
      return status === inboxTab &&
        (!query || word.word.toLowerCase().includes(query) || word.meaning.toLowerCase().includes(query))
    })
  }, [inboxTab, orderedActiveWords, search])

  const searchSuggestions = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return []

    const matchesWord = (word: WordRecord) =>
      word.word.toLowerCase().includes(query) ||
      word.meaning.toLowerCase().includes(query)

    if (page === 'library') {
      return libraryWords
        .filter(matchesWord)
        .slice(0, 6)
        .map((word) => ({ id: word.id, label: word.word, hint: word.meaning }))
    }

    if (page === 'inbox') {
      return orderedActiveWords
        .filter((word) => (word.inboxStatus ?? 'dismissed') === inboxTab)
        .filter(matchesWord)
        .slice(0, 6)
        .map((word) => ({ id: word.id, label: word.word, hint: word.meaning }))
    }

    return []
  }, [search, page, libraryWords, orderedActiveWords, inboxTab])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (page === 'settings' || page === 'import-export') return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }

    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [page])

  const currentSession = sessions.find((session) => session.id === currentSessionId)
  const isStudyRuntime = page === 'study' && !studyHubVisible && currentSession?.status === 'in-progress'
  const currentSessionWords = currentSession
    ? currentSession.wordIds.map((id) => words.find((word) => word.id === id)).filter((word): word is WordRecord => Boolean(word))
    : []
  const queuedWords = orderedActiveWords.filter((word) => word.inboxStatus === 'queued')
  const mistakeWords = orderedActiveWords.filter((word) => {
    const score = adaptiveScores[word.id]
    return Boolean(score && score.attempts >= 2 && score.adaptiveReviewScore < 60)
  })
  const studyMeaningOf = useCallback(
    (word: WordRecord) => displayedMeaning(word, settings.targetLanguage),
    [settings.targetLanguage],
  )
  const resolveStudyPoolWords = useCallback((pool: PresetPool, poolTag: string) => {
    let poolWords = orderedActiveWords
    if (pool === 'queued') poolWords = queuedWords
    else if (pool === 'mistakes') poolWords = mistakeWords
    else if (pool === 'favorites') poolWords = orderedActiveWords.filter((word) => word.favorite)
    else if (pool === 'tag') poolWords = poolTag ? orderedActiveWords.filter((word) => (word.tags ?? []).includes(poolTag)) : []

    return filterQuizableWords(poolWords, studyMeaningOf, (word) => word.word)
  }, [mistakeWords, orderedActiveWords, queuedWords, studyMeaningOf])
  const studyPoolWords = useMemo(
    () => resolveStudyPoolWords(studyPool, studyPoolTag),
    [resolveStudyPoolWords, studyPool, studyPoolTag],
  )
  const activeStudySourceWords = useMemo(() => {
    if (!currentSession) return studyPoolWords
    return resolveStudyPoolWords(currentSession.pool ?? studyPool, currentSession.poolTag ?? studyPoolTag)
  }, [currentSession, resolveStudyPoolWords, studyPool, studyPoolTag, studyPoolWords])
  const dueWords = orderedActiveWords.filter((word) => {
    const nextReviewAt = adaptiveScores[word.id]?.nextReviewAt
    return !reviewsPaused && Boolean(nextReviewAt && Date.parse(nextReviewAt) <= Date.now())
  })
  const weaknessCount = useMemo(() => (
    orderedActiveWords.reduce((count, word) => {
      const score = adaptiveScores[word.id]
      if (!score || score.attempts < 2) return count
      return count + Object.values(score.exerciseScores).filter((exerciseScore) => exerciseScore < 80).length
    }, 0)
  ), [orderedActiveWords, adaptiveScores])
  const translatedWord = activeWords.find((word) => word.word.toLocaleLowerCase() === translatorInput.trim().toLocaleLowerCase())
  const explorerEntry = findExplorerEntry(explorerQuery)
  const explorerSavedWord = words.find((word) => word.word.toLocaleLowerCase() === explorerQuery.trim().toLocaleLowerCase())

  useEffect(() => {
    if (!selectedWord) {
      setSelectedId(visibleWords[0]?.id ?? null)
    }
  }, [selectedWord, visibleWords])

  useEffect(() => {
    setIsEditingNote(false)
    setPreviewedSynonym(null)
    setTabDirection(-1)
    setContextTab('overview')
    setTagInput('')
  }, [selectedId])

  useEffect(() => {
    const word = wordsRef.current.find((candidate) => candidate.id === selectedId)
    if (!word || !needsDictionaryEnrichment(word)) return

    const wordId = word.id
    const controller = new AbortController()
    void fetchWordIntelligence(word.word, controller.signal).then((intel) => {
      setWords((currentWords) => currentWords.map((current) => {
        if (current.id !== wordId) return current
        return {
          ...current,
          intelligenceFetched: true,
          examples: current.examples.length ? current.examples : intel?.examples ?? [],
          synonyms: current.synonyms.length ? current.synonyms : intel?.synonyms ?? [],
          pronunciation: current.pronunciation || intel?.pronunciation || '',
          partOfSpeech: current.partOfSpeech === 'word' && intel?.partOfSpeech ? intel.partOfSpeech : current.partOfSpeech,
          otherMeanings: current.otherMeanings?.length ? current.otherMeanings : intel?.otherMeanings ?? current.otherMeanings,
          detailedMeaning: current.detailedMeaning?.trim() ? current.detailedMeaning : intel?.detailedMeaning ?? current.detailedMeaning,
        }
      }))
    }).catch(() => {
      if (controller.signal.aborted) return
      setWords((currentWords) => currentWords.map((current) => (
        current.id === wordId ? { ...current, intelligenceFetched: true } : current
      )))
    })

    return () => controller.abort()
  }, [selectedId])

  useEffect(() => {
    setQuestionStartedAt(Date.now())
  }, [currentSessionId, currentSession?.currentIndex])

  useEffect(() => {
    if (isStudyRuntime) setContextPanelOpen(false)
  }, [isStudyRuntime])

  useEffect(() => {
    const text = translatorInput.trim()
    const sourceLanguage = settings.sourceLanguage
    const targetLanguage = settings.targetLanguage
    if (!text || sourceLanguage === targetLanguage) {
      setTranslation(text && sourceLanguage === targetLanguage ? text : '')
      setTranslationError('')
      setTranslationLoading(false)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setTranslationLoading(true)
      setTranslationError('')
      void translateText({
        text,
        sourceLanguage,
        targetLanguage,
        signal: controller.signal,
      }).then(setTranslation).catch((error: unknown) => {
        if (controller.signal.aborted) return
        setTranslation('')
        setTranslationError(error instanceof Error ? error.message : t('translate.fail'))
      }).finally(() => {
        if (!controller.signal.aborted) setTranslationLoading(false)
      })
    }, 450)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [settings.sourceLanguage, settings.targetLanguage, t, translatorInput])

  const meaningScopeKey = [
    selectedWord?.id,
    ...visibleWords.map((word) => word.id),
    ...currentSessionWords.map((word) => word.id),
    ...dueWords.map((word) => word.id),
  ].filter(Boolean).filter((id, index, ids) => ids.indexOf(id) === index).join('|')

  const meaningPayloadKey = meaningScopeKey.split('|').filter(Boolean).map((id) => {
    const word = words.find((candidate) => candidate.id === id)
    if (!word) return id
    return `${id}:${word.detailedMeaning ?? ''}:${(word.otherMeanings ?? []).join('|')}`
  }).join('||')

  useEffect(() => {
    const targetLanguage = settings.targetLanguage
    const ids = meaningScopeKey ? meaningScopeKey.split('|') : []
    if (!ids.length) return
    const controller = new AbortController()

    void (async () => {
      for (const id of ids) {
        if (controller.signal.aborted) return
        const word = wordsRef.current.find((candidate) => candidate.id === id)
        if (!word) continue
        const sourceLanguage = 'English'
        const needsShort = needsMeaningTranslation(word, targetLanguage)
        const needsDetailed = needsDetailedMeaningTranslation(word, targetLanguage)
        const needsOthers = needsOtherMeaningsTranslation(word, targetLanguage)
        if (!needsShort && !needsDetailed && !needsOthers) continue

        try {
          if (needsShort) {
            const translated = await translateText({
              text: word.word,
              sourceLanguage,
              targetLanguage,
              signal: controller.signal,
            })
            if (controller.signal.aborted) return
            setWords((currentWords) => currentWords.map((current) => (
              current.id === word.id ? { ...current, translation: translated } : current
            )))
          }

          const latest = wordsRef.current.find((candidate) => candidate.id === word.id) ?? word
          if (needsDetailedMeaningTranslation(latest, targetLanguage) && latest.detailedMeaning?.trim()) {
            const translated = await translateText({
              text: latest.detailedMeaning,
              sourceLanguage,
              targetLanguage,
              signal: controller.signal,
            })
            if (controller.signal.aborted) return
            setWords((currentWords) => currentWords.map((current) => (
              current.id === word.id
                ? { ...current, detailedMeaningTranslations: { ...current.detailedMeaningTranslations, [targetLanguage]: translated } }
                : current
            )))
          }

          const withDetails = wordsRef.current.find((candidate) => candidate.id === word.id) ?? latest
          if (needsOtherMeaningsTranslation(withDetails, targetLanguage)) {
            const sourceMeanings = withDetails.otherMeanings?.filter(Boolean) ?? []
            const translatedMeanings: string[] = []
            for (const meaning of sourceMeanings) {
              translatedMeanings.push(await translateText({
                text: meaning,
                sourceLanguage,
                targetLanguage,
                signal: controller.signal,
              }))
            }
            if (controller.signal.aborted) return
            setWords((currentWords) => currentWords.map((current) => (
              current.id === word.id
                ? { ...current, otherMeaningTranslations: { ...current.otherMeaningTranslations, [targetLanguage]: translatedMeanings } }
                : current
            )))
          }
        } catch {
          if (controller.signal.aborted) return
        }
      }
    })()

    return () => controller.abort()
  }, [meaningPayloadKey, meaningScopeKey, settings.targetLanguage])

  function selectWord(id: string) {
    setSelectedId(id)
    setContextPanelOpen(true)
  }

  function updateWord(id: string, update: Partial<WordRecord>) {
    setWords((currentWords) =>
      currentWords.map((word) => (word.id === id ? { ...word, ...update } : word)),
    )
  }

  function updateWordsByIds(ids: string[], update: Partial<WordRecord> | ((word: WordRecord) => Partial<WordRecord>)) {
    const idSet = new Set(ids)
    setWords((currentWords) => currentWords.map((word) => {
      if (!idSet.has(word.id)) return word
      const patch = typeof update === 'function' ? update(word) : update
      return { ...word, ...patch }
    }))
  }

  function toggleLibrarySelection(id: string) {
    setSelectedLibraryIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((currentId) => currentId !== id) : [...currentIds, id],
    )
  }

  function toggleAllLibrarySelection() {
    setSelectedLibraryIds((currentIds) =>
      currentIds.length === visibleWords.length && visibleWords.every((word) => currentIds.includes(word.id))
        ? []
        : visibleWords.map((word) => word.id),
    )
  }

  function bulkQueueLibrary() {
    if (!selectedLibraryIds.length) return
    updateWordsByIds(selectedLibraryIds, { inboxStatus: 'queued' })
    setSelectedLibraryIds([])
  }

  function bulkFavoriteLibrary() {
    if (!selectedLibraryIds.length) return
    const selected = visibleWords.filter((word) => selectedLibraryIds.includes(word.id))
    const allFavorited = selected.length > 0 && selected.every((word) => word.favorite)
    updateWordsByIds(selectedLibraryIds, { favorite: !allFavorited })
    setSelectedLibraryIds([])
  }

  function bulkArchiveLibrary() {
    if (!selectedLibraryIds.length) return
    const ids = selectedLibraryIds
    updateWordsByIds(ids, { archived: true })
    if (selectedId && ids.includes(selectedId)) {
      setSelectedId(visibleWords.find((word) => word.id !== selectedId && !ids.includes(word.id))?.id ?? null)
    }
    setSelectedLibraryIds([])
  }

  function saveSynonym(synonym: string) {
    const existingWord = words.find((word) => word.word.toLocaleLowerCase() === synonym.toLocaleLowerCase())
    if (existingWord) {
      selectWord(existingWord.id)
      return
    }

    const newWord = createWordRecord({
      word: synonym,
      meaning: `Synonym of ${selectedWord?.word ?? 'this word'}`,
      source: 'Library',
      cefr: resolveCefrLevel(synonym) as WordRecord['cefr'] | undefined,
    })
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
  }

  async function handleAddWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const word = String(formData.get('word') ?? '').trim()

    if (!word) return

    const existingWord = words.find((candidate) => candidate.word.toLocaleLowerCase() === word.toLocaleLowerCase())
    if (existingWord) {
      setSelectedId(existingWord.id)
      setIsAddFormOpen(false)
      return
    }

    setIsAddingWord(true)
    setAddWordError('')
    let meaning = word

    if (settings.sourceLanguage !== settings.targetLanguage) {
      try {
        meaning = await translateText({
          text: word,
          sourceLanguage: settings.sourceLanguage,
          targetLanguage: settings.targetLanguage,
        })
      } catch (error: unknown) {
        setAddWordError(error instanceof Error ? error.message : t('add.lookupFail'))
        setIsAddingWord(false)
        return
      }
    }

    const newWord = withLocalizedMeaning(createWordRecord({
      word,
      meaning,
      source: String(formData.get('source') ?? ''),
      cefr: resolveCefrLevel(word) as WordRecord['cefr'] | undefined,
    }), settings.targetLanguage, meaning)
    newWord.translation = meaning

    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setIsAddFormOpen(false)
    setIsAddingWord(false)
  }

  function updateSettings(update: Partial<UserSettings>) {
    setSettings((currentSettings) => ({ ...currentSettings, ...update }))
  }

  function handleResetSettings() {
    setSettings(resetSettings())
  }

  async function syncExtensionWords() {
    setExtensionLoading(true)
    setExtensionError('')
    try {
      const extensionWords = await requestExtensionWords()
      const result = mergeExtensionWords(words, extensionWords)
      setWords(result.words)
      setManualOrder((currentOrder) => [
        ...result.importedIds,
        ...currentOrder.filter((id) => !result.importedIds.includes(id)),
      ])
      setOriginFilter('extension')
      if (!extensionWords.length) setExtensionError(t('ext.none'))
    } catch (error: unknown) {
      setExtensionError(error instanceof Error ? error.message : t('ext.fail'))
    } finally {
      setExtensionLoading(false)
    }
  }

  function updateInboxStatus(ids: string[], status: InboxStatus) {
    setWords((currentWords) =>
      currentWords.map((word) => ids.includes(word.id) ? { ...word, inboxStatus: status } : word),
    )
    setSelectedInboxIds([])
  }

  function decideInboxWord(ids: string[], status: InboxStatus) {
    if (!ids.length) return

    const selectedIsAffected = selectedId !== null && ids.includes(selectedId)
    let nextId = selectedId
    if (selectedIsAffected) {
      const index = visibleInboxWords.findIndex((word) => word.id === selectedId)
      nextId = visibleInboxWords.find((word, wordIndex) => wordIndex > index && !ids.includes(word.id))?.id
        ?? [...visibleInboxWords.slice(0, Math.max(index, 0))].reverse().find((word) => !ids.includes(word.id))?.id
        ?? null
    }

    updateInboxStatus(ids, status)
    if (selectedIsAffected) {
      setSelectedId(nextId)
      if (nextId) setContextPanelOpen(true)
    }
  }

  function toggleInboxSelection(id: string) {
    setSelectedInboxIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((currentId) => currentId !== id) : [...currentIds, id],
    )
  }

  function toggleAllInboxSelection() {
    setSelectedInboxIds((currentIds) =>
      currentIds.length === visibleInboxWords.length ? [] : visibleInboxWords.map((word) => word.id),
    )
  }

  function beginStudySession(
    mode = studyMode,
    size = studySize,
    pool = studyPool,
    title?: string,
    wordOverride?: string[],
    poolTag = studyPoolTag,
  ) {
    const activeSessions = sessions.filter((session) => session.status === 'in-progress')
    if (activeSessions.length >= MAX_ACTIVE_SESSIONS) {
      setStudyStartError(t('study.sessionLimit', { max: MAX_ACTIVE_SESSIONS }))
      setPage('study')
      setStudyHubVisible(true)
      return
    }

    const quizablePool = resolveStudyPoolWords(pool, poolTag)
    if (!wordOverride && !validateMinPool(quizablePool.length)) {
      setStudyStartError(t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
      setPage('study')
      return
    }

    if (pool === 'tag' && !poolTag) {
      setStudyStartError(t('study.noTag'))
      setPage('study')
      return
    }

    let sessionSize = size
    if (mode === 'Match Game' && !wordOverride) {
      const maxRounds = Math.floor(quizablePool.length / 4) * 4
      sessionSize = Math.max(4, Math.min(Math.floor(size / 4) * 4, maxRounds))
      if (sessionSize < 4) {
        setStudyStartError(t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
        setPage('study')
        return
      }
    }

    const wordIds = wordOverride ?? shuffle(quizablePool).slice(0, sessionSize).map((word) => word.id)
    if (!wordIds.length) {
      setStudyStartError(t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
      setPage('study')
      return
    }

    const session = createStudySession(
      wordIds,
      title ?? (pool === 'queued' ? t('sessionTitle.queue') : pool === 'mistakes' ? t('sessionTitle.mistakes') : t('sessionTitle.library')),
      mode,
      pool,
      poolTag || undefined,
    )
    setStudyStartError('')
    setSessions((currentSessions) => [session, ...currentSessions])
    setCurrentSessionId(session.id)
    setStudyHubVisible(false)
    setPage('study')
  }

  function openStudyHub() {
    setPage('study')
    setStudyHubVisible(true)
  }

  function continueSession(sessionId: string) {
    const session = sessions.find((candidate) => candidate.id === sessionId)
    if (!session || session.status !== 'in-progress') return
    setCurrentSessionId(session.id)
    setStudyHubVisible(false)
    setPage('study')
  }

  function abandonResumeSession(sessionId: string) {
    setSessions((currentSessions) => currentSessions.map((session) => session.id === sessionId ? { ...session, status: 'abandoned', updatedAt: new Date().toISOString() } : session))
    if (currentSessionId === sessionId) setCurrentSessionId(null)
    setStudyStartError('')
  }

  function answerCurrentQuestion(correct: boolean, exercise: ExerciseType = 'meaning') {
    if (!currentSession) return
    const currentWordId = currentSession.wordIds[currentSession.currentIndex]
    const responseMs = Date.now() - questionStartedAt
    const scoreResult = currentWordId
      ? recordLearningResult(adaptiveScores, {
        wordId: currentWordId,
        exercise,
        correct,
        responseMs,
      })
      : null
    if (scoreResult) {
      const nextScores = exercise === 'listening'
        ? recordLearningResult(scoreResult.scores, {
          wordId: currentWordId as string,
          exercise: 'spelling',
          correct,
          responseMs,
        }).scores
        : scoreResult.scores
      setAdaptiveScores(nextScores)
    }
    const updatedSession = answerQuestion(currentSession, correct, responseMs, scoreResult?.score ?? 0, exercise)
    setSessions((currentSessions) => currentSessions.map((session) => session.id === updatedSession.id ? updatedSession : session))
    setQuestionStartedAt(Date.now())
  }

  function answerMatchRound(correct = true) {
    if (!currentSession || currentSession.type !== 'Match Game') return

    const roundWordIds = currentSession.wordIds.slice(currentSession.currentIndex, currentSession.currentIndex + 4)
    if (roundWordIds.length < 4) return

    const responseMs = Date.now() - questionStartedAt
    let nextScores = adaptiveScores
    const answers = roundWordIds.map((wordId) => {
      const scoreResult = recordLearningResult(nextScores, {
        wordId,
        exercise: 'meaning',
        correct,
        responseMs,
      })
      nextScores = scoreResult.scores
      return {
        correct,
        responseMs,
        score: scoreResult.score,
        exercise: 'meaning' as ExerciseType,
      }
    })

    setAdaptiveScores(nextScores)
    const updatedSession = answerQuestions(currentSession, answers)
    setSessions((currentSessions) => currentSessions.map((session) => session.id === updatedSession.id ? updatedSession : session))
    setQuestionStartedAt(Date.now())
  }

  function abandonSession(sessionId: string) {
    setSessions((currentSessions) => currentSessions.map((session) => session.id === sessionId ? { ...session, status: 'abandoned', updatedAt: new Date().toISOString() } : session))
    setPage('sessions')
    setCurrentSessionId(null)
  }

  function createStudyPreset() {
    const name = window.prompt(t('study.presetName'), t('study.presetDefault'))
    if (name === null) return
    const preset = createPreset(name, studyPool, studyMode, studySize, studyPoolTag || undefined)
    setPresets((currentPresets) => [...currentPresets, preset])
  }

  function duplicatePreset(preset: StudyPreset) {
    setPresets((currentPresets) => [...currentPresets, createPreset(`${preset.name} Copy`, preset.pool, preset.mode, preset.size, preset.tag)])
  }

  function updatePreset(id: string, update: Partial<StudyPreset>) {
    setPresets((currentPresets) => currentPresets.map((preset) => preset.id === id ? { ...preset, ...update } : preset))
  }

  function deletePreset(id: string) {
    setPresets((currentPresets) => currentPresets.filter((preset) => preset.id !== id))
  }

  function beginDailyReview(wordIds = dueWords.map((word) => word.id)) {
    if (!wordIds.length) return
    beginStudySession('Flashcards', wordIds.length, 'all', t('sessionTitle.review'), wordIds)
  }

  function saveTranslatedWord() {
    const word = translatorInput.trim()
    if (!word || !translation) return

    const existingWord = words.find((candidate) => candidate.word.toLocaleLowerCase() === word.toLocaleLowerCase())
    if (existingWord) {
      setSelectedId(existingWord.id)
      setPage('library')
      return
    }

    const newWord = withLocalizedMeaning(createWordRecord({ word, meaning: translation, source: '', cefr: resolveCefrLevel(word) as WordRecord['cefr'] | undefined }), settings.targetLanguage, translation)
    newWord.translation = translation
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setPage('library')
  }

  function saveExplorerWord(entry: ExplorerEntry) {
    const existingWord = words.find((word) => word.word.toLocaleLowerCase() === entry.word.toLocaleLowerCase())
    if (existingWord) {
      if (existingWord.archived) updateWord(existingWord.id, { archived: false })
      setSelectedId(existingWord.id)
      return
    }

    const newWord = normalizeWordIntelligence({
      ...createWordRecord({
        word: entry.word,
        meaning: entry.meaning,
        source: 'Explorer',
        cefr: resolveCefrLevel(entry.word) as WordRecord['cefr'] | undefined,
      }),
      id: `explorer-${entry.word.toLowerCase()}`,
      pronunciation: entry.pronunciation,
      partOfSpeech: entry.partOfSpeech || 'word',
      meaningLanguage: 'English',
      meaningTranslations: { English: entry.meaning },
      examples: entry.examples,
      synonyms: entry.synonyms,
      inboxStatus: 'new',
    })
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
  }

  function moveWord(wordId: string, direction: 'up' | 'down') {
    const normalizedOrder = applyManualOrder(activeWords, manualOrder).map((word) => word.id)
    const currentIndex = normalizedOrder.indexOf(wordId)
    const nextIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1

    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= normalizedOrder.length) {
      return
    }

    beginListReorder([wordId, normalizedOrder[nextIndex]])

    setManualOrder((currentOrder) => {
      const order = applyManualOrder(activeWords, currentOrder).map((word) => word.id)
      const index = order.indexOf(wordId)
      const neighborIndex = direction === 'up' ? index - 1 : index + 1

      if (index < 0 || neighborIndex < 0 || neighborIndex >= order.length) {
        return order
      }

      const nextOrder = [...order]
      ;[nextOrder[index], nextOrder[neighborIndex]] = [nextOrder[neighborIndex], nextOrder[index]]
      return nextOrder
    })
  }

  function moveWordTo(wordId: string, targetId: string) {
    if (wordId === targetId) return

    const normalizedOrder = applyManualOrder(activeWords, manualOrder).map((word) => word.id)
    const fromIndex = normalizedOrder.indexOf(wordId)
    const targetIndex = normalizedOrder.indexOf(targetId)

    if (fromIndex < 0 || targetIndex < 0) return

    const start = Math.min(fromIndex, targetIndex)
    const end = Math.max(fromIndex, targetIndex)
    const flashIds = normalizedOrder.slice(start, end + 1)
    beginListReorder(flashIds)

    setManualOrder((currentOrder) => {
      const order = applyManualOrder(activeWords, currentOrder).map((word) => word.id)
      const sourceIndex = order.indexOf(wordId)
      const dropIndex = order.indexOf(targetId)

      if (sourceIndex < 0 || dropIndex < 0) return order

      const nextOrder = [...order]
      const [movedWord] = nextOrder.splice(sourceIndex, 1)
      nextOrder.splice(nextOrder.indexOf(targetId), 0, movedWord)
      return nextOrder
    })
  }

  function handleExport(format: 'json' | 'csv') {
    const content = format === 'json' ? exportLibraryJson(words) : exportLibraryCsv(words)
    const extension = format === 'json' ? 'json' : 'csv'
    const mimeType = format === 'json' ? 'application/json' : 'text/csv'
    downloadTextFile(content, `wordlistener-library.${extension}`, mimeType)
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    const preview = previewJsonImport(await file.text(), words)
    setImportPreview(preview)
    setImportFeedback('')
    event.target.value = ''
  }

  function handleImport() {
    if (!importPreview) return

    const result = importPreviewItems(importPreview, words, restoreArchived)
    setWords(result.words)
    setManualOrder((currentOrder) => [
      ...result.addedIds,
      ...currentOrder.filter((id) => !result.addedIds.includes(id)),
    ])
    setImportFeedback(t('import.feedback', {
      added: result.addedIds.length,
      wordLabel: result.addedIds.length === 1 ? t('import.word') : t('import.words'),
      restored: result.restoredIds.length ? t('import.restored', { count: result.restoredIds.length }) : '',
    }))
  }

  const isSettingsPage = page === 'settings' || page === 'import-export'
  const isDetailPage = page === 'detail'
  const isInboxPage = page === 'inbox'
  const isStudyPage = page === 'study'
  const isSessionsPage = page === 'sessions'
  const isTranslatorPage = page === 'translator'
  const isExplorerPage = page === 'explorer'
  const isMistakesPage = page === 'mistakes'
  const isReviewPage = page === 'review'
  const isLibraryPage = page === 'library'
  const hasActiveLibraryFilters = libraryFilter === 'favorites'
    || originFilter === 'extension'
    || sourceFilter !== 'All'
    || tagFilter !== 'All'
    || learningFilter !== 'All'
    || dateFilter !== 'all'

  return (
    <I18nProvider language={settings.siteLanguage}>
    <div
      className={`app-shell${sidebarOpen ? '' : ' sidebar-collapsed'}${contextPanelOpen ? '' : ' context-collapsed'}${isStudyRuntime ? ' study-focus' : ''}`}
      style={{
        '--sidebar-width': sidebarOpen ? `${panelLayout.sidebarWidth}px` : '0px',
        '--context-width': contextPanelOpen ? `${panelLayout.contextWidth}px` : '0px',
      } as CSSProperties}
    >
      <aside className="sidebar" aria-hidden={!sidebarOpen}>
        <div className="brand-row">
          <img src={logoIcon} alt="" className="brand-mark" />
          <span className="brand-name">WordListener</span>
          <button
            className="icon-button brand-action"
            aria-label={t('aria.collapseSidebar')}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(false)}
          >
            ◧
          </button>
        </div>

        <nav
          ref={primaryNavRef}
          className="primary-nav"
          aria-label={t('aria.primaryNav')}
          onMouseLeave={hideNavPill}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hideNavPill()
          }}
        >
          <div
            className={`nav-hover-pill${navPill.visible ? ' is-visible' : ''}${navPill.active ? ' is-active' : ''}`}
            style={{ transform: `translateY(${navPill.top}px)`, height: navPill.height }}
            aria-hidden="true"
          />
          {navSections.map((section) => (
            <div className="nav-section" key={section.label || 'library'}>
              {section.label && <p className="nav-section-label">{t(section.label === 'Settings' ? 'nav.sectionSettings' : `nav.${section.label}` as MessageKey)}</p>}
              {section.items.map((item) => (
                <button
                  className={`nav-item ${item.label === 'Library' && page === 'library' && libraryFilter === 'all' || item.label === 'Favorites' && page === 'library' && libraryFilter === 'favorites' || item.label === 'Inbox' && isInboxPage || item.label === 'Review' && isReviewPage || item.label === 'Mistakes' && isMistakesPage || item.label === 'Study' && isStudyPage || item.label === 'Sessions' && isSessionsPage || item.label === 'Explorer' && isExplorerPage || item.label === 'Translator' && isTranslatorPage || item.label === 'Settings' && page === 'settings' || item.label === 'Import / Export' && page === 'import-export' ? 'active' : ''}`}
                  key={item.label}
                  onMouseEnter={(event) => showNavPill(event.currentTarget)}
                  onFocus={(event) => showNavPill(event.currentTarget)}
                  onClick={() => {
                    if (item.label === 'Library') {
                      setPage('library')
                      setLibraryFilter('all')
                    }
                    if (item.label === 'Favorites') {
                      setPage('library')
                      setLibraryFilter('favorites')
                    }
                    if (item.label === 'Inbox') {
                      setPage('inbox')
                      setSelectedInboxIds([])
                    }
                    if (item.label === 'Review') setPage('review')
                    if (item.label === 'Mistakes') setPage('mistakes')
                    if (item.label === 'Study') openStudyHub()
                    if (item.label === 'Sessions') setPage('sessions')
                    if (item.label === 'Explorer') setPage('explorer')
                    if (item.label === 'Translator') setPage('translator')
                    if (item.label === 'Settings') setPage('settings')
                    if (item.label === 'Import / Export') setPage('import-export')
                  }}
                >
                  <span className="nav-icon" aria-hidden="true">
                    {navAssetIcons[item.label] ? (
                      <img
                        src={navAssetIcons[item.label]}
                        alt=""
                        className={`nav-asset-icon${item.label === 'Import / Export' ? ' nav-asset-icon--invert' : ''}`}
                      />
                    ) : (
                      item.icon
                    )}
                  </span>
                  <span>{t(`nav.${item.label}` as MessageKey)}</span>
                  {'count' in item && (
                    <span className="nav-count">
                      {item.count === 'library' ? activeWords.length : item.count === 'favorites' ? favoriteCount : item.count === 'inbox' ? inboxNewCount : item.count === 'review' ? dueWords.length : weaknessCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="profile-card">
          <div className="avatar">K</div>
          <div className="profile-copy">
            <strong>Kerem</strong>
            <span>Pro</span>
          </div>
          <button className="profile-menu icon-button" aria-label={t('aria.profileMenu')}>⌄</button>
        </div>
        {sidebarOpen && (
          <div
            className="panel-resize-handle panel-resize-handle--sidebar"
            role="separator"
            aria-orientation="vertical"
            aria-label={t('aria.resizeSidebar')}
            onPointerDown={sidebarResize.onPointerDown}
            onPointerMove={sidebarResize.onPointerMove}
            onPointerUp={sidebarResize.onPointerUp}
            onPointerCancel={sidebarResize.onPointerCancel}
            onDoubleClick={resetSidebarWidth}
          />
        )}
      </aside>

      <main className="workspace">
        <header className="workspace-toolbar">
          {!sidebarOpen && (
            <button
              className="icon-button brand-action sidebar-open-button"
              aria-label={t('aria.openSidebar')}
              onClick={() => setSidebarOpen(true)}
            >
              ◨
            </button>
          )}
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder={isSettingsPage ? t('search.settings') : isInboxPage ? t('search.inbox') : isExplorerPage ? t('search.explorer') : t('search.words')}
            ariaLabel={isSettingsPage ? t('search.settings') : isInboxPage ? t('search.inbox') : isExplorerPage ? t('search.explorer') : t('search.words')}
            disabled={isSettingsPage}
            inputRef={searchInputRef}
            suggestions={searchSuggestions}
            onSelectSuggestion={selectWord}
            resultCount={isLibraryPage ? visibleWords.length : isInboxPage ? visibleInboxWords.length : undefined}
          />
          {isLibraryPage && (
            <div className="toolbar-filters">
              <button
                className={`toolbar-button ${isToolbarFiltersOpen || hasActiveLibraryFilters ? 'selected' : ''}`}
                onClick={() => {
                  setOpenFilterMenuId(null)
                  setIsToolbarFiltersOpen((open) => !open)
                }}
                aria-expanded={isToolbarFiltersOpen}
                aria-controls="toolbar-filters-panel"
              >
                <span aria-hidden="true">▽</span> {t('filters')}
              </button>
              {isToolbarFiltersOpen && (
                <div className="toolbar-filters-panel" id="toolbar-filters-panel">
                  <div className="toolbar-filters-row">
                    <button className={`filter-pill ${libraryFilter === 'all' ? 'selected' : ''}`} onClick={() => setLibraryFilter('all')}>{t('filter.all')}</button>
                    <button className={`filter-pill ${libraryFilter === 'favorites' ? 'selected' : ''}`} onClick={() => setLibraryFilter((current) => current === 'favorites' ? 'all' : 'favorites')}>{t('filter.favorites')}</button>
                    <button
                      className={`filter-pill ${originFilter === 'extension' ? 'selected' : ''}`}
                      onClick={() => {
                        if (originFilter === 'extension') setOriginFilter('all')
                        else void syncExtensionWords()
                      }}
                      disabled={extensionLoading}
                    >
                      {extensionLoading ? t('filter.syncing') : t('filter.fromExtension')}
                    </button>
                  </div>
                  <div className="toolbar-filters-grid">
                    <FilterMenu
                      menuId="toolbar-source"
                      fieldLabel={t('filter.source')}
                      label={t('filter.all')}
                      value={sourceFilter}
                      defaultValue="All"
                      options={sourceOptions}
                      onChange={setSourceFilter}
                      ariaLabel={t('aria.filterSource')}
                      openMenuId={openFilterMenuId}
                      onOpenMenuIdChange={setOpenFilterMenuId}
                    />
                    <FilterMenu
                      menuId="toolbar-tag"
                      fieldLabel={t('filter.tag')}
                      label={t('filter.allTags')}
                      value={tagFilter}
                      defaultValue="All"
                      options={tagOptions}
                      onChange={setTagFilter}
                      ariaLabel={t('filter.tag')}
                      openMenuId={openFilterMenuId}
                      onOpenMenuIdChange={setOpenFilterMenuId}
                    />
                    <FilterMenu
                      menuId="toolbar-learning"
                      fieldLabel={t('filter.learning')}
                      label={t('filter.allStatuses')}
                      value={learningFilter}
                      defaultValue="All"
                      options={learningOptions}
                      onChange={setLearningFilter}
                      ariaLabel={t('filter.learning')}
                      openMenuId={openFilterMenuId}
                      onOpenMenuIdChange={setOpenFilterMenuId}
                    />
                    <FilterMenu
                      menuId="toolbar-date"
                      fieldLabel={t('filter.dateAdded')}
                      label={t('filter.anyTime')}
                      value={dateFilter}
                      defaultValue="all"
                      options={dateOptions}
                      onChange={(value) => setDateFilter(value as DateFilter)}
                      ariaLabel={t('filter.dateAdded')}
                      openMenuId={openFilterMenuId}
                      onOpenMenuIdChange={setOpenFilterMenuId}
                    />
                  </div>
                  {hasActiveLibraryFilters && (
                    <button
                      className="clear-filters toolbar-clear-filters"
                      onClick={() => {
                        setLibraryFilter('all')
                        setSourceFilter('All')
                        setTagFilter('All')
                        setLearningFilter('All')
                        setDateFilter('all')
                        setOriginFilter('all')
                      }}
                    >
                      {t('clearAll')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {!contextPanelOpen && (
            <button
              className="icon-button brand-action context-open-button"
              aria-label={t('aria.openContext')}
              onClick={() => setContextPanelOpen(true)}
            >
              ◨
            </button>
          )}
        </header>

        <div className="workspace-content">
          {!isSettingsPage && !isDetailPage && !isExplorerPage && !isInboxPage && !isMistakesPage && !isReviewPage && !isStudyPage && !isSessionsPage && !isTranslatorPage ? (
            <>
            <div className="page-heading">
            <div>
              <p className="eyebrow">{t('library.eyebrow')}</p>
              <h1>{t('library.title')} <span>{t('library.wordCount', { count: activeWords.length })}</span></h1>
            </div>
            </div>

          <div className="library-controls">
            <div className="filter-group">
              <button className={`filter-pill ${libraryFilter === 'all' ? 'selected' : ''}`} onClick={() => setLibraryFilter('all')}>◎ {t('filter.all')}</button>
              <button className={`filter-pill ${libraryFilter === 'favorites' ? 'selected' : ''}`} onClick={() => setLibraryFilter((current) => current === 'favorites' ? 'all' : 'favorites')}>
                <span className="filter-star" aria-hidden="true">
                  <svg className="filter-star-outline" viewBox="0 0 24 24">
                    <path d="M12 3.6l2.35 5.5 5.95.5-4.5 3.9 1.35 5.8L12 16.4l-5.15 2.9 1.35-5.8-4.5-3.9 5.95-.5L12 3.6z" />
                  </svg>
                  <svg className="filter-star-filled" viewBox="0 0 24 24">
                    <path d="M12 3.6l2.35 5.5 5.95.5-4.5 3.9 1.35 5.8L12 16.4l-5.15 2.9 1.35-5.8-4.5-3.9 5.95-.5L12 3.6z" />
                  </svg>
                </span>
                {t('filter.favorites')}
              </button>
              <button className={`filter-pill filter-pill-extension ${originFilter === 'extension' ? 'selected' : ''}`} onClick={() => {
                if (originFilter === 'extension') {
                  setOriginFilter('all')
                } else {
                  void syncExtensionWords()
                }
              }} disabled={extensionLoading}>
                {extensionLoading ? t('filter.syncing') : (
                  <>
                    <img src={extensionIcon} alt="" className="filter-asset-icon filter-asset-icon--mono" />
                    {t('filter.fromExtension')}
                  </>
                )}
              </button>
              <FilterMenu
                menuId="library-source"
                label={t('filter.source')}
                value={sourceFilter}
                defaultValue="All"
                options={sourceOptions}
                onChange={setSourceFilter}
                ariaLabel={t('aria.filterSource')}
                openMenuId={openFilterMenuId}
                onOpenMenuIdChange={setOpenFilterMenuId}
              />
              <button
                className={`filter-pill ${isAdvancedFiltersOpen ? 'selected open' : ''}`}
                onClick={() => {
                  setOpenFilterMenuId(null)
                  setIsAdvancedFiltersOpen((open) => !open)
                }}
              >
                {t('filter.more')}<span className="filter-menu-chevron" aria-hidden="true">⌄</span>
              </button>
            </div>

            <div className="control-actions">
              <div className="view-switcher" aria-label={t('aria.viewMode')}>
                <button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} aria-label={t('aria.listView')}>☷</button>
                <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label={t('aria.gridView')}>⊞</button>
              </div>
              <button className="add-button" onClick={() => setIsAddFormOpen((open) => !open)}>
                <span aria-hidden="true">＋</span> {t('library.addWord')} <span className="add-chevron">⌄</span>
              </button>
            </div>
          </div>

          {isAdvancedFiltersOpen && (
            <div className="advanced-filters is-open">
              <FilterMenu
                menuId="advanced-tag"
                fieldLabel={t('filter.tag')}
                label={t('filter.allTags')}
                value={tagFilter}
                defaultValue="All"
                options={tagOptions}
                onChange={setTagFilter}
                ariaLabel={t('filter.tag')}
                openMenuId={openFilterMenuId}
                onOpenMenuIdChange={setOpenFilterMenuId}
              />
              <FilterMenu
                menuId="advanced-learning"
                fieldLabel={t('filter.learning')}
                label={t('filter.allStatuses')}
                value={learningFilter}
                defaultValue="All"
                options={learningOptions}
                onChange={setLearningFilter}
                ariaLabel={t('filter.learning')}
                openMenuId={openFilterMenuId}
                onOpenMenuIdChange={setOpenFilterMenuId}
              />
              <FilterMenu
                menuId="advanced-date"
                fieldLabel={t('filter.dateAdded')}
                label={t('filter.anyTime')}
                value={dateFilter}
                defaultValue="all"
                options={dateOptions}
                onChange={(value) => setDateFilter(value as DateFilter)}
                ariaLabel={t('filter.dateAdded')}
                openMenuId={openFilterMenuId}
                onOpenMenuIdChange={setOpenFilterMenuId}
              />
            </div>
          )}

          {(search || libraryFilter === 'favorites' || originFilter === 'extension' || sourceFilter !== 'All' || tagFilter !== 'All' || learningFilter !== 'All' || dateFilter !== 'all') && (
            <div className="active-filters">
              {search && <FilterChip label={t('chip.search', { query: search })} onClear={() => setSearch('')} />}
              {libraryFilter === 'favorites' && <FilterChip label={t('filter.favorites')} onClear={() => setLibraryFilter('all')} />}
              {sourceFilter !== 'All' && <FilterChip label={t('chip.source', { value: sourceFilter })} onClear={() => setSourceFilter('All')} />}
              {tagFilter !== 'All' && <FilterChip label={t('chip.tag', { value: tagFilter })} onClear={() => setTagFilter('All')} />}
              {learningFilter !== 'All' && <FilterChip label={t('chip.learning', { value: t(`status.${learningFilter}` as MessageKey) })} onClear={() => setLearningFilter('All')} />}
              {dateFilter !== 'all' && <FilterChip label={dateFilter === 'older' ? t('chip.dateOlder') : t('chip.dateLast', { days: dateFilter })} onClear={() => setDateFilter('all')} />}
              {originFilter === 'extension' && <FilterChip label={t('filter.fromExtension')} onClear={() => setOriginFilter('all')} />}
              <button className="clear-filters" onClick={() => {
                setSearch('')
                setLibraryFilter('all')
                setSourceFilter('All')
                setTagFilter('All')
                setLearningFilter('All')
                setDateFilter('all')
                setOriginFilter('all')
              }}>{t('clearAll')}</button>
            </div>
          )}
          {extensionError && <p className="extension-error">{extensionError}</p>}

          {selectedLibraryIds.length > 0 && (
            <div className="library-bulk">
              <span className="selection-count">{t('inbox.selected', { count: selectedLibraryIds.length })}</span>
              <div>
                <button className="inbox-action queue" onClick={bulkQueueLibrary}>☷ {t('inbox.addQueue')}</button>
                <button className="inbox-action later" onClick={bulkFavoriteLibrary}>
                  {visibleWords.filter((word) => selectedLibraryIds.includes(word.id)).every((word) => word.favorite) ? t('library.unfavorite') : t('detail.favorite')}
                </button>
                <button className="inbox-action dismiss" onClick={bulkArchiveLibrary}>{t('detail.archive')}</button>
              </div>
            </div>
          )}

          {isAddFormOpen && (
            <form className="add-form" onSubmit={handleAddWord}>
              <label>{t('library.word')}<input name="word" placeholder={t('library.wordPlaceholder')} autoFocus required /></label>
              <label>{t('library.source')}<input name="source" placeholder={t('library.sourcePlaceholder')} /></label>
              <button className="add-button" type="submit" disabled={isAddingWord}>{isAddingWord ? t('library.translating') : t('library.saveWord')}</button>
              {addWordError && <p className="add-form-error">{addWordError}</p>}
            </form>
          )}

          {visibleWords.length > 0 ? (
            <div ref={wordListRef} className={`word-list ${viewMode === 'grid' ? 'grid-view' : ''}`} data-catalog-version={catalogVersion}>
              {viewMode === 'list' && (
                <div className="word-list-header">
                  <input
                    type="checkbox"
                    checked={visibleWords.length > 0 && visibleWords.every((word) => selectedLibraryIds.includes(word.id))}
                    ref={(node) => {
                      if (!node) return
                      const someSelected = visibleWords.some((word) => selectedLibraryIds.includes(word.id))
                      const allSelected = visibleWords.length > 0 && visibleWords.every((word) => selectedLibraryIds.includes(word.id))
                      node.indeterminate = someSelected && !allSelected
                    }}
                    onChange={toggleAllLibrarySelection}
                    disabled={!visibleWords.length}
                    aria-label={t('aria.selectAll')}
                  />
                  <span>{t('col.word')}</span>
                  <span>{t('col.cefr')}</span>
                  <span>{t('col.source')}</span>
                  <span>{t('col.added')}</span>
                  <span></span>
                </div>
              )}
              {visibleWords.map((word) => (
                <WordRow
                  key={word.id}
                  word={word}
                  viewMode={viewMode}
                  isSelected={word.id === selectedWord?.id}
                  isChecked={selectedLibraryIds.includes(word.id)}
                  isReorderFlash={reorderFlashIds.includes(word.id)}
                  onSelect={() => selectWord(word.id)}
                  onToggleChecked={() => toggleLibrarySelection(word.id)}
                  onToggleFavorite={() => updateWord(word.id, { favorite: !word.favorite })}
                  onArchive={() => updateWord(word.id, { archived: true })}
                  canMoveUp={orderedActiveWords[0]?.id !== word.id}
                  canMoveDown={orderedActiveWords[orderedActiveWords.length - 1]?.id !== word.id}
                  onMoveUp={() => moveWord(word.id, 'up')}
                  onMoveDown={() => moveWord(word.id, 'down')}
                  onDropOn={() => {
                    if (draggedWordId) moveWordTo(draggedWordId, word.id)
                    setDraggedWordId(null)
                  }}
                  onDragStart={() => setDraggedWordId(word.id)}
                  ttsSettings={settings}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon">⌕</span>
              <h2>{t('library.emptyTitle')}</h2>
              <p>{t('library.emptyBody')}</p>
            </div>
          )}
            </>
          ) : isDetailPage ? (
            <WordDetailPage
              word={selectedWord}
              settings={settings}
              onBack={() => setPage('library')}
              onUpdate={(update) => selectedWord && updateWord(selectedWord.id, update)}
            />
          ) : isExplorerPage ? (
            <ExplorerPage
              query={explorerQuery}
              entry={explorerEntry}
              savedWord={explorerSavedWord}
              savedWords={activeWords}
              entries={explorerEntries}
              onQueryChange={setExplorerQuery}
              onSelectWord={setExplorerQuery}
              onSave={saveExplorerWord}
              settings={settings}
            />
          ) : isInboxPage ? (
            <InboxPage
              words={visibleInboxWords}
              counts={inboxCounts}
              activeTab={inboxTab}
              selectedIds={selectedInboxIds}
              selectedWordId={selectedWord?.id}
              ttsSettings={settings}
              meaningOf={studyMeaningOf}
              onTabChange={(tab) => {
                setInboxTab(tab)
                setSelectedInboxIds([])
              }}
              onSelectWord={selectWord}
              onToggleSelect={toggleInboxSelection}
              onToggleAll={toggleAllInboxSelection}
              onBulkAction={(status) => decideInboxWord(selectedInboxIds, status)}
            />
          ) : isMistakesPage ? (
            <MistakesPage
              words={orderedActiveWords}
              scores={adaptiveScores}
              onStart={(mode, pool) => beginStudySession(mode, studySize, pool, t('sessionTitle.mistakes'))}
              onSelectWord={selectWord}
              onOpenStudy={openStudyHub}
            />
          ) : isReviewPage ? (
            <DailyReviewPage
              dueWords={dueWords}
              paused={reviewsPaused}
              targetLanguage={settings.targetLanguage}
              onTogglePaused={() => setReviewsPaused((paused) => !paused)}
              onStart={beginDailyReview}
              onSelectWord={selectWord}
            />
          ) : isStudyPage ? (
            <StudyPage
              session={studyHubVisible ? undefined : currentSession}
              resumeSessions={sessions.filter((session) => session.status === 'in-progress')}
              hubVisible={studyHubVisible}
              words={currentSessionWords}
              sourcePoolWords={activeStudySourceWords}
              queuedCount={queuedWords.length}
              availableCount={studyPoolWords.length}
              availableTags={tags}
              selectedTag={studyPoolTag}
              onTagChange={setStudyPoolTag}
              onStart={beginStudySession}
              selectedMode={studyMode}
              selectedSize={studySize}
              selectedPool={studyPool}
              onModeChange={setStudyMode}
              onSizeChange={setStudySize}
              onPoolChange={(pool) => {
                setStudyPool(pool)
                if (pool !== 'tag') setStudyPoolTag('')
              }}
              startError={studyStartError}
              presets={presets}
              onCreatePreset={createStudyPreset}
              onRenamePreset={(preset) => {
                const name = window.prompt(t('study.presetName'), preset.name)
                if (name) updatePreset(preset.id, { name: name.trim() })
              }}
              onDuplicatePreset={duplicatePreset}
              onDeletePreset={deletePreset}
              onStartPreset={(preset) => {
                if (preset.pool === 'tag' && preset.tag) setStudyPoolTag(preset.tag)
                beginStudySession(preset.mode, preset.size, preset.pool, preset.name, undefined, preset.tag)
              }}
              onAnswer={answerCurrentQuestion}
              onAnswerMatchRound={answerMatchRound}
              onAbandon={() => currentSession && abandonSession(currentSession.id)}
              onBackToHub={openStudyHub}
              onContinueResume={continueSession}
              onAbandonResume={abandonResumeSession}
              onOpenSessions={() => setPage('sessions')}
              ttsSettings={settings}
            />
          ) : isSessionsPage ? (
            <SessionsPage
              sessions={sessions}
              words={words}
              onContinue={continueSession}
              onAbandon={abandonSession}
              onStart={beginStudySession}
            />
          ) : isTranslatorPage ? (
            <TranslatorPage
              input={translatorInput}
              sourceLanguage={settings.sourceLanguage}
              targetLanguage={settings.targetLanguage}
              translation={translation}
              loading={translationLoading}
              error={translationError}
              knownWord={translatedWord}
              onInputChange={setTranslatorInput}
              onSourceChange={(value) => updateSettings({ sourceLanguage: value })}
              onTargetChange={(value) => updateSettings({ targetLanguage: value })}
              onSwapLanguages={() => updateSettings({
                sourceLanguage: settings.targetLanguage,
                targetLanguage: settings.sourceLanguage,
              })}
              onSaveWord={saveTranslatedWord}
              ttsSettings={settings}
            />
          ) : (
            <SettingsPage
              activeSection={settingsSection}
              settings={settings}
              onSectionChange={setSettingsSection}
              onChange={updateSettings}
              onReset={handleResetSettings}
              onOpenImportExport={() => setPage('import-export')}
              onBackToSettings={() => setPage('settings')}
              words={words}
              importPreview={importPreview}
              restoreArchived={restoreArchived}
              importFeedback={importFeedback}
              onExport={handleExport}
              onImportFile={handleImportFile}
              onRestoreArchivedChange={setRestoreArchived}
              onImport={handleImport}
              isImportExport={page === 'import-export'}
            />
          )}
        </div>
      </main>

      <aside className="context-panel" aria-label={t('aria.wordPreview')} aria-hidden={!contextPanelOpen}>
        {contextPanelOpen && (
          <div
            className="panel-resize-handle panel-resize-handle--context"
            role="separator"
            aria-orientation="vertical"
            aria-label={t('aria.resizeContext')}
            onPointerDown={contextResize.onPointerDown}
            onPointerMove={contextResize.onPointerMove}
            onPointerUp={contextResize.onPointerUp}
            onPointerCancel={contextResize.onPointerCancel}
            onDoubleClick={resetContextWidth}
          />
        )}
        {selectedWord ? (
          <>
            <div className="context-header">
              <button
                className="icon-button brand-action"
                aria-label={t('aria.collapseContext')}
                aria-expanded={contextPanelOpen}
                onClick={() => setContextPanelOpen(false)}
              >
                ◧
              </button>
              <div className="context-header-actions">
                <CopyButton value={selectedWord.word} compact />
                <StarButton
                  favorite={selectedWord.favorite}
                  className="icon-button"
                  onToggle={() => updateWord(selectedWord.id, { favorite: !selectedWord.favorite })}
                  ariaLabel={t('aria.toggleFavorite')}
                />
                <button className="icon-button delete-button" onClick={() => updateWord(selectedWord.id, { archived: true })} aria-label={t('aria.deleteWord')}>
                  <img src={trashRedIcon} alt="" width={14} height={14} />
                </button>
              </div>
            </div>
            <div className="word-summary">
              <div className="word-title-row">
                <h2>{selectedWord.word}</h2>
                <TtsButton text={selectedWord.word} settings={settings} />
              </div>
              <div className="word-meta">
                <span>{selectedWord.pronunciation || t('pronunciationPending')}</span>
                <span>·</span>
                <span>{selectedWord.partOfSpeech}</span>
                <CefrBadge level={resolveCefrLevel(selectedWord.word, selectedWord.cefr)} />
              </div>
            </div>
            <div className="tabs" role="tablist" ref={tabsRef}>
              <span
                className={`tab-indicator${tabIndicator.visible ? ' is-visible' : ''}`}
                style={{ transform: `translateX(${tabIndicator.left}px)`, width: tabIndicator.width }}
                aria-hidden="true"
              />
              {contextTabs.map((tab) => (
                <button
                  className={contextTab === tab ? 'active' : ''}
                  key={tab}
                  ref={(node) => {
                    tabButtonRefs.current[tab] = node ?? undefined
                  }}
                  role="tab"
                  aria-selected={contextTab === tab}
                  onClick={() => selectContextTab(tab)}
                >
                  {t(`tab.${tab}` as MessageKey)}
                  {tab === 'examples' && <span> {selectedWord.examples.length}</span>}
                  {tab === 'synonyms' && <span> {selectedWord.synonyms.length}</span>}
                </button>
              ))}
            </div>
            <div className="context-body">
              <div
                key={contextTab}
                className={`context-tab-panel context-tab-panel--${tabDirection > 0 ? 'forward' : 'backward'}`}
              >
              {contextTab === 'overview' && (
              <section className="detail-section">
                <p className="section-label">{t('label.meaning')}</p>
                <p className="meaning">{displayedMeaning(selectedWord, settings.targetLanguage)}</p>
                {displayedDetailedMeaning(selectedWord, settings.targetLanguage) && (
                  <div className="detailed-meaning">
                    <p className="section-label">{t('label.detailedMeaning')}</p>
                    <p className="meaning">{displayedDetailedMeaning(selectedWord, settings.targetLanguage)}</p>
                  </div>
                )}
                {displayedOtherMeanings(selectedWord, settings.targetLanguage).length > 0 && (
                  <div className="other-meanings">
                    <p className="section-label">{t('label.otherMeanings')}</p>
                    <ul className="meaning-list">
                      {displayedOtherMeanings(selectedWord, settings.targetLanguage).map((meaning) => <li key={meaning}>{meaning}</li>)}
                    </ul>
                  </div>
                )}
                <p className="section-label">{t('label.tags')}</p>
                <div className="synonym-list">
                  {(selectedWord.tags ?? []).map((tag) => (
                    <span key={tag}>
                      {tag}
                      <button className="tag-remove" onClick={() => updateWord(selectedWord.id, { tags: (selectedWord.tags ?? []).filter((currentTag) => currentTag !== tag) })}>×</button>
                    </span>
                  ))}
                  {!(selectedWord.tags ?? []).length && <span className="muted-copy">{t('noTags')}</span>}
                </div>
                <div className="tag-input">
                  <input
                    value={tagInput}
                    onChange={(event) => setTagInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      const tag = tagInput.trim()
                      if (!tag || (selectedWord.tags ?? []).includes(tag)) return
                      updateWord(selectedWord.id, { tags: [...(selectedWord.tags ?? []), tag] })
                      setTagInput('')
                    }}
                    placeholder={t('detail.addTag')}
                  />
                  <button className="secondary-button" onClick={() => {
                    const tag = tagInput.trim()
                    if (!tag || (selectedWord.tags ?? []).includes(tag)) return
                    updateWord(selectedWord.id, { tags: [...(selectedWord.tags ?? []), tag] })
                    setTagInput('')
                  }}>{t('detail.add')}</button>
                </div>
              </section>
              )}
              {contextTab === 'examples' && (
              <section className="detail-section">
                <p className="section-label">{t('label.examples')}</p>
                {selectedWord.examples.length > 0 ? (
                  <ul className="example-list">
                    {selectedWord.examples.map((example) => (
                      <li key={example}>
                        <span>{highlightExample(example, selectedWord.word)}</span>
                        <TtsButton text={example} settings={settings} compact />
                        <CopyButton value={example} compact />
                      </li>
                    ))}
                  </ul>
                ) : needsDictionaryEnrichment(selectedWord) ? (
                  <p className="muted-copy">{t('intel.loading')}</p>
                ) : <p className="muted-copy">{t('noExamples')}</p>}
              </section>
              )}
              {contextTab === 'synonyms' && (
              <section className="detail-section">
                <p className="section-label">{t('label.synonyms')}</p>
                {selectedWord.synonyms.length > 0 || !needsDictionaryEnrichment(selectedWord) ? (
                  <>
                    <div className="synonym-list">
                      {selectedWord.synonyms.length > 0 ? selectedWord.synonyms.map((synonym) => (
                        <button className={`synonym-button ${previewedSynonym === synonym ? 'selected' : ''}`} key={synonym} onClick={() => setPreviewedSynonym(synonym)}>
                          {synonym}
                        </button>
                      )) : <span className="muted-copy">{t('noSynonyms')}</span>}
                    </div>
                    {previewedSynonym && (
                      <div className="synonym-preview">
                        <div>
                          <strong>{previewedSynonym}</strong>
                          <span>{t('relatedTo', { word: selectedWord.word })}</span>
                        </div>
                        <button className="text-link" onClick={() => saveSynonym(previewedSynonym)}>{t('saveToLibrary')}</button>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted-copy">{t('intel.loading')}</p>
                )}
              </section>
              )}
              {contextTab === 'notes' && (
              <section className="detail-section note-section">
                <p className="section-label">{t('label.notes')}</p>
                {isEditingNote ? (
                  <div className="note-editor">
                    <textarea
                      value={selectedWord.note}
                      onChange={(event) => updateWord(selectedWord.id, { note: event.target.value })}
                      placeholder={t('notePlaceholder')}
                      aria-label={t('noteFor', { word: selectedWord.word })}
                      autoFocus
                    />
                    <div className="note-actions">
                      <button className="secondary-button" onClick={() => setIsEditingNote(false)}>{t('done')}</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="note-copy">{selectedWord.note || t('noNotes')}</p>
                    <div className="note-actions">
                      <button className="text-link" onClick={() => setIsEditingNote(true)}>
                        {selectedWord.note ? t('editNote') : t('addNote')}
                      </button>
                      {selectedWord.note && (
                        <button className="text-link delete-link" onClick={() => updateWord(selectedWord.id, { note: '' })}>
                          {t('delete')}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </section>
              )}
              {contextTab === 'history' && (
              <section className="detail-section">
                <p className="section-label">{t('tab.history')}</p>
                <p className="note-copy">{t('addedOn', { date: formatDate(selectedWord.addedAt, localeTag(settings.siteLanguage)) })}</p>
                <p className="note-copy">{t('history.sourceLabel')}: {selectedWord.source || t('history.noSource')}</p>
                {selectedScore ? (
                  <>
                    <p className="note-copy">{t('history.attempts', { count: selectedScore.attempts })}</p>
                    {selectedScore.lastAnsweredAt && <p className="note-copy">{t('history.lastStudied', { date: formatDate(selectedScore.lastAnsweredAt, localeTag(settings.siteLanguage)) })}</p>}
                    {selectedScore.nextReviewAt && <p className="note-copy">{t('history.nextReview', { date: formatDate(selectedScore.nextReviewAt, localeTag(settings.siteLanguage)) })}</p>}
                  </>
                ) : <p className="muted-copy">{t('history.noActivity')}</p>}
                {selectedSessions.length > 0 && (
                  <>
                    <p className="section-label">{t('history.sessions')}</p>
                    <ul className="meaning-list">
                      {selectedSessions.slice(0, 6).map((session) => (
                        <li key={session.id}>{session.title} · {formatDate(session.updatedAt, localeTag(settings.siteLanguage))}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
              )}
              </div>
            </div>
            <div className="context-footer">
              {isInboxPage && (selectedWord.inboxStatus === 'new' || selectedWord.inboxStatus === 'later') && (
                <div className="inbox-decision-bar">
                  <button className="inbox-action queue" onClick={() => decideInboxWord([selectedWord.id], 'queued')}>☷ {t('inbox.addQueue')}</button>
                  <button className="inbox-action later" onClick={() => decideInboxWord([selectedWord.id], 'later')}>◷ {t('inbox.later')}</button>
                  <button className="inbox-action dismiss" onClick={() => decideInboxWord([selectedWord.id], 'dismissed')}>⊘ {t('inbox.dismiss')}</button>
                </div>
              )}
              <div className="context-footer-meta">
                <span>
                  {t('addedOn', { date: formatDate(selectedWord.addedAt, localeTag(settings.siteLanguage)) })}
                  {selectedWord.source && <span className="source-inline"><SourceLogo source={selectedWord.source} /> {selectedWord.source}</span>}
                </span>
                <button className="text-link" onClick={() => setPage('detail')}>{t('moreInfo')}</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="context-header">
              <button
                className="icon-button brand-action"
                aria-label={t('aria.collapseContext')}
                aria-expanded={contextPanelOpen}
                onClick={() => setContextPanelOpen(false)}
              >
                ◧
              </button>
            </div>
            <div className="context-empty">
              <span>◌</span>
              <p>{t('selectWordPreview')}</p>
            </div>
          </>
        )}
      </aside>

    </div>
    </I18nProvider>
  )
}

type SettingsPageProps = {
  activeSection: string
  settings: UserSettings
  words: WordRecord[]
  importPreview: ImportPreview | null
  restoreArchived: boolean
  importFeedback: string
  isImportExport: boolean
  onSectionChange: (section: string) => void
  onChange: (update: Partial<UserSettings>) => void
  onReset: () => void
  onOpenImportExport: () => void
  onBackToSettings: () => void
  onExport: (format: 'json' | 'csv') => void
  onImportFile: (event: ChangeEvent<HTMLInputElement>) => void
  onRestoreArchivedChange: (restore: boolean) => void
  onImport: () => void
}

function SettingsPage({
  activeSection,
  settings,
  words,
  importPreview,
  restoreArchived,
  importFeedback,
  isImportExport,
  onSectionChange,
  onChange,
  onReset,
  onOpenImportExport,
  onBackToSettings,
  onExport,
  onImportFile,
  onRestoreArchivedChange,
  onImport,
}: SettingsPageProps) {
  const t = useI18n()
  const settingsNavRef = useRef<HTMLElement>(null)
  const [settingsNavPill, setSettingsNavPill] = useState({ top: 0, height: 0, visible: false, active: false })

  const syncSettingsNavPill = useCallback((item: HTMLElement, active: boolean) => {
    const nav = settingsNavRef.current
    if (!nav) return
    const navRect = nav.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    setSettingsNavPill({
      top: itemRect.top - navRect.top,
      height: itemRect.height,
      visible: true,
      active,
    })
  }, [])

  const showSettingsNavPill = (item: HTMLElement) => {
    syncSettingsNavPill(item, item.classList.contains('active'))
  }

  const resetSettingsNavPill = useCallback(() => {
    const nav = settingsNavRef.current
    const activeButton = nav?.querySelector<HTMLButtonElement>('.settings-nav-item.active')
    if (activeButton) {
      syncSettingsNavPill(activeButton, true)
    } else {
      setSettingsNavPill((current) => ({ ...current, visible: false }))
    }
  }, [syncSettingsNavPill])

  useLayoutEffect(() => {
    resetSettingsNavPill()
  }, [activeSection, resetSettingsNavPill])

  useEffect(() => {
    const handleResize = () => resetSettingsNavPill()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [resetSettingsNavPill])

  const sections = [
    { id: 'General', label: t('settings.general') },
    { id: 'Appearance', label: t('settings.appearance') },
    { id: 'Pronunciation', label: t('settings.pronunciation') },
    { id: 'Data & Storage', label: t('settings.data') },
  ] as const
  const [openSettingsMenuId, setOpenSettingsMenuId] = useState<string | null>(null)

  const siteLanguageMenuOptions = useMemo<FilterMenuOption[]>(() =>
    siteLanguageOptions.map((language) => ({ value: language, label: t(languageLabelKey(language)) })),
  [t])

  const languageMenuOptions = useMemo<FilterMenuOption[]>(() =>
    languageOptions.map((language) => ({ value: language, label: t(languageLabelKey(language)) })),
  [t])

  const themeMenuOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'dark', label: t('theme.dark') },
    { value: 'light', label: t('theme.light') },
    { value: 'system', label: t('theme.system') },
  ], [t])

  const ttsAccentMenuOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'US', label: t('accent.us') },
    { value: 'UK', label: t('accent.uk') },
  ], [t])

  const playbackSpeedMenuOptions = useMemo<FilterMenuOption[]>(() =>
    playbackSpeedOptions.map((speed) => ({ value: String(speed), label: `${speed}×` })),
  [])

  const pronunciationVolumeMenuOptions = useMemo<FilterMenuOption[]>(() =>
    pronunciationVolumeOptions.map((volume) => ({
      value: String(volume),
      label: `${Math.round(volume * 100)}%`,
    })),
  [])

  if (isImportExport) {
    const previewCounts = {
      new: importPreview?.items.filter((item) => item.status === 'new').length ?? 0,
      existing: importPreview?.items.filter((item) => item.status === 'existing').length ?? 0,
      archived: importPreview?.items.filter((item) => item.status === 'archived').length ?? 0,
      invalid: importPreview?.items.filter((item) => item.status === 'invalid').length ?? 0,
    }

    return (
      <section className="settings-page">
        <div className="page-heading settings-heading">
          <div>
            <p className="eyebrow">{t('import.eyebrow')}</p>
            <h1>{t('import.title')}</h1>
            <p className="settings-description">{t('import.subtitle')}</p>
          </div>
        </div>
        <div className="import-export-grid">
          <section className="settings-card">
            <div className="settings-card-heading">
              <div>
                <h2>{t('import.exportTitle')}</h2>
                <p>{t('import.exportBody', { count: words.length })}</p>
              </div>
            </div>
            <div className="export-actions">
              <button className="add-button" onClick={() => onExport('json')}>⇩ {t('import.exportJson')}</button>
              <button className="secondary-button" onClick={() => onExport('csv')}>⇩ {t('import.exportCsv')}</button>
            </div>
          </section>
          <section className="settings-card">
            <div className="settings-card-heading">
              <div>
                <h2>{t('import.importTitle')}</h2>
                <p>{t('import.importBody')}</p>
              </div>
            </div>
            <label className="file-picker">
              <span className="file-picker-icon">⇧</span>
              <strong>{t('import.chooseFile')}</strong>
              <span>{t('import.chooseHint')}</span>
              <input type="file" accept=".json,application/json" onChange={onImportFile} />
            </label>
            {importPreview?.error && <p className="import-error">{importPreview.error}</p>}
            {importPreview && !importPreview.error && (
              <div className="import-preview">
                <div className="preview-summary">
                  <PreviewCount label={t('import.new')} value={previewCounts.new} variant="new" />
                  <PreviewCount label={t('import.existing')} value={previewCounts.existing} variant="existing" />
                  <PreviewCount label={t('import.archived')} value={previewCounts.archived} variant="archived" />
                  <PreviewCount label={t('import.invalid')} value={previewCounts.invalid} variant="invalid" />
                </div>
                <label className="restore-option">
                  <input type="checkbox" checked={restoreArchived} onChange={(event) => onRestoreArchivedChange(event.target.checked)} />
                  {t('import.restore')}
                </label>
                <div className="preview-list">
                  {importPreview.items.map((item, index) => (
                    <div className="preview-row" key={`${item.label}-${index}`}>
                      <span className={`preview-status ${item.status}`}>{item.status === 'archived' ? t('status.archived') : item.status === 'new' ? t('import.new') : item.status === 'existing' ? t('import.existing') : t('import.invalid')}</span>
                      <strong>{item.label}</strong>
                      <span>{item.reason || t('import.ready')}</span>
                    </div>
                  ))}
                </div>
                <button className="add-button import-button" onClick={onImport} disabled={!previewCounts.new && !previewCounts.archived}>
                  {t('import.submit')}
                </button>
              </div>
            )}
            {importFeedback && <p className="import-success">{importFeedback}</p>}
          </section>
        </div>
        <button className="secondary-button back-settings-button" onClick={onBackToSettings}>← {t('import.back')}</button>
      </section>
    )
  }

  return (
    <section className="settings-page">
      <div className="page-heading settings-heading">
        <div>
          <p className="eyebrow">{t('settings.eyebrow')}</p>
          <h1>{t('settings.title')}</h1>
          <p className="settings-description">{t('settings.subtitle')}</p>
        </div>
      </div>
      <div className="settings-layout">
        <nav
          ref={settingsNavRef}
          className="settings-nav"
          aria-label={t('settings.ariaSections')}
          onMouseLeave={resetSettingsNavPill}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) resetSettingsNavPill()
          }}
        >
          <div
            className={`settings-nav-pill${settingsNavPill.visible ? ' is-visible' : ''}${settingsNavPill.active ? ' is-active' : ''}`}
            style={{ transform: `translateY(${settingsNavPill.top}px)`, height: settingsNavPill.height }}
            aria-hidden="true"
          />
          {sections.map((section) => (
            <button
              className={`settings-nav-item${activeSection === section.id ? ' active' : ''}`}
              key={section.id}
              onMouseEnter={(event) => showSettingsNavPill(event.currentTarget)}
              onFocus={(event) => showSettingsNavPill(event.currentTarget)}
              onClick={() => onSectionChange(section.id)}
            >
              <span className="settings-nav-icon" aria-hidden="true">{section.id === 'General' ? '⚙' : section.id === 'Appearance' ? '◐' : section.id === 'Pronunciation' ? '◖' : '▣'}</span>
              {section.label}
            </button>
          ))}
        </nav>
        <div className="settings-content">
          {activeSection === 'General' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('settings.general')}</h2>
                  <p>{t('settings.generalBlurb')}</p>
                </div>
                <span className="save-indicator">{t('settings.saved')}</span>
              </div>
              <SettingRow label={t('settings.siteLanguage')} description={t('settings.siteLanguageHint')}>
                <FilterMenu
                  menuId="settings-site-language"
                  variant="settings"
                  label={t('settings.siteLanguage')}
                  value={settings.siteLanguage}
                  defaultValue={settings.siteLanguage}
                  options={siteLanguageMenuOptions}
                  onChange={(value) => onChange({ siteLanguage: value as SiteLanguage })}
                  ariaLabel={t('settings.siteLanguage')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
              <SettingRow label={t('settings.sourceLanguage')} description={t('settings.sourceLanguageHint')}>
                <FilterMenu
                  menuId="settings-source-language"
                  variant="settings"
                  label={t('settings.sourceLanguage')}
                  value={settings.sourceLanguage}
                  defaultValue={settings.sourceLanguage}
                  options={languageMenuOptions}
                  onChange={(value) => onChange({ sourceLanguage: value })}
                  ariaLabel={t('settings.sourceLanguage')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
              <SettingRow label={t('settings.targetLanguage')} description={t('settings.targetLanguageHint')}>
                <FilterMenu
                  menuId="settings-target-language"
                  variant="settings"
                  label={t('settings.targetLanguage')}
                  value={settings.targetLanguage}
                  defaultValue={settings.targetLanguage}
                  options={languageMenuOptions}
                  onChange={(value) => onChange({ targetLanguage: value })}
                  ariaLabel={t('settings.targetLanguage')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
            </section>
          )}

          {activeSection === 'Appearance' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('settings.appearance')}</h2>
                  <p>{t('settings.appearanceBlurb')}</p>
                </div>
                <span className="save-indicator">{t('settings.saved')}</span>
              </div>
              <SettingRow label={t('settings.theme')} description={t('settings.themeHint')}>
                <FilterMenu
                  menuId="settings-theme"
                  variant="settings"
                  label={t('settings.theme')}
                  value={settings.theme}
                  defaultValue={settings.theme}
                  options={themeMenuOptions}
                  onChange={(value) => onChange({ theme: value as UserSettings['theme'] })}
                  ariaLabel={t('settings.theme')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
            </section>
          )}

          {activeSection === 'Pronunciation' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('settings.pronunciation')}</h2>
                  <p>{t('settings.pronunciationBlurb')}</p>
                </div>
                <span className="save-indicator">{t('settings.saved')}</span>
              </div>
              <SettingRow label={t('settings.ttsAccent')} description={t('settings.ttsAccentHint')}>
                <FilterMenu
                  menuId="settings-tts-accent"
                  variant="settings"
                  label={t('settings.ttsAccent')}
                  value={settings.ttsAccent}
                  defaultValue={settings.ttsAccent}
                  options={ttsAccentMenuOptions}
                  onChange={(value) => onChange({ ttsAccent: value as UserSettings['ttsAccent'] })}
                  ariaLabel={t('settings.ttsAccent')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
              <SettingRow label={t('settings.playback')} description={t('settings.playbackHint')}>
                <FilterMenu
                  menuId="settings-playback-speed"
                  variant="settings"
                  label={t('settings.playback')}
                  value={String(settings.playbackSpeed)}
                  defaultValue={String(settings.playbackSpeed)}
                  options={playbackSpeedMenuOptions}
                  onChange={(value) => onChange({ playbackSpeed: Number(value) })}
                  ariaLabel={t('settings.playback')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
              <SettingRow label={t('settings.volume')} description={t('settings.volumeHint')}>
                <FilterMenu
                  menuId="settings-pronunciation-volume"
                  variant="settings"
                  label={t('settings.volume')}
                  value={String(settings.pronunciationVolume)}
                  defaultValue={String(settings.pronunciationVolume)}
                  options={pronunciationVolumeMenuOptions}
                  onChange={(value) => onChange({ pronunciationVolume: Number(value) })}
                  ariaLabel={t('settings.volume')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
            </section>
          )}

          {activeSection === 'Data & Storage' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('settings.data')}</h2>
                  <p>{t('settings.dataBlurb')}</p>
                </div>
                <span className="save-indicator">{t('settings.saved')}</span>
              </div>
              <SettingRow label={t('settings.importExport')} description={t('settings.importExportHint')}>
                <button className="secondary-button" onClick={onOpenImportExport}>{t('settings.openArea')}</button>
              </SettingRow>
              <div className="danger-row">
                <div>
                  <strong>{t('settings.reset')}</strong>
                  <p>{t('settings.resetHint')}</p>
                </div>
                <button className="danger-button" onClick={onReset}>{t('settings.resetButton')}</button>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  )
}

type StudyPageProps = {
  session?: StudySession
  resumeSessions: StudySession[]
  hubVisible: boolean
  words: WordRecord[]
  sourcePoolWords: WordRecord[]
  queuedCount: number
  availableCount: number
  availableTags: string[]
  selectedTag: string
  selectedMode: StudyMode
  selectedSize: number
  selectedPool: PresetPool
  startError: string
  presets: StudyPreset[]
  ttsSettings: UserSettings
  onStart: (mode?: StudyMode, size?: number) => void
  onModeChange: (mode: StudyMode) => void
  onSizeChange: (size: number) => void
  onPoolChange: (pool: PresetPool) => void
  onTagChange: (tag: string) => void
  onCreatePreset: () => void
  onRenamePreset: (preset: StudyPreset) => void
  onDuplicatePreset: (preset: StudyPreset) => void
  onDeletePreset: (id: string) => void
  onStartPreset: (preset: StudyPreset) => void
  onAnswer: (correct: boolean, exercise?: ExerciseType) => void
  onAnswerMatchRound: (correct?: boolean) => void
  onAbandon: () => void
  onBackToHub: () => void
  onContinueResume: (sessionId: string) => void
  onAbandonResume: (sessionId: string) => void
  onOpenSessions: () => void
}

type TranslatorPageProps = {
  input: string
  sourceLanguage: string
  targetLanguage: string
  translation: string
  loading: boolean
  error: string
  knownWord?: WordRecord
  ttsSettings: UserSettings
  onInputChange: (value: string) => void
  onSourceChange: (value: string) => void
  onTargetChange: (value: string) => void
  onSwapLanguages: () => void
  onSaveWord: () => void
}

function TranslatorPage({
  input,
  sourceLanguage,
  targetLanguage,
  translation,
  loading,
  error,
  knownWord,
  ttsSettings,
  onInputChange,
  onSourceChange,
  onTargetChange,
  onSwapLanguages,
  onSaveWord,
}: TranslatorPageProps) {
  const t = useI18n()
  const canSaveWord = !knownWord
    && input.trim().split(/\s+/).filter(Boolean).length === 1
    && Boolean(translation)
    && !loading

  return (
    <section className="translator-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('translator.eyebrow')}</p>
          <h1>{t('translator.title')}</h1>
          <p className="settings-description">{t('translator.subtitle')}</p>
        </div>
      </div>
      <div className="translator-language-bar">
        <select value={sourceLanguage} onChange={(event) => onSourceChange(event.target.value)} aria-label={t('aria.sourceLanguage')}>
          {languageOptions.map((language) => <option value={language} key={language}>{t(languageLabelKey(language))}</option>)}
        </select>
        <button className="swap-languages" onClick={onSwapLanguages} aria-label={t('aria.swapLanguages')}>⇄</button>
        <select value={targetLanguage} onChange={(event) => onTargetChange(event.target.value)} aria-label={t('aria.targetLanguage')}>
          {languageOptions.map((language) => <option value={language} key={language}>{t(languageLabelKey(language))}</option>)}
        </select>
      </div>
      <div className="translator-grid">
        <article className="translator-card">
          <div className="translator-card-header">
            <span>{t(languageLabelKey(sourceLanguage))}</span>
            {input && (
              <div className="translator-card-actions">
                {canSaveWord && (
                  <button
                    type="button"
                    className="copy-icon-button translator-save-icon-button"
                    onClick={onSaveWord}
                    aria-label={t('translator.saveWord')}
                    title={t('translator.saveHint')}
                  >
                    <img src={addIcon} alt="" width={15} height={15} className="copy-asset-icon translator-add-icon" />
                  </button>
                )}
                <TtsButton text={input} settings={ttsSettings} language={sourceLanguage} compact />
                <CopyButton value={input} compact />
              </div>
            )}
          </div>
          <textarea value={input} onChange={(event) => onInputChange(event.target.value)} placeholder={t('translator.placeholder')} aria-label={t('translator.ariaInput')} />
          <span className="character-count">{t('translator.characters', { count: input.length })}</span>
        </article>
        <article className="translator-card translation-card">
          <div className="translator-card-header">
            <span>{t(languageLabelKey(targetLanguage))}</span>
            {translation && (
              <div className="translator-card-actions">
                <TtsButton text={translation} settings={ttsSettings} language={targetLanguage} compact />
                <CopyButton value={translation} compact />
              </div>
            )}
          </div>
          <div className="translation-result" aria-live="polite">
            {loading ? <span className="translation-placeholder">{t('translator.translating')}</span> : translation || <span className="translation-placeholder">{error || t('translator.placeholderResult')}</span>}
          </div>
          {knownWord && (
            <div className="translator-intelligence">
              <div>
                <span className="section-label">{t('translator.intelligence')}</span>
                <strong>{knownWord.word}</strong>
                <span>{knownWord.partOfSpeech} · {knownWord.pronunciation || t('pronunciationPending')}</span>
              </div>
              <button className="secondary-button" onClick={onSaveWord}>{t('saveToLibrary')}</button>
            </div>
          )}
        </article>
      </div>
      {error && <p className="translator-error">{error} {t('translator.overrideHint')}</p>}
    </section>
  )
}

type WordDetailPageProps = {
  word?: WordRecord
  settings: UserSettings
  onBack: () => void
  onUpdate: (update: Partial<WordRecord>) => void
}

type ExplorerPageProps = {
  query: string
  entry?: ExplorerEntry
  savedWord?: WordRecord
  savedWords: WordRecord[]
  entries: ExplorerEntry[]
  settings: UserSettings
  onQueryChange: (query: string) => void
  onSelectWord: (word: string) => void
  onSave: (entry: ExplorerEntry) => void
}

type ExplorerSavedFilter = 'all' | 'saved' | 'unsaved'
type ExplorerSort = 'az' | 'za' | 'mix'
type ExplorerCefrFilter = 'all' | CefrLevel

function shuffleCatalogWords(words: string[], seed: number) {
  const result = [...words]
  let state = seed || 1
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(next() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function shuffleCatalogWords(words: string[], seed: number) {
  const result = [...words]
  let state = seed || 1
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(next() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

function ExplorerPage({ query, entry, savedWord, savedWords, entries, settings, onQueryChange, onSelectWord, onSave }: ExplorerPageProps) {
  const t = useI18n()
  const [localizedMeaning, setLocalizedMeaning] = useState(entry?.meaning ?? '')
  const [lookupEntry, setLookupEntry] = useState<ExplorerEntry | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const [catalog, setCatalog] = useState<string[]>(() => getExplorerFeed()?.words ?? [])
  const [catalogSaved, setCatalogSaved] = useState<ExplorerSavedFilter>('all')
  const [catalogSort, setCatalogSort] = useState<ExplorerSort>('mix')
  const [catalogCefr, setCatalogCefr] = useState<ExplorerCefrFilter>('all')
  const [mixSeed, setMixSeed] = useState(1)
  const [catalogMenuId, setCatalogMenuId] = useState<string | null>(null)
  const [catalogMeanings, setCatalogMeanings] = useState<Record<string, string>>(() => getExplorerFeed()?.meanings ?? {})
  const [catalogRefreshing, setCatalogRefreshing] = useState(false)
  const [catalogTotal, setCatalogTotal] = useState(getCatalogSize())
  const savedKeys = useMemo(
    () => new Set(savedWords.map((word) => word.word.toLocaleLowerCase())),
    [savedWords],
  )
  const savedWordByKey = useMemo(
    () => new Map(savedWords.map((word) => [word.word.toLocaleLowerCase(), word])),
    [savedWords],
  )
  const featuredByKey = useMemo(
    () => new Map(entries.map((item) => [item.word.toLocaleLowerCase(), item])),
    [entries],
  )
  const normalizedQuery = query.trim().toLocaleLowerCase()

  const resolveCatalogMeaning = useCallback((word: string) => {
    const key = word.toLocaleLowerCase()
    const saved = savedWordByKey.get(key)
    if (saved) return displayedMeaning(saved, settings.targetLanguage)
    const featured = featuredByKey.get(key)
    if (featured) return featured.meaning
    const packaged = getCatalogEntry(word)?.meaning
    if (packaged) return packaged
    return catalogMeanings[key] || ''
  }, [catalogMeanings, featuredByKey, savedWordByKey, settings.targetLanguage])

  const filteredCatalog = useMemo(() => {
    const filtered = catalog.filter((word) => {
      const key = word.toLocaleLowerCase()
      const isSaved = savedKeys.has(key)
      const matchesSaved = catalogSaved === 'all' || (catalogSaved === 'saved' ? isSaved : !isSaved)
      if (!matchesSaved) return false
      if (catalogCefr !== 'all' && resolveCefrLevel(word) !== catalogCefr) return false
      return true
    })

    if (catalogSort === 'mix') return shuffleCatalogWords(filtered, mixSeed)
    if (catalogSort === 'za') return [...filtered].sort((left, right) => right.localeCompare(left))
    return [...filtered].sort((left, right) => left.localeCompare(right))
  }, [catalog, catalogCefr, catalogSaved, catalogSort, mixSeed, savedKeys])

  const visibleCatalog = filteredCatalog
  const hasCatalogFilters = catalogSaved !== 'all' || catalogSort !== 'mix' || catalogCefr !== 'all'
  const featuredSuggestions = useMemo(() => {
    if (!normalizedQuery) return entries
    return entries.filter((candidate) => candidate.word.toLocaleLowerCase().includes(normalizedQuery))
  }, [entries, normalizedQuery])

  const savedOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'all', label: t('filter.all') },
    { value: 'saved', label: t('explorer.inLibrary') },
    { value: 'unsaved', label: t('explorer.notInLibrary') },
  ], [t])

  const sortOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'az', label: t('explorer.sortAz') },
    { value: 'za', label: t('explorer.sortZa') },
    { value: 'mix', label: t('explorer.sortMix') },
  ], [t])

  const cefrOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'all', label: t('filter.all') },
    { value: 'A1', label: 'A1' },
    { value: 'A2', label: 'A2' },
    { value: 'B1', label: 'B1' },
    { value: 'B2', label: 'B2' },
    { value: 'C1', label: 'C1' },
    { value: 'C2', label: 'C2' },
  ], [t])

  useEffect(() => {
    if (catalogSort !== 'mix') return
    setMixSeed((seed) => seed + 1)
  }, [catalogSort, catalogSaved, catalogCefr])

  useEffect(() => {
    let cancelled = false
    setCatalogTotal(getCatalogSize())
    const existing = getExplorerFeed()
    if (existing && existing.targetLanguage === settings.targetLanguage) {
      setCatalog(existing.words)
      setCatalogMeanings((current) => ({ ...existing.meanings, ...current }))
      setCatalogTotal(getCatalogSize() || existing.words.length)
    }

    void ensureExplorerFeed({ targetLanguage: settings.targetLanguage })
      .then((feed) => {
        if (cancelled) return
        startTransition(() => {
          setCatalog(feed.words)
          setCatalogMeanings((current) => ({ ...feed.meanings, ...current }))
          setCatalogTotal(getCatalogSize() || feed.words.length)
        })
      })
      .catch(() => {
        if (cancelled) return
        void loadWordCatalog()
          .then((words) => {
            if (!cancelled) startTransition(() => setCatalog(words.slice(0, 53)))
          })
          .catch(() => {
            if (!cancelled) setCatalog([])
          })
      })

    return () => {
      cancelled = true
    }
  }, [settings.targetLanguage])

  async function refreshCatalog() {
    setCatalogRefreshing(true)
    try {
      const feed = await ensureExplorerFeed({
        targetLanguage: settings.targetLanguage,
        refresh: true,
      })
      setCatalog(feed.words)
      setCatalogMeanings((current) => ({ ...feed.meanings, ...current }))
      setCatalogTotal(getCatalogSize() || feed.words.length)
      setMixSeed((seed) => seed + 1)
    } finally {
      setCatalogRefreshing(false)
    }
  }

  const meaningRequestKeys = useRef(new Set<string>())

  useEffect(() => {
    meaningRequestKeys.current.clear()
  }, [settings.targetLanguage])

  useEffect(() => {
    const controller = new AbortController()
    const pending = visibleCatalog.filter((word) => {
      const key = word.toLocaleLowerCase()
      if (savedWordByKey.has(key) || featuredByKey.has(key)) return false
      if (catalogMeanings[key] || getCatalogEntry(word)?.meaning) return false
      if (meaningRequestKeys.current.has(key)) return false
      return true
    })

    if (!pending.length) return () => controller.abort()

    for (const word of pending) {
      meaningRequestKeys.current.add(word.toLocaleLowerCase())
    }

    void (async () => {
      const batchSize = 6
      const nextMeanings: Record<string, string> = {}
      for (let index = 0; index < pending.length; index += batchSize) {
        if (controller.signal.aborted) return
        const batch = pending.slice(index, index + batchSize)
        await Promise.all(batch.map(async (word) => {
          const key = word.toLocaleLowerCase()
          try {
            const meaning = settings.targetLanguage === 'English'
              ? word
              : await translateText({
                text: word,
                sourceLanguage: 'English',
                targetLanguage: settings.targetLanguage,
                signal: controller.signal,
              })
            if (controller.signal.aborted) return
            nextMeanings[key] = meaning
          } catch {
            if (!controller.signal.aborted) nextMeanings[key] = word
          }
        }))
      }

      if (controller.signal.aborted || !Object.keys(nextMeanings).length) return
      setCatalogMeanings((current) => ({ ...current, ...nextMeanings }))
    })()

    return () => controller.abort()
  }, [featuredByKey, savedWordByKey, settings.targetLanguage, visibleCatalog])

  function saveCatalogWord(word: string) {
    const meaning = resolveCatalogMeaning(word) || word
    onSave({
      word,
      pronunciation: featuredByKey.get(word.toLocaleLowerCase())?.pronunciation ?? '',
      partOfSpeech: featuredByKey.get(word.toLocaleLowerCase())?.partOfSpeech ?? 'word',
      meaning,
      examples: featuredByKey.get(word.toLocaleLowerCase())?.examples ?? [],
      synonyms: featuredByKey.get(word.toLocaleLowerCase())?.synonyms ?? [],
    })
  }

  useEffect(() => {
    if (!entry) {
      setLocalizedMeaning('')
      return
    }

    if (settings.targetLanguage === 'English') {
      setLocalizedMeaning(entry.meaning)
      return
    }

    const controller = new AbortController()
    setLocalizedMeaning(entry.meaning)
    void translateText({
      text: entry.meaning,
      sourceLanguage: 'English',
      targetLanguage: settings.targetLanguage,
      signal: controller.signal,
    }).then(setLocalizedMeaning).catch(() => {
      if (!controller.signal.aborted) setLocalizedMeaning(entry.meaning)
    })

    return () => controller.abort()
  }, [entry, settings.targetLanguage])

  useEffect(() => {
    if (entry || !normalizedQuery || normalizedQuery.split(/\s+/).length > 1) {
      setLookupEntry(null)
      setLookupError('')
      setLookupLoading(false)
      return
    }

    if (entries.some((candidate) => candidate.word.toLocaleLowerCase() === normalizedQuery)) {
      setLookupEntry(null)
      setLookupError('')
      setLookupLoading(false)
      return
    }

    const controller = new AbortController()
    setLookupLoading(true)
    setLookupError('')

    void (async () => {
      try {
        const intel = await fetchWordIntelligence(normalizedQuery, controller.signal)
        if (controller.signal.aborted) return

        if (!intel) {
          setLookupEntry(null)
          setLookupError(t('explorer.notFound'))
          return
        }

        let meaning = intel.detailedMeaning || normalizedQuery
        if (settings.targetLanguage !== 'English') {
          meaning = await translateText({
            text: meaning,
            sourceLanguage: 'English',
            targetLanguage: settings.targetLanguage,
            signal: controller.signal,
          })
        }

        if (controller.signal.aborted) return

        setLookupEntry({
          word: normalizedQuery,
          pronunciation: intel.pronunciation,
          partOfSpeech: intel.partOfSpeech || 'word',
          meaning,
          examples: intel.examples,
          synonyms: intel.synonyms,
        })
        setLookupError('')
      } catch {
        if (!controller.signal.aborted) {
          setLookupEntry(null)
          setLookupError(t('explorer.notFound'))
        }
      } finally {
        if (!controller.signal.aborted) setLookupLoading(false)
      }
    })()

    return () => controller.abort()
  }, [entries, normalizedQuery, entry, settings.targetLanguage, t])

  const activeEntry = entry ?? lookupEntry

  return (
    <section className="explorer-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('explorer.eyebrow')}</p>
          <h1>{t('explorer.title')}</h1>
          <p className="settings-description">{t('explorer.subtitle')}</p>
        </div>
      </div>
      <label className="explorer-search">
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={t('explorer.search')} aria-label={t('explorer.search')} />
        {query && <button onClick={() => onQueryChange('')} aria-label={t('explorer.clear')}>×</button>}
      </label>
      {lookupLoading && !entry && normalizedQuery ? (
        <article className="explorer-result">
          <p className="meaning">{t('explorer.randomLoading')}</p>
        </article>
      ) : activeEntry ? (
        <article className="explorer-result">
          <div className="explorer-result-heading">
            <div>
              <p className="eyebrow">{t('explorer.result')}</p>
              <div className="detail-title-row">
                <h2>{activeEntry.word}</h2>
                <TtsButton text={activeEntry.word} settings={settings} />
              </div>
              <div className="word-meta"><span>{activeEntry.pronunciation || t('pronunciationPending')}</span><span>·</span><span>{activeEntry.partOfSpeech}</span><CefrBadge level={resolveCefrLevel(activeEntry.word, savedWord?.cefr)} /></div>
            </div>
            <button className={`add-button ${savedWord?.archived ? 'restore-button' : ''}`} onClick={() => onSave(activeEntry)}>
              {savedWord ? savedWord.archived ? t('explorer.restore') : t('explorer.saved') : t('saveToLibrary')}
            </button>
          </div>
          <div className="explorer-sections">
            <section><p className="section-label">{t('label.meaning')}</p><p className="meaning">{entry ? (localizedMeaning || activeEntry.meaning) : activeEntry.meaning}</p></section>
            {activeEntry.examples.length > 0 && (
              <section><p className="section-label">{t('label.examples')}</p><ul className="example-list">{activeEntry.examples.map((example) => <li key={example}><span>{example}</span><TtsButton text={example} settings={settings} compact /><CopyButton value={example} compact /></li>)}</ul></section>
            )}
            {activeEntry.synonyms.length > 0 && (
              <section><p className="section-label">{t('label.synonyms')}</p><div className="synonym-list">{activeEntry.synonyms.map((synonym) => <button className="synonym-button" key={synonym} onClick={() => onSelectWord(synonym)}>{synonym}</button>)}</div></section>
            )}
          </div>
        </article>
      ) : normalizedQuery && lookupError ? (
        <div className="explorer-empty explorer-catalog-empty">
          <h2>{t('explorer.notFound')}</h2>
          <p>{t('explorer.tryWords')}{featuredSuggestions.map((suggestion) => <button className="text-link" key={suggestion.word} onClick={() => onSelectWord(suggestion.word)}>{suggestion.word}</button>)}</p>
        </div>
      ) : null}

      <div className="explorer-catalog">
        <div className="explorer-catalog-heading">
          <p className="section-label">{t('explorer.catalog')}</p>
          <div className="explorer-catalog-heading-actions">
            <span>{t('explorer.catalogCount', { count: catalogTotal || catalog.length })}</span>
            <button
              type="button"
              className="text-link explorer-catalog-refresh"
              onClick={() => { void refreshCatalog() }}
              disabled={catalogRefreshing}
              aria-label={t('explorer.refreshAria')}
            >
              {t('explorer.refresh')}
            </button>
          </div>
        </div>
        <div className="library-controls explorer-catalog-controls">
          <div className="filter-group">
            <button className={`filter-pill ${!hasCatalogFilters ? 'selected' : ''}`} onClick={() => {
              setCatalogSaved('all')
              setCatalogSort('mix')
              setCatalogCefr('all')
            }}>◎ {t('filter.all')}</button>
            <FilterMenu
              menuId="explorer-saved"
              label={t('explorer.inLibrary')}
              value={catalogSaved}
              defaultValue="all"
              options={savedOptions}
              onChange={(value) => setCatalogSaved(value as ExplorerSavedFilter)}
              ariaLabel={t('explorer.inLibrary')}
              openMenuId={catalogMenuId}
              onOpenMenuIdChange={setCatalogMenuId}
            />
            <FilterMenu
              menuId="explorer-cefr"
              label={t('filter.cefr')}
              value={catalogCefr}
              defaultValue="all"
              options={cefrOptions}
              onChange={(value) => setCatalogCefr(value as ExplorerCefrFilter)}
              ariaLabel={t('aria.filterCefr')}
              openMenuId={catalogMenuId}
              onOpenMenuIdChange={setCatalogMenuId}
            />
            <FilterMenu
              menuId="explorer-sort"
              label={t('filter.order')}
              value={catalogSort}
              defaultValue="mix"
              options={sortOptions}
              onChange={(value) => {
                const next = value as ExplorerSort
                if (next === 'mix') setMixSeed((seed) => seed + 1)
                setCatalogSort(next)
              }}
              ariaLabel={t('aria.sortLibrary')}
              openMenuId={catalogMenuId}
              onOpenMenuIdChange={setCatalogMenuId}
            />
            {hasCatalogFilters && (
              <button className="clear-filters" onClick={() => {
                setCatalogSaved('all')
                setCatalogSort('mix')
                setCatalogCefr('all')
              }}>{t('clearAll')}</button>
            )}
          </div>
        </div>
        {visibleCatalog.length > 0 ? (
          <div className="explorer-catalog-list">
            {visibleCatalog.map((word) => {
              const isSaved = savedKeys.has(word.toLocaleLowerCase())
              const isActive = word.toLocaleLowerCase() === normalizedQuery
              const meaning = resolveCatalogMeaning(word)
              const cefrLevel = resolveCefrLevel(word)
              return (
                <div
                  className={`explorer-catalog-row ${isActive ? 'selected' : ''}`}
                  key={word}
                >
                  <button type="button" className="explorer-catalog-word" onClick={() => onSelectWord(word)} title={meaning ? `${word} — ${meaning}` : word}>
                    <strong>{word}</strong>
                    <span className="explorer-catalog-meaning">{meaning || word}</span>
                    <CefrBadge level={cefrLevel} />
                    {isSaved && <span className="explorer-catalog-saved">{t('explorer.saved')}</span>}
                  </button>
                  {!isSaved && (
                    <button type="button" className="text-link" onClick={() => saveCatalogWord(word)}>
                      {t('saveToLibrary')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="explorer-empty explorer-catalog-empty">
            <h2>{catalog.length ? t('explorer.catalogEmpty') : t('explorer.randomLoading')}</h2>
            <p>{catalog.length ? t('explorer.oneWordBody') : t('explorer.randomError')}</p>
          </div>
        )}
      </div>
    </section>
  )
}

function WordDetailPage({ word, settings, onBack, onUpdate }: WordDetailPageProps) {
  const [tagInput, setTagInput] = useState('')
  const t = useI18n()

  if (!word) {
    return (
      <div className="empty-state">
        <h2>{t('detail.none')}</h2>
        <button className="secondary-button" onClick={onBack}>{t('detail.back')}</button>
      </div>
    )
  }

  function addTag() {
    if (!word) return
    const tag = tagInput.trim()
    if (!tag || (word.tags ?? []).includes(tag)) return
    onUpdate({ tags: [...(word.tags ?? []), tag] })
    setTagInput('')
  }

  return (
    <section className="word-detail-page">
      <button className="back-link" onClick={onBack}>← {t('detail.back')}</button>
      <div className="detail-page-heading">
        <div>
          <p className="eyebrow">{t('detail.eyebrow')}</p>
          <div className="detail-title-row">
            <h1>{word.word}</h1>
            <TtsButton text={word.word} settings={settings} />
            <CopyButton value={word.word} />
          </div>
          <div className="word-meta">
            <span>{word.pronunciation || t('pronunciationPending')}</span>
            <span>·</span>
            <span>{word.partOfSpeech}</span>
            <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
            {word.source && <span className="source-inline"><SourceLogo source={word.source} /> {word.source}</span>}
          </div>
        </div>
        <div className="detail-page-actions">
          <button className={`secondary-button ${word.favorite ? 'favorite-action' : ''}`} onClick={() => onUpdate({ favorite: !word.favorite })}>
            <FavoriteIcon favorite={word.favorite} /> {word.favorite ? t('detail.favorited') : t('detail.favorite')}
          </button>
          <button className="secondary-button" onClick={() => onUpdate({ inboxStatus: 'queued' })}>☷ {word.inboxStatus === 'queued' ? t('detail.inQueue') : t('detail.addQueue')}</button>
          <button className="danger-button" onClick={() => { onUpdate({ archived: true }); onBack() }}>{t('detail.archive')}</button>
        </div>
      </div>
      <div className="detail-page-grid">
        <section className="detail-page-card detail-page-meaning">
          <p className="section-label">{t('label.meaning')}</p>
          <p className="meaning">{displayedMeaning(word, settings.targetLanguage)}</p>
          {displayedDetailedMeaning(word, settings.targetLanguage) && (
            <>
              <p className="section-label">{t('label.detailedMeaning')}</p>
              <p className="meaning">{displayedDetailedMeaning(word, settings.targetLanguage)}</p>
            </>
          )}
          {displayedOtherMeanings(word, settings.targetLanguage).length > 0 && (
            <>
              <p className="section-label">{t('label.otherMeanings')}</p>
              <ul className="meaning-list">{displayedOtherMeanings(word, settings.targetLanguage).map((meaning) => <li key={meaning}>{meaning}</li>)}</ul>
            </>
          )}
        </section>
        <section className="detail-page-card">
          <p className="section-label">{t('label.tags')}</p>
          <div className="synonym-list">
            {(word.tags ?? []).map((tag) => <span key={tag}>{tag}<button className="tag-remove" onClick={() => onUpdate({ tags: (word.tags ?? []).filter((currentTag) => currentTag !== tag) })}>×</button></span>)}
            {!(word.tags ?? []).length && <span className="muted-copy">{t('noTags')}</span>}
          </div>
          <div className="tag-input">
            <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addTag() } }} placeholder={t('detail.addTag')} />
            <button className="secondary-button" onClick={addTag}>{t('detail.add')}</button>
          </div>
        </section>
        <section className="detail-page-card detail-page-wide">
          <p className="section-label">{t('label.examples')}</p>
          <ul className="example-list">
            {word.examples.length ? word.examples.map((example) => (
              <li key={example}><span>{highlightExample(example, word.word)}</span><TtsButton text={example} settings={settings} compact /><CopyButton value={example} compact /></li>
            )) : <li className="muted-copy">{t('noExamples')}</li>}
          </ul>
        </section>
        <section className="detail-page-card">
          <p className="section-label">{t('label.synonyms')}</p>
          <div className="synonym-list">{word.synonyms.length ? word.synonyms.map((synonym) => <span key={synonym}>{synonym}</span>) : <span className="muted-copy">{t('noSynonyms')}</span>}</div>
        </section>
        <section className="detail-page-card">
          <p className="section-label">{t('label.notes')}</p>
          <textarea className="detail-note-editor" value={word.note} onChange={(event) => onUpdate({ note: event.target.value })} placeholder={t('notePlaceholder')} />
        </section>
      </div>
    </section>
  )
}

function StudyPage({
  session,
  resumeSessions,
  hubVisible,
  words,
  sourcePoolWords,
  queuedCount,
  availableCount,
  availableTags,
  selectedTag,
  selectedMode,
  selectedSize,
  selectedPool,
  startError,
  presets,
  ttsSettings,
  onStart,
  onModeChange,
  onSizeChange,
  onPoolChange,
  onTagChange,
  onCreatePreset,
  onRenamePreset,
  onDuplicatePreset,
  onDeletePreset,
  onStartPreset,
  onAnswer,
  onAnswerMatchRound,
  onAbandon,
  onBackToHub,
  onContinueResume,
  onAbandonResume,
  onOpenSessions,
}: StudyPageProps) {
  const [feedback, setFeedback] = useState<'correct' | 'minor' | 'incorrect' | null>(null)
  const [mcqSelection, setMcqSelection] = useState<{ selected: string; correct: string } | null>(null)
  const [matchSelection, setMatchSelection] = useState<MatchCard[]>([])
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([])
  const [matchLocked, setMatchLocked] = useState(false)
  const [matchShake, setMatchShake] = useState(false)
  const [answerInput, setAnswerInput] = useState('')
  const [spellingReady, setSpellingReady] = useState(false)
  const [openStudyMenuId, setOpenStudyMenuId] = useState<string | null>(null)
  const [quizOptions, setQuizOptions] = useState<string[]>([])
  const [matchRound, setMatchRound] = useState<MatchRound | null>(null)
  const [viewIndex, setViewIndex] = useState(0)
  const [writtenVerdict, setWrittenVerdict] = useState<{ correct: boolean; expected: string; waitForNext: boolean } | null>(null)
  const mcqAdvanceTimerRef = useRef<number | null>(null)
  const answerAdvanceTimerRef = useRef<number | null>(null)
  const mcqPendingCorrectRef = useRef<boolean | null>(null)
  const pendingWrittenRef = useRef<{ correct: boolean; exercise: ExerciseType } | null>(null)
  const sourcePoolWordsRef = useRef(sourcePoolWords)
  const wordsRef = useRef(words)
  sourcePoolWordsRef.current = sourcePoolWords
  wordsRef.current = words
  const t = useI18n()
  const targetLanguage = ttsSettings.targetLanguage
  const studySizeOptions = useMemo<FilterMenuOption[]>(() => (
    [5, 10, 20, 30, 50].map((count) => ({
      value: String(count),
      label: t('study.wordsN', { count }),
    }))
  ), [t])
  const studyPoolOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'all', label: t('pool.all') },
    { value: 'favorites', label: t('pool.favorites') },
    { value: 'queued', label: t('pool.queued') },
    { value: 'mistakes', label: t('pool.mistakes') },
    { value: 'tag', label: t('pool.tag') },
  ], [t])
  const studyTagOptions = useMemo<FilterMenuOption[]>(() => [
    { value: '', label: t('study.chooseTag') },
    ...availableTags.map((tag) => ({ value: tag, label: tag })),
  ], [availableTags, t])
  const currentWord = session ? words[session.currentIndex] : undefined
  const displayedWord = session ? words[viewIndex] : undefined
  const isReviewing = Boolean(session && viewIndex < session.currentIndex)
  const reviewResult = session && isReviewing ? session.results[viewIndex] : undefined
  const meaningOf = useCallback(
    (word: WordRecord) => displayedMeaning(word, targetLanguage),
    [targetLanguage],
  )
  const sourcePoolKey = sourcePoolWords.map((word) => word.id).join(',')
  const matchRoundWordIds = session?.type === 'Match Game'
    ? words.slice(session.currentIndex, session.currentIndex + 4).map((word) => word.id).join(',')
    : ''

  useEffect(() => {
    if (!currentWord || session?.type !== 'Classic Quiz') {
      setQuizOptions([])
      return
    }

    const sourceMeanings = sourcePoolWordsRef.current.map((word) => displayedMeaning(word, targetLanguage))
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    setQuizOptions(buildMcqOptions(correctMeaning, sourceMeanings))
  }, [session?.id, session?.currentIndex, session?.type, currentWord?.id, sourcePoolKey, targetLanguage])

  useEffect(() => {
    if (session?.type !== 'Match Game' || !matchRoundWordIds || !session) {
      setMatchRound(null)
      return
    }

    const roundWords = matchRoundWordIds
      .split(',')
      .map((id) => wordsRef.current.find((word) => word.id === id))
      .filter((word): word is WordRecord => Boolean(word))

    if (roundWords.length < 4) {
      setMatchRound(null)
      return
    }

    setMatchRound(generateMatchRound(roundWords.map((word) => ({
      id: word.id,
      word: word.word,
      meaning: displayedMeaning(word, targetLanguage),
    }))))
  }, [session?.id, session?.currentIndex, session?.type, matchRoundWordIds, targetLanguage])

  useEffect(() => {
    if (session) setViewIndex(session.currentIndex)
  }, [session?.id, session?.currentIndex])

  useEffect(() => {
    if (session?.type !== 'Listening' || !currentWord || isReviewing) return undefined

    void playTts(currentWord.word, ttsSettings, { language: 'English' })

    return () => {
      stopTts()
    }
  }, [session?.id, session?.currentIndex, session?.type, currentWord?.id, isReviewing, ttsSettings])

  useEffect(() => {
    setAnswerInput('')
    setSpellingReady(false)
    setMcqSelection(null)
    setMatchSelection([])
    setMatchedPairIds([])
    setMatchLocked(false)
    setMatchShake(false)
    setWrittenVerdict(null)
    pendingWrittenRef.current = null
    clearMcqAdvanceTimer()
    clearAnswerAdvanceTimer()
    mcqPendingCorrectRef.current = null
  }, [session?.id, session?.currentIndex])

  useEffect(() => {
    setFeedback(null)
  }, [session?.id])

  useEffect(() => {
    return () => {
      if (mcqAdvanceTimerRef.current !== null) {
        window.clearTimeout(mcqAdvanceTimerRef.current)
      }
      if (answerAdvanceTimerRef.current !== null) {
        window.clearTimeout(answerAdvanceTimerRef.current)
      }
    }
  }, [])

  function clearMcqAdvanceTimer() {
    if (mcqAdvanceTimerRef.current !== null) {
      window.clearTimeout(mcqAdvanceTimerRef.current)
      mcqAdvanceTimerRef.current = null
    }
  }

  function clearAnswerAdvanceTimer() {
    if (answerAdvanceTimerRef.current !== null) {
      window.clearTimeout(answerAdvanceTimerRef.current)
      answerAdvanceTimerRef.current = null
    }
  }

  function finishPendingWritten() {
    const pending = pendingWrittenRef.current
    pendingWrittenRef.current = null
    clearAnswerAdvanceTimer()
    setWrittenVerdict(null)
    setFeedback(null)
    if (pending) onAnswer(pending.correct, pending.exercise)
  }

  function queueAnswer(correct: boolean, exercise: ExerciseType, autoAdvance: boolean, expected?: string) {
    if (pendingWrittenRef.current || writtenVerdict) return
    pendingWrittenRef.current = { correct, exercise }
    if (expected) setWrittenVerdict({ correct, expected, waitForNext: !autoAdvance })
    setFeedback(correct ? 'correct' : 'incorrect')
    if (autoAdvance) {
      answerAdvanceTimerRef.current = window.setTimeout(() => finishPendingWritten(), 800)
    }
  }

  function finishMcqAnswer(correct: boolean) {
    clearMcqAdvanceTimer()
    mcqPendingCorrectRef.current = null
    onAnswer(correct)
    setMcqSelection(null)
    setFeedback(null)
  }

  const handleMcqSelect = useCallback((option: string) => {
    if (mcqSelection || !currentWord) return
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    const correct = option === correctMeaning
    setMcqSelection({ selected: option, correct: correctMeaning })
    mcqPendingCorrectRef.current = correct
    if (correct) {
      mcqAdvanceTimerRef.current = window.setTimeout(() => finishMcqAnswer(true), 800)
      return
    }
    setFeedback('incorrect')
  }, [currentWord, mcqSelection, targetLanguage])

  function passMcq() {
    if (mcqSelection || !currentWord) return
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    setMcqSelection({ selected: '', correct: correctMeaning })
    mcqPendingCorrectRef.current = false
    setFeedback('incorrect')
    mcqAdvanceTimerRef.current = window.setTimeout(() => finishMcqAnswer(false), 800)
  }

  const handleMcqNext = () => {
    if (mcqPendingCorrectRef.current === null) return
    finishMcqAnswer(mcqPendingCorrectRef.current)
  }

  useEffect(() => {
    if (session?.type !== 'Classic Quiz' || !quizOptions.length) return

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (mcqSelection) {
        if (event.key === 'Enter') handleMcqNext()
        return
      }
      const index = Number(event.key) - 1
      if (index >= 0 && index < quizOptions.length) {
        handleMcqSelect(quizOptions[index])
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [session?.type, quizOptions, mcqSelection, handleMcqSelect, handleMcqNext])

  function submitAnswer(correct: boolean, exercise: ExerciseType = 'meaning') {
    queueAnswer(correct, exercise, true)
  }

  function passQuestion(exercise: ExerciseType) {
    if (!currentWord) return
    queueAnswer(false, exercise, true, currentWord.word)
  }

  function handleMatchCardClick(card: MatchCard) {
    if (matchLocked || matchedPairIds.includes(card.pairId)) return

    const isAlreadySelected = matchSelection.some((selected) => selected.pairId === card.pairId && selected.type === card.type)
    const nextSelection = isAlreadySelected
      ? matchSelection.filter((selected) => !(selected.pairId === card.pairId && selected.type === card.type))
      : [...matchSelection, card].slice(-2)

    setMatchSelection(nextSelection)
    if (!isValidSelection(nextSelection)) return

    if (cardsMatch(nextSelection[0], nextSelection[1])) {
      const nextMatched = [...matchedPairIds, card.pairId]
      setMatchedPairIds(nextMatched)
      setMatchSelection([])
      if (nextMatched.length === matchRound?.pairs.length) {
        window.setTimeout(() => {
          setFeedback('correct')
          onAnswerMatchRound()
          window.setTimeout(() => setFeedback(null), 900)
        }, 250)
      }
      return
    }

    setMatchShake(true)
    setMatchLocked(true)
    window.setTimeout(() => {
      setMatchShake(false)
      setMatchLocked(false)
      setMatchSelection([])
    }, 600)
  }

  const isMatchCardSelected = (card: MatchCard) => matchSelection.some((selected) => selected.pairId === card.pairId && selected.type === card.type)

  function submitWrittenAnswer(exercise: ExerciseType) {
    if (!currentWord || pendingWrittenRef.current || writtenVerdict) return
    const normalizedAnswer = answerInput.trim().toLocaleLowerCase()
    if (!normalizedAnswer) return
    const expectedAnswer = currentWord.word.toLocaleLowerCase()
    const correct = exercise === 'spelling'
      ? normalizedAnswer === expectedAnswer
      : normalizedAnswer === expectedAnswer || levenshteinDistance(normalizedAnswer, expectedAnswer) <= 1
    queueAnswer(correct, exercise, correct, currentWord.word)
  }

  function checkListeningAnswer() {
    if (!currentWord || !answerInput.trim() || pendingWrittenRef.current || writtenVerdict) return
    const answer = answerInput.trim().toLocaleLowerCase()
    const expected = currentWord.word.toLocaleLowerCase()
    const exact = answer === expected
    const minor = !exact && levenshteinDistance(answer, expected) === 1
    const correct = exact || minor
    pendingWrittenRef.current = { correct, exercise: 'listening' }
    setWrittenVerdict({ correct, expected: currentWord.word, waitForNext: !correct })
    setFeedback(exact ? 'correct' : minor ? 'minor' : 'incorrect')
    if (correct) {
      answerAdvanceTimerRef.current = window.setTimeout(() => finishPendingWritten(), 800)
    }
  }

  if (hubVisible || !session) {
    return (
      <section className="study-page study-page--hub">
        <div className="page-heading">
          <div>
          <p className="eyebrow">{t('study.eyebrow')}</p>
          <h1>{t('study.title')}</h1>
          <p className="settings-description">{t('study.subtitle')}</p>
          </div>
        </div>
        {resumeSessions.length > 0 && (
          <div className="study-resume-banners">
            {resumeSessions.map((resumeSession) => {
              const resumeProgress = sessionProgress(resumeSession)
              return (
                <div className="study-resume-banner" key={resumeSession.id}>
                  <div className="study-resume-banner__copy">
                    <strong>{t('study.resumeTitle', {
                      mode: t(studyModeTitleKey(resumeSession.type)),
                      answered: resumeProgress.answered,
                      total: resumeProgress.total,
                    })}</strong>
                  </div>
                  <div className="study-resume-banner__actions">
                    <button className="secondary-button" onClick={() => onContinueResume(resumeSession.id)}>{t('study.resumeContinue')}</button>
                    <button className="text-link" onClick={() => onAbandonResume(resumeSession.id)}>{t('study.resumeAbandon')}</button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div className="study-start-card study-start-card--hub">
          <div className="study-hub-header">
            <span className="study-icon">▤</span>
            <h2>{queuedCount ? t('study.ready') : t('study.startTitle')}</h2>
            <p>{queuedCount ? t('study.queuedReady', { count: queuedCount }) : t('study.startHint')}</p>
          </div>
          <div className="study-mode-grid">
            {studyModeDefinitions.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`study-mode-card ${selectedMode === mode.id ? 'is-selected' : ''} ${mode.featured ? 'is-featured' : ''}`}
                onClick={() => onModeChange(mode.id)}
              >
                {mode.featured && <span className="study-mode-card__badge">{t('study.extensionBadge')}</span>}
                <span className="study-mode-card__icon" aria-hidden="true">{mode.icon}</span>
                <strong>{t(mode.titleKey)}</strong>
                <small>{t(mode.descKey)}</small>
              </button>
            ))}
          </div>
          <div className="study-hub-controls study-start-options">
            <FilterMenu
              menuId="study-size"
              variant="settings"
              fieldLabel={t('study.size')}
              label={t('study.wordsN', { count: 10 })}
              value={String(selectedSize)}
              defaultValue="10"
              options={studySizeOptions}
              onChange={(value) => onSizeChange(Number(value))}
              ariaLabel={t('study.size')}
              openMenuId={openStudyMenuId}
              onOpenMenuIdChange={setOpenStudyMenuId}
            />
            <FilterMenu
              menuId="study-pool"
              variant="settings"
              fieldLabel={t('study.pool')}
              label={t('pool.all')}
              value={selectedPool}
              defaultValue="all"
              options={studyPoolOptions}
              onChange={(value) => onPoolChange(value as PresetPool)}
              ariaLabel={t('study.pool')}
              openMenuId={openStudyMenuId}
              onOpenMenuIdChange={setOpenStudyMenuId}
            />
            {selectedPool === 'tag' && (
              <FilterMenu
                menuId="study-tag"
                variant="settings"
                fieldLabel={t('study.tag')}
                label={t('study.chooseTag')}
                value={selectedTag}
                defaultValue=""
                options={studyTagOptions}
                onChange={onTagChange}
                ariaLabel={t('study.tag')}
                openMenuId={openStudyMenuId}
                onOpenMenuIdChange={setOpenStudyMenuId}
              />
            )}
          </div>
          <div className="study-hub-actions">
          <button className="add-button" onClick={() => onStart(selectedMode, selectedSize)} disabled={!availableCount}>{t('study.start')}</button>
          {startError && <p className="study-start-error">{startError}</p>}
          <button className="text-link" onClick={onOpenSessions}>{t('study.history')}</button>
          </div>
          <div className="preset-block">
            <div className="preset-heading"><span>{t('study.presets')}</span><button className="text-link" onClick={onCreatePreset}>＋ {t('study.newPreset')}</button></div>
            {presets.length > 0 ? presets.map((preset) => (
              <div className="preset-row" key={preset.id}>
                <button className="preset-start" onClick={() => onStartPreset(preset)}>{preset.name}<small>{t(studyModeTitleKey(preset.mode))} · {preset.size} · {t(`pool.${preset.pool}` as MessageKey)}</small></button>
                <button className="icon-button" onClick={() => onRenamePreset(preset)} aria-label={t('aria.rename', { name: preset.name })}>✎</button>
                <button className="icon-button" onClick={() => onDuplicatePreset(preset)} aria-label={t('aria.duplicate', { name: preset.name })}>⧉</button>
                <button className="icon-button" onClick={() => onDeletePreset(preset.id)} aria-label={t('aria.deleteNamed', { name: preset.name })}>×</button>
              </div>
            )) : <span className="muted-copy">{t('study.noPresets')}</span>}
          </div>
        </div>
      </section>
    )
  }

  const progress = sessionProgress(session)
  if (session.status === 'completed') {
    const wrongWordIds = session.results.filter((result) => !result.correct).map((result) => result.wordId)
    const wrongWords = wrongWordIds.map((id) => words.find((word) => word.id === id)).filter((word): word is WordRecord => Boolean(word))
    return (
      <section className="study-page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">{t('study.completeEyebrow')}</p>
            <h1>{session.title}</h1>
            <p className="settings-description">{t('study.completeHint')}</p>
          </div>
        </div>
        <div className="study-complete-card">
          <strong>{progress.accuracy}%</strong>
          <span>{t('study.accuracy')}</span>
          <div className="session-stat-row"><span>{progress.total}</span><small>{t('study.wordsStudied')}</small><span>{progress.answered}</span><small>{t('study.answersSaved')}</small></div>
          {wrongWords.length > 0 && <div className="wrong-words"><strong>{t('study.needsLook')}</strong><span>{wrongWords.map((word) => word.word).join(', ')}</span></div>}
          <button className="secondary-button" onClick={onOpenSessions}>{t('study.history')}</button>
        </div>
      </section>
    )
  }

  if (!currentWord) return null

  return (
    <section className="study-page study-page--runtime">
      <div className="study-runtime-heading">
        <div>
          <button type="button" className="study-back-hub text-link" onClick={onBackToHub}>{t('study.backToHub')}</button>
          <p className="eyebrow">{t('study.now')}</p>
          <h1>{session.title}</h1>
        </div>
        <button className="secondary-button" onClick={onAbandon}>{t('study.abandon')}</button>
      </div>
      <div className="study-progress">
        <div className="study-progress-nav">
          <button
            type="button"
            className="study-nav-button"
            disabled={!session || viewIndex <= 0}
            onClick={() => setViewIndex((index) => Math.max(0, index - 1))}
            aria-label={t('study.previous')}
          >
            ←
          </button>
          <span>{progress.answered} / {progress.total}</span>
          <button
            type="button"
            className="study-nav-button"
            disabled={!session || viewIndex >= session.currentIndex}
            onClick={() => setViewIndex((index) => Math.min(session.currentIndex, index + 1))}
            aria-label={t('study.next')}
          >
            →
          </button>
        </div>
        <div className="study-progress-track"><span style={{ width: `${(progress.answered / progress.total) * 100}%` }} /></div>
        <span className="study-progress-accuracy">{progress.accuracy}% {t('study.accuracy')}</span>
      </div>
      <article className="question-card">
        <p className="section-label">{t(studyModeTitleKey(session.type))} · {t('study.question', { n: viewIndex + 1 })}</p>
        {isReviewing && displayedWord && reviewResult ? (
          <div className="study-review-card">
            <div className="question-word"><h2>{displayedWord.word}</h2><TtsButton text={displayedWord.word} settings={ttsSettings} /></div>
            <p className="question-prompt">{meaningOf(displayedWord)}</p>
            <p className={`study-review-result ${reviewResult.correct ? 'is-correct' : 'is-incorrect'}`}>
              {reviewResult.correct ? t('study.correct') : t('study.incorrect')}
            </p>
          </div>
        ) : session.type === 'Reverse Recall' ? (
          <>
            <p className="question-prompt recall-meaning">{meaningOf(currentWord)}</p>
            <input
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submitWrittenAnswer('recall')
                }
              }}
              placeholder={t('study.recallPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <button className="answer-button still-learning" onClick={() => passQuestion('recall')}>{t('study.pass')}</button>
              )}
              {writtenVerdict?.waitForNext && (
                <button type="button" className="answer-button knew-it" onClick={finishPendingWritten}>{t('study.next')}</button>
              )}
            </div>
          </>
        ) : session.type === 'Spelling' && !spellingReady ? (
          <>
            <div className="question-word"><h2>{currentWord.word}</h2><TtsButton text={currentWord.word} settings={ttsSettings} /></div>
            <p className="question-prompt">{t('study.spellingStudy')}</p>
            <div className="written-actions">
              <button className="answer-button still-learning" onClick={() => passQuestion('spelling')}>{t('study.pass')}</button>
              <button className="answer-button knew-it" onClick={() => setSpellingReady(true)}>{t('study.readyButton')}</button>
            </div>
          </>
        ) : session.type === 'Spelling' ? (
          <>
            <p className="question-prompt">{t('study.spellingWrite')}</p>
            <input
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submitWrittenAnswer('spelling')
                }
              }}
              placeholder={t('study.spellingPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <button className="answer-button still-learning" onClick={() => passQuestion('spelling')}>{t('study.pass')}</button>
              )}
              {writtenVerdict?.waitForNext && (
                <button type="button" className="answer-button knew-it" onClick={finishPendingWritten}>{t('study.next')}</button>
              )}
            </div>
          </>
        ) : session.type === 'Listening' ? (
          <>
            <p className="question-prompt listening-prompt">{t('study.listenPrompt')}</p>
            <div className="listening-control">
              <TtsButton text={currentWord.word} settings={ttsSettings} />
              <span>{t('study.audioOnly', { count: currentWord.word.length })}</span>
            </div>
            <input
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  checkListeningAnswer()
                }
              }}
              placeholder={t('study.listenPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <button className="answer-button still-learning" onClick={() => passQuestion('listening')}>{t('study.pass')}</button>
              )}
              {writtenVerdict?.waitForNext && (
                <button type="button" className="answer-button knew-it" onClick={finishPendingWritten}>{t('study.next')}</button>
              )}
            </div>
          </>
        ) : session.type === 'Classic Quiz' ? (
          <>
            <div className="question-word"><h2>{currentWord.word}</h2><TtsButton text={currentWord.word} settings={ttsSettings} /></div>
            <p className="question-prompt">{t('study.chooseMeaning')}</p>
            <div className="quiz-options">
              {quizOptions.map((option, index) => {
                const isCorrectOption = option === meaningOf(currentWord)
                const isSelected = mcqSelection?.selected === option
                const showCorrect = Boolean(mcqSelection && isCorrectOption)
                const showWrong = Boolean(mcqSelection && isSelected && !isCorrectOption)
                return (
                  <button
                    className={`quiz-option ${mcqSelection ? 'is-locked' : ''} ${showCorrect ? 'is-correct' : ''} ${showWrong ? 'is-wrong' : ''}`}
                    key={`${option}-${index}`}
                    disabled={Boolean(mcqSelection)}
                    onClick={() => handleMcqSelect(option)}
                  >
                    <span className="quiz-option-index" aria-hidden="true">{index + 1}</span>
                    <span>{option}</span>
                  </button>
                )
              })}
            </div>
            {mcqSelection && mcqSelection.selected && mcqSelection.selected !== mcqSelection.correct && (
              <div className="quiz-next-row">
                <button type="button" className="answer-button knew-it" onClick={handleMcqNext}>{t('study.next')}</button>
              </div>
            )}
            {!mcqSelection && (
              <div className="written-actions">
                <button className="answer-button still-learning" onClick={passMcq}>{t('study.pass')}</button>
              </div>
            )}
          </>
        ) : session.type === 'Match Game' && matchRound ? (
          <>
            <p className="question-prompt">{t('study.matchPrompt')}</p>
            <div className={`match-round ${matchShake ? 'is-shake' : ''}`}>
              <div className="match-round-column">
                {matchRound.words.map((card) => (
                  <button
                    key={`${card.pairId}-word`}
                    className={`match-card match-card--word ${isMatchCardSelected(card) ? 'is-selected' : ''} ${matchedPairIds.includes(card.pairId) ? 'is-matched' : ''}`}
                    disabled={matchedPairIds.includes(card.pairId) || matchLocked}
                    onClick={() => handleMatchCardClick(card)}
                  >
                    {card.text}
                  </button>
                ))}
              </div>
              <div className="match-round-column">
                {matchRound.meanings.map((card) => (
                  <button
                    key={`${card.pairId}-meaning`}
                    className={`match-card match-card--meaning ${isMatchCardSelected(card) ? 'is-selected' : ''} ${matchedPairIds.includes(card.pairId) ? 'is-matched' : ''}`}
                    disabled={matchedPairIds.includes(card.pairId) || matchLocked}
                    onClick={() => handleMatchCardClick(card)}
                  >
                    {card.text}
                  </button>
                ))}
              </div>
            </div>
            <p className="match-round-progress">{matchedPairIds.length} / {matchRound.pairs.length}</p>
            <div className="written-actions">
              <button className="answer-button still-learning" disabled={matchedPairIds.length === matchRound.pairs.length || Boolean(feedback)} onClick={() => onAnswerMatchRound(false)}>{t('study.pass')}</button>
            </div>
          </>
        ) : (
          <>
            <div className="question-word"><h2>{currentWord.word}</h2><TtsButton text={currentWord.word} settings={ttsSettings} /></div>
            <p className="question-prompt">{t('study.promptKnow')}</p>
            <div className="answer-actions">
              <button className="answer-button still-learning" disabled={Boolean(feedback)} onClick={() => submitAnswer(false)}>{t('study.pass')}</button>
              <button className="answer-button got-it" disabled={Boolean(feedback)} onClick={() => submitAnswer(true)}>{t('study.gotIt')}</button>
            </div>
          </>
        )}
        {feedback && (
          <div className={`answer-feedback ${feedback}`}>
            {feedback === 'correct' ? t('study.correct') : feedback === 'minor' ? t('study.close') : t('study.incorrect')}
            {writtenVerdict && !writtenVerdict.correct && (
              <strong className="answer-reveal-word">{writtenVerdict.expected}</strong>
            )}
          </div>
        )}
      </article>
    </section>
  )
}

type FilterChipProps = {
  label: string
  onClear: () => void
}

function FilterChip({ label, onClear }: FilterChipProps) {
  const t = useI18n()
  return (
    <span className="filter-chip">
      {label}
      <button onClick={onClear} aria-label={t('aria.clearFilter', { label })}>×</button>
    </span>
  )
}

type MistakesPageProps = {
  words: WordRecord[]
  scores: Record<string, AdaptiveWordScore>
  onStart: (mode: StudyMode, pool: PresetPool) => void
  onSelectWord: (id: string) => void
  onOpenStudy: () => void
}

type DailyReviewPageProps = {
  dueWords: WordRecord[]
  paused: boolean
  targetLanguage: string
  onTogglePaused: () => void
  onStart: (wordIds?: string[]) => void
  onSelectWord: (id: string) => void
}

function DailyReviewPage({ dueWords, paused, targetLanguage, onTogglePaused, onStart, onSelectWord }: DailyReviewPageProps) {
  const [hiddenIds, setHiddenIds] = useState<string[]>([])
  const visibleDueWords = dueWords.filter((word) => !hiddenIds.includes(word.id))
  const t = useI18n()

  return (
    <section className="review-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('review.eyebrow')}</p>
          <h1>{t('review.title')} <span>{t('review.due', { count: dueWords.length })}</span></h1>
          <p className="settings-description">{t('review.subtitle')}</p>
        </div>
        <button className="secondary-button" onClick={onTogglePaused}>{paused ? t('review.resume') : t('review.pause')}</button>
      </div>
      {paused ? (
        <div className="review-paused">
          <h2>{t('review.pausedTitle')}</h2>
          <p>{t('review.pausedBody')}</p>
          <button className="add-button" onClick={onTogglePaused}>{t('review.resume')}</button>
        </div>
      ) : visibleDueWords.length ? (
        <>
          <div className="review-summary">
            <strong>{visibleDueWords.length}</strong><span>{t('review.ready')}</span>
            <button className="add-button" onClick={() => onStart(visibleDueWords.map((word) => word.id))}>{t('review.start')}</button>
          </div>
          <div className="due-list">
            {visibleDueWords.map((word) => (
              <div className="due-row" key={word.id} onClick={() => onSelectWord(word.id)}>
                <div>
                  <div className="due-word-line">
                    <strong>{word.word}</strong>
                    <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                  </div>
                  <span>{displayedMeaning(word, targetLanguage)}</span>
                </div>
                <span className="due-score">{t('review.dueLabel')}</span>
                <button className="text-link" onClick={(event) => { event.stopPropagation(); setHiddenIds((ids) => [...ids, word.id]) }}>{t('inbox.later')}</button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="empty-state">
          <span className="empty-icon">✓</span>
          <h2>{t('review.emptyTitle')}</h2>
          <p>{t('review.emptyBody')}</p>
        </div>
      )}
    </section>
  )
}

function MistakesPage({ words, scores, onStart, onSelectWord, onOpenStudy }: MistakesPageProps) {
  const scoreRows = words.flatMap((word) => {
    const score = scores[word.id]
    if (!score) return []

    return (Object.entries(score.exerciseScores) as [ExerciseType, number][])
      .filter(([, exerciseScore]) => score.attempts >= 2)
      .map(([exercise, exerciseScore]) => ({ word, exercise, exerciseScore, attempts: score.attempts }))
  })
  const weaknessRows = scoreRows.filter(({ exerciseScore }) => exerciseScore < 80)
  const t = useI18n()

  return (
    <section className="mistakes-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('mistakes.eyebrow')}</p>
          <h1>{t('mistakes.title')} <span>{t('mistakes.weak', { count: weaknessRows.length })}</span></h1>
          <p className="settings-description">{t('mistakes.subtitle')}</p>
        </div>
        <button className="add-button" onClick={() => onStart('Flashcards', 'mistakes')} disabled={!weaknessRows.length}>{t('mistakes.review')}</button>
      </div>
      <div className="weakness-list">
        {weaknessRows.length ? weaknessRows.map(({ word, exercise, exerciseScore, attempts }) => {
          const status = attempts < 2 ? 'recent' : exerciseScore < 50 ? 'active' : 'improving'
          const mode = exercise === 'recall' ? 'Reverse Recall' : exercise === 'spelling' ? 'Spelling' : exercise === 'listening' ? 'Listening' : 'Classic Quiz'
          return (
            <article className="weakness-row" key={`${word.id}-${exercise}`} onClick={() => onSelectWord(word.id)}>
              <div className="weakness-word"><strong>{word.word}</strong><CefrBadge level={resolveCefrLevel(word.word, word.cefr)} /><span>{t(`exercise.${exercise}` as MessageKey)}</span></div>
              <div className="weakness-reason"><span className={`weakness-status ${status}`}>{status === 'recent' ? t('mistakes.recent') : status === 'active' ? t('mistakes.active') : t('mistakes.improving')}</span><small>{t('mistakes.scoreAttempts', { score: exerciseScore, attempts })}</small></div>
              <button className="secondary-button" onClick={(event) => { event.stopPropagation(); onStart(mode, 'mistakes') }}>{t('mistakes.practice', { mode: t(`mode.${mode}` as MessageKey) })}</button>
            </article>
          )
        }) : (
          <div className="empty-state">
            <span className="empty-icon">✓</span>
            <h2>{t('mistakes.emptyTitle')}</h2>
            <p>{t('mistakes.emptyBody')}</p>
          </div>
        )}
      </div>
    </section>
  )
}

type SessionsPageProps = {
  sessions: StudySession[]
  words: WordRecord[]
  onContinue: (id: string) => void
  onAbandon: (id: string) => void
  onStart: () => void
}

function SessionsPage({ sessions, words, onContinue, onAbandon, onStart }: SessionsPageProps) {
  const completedCount = sessions.filter((session) => session.status === 'completed').length
  const inProgressCount = sessions.filter((session) => session.status === 'in-progress').length
  const abandonedCount = sessions.filter((session) => session.status === 'abandoned').length
  const t = useI18n()
  const locale = useLocale()
  const sessionListRef = useRef<HTMLDivElement>(null)
  const [sessionListPill, setSessionListPill] = useState({ top: 0, height: 0, visible: false })

  const showSessionPill = (item: HTMLElement) => {
    const list = sessionListRef.current
    if (!list) return
    const listRect = list.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    setSessionListPill({
      top: itemRect.top - listRect.top + list.scrollTop,
      height: itemRect.height,
      visible: true,
    })
  }

  const hideSessionPill = useCallback(() => {
    setSessionListPill((current) => ({ ...current, visible: false }))
  }, [])

  useEffect(() => {
    const handleResize = () => hideSessionPill()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [hideSessionPill])

  return (
    <section className="sessions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('sessions.eyebrow')}</p>
          <h1>{t('sessions.title')} <span>{t('sessions.totalN', { count: sessions.length })}</span></h1>
          <p className="settings-description">{t('sessions.subtitle')}</p>
        </div>
        <button className="add-button" onClick={onStart}>＋ {t('sessions.new')}</button>
      </div>
      <div className="session-stats">
        <div><strong>{sessions.length}</strong><span>{t('sessions.total')}</span></div>
        <div><strong>{completedCount}</strong><span>{t('sessions.completed')}</span></div>
        <div><strong>{inProgressCount}</strong><span>{t('sessions.inProgress')}</span></div>
        <div><strong>{abandonedCount}</strong><span>{t('sessions.abandoned')}</span></div>
      </div>
      <div
        className="session-list"
        ref={sessionListRef}
        onMouseLeave={hideSessionPill}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hideSessionPill()
        }}
      >
        <div
          className={`session-list-pill${sessionListPill.visible ? ' is-visible' : ''}`}
          style={{ transform: `translateY(${sessionListPill.top}px)`, height: sessionListPill.height }}
          aria-hidden="true"
        />
        {sessions.length ? sessions.map((session) => {
          const progress = sessionProgress(session)
          return (
            <article
              className="session-row"
              key={session.id}
              tabIndex={0}
              onMouseEnter={(event) => showSessionPill(event.currentTarget)}
              onFocus={(event) => showSessionPill(event.currentTarget)}
            >
              <div className="session-type">▤</div>
              <div className="session-copy">
                <strong>{session.title}</strong>
                <span>{t('sessions.wordsLine', { type: t(`mode.${session.type}` as MessageKey), answered: progress.answered, total: progress.total, date: formatDate(session.updatedAt, locale) })}</span>
              </div>
              <span className={`session-status ${session.status}`}>{t(`sessionStatus.${session.status}` as MessageKey)}</span>
              <div className="session-row-actions">
                {session.status === 'in-progress' ? (
                  <>
                    <button className="secondary-button" onClick={() => onContinue(session.id)}>{t('sessions.continue')}</button>
                    <button className="text-link delete-link" onClick={() => onAbandon(session.id)}>{t('sessions.abandon')}</button>
                  </>
                ) : (
                  <span className="session-result">{t('sessions.result', { accuracy: progress.accuracy, count: session.wordIds.filter((id) => words.some((word) => word.id === id)).length })}</span>
                )}
              </div>
            </article>
          )
        }) : (
          <div className="empty-state">
            <span className="empty-icon">◴</span>
            <h2>{t('sessions.emptyTitle')}</h2>
            <p>{t('sessions.emptyBody')}</p>
          </div>
        )}
      </div>
    </section>
  )
}

type InboxPageProps = {
  words: WordRecord[]
  counts: Record<InboxTab, number>
  activeTab: InboxTab
  selectedIds: string[]
  selectedWordId?: string
  ttsSettings: UserSettings
  meaningOf: (word: WordRecord) => string
  onTabChange: (tab: InboxTab) => void
  onSelectWord: (id: string) => void
  onToggleSelect: (id: string) => void
  onToggleAll: () => void
  onBulkAction: (status: InboxStatus) => void
}

function InboxPage({
  words,
  counts,
  activeTab,
  selectedIds,
  selectedWordId,
  ttsSettings,
  meaningOf,
  onTabChange,
  onSelectWord,
  onToggleSelect,
  onToggleAll,
  onBulkAction,
}: InboxPageProps) {
  const allSelected = words.length > 0 && selectedIds.length === words.length
  const t = useI18n()
  const locale = useLocale()

  return (
    <section className="inbox-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('inbox.eyebrow')}</p>
          <h1>{t('inbox.title')} <span>{t('library.wordCount', { count: counts.new + counts.later })}</span></h1>
          <p className="settings-description">{t('inbox.subtitle')}</p>
        </div>
      </div>
      <div className="inbox-tabs" role="tablist">
        {(['new', 'later'] as InboxTab[]).map((tab) => (
          <button className={activeTab === tab ? 'active' : ''} key={tab} onClick={() => onTabChange(tab)} role="tab" aria-selected={activeTab === tab}>
            {t(`status.${tab}` as MessageKey)} <span>{counts[tab]}</span>
          </button>
        ))}
      </div>
      <div className="inbox-actions">
        <label className="selection-count">
          <input type="checkbox" checked={allSelected} onChange={onToggleAll} disabled={!words.length} />
          {t('inbox.selected', { count: selectedIds.length })}
        </label>
        {selectedIds.length > 0 && (
          <div>
            <button className="inbox-action queue" onClick={() => onBulkAction('queued')}>☷ {t('inbox.addQueue')}</button>
            <button className="inbox-action later" onClick={() => onBulkAction('later')}>◷ {t('inbox.later')}</button>
            <button className="inbox-action dismiss" onClick={() => onBulkAction('dismissed')}>⊘ {t('inbox.dismiss')}</button>
          </div>
        )}
      </div>
      <div className="inbox-list">
        {words.length > 0 ? words.map((word) => (
          <div className={`inbox-row ${selectedWordId === word.id ? 'selected' : ''}`} key={word.id} onClick={() => onSelectWord(word.id)}>
            <input
              type="checkbox"
              checked={selectedIds.includes(word.id)}
              onClick={(event) => event.stopPropagation()}
              onChange={() => onToggleSelect(word.id)}
              aria-label={t('aria.selectWord', { word: word.word })}
            />
            <div className="inbox-word-cell">
              <div className="inbox-word-line">
                <strong title={word.word}>{word.word}</strong>
                <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
                <TtsButton text={word.word} settings={ttsSettings} compact />
              </div>
              <p className="inbox-word-meaning" title={meaningOf(word)}>{meaningOf(word)}</p>
              <p className="inbox-word-meta">
                {word.source && (
                  <span className="source-cell">
                    <span className={`source-icon ${sourceLogoClass(word.source)}`}><SourceLogo source={word.source} /></span>
                    {word.source}
                  </span>
                )}
                {word.source && <span aria-hidden="true"> · </span>}
                <span>{formatDate(word.addedAt, locale)}</span>
              </p>
            </div>
          </div>
        )) : (
          <div className="empty-state inbox-empty">
            <span className="empty-icon">✓</span>
            <h2>{activeTab === 'new' ? t('inbox.clear') : t('inbox.noTab', { tab: t(`status.${activeTab}` as MessageKey) })}</h2>
            <p>{t('inbox.emptyBody')}</p>
          </div>
        )}
      </div>
    </section>
  )
}

type PreviewCountProps = {
  label: string
  value: number
  variant: 'new' | 'existing' | 'archived' | 'invalid'
}

function PreviewCount({ label, value, variant }: PreviewCountProps) {
  return (
    <div className={`preview-count ${variant}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

type SettingRowProps = {
  label: string
  description: string
  children: ReactNode
}

function SettingRow({ label, description, children }: SettingRowProps) {
  return (
    <div className="setting-row">
      <div>
        <strong>{label}</strong>
        <p>{description}</p>
      </div>
      {children}
    </div>
  )
}

type WordRowProps = {
  word: WordRecord
  viewMode: ViewMode
  isSelected: boolean
  isChecked: boolean
  isReorderFlash?: boolean
  onSelect: () => void
  onToggleChecked: () => void
  onToggleFavorite: () => void
  onArchive: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  onDropOn: () => void
  onDragStart: () => void
  ttsSettings: UserSettings
}

function WordRow({
  word,
  viewMode,
  isSelected,
  isChecked,
  isReorderFlash = false,
  onSelect,
  onToggleChecked,
  onToggleFavorite,
  onArchive,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onDropOn,
  onDragStart,
  ttsSettings,
}: WordRowProps) {
  const t = useI18n()
  const locale = useLocale()

  function handleCheck(event: MouseEvent<HTMLInputElement>) {
    event.stopPropagation()
  }

  if (viewMode === 'grid') {
    return (
      <article
        className={`word-card ${isSelected ? 'selected' : ''} ${isChecked ? 'is-checked' : ''} ${isReorderFlash ? 'word-card--reorder-flash' : ''}`}
        data-word-id={word.id}
        onClick={onSelect}
        draggable
        onDragStart={(event) => {
          if ((event.target as HTMLElement).closest('input[type="checkbox"]')) {
            event.preventDefault()
            return
          }
          onDragStart()
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.stopPropagation()
          onDropOn()
        }}
      >
        <div className="word-card-top">
          <div className="word-card-top-start">
            <input
              type="checkbox"
              checked={isChecked}
              onClick={handleCheck}
              onPointerDown={(event) => event.stopPropagation()}
              onChange={onToggleChecked}
              aria-label={t('aria.selectWord', { word: word.word })}
            />
          </div>
          <div className="card-actions">
            <CopyButton value={word.word} compact stopPropagation />
            <StarButton favorite={word.favorite} stopPropagation onToggle={onToggleFavorite} ariaLabel={t('aria.toggleFavorite')} />
          </div>
        </div>
        <h3>{word.word} <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} /> <TtsButton text={word.word} settings={ttsSettings} compact /></h3>
        <p>{displayedMeaning(word, ttsSettings.targetLanguage)}</p>
        <div className="card-footer">
          {word.source && <span className="card-source"><SourceLogo source={word.source} /> {word.source}</span>}
          <MoveControls
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
          />
        </div>
      </article>
    )
  }

  return (
    <div
      className={`word-row ${isSelected ? 'selected' : ''} ${isChecked ? 'is-checked' : ''} ${isReorderFlash ? 'word-row--reorder-flash' : ''}`}
      data-word-id={word.id}
      onClick={onSelect}
      draggable
      onDragStart={(event) => {
        if ((event.target as HTMLElement).closest('input[type="checkbox"]')) {
          event.preventDefault()
          return
        }
        onDragStart()
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.stopPropagation()
        onDropOn()
      }}
    >
      <input
        type="checkbox"
        checked={isChecked}
        onClick={handleCheck}
        onPointerDown={(event) => event.stopPropagation()}
        onChange={onToggleChecked}
        aria-label={t('aria.selectWord', { word: word.word })}
      />
      <div className="word-cell"><strong>{word.word}</strong><TtsButton text={word.word} settings={ttsSettings} compact /></div>
      <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
      <span className="source-cell">
        {word.source && <><span className={`source-icon ${sourceLogoClass(word.source)}`}><SourceLogo source={word.source} /></span>{word.source}</>}
      </span>
      <span className="date-cell">{formatDate(word.addedAt, locale)}</span>
      <div className="row-actions">
        <MoveControls
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
        />
        <CopyButton value={word.word} compact stopPropagation />
        <StarButton favorite={word.favorite} stopPropagation onToggle={onToggleFavorite} ariaLabel={t('aria.toggleFavorite')} />
        <button className="icon-button delete-button" onClick={(event) => { event.stopPropagation(); onArchive() }} aria-label={t('aria.deleteNamed', { name: word.word })}>
          <img src={trashRedIcon} alt="" width={14} height={14} />
        </button>
      </div>
    </div>
  )
}

type MoveControlsProps = {
  canMoveUp: boolean
  canMoveDown: boolean
  onMoveUp: () => void
  onMoveDown: () => void
}

function FavoriteIcon({ favorite }: { favorite: boolean }) {
  return (
    <img
      src={favorite ? starFilledIcon : starOutlineIcon}
      alt=""
      width={14}
      height={14}
      className="favorite-icon"
    />
  )
}

function CefrBadge({ level }: { level?: string | null }) {
  if (!level) return null
  const advanced = level === 'C1' || level === 'C2'
  return (
    <span className={`cefr-tag${advanced ? ' advanced' : ''}`} title={`CEFR ${level}`}>
      {level}
    </span>
  )
}

type StarButtonProps = {
  favorite: boolean
  onToggle: () => void
  className?: string
  stopPropagation?: boolean
  ariaLabel: string
}

function StarButton({ favorite, onToggle, className = '', stopPropagation = false, ariaLabel }: StarButtonProps) {
  const [isAnimating, setIsAnimating] = useState(false)

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (stopPropagation) event.stopPropagation()
    setIsAnimating(true)
    onToggle()
    window.setTimeout(() => setIsAnimating(false), 300)
  }

  return (
    <button
      type="button"
      className={`star-button ${favorite ? 'favorite' : ''} ${isAnimating ? 'is-animating' : ''} ${className}`.trim()}
      onClick={handleClick}
      aria-label={ariaLabel}
    >
      <FavoriteIcon favorite={favorite} />
    </button>
  )
}

function MoveControls({ canMoveUp, canMoveDown, onMoveUp, onMoveDown }: MoveControlsProps) {
  const t = useI18n()
  return (
    <span className="move-controls">
      <button className="move-button" disabled={!canMoveUp} onClick={(event) => { event.stopPropagation(); onMoveUp() }} aria-label={t('aria.moveUp')}>
        <img src={moveUpIcon} alt="" className="move-asset-icon move-asset-icon--up" />
      </button>
      <button className="move-button" disabled={!canMoveDown} onClick={(event) => { event.stopPropagation(); onMoveDown() }} aria-label={t('aria.moveDown')}>
        <img src={moveDownIcon} alt="" className="move-asset-icon move-asset-icon--down" />
      </button>
    </span>
  )
}

function formatDate(date: string, locale = 'en-US') {
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(parseAddedAt(date))
}

function highlightExample(example: string, word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return example.split(new RegExp(`(${escaped})`, 'gi')).map((part, index) => (
    part.toLocaleLowerCase() === word.toLocaleLowerCase()
      ? <em key={index}>{part}</em>
      : <span key={index}>{part}</span>
  ))
}

function levenshteinDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = previous[0]
    previous[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const current = previous[rightIndex]
      previous[rightIndex] = left[leftIndex - 1] === right[rightIndex - 1]
        ? diagonal
        : Math.min(previous[rightIndex] + 1, previous[rightIndex - 1] + 1, diagonal + 1)
      diagonal = current
    }
  }

  return previous[right.length]
}

function matchesDateFilter(dateValue: string, filter: DateFilter) {
  if (filter === 'all') return true

  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return false

  const ageInDays = (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)
  return filter === 'older' ? ageInDays > 30 : ageInDays <= Number(filter)
}

export default App
