import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, startTransition, lazy, Suspense, type ChangeEvent, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { fetchWordIntelligence, needsDictionaryEnrichment } from './dictionary'
import { normalizeWordIntelligence } from './intelligence'
import {
  applyManualOrder,
  captureSourceOf,
  createWordRecord,
  loadManualOrder,
  loadLibrary,
  localDateStamp,
  mergeExtensionWords,
  parseAddedAt,
  saveManualOrder,
  saveLibrary,
  type ImportPreview,
} from './library'
import {
  applyBackupImport,
  buildExportContent,
  parseBackupJson,
  previewBackupImport,
  type ExportContext,
  type ExportFormat,
  type ExportIncludeFlags,
  type ExportScope,
  type ImportOptions,
} from './backup'
import {
  languageOptions,
  dailyGoalOptions,
  loadSettings,
  playbackSpeedOptions,
  pronunciationVolumeOptions,
  resetSettings,
  saveSettings,
  siteLanguageOptions,
  defaultSettings,
  type SiteLanguage,
  type UserSettings,
} from './settings'
import type { CaptureSource, DeletedFrom, InboxStatus, WordRecord } from './types'
import { CopyButton } from './copy-actions'
import { TtsButton, playTts, stopTts } from './tts'
import trashRedIcon from './assets/trash-red.png'
import starFilledIcon from './assets/star-filled.png'
import libraryIcon from './assets/library-icon.png'
import inboxIcon from './assets/inbox-icon.png'
import explorerIcon from './assets/explorer-icon.png'
import translatorIcon from './assets/translator-icon.png'
import studyIcon from './assets/study-icon.png'
import sessionsIcon from './assets/sessions-icon.png'
import youtubeIcon from './assets/youtube-icon.png'
import settingsIcon from './assets/settings-icon.png'
import importExportIcon from './assets/import-export-icon.svg'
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
  sessionSummary,
  filterSessionsByStatus,
  formatStudyDuration,
  getLastSessionId,
  pickDefaultSessionId,
  sessionStudyDurationMs,
  sortSessionsForDisplay,
  type ExerciseType,
  type ListeningKind,
  type SessionStatusFilter,
  type StudyMode,
  type StudySession,
  isParagraphListening,
} from './sessions'
import {
  clearExerciseWeaknesses,
  loadAdaptiveScores,
  loadReviewsPaused,
  recordLearningResult,
  recordSrsRating,
  saveAdaptiveScores,
  saveReviewsPaused,
  type AdaptiveWordScore,
  type SrsRating,
} from './learning-intelligence'
import {
  loadLearningGoals,
  recordWordsStudied,
  saveLearningGoals,
  syncDailyGoal,
  type LearningGoalsState,
} from './lib/learning-goals'
import { translateText } from './translator'
import {
  displayedDetailedMeaning,
  displayedMeaning,
  displayedOtherMeanings,
  formatMeaningText,
  isMeaningFallback,
  studySpellingPrompt,
  needsDetailedMeaningTranslation,
  needsMeaningTranslation,
  needsOtherMeaningsTranslation,
  withLocalizedMeaning,
} from './meaning'
import { findExplorerEntry, explorerEntries, type ExplorerEntry } from './explorer'
import { getCatalogEntry, getCatalogSize, loadCatalogIndex, pickExplorerBatch, pickRandomCatalogEntry, resolveCefrLevel, CEFR_LEVELS, type CatalogEntry, type CefrLevel } from './word-catalog'
import { ensureExplorerFeed, getExplorerFeed } from './explorer-feed'
import { createPreset, loadPresets, savePresets, type PresetPool, type StudyPreset } from './presets'
import { prepareCatalogStudyPool } from './lib/catalog-study'
import { filterStudyPoolWords, normalizeCefrLevels, resolvePoolWords } from './lib/study-pool'
import { getPassageById, difficultyToCefr, passageQuestionId, passagesForLevels, pickPassage, loadListeningCatalog, LISTENING_DIFFICULTIES, type ListeningDifficulty } from './lib/listening-passages'
import { PassageListeningSession } from './components/PassageListeningSession'
import { buildWatchSessions, type WatchSession, watchSessionHasRemainingWords, watchSessionIdForWord } from './lib/watch-sessions'
import { extensionWordsToDelete } from './lib/extension-delete'
import {
  dismissWatchSession,
  dismissWatchSessions,
  loadDismissedWatchSessions,
  restoreDismissedWatchSessions,
  saveDismissedWatchSessions,
} from './lib/watch-dismissed'
import {
  addTombstones,
  applyTombstonesToWords,
  dropAdaptiveScores,
  dropManualOrderIds,
  isDeletedFrom,
  liftTombstonesForWords,
  loadDeletedWordTombstones,
  restoreDeletedByIds,
  saveDeletedWordTombstones,
  softDeleteByIds,
  permanentlyDeleteByIds,
  type DeletedWordTombstones,
} from './lib/deleted-words'
import { ExtensionBridgeError, requestExtensionDelete, requestExtensionWords, subscribeToFlowWordSaved } from './extension-bridge'
import { I18nProvider, createTranslator, languageLabelKey, localeTag, useI18n, useLocale, type MessageKey } from './i18n'
import { SiGithub, SiX, SiYoutube } from 'react-icons/si'
import { BotIcon, ChevronLeft, ChevronRight, Shuffle, Sparkles } from 'lucide-react'
import { FilterMenu, type FilterMenuOption } from './components/FilterMenu'
import { AnimatedReveal } from './components/AnimatedReveal'
import { ConfirmDialog } from './components/ConfirmDialog'
import { LearningStatsPanel } from './components/LearningStatsPanel'
import { WatchSessionsPage } from './components/WatchSessionsPage'
import { DeletedWordsPage } from './components/DeletedWordsPage'
import { FavoriteIcon, StarButton } from './components/StarButton'
import { MaturityBadge } from './components/MaturityBadge'
import { ExtensionOnboardingPanel } from './components/ExtensionOnboardingPanel'
import { LibraryEmptyOnboarding } from './components/LibraryEmptyOnboarding'
import { ReadingModePanel } from './components/ReadingModePanel'
import { ThematicPacksPanel } from './components/ThematicPacksPanel'
import { SearchField } from './components/SearchField'
import { AuthPage } from './components/AuthPage'
import { AccountMenu } from './components/AccountMenu'
import type { LearningHubTab } from './components/LearningHubPage'
import { WelcomeGate } from './components/WelcomeGate'
import { SignInNudgeBanner } from './components/SignInNudgeBanner'
import { SyncSuccessToast } from './components/SyncSuccessToast'
import { dismissWelcome, isWelcomeDismissed } from './lib/welcome-gate'
import { markFirstSyncToastShown, shouldShowFirstSyncToast } from './lib/first-sync-toast'
import {
  dismissNudge,
  markStudyNudgePending,
  recordGuestStartIfNeeded,
  resolveActiveNudge,
  SIGN_IN_NUDGE_WORD_THRESHOLD,
} from './lib/sign-in-nudge'
import { buildConflictPreview } from './lib/sync/conflict-preview'
import { SyncConflictDialog } from './components/SyncConflictDialog'
import { MobileBottomNav, type MobileNavTab } from './components/MobileBottomNav'
import { PwaInstallBanner } from './components/PwaInstallBanner'
import { useAuth } from './auth/AuthProvider'
import type { AppStateParts } from './lib/storage/types'
import { notifyDataChanged, useCloudSync, type SyncStatus } from './lib/sync/use-cloud-sync'
import { captureRowPositions, playListFlip } from './lib/list-flip'
import { resolveWordMaturity, type WordMaturity } from './lib/word-maturity'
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
import { isStandaloneDisplayMode, useMobileLayout } from './lib/use-mobile-layout'
import { dismissPwaInstall, isPwaInstallDismissed } from './lib/pwa-install'
import { buildMcqOptions, shuffle, validateMinPool } from './lib/quiz-engine'
import { cardsMatch, generateMatchRound, isValidSelection, type MatchCard, type MatchRound } from './lib/match-engine'
import { studyModeDefinitions, studyModeTitleKey } from './study-modes'
import '@fontsource-variable/instrument-sans'
import './styles.css'

type ViewMode = 'list' | 'grid'
type OriginFilter = 'all' | 'extension' | 'flow'
type Page = 'library' | 'detail' | 'explorer' | 'learning' | 'study' | 'sessions' | 'watch' | 'translator' | 'settings' | 'import-export' | 'deleted-words' | 'auth'
type InboxTab = 'new' | 'later'
type DateFilter = 'all' | '7' | '30' | 'older'
type ContextTab = 'overview' | 'examples' | 'synonyms' | 'notes' | 'history'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const contextTabs: ContextTab[] = ['overview', 'examples', 'synonyms', 'notes', 'history']

const ImportExportPage = lazy(() => import('./components/ImportExportPage').then((mod) => ({ default: mod.ImportExportPage })))
const LearningHubPage = lazy(() => import('./components/LearningHubPage').then((mod) => ({ default: mod.LearningHubPage })))

function PageFallback() {
  const t = useI18n()
  return <div className="page-fallback" aria-busy="true">{t('auth.loading')}</div>
}

const navSections = [
  {
    label: '',
    items: [
      { label: 'Library', icon: '▣', count: 'library' },
      { label: 'Favorites', icon: '☆', count: 'favorites' },
      { label: 'Inbox', icon: '□', count: 'learning' },
    ],
  },
  {
    label: 'Explore',
    items: [
      { label: 'Explorer', icon: '◈' },
      { label: 'Watch', icon: '▸' },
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
      { label: 'Deleted words', icon: '⌫', count: 'deleted' },
      { label: 'Import / Export', icon: '⇄' },
    ],
  },
]

const navAssetIcons: Record<string, string> = {
  Library: libraryIcon,
  Favorites: starFilledIcon,
  Inbox: inboxIcon,
  Explorer: explorerIcon,
  Watch: youtubeIcon,
  Translator: translatorIcon,
  Study: studyIcon,
  Sessions: sessionsIcon,
  Settings: settingsIcon,
  'Deleted words': trashRedIcon,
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

const ORIGIN_BADGE_LABEL: Record<CaptureSource, MessageKey> = {
  flow: 'origin.flow',
  extension: 'origin.extension',
  web: 'origin.web',
}

function FilterFlowIcon() {
  return (
    <span className="filter-flow-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
        <path d="M9.6 12.6a2 2 0 1 1 1.4 3.4H2" />
        <path d="M12.2 17.2a2.5 2.5 0 1 1 1.4 4.3H2" />
      </svg>
    </span>
  )
}

function OriginBadge({ source, t }: { source: CaptureSource; t: (key: MessageKey) => string }) {
  const label = t(ORIGIN_BADGE_LABEL[source])
  return (
    <span className={`origin-badge origin-badge--${source}`} title={label}>
      {label}
    </span>
  )
}

function buildExplorerPreviewWord(word: string): WordRecord {
  const featured = findExplorerEntry(word)
  const catalog = getCatalogEntry(word)
  const meaning = featured?.meaning ?? catalog?.meaning ?? word

  return normalizeWordIntelligence({
    ...createWordRecord({
      word,
      meaning,
      source: 'Explorer',
      cefr: resolveCefrLevel(word, catalog?.cefrLevel as WordRecord['cefr'] | undefined) as WordRecord['cefr'] | undefined,
    }),
    id: `explorer-preview-${word.toLocaleLowerCase()}`,
    ephemeral: true,
    pronunciation: featured?.pronunciation ?? catalog?.phonetic ?? '',
    partOfSpeech: featured?.partOfSpeech ?? 'word',
    examples: featured?.examples ?? [],
    synonyms: featured?.synonyms ?? [],
  })
}

function App() {
  const [words, setWords] = useState<WordRecord[]>(loadLibrary)
  const [manualOrder, setManualOrder] = useState<string[]>(loadManualOrder)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const isMobile = useMobileLayout()
  const [pwaInstallPrompt, setPwaInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [pwaInstallVisible, setPwaInstallVisible] = useState(
    () => !isPwaInstallDismissed() && !isStandaloneDisplayMode(),
  )
  const [contextPanelOpen, setContextPanelOpen] = useState(true)
  const [panelLayout, setPanelLayout] = useState(loadPanelLayout)
  const panelLayoutRef = useRef(panelLayout)
  panelLayoutRef.current = panelLayout
  const [search, setSearch] = useState('')
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'favorites' | 'archived'>('all')
  const [cefrFilter, setCefrFilter] = useState('All')
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all')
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
  const [explorerPreviewWord, setExplorerPreviewWord] = useState<WordRecord | null>(null)
  const [contextSource, setContextSource] = useState<'explorer' | 'library' | null>(() => (
    loadLibrary()[0]?.id ? 'library' : null
  ))
  const [explorerMode, setExplorerMode] = useState<ExplorerMode>('browse')
  const [explorerRandomSession, setExplorerRandomSession] = useState<ExplorerRandomSession>({
    level: 'C1',
    history: [],
    historyIndex: -1,
  })
  const [sessions, setSessions] = useState<StudySession[]>(loadSessions)
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [selectedWatchSessionId, setSelectedWatchSessionId] = useState<string | null>(null)
  const [dismissedWatchSessionIds, setDismissedWatchSessionIds] = useState<string[]>(() => loadDismissedWatchSessions())
  const [deletedTombstones, setDeletedTombstones] = useState<DeletedWordTombstones>(() => loadDeletedWordTombstones())
  const [sessionStatusFilter, setSessionStatusFilter] = useState<SessionStatusFilter>('all')
  const [studyHubVisible, setStudyHubVisible] = useState(true)
  const [studyMode, setStudyMode] = useState<StudyMode>('Flashcards')
  const [listeningKind, setListeningKind] = useState<ListeningKind>('word')
  const [listeningDifficulty, setListeningDifficulty] = useState<ListeningDifficulty>('medium')
  const [studySize, setStudySize] = useState(10)
  const [studyPool, setStudyPool] = useState<PresetPool>('all')
  const [studyPoolTag, setStudyPoolTag] = useState('')
  const [studyCefrLevels, setStudyCefrLevels] = useState<CefrLevel[]>([...CEFR_LEVELS])
  const [studyStarting, setStudyStarting] = useState(false)
  const [studyStartError, setStudyStartError] = useState('')
  const [adaptiveScores, setAdaptiveScores] = useState<Record<string, AdaptiveWordScore>>(loadAdaptiveScores)
  const [reviewsPaused, setReviewsPaused] = useState(loadReviewsPaused)
  const [presets, setPresets] = useState<StudyPreset[]>(loadPresets)
  const [questionStartedAt, setQuestionStartedAt] = useState(Date.now)
  const [learningHubTab, setLearningHubTab] = useState<LearningHubTab>('new')
  const [selectedInboxIds, setSelectedInboxIds] = useState<string[]>([])
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>([])
  const [settings, setSettings] = useState<UserSettings>(loadSettings)
  const [learningGoals, setLearningGoals] = useState<LearningGoalsState>(() => loadLearningGoals(loadSettings().dailyGoalWords))
  const [settingsSection, setSettingsSection] = useState('General')
  const [translatorInput, setTranslatorInput] = useState('')
  const [translation, setTranslation] = useState('')
  const [translationLoading, setTranslationLoading] = useState(false)
  const [translationError, setTranslationError] = useState('')
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [importOptions, setImportOptions] = useState<ImportOptions>({
    restoreArchived: false,
    mergeExisting: true,
    importLearningData: true,
    importSessionsPresets: true,
    replaceSettings: false,
  })
  const [importFeedback, setImportFeedback] = useState('')
  const { user, loading: authLoading } = useAuth()
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => isWelcomeDismissed())
  const [syncToastOpen, setSyncToastOpen] = useState(false)
  const [nudgeRevision, setNudgeRevision] = useState(0)
  const prevSessionStatusRef = useRef<string | null>(null)
  const getAppState = useCallback((): AppStateParts => ({
    words,
    manualOrder,
    settings,
    adaptiveScores,
    reviewsPaused,
    sessions,
    presets,
    learningGoals,
    dismissedWatchSessions: dismissedWatchSessionIds,
    deletedWordIds: deletedTombstones.ids,
    deletedWordKeys: deletedTombstones.keys,
  }), [adaptiveScores, deletedTombstones, dismissedWatchSessionIds, learningGoals, manualOrder, presets, reviewsPaused, sessions, settings, words])
  const applyAppState = useCallback((state: AppStateParts) => {
    setWords(state.words)
    setManualOrder(state.manualOrder)
    setSettings(state.settings)
    setAdaptiveScores(state.adaptiveScores)
    setReviewsPaused(state.reviewsPaused)
    setSessions(state.sessions)
    setPresets(state.presets)
    setLearningGoals(state.learningGoals)
    setDismissedWatchSessionIds(state.dismissedWatchSessions)
    setDeletedTombstones({ ids: state.deletedWordIds, keys: state.deletedWordKeys })
  }, [])
  const handleFirstSyncSuccess = useCallback(() => {
    if (!shouldShowFirstSyncToast()) return
    markFirstSyncToastShown()
    setSyncToastOpen(true)
  }, [])
  const {
    status: syncStatus,
    pendingConflict,
    syncNow,
    resolveConflict,
  } = useCloudSync({
    getState: getAppState,
    applyState: applyAppState,
    enabled: Boolean(user),
    onFirstSyncSuccess: handleFirstSyncSuccess,
  })
  const closeMobileDrawer = useCallback(() => {
    if (isMobile) setSidebarOpen(false)
  }, [isMobile])

  useEffect(() => {
    if (!isMobile) return
    setSidebarOpen(false)
    setViewMode('grid')
  }, [isMobile])

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setPwaInstallPrompt(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  }, [])

  const handlePwaInstall = useCallback(async () => {
    if (!pwaInstallPrompt) return
    await pwaInstallPrompt.prompt()
    await pwaInstallPrompt.userChoice
    setPwaInstallPrompt(null)
    setPwaInstallVisible(false)
  }, [pwaInstallPrompt])

  const handleDismissPwaInstall = useCallback(() => {
    dismissPwaInstall()
    setPwaInstallVisible(false)
    setPwaInstallPrompt(null)
  }, [])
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
  const deletedTombstonesRef = useRef(deletedTombstones)
  deletedTombstonesRef.current = deletedTombstones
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
    void loadCatalogIndex()
      .then(() => setCatalogVersion((version) => version + 1))
      .catch(() => {})
    void loadListeningCatalog()
      .then(() => setCatalogVersion((version) => version + 1))
      .catch(() => {})
    void ensureExplorerFeed({ targetLanguage: settings.targetLanguage })
      .then(() => setCatalogVersion((version) => version + 1))
      .catch(() => {})
  }, [settings.targetLanguage])

  useEffect(() => {
    saveManualOrder(manualOrder)
  }, [manualOrder])

  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  useEffect(() => {
    if (page !== 'sessions') {
      setSelectedSessionId(null)
      return
    }

    setSelectedSessionId((current) => {
      if (current && sessions.some((session) => session.id === current)) return current
      return pickDefaultSessionId(sessions)
    })
  }, [page, sessions])

  useEffect(() => {
    saveDeletedWordTombstones(deletedTombstones)
  }, [deletedTombstones])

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

  useEffect(() => {
    if (!user) return
    notifyDataChanged()
  }, [user, words, manualOrder, settings, adaptiveScores, reviewsPaused, sessions, presets, learningGoals, dismissedWatchSessionIds])

  const activeWords = useMemo(
    () => words.filter((word) => !word.archived && !word.ephemeral),
    [words],
  )

  const dismissedWatchSessionSet = useMemo(
    () => new Set(dismissedWatchSessionIds),
    [dismissedWatchSessionIds],
  )

  useEffect(() => {
    if (page !== 'watch') {
      setSelectedWatchSessionId(null)
      return
    }

    const watchSessions = buildWatchSessions(
      activeWords,
      (word) => displayedMeaning(word, settings.targetLanguage),
      { dismissedIds: dismissedWatchSessionSet },
    )
    setSelectedWatchSessionId((current) => {
      if (current && watchSessions.some((session) => session.id === current)) return current
      return watchSessions[0]?.id ?? null
    })
  }, [activeWords, dismissedWatchSessionSet, page, settings.targetLanguage])

  useEffect(() => {
    if (page !== 'watch') return
    void syncExtensionWords({ keepFilter: true })
  }, [page])

  const archivedWords = useMemo(
    () => words.filter((word) => word.archived && !word.ephemeral),
    [words],
  )

  const orderedArchivedWords = useMemo(
    () => applyManualOrder(archivedWords, manualOrder),
    [archivedWords, manualOrder],
  )

  const orderedActiveWords = useMemo(
    () => applyManualOrder(activeWords, manualOrder),
    [activeWords, manualOrder],
  )

  const libraryWords = useMemo(() => {
    if (libraryFilter === 'archived') return orderedArchivedWords
    if (libraryFilter === 'favorites') return orderedActiveWords.filter((word) => word.favorite)
    return orderedActiveWords
  }, [libraryFilter, orderedActiveWords, orderedArchivedWords])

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
      const matchesOrigin = originFilter === 'all' || captureSourceOf(word) === originFilter
      const wordCefr = resolveCefrLevel(word.word, word.cefr)
      const matchesCefr = cefrFilter === 'All' || wordCefr === cefrFilter

      return matchesSearch && matchesSource && matchesTag && matchesLearning && matchesDate && matchesOrigin && matchesCefr
    })

    return filteredWords
  }, [cefrFilter, dateFilter, libraryWords, learningFilter, originFilter, search, sourceFilter, tagFilter])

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

  const selectedWord = selectedId
    ? orderedActiveWords.find((word) => word.id === selectedId) ?? words.find((word) => word.id === selectedId && !word.archived && !word.ephemeral) ?? null
    : null
  const selectedScore = selectedWord ? adaptiveScores[selectedWord.id] : undefined
  const selectedSessions = selectedWord ? sessions.filter((session) => session.wordIds.includes(selectedWord.id)) : []
  const explorerLibraryWord = useMemo(() => {
    const normalized = explorerQuery.trim().toLocaleLowerCase()
    if (!normalized) return undefined
    return words.find((word) => !word.ephemeral && word.word.toLocaleLowerCase() === normalized)
  }, [explorerQuery, words])
  const explorerContextWord = explorerLibraryWord ?? explorerPreviewWord ?? undefined
  const contextWord = page === 'sessions'
    ? undefined
    : contextSource === 'explorer'
      ? explorerContextWord
      : contextSource === 'library'
        ? (selectedWord ?? undefined)
        : undefined
  const contextIsPreview = Boolean(contextWord?.ephemeral)
  const contextWordScore = contextWord && !contextIsPreview ? adaptiveScores[contextWord.id] : undefined
  const contextWordSessions = contextWord && !contextIsPreview
    ? sessions.filter((session) => session.wordIds.includes(contextWord.id))
    : []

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
    contextWord?.examples.length,
    contextWord?.synonyms.length,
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

  const libraryCefrOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'All', label: t('filter.allLevels') },
    ...CEFR_LEVELS.map((level) => ({ value: level, label: level })),
  ], [t])

  const visibleTriageWords = useMemo(() => {
    if (learningHubTab !== 'new' && learningHubTab !== 'later') return []
    const query = search.trim().toLowerCase()
    return orderedActiveWords.filter((word) => {
      const status = word.inboxStatus ?? 'dismissed'
      return status === learningHubTab &&
        (!query || word.word.toLowerCase().includes(query) || word.meaning.toLowerCase().includes(query))
    })
  }, [learningHubTab, orderedActiveWords, search])

  useEffect(() => {
    const hashMatch = window.location.hash.match(/^#(?:learning|inbox)\/(new|later|due|weak|queue)$/)
    if (!hashMatch) return
    setPage('learning')
    setLearningHubTab(hashMatch[1] as LearningHubTab)
  }, [])

  const openAuthPage = useCallback(() => {
    setPage('auth')
    if (window.location.hash !== '#/login') {
      window.location.hash = '#/login'
    }
  }, [])

  const closeAuthPage = useCallback(() => {
    dismissWelcome()
    setWelcomeDismissed(true)
    setPage('library')
    if (window.location.hash === '#/login') {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  const continueAsGuest = useCallback(() => {
    dismissWelcome()
    setWelcomeDismissed(true)
    setPage('library')
  }, [])

  const openAccountSettings = useCallback(() => {
    setSettingsSection('Data & Storage')
    setPage('settings')
  }, [])

  useEffect(() => {
    const syncAuthFromHash = () => {
      if (window.location.hash === '#/login') {
        setPage('auth')
      }
    }

    syncAuthFromHash()
    window.addEventListener('hashchange', syncAuthFromHash)
    return () => window.removeEventListener('hashchange', syncAuthFromHash)
  }, [])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (page === 'settings' || page === 'import-export' || page === 'deleted-words') return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
        return
      }
      if (page === 'library' && event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }

    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [page])

  const currentSession = sessions.find((session) => session.id === currentSessionId)
  const isStudyRuntime = page === 'study' && !studyHubVisible && currentSession?.status === 'in-progress'

  useEffect(() => {
    if (authLoading || user) return
    recordGuestStartIfNeeded()
  }, [authLoading, user])

  useEffect(() => {
    const status = currentSession?.status ?? null
    if (!user && status === 'completed' && prevSessionStatusRef.current !== 'completed') {
      markStudyNudgePending()
      setNudgeRevision((value) => value + 1)
    }
    prevSessionStatusRef.current = status
  }, [currentSession?.status, user])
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
  const resolveStudyPoolWords = useCallback((
    pool: PresetPool,
    poolTag: string,
    cefrLevels: CefrLevel[] = studyCefrLevels,
  ) => {
    const cefrFilter = normalizeCefrLevels(cefrLevels)
    const base = resolvePoolWords(pool, poolTag, orderedActiveWords, queuedWords, mistakeWords)
    return filterStudyPoolWords(base, cefrFilter, studyMeaningOf)
  }, [mistakeWords, orderedActiveWords, queuedWords, studyCefrLevels, studyMeaningOf])
  const studyPoolWords = useMemo(
    () => (studyPool === 'catalog' ? [] : resolveStudyPoolWords(studyPool, studyPoolTag)),
    [resolveStudyPoolWords, studyPool, studyPoolTag],
  )
  const activeStudySourceWords = useMemo(() => {
    if (currentSession) {
      if (currentSession.pool === 'catalog') return currentSessionWords
      return resolveStudyPoolWords(
        currentSession.pool ?? studyPool,
        currentSession.poolTag ?? studyPoolTag,
        currentSession.cefrLevels ?? studyCefrLevels,
      )
    }
    return studyPoolWords
  }, [currentSession, currentSessionWords, resolveStudyPoolWords, studyCefrLevels, studyPool, studyPoolTag, studyPoolWords])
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
  const learningNavBadge = dueWords.length || inboxNewCount || weaknessCount
  const visibleQueueWords = useMemo(() => {
    const query = search.trim().toLowerCase()
    return queuedWords.filter((word) => (
      !query || word.word.toLowerCase().includes(query) || word.meaning.toLowerCase().includes(query)
    ))
  }, [queuedWords, search])
  const visibleDueWordsFiltered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return dueWords.filter((word) => (
      !query || word.word.toLowerCase().includes(query) || word.meaning.toLowerCase().includes(query)
    ))
  }, [dueWords, search])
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
        .map((word) => ({ id: word.id, label: word.word, hint: displayedMeaning(word, settings.targetLanguage) }))
    }

    if (page === 'learning') {
      if (learningHubTab === 'new' || learningHubTab === 'later') {
        return orderedActiveWords
          .filter((word) => (word.inboxStatus ?? 'dismissed') === learningHubTab)
          .filter(matchesWord)
          .slice(0, 6)
          .map((word) => ({ id: word.id, label: word.word, hint: displayedMeaning(word, settings.targetLanguage) }))
      }

      if (learningHubTab === 'queue') {
        return queuedWords
          .filter(matchesWord)
          .slice(0, 6)
          .map((word) => ({ id: word.id, label: word.word, hint: displayedMeaning(word, settings.targetLanguage) }))
      }

      if (learningHubTab === 'due') {
        return dueWords
          .filter(matchesWord)
          .slice(0, 6)
          .map((word) => ({ id: word.id, label: word.word, hint: displayedMeaning(word, settings.targetLanguage) }))
      }
    }

    return []
  }, [search, page, libraryWords, orderedActiveWords, learningHubTab, queuedWords, dueWords, settings.targetLanguage])
  const translatedWord = activeWords.find((word) => word.word.toLocaleLowerCase() === translatorInput.trim().toLocaleLowerCase())

  useEffect(() => {
    if (!selectedId) return
    const stillAvailable = words.some((word) => word.id === selectedId && !word.archived && !word.ephemeral)
    if (!stillAvailable) {
      setSelectedId(null)
      setContextSource((current) => (current === 'library' ? null : current))
    }
  }, [selectedId, words])

  useEffect(() => {
    setIsEditingNote(false)
    setPreviewedSynonym(null)
    setTabDirection(-1)
    setContextTab('overview')
    setTagInput('')
  }, [selectedId])

  useEffect(() => {
    if (page !== 'explorer') return
    setIsEditingNote(false)
    setPreviewedSynonym(null)
    setTabDirection(-1)
    setContextTab('overview')
    setTagInput('')
  }, [page, explorerQuery, explorerLibraryWord?.id, explorerPreviewWord?.id])

  useEffect(() => {
    if (page !== 'explorer') return

    const normalized = explorerQuery.trim()
    if (!normalized) {
      if (explorerMode === 'random') {
        const current = explorerRandomSession.history[explorerRandomSession.historyIndex]
        if (current) {
          const wordKey = current.catalogEntry.word
          const libraryWord = words.find((word) => !word.ephemeral && word.word.toLocaleLowerCase() === wordKey.toLocaleLowerCase())
          if (libraryWord) {
            setExplorerPreviewWord(null)
            setSelectedId(libraryWord.id)
            setContextSource('explorer')
            setContextPanelOpen(true)
            return
          }
          setExplorerPreviewWord((prev) => (
            prev?.word.toLocaleLowerCase() === wordKey.toLocaleLowerCase()
              ? prev
              : buildExplorerPreviewWord(wordKey)
          ))
          setContextSource('explorer')
          setContextPanelOpen(true)
          return
        }
      }
      setExplorerPreviewWord(null)
      setContextSource((current) => (current === 'explorer' ? null : current))
      return
    }

    const libraryWord = words.find((word) => !word.ephemeral && word.word.toLocaleLowerCase() === normalized.toLocaleLowerCase())
    if (libraryWord) {
      setExplorerPreviewWord(null)
      setSelectedId(libraryWord.id)
      setContextSource('explorer')
      setContextPanelOpen(true)
      return
    }

    setExplorerPreviewWord((current) => (
      current?.word.toLocaleLowerCase() === normalized.toLocaleLowerCase()
        ? current
        : buildExplorerPreviewWord(normalized)
    ))
    setContextSource('explorer')
    setContextPanelOpen(true)
  }, [page, explorerQuery, words, explorerMode, explorerRandomSession.history, explorerRandomSession.historyIndex])

  useEffect(() => {
    if (!explorerPreviewWord || !needsDictionaryEnrichment(explorerPreviewWord)) return

    const wordKey = explorerPreviewWord.word
    const wordId = explorerPreviewWord.id
    const controller = new AbortController()

    void fetchWordIntelligence(wordKey, controller.signal).then((intel) => {
      setExplorerPreviewWord((current) => {
        if (!current || current.id !== wordId) return current
        return {
          ...current,
          intelligenceFetched: true,
          examples: current.examples.length ? current.examples : intel?.examples ?? [],
          synonyms: current.synonyms.length ? current.synonyms : intel?.synonyms ?? [],
          pronunciation: current.pronunciation || intel?.pronunciation || '',
          partOfSpeech: current.partOfSpeech === 'word' && intel?.partOfSpeech ? intel.partOfSpeech : current.partOfSpeech,
          otherMeanings: current.otherMeanings?.length ? current.otherMeanings : intel?.otherMeanings ?? current.otherMeanings,
          detailedMeaning: current.detailedMeaning?.trim() ? current.detailedMeaning : intel?.detailedMeaning ?? current.detailedMeaning,
          meaning: current.meaning === wordKey && intel?.detailedMeaning ? intel.detailedMeaning : current.meaning,
        }
      })
    }).catch(() => {
      if (controller.signal.aborted) return
      setExplorerPreviewWord((current) => (
        current?.id === wordId ? { ...current, intelligenceFetched: true } : current
      ))
    })

    return () => controller.abort()
  }, [explorerPreviewWord?.id, explorerPreviewWord?.intelligenceFetched])

  useEffect(() => {
    if (!explorerPreviewWord) return
    if (settings.targetLanguage === 'English') return
    if (explorerPreviewWord.meaningTranslations?.[settings.targetLanguage]) return

    const wordKey = explorerPreviewWord.word
    const wordId = explorerPreviewWord.id
    const sourceMeaning = explorerPreviewWord.detailedMeaning?.trim()
      || explorerPreviewWord.meaning
      || wordKey
    const controller = new AbortController()

    void translateText({
      text: sourceMeaning,
      sourceLanguage: 'English',
      targetLanguage: settings.targetLanguage,
      signal: controller.signal,
    }).then((translated) => {
      setExplorerPreviewWord((current) => {
        if (!current || current.id !== wordId) return current
        return withLocalizedMeaning(current, settings.targetLanguage, translated)
      })
    }).catch(() => {
      if (controller.signal.aborted) return
    })

    return () => controller.abort()
  }, [explorerPreviewWord?.id, explorerPreviewWord?.meaningTranslations, settings.targetLanguage])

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
    ...new Set([
      selectedWord?.id,
      ...visibleWords.map((word) => word.id),
      ...currentSessionWords.map((word) => word.id),
      ...dueWords.map((word) => word.id),
    ].filter(Boolean)),
  ].sort().join('|')

  useEffect(() => {
    const targetLanguage = settings.targetLanguage
    const ids = meaningScopeKey ? meaningScopeKey.split('|') : []
    if (!ids.length || targetLanguage === 'English') return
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
            const formatted = formatMeaningText(translated, targetLanguage)
            setWords((currentWords) => currentWords.map((current) => (
              current.id === word.id
                ? withLocalizedMeaning({
                  ...current,
                  translation: formatted,
                  // A fallback meaning must be replaced with the real one,
                  // otherwise it keeps masking the translation in the UI.
                  meaning: isMeaningFallback(current.meaning) ? formatted : current.meaning,
                }, targetLanguage, formatted)
                : current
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
                ? { ...current, detailedMeaningTranslations: { ...current.detailedMeaningTranslations, [targetLanguage]: formatMeaningText(translated, targetLanguage) } }
                : current
            )))
          }

          const withDetails = wordsRef.current.find((candidate) => candidate.id === word.id) ?? latest
          if (needsOtherMeaningsTranslation(withDetails, targetLanguage)) {
            const sourceMeanings = withDetails.otherMeanings?.filter(Boolean) ?? []
            const translatedMeanings: string[] = []
            for (const meaning of sourceMeanings) {
              translatedMeanings.push(formatMeaningText(await translateText({
                text: meaning,
                sourceLanguage,
                targetLanguage,
                signal: controller.signal,
              }), targetLanguage))
            }
            if (controller.signal.aborted) return
            setWords((currentWords) => currentWords.map((current) => (
              current.id === word.id
                ? { ...current, otherMeaningTranslations: { ...current.otherMeaningTranslations, [targetLanguage]: translatedMeanings } }
                : current
            )))
          }
        } catch (error) {
          if (controller.signal.aborted) return
          if (import.meta.env.DEV) {
            console.warn('[WordListener] meaning translation failed', word.word, error)
          }
        }
      }
    })()

    return () => {
      controller.abort()
    }
  }, [meaningScopeKey, settings.targetLanguage])

  function selectWord(id: string) {
    if (selectedId === id) {
      setSelectedId(null)
      setContextSource(null)
      return
    }
    setSelectedId(id)
    setContextSource('library')
    setContextPanelOpen(true)
  }

  function previewExplorerContextWord(word: string) {
    const normalized = word.trim()
    if (!normalized) return

    const libraryWord = words.find((candidate) => (
      !candidate.ephemeral
      && !candidate.archived
      && candidate.word.toLocaleLowerCase() === normalized.toLocaleLowerCase()
    ))
    if (libraryWord) {
      setExplorerPreviewWord(null)
      setSelectedId(libraryWord.id)
    } else {
      setExplorerPreviewWord(buildExplorerPreviewWord(normalized))
    }
    setContextSource('explorer')
    setContextPanelOpen(true)
  }

  function selectExplorerWord(word: string) {
    const normalized = word.trim()
    if (!normalized) return

    if (explorerQuery.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase()) {
      setExplorerQuery('')
      setExplorerPreviewWord(null)
      setContextSource(null)
      const libraryWord = words.find((candidate) => (
        !candidate.ephemeral
        && !candidate.archived
        && candidate.word.toLocaleLowerCase() === normalized.toLocaleLowerCase()
      ))
      if (libraryWord?.id === selectedId) {
        setSelectedId(null)
      }
      return
    }

    setExplorerQuery(normalized)
    setContextSource('explorer')
  }

  function selectSession(id: string) {
    setSelectedSessionId((current) => (current === id ? null : id))
    setContextPanelOpen(true)
  }

  function syncExtensionDeletes(ids: string[]) {
    const keys = extensionWordsToDelete(wordsRef.current, ids)
    if (!keys.length) return
    void requestExtensionDelete(keys)
  }

  function liftTombstones(records: Pick<WordRecord, 'id' | 'word'>[]) {
    if (!records.length) return
    setDeletedTombstones((current) => liftTombstonesForWords(current, records))
  }

  function softDeleteWords(ids: string[], from: DeletedFrom) {
    if (!ids.length) return
    syncExtensionDeletes(ids)
    setWords((currentWords) => softDeleteByIds(currentWords, ids, from))
    setSelectedLibraryIds((current) => current.filter((id) => !ids.includes(id)))
    if (selectedId && ids.includes(selectedId)) {
      const nextId = visibleWords.find((word) => word.id !== selectedId && !ids.includes(word.id))?.id ?? null
      setSelectedId(nextId)
      setContextSource(nextId ? 'library' : null)
    }
  }

  function restoreDeletedWords(ids: string[], extra?: Partial<WordRecord>) {
    if (!ids.length) return
    const records = wordsRef.current.filter((word) => ids.includes(word.id))
    liftTombstones(records)
    setWords((currentWords) => {
      const restored = restoreDeletedByIds(currentWords, ids)
      if (!extra || !Object.keys(extra).length) return restored
      const idSet = new Set(ids)
      return restored.map((word) => {
        if (!idSet.has(word.id)) return word
        const next = { ...word, ...extra, archived: false }
        delete next.deletedAt
        delete next.deletedFrom
        return next
      })
    })
  }

  function permanentlyDeleteWords(ids: string[]) {
    if (!ids.length) return
    const removed = wordsRef.current.filter((word) => ids.includes(word.id))
    if (!removed.length) return
    syncExtensionDeletes(ids)
    setDeletedTombstones((current) => addTombstones(current, removed))
    const result = permanentlyDeleteByIds(wordsRef.current, ids)
    setWords(result.words)
    setManualOrder((current) => dropManualOrderIds(current, ids))
    setAdaptiveScores((current) => dropAdaptiveScores(current, ids))
    setSelectedLibraryIds((current) => current.filter((id) => !ids.includes(id)))
    if (selectedId && ids.includes(selectedId)) {
      setSelectedId(null)
      setContextSource(null)
    }
  }

  function updateWord(id: string, update: Partial<WordRecord>) {
    if (update.archived === true) {
      const from = isDeletedFrom(update.deletedFrom) ? update.deletedFrom : 'library'
      softDeleteWords([id], from)
      return
    }
    if (update.archived === false) {
      const extra = { ...update }
      delete extra.archived
      delete extra.deletedAt
      delete extra.deletedFrom
      restoreDeletedWords([id], extra)
      return
    }
    setWords((currentWords) =>
      currentWords.map((word) => (word.id === id ? { ...word, ...update } : word)),
    )
  }

  function updateWordsByIds(ids: string[], update: Partial<WordRecord> | ((word: WordRecord) => Partial<WordRecord>)) {
    const idSet = new Set(ids)
    const archiveIds = typeof update === 'function'
      ? ids.filter((id) => {
          const word = wordsRef.current.find((entry) => entry.id === id)
          return Boolean(word && update(word).archived === true)
        })
      : update.archived === true ? ids : []
    const restoreIds = typeof update === 'function'
      ? ids.filter((id) => {
          const word = wordsRef.current.find((entry) => entry.id === id)
          return Boolean(word && update(word).archived === false)
        })
      : update.archived === false ? ids : []
    if (archiveIds.length) {
      softDeleteWords(archiveIds, 'library')
      return
    }
    if (restoreIds.length) {
      restoreDeletedWords(restoreIds)
      return
    }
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
    softDeleteWords(ids, 'library-bulk')
    setSelectedLibraryIds([])
  }

  function bulkRestoreLibrary() {
    if (!selectedLibraryIds.length) return
    restoreDeletedWords(selectedLibraryIds)
    setSelectedLibraryIds([])
  }

  function removeWatchSession(sessionId: string) {
    removeWatchSessions([sessionId])
  }

  function removeWatchSessions(sessionIds: string[]) {
    if (!sessionIds.length) return
    setDismissedWatchSessionIds((current) => {
      const next = dismissWatchSessions(current, sessionIds)
      saveDismissedWatchSessions(next)
      return next
    })
    setSelectedWatchSessionId((current) => (current && sessionIds.includes(current) ? null : current))
  }

  function archiveWatchSession(session: WatchSession) {
    archiveWatchSessions([session])
  }

  function archiveWatchSessions(sessions: WatchSession[]) {
    const ids = sessions.flatMap((session) => session.words.map((entry) => entry.id))
    if (!ids.length) return
    softDeleteWords(ids, 'watch-session')
    const removedIds = new Set(sessions.map((session) => session.id))
    setSelectedWatchSessionId((current) => (current && removedIds.has(current) ? null : current))
  }

  function archiveWatchWords(wordIds: string[]) {
    if (!wordIds.length) return
    const excluding = new Set(wordIds)
    softDeleteWords(wordIds, 'watch-word')
    setSelectedWatchSessionId((current) => {
      if (!current) return current
      return watchSessionHasRemainingWords(wordsRef.current, current, excluding) ? current : null
    })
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
    liftTombstones([newWord])
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setContextSource('library')
  }

  async function handleAddWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const word = String(formData.get('word') ?? '').trim()

    if (!word) return

    const existingWord = words.find((candidate) => candidate.word.toLocaleLowerCase() === word.toLocaleLowerCase())
    if (existingWord) {
      if (existingWord.archived) updateWord(existingWord.id, { archived: false })
      setSelectedId(existingWord.id)
      setContextSource('library')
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
    newWord.translation = formatMeaningText(meaning, settings.targetLanguage)

    liftTombstones([newWord])
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setContextSource('library')
    setIsAddFormOpen(false)
    setIsAddingWord(false)
  }

  function updateSettings(update: Partial<UserSettings>) {
    setSettings((currentSettings) => {
      const next = { ...currentSettings, ...update }
      if (update.dailyGoalWords) {
        const synced = syncDailyGoal(learningGoals, update.dailyGoalWords)
        setLearningGoals(synced)
        saveLearningGoals(synced)
      }
      return next
    })
  }

  function handleResetSettings() {
    setSettings(resetSettings())
    const resetGoals = loadLearningGoals(defaultSettings.dailyGoalWords)
    setLearningGoals(resetGoals)
    saveLearningGoals(resetGoals)
  }

  async function syncExtensionWords(options?: { keepFilter?: boolean; origin?: OriginFilter; silent?: boolean; timeoutMs?: number }) {
    setExtensionLoading(true)
    setExtensionError('')
    try {
      const extensionWords = await requestExtensionWords(options?.timeoutMs ?? 5000)
      const result = mergeExtensionWords(wordsRef.current, extensionWords)
      const words = applyTombstonesToWords(result.words, deletedTombstonesRef.current)
      const importedIds = result.importedIds.filter((id) => words.some((word) => word.id === id))
      setWords(words)
      setManualOrder((currentOrder) => [
        ...importedIds,
        ...currentOrder.filter((id) => !importedIds.includes(id)),
      ])
      if (importedIds.length) {
        const restoredSessionIds = importedIds.flatMap((id) => {
          const word = result.words.find((entry) => entry.id === id)
          if (!word) return []
          const sessionId = watchSessionIdForWord(word)
          return sessionId ? [sessionId] : []
        })
        if (restoredSessionIds.length) {
          setDismissedWatchSessionIds((current) => {
            const next = restoreDismissedWatchSessions(current, restoredSessionIds)
            saveDismissedWatchSessions(next)
            return next
          })
        }
      }
      if (!options?.keepFilter) setOriginFilter(options?.origin ?? 'extension')
      if (!extensionWords.length && !options?.silent) setExtensionError(t('ext.none'))
    } catch (error: unknown) {
      if (!options?.silent) {
        setExtensionError(error instanceof ExtensionBridgeError && error.code === 'reloaded' ? t('ext.reloaded') : t('ext.fail'))
      }
    } finally {
      setExtensionLoading(false)
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeToFlowWordSaved((rawWord) => {
      const result = mergeExtensionWords(wordsRef.current, [rawWord])
      const nextWords = applyTombstonesToWords(result.words, deletedTombstonesRef.current)
      setWords(nextWords)
      if (result.importedIds.length) {
        setManualOrder((currentOrder) => [
          ...result.importedIds,
          ...currentOrder.filter((id) => !result.importedIds.includes(id)),
        ])
      }
      setExtensionError('')
    })

    // Existing Flow saves should also appear when the library tab is opened.
    void syncExtensionWords({ keepFilter: true, silent: true, timeoutMs: 1500 })
    return unsubscribe
  }, [])

  function handleOriginFilterClick(next: Exclude<OriginFilter, 'all'>) {
    if (originFilter === next) {
      setOriginFilter('all')
      return
    }
    setOriginFilter(next)
    void syncExtensionWords({ keepFilter: true })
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
      const index = visibleTriageWords.findIndex((word) => word.id === selectedId)
      nextId = visibleTriageWords.find((word, wordIndex) => wordIndex > index && !ids.includes(word.id))?.id
        ?? [...visibleTriageWords.slice(0, Math.max(index, 0))].reverse().find((word) => !ids.includes(word.id))?.id
        ?? null
    }

    updateInboxStatus(ids, status)
    if (selectedIsAffected) {
      setSelectedId(nextId)
      setContextSource(nextId ? 'library' : null)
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
      currentIds.length === visibleTriageWords.length ? [] : visibleTriageWords.map((word) => word.id),
    )
  }

  function studySessionTitle(pool: PresetPool) {
    if (pool === 'queued') return t('sessionTitle.queue')
    if (pool === 'mistakes') return t('sessionTitle.mistakes')
    if (pool === 'catalog') return t('sessionTitle.catalog')
    return t('sessionTitle.library')
  }

  async function beginStudySession(
    mode = studyMode,
    size = studySize,
    pool = studyPool,
    title?: string,
    wordOverride?: string[],
    poolTag = studyPoolTag,
    cefrLevelsOverride?: CefrLevel[],
    isDailyReview = false,
    startListeningKind: ListeningKind = 'word',
  ) {
    const activeSessions = sessions.filter((session) => session.status === 'in-progress')
    if (activeSessions.length >= MAX_ACTIVE_SESSIONS) {
      setStudyStartError(t('study.sessionLimit', { max: MAX_ACTIVE_SESSIONS }))
      setPage('study')
      setStudyHubVisible(true)
      return
    }

    const selectedCefr = cefrLevelsOverride ?? studyCefrLevels
    const storedCefr = normalizeCefrLevels(selectedCefr) ?? undefined
    const paragraphListening = mode === 'Listening' && startListeningKind === 'paragraph' && !isDailyReview && !wordOverride

    if (paragraphListening) {
      const excludeIds = sessions
        .map((session) => session.passageId)
        .filter((id): id is string => Boolean(id))
      const passageLevel = difficultyToCefr(listeningDifficulty)
      const passage = pickPassage([passageLevel], excludeIds)
      if (!passage) {
        setStudyStartError(t('study.noPassage'))
        setPage('study')
        setStudyHubVisible(true)
        return
      }
      const questionIds = passage.questions.map((question) => passageQuestionId(passage.id, question.id))
      const session = createStudySession(
        questionIds,
        passage.title,
        mode,
        pool,
        undefined,
        [passageLevel],
        false,
        { listeningKind: 'paragraph', passageId: passage.id, questionIds },
      )
      setStudyStartError('')
      setSessions((currentSessions) => [session, ...currentSessions])
      setCurrentSessionId(session.id)
      setStudyHubVisible(false)
      setPage('study')
      return
    }

    if (pool === 'tag' && !poolTag) {
      setStudyStartError(t('study.noTag'))
      setPage('study')
      return
    }

    if (pool === 'catalog' && !wordOverride && !selectedCefr.length) {
      setStudyStartError(t('study.noCefr'))
      setPage('study')
      setStudyHubVisible(true)
      return
    }

    let quizablePool: WordRecord[]

    if (pool === 'catalog' && !wordOverride) {
      setStudyStarting(true)
      setStudyStartError('')
      try {
        quizablePool = await prepareCatalogStudyPool(
          selectedCefr,
          size,
          wordsRef.current,
          settings.targetLanguage,
          studyMeaningOf,
        )
        const ephemeral = quizablePool.filter((word) => word.ephemeral)
        if (ephemeral.length) {
          setWords((currentWords) => [...ephemeral, ...currentWords])
        }
      } catch {
        setStudyStartError(t('study.noCatalog'))
        setPage('study')
        setStudyHubVisible(true)
        return
      } finally {
        setStudyStarting(false)
      }
    } else {
      quizablePool = resolveStudyPoolWords(pool, poolTag, selectedCefr)
    }

    if (!wordOverride && !validateMinPool(quizablePool.length)) {
      setStudyStartError(pool === 'catalog' ? t('study.noCatalog') : t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
      setPage('study')
      setStudyHubVisible(true)
      return
    }

    let sessionSize = size
    if (mode === 'Match Game' && !wordOverride) {
      const maxRounds = Math.floor(quizablePool.length / 4) * 4
      sessionSize = Math.max(4, Math.min(Math.floor(size / 4) * 4, maxRounds))
      if (sessionSize < 4) {
        setStudyStartError(pool === 'catalog' ? t('study.noCatalog') : t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
        setPage('study')
        setStudyHubVisible(true)
        return
      }
    }

    const wordIds = wordOverride ?? shuffle(quizablePool).slice(0, sessionSize).map((word) => word.id)
    if (!wordIds.length) {
      setStudyStartError(pool === 'catalog' ? t('study.noCatalog') : t('study.noPool', { pool: t(`pool.${pool}` as MessageKey) }))
      setPage('study')
      setStudyHubVisible(true)
      return
    }

    const session = createStudySession(
      wordIds,
      title ?? studySessionTitle(pool),
      mode,
      pool,
      poolTag || undefined,
      storedCefr,
      isDailyReview,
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

  function openQueuedStudy() {
    setStudyPool('queued')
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
    if (isParagraphListening(currentSession)) {
      const updatedSession = answerQuestion(currentSession, correct, responseMs, correct ? 1 : 0, 'listening')
      setSessions((currentSessions) => currentSessions.map((session) => session.id === updatedSession.id ? updatedSession : session))
      setQuestionStartedAt(Date.now())
      return
    }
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
    const nextGoals = recordWordsStudied(learningGoals, 1, settings.dailyGoalWords)
    setLearningGoals(nextGoals)
    saveLearningGoals(nextGoals)
  }

  function answerSrsQuestion(rating: SrsRating, exercise: ExerciseType = 'meaning') {
    if (!currentSession) return
    const currentWordId = currentSession.wordIds[currentSession.currentIndex]
    const responseMs = Date.now() - questionStartedAt
    const scoreResult = currentWordId
      ? recordSrsRating(adaptiveScores, {
        wordId: currentWordId,
        rating,
        exercise,
        responseMs,
      })
      : null
    if (scoreResult) setAdaptiveScores(scoreResult.scores)
    const updatedSession = answerQuestion(
      currentSession,
      scoreResult?.correct ?? false,
      responseMs,
      scoreResult?.score ?? 0,
      exercise,
    )
    setSessions((currentSessions) => currentSessions.map((session) => session.id === updatedSession.id ? updatedSession : session))
    setQuestionStartedAt(Date.now())
    const nextGoals = recordWordsStudied(learningGoals, 1, settings.dailyGoalWords)
    setLearningGoals(nextGoals)
    saveLearningGoals(nextGoals)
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

  function deleteSessions(sessionIds: string[]) {
    if (!sessionIds.length) return
    const ids = new Set(sessionIds)
    setSessions((currentSessions) => currentSessions.filter((session) => !ids.has(session.id)))
    if (selectedSessionId && ids.has(selectedSessionId)) {
      setSelectedSessionId(null)
    }
    if (currentSessionId && ids.has(currentSessionId)) {
      setCurrentSessionId(null)
      setStudyHubVisible(true)
    }
  }

  function deleteAllSessions() {
    setSessions([])
    setSelectedSessionId(null)
    setCurrentSessionId(null)
    setStudyHubVisible(true)
  }

  function dismissWeaknesses(items: Array<{ wordId: string; exercise: ExerciseType }>) {
    if (!items.length) return
    setAdaptiveScores((currentScores) => clearExerciseWeaknesses(currentScores, items))
  }

  function createStudyPreset() {
    const name = window.prompt(t('study.presetName'), t('study.presetDefault'))
    if (name === null) return
    const preset = createPreset(
      name,
      studyPool,
      studyMode,
      studySize,
      studyPoolTag || undefined,
      normalizeCefrLevels(studyCefrLevels) ?? undefined,
    )
    setPresets((currentPresets) => [...currentPresets, preset])
  }

  function duplicatePreset(preset: StudyPreset) {
    setPresets((currentPresets) => [...currentPresets, createPreset(
      `${preset.name} Copy`,
      preset.pool,
      preset.mode,
      preset.size,
      preset.tag,
      preset.cefrLevels,
    )])
  }

  function toggleStudyCefrLevel(level: CefrLevel) {
    setStudyCefrLevels((current) => {
      if (current.includes(level)) {
        if (current.length === 1) return current
        return current.filter((candidate) => candidate !== level)
      }
      return CEFR_LEVELS.filter((candidate) => current.includes(candidate) || candidate === level)
    })
  }

  function updatePreset(id: string, update: Partial<StudyPreset>) {
    setPresets((currentPresets) => currentPresets.map((preset) => preset.id === id ? { ...preset, ...update } : preset))
  }

  function deletePreset(id: string) {
    setPresets((currentPresets) => currentPresets.filter((preset) => preset.id !== id))
  }

  function beginDailyReview(mode: StudyMode = 'Flashcards', wordIds = dueWords.map((word) => word.id)) {
    if (!wordIds.length) return
    beginStudySession(mode, wordIds.length, 'all', t('sessionTitle.review'), wordIds, studyPoolTag, studyCefrLevels, true)
  }

  function saveTranslatedWord() {
    const word = translatorInput.trim()
    if (!word || !translation) return

    const existingWord = words.find((candidate) => candidate.word.toLocaleLowerCase() === word.toLocaleLowerCase())
    if (existingWord) {
      if (existingWord.archived) updateWord(existingWord.id, { archived: false })
      setSelectedId(existingWord.id)
      setContextSource('library')
      setPage('library')
      return
    }

    const newWord = withLocalizedMeaning(createWordRecord({ word, meaning: translation, source: '', cefr: resolveCefrLevel(word) as WordRecord['cefr'] | undefined }), settings.targetLanguage, translation)
    newWord.translation = formatMeaningText(translation, settings.targetLanguage)
    liftTombstones([newWord])
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setContextSource('library')
    setPage('library')
  }

  function saveExplorerWord(entry: ExplorerEntry) {
    const existingWord = words.find((word) => word.word.toLocaleLowerCase() === entry.word.toLocaleLowerCase())
    if (existingWord) {
      if (existingWord.archived) updateWord(existingWord.id, { archived: false })
      setSelectedId(existingWord.id)
      setExplorerPreviewWord(null)
      setContextSource('library')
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
      meaningTranslations: { English: formatMeaningText(entry.meaning, 'English') },
      examples: entry.examples,
      synonyms: entry.synonyms,
      inboxStatus: 'new',
    })
    liftTombstones([newWord])
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
    setSelectedId(newWord.id)
    setExplorerPreviewWord(null)
    setContextSource('library')
  }

  function saveExplorerPreviewWord(word: WordRecord) {
    saveExplorerWord({
      word: word.word,
      pronunciation: word.pronunciation,
      partOfSpeech: word.partOfSpeech,
      meaning: word.detailedMeaning?.trim() || word.meaning,
      examples: word.examples,
      synonyms: word.synonyms,
    })
  }

  function addReadingWordToInbox(word: string) {
    const normalized = word.trim().toLocaleLowerCase()
    if (!normalized) return
    const existing = words.find((candidate) => candidate.word.toLocaleLowerCase() === normalized)
    if (existing) {
      if (existing.archived) updateWord(existing.id, { archived: false, inboxStatus: 'new' })
      else if ((existing.inboxStatus ?? 'dismissed') === 'dismissed') updateWord(existing.id, { inboxStatus: 'new' })
      return
    }
    const newWord = withLocalizedMeaning(
      createWordRecord({ word: normalized, meaning: '', source: 'Reading mode', cefr: resolveCefrLevel(normalized) as WordRecord['cefr'] | undefined }),
      settings.targetLanguage,
      '',
    )
    newWord.inboxStatus = 'new'
    liftTombstones([newWord])
    setWords((currentWords) => [newWord, ...currentWords])
    setManualOrder((currentOrder) => [newWord.id, ...currentOrder])
  }

  function addPackWordsToInbox(packWords: string[], source: string, cefr?: CefrLevel) {
    const additions: WordRecord[] = []
    for (const rawWord of packWords) {
      const normalized = rawWord.trim().toLocaleLowerCase()
      if (!normalized) continue
      const existing = words.find((candidate) => candidate.word.toLocaleLowerCase() === normalized)
      if (existing) {
        if (existing.archived) updateWord(existing.id, { archived: false, inboxStatus: 'new', source })
        else if ((existing.inboxStatus ?? 'dismissed') === 'dismissed') updateWord(existing.id, { inboxStatus: 'new', source })
        continue
      }
      const newWord = withLocalizedMeaning(
        createWordRecord({
          word: normalized,
          meaning: '',
          source,
          cefr: (cefr ?? resolveCefrLevel(normalized)) as WordRecord['cefr'] | undefined,
        }),
        settings.targetLanguage,
        '',
      )
      newWord.inboxStatus = 'new'
      additions.push(newWord)
    }
    if (!additions.length) return
    liftTombstones(additions)
    setWords((currentWords) => [...additions, ...currentWords])
    setManualOrder((currentOrder) => [...additions.map((word) => word.id), ...currentOrder])
  }

  function unsaveExplorerWord(word: string) {
    const normalized = word.trim().toLocaleLowerCase()
    const existingWord = words.find((candidate) => candidate.word.toLocaleLowerCase() === normalized)
    if (!existingWord || existingWord.archived) return
    updateWord(existingWord.id, { archived: true })
    if (selectedId === existingWord.id) {
      setSelectedId(null)
      setContextSource(null)
    }
  }

  const isStudyWordInLibrary = useCallback((word: WordRecord) => (
    activeWords.some((candidate) => candidate.word.toLocaleLowerCase() === word.word.toLocaleLowerCase())
  ), [activeWords])

  function saveStudyWordToLibrary(word: WordRecord) {
    const libraryMatch = activeWords.find(
      (candidate) => candidate.word.toLocaleLowerCase() === word.word.toLocaleLowerCase(),
    )
    if (libraryMatch) {
      setSelectedId(libraryMatch.id)
      setContextSource('library')
      return
    }

    const storedWord = words.find((candidate) => candidate.id === word.id) ?? word
    updateWord(storedWord.id, {
      ephemeral: false,
      archived: false,
      inboxStatus: storedWord.inboxStatus ?? 'new',
      source: storedWord.source === 'Catalog Study' ? 'Study' : storedWord.source,
    })
    setManualOrder((currentOrder) => (
      currentOrder.includes(storedWord.id) ? currentOrder : [storedWord.id, ...currentOrder]
    ))
    setSelectedId(storedWord.id)
    setContextSource('library')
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

  const exportContext = useMemo<ExportContext>(() => ({
    words,
    manualOrder,
    visibleWords,
    selectedIds: selectedLibraryIds,
    settings,
    adaptiveScores,
    reviewsPaused,
    sessions,
    presets,
  }), [words, manualOrder, visibleWords, selectedLibraryIds, settings, adaptiveScores, reviewsPaused, sessions, presets])

  async function handleExport(scope: ExportScope, format: ExportFormat, include: ExportIncludeFlags) {
    return buildExportContent(format, scope, include, exportContext)
  }

  async function handleImportFile(file: File) {
    const text = await file.text()
    const parsed = parseBackupJson(text)
    if (parsed.error || !parsed.backup) {
      setImportPreview({ items: [], error: parsed.error ?? 'invalid_format' })
      setImportFeedback('')
      return
    }

    setImportPreview(previewBackupImport(parsed.backup, words, {
      mergeExisting: importOptions.mergeExisting,
      restoreArchived: importOptions.restoreArchived,
    }))
    setImportFeedback('')
  }

  function handleImportOptionsChange(nextOptions: ImportOptions) {
    setImportOptions(nextOptions)
    if (!importPreview?.bundle) return
    setImportPreview(previewBackupImport(importPreview.bundle, words, {
      mergeExisting: nextOptions.mergeExisting,
      restoreArchived: nextOptions.restoreArchived,
    }))
  }

  function handleImport() {
    if (!importPreview) return

    const result = applyBackupImport(importPreview, {
      words,
      manualOrder,
      settings,
      adaptiveScores,
      reviewsPaused,
      sessions,
      presets,
    }, importOptions)

    setWords(result.words)
    setManualOrder(result.manualOrder)
    const recaptured = result.words.filter((word) => result.addedIds.includes(word.id) || result.restoredIds.includes(word.id))
    liftTombstones(recaptured)
    if (result.adaptiveScores) setAdaptiveScores(result.adaptiveScores)
    if (typeof result.reviewsPaused === 'boolean') {
      setReviewsPaused(result.reviewsPaused)
      saveReviewsPaused(result.reviewsPaused)
    }
    if (result.sessions) setSessions(result.sessions)
    if (result.presets) setPresets(result.presets)
    if (result.settings) setSettings(result.settings)

    setImportFeedback(t('import.feedback', {
      added: result.addedIds.length,
      wordLabel: result.addedIds.length === 1 ? t('import.word') : t('import.words'),
      restored: result.restoredIds.length ? t('import.restored', { count: result.restoredIds.length }) : '',
      merged: result.mergedIds.length ? t('import.mergedCount', { count: result.mergedIds.length }) : '',
    }))
  }

  function startWatchStudy(wordIds: string[]) {
    if (!wordIds.length) return
    void beginStudySession('Flashcards', wordIds.length, 'all', t('watch.studyTitle'), wordIds)
  }

  const isSettingsPage = page === 'settings' || page === 'import-export'
  const isDeletedWordsPage = page === 'deleted-words'
  const isDetailPage = page === 'detail'
  const isLearningPage = page === 'learning'
  const isStudyPage = page === 'study'
  const isSessionsPage = page === 'sessions'
  const isWatchPage = page === 'watch'
  const selectedSession = isSessionsPage
    ? sessions.find((session) => session.id === selectedSessionId) ?? null
    : null
  const isTranslatorPage = page === 'translator'
  const isExplorerPage = page === 'explorer'
  const isLibraryPage = page === 'library'
  const hasActiveLibraryFilters = libraryFilter === 'favorites' || libraryFilter === 'archived'
    || originFilter !== 'all'
    || sourceFilter !== 'All'
    || tagFilter !== 'All'
    || learningFilter !== 'All'
    || dateFilter !== 'all'
    || cefrFilter !== 'All'

  const isLibraryTrulyEmpty = activeWords.length === 0 && !search && !hasActiveLibraryFilters

  const extensionWordCount = useMemo(
    () => activeWords.filter((word) => word.origin === 'extension').length,
    [activeWords],
  )

  const syncStatusLabel = useMemo(() => {
    if (!user) return undefined
    if (syncStatus.state === 'syncing') return t('sync.syncing')
    if (syncStatus.state === 'offline') return t('sync.offline')
    if (syncStatus.error) return t('sync.error')
    if (syncStatus.lastSyncedAt) {
      const time = new Intl.DateTimeFormat(localeTag(settings.siteLanguage), {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(syncStatus.lastSyncedAt))
      return t('sync.lastSynced', { time })
    }
    return t('sync.never')
  }, [settings.siteLanguage, syncStatus.error, syncStatus.lastSyncedAt, syncStatus.state, t, user])

  const showWelcome = !authLoading && !user && !welcomeDismissed && page !== 'auth'

  const conflictPreview = useMemo(() => {
    if (!pendingConflict) return null
    return buildConflictPreview(getAppState(), pendingConflict.payload)
  }, [getAppState, pendingConflict])

  const activeNudge = useMemo(() => {
    void nudgeRevision
    if (user || isStudyRuntime || showWelcome) return null
    return resolveActiveNudge({
      activeWordCount: activeWords.length,
      extensionWordCount,
    })
  }, [activeWords.length, extensionWordCount, isStudyRuntime, nudgeRevision, showWelcome, user])

  const mobileNavActive = useMemo<MobileNavTab>(() => {
    if (isStudyPage) return 'study'
    if (isLearningPage) return 'inbox'
    if (isExplorerPage) return 'explorer'
    if (isLibraryPage && libraryFilter === 'all') return 'library'
    return 'more'
  }, [isExplorerPage, isLearningPage, isLibraryPage, isStudyPage, libraryFilter])

  const showMobileChrome = isMobile && !isStudyRuntime && !showWelcome && page !== 'auth'
  const showPwaInstallBanner = showMobileChrome && pwaInstallVisible && Boolean(pwaInstallPrompt)

  if (authLoading) {
    return (
      <I18nProvider language={settings.siteLanguage}>
        <section className="auth-page auth-page--loading" aria-busy="true">
          <div className="auth-shell">
            <div className="auth-brand">
              <img src={logoIcon} alt="" className="auth-logo" />
              <h1>{t('auth.heroTitle')}</h1>
              <p className="auth-hero-copy">{t('auth.loading')}</p>
            </div>
          </div>
        </section>
      </I18nProvider>
    )
  }

  if (page === 'auth') {
    return (
      <I18nProvider language={settings.siteLanguage}>
        <AuthPage onBack={closeAuthPage} />
      </I18nProvider>
    )
  }

  if (showWelcome) {
    return (
      <I18nProvider language={settings.siteLanguage}>
        <WelcomeGate
          onSignIn={openAuthPage}
          onContinueGuest={continueAsGuest}
        />
      </I18nProvider>
    )
  }

  return (
    <I18nProvider language={settings.siteLanguage}>
    <div
      className={`app-shell${sidebarOpen ? '' : ' sidebar-collapsed'}${contextPanelOpen ? '' : ' context-collapsed'}${isStudyRuntime ? ' study-focus' : ''}${isMobile ? ' mobile-layout' : ''}${isMobile && sidebarOpen ? ' sidebar-drawer-open' : ''}${isMobile && contextPanelOpen ? ' mobile-context-open' : ''}`}
      style={{
        '--sidebar-width': sidebarOpen ? `${panelLayout.sidebarWidth}px` : '0px',
        '--context-width': contextPanelOpen ? `${panelLayout.contextWidth}px` : '0px',
      } as CSSProperties}
    >
      {isMobile && sidebarOpen && (
        <button
          type="button"
          className="mobile-drawer-backdrop"
          aria-label={t('aria.closeSidebar')}
          onClick={closeMobileDrawer}
        />
      )}
      {isMobile && contextPanelOpen && (
        <button
          type="button"
          className="mobile-context-backdrop"
          aria-label={t('aria.collapseContext')}
          onClick={() => setContextPanelOpen(false)}
        />
      )}
      <aside className="sidebar" aria-hidden={!sidebarOpen && !isMobile}>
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
              {section.label && <p className="nav-section-label">{t(section.label === 'Settings' ? 'nav.sectionSettings' : section.label === 'Learning' ? 'nav.sectionLearning' : `nav.${section.label}` as MessageKey)}</p>}
              {section.items.map((item) => (
                <button
                  className={`nav-item ${item.label === 'Library' && page === 'library' && libraryFilter === 'all' || item.label === 'Favorites' && page === 'library' && libraryFilter === 'favorites' || item.label === 'Inbox' && isLearningPage || item.label === 'Study' && isStudyPage || item.label === 'Sessions' && isSessionsPage || item.label === 'Explorer' && isExplorerPage || item.label === 'Watch' && isWatchPage || item.label === 'Translator' && isTranslatorPage || item.label === 'Settings' && page === 'settings' || item.label === 'Deleted words' && isDeletedWordsPage || item.label === 'Import / Export' && page === 'import-export' ? 'active' : ''}`}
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
                      setPage('learning')
                      setSelectedInboxIds([])
                      window.location.hash = `#inbox/${learningHubTab}`
                    }
                    if (item.label === 'Study') openStudyHub()
                    if (item.label === 'Sessions') {
                      setPage('sessions')
                      setContextPanelOpen(true)
                    }
                    if (item.label === 'Explorer') setPage('explorer')
                    if (item.label === 'Watch') setPage('watch')
                    if (item.label === 'Translator') setPage('translator')
                    if (item.label === 'Settings') setPage('settings')
                    if (item.label === 'Deleted words') setPage('deleted-words')
                    if (item.label === 'Import / Export') setPage('import-export')
                    closeMobileDrawer()
                  }}
                >
                  <span className="nav-icon" aria-hidden="true">
                    {navAssetIcons[item.label] ? (
                      <img
                        src={navAssetIcons[item.label]}
                        alt=""
                        className={`nav-asset-icon${item.label === 'Import / Export' ? ' nav-asset-icon--import-export' : ''}${item.label === 'Watch' ? ' nav-asset-icon--watch' : ''}${item.label === 'Deleted words' ? ' nav-asset-icon--deleted' : ''}`}
                      />
                    ) : (
                      item.icon
                    )}
                  </span>
                  <span>{t(`nav.${item.label}` as MessageKey)}</span>
                  {'count' in item && (
                    <span className="nav-count">
                      {item.count === 'library' ? activeWords.length : item.count === 'favorites' ? favoriteCount : item.count === 'learning' ? learningNavBadge : item.count === 'deleted' ? archivedWords.length : 0}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <AccountMenu
          onOpenAuth={openAuthPage}
          onOpenAccountSettings={openAccountSettings}
          onSyncNow={() => void syncNow()}
          syncLabel={syncStatusLabel}
          syncBusy={syncStatus.state === 'syncing' || syncStatus.state === 'offline'}
          showNotBackedUp={!user}
          backupWarning={!user && activeWords.length >= SIGN_IN_NUDGE_WORD_THRESHOLD}
        />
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
          {!sidebarOpen && !isMobile && (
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
            placeholder={isSettingsPage ? t('search.settings') : isLearningPage ? t('search.inbox') : isExplorerPage ? t('search.explorer') : isWatchPage ? t('search.watch') : isDeletedWordsPage ? t('search.deleted') : t('search.words')}
            ariaLabel={isSettingsPage ? t('search.settings') : isLearningPage ? t('search.inbox') : isExplorerPage ? t('search.explorer') : isWatchPage ? t('search.watch') : isDeletedWordsPage ? t('search.deleted') : t('search.words')}
            disabled={isSettingsPage || isWatchPage || isDeletedWordsPage}
            inputRef={searchInputRef}
            suggestions={searchSuggestions}
            onSelectSuggestion={selectWord}
            resultCount={isLibraryPage ? visibleWords.length : isLearningPage ? (
              learningHubTab === 'new' || learningHubTab === 'later' ? visibleTriageWords.length
                : learningHubTab === 'due' ? visibleDueWordsFiltered.length
                  : learningHubTab === 'queue' ? visibleQueueWords.length
                    : undefined
            ) : undefined}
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
                    <button className={`filter-pill ${libraryFilter === 'archived' ? 'selected' : ''}`} onClick={() => setLibraryFilter((current) => current === 'archived' ? 'all' : 'archived')}>{t('filter.archived')}</button>
                    <button
                      className={`filter-pill filter-pill-extension ${originFilter === 'extension' ? 'selected' : ''}`}
                      onClick={() => handleOriginFilterClick('extension')}
                      disabled={extensionLoading}
                    >
                      <img src={extensionIcon} alt="" className="filter-asset-icon filter-asset-icon--mono" />
                      {t('filter.fromExtension')}
                    </button>
                    <button
                      className={`filter-pill filter-pill-flow ${originFilter === 'flow' ? 'selected' : ''}`}
                      onClick={() => handleOriginFilterClick('flow')}
                      disabled={extensionLoading}
                    >
                      <FilterFlowIcon />
                      {t('filter.fromFlow')}
                    </button>
                  </div>
                  <div className="toolbar-filters-grid">
                    <FilterMenu
                      menuId="toolbar-cefr"
                      fieldLabel={t('filter.cefr')}
                      label={t('filter.allLevels')}
                      value={cefrFilter}
                      defaultValue="All"
                      options={libraryCefrOptions}
                      onChange={setCefrFilter}
                      ariaLabel={t('aria.filterCefr')}
                      openMenuId={openFilterMenuId}
                      onOpenMenuIdChange={setOpenFilterMenuId}
                    />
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
                        setCefrFilter('All')
                      }}
                    >
                      {t('clearAll')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {!contextPanelOpen && !isMobile && (
            <button
              className="icon-button brand-action context-open-button"
              aria-label={t('aria.openContext')}
              onClick={() => setContextPanelOpen(true)}
            >
              ◨
            </button>
          )}
        </header>

        {activeNudge && (
          <SignInNudgeBanner
            kind={activeNudge.kind}
            count={activeNudge.count}
            onSignIn={openAuthPage}
            onDismiss={() => {
              dismissNudge(activeNudge.kind)
              setNudgeRevision((value) => value + 1)
            }}
          />
        )}

        {showPwaInstallBanner && (
          <PwaInstallBanner
            onInstall={() => void handlePwaInstall()}
            onDismiss={handleDismissPwaInstall}
          />
        )}

        <div className="workspace-content">
          {!isSettingsPage && !isDeletedWordsPage && !isDetailPage && !isExplorerPage && !isLearningPage && !isStudyPage && !isSessionsPage && !isWatchPage && !isTranslatorPage ? (
            <>
            <div className="page-heading">
            <div>
              <p className="eyebrow">{libraryFilter === 'archived' ? t('library.archivedTitle') : t('library.eyebrow')}</p>
              <h1>{libraryFilter === 'archived' ? t('library.archivedTitle') : t('library.title')} <span>{t('library.wordCount', { count: libraryFilter === 'archived' ? archivedWords.length : activeWords.length })}</span></h1>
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
              <button className={`filter-pill ${libraryFilter === 'archived' ? 'selected' : ''}`} onClick={() => setLibraryFilter((current) => current === 'archived' ? 'all' : 'archived')}>
                {t('filter.archived')}
              </button>
              <button className={`filter-pill filter-pill-extension ${originFilter === 'extension' ? 'selected' : ''}`} onClick={() => handleOriginFilterClick('extension')} disabled={extensionLoading}>
                <img src={extensionIcon} alt="" className="filter-asset-icon filter-asset-icon--mono" />
                {t('filter.fromExtension')}
              </button>
              <button className={`filter-pill filter-pill-flow ${originFilter === 'flow' ? 'selected' : ''}`} onClick={() => handleOriginFilterClick('flow')} disabled={extensionLoading}>
                <FilterFlowIcon />
                {t('filter.fromFlow')}
              </button>
              <FilterMenu
                menuId="library-cefr"
                label={t('filter.cefr')}
                value={cefrFilter}
                defaultValue="All"
                options={libraryCefrOptions}
                onChange={setCefrFilter}
                ariaLabel={t('aria.filterCefr')}
                openMenuId={openFilterMenuId}
                onOpenMenuIdChange={setOpenFilterMenuId}
              />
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
              <button
                type="button"
                className={`refresh-button ${extensionLoading ? 'is-syncing' : ''}`}
                onClick={() => { if (!extensionLoading) void syncExtensionWords({ keepFilter: true }) }}
                disabled={extensionLoading}
                aria-label={t('library.refreshAria')}
                title={t('library.refreshAria')}
              >
                <span className="refresh-button__glyph" aria-hidden="true">↻</span>
              </button>
              <div className="view-switcher" aria-label={t('aria.viewMode')}>
                <button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} aria-label={t('aria.listView')}>☷</button>
                <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label={t('aria.gridView')}>⊞</button>
              </div>
              <button className="add-button" onClick={() => setIsAddFormOpen((open) => !open)}>
                <span aria-hidden="true">＋</span> {t('library.addWord')} <span className="add-chevron">⌄</span>
              </button>
            </div>
          </div>

          <AnimatedReveal show={isAdvancedFiltersOpen} variant="bar" className="advanced-filters is-open">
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
          </AnimatedReveal>

          {(search || libraryFilter === 'favorites' || libraryFilter === 'archived' || originFilter !== 'all' || sourceFilter !== 'All' || tagFilter !== 'All' || learningFilter !== 'All' || dateFilter !== 'all' || cefrFilter !== 'All') && (
            <div className="active-filters">
              {search && <FilterChip label={t('chip.search', { query: search })} onClear={() => setSearch('')} />}
              {libraryFilter === 'favorites' && <FilterChip label={t('filter.favorites')} onClear={() => setLibraryFilter('all')} />}
              {libraryFilter === 'archived' && <FilterChip label={t('filter.archived')} onClear={() => setLibraryFilter('all')} />}
              {cefrFilter !== 'All' && <FilterChip label={t('chip.cefr', { value: cefrFilter })} onClear={() => setCefrFilter('All')} />}
              {sourceFilter !== 'All' && <FilterChip label={t('chip.source', { value: sourceFilter })} onClear={() => setSourceFilter('All')} />}
              {tagFilter !== 'All' && <FilterChip label={t('chip.tag', { value: tagFilter })} onClear={() => setTagFilter('All')} />}
              {learningFilter !== 'All' && <FilterChip label={t('chip.learning', { value: t(`status.${learningFilter}` as MessageKey) })} onClear={() => setLearningFilter('All')} />}
              {dateFilter !== 'all' && <FilterChip label={dateFilter === 'older' ? t('chip.dateOlder') : t('chip.dateLast', { days: dateFilter })} onClear={() => setDateFilter('all')} />}
              {originFilter === 'extension' && <FilterChip label={t('filter.fromExtension')} onClear={() => setOriginFilter('all')} />}
              {originFilter === 'flow' && <FilterChip label={t('filter.fromFlow')} onClear={() => setOriginFilter('all')} />}
              <button className="clear-filters" onClick={() => {
                setSearch('')
                setLibraryFilter('all')
                setSourceFilter('All')
                setTagFilter('All')
                setLearningFilter('All')
                setDateFilter('all')
                setOriginFilter('all')
                setCefrFilter('All')
              }}>{t('clearAll')}</button>
            </div>
          )}
          {extensionError && <p className="extension-error">{extensionError}</p>}

          <AnimatedReveal show={selectedLibraryIds.length > 0} variant="bar" className="library-bulk">
              <span className="selection-count">{t('inbox.selected', { count: selectedLibraryIds.length })}</span>
              <div>
                {libraryFilter !== 'archived' && (
                  <>
                    <button className="inbox-action queue" onClick={bulkQueueLibrary}>☷ {t('inbox.addQueue')}</button>
                    <button className="inbox-action later" onClick={bulkFavoriteLibrary}>
                      {visibleWords.filter((word) => selectedLibraryIds.includes(word.id)).every((word) => word.favorite) ? t('library.unfavorite') : t('detail.favorite')}
                    </button>
                    <button className="inbox-action dismiss" onClick={bulkArchiveLibrary}>{t('detail.archive')}</button>
                  </>
                )}
                {libraryFilter === 'archived' && (
                  <button className="inbox-action queue" onClick={bulkRestoreLibrary}>{t('library.restore')}</button>
                )}
              </div>
          </AnimatedReveal>

          <AnimatedReveal show={isAddFormOpen} variant="bar">
            <form className="add-form" onSubmit={handleAddWord}>
              <label>{t('library.word')}<input name="word" placeholder={t('library.wordPlaceholder')} autoFocus required /></label>
              <label>{t('library.source')}<input name="source" placeholder={t('library.sourcePlaceholder')} /></label>
              <button className="add-button" type="submit" disabled={isAddingWord}>{isAddingWord ? t('library.translating') : t('library.saveWord')}</button>
              {addWordError && <p className="add-form-error">{addWordError}</p>}
            </form>
          </AnimatedReveal>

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
                  onArchive={() => updateWord(word.id, { archived: libraryFilter === 'archived' ? false : true })}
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
                  maturity={resolveWordMaturity(adaptiveScores[word.id])}
                />
              ))}
            </div>
          ) : isLibraryTrulyEmpty ? (
            <LibraryEmptyOnboarding
              onSync={() => syncExtensionWords()}
              onExplore={() => setPage('explorer')}
              onAddWord={() => setIsAddFormOpen(true)}
              onOpenTranslator={() => setPage('translator')}
              extensionWordCount={extensionWordCount}
              syncing={extensionLoading}
            />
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
              word={selectedWord ?? undefined}
              settings={settings}
              onBack={() => setPage('library')}
              onUpdate={(update) => selectedWord && updateWord(selectedWord.id, update)}
            />
          ) : isExplorerPage ? (
            <ExplorerPage
              query={explorerQuery}
              savedWords={activeWords}
              entries={explorerEntries}
              mode={explorerMode}
              onModeChange={setExplorerMode}
              randomSession={explorerRandomSession}
              onRandomSessionChange={setExplorerRandomSession}
              onQueryChange={setExplorerQuery}
              onSelectWord={selectExplorerWord}
              onContextWord={previewExplorerContextWord}
              onSave={saveExplorerWord}
              onUnsave={unsaveExplorerWord}
              onAddReadingWord={addReadingWordToInbox}
              onAddPackWords={addPackWordsToInbox}
              settings={settings}
            />
          ) : isLearningPage ? (
            <Suspense fallback={<PageFallback />}>
            <LearningHubPage
              activeTab={learningHubTab}
              counts={{
                new: inboxCounts.new,
                later: inboxCounts.later,
                due: dueWords.length,
                weak: weaknessCount,
                queue: queuedWords.length,
              }}
              triageWords={visibleTriageWords}
              selectedInboxIds={selectedInboxIds}
              selectedWordId={selectedWord?.id}
              ttsSettings={settings}
              meaningOf={studyMeaningOf}
              dueWords={visibleDueWordsFiltered}
              reviewsPaused={reviewsPaused}
              targetLanguage={settings.targetLanguage}
              queueWords={visibleQueueWords}
              words={orderedActiveWords}
              scores={adaptiveScores}
              onTabChange={(tab) => {
                setLearningHubTab(tab)
                setSelectedInboxIds([])
                window.location.hash = `#inbox/${tab}`
              }}
              onSelectWord={selectWord}
              onToggleInboxSelect={toggleInboxSelection}
              onToggleAllInbox={toggleAllInboxSelection}
              onBulkTriageAction={(status) => decideInboxWord(selectedInboxIds, status)}
              onToggleReviewsPaused={() => setReviewsPaused((paused) => !paused)}
              onStartReview={beginDailyReview}
              onStartStudy={(mode, pool) => beginStudySession(mode, studySize, pool, t('sessionTitle.mistakes'))}
              onDismissWeaknesses={dismissWeaknesses}
              onStudyQueue={openQueuedStudy}
              dailyGoal={learningGoals.dailyGoal}
              wordsStudiedToday={learningGoals.wordsStudiedToday}
              streak={learningGoals.streak}
            />
            </Suspense>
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
              selectedCefrLevels={studyCefrLevels}
              studyStarting={studyStarting}
              onTagChange={setStudyPoolTag}
              onCefrLevelToggle={toggleStudyCefrLevel}
              onStart={(mode, size) => void beginStudySession(mode, size, studyPool, undefined, undefined, studyPoolTag, studyCefrLevels, false, listeningKind)}
              selectedMode={studyMode}
              listeningKind={listeningKind}
              listeningDifficulty={listeningDifficulty}
              selectedSize={studySize}
              selectedPool={studyPool}
              onModeChange={setStudyMode}
              onListeningKindChange={setListeningKind}
              onListeningDifficultyChange={setListeningDifficulty}
              onVolumeChange={(volume) => updateSettings({ pronunciationVolume: volume })}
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
                setStudyPool(preset.pool)
                setStudyCefrLevels(preset.cefrLevels?.length ? preset.cefrLevels : [...CEFR_LEVELS])
                void beginStudySession(
                  preset.mode,
                  preset.size,
                  preset.pool,
                  preset.name,
                  undefined,
                  preset.tag,
                  preset.cefrLevels?.length ? preset.cefrLevels : [...CEFR_LEVELS],
                )
              }}
              onAnswer={answerCurrentQuestion}
              onSrsAnswer={answerSrsQuestion}
              onAnswerMatchRound={answerMatchRound}
              onAbandon={() => currentSession && abandonSession(currentSession.id)}
              onBackToHub={openStudyHub}
              onContinueResume={continueSession}
              onAbandonResume={abandonResumeSession}
              onOpenSessions={() => setPage('sessions')}
              ttsSettings={settings}
              isStudyWordSaved={isStudyWordInLibrary}
              onSaveStudyWord={saveStudyWordToLibrary}
            />
          ) : isSessionsPage ? (
            <SessionsPage
              sessions={sessions}
              words={activeWords}
              scores={adaptiveScores}
              goals={learningGoals}
              selectedSessionId={selectedSessionId}
              statusFilter={sessionStatusFilter}
              onSelectSession={selectSession}
              onStatusFilterChange={setSessionStatusFilter}
              onContinue={continueSession}
              onAbandon={abandonSession}
              onDeleteSessions={deleteSessions}
              onDeleteAllSessions={deleteAllSessions}
              onStart={openStudyHub}
            />
          ) : isWatchPage ? (
            <WatchSessionsPage
              words={activeWords}
              dismissedSessionIds={dismissedWatchSessionSet}
              locale={localeTag(settings.siteLanguage)}
              selectedSessionId={selectedWatchSessionId}
              extensionLoading={extensionLoading}
              extensionError={extensionError}
              ttsSettings={settings}
              meaningOf={(word) => displayedMeaning(word, settings.targetLanguage)}
              onSelectSession={setSelectedWatchSessionId}
              onSelectWord={(wordId) => {
                selectWord(wordId)
                setPage('library')
              }}
              onStudyWords={startWatchStudy}
              onRemoveSessions={removeWatchSessions}
              onArchiveSessions={archiveWatchSessions}
              onArchiveWords={archiveWatchWords}
              onToggleFavorite={(wordId) => {
                const current = words.find((entry) => entry.id === wordId)
                if (!current) return
                updateWord(wordId, { favorite: !current.favorite })
              }}
              onRefresh={() => { void syncExtensionWords({ keepFilter: true }) }}
              t={t}
              formatDate={formatDate}
            />
          ) : isDeletedWordsPage ? (
            <DeletedWordsPage
              words={words}
              locale={localeTag(settings.siteLanguage)}
              meaningOf={(word) => displayedMeaning(word, settings.targetLanguage)}
              onRestore={(ids) => restoreDeletedWords(ids)}
              onPermanentDelete={permanentlyDeleteWords}
              t={t}
              formatDate={formatDate}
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
          ) : page === 'import-export' ? (
            <Suspense fallback={<PageFallback />}>
            <ImportExportPage
              words={words}
              visibleWords={visibleWords}
              selectedLibraryIds={selectedLibraryIds}
              hasActiveLibraryFilters={hasActiveLibraryFilters}
              exportContext={exportContext}
              importPreview={importPreview}
              importFeedback={importFeedback}
              importOptions={importOptions}
              onBackToSettings={() => setPage('settings')}
              onExport={handleExport}
              onImportFile={handleImportFile}
              onImportOptionsChange={handleImportOptionsChange}
              onImport={handleImport}
            />
            </Suspense>
          ) : (
            <SettingsPage
              activeSection={settingsSection}
              settings={settings}
              onSectionChange={setSettingsSection}
              onChange={updateSettings}
              onReset={handleResetSettings}
              onOpenImportExport={() => setPage('import-export')}
              onOpenDeletedWords={() => setPage('deleted-words')}
              onSyncExtension={() => syncExtensionWords()}
              extensionWordCount={extensionWordCount}
              words={words}
              isSignedIn={Boolean(user)}
              syncStatus={syncStatus}
              onSyncNow={() => void syncNow()}
              onOpenAuth={openAuthPage}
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
        {isSessionsPage ? (
          <SessionDetailPanel
            session={selectedSession}
            words={words}
            targetLanguage={settings.targetLanguage}
            ttsSettings={settings}
            contextPanelOpen={contextPanelOpen}
            isLastSession={Boolean(selectedSession && selectedSession.id === getLastSessionId(sessions))}
            isWordInLibrary={isStudyWordInLibrary}
            onCollapse={() => setContextPanelOpen(false)}
            onContinue={continueSession}
            onAbandon={abandonSession}
            onDelete={(sessionId) => deleteSessions([sessionId])}
            onSaveWord={saveStudyWordToLibrary}
          />
        ) : contextWord ? (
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
                <CopyButton value={contextWord.word} compact />
                {!contextIsPreview && (
                  <>
                    <StarButton
                      favorite={contextWord.favorite}
                      className="icon-button"
                      onToggle={() => updateWord(contextWord.id, { favorite: !contextWord.favorite })}
                      ariaLabel={t('aria.toggleFavorite')}
                    />
                    <button className="icon-button delete-button" onClick={() => updateWord(contextWord.id, { archived: true })} aria-label={t('aria.deleteWord')}>
                      <img src={trashRedIcon} alt="" width={14} height={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="word-summary">
              <div className="word-title-row">
                <h2>{contextWord.word}</h2>
                <TtsButton text={contextWord.word} settings={settings} />
              </div>
              <div className="word-meta">
                {contextWord.pronunciation && (
                  <>
                    <span>{contextWord.pronunciation}</span>
                    <span>·</span>
                  </>
                )}
                <span>{contextWord.partOfSpeech}</span>
                <CefrBadge level={resolveCefrLevel(contextWord.word, contextWord.cefr)} />
                {!contextIsPreview && (
                  <MaturityBadge level={resolveWordMaturity(adaptiveScores[contextWord.id])} compact />
                )}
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
                  {tab === 'examples' && <span> {contextWord.examples.length}</span>}
                  {tab === 'synonyms' && <span> {contextWord.synonyms.length}</span>}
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
                <p className="meaning">{displayedMeaning(contextWord, settings.targetLanguage)}</p>
                {displayedDetailedMeaning(contextWord, settings.targetLanguage) && (
                  <div className="detailed-meaning">
                    <p className="section-label">{t('label.detailedMeaning')}</p>
                    <p className="meaning">{displayedDetailedMeaning(contextWord, settings.targetLanguage)}</p>
                  </div>
                )}
                {displayedOtherMeanings(contextWord, settings.targetLanguage).length > 0 && (
                  <div className="other-meanings">
                    <p className="section-label">{t('label.otherMeanings')}</p>
                    <ul className="meaning-list">
                      {displayedOtherMeanings(contextWord, settings.targetLanguage).map((meaning) => <li key={meaning}>{meaning}</li>)}
                    </ul>
                  </div>
                )}
                {!contextIsPreview && (
                  <>
                    <p className="section-label">{t('label.tags')}</p>
                    <div className="synonym-list">
                      {(contextWord.tags ?? []).map((tag) => (
                        <span key={tag}>
                          {tag}
                          <button className="tag-remove" onClick={() => updateWord(contextWord.id, { tags: (contextWord.tags ?? []).filter((currentTag) => currentTag !== tag) })}>×</button>
                        </span>
                      ))}
                      {!(contextWord.tags ?? []).length && <span className="muted-copy">{t('noTags')}</span>}
                    </div>
                    <div className="tag-input">
                      <input
                        value={tagInput}
                        onChange={(event) => setTagInput(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return
                          event.preventDefault()
                          const tag = tagInput.trim()
                          if (!tag || (contextWord.tags ?? []).includes(tag)) return
                          updateWord(contextWord.id, { tags: [...(contextWord.tags ?? []), tag] })
                          setTagInput('')
                        }}
                        placeholder={t('detail.addTag')}
                      />
                      <button className="secondary-button" onClick={() => {
                        const tag = tagInput.trim()
                        if (!tag || (contextWord.tags ?? []).includes(tag)) return
                        updateWord(contextWord.id, { tags: [...(contextWord.tags ?? []), tag] })
                        setTagInput('')
                      }}>{t('detail.add')}</button>
                    </div>
                  </>
                )}
              </section>
              )}
              {contextTab === 'examples' && (
              <section className="detail-section">
                <p className="section-label">{t('label.examples')}</p>
                {contextWord.examples.length > 0 ? (
                  <ul className="example-list">
                    {contextWord.examples.map((example) => (
                      <li key={example}>
                        <span>{highlightExample(example, contextWord.word)}</span>
                        <TtsButton text={example} settings={settings} compact />
                        <CopyButton value={example} compact />
                      </li>
                    ))}
                  </ul>
                ) : needsDictionaryEnrichment(contextWord) ? (
                  <p className="muted-copy">{t('intel.loading')}</p>
                ) : <p className="muted-copy">{t('noExamples')}</p>}
              </section>
              )}
              {contextTab === 'synonyms' && (
              <section className="detail-section">
                <p className="section-label">{t('label.synonyms')}</p>
                {contextWord.synonyms.length > 0 || !needsDictionaryEnrichment(contextWord) ? (
                  <>
                    <div className="synonym-list">
                      {contextWord.synonyms.length > 0 ? contextWord.synonyms.map((synonym) => (
                        <button
                          className={`synonym-button ${previewedSynonym === synonym ? 'selected' : ''}`}
                          key={synonym}
                          onClick={() => {
                            if (isExplorerPage) {
                              selectExplorerWord(synonym)
                              return
                            }
                            setPreviewedSynonym((current) => (current === synonym ? null : synonym))
                          }}
                        >
                          {synonym}
                        </button>
                      )) : <span className="muted-copy">{t('noSynonyms')}</span>}
                    </div>
                    {previewedSynonym && !isExplorerPage && (
                      <div className="synonym-preview">
                        <div>
                          <strong>{previewedSynonym}</strong>
                          <span>{t('relatedTo', { word: contextWord.word })}</span>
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
                {contextIsPreview ? (
                  <p className="note-copy">{t('noNotes')}</p>
                ) : isEditingNote ? (
                  <div className="note-editor">
                    <textarea
                      value={contextWord.note}
                      onChange={(event) => updateWord(contextWord.id, { note: event.target.value })}
                      placeholder={t('notePlaceholder')}
                      aria-label={t('noteFor', { word: contextWord.word })}
                      autoFocus
                    />
                    <div className="note-actions">
                      <button className="secondary-button" onClick={() => setIsEditingNote(false)}>{t('done')}</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="note-copy">{contextWord.note || t('noNotes')}</p>
                    <div className="note-actions">
                      <button className="text-link" onClick={() => setIsEditingNote(true)}>
                        {contextWord.note ? t('editNote') : t('addNote')}
                      </button>
                      {contextWord.note && (
                        <button className="text-link delete-link" onClick={() => updateWord(contextWord.id, { note: '' })}>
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
                {contextIsPreview ? (
                  <p className="muted-copy">{t('history.noActivity')}</p>
                ) : (
                  <>
                    <p className="note-copy">{t('addedOn', { date: formatDate(contextWord.addedAt, localeTag(settings.siteLanguage)) })}</p>
                    <p className="note-copy">{t('history.sourceLabel')}: {contextWord.source || t('history.noSource')}</p>
                    {contextWordScore ? (
                      <>
                        <p className="note-copy">{t('history.attempts', { count: contextWordScore.attempts })}</p>
                        {contextWordScore.lastAnsweredAt && <p className="note-copy">{t('history.lastStudied', { date: formatDate(contextWordScore.lastAnsweredAt, localeTag(settings.siteLanguage)) })}</p>}
                        {contextWordScore.nextReviewAt && <p className="note-copy">{t('history.nextReview', { date: formatDate(contextWordScore.nextReviewAt, localeTag(settings.siteLanguage)) })}</p>}
                      </>
                    ) : <p className="muted-copy">{t('history.noActivity')}</p>}
                    {contextWordSessions.length > 0 && (
                      <>
                        <p className="section-label">{t('history.sessions')}</p>
                        <ul className="meaning-list">
                          {contextWordSessions.slice(0, 6).map((session) => (
                            <li key={session.id}>{session.title} · {formatDate(session.updatedAt, localeTag(settings.siteLanguage))}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </section>
              )}
              </div>
            </div>
            <div className="context-footer">
              {isLearningPage && !contextIsPreview && (contextWord.inboxStatus === 'new' || contextWord.inboxStatus === 'later') && (
                <div className="inbox-decision-bar">
                  <button className="inbox-action queue" onClick={() => decideInboxWord([contextWord.id], 'queued')}>☷ {t('inbox.addQueue')}</button>
                  <button className="inbox-action later" onClick={() => decideInboxWord([contextWord.id], 'later')}>◷ {t('inbox.later')}</button>
                  <button className="inbox-action dismiss" onClick={() => decideInboxWord([contextWord.id], 'dismissed')}>⊘ {t('inbox.dismiss')}</button>
                </div>
              )}
              <div className="context-footer-meta">
                <span>
                  {!contextIsPreview && (
                    <>
                      {t('addedOn', { date: formatDate(contextWord.addedAt, localeTag(settings.siteLanguage)) })}
                      {contextWord.source && <span className="source-inline"><SourceLogo source={contextWord.source} /> {contextWord.source}</span>}
                    </>
                  )}
                </span>
                {contextIsPreview ? (
                  <button className="text-link" onClick={() => saveExplorerPreviewWord(contextWord)}>{t('saveToLibrary')}</button>
                ) : (
                  <button className="text-link" onClick={() => setPage('detail')}>{t('moreInfo')}</button>
                )}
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

      {showMobileChrome && (
        <MobileBottomNav
          active={mobileNavActive}
          inboxBadge={learningNavBadge}
          onLibrary={() => {
            setPage('library')
            setLibraryFilter('all')
            closeMobileDrawer()
          }}
          onInbox={() => {
            setPage('learning')
            setSelectedInboxIds([])
            closeMobileDrawer()
          }}
          onStudy={() => {
            openStudyHub()
            closeMobileDrawer()
          }}
          onExplorer={() => {
            setPage('explorer')
            closeMobileDrawer()
          }}
          onMore={() => setSidebarOpen(true)}
        />
      )}

    </div>
    <SyncConflictDialog
      open={Boolean(pendingConflict)}
      preview={conflictPreview}
      onResolve={(choice) => void resolveConflict(choice)}
    />
    <SyncSuccessToast open={syncToastOpen} onClose={() => setSyncToastOpen(false)} />
    </I18nProvider>
  )
}

type SettingsPageProps = {
  activeSection: string
  settings: UserSettings
  words: WordRecord[]
  extensionWordCount: number
  onSectionChange: (section: string) => void
  onChange: (update: Partial<UserSettings>) => void
  onReset: () => void
  onOpenImportExport: () => void
  onOpenDeletedWords: () => void
  onSyncExtension: () => Promise<void>
  isSignedIn: boolean
  syncStatus: SyncStatus
  onSyncNow: () => void
  onOpenAuth: () => void
}

function SettingsPage({
  activeSection,
  settings,
  words,
  extensionWordCount,
  onSectionChange,
  onChange,
  onReset,
  onOpenImportExport,
  onOpenDeletedWords,
  onSyncExtension,
  isSignedIn,
  syncStatus,
  onSyncNow,
  onOpenAuth,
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
    { id: 'Learning', label: t('nav.Study') },
    { id: 'Extension', label: t('settings.extension') },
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

  const dailyGoalMenuOptions = useMemo<FilterMenuOption[]>(() =>
    dailyGoalOptions.map((goal) => ({ value: String(goal), label: String(goal) })),
  [])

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
              <span className="settings-nav-icon" aria-hidden="true">{section.id === 'General' ? '⚙' : section.id === 'Learning' ? '◆' : section.id === 'Extension' ? '⧉' : section.id === 'Appearance' ? '◐' : section.id === 'Pronunciation' ? '◖' : '▣'}</span>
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

          {activeSection === 'Learning' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('nav.Study')}</h2>
                  <p>{t('settings.dailyGoalHint')}</p>
                </div>
                <span className="save-indicator">{t('settings.saved')}</span>
              </div>
              <SettingRow label={t('settings.dailyGoal')} description={t('settings.dailyGoalHint')}>
                <FilterMenu
                  menuId="settings-daily-goal"
                  variant="settings"
                  label={t('settings.dailyGoal')}
                  value={String(settings.dailyGoalWords)}
                  defaultValue={String(settings.dailyGoalWords)}
                  options={dailyGoalMenuOptions}
                  onChange={(value) => onChange({ dailyGoalWords: Number(value) })}
                  ariaLabel={t('settings.dailyGoal')}
                  openMenuId={openSettingsMenuId}
                  onOpenMenuIdChange={setOpenSettingsMenuId}
                />
              </SettingRow>
              <SettingRow label={t('settings.shortcutsTitle')} description={t('settings.shortcutsBody')}>
                <p className="muted-copy">{t('settings.shortcutsBody')}</p>
              </SettingRow>
            </section>
          )}

          {activeSection === 'Extension' && (
            <section className="settings-card">
              <div className="settings-card-heading">
                <div>
                  <h2>{t('settings.extension')}</h2>
                  <p>{t('settings.extensionBlurb')}</p>
                </div>
              </div>
              <ExtensionOnboardingPanel onSync={onSyncExtension} extensionWordCount={extensionWordCount} />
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
              <SettingRow label={t('settings.deletedWords')} description={t('settings.deletedWordsHint')}>
                <button className="secondary-button" onClick={onOpenDeletedWords}>{t('settings.openDeleted')}</button>
              </SettingRow>
              <SettingRow label={t('settings.syncTitle')} description={t('settings.syncBody')}>
                {isSignedIn ? (
                  <div className="sync-settings">
                    <p className="muted-copy">
                      {syncStatus.state === 'syncing'
                        ? t('sync.syncing')
                        : syncStatus.state === 'offline'
                          ? t('sync.offline')
                          : syncStatus.error
                            ? t('sync.errorDetail', { error: syncStatus.error })
                            : syncStatus.lastSyncedAt
                              ? t('sync.lastSynced', {
                                  time: new Intl.DateTimeFormat(localeTag(settings.siteLanguage), {
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  }).format(new Date(syncStatus.lastSyncedAt)),
                                })
                              : t('sync.never')}
                    </p>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={onSyncNow}
                      disabled={syncStatus.state === 'syncing' || syncStatus.state === 'offline'}
                    >
                      {t('sync.now')}
                    </button>
                  </div>
                ) : (
                  <div className="sync-settings">
                    <p className="muted-copy">{t('settings.syncGuest')}</p>
                    <button className="primary-button" type="button" onClick={onOpenAuth}>
                      {t('auth.signInToSync')}
                    </button>
                  </div>
                )}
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

const STUDY_VERDICT_MS = 420
const STUDY_VERDICT_WRONG_MS = 600
const STUDY_HOLD_MS = 260
const STUDY_CARD_EXIT_MS = 220
const STUDY_CARD_ENTER_MS = 300

type StudyVerdictTone = 'correct' | 'wrong' | 'pass'
type StudyCardPhase = 'enter' | 'idle' | 'exit'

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
  selectedCefrLevels: CefrLevel[]
  studyStarting: boolean
  selectedMode: StudyMode
  listeningKind: ListeningKind
  listeningDifficulty: ListeningDifficulty
  selectedSize: number
  selectedPool: PresetPool
  startError: string
  presets: StudyPreset[]
  ttsSettings: UserSettings
  onStart: (mode?: StudyMode, size?: number) => void
  onModeChange: (mode: StudyMode) => void
  onListeningKindChange: (kind: ListeningKind) => void
  onListeningDifficultyChange: (difficulty: ListeningDifficulty) => void
  onVolumeChange: (volume: number) => void
  onSizeChange: (size: number) => void
  onPoolChange: (pool: PresetPool) => void
  onTagChange: (tag: string) => void
  onCefrLevelToggle: (level: CefrLevel) => void
  onCreatePreset: () => void
  onRenamePreset: (preset: StudyPreset) => void
  onDuplicatePreset: (preset: StudyPreset) => void
  onDeletePreset: (id: string) => void
  onStartPreset: (preset: StudyPreset) => void
  onAnswer: (correct: boolean, exercise?: ExerciseType) => void
  onSrsAnswer: (rating: SrsRating, exercise?: ExerciseType) => void
  onAnswerMatchRound: (correct?: boolean) => void
  onAbandon: () => void
  onBackToHub: () => void
  onContinueResume: (sessionId: string) => void
  onAbandonResume: (sessionId: string) => void
  onOpenSessions: () => void
  isStudyWordSaved: (word: WordRecord) => boolean
  onSaveStudyWord: (word: WordRecord) => void
}

type StudyWordHeaderProps = {
  word: WordRecord
  ttsSettings: UserSettings
  isSaved: boolean
  onSave: () => void
  showSaveButton?: boolean
}

function StudyWordHeader({ word, ttsSettings, isSaved, onSave, showSaveButton = true }: StudyWordHeaderProps) {
  const t = useI18n()
  return (
    <div className="question-word">
      <h2>{word.word}</h2>
      <TtsButton text={word.word} settings={ttsSettings} />
      {showSaveButton && (
        <button
          type="button"
          className={`study-save-word add-button${isSaved ? ' is-saved' : ''}`}
          onClick={onSave}
          disabled={isSaved}
        >
          {isSaved ? t('explorer.saved') : t('saveToLibrary')}
        </button>
      )}
    </div>
  )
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
            <div className="translator-card-actions">
              <button
                type="button"
                className="copy-icon-button translator-save-icon-button"
                onClick={onSaveWord}
                disabled={!canSaveWord}
                aria-label={t('translator.saveWord')}
                title={t('translator.saveHint')}
              >
                <img src={addIcon} alt="" width={15} height={15} className="copy-asset-icon translator-add-icon" />
              </button>
              <TtsButton text={input} settings={ttsSettings} language={sourceLanguage} compact />
              <CopyButton value={input} compact />
            </div>
          </div>
          <textarea value={input} onChange={(event) => onInputChange(event.target.value)} placeholder={t('translator.placeholder')} aria-label={t('translator.ariaInput')} />
          <span className="character-count">{t('translator.characters', { count: input.length })}</span>
        </article>
        <article className="translator-card translation-card">
          <div className="translator-card-header">
            <span>{t(languageLabelKey(targetLanguage))}</span>
            <div className="translator-card-actions">
              <TtsButton text={translation} settings={ttsSettings} language={targetLanguage} compact />
              <CopyButton value={translation} compact />
            </div>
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

type ExplorerMode = 'browse' | 'random' | 'packs' | 'reading'

type ExplorerRandomHistoryEntry = {
  catalogEntry: CatalogEntry
  meaning: string
}

type ExplorerRandomSession = {
  level: CefrLevel
  history: ExplorerRandomHistoryEntry[]
  historyIndex: number
}

type ExplorerPageProps = {
  query: string
  savedWords: WordRecord[]
  entries: ExplorerEntry[]
  settings: UserSettings
  mode: ExplorerMode
  onModeChange: (mode: ExplorerMode) => void
  randomSession: ExplorerRandomSession
  onRandomSessionChange: React.Dispatch<React.SetStateAction<ExplorerRandomSession>>
  onQueryChange: (query: string) => void
  onSelectWord: (word: string) => void
  onContextWord: (word: string) => void
  onSave: (entry: ExplorerEntry) => void
  onUnsave: (word: string) => void
  onAddReadingWord: (word: string) => void
  onAddPackWords: (words: string[], source: string, cefr?: CefrLevel) => void
}

type ExplorerSavedFilter = 'all' | 'saved' | 'unsaved'
type ExplorerSort = 'az' | 'za' | 'mix'
type ExplorerCefrFilter = 'all' | CefrLevel
type ExplorerLengthFilter = 'all' | '1-4' | '5-7' | '8-11' | '12+'

function matchesExplorerLengthFilter(word: string, filter: ExplorerLengthFilter) {
  if (filter === 'all') return true
  const length = word.length
  if (filter === '1-4') return length >= 1 && length <= 4
  if (filter === '5-7') return length >= 5 && length <= 7
  if (filter === '8-11') return length >= 8 && length <= 11
  return length >= 12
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

type ExplorerRandomWordProps = {
  settings: UserSettings
  savedWordByKey: Map<string, WordRecord>
  resolveCatalogMeaning: (word: string) => string
  session: ExplorerRandomSession
  onSessionChange: React.Dispatch<React.SetStateAction<ExplorerRandomSession>>
  onContextWord: (word: string) => void
  onSave: (entry: ExplorerEntry) => void
  onUnsave: (word: string) => void
  variant?: 'compact' | 'focus'
}

function ExplorerRandomWord({
  settings,
  savedWordByKey,
  resolveCatalogMeaning,
  session,
  onSessionChange,
  onContextWord,
  onSave,
  onUnsave,
  variant = 'compact',
}: ExplorerRandomWordProps) {
  const t = useI18n()
  const { level, history, historyIndex } = session
  const [loading, setLoading] = useState(session.history.length === 0)
  const [error, setError] = useState('')
  const requestRef = useRef(0)
  const current = history[historyIndex]
  const word = current?.catalogEntry.word ?? ''
  const isSaved = Boolean(word && savedWordByKey.get(word.toLocaleLowerCase()) && !savedWordByKey.get(word.toLocaleLowerCase())?.archived)

  const resolveMeaning = useCallback(async (entry: CatalogEntry, signal: AbortSignal) => {
    const cached = resolveCatalogMeaning(entry.word)
    const fallback = formatMeaningText(entry.word, settings.targetLanguage)
    if (cached && cached !== fallback) return cached

    const source = entry.meaning?.trim() || entry.word
    if (settings.targetLanguage === 'English') return formatMeaningText(source, 'English')

    return formatMeaningText(await translateText({
      text: source,
      sourceLanguage: 'English',
      targetLanguage: settings.targetLanguage,
      signal,
    }), settings.targetLanguage)
  }, [resolveCatalogMeaning, settings.targetLanguage])

  const loadRandom = useCallback(async (selectedLevel: CefrLevel | 'all', syncContext = false) => {
    const requestId = ++requestRef.current
    const controller = new AbortController()
    setLoading(true)
    setError('')

    try {
      const entry = await pickRandomCatalogEntry(selectedLevel, word)
      if (!entry || requestId !== requestRef.current) {
        if (!entry && requestId === requestRef.current) setError(t('explorer.randomError'))
        return
      }

      const meaning = await resolveMeaning(entry, controller.signal)
      if (requestId !== requestRef.current) return

      const nextEntry = { catalogEntry: entry, meaning }
      onSessionChange((prev) => {
        const retained = prev.history.slice(0, prev.historyIndex + 1)
        const next = [...retained, nextEntry]
        return { ...prev, history: next, historyIndex: next.length - 1 }
      })
      if (syncContext) onContextWord(entry.word)
    } catch {
      if (requestId === requestRef.current) setError(t('explorer.randomError'))
    } finally {
      if (requestId === requestRef.current) setLoading(false)
    }
  }, [historyIndex, onContextWord, onSessionChange, resolveMeaning, t, word])

  const loadRandomRef = useRef(loadRandom)
  loadRandomRef.current = loadRandom

  const restoreOnMountRef = useRef(session.history.length > 0)

  useEffect(() => {
    if (restoreOnMountRef.current) {
      restoreOnMountRef.current = false
      setLoading(false)
      const item = session.history[session.historyIndex]
      if (item) onContextWord(item.catalogEntry.word)
      return
    }
    void loadRandomRef.current(level)
    return () => {
      requestRef.current += 1
    }
  }, [level])

  function showHistory(index: number) {
    const item = history[index]
    if (!item) return
    onSessionChange((prev) => ({ ...prev, historyIndex: index }))
    setError('')
    onContextWord(item.catalogEntry.word)
  }

  function toggleSave() {
    if (!word) return
    if (isSaved) {
      onUnsave(word)
      return
    }
    if (!current) return
    onSave({
      word: current.catalogEntry.word,
      pronunciation: current.catalogEntry.phonetic ?? '',
      partOfSpeech: 'word',
      meaning: current.meaning || current.catalogEntry.meaning || current.catalogEntry.word,
      examples: [],
      synonyms: [],
    })
  }

  return (
    <aside className={`explorer-random-panel explorer-random-panel--${variant}`} aria-label={t('explorer.randomTitle')}>
      <article className="explorer-random-card">
        <button
          type="button"
          className="explorer-random-nav explorer-random-nav--prev"
          onClick={() => showHistory(historyIndex - 1)}
          disabled={historyIndex <= 0}
          aria-label={t('explorer.randomPrev')}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          className="explorer-random-nav explorer-random-nav--next"
          onClick={() => showHistory(historyIndex + 1)}
          disabled={historyIndex < 0 || historyIndex >= history.length - 1}
          aria-label={t('explorer.randomNext')}
        >
          <ChevronRight aria-hidden="true" />
        </button>
        <button
          type="button"
          className="explorer-random-copy"
          onClick={() => word && onContextWord(word)}
          disabled={!word}
        >
          <strong>{loading && !word ? t('explorer.randomLoading') : word || '—'}</strong>
          <span>{error || current?.meaning || ''}</span>
        </button>
        <div className="explorer-random-actions">
          <TtsButton text={word} settings={settings} compact disabled={!word} />
          <button
            type="button"
            className={`explorer-random-action${isSaved ? ' is-saved' : ''}`}
            onClick={toggleSave}
            disabled={!word}
            aria-label={isSaved ? t('explorer.removeFromLibrary') : t('saveToLibrary')}
            title={isSaved ? t('explorer.removeFromLibrary') : t('saveToLibrary')}
          >
            <img src={addIcon} alt="" width={15} height={15} className="copy-asset-icon explorer-add-icon" />
          </button>
          <button
            type="button"
            className="explorer-random-action"
            onClick={() => { void loadRandom('all', true) }}
            disabled={loading}
            aria-label={t('explorer.randomAll')}
            title={t('explorer.randomAll')}
          >
            <Shuffle aria-hidden="true" />
          </button>
          <button
            type="button"
            className="explorer-random-action explorer-random-action--accent"
            onClick={() => { void loadRandom(level, true) }}
            disabled={loading}
            aria-label={t('explorer.newWord')}
            title={t('explorer.newWord')}
          >
            <Sparkles aria-hidden="true" />
          </button>
        </div>
      </article>
      <p className="explorer-random-label">{t('explorer.randomTitle')}</p>
      <div className="explorer-random-levels" role="group" aria-label={t('filter.cefr')}>
        {CEFR_LEVELS.map((cefrLevel) => (
          <button
            key={cefrLevel}
            type="button"
            className={`explorer-random-level${level === cefrLevel ? ' is-active' : ''}`}
            onClick={() => onSessionChange((prev) => ({ ...prev, level: cefrLevel }))}
          >
            {cefrLevel}
          </button>
        ))}
      </div>
    </aside>
  )
}

function ExplorerPage({ query, savedWords, entries, settings, mode, onModeChange, randomSession, onRandomSessionChange, onQueryChange, onSelectWord, onContextWord, onSave, onUnsave, onAddReadingWord, onAddPackWords }: ExplorerPageProps) {
  const t = useI18n()
  const [catalog, setCatalog] = useState<string[]>(() => getExplorerFeed()?.words ?? [])
  const [catalogLoading, setCatalogLoading] = useState(() => !(getExplorerFeed()?.words.length))
  const [catalogSaved, setCatalogSaved] = useState<ExplorerSavedFilter>('all')
  const [catalogSort, setCatalogSort] = useState<ExplorerSort>('mix')
  const [catalogCefr, setCatalogCefr] = useState<ExplorerCefrFilter>('all')
  const [catalogLength, setCatalogLength] = useState<ExplorerLengthFilter>('all')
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
    if (featured) return formatMeaningText(featured.meaning, settings.targetLanguage)
    const packaged = getCatalogEntry(word)?.meaning
    if (packaged) return formatMeaningText(packaged, settings.targetLanguage)
    return formatMeaningText(catalogMeanings[key] || '', settings.targetLanguage)
  }, [catalogMeanings, featuredByKey, savedWordByKey, settings.targetLanguage])

  const filteredCatalog = useMemo(() => {
    const filtered = catalog.filter((word) => {
      const key = word.toLocaleLowerCase()
      const isSaved = savedKeys.has(key)
      const matchesSaved = catalogSaved === 'all' || (catalogSaved === 'saved' ? isSaved : !isSaved)
      if (!matchesSaved) return false
      if (catalogCefr !== 'all' && resolveCefrLevel(word) !== catalogCefr) return false
      if (!matchesExplorerLengthFilter(word, catalogLength)) return false
      return true
    })

    if (catalogSort === 'mix') return shuffleCatalogWords(filtered, mixSeed)
    if (catalogSort === 'za') return [...filtered].sort((left, right) => right.localeCompare(left))
    return [...filtered].sort((left, right) => left.localeCompare(right))
  }, [catalog, catalogCefr, catalogLength, catalogSaved, catalogSort, mixSeed, savedKeys])

  const visibleCatalog = filteredCatalog
  const hasCatalogFilters = catalogSaved !== 'all' || catalogSort !== 'mix' || catalogCefr !== 'all' || catalogLength !== 'all'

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

  const lengthOptions = useMemo<FilterMenuOption[]>(() => [
    { value: 'all', label: t('filter.all') },
    { value: '1-4', label: t('explorer.length.1-4') },
    { value: '5-7', label: t('explorer.length.5-7') },
    { value: '8-11', label: t('explorer.length.8-11') },
    { value: '12+', label: t('explorer.length.12+') },
  ], [t])

  useEffect(() => {
    if (catalogSort !== 'mix') return
    setMixSeed((seed) => seed + 1)
  }, [catalogSort, catalogSaved, catalogCefr, catalogLength])

  useEffect(() => {
    let cancelled = false
    setCatalogTotal(getCatalogSize())
    const existing = getExplorerFeed()
    if (existing && existing.targetLanguage === settings.targetLanguage) {
      setCatalog(existing.words)
      setCatalogMeanings((current) => ({ ...existing.meanings, ...current }))
      setCatalogTotal(getCatalogSize() || existing.words.length)
      setCatalogLoading(false)
    } else if (!existing?.words.length) {
      setCatalogLoading(true)
    }

    void ensureExplorerFeed({ targetLanguage: settings.targetLanguage })
      .then((feed) => {
        if (cancelled) return
        startTransition(() => {
          setCatalog(feed.words)
          setCatalogMeanings((current) => ({ ...feed.meanings, ...current }))
          setCatalogTotal(getCatalogSize() || feed.words.length)
          setCatalogLoading(false)
        })
      })
      .catch(() => {
        if (cancelled) return
        void pickExplorerBatch(Date.now())
          .then((entries) => {
            if (!cancelled) {
              startTransition(() => {
                setCatalog(entries.map((entry) => entry.word))
                setCatalogLoading(false)
              })
            }
          })
          .catch(() => {
            if (!cancelled) {
              setCatalog([])
              setCatalogLoading(false)
            }
          })
      })

    return () => {
      cancelled = true
    }
  }, [settings.targetLanguage])

  async function refreshCatalog() {
    setCatalogRefreshing(true)
    setCatalogLoading(true)
    try {
      const feed = await ensureExplorerFeed({
        targetLanguage: settings.targetLanguage,
        refresh: true,
      })
      setCatalog(feed.words)
      setCatalogMeanings((current) => ({ ...feed.meanings, ...current }))
      setCatalogTotal(getCatalogSize() || feed.words.length)
      setMixSeed((seed) => seed + 1)
    } catch {
      try {
        const entries = await pickExplorerBatch(Date.now())
        setCatalog(entries.map((entry) => entry.word))
        setMixSeed((seed) => seed + 1)
      } catch {
        setCatalog([])
      }
    } finally {
      setCatalogRefreshing(false)
      setCatalogLoading(false)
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
            nextMeanings[key] = formatMeaningText(meaning, settings.targetLanguage)
          } catch {
            if (!controller.signal.aborted) nextMeanings[key] = formatMeaningText(word, settings.targetLanguage)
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

  return (
    <section className="explorer-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('explorer.eyebrow')}</p>
          <h1>{t('explorer.title')}</h1>
          <p className="settings-description">{mode === 'random' ? t('explorer.randomSubtitle') : mode === 'packs' ? t('packs.businessVerbsDesc') : mode === 'reading' ? t('reading.emptyHint') : t('explorer.subtitle')}</p>
        </div>
      </div>
      <div className="explorer-tabs" role="tablist" aria-label={t('explorer.title')}>
        <button
          type="button"
          role="tab"
          className={mode === 'browse' ? 'active' : ''}
          aria-selected={mode === 'browse'}
          onClick={() => onModeChange('browse')}
        >
          {t('explorer.tabBrowse')}
        </button>
        <button
          type="button"
          role="tab"
          className={mode === 'random' ? 'active' : ''}
          aria-selected={mode === 'random'}
          onClick={() => onModeChange('random')}
        >
          {t('explorer.tabRandom')}
        </button>
        <button
          type="button"
          role="tab"
          className={mode === 'packs' ? 'active' : ''}
          aria-selected={mode === 'packs'}
          onClick={() => onModeChange('packs')}
        >
          {t('explorer.tabPacks')}
        </button>
        <button
          type="button"
          role="tab"
          className={mode === 'reading' ? 'active' : ''}
          aria-selected={mode === 'reading'}
          onClick={() => onModeChange('reading')}
        >
          {t('explorer.tabReading')}
        </button>
      </div>

      {mode === 'packs' ? (
        <ThematicPacksPanel
          savedWordKeys={new Set(savedWords.map((word) => word.word.toLocaleLowerCase()))}
          onAddPack={(words, title, cefr) => onAddPackWords(words, title, cefr)}
        />
      ) : mode === 'reading' ? (
        <ReadingModePanel knownWords={savedWords} onAddWord={onAddReadingWord} />
      ) : mode === 'browse' ? (
        <>
          <label className="explorer-search">
            <span aria-hidden="true">⌕</span>
            <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={t('explorer.search')} aria-label={t('explorer.search')} />
            {query && <button onClick={() => onQueryChange('')} aria-label={t('explorer.clear')}>×</button>}
          </label>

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
              setCatalogLength('all')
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
              menuId="explorer-length"
              label={t('filter.length')}
              value={catalogLength}
              defaultValue="all"
              options={lengthOptions}
              onChange={(value) => setCatalogLength(value as ExplorerLengthFilter)}
              ariaLabel={t('aria.filterLength')}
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
                setCatalogLength('all')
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
                  onClick={() => onSelectWord(word)}
                  title={meaning ? `${word} — ${meaning}` : word}
                >
                  <div className="explorer-catalog-head">
                    <strong className="explorer-catalog-title">{word}</strong>
                    <div className="explorer-catalog-actions">
                      <TtsButton text={word} settings={settings} compact />
                      {!isSaved && (
                        <button
                          type="button"
                          className="copy-icon-button explorer-save-icon-button"
                          onClick={(event) => {
                            event.stopPropagation()
                            saveCatalogWord(word)
                          }}
                          aria-label={t('saveToLibrary')}
                          title={t('saveToLibrary')}
                        >
                          <img src={addIcon} alt="" width={15} height={15} className="copy-asset-icon explorer-add-icon" />
                        </button>
                      )}
                    </div>
                  </div>
                  <span className="explorer-catalog-meaning">{meaning || formatMeaningText(word, settings.targetLanguage)}</span>
                  <div className="explorer-catalog-meta">
                    <CefrBadge level={cefrLevel} />
                    {isSaved && <span className="explorer-catalog-saved">{t('explorer.saved')}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="explorer-empty explorer-catalog-empty">
            {catalogLoading ? (
              <>
                <h2>{t('explorer.randomLoading')}</h2>
                <p>{t('explorer.catalogLoading')}</p>
              </>
            ) : catalog.length === 0 ? (
              <>
                <h2>{t('explorer.randomError')}</h2>
                <p>{t('explorer.catalogLoadFailed')}</p>
                <button type="button" className="text-link" onClick={() => { void refreshCatalog() }}>
                  {t('explorer.refresh')}
                </button>
              </>
            ) : (
              <>
                <h2>{t('explorer.catalogEmpty')}</h2>
                <p>{t('explorer.oneWordBody')}</p>
              </>
            )}
          </div>
        )}
      </div>
        </>
      ) : (
        <div className="explorer-random-stage">
          <ExplorerRandomWord
            settings={settings}
            savedWordByKey={savedWordByKey}
            resolveCatalogMeaning={resolveCatalogMeaning}
            session={randomSession}
            onSessionChange={onRandomSessionChange}
            onContextWord={onContextWord}
            onSave={onSave}
            onUnsave={onUnsave}
            variant="focus"
          />
        </div>
      )}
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
            {word.pronunciation && (
              <>
                <span>{word.pronunciation}</span>
                <span>·</span>
              </>
            )}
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
          <button className="danger-button" onClick={() => { onUpdate({ archived: true, deletedFrom: 'detail' }); onBack() }}>{t('detail.archive')}</button>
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
  selectedCefrLevels,
  studyStarting,
  selectedMode,
  listeningKind,
  listeningDifficulty,
  selectedSize,
  selectedPool,
  startError,
  presets,
  ttsSettings,
  onStart,
  onModeChange,
  onListeningKindChange,
  onListeningDifficultyChange,
  onVolumeChange,
  onSizeChange,
  onPoolChange,
  onTagChange,
  onCefrLevelToggle,
  onCreatePreset,
  onRenamePreset,
  onDuplicatePreset,
  onDeletePreset,
  onStartPreset,
  onAnswer,
  onSrsAnswer,
  onAnswerMatchRound,
  onAbandon,
  onBackToHub,
  onContinueResume,
  onAbandonResume,
  onOpenSessions,
  isStudyWordSaved,
  onSaveStudyWord,
}: StudyPageProps) {
  const [feedback, setFeedback] = useState<'correct' | 'minor' | 'incorrect' | null>(null)
  const [mcqSelection, setMcqSelection] = useState<{ selected: string; correct: string } | null>(null)
  const [matchSelection, setMatchSelection] = useState<MatchCard[]>([])
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([])
  const [matchLocked, setMatchLocked] = useState(false)
  const [matchFlashCards, setMatchFlashCards] = useState<Record<string, 'correct' | 'wrong'>>({})
  const [answerInput, setAnswerInput] = useState('')
  const [spellingReady, setSpellingReady] = useState(false)
  const [selfCheckMeaningOpen, setSelfCheckMeaningOpen] = useState(false)
  const [openStudyMenuId, setOpenStudyMenuId] = useState<string | null>(null)
  const [quizOptions, setQuizOptions] = useState<string[]>([])
  const [matchRound, setMatchRound] = useState<MatchRound | null>(null)
  const [viewIndex, setViewIndex] = useState(0)
  const [writtenVerdict, setWrittenVerdict] = useState<{ correct: boolean; expected: string; waitForNext: boolean } | null>(null)
  const [verdictTone, setVerdictTone] = useState<StudyVerdictTone | null>(null)
  const [cardPhase, setCardPhase] = useState<StudyCardPhase>('enter')
  const [progressPulse, setProgressPulse] = useState(false)
  const mcqAdvanceTimerRef = useRef<number | null>(null)
  const answerAdvanceTimerRef = useRef<number | null>(null)
  const verdictTimerRef = useRef<number | null>(null)
  const cardPhaseTimerRef = useRef<number | null>(null)
  const mcqPendingCorrectRef = useRef<boolean | null>(null)
  const usedMcqDistractorsRef = useRef<Set<string>>(new Set())
  const pendingWrittenRef = useRef<{ correct: boolean; exercise: ExerciseType } | null>(null)
  const writtenAnswerInputRef = useRef<HTMLInputElement>(null)
  const sourcePoolWordsRef = useRef(sourcePoolWords)
  const wordsRef = useRef(words)
  sourcePoolWordsRef.current = sourcePoolWords
  wordsRef.current = words
  const t = useI18n()
  const locale = useLocale()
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
    { value: 'catalog', label: t('pool.catalog') },
  ], [t])
  const canStartStudy = selectedMode === 'Listening' && listeningKind === 'paragraph'
    ? passagesForLevels([difficultyToCefr(listeningDifficulty)]).length > 0
    : selectedPool === 'catalog'
      ? selectedCefrLevels.length > 0
      : availableCount > 0
  const paragraphListening = selectedMode === 'Listening' && listeningKind === 'paragraph'

  function difficultyLabel(difficulty: ListeningDifficulty) {
    if (difficulty === 'easy') return t('study.difficultyEasy')
    if (difficulty === 'hard') return t('study.difficultyHard')
    return t('study.difficultyMedium')
  }
  const presetCefrSummary = useCallback((levels?: CefrLevel[]) => {
    if (!levels?.length || levels.length >= CEFR_LEVELS.length) return ''
    return levels.join(', ')
  }, [])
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
  const spellingPromptOf = useCallback(
    (word: WordRecord) => studySpellingPrompt(word, targetLanguage),
    [targetLanguage],
  )
  const reviewMeaning = isReviewing && displayedWord
    ? (spellingPromptOf(displayedWord) || meaningOf(displayedWord))
    : ''
  const sourcePoolKey = sourcePoolWords.map((word) => word.id).join(',')
  const matchRoundWordIds = session?.type === 'Match Game'
    ? words.slice(session.currentIndex, session.currentIndex + 4).map((word) => word.id).join(',')
    : ''

  useEffect(() => {
    usedMcqDistractorsRef.current.clear()
  }, [session?.id])

  useEffect(() => {
    if (!currentWord || session?.type !== 'Classic Quiz') {
      setQuizOptions([])
      return
    }

    const sourceMeanings = sourcePoolWordsRef.current.map((word) => displayedMeaning(word, targetLanguage))
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    setQuizOptions(buildMcqOptions(correctMeaning, sourceMeanings, usedMcqDistractorsRef.current))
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
    if (session?.type !== 'Listening' || session.listeningKind === 'paragraph' || !currentWord || isReviewing) return undefined

    void playTts(currentWord.word, ttsSettings, { language: 'English' })

    return () => {
      stopTts()
    }
  }, [session?.id, session?.currentIndex, session?.type, currentWord?.id, isReviewing, ttsSettings])

  useEffect(() => {
    setAnswerInput('')
    setSpellingReady(false)
    setSelfCheckMeaningOpen(false)
    setMcqSelection(null)
    setMatchSelection([])
    setMatchedPairIds([])
    setMatchLocked(false)
    setMatchFlashCards({})
    setWrittenVerdict(null)
    setVerdictTone(null)
    setProgressPulse(false)
    pendingWrittenRef.current = null
    clearMcqAdvanceTimer()
    clearAnswerAdvanceTimer()
    clearVerdictTimer()
    mcqPendingCorrectRef.current = null
  }, [session?.id, session?.currentIndex])

  useEffect(() => {
    setCardPhase('enter')
    cardPhaseTimerRef.current = window.setTimeout(() => {
      setCardPhase('idle')
      cardPhaseTimerRef.current = null
    }, STUDY_CARD_ENTER_MS)
    return () => clearCardPhaseTimer()
  }, [session?.id])

  useEffect(() => {
    if (!session || isReviewing || writtenVerdict) return
    if (session.listeningKind === 'paragraph') return
    const writtenModes = new Set(['Listening', 'Reverse Recall', 'Spelling'])
    if (!writtenModes.has(session.type)) return
    if (session.type === 'Spelling' && !spellingReady) return

    const frame = window.requestAnimationFrame(() => {
      writtenAnswerInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [session?.id, session?.currentIndex, session?.type, isReviewing, writtenVerdict, spellingReady])

  useEffect(() => {
    if (!writtenVerdict?.waitForNext) return undefined

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Enter') return
      event.preventDefault()
      finishPendingWritten()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [writtenVerdict?.waitForNext])

  useEffect(() => {
    if (session?.type !== 'Spelling' || spellingReady || isReviewing) return undefined

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Enter') return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      event.preventDefault()
      setSpellingReady(true)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [session?.type, session?.currentIndex, spellingReady, isReviewing])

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
      if (verdictTimerRef.current !== null) {
        window.clearTimeout(verdictTimerRef.current)
      }
      if (cardPhaseTimerRef.current !== null) {
        window.clearTimeout(cardPhaseTimerRef.current)
      }
    }
  }, [])

  function clearVerdictTimer() {
    if (verdictTimerRef.current !== null) {
      window.clearTimeout(verdictTimerRef.current)
      verdictTimerRef.current = null
    }
  }

  function clearCardPhaseTimer() {
    if (cardPhaseTimerRef.current !== null) {
      window.clearTimeout(cardPhaseTimerRef.current)
      cardPhaseTimerRef.current = null
    }
  }

  function triggerVerdict(tone: StudyVerdictTone) {
    clearVerdictTimer()
    setVerdictTone(tone)
    if (tone === 'correct') setProgressPulse(true)
    const duration = tone === 'wrong' ? STUDY_VERDICT_WRONG_MS : STUDY_VERDICT_MS
    verdictTimerRef.current = window.setTimeout(() => {
      setVerdictTone(null)
      setProgressPulse(false)
      verdictTimerRef.current = null
    }, duration)
  }

  function advanceWithCardTransition(advance: () => void) {
    clearCardPhaseTimer()
    setCardPhase('exit')
    cardPhaseTimerRef.current = window.setTimeout(() => {
      advance()
      window.requestAnimationFrame(() => {
        setCardPhase('enter')
        cardPhaseTimerRef.current = window.setTimeout(() => {
          setCardPhase('idle')
          cardPhaseTimerRef.current = null
        }, STUDY_CARD_ENTER_MS)
      })
    }, STUDY_CARD_EXIT_MS)
  }

  function scheduleAutoAdvance(advance: () => void, tone: StudyVerdictTone) {
    clearAnswerAdvanceTimer()
    triggerVerdict(tone)
    const delay = (tone === 'wrong' ? STUDY_VERDICT_WRONG_MS : STUDY_VERDICT_MS) + STUDY_HOLD_MS
    answerAdvanceTimerRef.current = window.setTimeout(() => {
      advanceWithCardTransition(advance)
      answerAdvanceTimerRef.current = null
    }, delay)
  }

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

  function commitPendingWritten() {
    const pending = pendingWrittenRef.current
    pendingWrittenRef.current = null
    clearAnswerAdvanceTimer()
    setWrittenVerdict(null)
    setFeedback(null)
    setVerdictTone(null)
    setProgressPulse(false)
    if (pending) {
      if (session && (session.type === 'Listening' || session.type === 'Spelling' || session.type === 'Reverse Recall')) {
        setViewIndex(session.currentIndex + 1)
      }
      onAnswer(pending.correct, pending.exercise)
    }
  }

  function finishPendingWritten() {
    advanceWithCardTransition(commitPendingWritten)
  }

  function queueAnswer(correct: boolean, exercise: ExerciseType, autoAdvance: boolean, expected?: string) {
    if (pendingWrittenRef.current || writtenVerdict) return
    pendingWrittenRef.current = { correct, exercise }
    if (expected) setWrittenVerdict({ correct, expected, waitForNext: !autoAdvance })
    setFeedback(correct ? 'correct' : 'incorrect')
    if (autoAdvance) {
      scheduleAutoAdvance(commitPendingWritten, correct ? 'correct' : 'pass')
    }
  }

  function recordMcqDistractors(options: string[], correctMeaning: string) {
    for (const option of options) {
      if (option !== correctMeaning) usedMcqDistractorsRef.current.add(option)
    }
  }

  function finishMcqAnswer(correct: boolean) {
    if (currentWord && quizOptions.length) {
      recordMcqDistractors(quizOptions, displayedMeaning(currentWord, targetLanguage))
    }
    clearMcqAdvanceTimer()
    mcqPendingCorrectRef.current = null
    if (session) setViewIndex(session.currentIndex + 1)
    onAnswer(correct)
    setMcqSelection(null)
    setFeedback(null)
    setVerdictTone(null)
    setProgressPulse(false)
  }

  const handleMcqSelect = useCallback((option: string) => {
    if (mcqSelection || !currentWord) return
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    const correct = option === correctMeaning
    setMcqSelection({ selected: option, correct: correctMeaning })
    mcqPendingCorrectRef.current = correct
    if (correct) {
      scheduleAutoAdvance(() => finishMcqAnswer(true), 'correct')
      return
    }
    setFeedback('incorrect')
    scheduleAutoAdvance(() => finishMcqAnswer(false), 'wrong')
  }, [currentWord, mcqSelection, targetLanguage])

  function passMcq() {
    if (mcqSelection || !currentWord) return
    const correctMeaning = displayedMeaning(currentWord, targetLanguage)
    setMcqSelection({ selected: '', correct: correctMeaning })
    mcqPendingCorrectRef.current = false
    setFeedback('incorrect')
    scheduleAutoAdvance(() => finishMcqAnswer(false), 'pass')
  }

  const handleMcqNext = () => {
    if (mcqPendingCorrectRef.current === null) return
    const correct = mcqPendingCorrectRef.current
    advanceWithCardTransition(() => finishMcqAnswer(correct))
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
    if (session?.type === 'Flashcards') {
      scheduleAutoAdvance(() => {
        setViewIndex(session.currentIndex + 1)
        onAnswer(correct, exercise)
      }, correct ? 'correct' : 'pass')
      return
    }
    queueAnswer(correct, exercise, true)
  }

  function submitSrsAnswer(rating: SrsRating, exercise: ExerciseType = 'meaning') {
    if (!session || session.type !== 'Flashcards') return
    const tone = rating === 'again' ? 'wrong' : rating === 'hard' ? 'pass' : 'correct'
    scheduleAutoAdvance(() => {
      setViewIndex(session.currentIndex + 1)
      onSrsAnswer(rating, exercise)
    }, tone)
  }

  function passQuestion(exercise: ExerciseType) {
    if (!currentWord) return
    if (exercise === 'listening' || exercise === 'spelling' || exercise === 'recall') {
      queueAnswer(false, exercise, true)
      return
    }
    queueAnswer(false, exercise, true, currentWord.word)
  }

  function matchCardKey(card: MatchCard) {
    return `${card.pairId}-${card.type}`
  }

  function matchCardFlashTone(card: MatchCard) {
    return matchFlashCards[matchCardKey(card)]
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
      const pairId = nextSelection[0].pairId
      setMatchFlashCards({
        [matchCardKey(nextSelection[0])]: 'correct',
        [matchCardKey(nextSelection[1])]: 'correct',
      })
      setMatchLocked(true)

      window.setTimeout(() => {
        setMatchFlashCards({})
        setMatchedPairIds((current) => {
          const nextMatched = current.includes(pairId) ? current : [...current, pairId]
          if (nextMatched.length === matchRound?.pairs.length) {
            window.setTimeout(() => {
              setFeedback('correct')
              scheduleAutoAdvance(() => {
                setFeedback(null)
                finishMatchRound()
              }, 'correct')
            }, 120)
          }
          return nextMatched
        })
        setMatchSelection([])
        setMatchLocked(false)
      }, STUDY_VERDICT_MS)
      return
    }

    triggerVerdict('wrong')
    setMatchFlashCards({
      [matchCardKey(nextSelection[0])]: 'wrong',
      [matchCardKey(nextSelection[1])]: 'wrong',
    })
    setMatchLocked(true)
    window.setTimeout(() => {
      setMatchFlashCards({})
      setMatchLocked(false)
      setMatchSelection([])
    }, STUDY_VERDICT_WRONG_MS)
  }

  const isMatchCardSelected = (card: MatchCard) => matchSelection.some((selected) => selected.pairId === card.pairId && selected.type === card.type)

  function finishMatchRound(correct?: boolean) {
    if (session) {
      const nextIndex = Math.min(session.currentIndex + 4, session.wordIds.length)
      setViewIndex(nextIndex)
    }
    onAnswerMatchRound(correct)
  }

  function checkWrittenAnswer(exercise: ExerciseType) {
    if (!currentWord || !answerInput.trim() || pendingWrittenRef.current || writtenVerdict) return
    const answer = answerInput.trim().toLocaleLowerCase()
    const expected = currentWord.word.toLocaleLowerCase()
    const exact = answer === expected
    const minor = exercise !== 'spelling' && !exact && levenshteinDistance(answer, expected) === 1
    const correct = exact || minor
    pendingWrittenRef.current = { correct, exercise }
    setWrittenVerdict({ correct, expected: currentWord.word, waitForNext: false })
    setFeedback(exact ? 'correct' : minor ? 'minor' : 'incorrect')
    scheduleAutoAdvance(commitPendingWritten, correct ? 'correct' : 'wrong')
  }

  const questionCardClassName = [
    'question-card',
    verdictTone ? `is-verdict-${verdictTone}` : '',
    cardPhase !== 'idle' ? `is-card-${cardPhase}` : '',
  ].filter(Boolean).join(' ')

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
          <div className={`study-mode-grid ${selectedMode === 'Listening' ? 'has-listening-open' : ''}`}>
            {studyModeDefinitions.map((mode) => {
              if (mode.id === 'Listening') {
                const listeningOpen = selectedMode === 'Listening'
                return (
                  <div
                    key={mode.id}
                    className={`study-mode-listening-slot ${listeningOpen ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      className={`study-mode-card study-mode-card--listening ${listeningOpen ? 'is-selected is-docked' : ''}`}
                      onClick={() => onModeChange(mode.id)}
                      aria-expanded={listeningOpen}
                    >
                      <span className="study-mode-card__icon" aria-hidden="true">{mode.icon}</span>
                      <strong>{t(mode.titleKey)}</strong>
                      <small>
                        {t(listeningKind === 'paragraph' ? 'study.listeningParagraphDesc' : mode.descKey)}
                      </small>
                      <span className={`study-mode-card__chevron ${listeningOpen ? 'is-open' : ''}`} aria-hidden="true">▾</span>
                    </button>
                    <div
                      className={`study-listening-panel ${listeningOpen ? 'is-open' : ''}`}
                      aria-hidden={!listeningOpen}
                    >
                      <div className="study-listening-kinds" role="group" aria-label={t('studyMode.Listening')}>
                        <button
                          type="button"
                          className={`study-listening-kind ${listeningKind === 'word' ? 'is-selected' : ''}`}
                          onClick={() => onListeningKindChange('word')}
                          title={t('study.listeningWordDesc')}
                          tabIndex={listeningOpen ? 0 : -1}
                        >
                          <strong>{t('study.listeningWord')}</strong>
                        </button>
                        <button
                          type="button"
                          className={`study-listening-kind ${listeningKind === 'paragraph' ? 'is-selected' : ''}`}
                          onClick={() => onListeningKindChange('paragraph')}
                          title={t('study.listeningParagraphDesc')}
                          tabIndex={listeningOpen ? 0 : -1}
                        >
                          <strong>{t('study.listeningParagraph')}</strong>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              }

              return (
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
              )
            })}
          </div>
          {!paragraphListening && (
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
          )}
          {paragraphListening ? (
            <div className="study-cefr-row study-difficulty-row">
              <span className="study-cefr-label">{t('study.difficultyLabel')}</span>
              <div className="study-cefr-chips study-difficulty-chips" role="group" aria-label={t('study.difficultyLabel')}>
                {LISTENING_DIFFICULTIES.map((difficulty) => (
                  <button
                    key={difficulty}
                    type="button"
                    className={`study-cefr-chip ${listeningDifficulty === difficulty ? 'is-active' : ''}`}
                    onClick={() => onListeningDifficultyChange(difficulty)}
                    aria-pressed={listeningDifficulty === difficulty}
                  >
                    {difficultyLabel(difficulty)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
          <div className="study-cefr-row">
            <span className="study-cefr-label">{t('study.cefrLevels')}</span>
            <div className="study-cefr-chips" role="group" aria-label={t('study.cefrLevels')}>
              {CEFR_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`study-cefr-chip ${selectedCefrLevels.includes(level) ? 'is-active' : ''}`}
                  onClick={() => onCefrLevelToggle(level)}
                  aria-pressed={selectedCefrLevels.includes(level)}
                >
                  {level}
                </button>
              ))}
            </div>
            {selectedCefrLevels.length === CEFR_LEVELS.length && (
              <span className="muted-copy study-cefr-all">{t('study.cefrAll')}</span>
            )}
          </div>
          )}
          {selectedPool === 'catalog' && !paragraphListening && (
            <p className="study-catalog-hint muted-copy">{t('study.catalogHint')}</p>
          )}
          <div className="study-hub-actions">
          <button
            className="add-button"
            onClick={() => onStart(selectedMode, selectedSize)}
            disabled={studyStarting || !canStartStudy}
          >
            {studyStarting ? t('study.catalogLoading') : t('study.start')}
          </button>
          {startError && <p className="study-start-error">{startError}</p>}
          <button className="text-link" onClick={onOpenSessions}>{t('study.history')}</button>
          </div>
          <div className="preset-block">
            <div className="preset-heading"><span>{t('study.presets')}</span><button className="text-link" onClick={onCreatePreset}>＋ {t('study.newPreset')}</button></div>
            {presets.length > 0 ? presets.map((preset) => (
              <div className="preset-row" key={preset.id}>
                <button className="preset-start" onClick={() => onStartPreset(preset)}>
                  {preset.name}
                  <small>
                    {t(studyModeTitleKey(preset.mode))} · {preset.size} · {t(`pool.${preset.pool}` as MessageKey)}
                    {presetCefrSummary(preset.cefrLevels) ? ` · ${presetCefrSummary(preset.cefrLevels)}` : ''}
                  </small>
                </button>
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

  if (isParagraphListening(session)) {
    const passage = getPassageById(session.passageId)
    if (!passage) return null
    return (
      <PassageListeningSession
        session={session}
        passage={passage}
        ttsSettings={ttsSettings}
        onAnswer={(correct) => onAnswer(correct, 'listening')}
        onAbandon={onAbandon}
        onBackToHub={onBackToHub}
        onOpenSessions={onOpenSessions}
        onVolumeChange={onVolumeChange}
      />
    )
  }

  const progress = sessionProgress(session)
  if (session.status === 'completed') {
    const summary = sessionSummary(session)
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
          <p className="section-label">{t('study.summaryTitle')}</p>
          <strong>{progress.accuracy}%</strong>
          <span>{t('study.accuracy')}</span>
          <div className="session-stat-row">
            <span>{summary.correct}</span><small>{t('study.summaryCorrect')}</small>
            <span>{summary.incorrect}</span><small>{t('study.summaryIncorrect')}</small>
            <span>{formatStudyDuration(summary.durationMs, locale)}</span><small>{t('study.summaryDuration')}</small>
          </div>
          <div className="session-stat-row"><span>{progress.total}</span><small>{t('study.wordsStudied')}</small><span>{progress.answered}</span><small>{t('study.answersSaved')}</small></div>
          {wrongWords.length > 0 && <div className="wrong-words"><strong>{t('study.needsLook')}</strong><span>{wrongWords.map((word) => word.word).join(', ')}</span></div>}
          <div className="study-complete-actions">
            <button type="button" className="add-button" onClick={onBackToHub}>{t('study.returnToStudy')}</button>
            <button type="button" className="secondary-button" onClick={onOpenSessions}>{t('study.history')}</button>
          </div>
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
        <div className={`study-progress-track${progressPulse ? ' is-pulse' : ''}`}><span style={{ width: `${(progress.answered / progress.total) * 100}%` }} /></div>
        <span className={`study-progress-accuracy${progressPulse ? ' is-bump' : ''}`}>{progress.accuracy}% {t('study.accuracy')}</span>
      </div>
      <article className={questionCardClassName} aria-live="polite">
        <p className="section-label">{t(studyModeTitleKey(session.type))} · {t('study.question', { n: viewIndex + 1 })}</p>
        {isReviewing && displayedWord && reviewResult ? (
          <div className="study-review-card">
            <StudyWordHeader
              word={displayedWord}
              ttsSettings={ttsSettings}
              isSaved={isStudyWordSaved(displayedWord)}
              onSave={() => onSaveStudyWord(displayedWord)}
            />
            {reviewMeaning && (
              <p className="study-review-meaning">{reviewMeaning}</p>
            )}
          </div>
        ) : session.type === 'Reverse Recall' ? (
          <>
            <p className="question-prompt recall-meaning">{meaningOf(currentWord)}</p>
            <input
              ref={writtenAnswerInputRef}
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  checkWrittenAnswer('recall')
                }
              }}
              placeholder={t('study.recallPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <>
                  <button className="answer-button still-learning" onClick={() => passQuestion('recall')}>{t('study.pass')}</button>
                  <button
                    type="button"
                    className="answer-button knew-it"
                    onClick={() => checkWrittenAnswer('recall')}
                    disabled={!answerInput.trim()}
                  >
                    {t('study.checkAnswer')}
                  </button>
                </>
              )}
              {writtenVerdict?.waitForNext && (
                <button type="button" className="answer-button knew-it" onClick={finishPendingWritten}>{t('study.next')}</button>
              )}
            </div>
          </>
        ) : session.type === 'Spelling' && !spellingReady ? (
          <>
            <StudyWordHeader
              word={currentWord}
              ttsSettings={ttsSettings}
              isSaved={isStudyWordSaved(currentWord)}
              onSave={() => onSaveStudyWord(currentWord)}
            />
            {spellingPromptOf(currentWord) && (
              <p className="question-prompt spelling-meaning">{spellingPromptOf(currentWord)}</p>
            )}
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
              ref={writtenAnswerInputRef}
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  checkWrittenAnswer('spelling')
                }
              }}
              placeholder={t('study.spellingPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <>
                  <button className="answer-button still-learning" onClick={() => passQuestion('spelling')}>{t('study.pass')}</button>
                  <button
                    type="button"
                    className="answer-button knew-it"
                    onClick={() => checkWrittenAnswer('spelling')}
                    disabled={!answerInput.trim()}
                  >
                    {t('study.checkSpelling')}
                  </button>
                </>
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
              ref={writtenAnswerInputRef}
              className={`written-answer${writtenVerdict ? (writtenVerdict.correct ? ' is-correct' : ' is-wrong') : ''}`}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  checkWrittenAnswer('listening')
                }
              }}
              placeholder={t('study.listenPlaceholder')}
              disabled={Boolean(writtenVerdict)}
              autoFocus
            />
            <div className="written-actions">
              {!writtenVerdict && (
                <>
                  <button className="answer-button still-learning" onClick={() => passQuestion('listening')}>{t('study.pass')}</button>
                  <button
                    type="button"
                    className="answer-button knew-it"
                    onClick={() => checkWrittenAnswer('listening')}
                    disabled={!answerInput.trim()}
                  >
                    {t('study.checkAnswer')}
                  </button>
                  <button
                    type="button"
                    className={`answer-button save-word${isStudyWordSaved(currentWord) ? ' is-saved' : ''}`}
                    onClick={() => onSaveStudyWord(currentWord)}
                    disabled={isStudyWordSaved(currentWord)}
                  >
                    {isStudyWordSaved(currentWord) ? t('explorer.saved') : t('study.save')}
                  </button>
                  <button
                    type="button"
                    className={`answer-button learn-word${selfCheckMeaningOpen ? ' is-active' : ''}`}
                    onClick={() => setSelfCheckMeaningOpen((open) => !open)}
                    aria-expanded={selfCheckMeaningOpen}
                  >
                    {t('study.learn')}
                  </button>
                </>
              )}
              {writtenVerdict?.waitForNext && (
                <button type="button" className="answer-button knew-it" onClick={finishPendingWritten}>{t('study.next')}</button>
              )}
            </div>
            <div className={`study-selfcheck-meaning${selfCheckMeaningOpen ? ' is-open' : ''}`} aria-hidden={!selfCheckMeaningOpen}>
              <div className="study-selfcheck-meaning__inner">
                <p className="study-selfcheck-meaning__label">{t('label.meaning')}</p>
                <p className="study-selfcheck-meaning__text">
                  {spellingPromptOf(currentWord) || meaningOf(currentWord)}
                </p>
              </div>
            </div>
          </>
        ) : session.type === 'Classic Quiz' ? (
          <>
            <StudyWordHeader
              word={currentWord}
              ttsSettings={ttsSettings}
              isSaved={isStudyWordSaved(currentWord)}
              onSave={() => onSaveStudyWord(currentWord)}
            />
            <p className="question-prompt">{t('study.chooseMeaning')}</p>
            <div className="quiz-options">
              {quizOptions.map((option, index) => {
                const isCorrectOption = option === meaningOf(currentWord)
                const isSelected = mcqSelection?.selected === option
                const showCorrect = Boolean(mcqSelection && isCorrectOption && mcqSelection.selected === mcqSelection.correct)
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
            {!mcqSelection && (
              <div className="written-actions">
                <button className="answer-button still-learning" onClick={passMcq}>{t('study.pass')}</button>
              </div>
            )}
          </>
        ) : session.type === 'Match Game' && matchRound ? (
          <>
            <p className="question-prompt">{t('study.matchPrompt')}</p>
            <div className="match-round">
              <div className="match-round-column">
                {matchRound.words.map((card) => (
                  <button
                    key={`${card.pairId}-word`}
                    className={`match-card match-card--word ${isMatchCardSelected(card) ? 'is-selected' : ''} ${matchedPairIds.includes(card.pairId) ? 'is-matched' : ''} ${matchCardFlashTone(card) === 'correct' ? 'is-flash-correct' : ''} ${matchCardFlashTone(card) === 'wrong' ? 'is-flash-wrong' : ''}`}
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
                    className={`match-card match-card--meaning ${isMatchCardSelected(card) ? 'is-selected' : ''} ${matchedPairIds.includes(card.pairId) ? 'is-matched' : ''} ${matchCardFlashTone(card) === 'correct' ? 'is-flash-correct' : ''} ${matchCardFlashTone(card) === 'wrong' ? 'is-flash-wrong' : ''}`}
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
              <button className="answer-button still-learning" disabled={matchedPairIds.length === matchRound.pairs.length || Boolean(feedback)} onClick={() => scheduleAutoAdvance(() => finishMatchRound(false), 'pass')}>{t('study.pass')}</button>
            </div>
          </>
        ) : (
          <>
            <StudyWordHeader
              word={currentWord}
              ttsSettings={ttsSettings}
              isSaved={isStudyWordSaved(currentWord)}
              onSave={() => onSaveStudyWord(currentWord)}
              showSaveButton={false}
            />
            <p className="question-prompt">{t('study.promptKnow')}</p>
            {session.isDailyReview ? (
              <div className="answer-actions srs-actions">
                <button className="answer-button srs-again" onClick={() => submitSrsAnswer('again')}>{t('srs.again')}</button>
                <button className="answer-button srs-hard" onClick={() => submitSrsAnswer('hard')}>{t('srs.hard')}</button>
                <button className="answer-button srs-good" onClick={() => submitSrsAnswer('good')}>{t('srs.good')}</button>
                <button className="answer-button srs-easy" onClick={() => submitSrsAnswer('easy')}>{t('srs.easy')}</button>
              </div>
            ) : (
            <div className="answer-actions">
              <button className="answer-button still-learning" onClick={() => submitAnswer(false)}>{t('study.pass')}</button>
              <button className="answer-button got-it" onClick={() => submitAnswer(true)}>{t('study.gotIt')}</button>
              <button
                type="button"
                className={`answer-button save-word${isStudyWordSaved(currentWord) ? ' is-saved' : ''}`}
                onClick={() => onSaveStudyWord(currentWord)}
                disabled={isStudyWordSaved(currentWord)}
              >
                {isStudyWordSaved(currentWord) ? t('explorer.saved') : t('study.save')}
              </button>
              <button
                type="button"
                className={`answer-button learn-word${selfCheckMeaningOpen ? ' is-active' : ''}`}
                onClick={() => setSelfCheckMeaningOpen((open) => !open)}
                aria-expanded={selfCheckMeaningOpen}
              >
                {t('study.learn')}
              </button>
            </div>
            )}
            <div className={`study-selfcheck-meaning${selfCheckMeaningOpen ? ' is-open' : ''}`} aria-hidden={!selfCheckMeaningOpen}>
              <div className="study-selfcheck-meaning__inner">
                <p className="study-selfcheck-meaning__label">{t('label.meaning')}</p>
                <p className="study-selfcheck-meaning__text">
                  {spellingPromptOf(currentWord) || meaningOf(currentWord)}
                </p>
              </div>
            </div>
          </>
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

type SessionsPageProps = {
  sessions: StudySession[]
  words: WordRecord[]
  scores: Record<string, AdaptiveWordScore>
  goals: LearningGoalsState
  selectedSessionId: string | null
  statusFilter: SessionStatusFilter
  onSelectSession: (id: string) => void
  onStatusFilterChange: (filter: SessionStatusFilter) => void
  onContinue: (id: string) => void
  onAbandon: (id: string) => void
  onDeleteSessions: (ids: string[]) => void
  onDeleteAllSessions: () => void
  onStart: () => void
}

type SessionTab = {
  id: SessionStatusFilter
  labelKey: MessageKey
  count: number
}

function sessionModeSlug(mode: StudyMode) {
  return mode.toLowerCase().replace(/\s+/g, '-')
}

function sessionModeMeta(mode: StudyMode) {
  return studyModeDefinitions.find((definition) => definition.id === mode)
}

function sessionPoolLabel(session: StudySession, t: ReturnType<typeof useI18n>) {
  if (session.pool === 'tag' && session.poolTag) return session.poolTag
  if (session.pool) return t(`pool.${session.pool}` as MessageKey)
  return t('pool.all')
}

type SessionDetailPanelProps = {
  session: StudySession | null
  words: WordRecord[]
  targetLanguage: string
  ttsSettings: UserSettings
  contextPanelOpen: boolean
  isLastSession: boolean
  isWordInLibrary: (word: WordRecord) => boolean
  onCollapse: () => void
  onContinue: (id: string) => void
  onAbandon: (id: string) => void
  onDelete: (id: string) => void
  onSaveWord: (word: WordRecord) => void
}

function SessionDetailPanel({
  session,
  words,
  targetLanguage,
  ttsSettings,
  contextPanelOpen,
  isLastSession,
  isWordInLibrary,
  onCollapse,
  onContinue,
  onAbandon,
  onDelete,
  onSaveWord,
}: SessionDetailPanelProps) {
  const t = useI18n()
  const locale = useLocale()
  const [pendingDelete, setPendingDelete] = useState(false)

  if (!session) {
    return (
      <>
        <div className="context-header">
          <button
            className="icon-button brand-action"
            aria-label={t('aria.collapseContext')}
            aria-expanded={contextPanelOpen}
            onClick={onCollapse}
          >
            ◧
          </button>
        </div>
        <div className="context-empty session-detail-empty">
          <span>◴</span>
          <p>{t('sessions.selectSession')}</p>
        </div>
      </>
    )
  }

  const progress = sessionProgress(session)
  const modeMeta = sessionModeMeta(session.type)
  const sessionWords = session.wordIds
    .map((wordId) => words.find((word) => word.id === wordId))
    .filter((word): word is WordRecord => Boolean(word))
  const studyDuration = formatStudyDuration(sessionStudyDurationMs(session), locale)

  return (
    <>
      <div className="context-header">
        <button
          className="icon-button brand-action"
          aria-label={t('aria.collapseContext')}
          aria-expanded={contextPanelOpen}
          onClick={onCollapse}
        >
          ◧
        </button>
      </div>
      <div className="session-detail-panel">
        <div className="session-detail-panel__header">
          <span className={`session-type-pill session-type-pill--${sessionModeSlug(session.type)}`}>
            <span aria-hidden="true">{modeMeta?.icon ?? '▤'}</span>
            {t(studyModeTitleKey(session.type))}
          </span>
          <span className={`session-status ${session.status}`}>{t(`sessionStatus.${session.status}` as MessageKey)}</span>
        </div>
        <h2 className="session-detail-panel__title">
          {session.title}
          {isLastSession && <span className="session-last-badge">{t('sessions.lastSession')}</span>}
        </h2>
        <p className="session-detail-panel__meta">{t('sessions.updatedOn', { date: formatDate(session.updatedAt, locale) })}</p>

        <div className="session-detail-metrics">
          <div>
            <span>{t('sessions.col.words')}</span>
            <strong>{t('sessions.progress', { answered: progress.answered, total: progress.total })}</strong>
          </div>
          <div>
            <span>{t('sessions.col.accuracy')}</span>
            <strong>{progress.answered ? `${progress.accuracy}%` : '—'}</strong>
          </div>
          <div>
            <span>{t('sessions.studyTime')}</span>
            <strong>{progress.answered ? studyDuration : '—'}</strong>
          </div>
          <div>
            <span>{t('sessions.pool')}</span>
            <strong>{sessionPoolLabel(session, t)}</strong>
          </div>
        </div>

        <div className="session-detail-progress" aria-hidden={!progress.total}>
          <div className="session-detail-progress__bar">
            <span style={{ width: `${progress.total ? (progress.answered / progress.total) * 100 : 0}%` }} />
          </div>
        </div>

        {sessionWords.length > 0 && (
          <section className="session-detail-words">
            <p className="section-label">{t('sessions.wordsPreview')}</p>
            <ul className="session-detail-word-list">
              {sessionWords.slice(0, 10).map((word) => {
                const saved = isWordInLibrary(word)
                return (
                  <li key={word.id} className="session-detail-word-row">
                    <div className="session-detail-word-copy">
                      <strong>{word.word}</strong>
                      <span>{displayedMeaning(word, targetLanguage)}</span>
                    </div>
                    <div className="session-detail-word-actions">
                      <TtsButton text={word.word} settings={ttsSettings} compact />
                      {!saved && (
                        <button
                          type="button"
                          className="copy-icon-button explorer-save-icon-button"
                          onClick={() => onSaveWord(word)}
                          aria-label={t('library.saveWord')}
                          title={t('saveToLibrary')}
                        >
                          <img
                            src={addIcon}
                            alt=""
                            width={15}
                            height={15}
                            className="copy-asset-icon explorer-add-icon"
                          />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="session-detail-actions">
          {session.status === 'in-progress' && (
            <>
              <button type="button" className="add-button" onClick={() => onContinue(session.id)}>
                {t('sessions.continue')}
              </button>
              <button type="button" className="text-link delete-link" onClick={() => onAbandon(session.id)}>
                {t('sessions.abandon')}
              </button>
            </>
          )}
          <button type="button" className="text-link delete-link" onClick={() => setPendingDelete(true)}>
            {t('sessions.delete')}
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={pendingDelete}
        title={t('sessions.delete')}
        message={t('sessions.confirmDeleteSelected', { count: 1 })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        tone="danger"
        onConfirm={() => {
          onDelete(session.id)
          setPendingDelete(false)
        }}
        onCancel={() => setPendingDelete(false)}
      />
    </>
  )
}

function SessionsPage({
  sessions,
  words,
  scores,
  goals,
  selectedSessionId,
  statusFilter,
  onSelectSession,
  onStatusFilterChange,
  onContinue,
  onAbandon,
  onDeleteSessions,
  onDeleteAllSessions,
  onStart,
}: SessionsPageProps) {
  const completedCount = sessions.filter((session) => session.status === 'completed').length
  const inProgressCount = sessions.filter((session) => session.status === 'in-progress').length
  const abandonedCount = sessions.filter((session) => session.status === 'abandoned').length
  const t = useI18n()
  const locale = useLocale()
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([])
  const [pendingDelete, setPendingDelete] = useState<'selected' | 'all' | null>(null)

  const tabs: SessionTab[] = [
    { id: 'all', labelKey: 'sessions.tab.all', count: sessions.length },
    { id: 'completed', labelKey: 'sessions.tab.completed', count: completedCount },
    { id: 'in-progress', labelKey: 'sessions.tab.inProgress', count: inProgressCount },
    { id: 'abandoned', labelKey: 'sessions.tab.abandoned', count: abandonedCount },
  ]

  const visibleSessions = useMemo(
    () => sortSessionsForDisplay(filterSessionsByStatus(sessions, statusFilter)),
    [sessions, statusFilter],
  )

  const lastSessionId = useMemo(() => getLastSessionId(sessions), [sessions])

  const allSelected = visibleSessions.length > 0 && selectedSessionIds.length === visibleSessions.length

  useEffect(() => {
    setSelectedSessionIds((current) => current.filter((id) => visibleSessions.some((session) => session.id === id)))
  }, [visibleSessions])

  function toggleSessionSelection(sessionId: string) {
    setSelectedSessionIds((current) => (
      current.includes(sessionId)
        ? current.filter((id) => id !== sessionId)
        : [...current, sessionId]
    ))
  }

  function toggleAllSessions() {
    setSelectedSessionIds(allSelected ? [] : visibleSessions.map((session) => session.id))
  }

  function handleDeleteSelected() {
    if (!selectedSessionIds.length) return
    setPendingDelete('selected')
  }

  function handleDeleteAll() {
    if (!sessions.length) return
    setPendingDelete('all')
  }

  function confirmPendingDelete() {
    if (pendingDelete === 'selected') {
      onDeleteSessions(selectedSessionIds)
      setSelectedSessionIds([])
    } else if (pendingDelete === 'all') {
      onDeleteAllSessions()
      setSelectedSessionIds([])
    }
    setPendingDelete(null)
  }

  return (
    <section className="sessions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('sessions.eyebrow')}</p>
          <h1>{t('sessions.title')} <span>{t('sessions.totalN', { count: sessions.length })}</span></h1>
          <p className="settings-description">{t('sessions.subtitle')}</p>
        </div>
        <div className="sessions-heading-actions">
          {sessions.length > 0 && (
            <button type="button" className="text-link delete-link" onClick={handleDeleteAll}>{t('sessions.deleteAll')}</button>
          )}
          <button type="button" className="add-button" onClick={onStart}>＋ {t('sessions.new')}</button>
        </div>
      </div>

      <LearningStatsPanel sessions={sessions} words={words} scores={scores} goals={goals} />

      <div className="sessions-summary">
        <button type="button" className={statusFilter === 'all' ? 'is-active' : ''} onClick={() => onStatusFilterChange('all')}>
          <strong>{sessions.length}</strong>
          <span>{t('sessions.total')}</span>
        </button>
        <button type="button" className={statusFilter === 'completed' ? 'is-active' : ''} onClick={() => onStatusFilterChange('completed')}>
          <strong>{completedCount}</strong>
          <span>{t('sessions.completed')}</span>
        </button>
        <button type="button" className={statusFilter === 'in-progress' ? 'is-active' : ''} onClick={() => onStatusFilterChange('in-progress')}>
          <strong>{inProgressCount}</strong>
          <span>{t('sessions.inProgress')}</span>
        </button>
        <button type="button" className={statusFilter === 'abandoned' ? 'is-active' : ''} onClick={() => onStatusFilterChange('abandoned')}>
          <strong>{abandonedCount}</strong>
          <span>{t('sessions.abandoned')}</span>
        </button>
      </div>

      <div className="sessions-tabs" role="tablist" aria-label={t('sessions.title')}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.id}
            className={statusFilter === tab.id ? 'active' : ''}
            onClick={() => onStatusFilterChange(tab.id)}
          >
            {t(tab.labelKey)}
            <span>{tab.count}</span>
          </button>
        ))}
      </div>

      {sessions.length > 0 && (
        <div className="sessions-toolbar">
          <label className="selection-count">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAllSessions}
              aria-label={t('sessions.selectAll')}
            />
            {t('sessions.selected', { count: selectedSessionIds.length })}
          </label>
          <AnimatedReveal show={selectedSessionIds.length > 0} variant="bar" className="sessions-action-reveal">
            <button type="button" className="sessions-action delete" onClick={handleDeleteSelected}>
              {t('sessions.deleteSelected')}
            </button>
          </AnimatedReveal>
        </div>
      )}

      <div className="sessions-table">
        {visibleSessions.length > 0 && (
          <div className="sessions-table-head" aria-hidden="true">
            <span />
            <span>{t('sessions.col.session')}</span>
            <span>{t('sessions.col.type')}</span>
            <span>{t('sessions.col.words')}</span>
            <span>{t('sessions.col.accuracy')}</span>
            <span>{t('sessions.col.date')}</span>
            <span>{t('sessions.col.status')}</span>
          </div>
        )}

        {visibleSessions.length ? visibleSessions.map((session) => {
          const progress = sessionProgress(session)
          const modeMeta = sessionModeMeta(session.type)
          const knownWordCount = session.wordIds.filter((id) => words.some((word) => word.id === id)).length

          return (
            <article
              className={`session-table-row${selectedSessionId === session.id ? ' is-selected' : ''}${session.status === 'in-progress' ? ' is-active' : ''}`}
              key={session.id}
              tabIndex={0}
              onClick={() => onSelectSession(session.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectSession(session.id)
                }
              }}
            >
              <input
                type="checkbox"
                className="session-select"
                checked={selectedSessionIds.includes(session.id)}
                onClick={(event) => event.stopPropagation()}
                onChange={() => toggleSessionSelection(session.id)}
                aria-label={t('aria.selectSession', { title: session.title })}
              />
              <div className="session-table-session">
                <span className={`session-type-icon session-type-icon--${sessionModeSlug(session.type)}`} aria-hidden="true">
                  {modeMeta?.icon ?? '▤'}
                </span>
                <div className="session-copy">
                  <div className="session-copy-title">
                    <strong>{session.title}</strong>
                    {session.id === lastSessionId && (
                      <span className="session-last-badge">{t('sessions.lastSession')}</span>
                    )}
                  </div>
                  <span>{sessionPoolLabel(session, t)}</span>
                </div>
              </div>
              <span className={`session-type-pill session-type-pill--${sessionModeSlug(session.type)}`}>
                {t(studyModeTitleKey(session.type))}
              </span>
              <span className="session-table-words">{progress.answered}/{progress.total}</span>
              <div className="session-accuracy-cell">
                <div className="session-accuracy-bar" aria-hidden="true">
                  <span style={{ width: `${progress.answered ? progress.accuracy : 0}%` }} />
                </div>
                <span>{progress.answered ? `${progress.accuracy}%` : '—'}</span>
              </div>
              <span className="session-table-date">{formatDate(session.updatedAt, locale)}</span>
              <div className="session-table-status">
                <span className={`session-status ${session.status}`}>{t(`sessionStatus.${session.status}` as MessageKey)}</span>
                {session.status === 'in-progress' ? (
                  <div className="session-row-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={(event) => {
                        event.stopPropagation()
                        onContinue(session.id)
                      }}
                    >
                      {t('sessions.continue')}
                    </button>
                    <button
                      type="button"
                      className="text-link delete-link"
                      onClick={(event) => {
                        event.stopPropagation()
                        onAbandon(session.id)
                      }}
                    >
                      {t('sessions.abandon')}
                    </button>
                  </div>
                ) : (
                  <span className="session-result">{t('sessions.result', { accuracy: progress.accuracy, count: knownWordCount })}</span>
                )}
              </div>
            </article>
          )
        }) : sessions.length ? (
          <div className="empty-state">
            <span className="empty-icon">◴</span>
            <h2>{t('sessions.emptyFilter')}</h2>
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">◴</span>
            <h2>{t('sessions.emptyTitle')}</h2>
            <p>{t('sessions.emptyBody')}</p>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete === 'all' ? t('sessions.deleteAll') : t('sessions.deleteSelected')}
        message={pendingDelete === 'all'
          ? t('sessions.confirmDeleteAll', { count: sessions.length })
          : t('sessions.confirmDeleteSelected', { count: selectedSessionIds.length })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        tone="danger"
        onConfirm={confirmPendingDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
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
  maturity: WordMaturity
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
  maturity,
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
        <h3>{word.word} <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} /> <MaturityBadge level={maturity} compact /> <TtsButton text={word.word} settings={ttsSettings} compact /></h3>
        <p>{displayedMeaning(word, ttsSettings.targetLanguage)}</p>
        <div className="card-footer">
          <OriginBadge source={captureSourceOf(word)} t={t} />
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
      <div className="word-cell">
        <div className="word-cell-title">
          <strong>{word.word}</strong>
          <TtsButton text={word.word} settings={ttsSettings} compact />
        </div>
        <p className="word-cell-meaning" title={displayedMeaning(word, ttsSettings.targetLanguage)}>
          {displayedMeaning(word, ttsSettings.targetLanguage) || '—'}
        </p>
      </div>
      <div className="word-meta-badges">
        <CefrBadge level={resolveCefrLevel(word.word, word.cefr)} />
        <MaturityBadge level={maturity} compact />
      </div>
      <span className="source-cell">
        <OriginBadge source={captureSourceOf(word)} t={t} />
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

function CefrBadge({ level }: { level?: string | null }) {
  if (!level) return null
  const advanced = level === 'C1' || level === 'C2'
  return (
    <span className={`cefr-tag${advanced ? ' advanced' : ''}`} title={`CEFR ${level}`}>
      {level}
    </span>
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
