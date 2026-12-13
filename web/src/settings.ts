export type Theme = 'dark' | 'light' | 'system'
export type TtsAccent = 'US' | 'UK'
export type SiteLanguage = 'English' | 'Turkish' | 'French' | 'German' | 'Spanish' | 'Italian'

export type UserSettings = {
  theme: Theme
  siteLanguage: SiteLanguage
  sourceLanguage: string
  targetLanguage: string
  ttsAccent: TtsAccent
  playbackSpeed: number
  pronunciationVolume: number
  dailyGoalWords: number
}

export const SETTINGS_STORAGE_KEY = 'wordlistener.settings.v1'

export const defaultSettings: UserSettings = {
  theme: 'dark',
  siteLanguage: 'English',
  sourceLanguage: 'English',
  targetLanguage: 'Turkish',
  ttsAccent: 'US',
  playbackSpeed: 1,
  pronunciationVolume: 0.8,
  dailyGoalWords: 10,
}

export const dailyGoalOptions = [5, 10, 15, 20, 30]

export const languageOptions = ['English', 'Turkish', 'German', 'Spanish', 'French', 'Italian']
export const siteLanguageOptions: SiteLanguage[] = ['English', 'Turkish', 'French', 'German', 'Spanish', 'Italian']
export const playbackSpeedOptions = [0.75, 1, 1.25, 1.5, 2, 2.5, 3]
export const pronunciationVolumeOptions = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]

export function loadSettings(): UserSettings {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!stored) return defaultSettings

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object') return defaultSettings

    const candidate = parsed as Partial<UserSettings>
    return {
      ...defaultSettings,
      ...candidate,
      theme: isTheme(candidate.theme) ? candidate.theme : defaultSettings.theme,
      siteLanguage: isSiteLanguage(candidate.siteLanguage) ? candidate.siteLanguage : defaultSettings.siteLanguage,
      ttsAccent: candidate.ttsAccent === 'UK' ? 'UK' : defaultSettings.ttsAccent,
      playbackSpeed: isPlaybackSpeed(candidate.playbackSpeed)
        ? candidate.playbackSpeed
        : defaultSettings.playbackSpeed,
      pronunciationVolume: isPronunciationVolume(candidate.pronunciationVolume)
        ? candidate.pronunciationVolume
        : defaultSettings.pronunciationVolume,
      dailyGoalWords: isDailyGoal(candidate.dailyGoalWords)
        ? candidate.dailyGoalWords
        : defaultSettings.dailyGoalWords,
    }
  } catch {
    return defaultSettings
  }
}

export function saveSettings(settings: UserSettings) {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
}

export function resetSettings() {
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
  return defaultSettings
}

function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light' || value === 'system'
}

function isSiteLanguage(value: unknown): value is SiteLanguage {
  return siteLanguageOptions.includes(value as SiteLanguage)
}

function isPlaybackSpeed(value: unknown): value is number {
  return playbackSpeedOptions.includes(value as number)
}

function isDailyGoal(value: unknown): value is number {
  return typeof value === 'number' && dailyGoalOptions.includes(value)
}

function isPronunciationVolume(value: unknown): value is number {
  return pronunciationVolumeOptions.includes(value as number)
}

export function snapPronunciationVolume(value: number) {
  const clamped = Math.min(1, Math.max(0, value))
  return pronunciationVolumeOptions.reduce((best, option) => (
    Math.abs(option - clamped) < Math.abs(best - clamped) ? option : best
  ))
}

