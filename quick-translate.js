(function () {
    'use strict';

    if (window.__wlQuickTranslateLoaded) return;
    window.__wlQuickTranslateLoaded = true;

    // ── Language config (mirrors translate.js LANGUAGES) ──
    const LANGUAGES = {
        en: 'English',
        tr: 'Türkçe',
        de: 'Deutsch',
        fr: 'Français',
        es: 'Español',
        it: 'Italiano',
        ru: 'Русский',
        ar: 'العربية'
    };

    // ── State (memory-only, never persisted) ──
    let isOpen = false;
    let sourceLang = 'en';
    let targetLang = 'tr';
    let currentMode = 'full';
    let requestCounter = 0;
    let debounceTimer = null;
    let activeTranslationController = null;
    let copyFeedbackTimer = null;
    let sourceCopyFeedbackTimer = null;
    let activeSpeechSide = null;
    let activeUtterance = null;

    // ── DOM refs (created lazily) ──
    let host = null;
    let shadow = null;
    let panelEl = null;
    let inputEl = null;
    let resultEl = null;
    let statusEl = null;
    let titleEl = null;
    let sourceLanguageKindEl = null;
    let targetLanguageKindEl = null;
    let retryBtnEl = null;
    let sourceSelectEl = null;
    let targetSelectEl = null;
    let swapBtnEl = null;
    let settingsDrawerEl = null;
    let fontFamilySelectEl = null;
    let fontSizeInputEl = null;
    let fontSizeValueEl = null;
    let letterSpacingInputEl = null;
    let letterSpacingValueEl = null;
    let textColorInputEl = null;
    let backgroundColorInputEl = null;
    let opacityInputEl = null;
    let opacityValueEl = null;
    let fontImportInputEl = null;
    let fontImportFeedbackEl = null;
    let borderRadiusInputEl = null;
    let borderRadiusValueEl = null;
    let panelBorderColorInputEl = null;
    let sourceTextColorInputEl = null;
    let targetTextColorInputEl = null;
    let settingsToggleBtnEl = null;
    let settingsAppearanceBtnEl = null;
    let settingsBehaviorBtnEl = null;
    let appearanceSettingsContentEl = null;
    let behaviorSettingsContentEl = null;
    let rememberPositionInputEl = null;
    let rememberSizeInputEl = null;
    let alwaysCenterInputEl = null;
    let sourceSpeakBtnEl = null;
    let sourceCopyBtnEl = null;
    let sourceSaveBtnEl = null;
    let sourceSaveFeedbackEl = null;
    let targetSpeakBtnEl = null;
    let copyBtnEl = null;
    let copyFeedbackEl = null;
    let sourceCopyFeedbackEl = null;
    let dragState = null;
    let resizeState = null;
    let panelOpenToken = 0;
    let currentResultRequestId = 0;
    let saveInFlight = false;
    let saveButtonState = 'idle';
    let saveFeedbackTimer = null;
    let appearanceSettingsOpen = false;
    let appearanceSaveTimer = null;
    let behaviorSaveTimer = null;
    let settingsSection = 'appearance';
    let panelPreferences = null;
    let modeSwitchToken = 0;

    // ── Language preferences ──
    // Reuses the same storage key as popup translate.js
    const LANG_STORAGE_KEY = 'translateLanguages';
    const PANEL_STORAGE_KEY = 'quickTranslatePanel';
    const MODE_STORAGE_KEY = 'quickTranslateMode';
    const BEHAVIOR_STORAGE_KEY = 'quickTranslateBehavior';
    const APPEARANCE_STORAGE_KEY = 'quickTranslateAppearance';
    const CUSTOM_FONT_STORAGE_KEY = 'quickTranslateCustomFont';
    const MAX_CUSTOM_FONT_BYTES = 1.5 * 1024 * 1024;
    const TRANSLATION_TIMEOUT_MS = 10000;
    const PANEL_MODES = Object.freeze({
        full: 'full',
        compact: 'compact'
    });
    const DEFAULT_APPEARANCE = Object.freeze({
        fontFamily: 'IBM Plex Sans',
        fontSize: 15,
        textColor: '#cad3f5',
        backgroundColor: '#1e2030',
        opacity: 1,
        borderRadius: 7,
        panelBorderColor: '#494d64',
        sourceTextColor: '#cad3f5',
        targetTextColor: '#cad3f5',
        letterSpacing: 0
    });
    const DEFAULT_BEHAVIOR = Object.freeze({
        rememberPosition: true,
        rememberSize: true,
        alwaysCenterOnOpen: false
    });
    let behavior = { ...DEFAULT_BEHAVIOR };
    const FONT_FAMILIES = Object.freeze({
        'IBM Plex Sans': '"IBM Plex Sans", sans-serif',
        'System UI': 'system-ui, sans-serif',
        'Arial': 'Arial, sans-serif',
        'Georgia': 'Georgia, serif',
        'Monospace': 'ui-monospace, SFMono-Regular, Consolas, monospace'
    });
    const FONT_FORMATS = Object.freeze({
        ttf: 'truetype',
        otf: 'opentype',
        woff: 'woff',
        woff2: 'woff2'
    });
    const APPEARANCE_LIMITS = Object.freeze({
        minFontSize: 12,
        maxFontSize: 20,
        minOpacity: 0.55,
        maxOpacity: 1,
        minBorderRadius: 0,
        maxBorderRadius: 18,
        minLetterSpacing: -0.5,
        maxLetterSpacing: 2
    });
    let appearance = { ...DEFAULT_APPEARANCE };
    let customFontAsset = null;
    const TTS_LOCALES = {
        en: 'en-US',
        tr: 'tr-TR',
        de: 'de-DE',
        fr: 'fr-FR',
        es: 'es-ES',
        it: 'it-IT',
        ru: 'ru-RU',
        ar: 'ar-SA'
    };

    async function loadLangPrefs() {
        try {
            const data = await chrome.storage.local.get([LANG_STORAGE_KEY]);
            const prefs = data?.[LANG_STORAGE_KEY];
            if (prefs?.sourceLang && LANGUAGES[prefs.sourceLang]) sourceLang = prefs.sourceLang;
            if (prefs?.targetLang && LANGUAGES[prefs.targetLang]) targetLang = prefs.targetLang;
            if (sourceLang === targetLang) { sourceLang = 'en'; targetLang = 'tr'; }
        } catch { /* use defaults */ }
        syncSelects();
    }

    async function saveLangPrefs() {
        try {
            await chrome.storage.local.set({
                [LANG_STORAGE_KEY]: { sourceLang, targetLang }
            });
        } catch { /* non-critical */ }
    }

    function clampAppearanceValue(value, minimum, maximum, fallback) {
        const number = Number(value);
        return Number.isFinite(number)
            ? Math.min(maximum, Math.max(minimum, number))
            : fallback;
    }

    function sanitizeHexColor(value, fallback) {
        return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
            ? value.toLowerCase()
            : fallback;
    }

    function isCustomFontFamily(value) {
        return Boolean(customFontAsset?.family && value === customFontAsset.family);
    }

    function getFontFamilyCss(family) {
        if (FONT_FAMILIES[family]) return FONT_FAMILIES[family];
        if (isCustomFontFamily(family)) return `"${family}", sans-serif`;
        return FONT_FAMILIES['IBM Plex Sans'];
    }

    function sanitizeAppearancePreferences(raw) {
        const prefs = raw && typeof raw === 'object' ? raw : {};
        return {
            fontFamily: FONT_FAMILIES[prefs.fontFamily] || isCustomFontFamily(prefs.fontFamily)
                ? prefs.fontFamily
                : DEFAULT_APPEARANCE.fontFamily,
            fontSize: clampAppearanceValue(
                prefs.fontSize,
                APPEARANCE_LIMITS.minFontSize,
                APPEARANCE_LIMITS.maxFontSize,
                DEFAULT_APPEARANCE.fontSize
            ),
            textColor: sanitizeHexColor(
                prefs.textColor,
                DEFAULT_APPEARANCE.textColor
            ),
            backgroundColor: sanitizeHexColor(
                prefs.backgroundColor,
                DEFAULT_APPEARANCE.backgroundColor
            ),
            opacity: clampAppearanceValue(
                prefs.opacity,
                APPEARANCE_LIMITS.minOpacity,
                APPEARANCE_LIMITS.maxOpacity,
                DEFAULT_APPEARANCE.opacity
            ),
            borderRadius: clampAppearanceValue(
                prefs.borderRadius,
                APPEARANCE_LIMITS.minBorderRadius,
                APPEARANCE_LIMITS.maxBorderRadius,
                DEFAULT_APPEARANCE.borderRadius
            ),
            panelBorderColor: sanitizeHexColor(
                prefs.panelBorderColor,
                DEFAULT_APPEARANCE.panelBorderColor
            ),
            sourceTextColor: sanitizeHexColor(
                prefs.sourceTextColor,
                DEFAULT_APPEARANCE.sourceTextColor
            ),
            targetTextColor: sanitizeHexColor(
                prefs.targetTextColor,
                DEFAULT_APPEARANCE.targetTextColor
            ),
            letterSpacing: clampAppearanceValue(
                prefs.letterSpacing,
                APPEARANCE_LIMITS.minLetterSpacing,
                APPEARANCE_LIMITS.maxLetterSpacing,
                DEFAULT_APPEARANCE.letterSpacing
            )
        };
    }

    function getFontFileExtension(fileName) {
        const match = /\.([^.]+)$/.exec(fileName || '');
        const extension = match ? match[1].toLowerCase() : '';
        return FONT_FORMATS[extension] ? extension : '';
    }

    function makeCustomFontFamily(fileName) {
        const baseName = (fileName || 'Custom Font')
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9]+/g, ' ')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 40) || 'Custom Font';
        return `WLQT Local ${baseName}`;
    }

    function setFontImportFeedback(message, isError = false) {
        if (!fontImportFeedbackEl) return;
        fontImportFeedbackEl.textContent = message;
        fontImportFeedbackEl.className =
            `wlqt-font-import-feedback${isError ? ' is-error' : ''}`;
        clearTimeout(setFontImportFeedback.timer);
        if (message) {
            setFontImportFeedback.timer = setTimeout(() => {
                fontImportFeedbackEl.textContent = '';
                fontImportFeedbackEl.className = 'wlqt-font-import-feedback';
            }, 2600);
        }
    }

    function removeCustomFontOption() {
        const option = fontFamilySelectEl?.querySelector('option[data-custom-font="true"]');
        option?.remove();
    }

    function addCustomFontOption(asset) {
        if (!fontFamilySelectEl || !asset) return;
        removeCustomFontOption();
        const option = document.createElement('option');
        option.value = asset.family;
        option.textContent = `Local: ${asset.label}`;
        option.dataset.customFont = 'true';
        fontFamilySelectEl.insertBefore(option, fontFamilySelectEl.firstChild);
    }

    async function registerCustomFontAsset(asset) {
        if (!asset?.family || !asset?.dataUrl || !FONT_FORMATS[asset.format]) {
            return false;
        }
        try {
            const fontFace = new FontFace(
                asset.family,
                `url("${asset.dataUrl}") format("${FONT_FORMATS[asset.format]}")`
            );
            await fontFace.load();
            document.fonts.add(fontFace);
            customFontAsset = asset;
            addCustomFontOption(asset);
            return true;
        } catch {
            return false;
        }
    }

    async function loadCustomFontAsset() {
        try {
            const data = await chrome.storage.local.get([CUSTOM_FONT_STORAGE_KEY]);
            const asset = data?.[CUSTOM_FONT_STORAGE_KEY];
            if (!asset || typeof asset !== 'object') return null;
            if (
                typeof asset.family !== 'string' ||
                typeof asset.label !== 'string' ||
                typeof asset.format !== 'string' ||
                !FONT_FORMATS[asset.format] ||
                typeof asset.dataUrl !== 'string' ||
                !/^data:[^,]+;base64,/.test(asset.dataUrl) ||
                asset.dataUrl.length > 3 * 1024 * 1024
            ) {
                return null;
            }
            return asset;
        } catch {
            return null;
        }
    }

    function readFontAsDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Font file could not be read.'));
            reader.readAsDataURL(file);
        });
    }

    async function saveCustomFontAsset(asset) {
        await chrome.storage.local.set({
            [CUSTOM_FONT_STORAGE_KEY]: asset
        });
    }

    async function importLocalFont(file) {
        if (!file) return;
        const format = getFontFileExtension(file.name);
        if (!format) {
            setFontImportFeedback('Unsupported font file.', true);
            return;
        }
        if (file.size > MAX_CUSTOM_FONT_BYTES) {
            setFontImportFeedback('Font file is too large.', true);
            return;
        }

        try {
            const dataUrl = await readFontAsDataUrl(file);
            const asset = {
                family: makeCustomFontFamily(file.name),
                label: file.name.replace(/\.[^.]+$/, ''),
                format,
                dataUrl
            };
            if (!await registerCustomFontAsset(asset)) {
                setFontImportFeedback('Font could not be loaded.', true);
                return;
            }
            await saveCustomFontAsset(asset);
            appearance = sanitizeAppearancePreferences({
                ...appearance,
                fontFamily: asset.family
            });
            applyAppearancePreferences(appearance);
            scheduleAppearanceSave();
            setFontImportFeedback('Font added.');
        } catch {
            setFontImportFeedback('Font import failed.', true);
        }
    }

    function hexToRgb(hex) {
        const value = hex.slice(1);
        return {
            red: parseInt(value.slice(0, 2), 16),
            green: parseInt(value.slice(2, 4), 16),
            blue: parseInt(value.slice(4, 6), 16)
        };
    }

    function mixHexColors(foregroundHex, backgroundHex, backgroundWeight = 0.35) {
        const foreground = hexToRgb(foregroundHex);
        const background = hexToRgb(backgroundHex);
        const mix = (foregroundValue, backgroundValue) => Math.round(
            foregroundValue * (1 - backgroundWeight) +
            backgroundValue * backgroundWeight
        ).toString(16).padStart(2, '0');
        return `#${mix(foreground.red, background.red)}${mix(foreground.green, background.green)}${mix(foreground.blue, background.blue)}`;
    }

    function getColorLuminance(hex) {
        const { red, green, blue } = hexToRgb(hex);
        return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
    }

    function deriveAppearanceSurfaces(backgroundColor, textColor) {
        const surfaceTint = getColorLuminance(backgroundColor) > 0.55
            ? '#000000'
            : '#ffffff';
        return {
            surface: mixHexColors(backgroundColor, surfaceTint, 0.12),
            border: mixHexColors(backgroundColor, textColor, 0.28)
        };
    }

    function updateAppearanceControls() {
        if (fontFamilySelectEl) fontFamilySelectEl.value = appearance.fontFamily;
        if (fontSizeInputEl) fontSizeInputEl.value = String(appearance.fontSize);
        if (fontSizeValueEl) fontSizeValueEl.textContent = `${appearance.fontSize}px`;
        if (letterSpacingInputEl) letterSpacingInputEl.value = String(appearance.letterSpacing);
        if (letterSpacingValueEl) {
            const spacing = Math.round(appearance.letterSpacing * 100) / 100;
            letterSpacingValueEl.textContent = `${spacing}px`;
        }
        if (textColorInputEl) textColorInputEl.value = appearance.textColor;
        if (backgroundColorInputEl) backgroundColorInputEl.value = appearance.backgroundColor;
        if (opacityInputEl) opacityInputEl.value = String(appearance.opacity);
        if (opacityValueEl) opacityValueEl.textContent = `${Math.round(appearance.opacity * 100)}%`;
        if (borderRadiusInputEl) borderRadiusInputEl.value = String(appearance.borderRadius);
        if (borderRadiusValueEl) borderRadiusValueEl.textContent = `${appearance.borderRadius}px`;
        if (panelBorderColorInputEl) panelBorderColorInputEl.value = appearance.panelBorderColor;
        if (sourceTextColorInputEl) sourceTextColorInputEl.value = appearance.sourceTextColor;
        if (targetTextColorInputEl) targetTextColorInputEl.value = appearance.targetTextColor;
    }

    function applyAppearancePreferences(preferences) {
        appearance = sanitizeAppearancePreferences(preferences);
        if (!panelEl) return;

        panelEl.style.setProperty('--wlqt-font-family', getFontFamilyCss(appearance.fontFamily));
        panelEl.style.setProperty('--wlqt-font-size', `${appearance.fontSize}px`);
        panelEl.style.setProperty('--wlqt-letter-spacing', `${appearance.letterSpacing}px`);
        panelEl.style.setProperty('--text-main', appearance.textColor);
        panelEl.style.setProperty('--ui-text-color', appearance.textColor);
        const surfaces = deriveAppearanceSurfaces(
            appearance.backgroundColor,
            appearance.textColor
        );
        panelEl.style.setProperty('--wlqt-panel-bg', appearance.backgroundColor);
        panelEl.style.setProperty('--wlqt-panel-opacity', String(appearance.opacity));
        panelEl.style.setProperty('--panel-radius', `${appearance.borderRadius}px`);
        panelEl.style.setProperty('--panel-border-color', appearance.panelBorderColor);
        panelEl.style.setProperty('--source-text-color', appearance.sourceTextColor);
        panelEl.style.setProperty('--target-text-color', appearance.targetTextColor);
        panelEl.style.setProperty('--surface', surfaces.surface);
        panelEl.style.setProperty('--box-bg', surfaces.surface);
        panelEl.style.setProperty('--footer-bg', surfaces.surface);
        panelEl.style.setProperty('--border', surfaces.border);
        panelEl.style.setProperty(
            '--text-mute',
            mixHexColors(appearance.textColor, appearance.backgroundColor)
        );
        panelEl.style.backgroundColor = appearance.backgroundColor;
        panelEl.style.fontFamily = getFontFamilyCss(appearance.fontFamily);
        panelEl.style.fontSize = '14px';
        panelEl.style.color = appearance.textColor;
        updateAppearanceControls();
    }

    async function loadAppearancePreferences() {
        try {
            const data = await chrome.storage.local.get([APPEARANCE_STORAGE_KEY]);
            return data?.[APPEARANCE_STORAGE_KEY] || {};
        } catch {
            return {};
        }
    }

    async function saveAppearancePreferences() {
        appearanceSaveTimer = null;
        try {
            await chrome.storage.local.set({
                [APPEARANCE_STORAGE_KEY]: { ...appearance }
            });
        } catch {
            // Appearance persistence is non-critical for the current panel session.
        }
    }

    function scheduleAppearanceSave() {
        clearTimeout(appearanceSaveTimer);
        appearanceSaveTimer = setTimeout(() => {
            void saveAppearancePreferences();
        }, 250);
    }

    function sanitizeBehaviorPreferences(raw) {
        const prefs = raw && typeof raw === 'object' ? raw : {};
        return {
            rememberPosition: typeof prefs.rememberPosition === 'boolean'
                ? prefs.rememberPosition
                : DEFAULT_BEHAVIOR.rememberPosition,
            rememberSize: typeof prefs.rememberSize === 'boolean'
                ? prefs.rememberSize
                : DEFAULT_BEHAVIOR.rememberSize,
            alwaysCenterOnOpen: typeof prefs.alwaysCenterOnOpen === 'boolean'
                ? prefs.alwaysCenterOnOpen
                : DEFAULT_BEHAVIOR.alwaysCenterOnOpen
        };
    }

    async function loadBehaviorPreferences() {
        try {
            const data = await chrome.storage.local.get([BEHAVIOR_STORAGE_KEY]);
            return sanitizeBehaviorPreferences(data?.[BEHAVIOR_STORAGE_KEY]);
        } catch {
            return { ...DEFAULT_BEHAVIOR };
        }
    }

    async function saveBehaviorPreferences() {
        behaviorSaveTimer = null;
        try {
            await chrome.storage.local.set({
                [BEHAVIOR_STORAGE_KEY]: { ...behavior }
            });
        } catch {
            // Behavior persistence is non-critical for the current panel session.
        }
    }

    function scheduleBehaviorSave() {
        clearTimeout(behaviorSaveTimer);
        behaviorSaveTimer = setTimeout(() => {
            void saveBehaviorPreferences();
        }, 250);
    }

    function updateBehaviorControls() {
        if (rememberPositionInputEl) {
            rememberPositionInputEl.checked = behavior.rememberPosition;
            rememberPositionInputEl.disabled = behavior.alwaysCenterOnOpen;
        }
        if (rememberSizeInputEl) rememberSizeInputEl.checked = behavior.rememberSize;
        if (alwaysCenterInputEl) alwaysCenterInputEl.checked = behavior.alwaysCenterOnOpen;
    }

    function updateBehaviorSetting(name, value) {
        behavior = sanitizeBehaviorPreferences({
            ...behavior,
            [name]: Boolean(value)
        });
        updateBehaviorControls();
        if (panelEl && isOpen) {
            resetPanelPosition();
            resetPanelSize();
            applyPanelPreferences(panelPreferences);
        }
        scheduleBehaviorSave();
    }

    function setSettingsSection(section) {
        settingsSection = section === 'behavior' ? 'behavior' : 'appearance';
        const isBehavior = settingsSection === 'behavior';
        settingsDrawerEl?.classList.toggle('is-behavior', isBehavior);
        settingsAppearanceBtnEl?.classList.toggle('is-active', !isBehavior);
        settingsBehaviorBtnEl?.classList.toggle('is-active', isBehavior);
        settingsAppearanceBtnEl?.setAttribute('aria-selected', String(!isBehavior));
        settingsBehaviorBtnEl?.setAttribute('aria-selected', String(isBehavior));
        appearanceSettingsContentEl?.classList.toggle('is-active', !isBehavior);
        behaviorSettingsContentEl?.classList.toggle('is-active', isBehavior);
    }

    function setAppearanceSettingsOpen(open) {
        appearanceSettingsOpen = Boolean(open);
        settingsDrawerEl?.classList.toggle('is-open', appearanceSettingsOpen);
        settingsToggleBtnEl?.setAttribute(
            'aria-expanded',
            String(appearanceSettingsOpen)
        );
        if (appearanceSettingsOpen) setSettingsSection('appearance');
    }

    function updateAppearanceSetting(name, value) {
        appearance = sanitizeAppearancePreferences({
            ...appearance,
            [name]: value
        });
        applyAppearancePreferences(appearance);
        scheduleAppearanceSave();
    }

    function resetAppearancePreferences() {
        applyAppearancePreferences(DEFAULT_APPEARANCE);
        void saveAppearancePreferences();
    }

    function toggleAppearanceSettings(event) {
        event?.preventDefault();
        event?.stopPropagation();
        setAppearanceSettingsOpen(!appearanceSettingsOpen);
    }

    function sanitizeMode(value) {
        return value === PANEL_MODES.compact ? PANEL_MODES.compact : PANEL_MODES.full;
    }

    function getDefaultPanelDimensions(mode = currentMode) {
        if (mode === PANEL_MODES.compact) {
            return {
                width: Math.min(400, Math.max(1, window.innerWidth - 24)),
                height: Math.min(220, Math.max(1, window.innerHeight - 24))
            };
        }
        return {
            width: Math.min(760, Math.max(1, window.innerWidth - 32)),
            height: Math.min(360, Math.max(1, window.innerHeight - 24))
        };
    }

    function getPanelSizeLimits(mode = currentMode) {
        const compact = mode === PANEL_MODES.compact;
        const viewportWidth = Math.max(1, window.innerWidth - 24);
        const viewportHeight = Math.max(1, window.innerHeight - 24);
        const minWidth = Math.min(compact ? 320 : 560, viewportWidth);
        const minHeight = Math.min(compact ? 200 : 360, viewportHeight);
        return {
            minWidth,
            maxWidth: Math.max(minWidth, compact ? Math.min(440, viewportWidth) : viewportWidth),
            minHeight,
            maxHeight: Math.max(minHeight, compact ? Math.min(380, viewportHeight) : viewportHeight)
        };
    }

    function clampPanelValue(value, minimum, maximum) {
        return Math.min(maximum, Math.max(minimum, value));
    }

    async function loadPanelPreferences(mode = currentMode) {
        try {
            const data = await chrome.storage.local.get([PANEL_STORAGE_KEY]);
            const stored = data?.[PANEL_STORAGE_KEY];
            const prefs = stored && typeof stored === 'object' &&
                (stored.full || stored.compact)
                ? stored[mode]
                : mode === PANEL_MODES.full ? stored : null;
            if (!prefs || typeof prefs !== 'object') return null;

            const limits = getPanelSizeLimits(mode);
            const width = Number.isFinite(prefs.width)
                ? clampPanelValue(prefs.width, limits.minWidth, limits.maxWidth)
                : null;
            const height = Number.isFinite(prefs.height)
                ? clampPanelValue(prefs.height, limits.minHeight, limits.maxHeight)
                : null;

            return {
                x: Number.isFinite(prefs.x) ? prefs.x : null,
                y: Number.isFinite(prefs.y) ? prefs.y : null,
                width,
                height
            };
        } catch {
            return null;
        }
    }

    async function loadModePreference() {
        try {
            const data = await chrome.storage.local.get([MODE_STORAGE_KEY]);
            return sanitizeMode(data?.[MODE_STORAGE_KEY]);
        } catch {
            return PANEL_MODES.full;
        }
    }

    async function saveModePreference() {
        try {
            await chrome.storage.local.set({
                [MODE_STORAGE_KEY]: currentMode
            });
        } catch {
            // Mode persistence is non-critical for the current panel session.
        }
    }

    function applyPanelPreferences(preferences) {
        if (!preferences) return;

        const limits = getPanelSizeLimits();
        if (behavior.rememberSize && preferences.width !== null) {
            panelEl.style.width = `${clampPanelValue(
                preferences.width,
                limits.minWidth,
                limits.maxWidth
            )}px`;
        }
        if (behavior.rememberSize && preferences.height !== null) {
            panelEl.style.height = `${clampPanelValue(
                preferences.height,
                limits.minHeight,
                limits.maxHeight
            )}px`;
        }

        const defaults = getDefaultPanelDimensions();
        const panelWidth = behavior.rememberSize && preferences.width !== null
            ? preferences.width
            : defaults.width;
        const panelHeight = behavior.rememberSize && preferences.height !== null
            ? preferences.height
            : defaults.height;
        if (behavior.alwaysCenterOnOpen) {
            panelEl.style.left = '50%';
            panelEl.style.top = '50%';
            panelEl.style.transform = 'translate(-50%, -50%)';
        } else if (
            behavior.rememberPosition &&
            Number.isFinite(preferences.x) &&
            Number.isFinite(preferences.y)
        ) {
            const minVisible = 40;
            const left = clampPanelValue(
                preferences.x,
                minVisible - panelWidth,
                window.innerWidth - minVisible
            );
            const top = clampPanelValue(
                preferences.y,
                minVisible - panelHeight,
                window.innerHeight - minVisible
            );
            panelEl.style.left = `${left}px`;
            panelEl.style.top = `${top}px`;
            panelEl.style.transform = 'none';
        }
    }

    async function savePanelPreferences() {
        if (!panelEl) return;
        const rect = panelEl.getBoundingClientRect();
        try {
            const data = await chrome.storage.local.get([PANEL_STORAGE_KEY]);
            const previous = data?.[PANEL_STORAGE_KEY];
            const saved = previous && typeof previous === 'object' ? previous : {};
            const structured = saved.full || saved.compact ? saved : { full: saved };
            const modeSaved = structured[currentMode] || {};
            await chrome.storage.local.set({
                [PANEL_STORAGE_KEY]: {
                    ...structured,
                    [currentMode]: {
                        ...modeSaved,
                        ...(behavior.rememberPosition ? {
                            x: rect.left,
                            y: rect.top
                        } : {}),
                        ...(behavior.rememberSize ? {
                            width: rect.width,
                            height: rect.height
                        } : {})
                    }
                }
            });
        } catch {
            // Persistence is non-critical for the current panel session.
        }
    }

    function applyPanelMode(mode) {
        currentMode = sanitizeMode(mode);
        panelEl?.classList.toggle('is-compact', currentMode === PANEL_MODES.compact);
        updateLanguageOptionLabels();
        updateCompactActionLabels();
        titleEl?.setAttribute(
            'aria-label',
            currentMode === PANEL_MODES.compact
                ? 'Switch to full mode'
                : 'Switch to compact mode'
        );
    }

    function setSaveButtonState(state) {
        saveButtonState = state;
        if (!sourceSaveBtnEl) return;
        const labels = {
            idle: ['Save', 'S'],
            saving: ['Saving…', 'S…'],
            saved: ['Saved ✓', 'S']
        };
        const [fullLabel, compactLabel] = labels[state] || labels.idle;
        sourceSaveBtnEl.textContent = currentMode === PANEL_MODES.compact
            ? compactLabel
            : fullLabel;
    }

    function updateCompactActionLabels() {
        const compact = currentMode === PANEL_MODES.compact;
        if (sourceSpeakBtnEl) sourceSpeakBtnEl.textContent = compact ? 'L' : 'Listen';
        if (sourceCopyBtnEl) sourceCopyBtnEl.textContent = compact ? 'C' : 'Copy';
        if (targetSpeakBtnEl) targetSpeakBtnEl.textContent = compact ? 'L' : 'Listen';
        if (copyBtnEl) copyBtnEl.textContent = compact ? 'C' : 'Copy';
        setSaveButtonState(saveButtonState);
        if (inputEl) {
            inputEl.placeholder = compact
                ? 'Çevir'
                : 'Çevirmek istediğiniz metni yazın…';
        }
    }

    function updateLanguageOptionLabels() {
        [sourceSelectEl, targetSelectEl].forEach((select) => {
            select?.querySelectorAll('option').forEach((option) => {
                const code = option.value;
                option.textContent = currentMode === PANEL_MODES.compact
                    ? code.toUpperCase()
                    : `${LANGUAGES[code]} (${code.toUpperCase()})`;
            });
        });
    }

    async function togglePanelMode(event) {
        event?.preventDefault();
        event?.stopPropagation();
        if (!isOpen || modeSwitchToken) return;

        const nextMode = currentMode === PANEL_MODES.full
            ? PANEL_MODES.compact
            : PANEL_MODES.full;
        const token = ++modeSwitchToken;
        await savePanelPreferences();
        if (token !== modeSwitchToken || !isOpen) {
            modeSwitchToken = 0;
            return;
        }

        setAppearanceSettingsOpen(false);
        applyPanelMode(nextMode);
        resetPanelPosition();
        resetPanelSize();
        panelPreferences = await loadPanelPreferences(nextMode);
        if (token !== modeSwitchToken || !isOpen) {
            modeSwitchToken = 0;
            return;
        }
        applyPanelPreferences(panelPreferences);
        currentMode = nextMode;
        void saveModePreference();
        modeSwitchToken = 0;
    }

    function syncSelects() {
        if (sourceSelectEl) sourceSelectEl.value = sourceLang;
        if (targetSelectEl) targetSelectEl.value = targetLang;
        if (sourceLanguageKindEl) {
            sourceLanguageKindEl.dataset.code = sourceLang.toUpperCase();
        }
        if (targetLanguageKindEl) {
            targetLanguageKindEl.dataset.code = targetLang.toUpperCase();
        }
    }

    function onLangChange(type, value) {
        if (!LANGUAGES[value]) return;
        stopSpeech();
        resetSaveState();
        if (type === 'source') {
            if (value === targetLang) { targetLang = sourceLang; }
            sourceLang = value;
        } else {
            if (value === sourceLang) { sourceLang = targetLang; }
            targetLang = value;
        }
        syncSelects();
        saveLangPrefs();
        scheduleTranslation();
    }

    function swapLanguages() {
        stopSpeech();

        const previousSource = sourceLang;
        sourceLang = targetLang;
        targetLang = previousSource;

        if (inputEl && resultEl) {
            const previousInput = inputEl.value;
            const previousResult = resultEl.value;
            if (previousResult.trim()) {
                inputEl.value = previousResult;
                resultEl.value = previousInput;
            }
            resultEl.classList.toggle('has-result', Boolean(resultEl.value.trim()));
        }

        setCopyFeedback('', '', sourceCopyFeedbackEl);
        resetSaveState();
        syncSelects();
        saveLangPrefs();
        updateActionStates();
        scheduleTranslation();
    }

    // ── Translation (mirrors api.js translateWithFallback pattern) ──
    // Google primary, MyMemory fallback. Explicit sourceLang/targetLang in every request.

    function normalizeTranslationText(value) {
        return typeof value === 'string'
            ? value.replace(/\s+/g, ' ').trim()
            : '';
    }

    function createTranslationFailure(provider, reason, aborted = false) {
        return {
            provider,
            ok: false,
            text: '',
            reason,
            aborted
        };
    }

    function validateTranslationResult(source, value, provider) {
        const text = normalizeTranslationText(value);
        if (!text) return createTranslationFailure(provider, 'empty result');
        if (/<\/?[a-z][^>]*>/i.test(text)) {
            return createTranslationFailure(provider, 'html-like result');
        }
        if (/^(?:error|internal server error|bad request|null|undefined|\[object object\])/i.test(text)) {
            return createTranslationFailure(provider, 'error-like result');
        }
        if (
            provider === 'mymemory' &&
            /^(?:mymemory warning|query length limit exceeded|please try again)/i.test(text)
        ) {
            return createTranslationFailure(provider, 'provider warning');
        }

        const sourceText = normalizeTranslationText(source);
        const sameTextIsSuspicious =
            sourceText.length >= 6 &&
            sourceText.toLocaleLowerCase() === text.toLocaleLowerCase() &&
            /^[a-z0-9][a-z0-9 '’-]*$/i.test(sourceText);
        if (sameTextIsSuspicious) {
            return createTranslationFailure(provider, 'unchanged result');
        }

        const maximumLength = Math.max(
            120,
            Math.min(4000, sourceText.length * 20)
        );
        if (text.length > maximumLength) {
            return createTranslationFailure(provider, 'disproportionate result');
        }

        return { provider, ok: true, text, reason: '' };
    }

    function isAbortError(error) {
        return error?.name === 'AbortError' || error?.name === 'TranslationAbortError';
    }

    function createTranslationAbortError() {
        const error = new Error('Translation request aborted');
        error.name = 'TranslationAbortError';
        return error;
    }

    function createTranslationTimeoutError() {
        const error = new Error('Translation request timed out');
        error.name = 'TranslationTimeoutError';
        return error;
    }

    async function fetchTranslation(url, signal) {
        const controller = new AbortController();
        let timedOut = false;
        let timeoutId = null;
        const abortFromCaller = () => controller.abort();

        if (signal?.aborted) throw createTranslationAbortError();
        signal?.addEventListener('abort', abortFromCaller, { once: true });
        timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, TRANSLATION_TIMEOUT_MS);

        try {
            return await fetch(url, { signal: controller.signal });
        } catch (error) {
            if (signal?.aborted) throw createTranslationAbortError();
            if (timedOut) throw createTranslationTimeoutError();
            throw error;
        } finally {
            clearTimeout(timeoutId);
            signal?.removeEventListener('abort', abortFromCaller);
        }
    }

    async function translateMyMemory(text, src, tgt, signal) {
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(tgt)}`;
        const res = await fetchTranslation(url, signal);
        if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        const t = json?.responseData?.translatedText;
        return validateTranslationResult(text, t, 'mymemory');
    }

    async function translateGoogle(text, src, tgt, signal) {
        const url = `https://translate.google.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetchTranslation(url, signal);
        if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
        const json = await res.json().catch(() => null);
        if (!Array.isArray(json?.[0])) throw new Error('Google bad response');
        const out = json[0]
            .filter(p => Array.isArray(p) && typeof p[0] === 'string')
            .map(p => p[0])
            .join('')
            .trim();
        return validateTranslationResult(text, out, 'google');
    }

    async function translate(text, src, tgt, signal) {
        let googleFailure = createTranslationFailure('google', 'request failed');
        try {
            const googleResult = await translateGoogle(text, src, tgt, signal);
            if (googleResult.ok) return googleResult;
            googleFailure = googleResult;
        } catch (error) {
            if (isAbortError(error) || signal?.aborted) {
                return createTranslationFailure('google', 'aborted', true);
            }
            googleFailure = createTranslationFailure(
                'google',
                error?.message || 'request failed'
            );
        }

        try {
            const myMemoryResult = await translateMyMemory(text, src, tgt, signal);
            if (myMemoryResult.ok) return myMemoryResult;
            return myMemoryResult;
        } catch (error) {
            if (isAbortError(error) || signal?.aborted) {
                return createTranslationFailure('mymemory', 'aborted', true);
            }
            return createTranslationFailure(
                'mymemory',
                `${googleFailure.reason}; ${error?.message || 'request failed'}`
            );
        }
    }

    // ── Perform translation with race-condition guard ──

    async function doTranslate() {
        const text = inputEl?.value?.trim();
        if (!text) {
            currentResultRequestId = 0;
            if (resultEl) {
                resultEl.value = '';
                resultEl.classList.remove('has-result');
            }
            setStatus('');
            setLoading(false);
            updateActionStates();
            return;
        }

        activeTranslationController?.abort();
        const controller = new AbortController();
        activeTranslationController = controller;
        const rid = ++requestCounter;
        if (activeSpeechSide === 'target') stopSpeech();
        setLoading(true);
        currentResultRequestId = 0;
        resultEl.value = '';
        resultEl.classList.remove('has-result');
        setCopyFeedback('');
        setStatus('Çevriliyor…', 'loading');
        updateActionStates();

        try {
            const translationResult = await translate(
                text,
                sourceLang,
                targetLang,
                controller.signal
            );
            if (rid !== requestCounter) return;
            if (translationResult.aborted) return;
            if (!translationResult.ok) {
                resultEl.value = '';
                resultEl.classList.remove('has-result');
                currentResultRequestId = 0;
                setStatus('Çeviri alınamadı.', 'error', true);
                updateActionStates();
                return;
            }
            resultEl.value = translationResult.text;
            resultEl.classList.add('has-result');
            currentResultRequestId = rid;
            setStatus('');
            updateActionStates();
        } catch (error) {
            if (rid !== requestCounter) return;
            if (isAbortError(error) || controller.signal.aborted) return;
            resultEl.value = '';
            resultEl.classList.remove('has-result');
            currentResultRequestId = 0;
            setStatus('Çeviri alınamadı.', 'error', true);
            updateActionStates();
        } finally {
            if (activeTranslationController === controller) {
                activeTranslationController = null;
            }
            if (rid === requestCounter) setLoading(false);
        }
    }

    function setLoading(on) {
        if (sourceSelectEl) sourceSelectEl.disabled = on;
        if (targetSelectEl) targetSelectEl.disabled = on;
        if (swapBtnEl) swapBtnEl.disabled = on;
    }

    function setStatus(msg, type, showRetry = false) {
        if (!statusEl) return;
        statusEl.replaceChildren();
        if (msg) statusEl.appendChild(document.createTextNode(msg));
        statusEl.className = 'wlqt-status' + (type ? ' is-' + type : '');
        if (retryBtnEl) {
            retryBtnEl.hidden = !showRetry;
            if (showRetry) statusEl.appendChild(retryBtnEl);
        }
    }

    function retryTranslation(event) {
        event?.preventDefault();
        event?.stopPropagation();
        if (!isOpen || !inputEl?.value?.trim()) return;
        invalidateCurrentResult();
        scheduleTranslation();
    }

    function invalidateCurrentResult() {
        if (activeSpeechSide === 'target') stopSpeech();
        activeTranslationController?.abort();
        activeTranslationController = null;
        requestCounter++;
        currentResultRequestId = 0;
        clearTimeout(debounceTimer);
        debounceTimer = null;
        if (resultEl) {
            resultEl.value = '';
            resultEl.classList.remove('has-result');
        }
        setCopyFeedback('');
        resetSaveState();
        setStatus('');
        setLoading(false);
        updateActionStates();
    }

    function scheduleTranslation() {
        clearTimeout(debounceTimer);
        activeTranslationController?.abort();
        activeTranslationController = null;
        requestCounter++;
        currentResultRequestId = 0;

        const text = inputEl?.value?.trim();
        if (!text) {
            if (resultEl) {
                resultEl.value = '';
                resultEl.classList.remove('has-result');
            }
            setStatus('');
            setLoading(false);
            updateActionStates();
            return;
        }

        setLoading(false);
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            void doTranslate();
        }, 400);
    }

    function isSafeVocabularySource(source) {
        const value = (source || '').trim();
        const words = value ? value.split(/\s+/) : [];
        return value.length <= 25 &&
            words.length <= 3 &&
            /^[A-Za-z]+(?:[ '-][A-Za-z]+){0,2}$/.test(value);
    }

    function isSafeVocabularyMeaning(meaning) {
        const value = (meaning || '').trim();
        return value.length <= 45 && !/[\r\n<>]/.test(value);
    }

    function getSaveEligibility() {
        const source = inputEl?.value?.trim() || '';
        const target = resultEl?.value?.trim() || '';
        return Boolean(
            source &&
            target &&
            sourceLang === 'en' &&
            targetLang === 'tr' &&
            currentResultRequestId === requestCounter &&
            isSafeVocabularySource(source) &&
            isSafeVocabularyMeaning(target)
        );
    }

    function setSaveFeedback(message, type = '') {
        if (!sourceSaveFeedbackEl) return;
        clearTimeout(saveFeedbackTimer);
        sourceSaveFeedbackEl.textContent = message;
        sourceSaveFeedbackEl.className = `wlqt-save-feedback${type ? ` is-${type}` : ''}`;
        if (message) {
            saveFeedbackTimer = setTimeout(() => {
                sourceSaveFeedbackEl.textContent = '';
                sourceSaveFeedbackEl.className = 'wlqt-save-feedback';
            }, 1800);
        }
    }

    function resetSaveState() {
        clearTimeout(saveFeedbackTimer);
        saveFeedbackTimer = null;
        if (sourceSaveBtnEl && !saveInFlight) {
            setSaveButtonState('idle');
        }
        setSaveFeedback('');
    }

    function saveSourceToWordListener() {
        if (!getSaveEligibility() || saveInFlight) return;

        const source = inputEl.value.trim();
        const translation = resultEl.value.trim();
        const resultRequestId = currentResultRequestId;
        saveInFlight = true;
        sourceSaveBtnEl.disabled = true;
        setSaveButtonState('saving');

        chrome.runtime.sendMessage({
            action: 'saveWord',
            word: source,
            url: window.location.href,
            sentence: '',
            isFavorite: false,
            translation,
            alternatives: [],
            translationStatus: 'ok',
            translationError: ''
        }, (response) => {
            saveInFlight = false;
            if (chrome.runtime.lastError) {
                setSaveButtonState('idle');
                if (inputEl?.value?.trim() === source) {
                    setSaveFeedback('Save failed', 'error');
                    updateActionStates();
                }
                return;
            }

            const isCurrentResult =
                inputEl?.value?.trim() === source &&
                currentResultRequestId === resultRequestId;
            if (!isCurrentResult) {
                setSaveButtonState('idle');
                updateActionStates();
                return;
            }

            if (response?.success && response.alreadyExists) {
                setSaveButtonState('idle');
                setSaveFeedback('Already saved', 'error');
            } else if (response?.success) {
                setSaveButtonState('saved');
                setSaveFeedback('Saved', 'success');
            } else {
                setSaveButtonState('idle');
                setSaveFeedback('Save failed', 'error');
            }
            updateActionStates();
        });
    }

    function hasSpeechSupport() {
        return typeof window.speechSynthesis !== 'undefined' &&
            typeof window.SpeechSynthesisUtterance === 'function';
    }

    function updateActionStates() {
        const sourceHasText = Boolean(inputEl?.value?.trim());
        const targetHasText = Boolean(resultEl?.value?.trim());
        const speechSupported = hasSpeechSupport();

        if (sourceSpeakBtnEl) sourceSpeakBtnEl.disabled = !sourceHasText || !speechSupported;
        if (sourceCopyBtnEl) sourceCopyBtnEl.disabled = !sourceHasText;
        if (sourceSaveBtnEl) {
            sourceSaveBtnEl.disabled = !getSaveEligibility() || saveInFlight;
        }
        if (targetSpeakBtnEl) targetSpeakBtnEl.disabled = !targetHasText || !speechSupported;
        if (copyBtnEl) copyBtnEl.disabled = !targetHasText;
        if (sourceSpeakBtnEl) {
            sourceSpeakBtnEl.classList.toggle('is-speaking', activeSpeechSide === 'source');
            sourceSpeakBtnEl.setAttribute('aria-pressed', String(activeSpeechSide === 'source'));
        }
        if (targetSpeakBtnEl) {
            targetSpeakBtnEl.classList.toggle('is-speaking', activeSpeechSide === 'target');
            targetSpeakBtnEl.setAttribute('aria-pressed', String(activeSpeechSide === 'target'));
        }
    }

    function setCopyFeedback(message, type = '', feedbackElement = copyFeedbackEl) {
        if (!feedbackElement) return;
        const isSourceFeedback = feedbackElement === sourceCopyFeedbackEl;
        const timer = isSourceFeedback ? sourceCopyFeedbackTimer : copyFeedbackTimer;
        clearTimeout(timer);
        feedbackElement.textContent = message;
        feedbackElement.className = `wlqt-copy-feedback${type ? ` is-${type}` : ''}`;
        if (message) {
            const feedbackTimer = setTimeout(() => {
                feedbackElement.textContent = '';
                feedbackElement.className = 'wlqt-copy-feedback';
            }, 1800);
            if (isSourceFeedback) sourceCopyFeedbackTimer = feedbackTimer;
            else copyFeedbackTimer = feedbackTimer;
        }
    }

    async function copyText(text, feedbackElement) {
        if (!text) return;

        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
            await navigator.clipboard.writeText(text);
            setCopyFeedback('Copied', '', feedbackElement);
        } catch (error) {
            setCopyFeedback('Copy failed', 'error', feedbackElement);
        }
    }

    function copyResult() {
        void copyText(resultEl?.value?.trim(), copyFeedbackEl);
    }

    function copySource() {
        void copyText(inputEl?.value?.trim(), sourceCopyFeedbackEl);
    }

    function stopSpeech() {
        if (hasSpeechSupport()) window.speechSynthesis.cancel();
        activeSpeechSide = null;
        activeUtterance = null;
        updateActionStates();
    }

    function speakText(side) {
        if (!hasSpeechSupport()) return;

        const isSource = side === 'source';
        const text = (isSource ? inputEl?.value : resultEl?.value)?.trim();
        if (!text) return;

        const sameSpeechIsActive =
            activeSpeechSide === side && window.speechSynthesis.speaking;
        stopSpeech();
        if (sameSpeechIsActive) return;

        const language = isSource ? sourceLang : targetLang;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = TTS_LOCALES[language] || 'en-US';
        activeSpeechSide = side;
        activeUtterance = utterance;
        updateActionStates();

        const clearSpeechState = () => {
            if (activeUtterance !== utterance) return;
            activeSpeechSide = null;
            activeUtterance = null;
            updateActionStates();
        };

        utterance.onend = clearSpeechState;
        utterance.onerror = clearSpeechState;
        try {
            window.speechSynthesis.speak(utterance);
        } catch (error) {
            clearSpeechState();
        }
    }

    // ── Panel lifecycle ──

    async function openPanel() {
        buildUI();
        if (!host || !panelEl || !inputEl) return;
        resetPanelPosition();
        resetPanelSize();
        isOpen = true;
        const openToken = ++panelOpenToken;
        const [storedMode, appearancePreferences, storedCustomFont, behaviorPreferences] = await Promise.all([
            loadModePreference(),
            loadAppearancePreferences(),
            loadCustomFontAsset(),
            loadBehaviorPreferences()
        ]);
        if (!isOpen || openToken !== panelOpenToken) return;
        if (storedCustomFont) {
            await registerCustomFontAsset(storedCustomFont);
        }
        if (!isOpen || openToken !== panelOpenToken) return;
        currentMode = sanitizeMode(storedMode);
        applyPanelMode(currentMode);
        const preferences = await loadPanelPreferences(currentMode);
        if (!isOpen || openToken !== panelOpenToken) return;
        panelPreferences = preferences;
        behavior = behaviorPreferences;
        updateBehaviorControls();
        applyPanelPreferences(preferences);
        applyAppearancePreferences(appearancePreferences);
        host.style.display = 'block';
        panelEl.classList.remove('is-visible');
        requestAnimationFrame(() => {
            panelEl.classList.add('is-visible');
            inputEl.focus();
            inputEl.select();
        });
        loadLangPrefs();
    }

    function closePanel() {
        if (!isOpen) return;
        isOpen = false;
        panelOpenToken++;
        modeSwitchToken = 0;
        finishPanelDrag();
        finishPanelResize();
        setAppearanceSettingsOpen(false);
        activeTranslationController?.abort();
        activeTranslationController = null;
        clearTimeout(debounceTimer);
        debounceTimer = null;
        requestCounter++;
        stopSpeech();
        setCopyFeedback('');
        setCopyFeedback('', '', sourceCopyFeedbackEl);
        setLoading(false);
        panelEl.classList.remove('is-visible');
        setTimeout(() => {
            if (!isOpen && host) {
                host.style.display = 'none';
                resetPanelPosition();
                resetPanelSize();
            }
        }, 180);
    }

    function toggle() {
        isOpen ? closePanel() : openPanel();
    }

    function finishPanelDrag(event) {
        if (!dragState) return;
        if (event && event.pointerId !== dragState.pointerId) return;

        window.removeEventListener('pointermove', movePanel);
        window.removeEventListener('pointerup', finishPanelDrag);
        window.removeEventListener('pointercancel', finishPanelDrag);
        panelEl?.classList.remove('is-dragging');
        dragState = null;
        if (event?.type === 'pointerup' && behavior.rememberPosition) {
            void savePanelPreferences();
        }
    }

    function movePanel(event) {
        if (!dragState || event.pointerId !== dragState.pointerId) return;

        const minVisible = 40;
        const maxLeft = window.innerWidth - minVisible;
        const maxTop = window.innerHeight - minVisible;
        const minLeft = minVisible - dragState.width;
        const minTop = minVisible - dragState.height;
        const nextLeft = event.clientX - dragState.offsetX;
        const nextTop = event.clientY - dragState.offsetY;

        panelEl.style.left = `${Math.min(maxLeft, Math.max(minLeft, nextLeft))}px`;
        panelEl.style.top = `${Math.min(maxTop, Math.max(minTop, nextTop))}px`;
        event.preventDefault();
    }

    function startPanelDrag(event) {
        if (!isOpen || (event.button !== undefined && event.button !== 0)) return;
        if (event.target?.closest?.(
            'button, select, input, textarea, a, [contenteditable="true"], ' +
            '[data-wlqt-resize-handle], [data-wlqt-mode-toggle]'
        )) return;

        const rect = panelEl.getBoundingClientRect();
        dragState = {
            pointerId: event.pointerId,
            offsetX: event.clientX - rect.left,
            offsetY: event.clientY - rect.top,
            width: rect.width,
            height: rect.height
        };

        panelEl.style.left = `${rect.left}px`;
        panelEl.style.top = `${rect.top}px`;
        panelEl.style.transform = 'none';
        panelEl.classList.add('is-dragging');
        event.preventDefault();
        event.stopPropagation();

        window.addEventListener('pointermove', movePanel);
        window.addEventListener('pointerup', finishPanelDrag);
        window.addEventListener('pointercancel', finishPanelDrag);
    }

    function resetPanelPosition() {
        finishPanelDrag();
        panelEl.style.left = '';
        panelEl.style.top = '';
        panelEl.style.transform = '';
        panelEl.classList.remove('is-dragging');
    }

    function finishPanelResize(event) {
        if (!resizeState) return;
        if (event && event.pointerId !== resizeState.pointerId) return;

        window.removeEventListener('pointermove', movePanelResize);
        window.removeEventListener('pointerup', finishPanelResize);
        window.removeEventListener('pointercancel', finishPanelResize);
        panelEl?.classList.remove('is-resizing');
        resizeState = null;
        if (event?.type === 'pointerup' && behavior.rememberSize) {
            void savePanelPreferences();
        }
    }

    function movePanelResize(event) {
        if (!resizeState || event.pointerId !== resizeState.pointerId) return;

        const limits = getPanelSizeLimits();
        const maxWidth = Math.max(
            limits.minWidth,
            Math.min(limits.maxWidth, window.innerWidth - resizeState.left - 24)
        );
        const maxHeight = Math.max(
            limits.minHeight,
            Math.min(limits.maxHeight, window.innerHeight - resizeState.top - 24)
        );
        const nextWidth = resizeState.startWidth + event.clientX - resizeState.startX;
        const nextHeight = resizeState.startHeight + event.clientY - resizeState.startY;

        panelEl.style.width = `${Math.min(maxWidth, Math.max(limits.minWidth, nextWidth))}px`;
        panelEl.style.height = `${Math.min(maxHeight, Math.max(limits.minHeight, nextHeight))}px`;
        event.preventDefault();
    }

    function startPanelResize(event) {
        if (!isOpen || (event.button !== undefined && event.button !== 0)) return;

        const rect = panelEl.getBoundingClientRect();
        finishPanelDrag();
        resizeState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            startWidth: rect.width,
            startHeight: rect.height,
            left: rect.left,
            top: rect.top
        };

        panelEl.style.left = `${rect.left}px`;
        panelEl.style.top = `${rect.top}px`;
        panelEl.style.transform = 'none';
        panelEl.style.width = `${rect.width}px`;
        panelEl.style.height = `${rect.height}px`;
        panelEl.classList.add('is-resizing');
        event.preventDefault();
        event.stopPropagation();

        window.addEventListener('pointermove', movePanelResize);
        window.addEventListener('pointerup', finishPanelResize);
        window.addEventListener('pointercancel', finishPanelResize);
    }

    function resetPanelSize() {
        finishPanelResize();
        panelEl.style.width = '';
        panelEl.style.height = '';
    }

    function isolateTextAreaKeyboard(event) {
        event.stopPropagation();
        if (event.key === 'Escape' && event.type === 'keydown') {
            event.preventDefault();
            closePanel();
        }
    }

    // ── Build Shadow DOM UI (once) ──

    function buildUI() {
        if (host) return;
        if (!document.body) return;

        host = document.createElement('div');
        host.id = 'wl-quick-translate-host';
        host.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:none;pointer-events:none;';
        document.body.appendChild(host);
        shadow = host.attachShadow({ mode: 'open' });

        const style = document.createElement('style');
        style.textContent = `
:host { all: initial; }

.wlqt-overlay {
    position: fixed; inset: 0;
    display: flex; align-items: center; justify-content: center;
    pointer-events: none;
    --wlqt-font-family: "IBM Plex Sans", sans-serif;
    --wlqt-font-size: 15px;
    --wlqt-letter-spacing: 0px;
    font-family: var(--wlqt-font-family);
    font-size: calc(var(--wlqt-font-size) * 0.9333); font-weight: 450;
}

.wlqt-panel {
    --wlqt-font-family: "IBM Plex Sans", sans-serif;
    --wlqt-font-size: 15px;
    --wlqt-letter-spacing: 0px;
    --bg: #24273a;
    --surface: #24273a;
    --footer-bg: #1e2030;
    --wlqt-panel-bg: #1e2030;
    --box-bg: #24273a;
    --wlqt-panel-opacity: 1;
    --border: #494d64;
    --panel-radius: 7px;
    --panel-border-color: #494d64;
    --text-main: #cad3f5;
    --text-mute: #a5adcb;
    --ui-text-color: #cad3f5;
    --content-text: #cad3f5;
    --source-text-color: #cad3f5;
    --target-text-color: #cad3f5;
    --accent: #8aadf4;
    position: fixed; left: 50%; top: 50%;
    transform: translate(-50%, -50%) scale(0.94);
    display: flex; flex-direction: column;
    width: min(760px, calc(100vw - 32px));
    min-width: min(560px, calc(100vw - 24px));
    max-width: calc(100vw - 24px);
    height: min(360px, calc(100vh - 24px));
    min-height: min(360px, calc(100vh - 24px));
    max-height: calc(100vh - 24px);
    box-sizing: border-box; padding: 18px 20px 20px;
    border: 1px solid var(--panel-border-color);
    border-radius: var(--panel-radius);
    background: var(--wlqt-panel-bg); color: var(--ui-text-color);
    font-family: var(--wlqt-font-family); font-size: 14px;
    letter-spacing: var(--wlqt-letter-spacing);
    box-shadow: 0 10px 24px rgba(0,0,0,0.24);
    opacity: 0; pointer-events: auto; overflow: auto;
    transition:
        opacity 0.18s ease,
        transform 0.18s ease,
        width 0.2s ease,
        height 0.2s ease,
        left 0.2s ease,
        top 0.2s ease;
}
.wlqt-panel.is-visible {
    opacity: var(--wlqt-panel-opacity);
    transform: translate(-50%, -50%) scale(1);
}
.wlqt-panel.is-dragging {
    transition: none; cursor: grabbing; user-select: none;
}
.wlqt-panel.is-resizing {
    transition: none; cursor: nwse-resize; user-select: none;
}
.wlqt-panel.is-compact {
    width: min(400px, calc(100vw - 24px));
    min-width: min(320px, calc(100vw - 24px));
    height: min(220px, calc(100vh - 24px));
    min-height: min(200px, calc(100vh - 24px));
    padding: 10px 12px 12px;
}

.wlqt-header {
    position: relative;
    display: flex; justify-content: space-between; align-items: center;
    padding-bottom: 12px;
    cursor: grab; touch-action: none;
}
.wlqt-header::after {
    content: '•••';
    position: absolute; left: 50%; bottom: 2px;
    transform: translateX(-50%);
    color: var(--ui-text-color); font-size: 10px;
    letter-spacing: 0.18em; opacity: 0.58;
    pointer-events: none;
}
.wlqt-panel.is-dragging .wlqt-header { cursor: grabbing; }
.wlqt-resize-handle {
    position: absolute; right: 3px; bottom: 3px;
    width: 14px; height: 14px;
    cursor: nwse-resize; touch-action: none;
}
.wlqt-resize-handle::before {
    content: '⋰';
    position: absolute; right: 0; bottom: -3px;
    color: var(--ui-text-color); font-size: 14px;
    line-height: 1; opacity: 0.62; pointer-events: none;
}
.wlqt-title {
    position: relative; margin: 0; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 1.0667);
    font-weight: 600; letter-spacing: calc(0.01em + var(--wlqt-letter-spacing));
    cursor: pointer; user-select: none;
}
.wlqt-title-label {
    display: inline-block;
    transition: opacity 0.16s ease, transform 0.18s ease, max-width 0.18s ease;
    overflow: hidden; vertical-align: bottom; white-space: nowrap;
}
.wlqt-title-label.is-full {
    opacity: 1; transform: translateX(0);
}
.wlqt-title-label.is-compact {
    position: absolute; left: 50%; top: 0;
    opacity: 0; pointer-events: none;
    transform: translateX(-50%) scale(0.94);
}
.wlqt-panel.is-compact .wlqt-title {
    font-size: calc(var(--wlqt-font-size) * 0.9333);
}
.wlqt-panel.is-compact .wlqt-title-label.is-full {
    opacity: 0; transform: translateX(-5px) scale(0.96);
}
.wlqt-panel.is-compact .wlqt-title-label.is-compact {
    opacity: 1; transform: translateX(-50%) scale(1);
}
.wlqt-close {
    width: 26px; height: 26px; border: 1px solid transparent; border-radius: 4px;
    background: transparent; color: var(--ui-text-color);
    font: inherit; font-size: 17px; line-height: 1; cursor: pointer;
}
.wlqt-close:hover, .wlqt-close:focus {
    outline: none; border-color: var(--border);
    background: rgba(255,255,255,0.05); color: var(--ui-text-color);
}

.wlqt-header-actions {
    display: flex; align-items: center; gap: 4px;
}
.wlqt-settings-toggle {
    width: auto; min-width: 26px; height: 26px;
    padding: 0 6px; border: 1px solid transparent; border-radius: 4px;
    background: transparent; color: var(--ui-text-color);
    font: inherit; font-size: calc(var(--wlqt-font-size) * 0.7333);
    cursor: pointer;
}
.wlqt-settings-toggle:hover, .wlqt-settings-toggle:focus,
.wlqt-settings-toggle[aria-expanded="true"] {
    outline: none; border-color: var(--border);
    background: rgba(255,255,255,0.05); color: var(--ui-text-color);
}
.wlqt-panel.is-compact .wlqt-header {
    justify-content: center;
    padding-bottom: 8px;
}
.wlqt-panel.is-compact .wlqt-close {
    position: absolute; right: 0; top: -2px;
    width: 27px; height: 27px;
}
.wlqt-panel.is-compact .wlqt-settings-toggle {
    display: none;
}
.wlqt-settings {
    display: none;
    padding: 8px 0 13px;
    border-bottom: 1px solid rgba(73,77,100,0.72);
    color: var(--ui-text-color);
}
.wlqt-settings.is-open { display: block; }
.wlqt-section-switch {
    position: relative; display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: min(220px, 100%); margin: 0 auto 9px;
    padding: 2px; border: 1px solid var(--border); border-radius: 4px;
    background: var(--surface);
}
.wlqt-section-switch::after {
    content: ''; position: absolute; top: 2px; bottom: 2px;
    left: 2px; width: calc(50% - 2px);
    border-radius: 3px; background: rgba(138,173,244,0.16);
    transform: translateX(0);
    transition: transform 0.18s ease;
    pointer-events: none;
}
.wlqt-settings.is-behavior .wlqt-section-switch::after {
    transform: translateX(100%);
}
.wlqt-section-button {
    position: relative; z-index: 1;
    min-height: 23px; padding: 3px 7px; border: 0; border-radius: 3px;
    background: transparent; color: var(--text-mute);
    font: inherit; font-size: calc(var(--wlqt-font-size) * 0.7333);
    cursor: pointer; transition: color 0.18s ease;
}
.wlqt-section-button:hover, .wlqt-section-button:focus,
.wlqt-section-button.is-active { outline: none; color: var(--ui-text-color); }
.wlqt-settings-content {
    display: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 16px;
    animation: wlqt-settings-content-in 0.18s ease both;
}
.wlqt-settings-content.is-active { display: grid; }
@keyframes wlqt-settings-content-in {
    from { opacity: 0; transform: translateX(4px); }
    to { opacity: 1; transform: translateX(0); }
}
.wlqt-setting {
    display: flex; align-items: center; justify-content: space-between;
    gap: 14px; min-width: 0; min-height: 28px;
}
.wlqt-setting label {
    min-width: 0; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.8);
    font-weight: 500;
}
.wlqt-setting select,
.wlqt-setting input[type="range"] {
    min-width: 0; max-width: 132px;
}
.wlqt-setting select {
    padding: 4px 5px; border: 1px solid var(--border); border-radius: 3px;
    background: var(--surface); color: var(--ui-text-color);
    font: inherit; font-size: calc(var(--wlqt-font-size) * 0.8);
}
.wlqt-font-control {
    display: flex; align-items: center; justify-content: flex-end;
    gap: 7px; min-width: 0; flex: 1 1 auto;
}
.wlqt-font-control select {
    flex: 1 1 auto; max-width: 112px; min-width: 0;
    height: 28px; box-sizing: border-box;
    padding: 4px 6px;
}
.wlqt-font-import {
    flex: 0 0 auto; height: 28px; min-width: 0;
    padding: 0 9px; margin: 0;
    border: 1px solid var(--border); border-radius: 3px;
    background: var(--surface); color: var(--ui-text-color);
    font-family: inherit;
    font-size: calc(var(--wlqt-font-size) * 0.7333);
    font-weight: 500; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center;
    line-height: 1; box-sizing: border-box;
    cursor: pointer;
}
.wlqt-font-import:hover, .wlqt-font-import:focus {
    outline: none; border-color: var(--ui-text-color);
    background: rgba(255,255,255,0.05);
}
.wlqt-setting input[type="color"] {
    width: 31px; height: 23px; padding: 2px;
    border: 1px solid var(--border); border-radius: 3px;
    background: var(--surface); cursor: pointer;
}
.wlqt-setting input[type="range"] {
    margin: 0 4px; accent-color: var(--accent);
}
.wlqt-setting-value {
    min-width: 34px; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.8);
    text-align: right;
}
.wlqt-settings-reset {
    grid-column: 1 / -1; justify-self: end;
    padding: 4px 6px; border: 0; border-radius: 3px;
    background: transparent; color: var(--ui-text-color);
    font: inherit; font-size: calc(var(--wlqt-font-size) * 0.8);
    cursor: pointer;
}
.wlqt-settings-reset:hover, .wlqt-settings-reset:focus {
    outline: none; background: rgba(138,173,244,0.08);
    color: var(--ui-text-color);
}
.wlqt-font-import-feedback {
    grid-column: 1 / -1; min-height: 15px;
    color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.7333);
}
.wlqt-font-import-feedback.is-error { color: #ed8796; }
.wlqt-behavior-note {
    grid-column: 1 / -1; min-height: 15px;
    color: var(--text-mute);
    font-size: calc(var(--wlqt-font-size) * 0.6667);
}
.wlqt-behavior-setting input[type="checkbox"] {
    width: 15px; height: 15px; margin: 0;
    accent-color: var(--accent); cursor: pointer;
}
.wlqt-behavior-setting input[type="checkbox"]:disabled {
    opacity: 0.42; cursor: not-allowed;
}
.wlqt-behavior-setting:has(input:disabled) label {
    color: var(--text-mute); opacity: 0.7;
}

.wlqt-language-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: 14px; align-items: center;
    padding: 9px 0 11px;
    border-bottom: 1px solid rgba(73,77,100,0.72);
}
.wlqt-language-side {
    display: flex; align-items: center; gap: 9px; min-width: 0;
}
.wlqt-language-side.is-target { justify-content: flex-end; }
.wlqt-language-kind {
    flex: 0 0 auto; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.6667);
    font-weight: 600;
    letter-spacing: calc(0.04em + var(--wlqt-letter-spacing));
    text-transform: uppercase;
}
.wlqt-lang-select {
    min-width: 0; max-width: 150px; padding: 3px 2px;
    border: 0; border-radius: 3px; background: transparent;
    color: var(--ui-text-color); font: inherit;
    font-size: calc(var(--wlqt-font-size) * 0.8667);
    font-weight: 500; cursor: pointer; color-scheme: dark;
}
.wlqt-lang-select:hover, .wlqt-lang-select:focus {
    outline: none; background: rgba(255,255,255,0.05);
}
.wlqt-lang-select option {
    background: var(--surface); color: var(--ui-text-color);
    font-family: var(--wlqt-font-family); font-weight: 500;
}
.wlqt-lang-select option:checked {
    background: var(--surface); color: var(--ui-text-color);
}
.wlqt-lang-select:disabled { opacity: 0.5; cursor: wait; }

.wlqt-swap {
    justify-self: center; width: 24px; height: 24px;
    border: 1px solid rgba(73,77,100,0.82); border-radius: 4px;
    background: var(--footer-bg); color: var(--ui-text-color);
    font: inherit; font-size: 14px; line-height: 1; cursor: pointer;
}
.wlqt-swap:hover, .wlqt-swap:focus {
    outline: none; border-color: var(--accent);
    background: rgba(138,173,244,0.08); color: var(--ui-text-color);
}
.wlqt-swap:disabled { opacity: 0.5; cursor: wait; }

.wlqt-workspace {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px; align-items: stretch;
    min-height: 260px; padding-top: 14px;
}
.wlqt-box {
    display: flex; flex-direction: column; min-width: 0; min-height: 240px;
    border: 1px solid var(--border); border-radius: 6px;
    background: var(--box-bg); overflow: hidden;
    transition: border-color 0.18s ease;
}
.wlqt-box:focus-within { border-color: rgba(138,173,244,0.72); }
.wlqt-input, .wlqt-output {
    display: block; flex: 1; width: 100%; min-height: 0;
    box-sizing: border-box; resize: none; overflow: auto;
    padding: 16px; border: 0; outline: none;
    background: transparent; color: var(--source-text-color);
    font-family: var(--wlqt-font-family);
    font-size: var(--wlqt-font-size); line-height: 1.6;
    letter-spacing: var(--wlqt-letter-spacing);
}
.wlqt-input::placeholder, .wlqt-output::placeholder {
    color: var(--source-text-color); opacity: 0.68;
}
.wlqt-output {
    color: var(--target-text-color);
    cursor: default; opacity: 0.74;
    transition: opacity 0.18s ease;
}
.wlqt-output::placeholder {
    color: var(--target-text-color); opacity: 0.68;
}
.wlqt-output.has-result { opacity: 1; }

.wlqt-box-actions {
    display: flex; align-items: center; justify-content: flex-end;
    gap: 8px; min-height: 32px; padding: 0 12px 8px;
}
.wlqt-action {
    padding: 3px 5px; border: 0; border-radius: 3px;
    background: transparent; color: var(--ui-text-color);
    font: inherit; font-size: calc(var(--wlqt-font-size) * 0.7333);
    cursor: pointer;
}
.wlqt-action:hover, .wlqt-action:focus {
    outline: none; background: rgba(138,173,244,0.08);
    color: var(--ui-text-color);
}
.wlqt-action:disabled { opacity: 0.35; cursor: default; }
.wlqt-action.is-speaking { color: var(--accent); }
.wlqt-copy-feedback {
    min-width: 58px; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.7333); text-align: right;
}
.wlqt-copy-feedback.is-error { color: #ed8796; }
.wlqt-save-feedback {
    min-width: 72px; color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.7333); text-align: right;
}
.wlqt-save-feedback.is-error { color: #ed8796; }
.wlqt-save-feedback.is-success { color: #a6da95; }
.wlqt-status {
    min-height: 17px; padding: 6px 16px 3px;
    color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.8);
}
.wlqt-status.is-loading {
    color: var(--accent);
    letter-spacing: calc(0.16em + var(--wlqt-letter-spacing));
    animation: wlqt-pulse 1s ease-in-out infinite;
}
.wlqt-status.is-error { color: #ed8796; }
.wlqt-retry {
    margin-left: 7px; padding: 2px 5px;
    border: 1px solid rgba(237,135,150,0.5); border-radius: 3px;
    background: transparent; color: inherit;
    font: inherit; font-size: 0.9em; line-height: 1.2;
    cursor: pointer;
}
.wlqt-retry:hover, .wlqt-retry:focus {
    outline: none; border-color: currentColor;
    background: rgba(237,135,150,0.08);
}
@keyframes wlqt-pulse { 50% { opacity: 0.38; } }

.wlqt-compat-info {
    position: absolute; left: 14px; bottom: 12px;
    z-index: 2;
}
.wlqt-compat-toggle {
    width: 20px; height: 20px; padding: 0;
    border: 1px solid rgba(73,77,100,0.58); border-radius: 50%;
    background: transparent; color: var(--ui-text-color);
    opacity: 0.58;
    font: inherit; font-size: 11px; font-weight: 600; line-height: 1;
    display: inline-flex; align-items: center; justify-content: center;
    cursor: pointer;
}
.wlqt-compat-toggle:hover, .wlqt-compat-toggle:focus,
.wlqt-compat-toggle[aria-expanded="true"] {
    outline: none; opacity: 0.95;
    border-color: var(--border);
    background: rgba(255,255,255,0.04);
}
.wlqt-compat-popover {
    display: none;
    position: absolute; left: 0; bottom: calc(100% + 7px);
    width: min(248px, calc(100vw - 72px));
    padding: 8px 10px;
    border: 1px solid var(--border); border-radius: 4px;
    background: var(--surface); color: var(--ui-text-color);
    font-size: calc(var(--wlqt-font-size) * 0.7333);
    line-height: 1.45;
    box-shadow: 0 4px 12px rgba(0,0,0,0.16);
}
.wlqt-compat-popover.is-open { display: block; }

.wlqt-panel.is-compact .wlqt-header::after,
.wlqt-panel.is-compact .wlqt-settings,
.wlqt-panel.is-compact .wlqt-compat-info {
    display: none;
}
.wlqt-panel.is-compact .wlqt-language-bar {
    gap: 6px; padding: 4px 0 6px;
}
.wlqt-panel.is-compact .wlqt-language-side {
    gap: 5px;
}
.wlqt-panel.is-compact .wlqt-language-kind {
    display: none;
}
.wlqt-panel.is-compact .wlqt-lang-select {
    max-width: 68px; padding: 1px;
    font-size: calc(var(--wlqt-font-size) * 0.8);
}
.wlqt-panel.is-compact .wlqt-swap {
    width: 20px; height: 20px; border-radius: 3px; font-size: 12px;
}
.wlqt-panel.is-compact .wlqt-workspace {
    flex: 1; gap: 7px; min-height: 0; padding-top: 6px;
}
.wlqt-panel.is-compact .wlqt-box {
    min-height: 112px; border-radius: 5px;
}
.wlqt-panel.is-compact .wlqt-input,
.wlqt-panel.is-compact .wlqt-output {
    padding: 8px; line-height: 1.4;
}
.wlqt-panel.is-compact .wlqt-box-actions {
    gap: 5px; min-height: 25px; padding: 0 7px 5px;
}
.wlqt-panel.is-compact .wlqt-action {
    min-width: 18px; padding: 2px 3px;
    font-size: calc(var(--wlqt-font-size) * 0.7);
    opacity: 0.82;
}
.wlqt-panel.is-compact .wlqt-action:hover,
.wlqt-panel.is-compact .wlqt-action:focus {
    opacity: 1;
}
.wlqt-panel.is-compact .wlqt-status {
    min-height: 15px; padding: 3px 10px 1px;
    font-size: calc(var(--wlqt-font-size) * 0.6667);
}

@media (max-width: 680px) {
    .wlqt-panel { width: calc(100vw - 24px); padding: 15px; }
    .wlqt-language-bar { gap: 7px; }
    .wlqt-language-side { gap: 5px; }
    .wlqt-language-kind { font-size: calc(var(--wlqt-font-size) * 0.6); }
    .wlqt-lang-select {
        max-width: 112px;
        font-size: calc(var(--wlqt-font-size) * 0.8);
    }
    .wlqt-settings-content.is-active { grid-template-columns: 1fr; }
    .wlqt-settings-reset { grid-column: auto; justify-self: start; }
    .wlqt-workspace {
        grid-template-columns: 1fr;
        grid-template-rows: minmax(150px, 1fr) minmax(150px, 1fr);
        min-height: 0; gap: 10px;
    }
    .wlqt-box { min-height: 150px; }
}
`;
        shadow.appendChild(style);

        const overlay = document.createElement('div');
        overlay.className = 'wlqt-overlay';
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closePanel(); });

        panelEl = document.createElement('section');
        panelEl.className = 'wlqt-panel';
        panelEl.setAttribute('role', 'dialog');
        panelEl.setAttribute('aria-label', 'Quick Translate');

        // Header
        const header = document.createElement('div');
        header.className = 'wlqt-header';
        titleEl = document.createElement('h2');
        titleEl.className = 'wlqt-title';
        titleEl.dataset.wlqtModeToggle = 'true';
        titleEl.setAttribute('role', 'button');
        titleEl.setAttribute('tabindex', '0');
        titleEl.addEventListener('click', togglePanelMode);
        titleEl.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                togglePanelMode(event);
            }
        });
        const fullTitle = document.createElement('span');
        fullTitle.className = 'wlqt-title-label is-full';
        fullTitle.textContent = 'Quick Translate';
        const compactTitle = document.createElement('span');
        compactTitle.className = 'wlqt-title-label is-compact';
        compactTitle.textContent = 'QT';
        titleEl.append(fullTitle, compactTitle);
        const headerActions = document.createElement('div');
        headerActions.className = 'wlqt-header-actions';
        settingsToggleBtnEl = document.createElement('button');
        settingsToggleBtnEl.className = 'wlqt-settings-toggle';
        settingsToggleBtnEl.type = 'button';
        settingsToggleBtnEl.textContent = 'Settings';
        settingsToggleBtnEl.setAttribute('aria-label', 'Appearance settings');
        settingsToggleBtnEl.setAttribute('aria-expanded', 'false');
        settingsToggleBtnEl.addEventListener('click', toggleAppearanceSettings);
        const closeBtn = document.createElement('button');
        closeBtn.className = 'wlqt-close';
        closeBtn.type = 'button';
        closeBtn.textContent = '×';
        closeBtn.setAttribute('aria-label', 'Kapat');
        closeBtn.addEventListener('click', closePanel);
        headerActions.append(settingsToggleBtnEl, closeBtn);
        header.append(titleEl, headerActions);
        header.addEventListener('pointerdown', startPanelDrag);

        settingsDrawerEl = document.createElement('div');
        settingsDrawerEl.className = 'wlqt-settings';
        settingsDrawerEl.setAttribute('aria-label', 'Appearance settings');

        const sectionSwitch = document.createElement('div');
        sectionSwitch.className = 'wlqt-section-switch';
        sectionSwitch.setAttribute('role', 'tablist');
        settingsAppearanceBtnEl = document.createElement('button');
        settingsAppearanceBtnEl.className = 'wlqt-section-button is-active';
        settingsAppearanceBtnEl.type = 'button';
        settingsAppearanceBtnEl.textContent = 'Appearance';
        settingsAppearanceBtnEl.setAttribute('role', 'tab');
        settingsAppearanceBtnEl.setAttribute('aria-selected', 'true');
        settingsBehaviorBtnEl = document.createElement('button');
        settingsBehaviorBtnEl.className = 'wlqt-section-button';
        settingsBehaviorBtnEl.type = 'button';
        settingsBehaviorBtnEl.textContent = 'Behavior';
        settingsBehaviorBtnEl.setAttribute('role', 'tab');
        settingsBehaviorBtnEl.setAttribute('aria-selected', 'false');
        settingsAppearanceBtnEl.addEventListener('click', () => {
            setSettingsSection('appearance');
        });
        settingsBehaviorBtnEl.addEventListener('click', () => {
            setSettingsSection('behavior');
        });
        sectionSwitch.append(settingsAppearanceBtnEl, settingsBehaviorBtnEl);
        appearanceSettingsContentEl = document.createElement('div');
        appearanceSettingsContentEl.className = 'wlqt-settings-content is-active';
        behaviorSettingsContentEl = document.createElement('div');
        behaviorSettingsContentEl.className = 'wlqt-settings-content';
        settingsDrawerEl.append(
            sectionSwitch,
            appearanceSettingsContentEl,
            behaviorSettingsContentEl
        );
        setSettingsSection('appearance');

        const createSetting = (labelText, control, valueElement = null) => {
            const row = document.createElement('div');
            row.className = 'wlqt-setting';
            const label = document.createElement('label');
            label.textContent = labelText;
            row.append(label, control);
            if (valueElement) row.append(valueElement);
            appearanceSettingsContentEl.appendChild(row);
            return row;
        };

        fontFamilySelectEl = document.createElement('select');
        fontFamilySelectEl.setAttribute('aria-label', 'Font family');
        for (const familyName of Object.keys(FONT_FAMILIES)) {
            const option = document.createElement('option');
            option.value = familyName;
            option.textContent = familyName;
            fontFamilySelectEl.appendChild(option);
        }
        fontFamilySelectEl.addEventListener('change', () => {
            updateAppearanceSetting('fontFamily', fontFamilySelectEl.value);
        });
        const fontControl = document.createElement('div');
        fontControl.className = 'wlqt-font-control';
        const fontImportBtn = document.createElement('button');
        fontImportBtn.className = 'wlqt-font-import';
        fontImportBtn.type = 'button';
        fontImportBtn.textContent = 'Import';
        fontImportBtn.title = 'Import local font';
        fontImportBtn.setAttribute('aria-label', 'Import local font');
        fontImportInputEl = document.createElement('input');
        fontImportInputEl.type = 'file';
        fontImportInputEl.accept = '.ttf,.otf,.woff,.woff2';
        fontImportInputEl.hidden = true;
        fontImportInputEl.addEventListener('change', () => {
            const [file] = fontImportInputEl.files || [];
            void importLocalFont(file);
            fontImportInputEl.value = '';
        });
        fontImportBtn.addEventListener('click', () => fontImportInputEl.click());
        fontControl.append(fontImportBtn, fontFamilySelectEl, fontImportInputEl);
        createSetting('Font', fontControl);

        fontSizeInputEl = document.createElement('input');
        fontSizeInputEl.type = 'range';
        fontSizeInputEl.min = String(APPEARANCE_LIMITS.minFontSize);
        fontSizeInputEl.max = String(APPEARANCE_LIMITS.maxFontSize);
        fontSizeInputEl.step = '1';
        fontSizeInputEl.setAttribute('aria-label', 'Font size');
        fontSizeValueEl = document.createElement('output');
        fontSizeValueEl.className = 'wlqt-setting-value';
        fontSizeInputEl.addEventListener('input', () => {
            updateAppearanceSetting('fontSize', fontSizeInputEl.value);
        });
        createSetting('Font size', fontSizeInputEl, fontSizeValueEl);

        letterSpacingInputEl = document.createElement('input');
        letterSpacingInputEl.type = 'range';
        letterSpacingInputEl.min = String(APPEARANCE_LIMITS.minLetterSpacing);
        letterSpacingInputEl.max = String(APPEARANCE_LIMITS.maxLetterSpacing);
        letterSpacingInputEl.step = '0.05';
        letterSpacingInputEl.setAttribute('aria-label', 'Letter spacing');
        letterSpacingValueEl = document.createElement('output');
        letterSpacingValueEl.className = 'wlqt-setting-value';
        letterSpacingInputEl.addEventListener('input', () => {
            updateAppearanceSetting('letterSpacing', letterSpacingInputEl.value);
        });
        createSetting('Letter spacing', letterSpacingInputEl, letterSpacingValueEl);

        textColorInputEl = document.createElement('input');
        textColorInputEl.type = 'color';
        textColorInputEl.setAttribute('aria-label', 'Global UI text color');
        textColorInputEl.addEventListener('input', () => {
            updateAppearanceSetting('textColor', textColorInputEl.value);
        });
        textColorInputEl.addEventListener('change', () => {
            updateAppearanceSetting('textColor', textColorInputEl.value);
        });
        createSetting('UI text color', textColorInputEl);

        backgroundColorInputEl = document.createElement('input');
        backgroundColorInputEl.type = 'color';
        backgroundColorInputEl.setAttribute('aria-label', 'Panel background color');
        backgroundColorInputEl.addEventListener('input', () => {
            updateAppearanceSetting('backgroundColor', backgroundColorInputEl.value);
        });
        backgroundColorInputEl.addEventListener('change', () => {
            updateAppearanceSetting('backgroundColor', backgroundColorInputEl.value);
        });
        createSetting('Panel background', backgroundColorInputEl);

        opacityInputEl = document.createElement('input');
        opacityInputEl.type = 'range';
        opacityInputEl.min = String(APPEARANCE_LIMITS.minOpacity);
        opacityInputEl.max = String(APPEARANCE_LIMITS.maxOpacity);
        opacityInputEl.step = '0.05';
        opacityInputEl.setAttribute('aria-label', 'Panel opacity');
        opacityValueEl = document.createElement('output');
        opacityValueEl.className = 'wlqt-setting-value';
        opacityInputEl.addEventListener('input', () => {
            updateAppearanceSetting('opacity', opacityInputEl.value);
        });
        createSetting('Opacity', opacityInputEl, opacityValueEl);

        borderRadiusInputEl = document.createElement('input');
        borderRadiusInputEl.type = 'range';
        borderRadiusInputEl.min = String(APPEARANCE_LIMITS.minBorderRadius);
        borderRadiusInputEl.max = String(APPEARANCE_LIMITS.maxBorderRadius);
        borderRadiusInputEl.step = '1';
        borderRadiusInputEl.setAttribute('aria-label', 'Panel border radius');
        borderRadiusValueEl = document.createElement('output');
        borderRadiusValueEl.className = 'wlqt-setting-value';
        borderRadiusInputEl.addEventListener('input', () => {
            updateAppearanceSetting('borderRadius', borderRadiusInputEl.value);
        });
        createSetting('Border radius', borderRadiusInputEl, borderRadiusValueEl);

        panelBorderColorInputEl = document.createElement('input');
        panelBorderColorInputEl.type = 'color';
        panelBorderColorInputEl.setAttribute('aria-label', 'Panel border color');
        const updatePanelBorderColor = () => {
            updateAppearanceSetting('panelBorderColor', panelBorderColorInputEl.value);
        };
        panelBorderColorInputEl.addEventListener('input', updatePanelBorderColor);
        panelBorderColorInputEl.addEventListener('change', updatePanelBorderColor);
        createSetting('Panel border', panelBorderColorInputEl);

        sourceTextColorInputEl = document.createElement('input');
        sourceTextColorInputEl.type = 'color';
        sourceTextColorInputEl.setAttribute('aria-label', 'Source text color');
        const updateSourceTextColor = () => {
            updateAppearanceSetting('sourceTextColor', sourceTextColorInputEl.value);
        };
        sourceTextColorInputEl.addEventListener('input', updateSourceTextColor);
        sourceTextColorInputEl.addEventListener('change', updateSourceTextColor);
        createSetting('Source text', sourceTextColorInputEl);

        targetTextColorInputEl = document.createElement('input');
        targetTextColorInputEl.type = 'color';
        targetTextColorInputEl.setAttribute('aria-label', 'Target text color');
        const updateTargetTextColor = () => {
            updateAppearanceSetting('targetTextColor', targetTextColorInputEl.value);
        };
        targetTextColorInputEl.addEventListener('input', updateTargetTextColor);
        targetTextColorInputEl.addEventListener('change', updateTargetTextColor);
        createSetting('Target text', targetTextColorInputEl);

        const resetBtn = document.createElement('button');
        resetBtn.className = 'wlqt-settings-reset';
        resetBtn.type = 'button';
        resetBtn.textContent = 'Reset to defaults';
        resetBtn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            resetAppearancePreferences();
        });
        appearanceSettingsContentEl.appendChild(resetBtn);
        fontImportFeedbackEl = document.createElement('span');
        fontImportFeedbackEl.className = 'wlqt-font-import-feedback';
        fontImportFeedbackEl.setAttribute('aria-live', 'polite');
        appearanceSettingsContentEl.appendChild(fontImportFeedbackEl);

        const createBehaviorSetting = (labelText, control) => {
            const row = document.createElement('div');
            row.className = 'wlqt-setting wlqt-behavior-setting';
            const label = document.createElement('label');
            label.textContent = labelText;
            row.append(label, control);
            behaviorSettingsContentEl.appendChild(row);
            return row;
        };

        const behaviorNote = document.createElement('div');
        behaviorNote.className = 'wlqt-behavior-note';
        behaviorNote.textContent = 'Position and size preferences affect panel restore behavior.';
        behaviorSettingsContentEl.appendChild(behaviorNote);

        rememberPositionInputEl = document.createElement('input');
        rememberPositionInputEl.type = 'checkbox';
        rememberPositionInputEl.setAttribute('aria-label', 'Remember position');
        rememberPositionInputEl.addEventListener('change', () => {
            updateBehaviorSetting('rememberPosition', rememberPositionInputEl.checked);
        });
        const rememberPositionRow = createBehaviorSetting(
            'Remember Position',
            rememberPositionInputEl
        );
        rememberPositionRow.title = 'Disabled while Always Center on Open is enabled.';

        rememberSizeInputEl = document.createElement('input');
        rememberSizeInputEl.type = 'checkbox';
        rememberSizeInputEl.setAttribute('aria-label', 'Remember size');
        rememberSizeInputEl.addEventListener('change', () => {
            updateBehaviorSetting('rememberSize', rememberSizeInputEl.checked);
        });
        createBehaviorSetting('Remember Size', rememberSizeInputEl);

        alwaysCenterInputEl = document.createElement('input');
        alwaysCenterInputEl.type = 'checkbox';
        alwaysCenterInputEl.setAttribute('aria-label', 'Always center on open');
        alwaysCenterInputEl.addEventListener('change', () => {
            updateBehaviorSetting('alwaysCenterOnOpen', alwaysCenterInputEl.checked);
        });
        createBehaviorSetting('Always Center on Open', alwaysCenterInputEl);
        updateBehaviorControls();

        // Minimal language bar
        sourceSelectEl = document.createElement('select');
        sourceSelectEl.className = 'wlqt-lang-select';
        sourceSelectEl.setAttribute('aria-label', 'Source language');
        fillOptions(sourceSelectEl);
        sourceSelectEl.value = sourceLang;
        sourceSelectEl.addEventListener('change', () => onLangChange('source', sourceSelectEl.value));

        targetSelectEl = document.createElement('select');
        targetSelectEl.className = 'wlqt-lang-select';
        targetSelectEl.setAttribute('aria-label', 'Target language');
        fillOptions(targetSelectEl);
        targetSelectEl.value = targetLang;
        targetSelectEl.addEventListener('change', () => onLangChange('target', targetSelectEl.value));

        const sourceLanguageSide = document.createElement('div');
        sourceLanguageSide.className = 'wlqt-language-side';
        sourceLanguageKindEl = document.createElement('span');
        sourceLanguageKindEl.className = 'wlqt-language-kind';
        sourceLanguageKindEl.textContent = 'Source';
        sourceLanguageSide.append(sourceLanguageKindEl, sourceSelectEl);

        const targetLanguageSide = document.createElement('div');
        targetLanguageSide.className = 'wlqt-language-side is-target';
        targetLanguageKindEl = document.createElement('span');
        targetLanguageKindEl.className = 'wlqt-language-kind';
        targetLanguageKindEl.textContent = 'Target';
        targetLanguageSide.append(targetSelectEl, targetLanguageKindEl);

        swapBtnEl = document.createElement('button');
        swapBtnEl.className = 'wlqt-swap';
        swapBtnEl.type = 'button';
        swapBtnEl.setAttribute('aria-label', 'Dilleri değiştir');
        swapBtnEl.textContent = '⇄';
        swapBtnEl.addEventListener('click', swapLanguages);

        const languageBar = document.createElement('div');
        languageBar.className = 'wlqt-language-bar';
        languageBar.append(sourceLanguageSide, swapBtnEl, targetLanguageSide);
        syncSelects();

        const sourceBox = document.createElement('div');
        sourceBox.className = 'wlqt-box';
        inputEl = document.createElement('textarea');
        inputEl.className = 'wlqt-input';
        inputEl.placeholder = 'Çevirmek istediğiniz metni yazın…';
        inputEl.autocomplete = 'off';
        inputEl.spellcheck = false;
        inputEl.addEventListener('input', () => {
            if (activeSpeechSide === 'source') stopSpeech();
            setCopyFeedback('', '', sourceCopyFeedbackEl);
            invalidateCurrentResult();
            scheduleTranslation();
        });
        ['keydown', 'keypress', 'keyup'].forEach((eventName) => {
            inputEl.addEventListener(eventName, isolateTextAreaKeyboard);
        });

        const sourceActions = document.createElement('div');
        sourceActions.className = 'wlqt-box-actions';
        sourceSpeakBtnEl = document.createElement('button');
        sourceSpeakBtnEl.className = 'wlqt-action';
        sourceSpeakBtnEl.type = 'button';
        sourceSpeakBtnEl.textContent = 'Listen';
        sourceSpeakBtnEl.setAttribute('aria-label', 'Listen to source text');
        sourceSpeakBtnEl.addEventListener('click', () => speakText('source'));
        sourceCopyFeedbackEl = document.createElement('span');
        sourceCopyFeedbackEl.className = 'wlqt-copy-feedback';
        sourceCopyFeedbackEl.setAttribute('aria-live', 'polite');
        sourceCopyBtnEl = document.createElement('button');
        sourceCopyBtnEl.className = 'wlqt-action';
        sourceCopyBtnEl.type = 'button';
        sourceCopyBtnEl.textContent = 'Copy';
        sourceCopyBtnEl.setAttribute('aria-label', 'Copy source text');
        sourceCopyBtnEl.addEventListener('click', copySource);
        sourceSaveFeedbackEl = document.createElement('span');
        sourceSaveFeedbackEl.className = 'wlqt-save-feedback';
        sourceSaveFeedbackEl.setAttribute('aria-live', 'polite');
        sourceSaveBtnEl = document.createElement('button');
        sourceSaveBtnEl.className = 'wlqt-action';
        sourceSaveBtnEl.type = 'button';
        sourceSaveBtnEl.textContent = 'Save';
        sourceSaveBtnEl.setAttribute('aria-label', 'Save source to WordListener');
        sourceSaveBtnEl.addEventListener('click', saveSourceToWordListener);
        sourceActions.append(
            sourceCopyFeedbackEl,
            sourceSaveFeedbackEl,
            sourceSpeakBtnEl,
            sourceCopyBtnEl,
            sourceSaveBtnEl
        );
        sourceBox.append(inputEl, sourceActions);

        const targetBox = document.createElement('div');
        targetBox.className = 'wlqt-box';
        resultEl = document.createElement('textarea');
        resultEl.className = 'wlqt-output';
        resultEl.readOnly = true;
        resultEl.setAttribute('aria-label', 'Translation result');
        resultEl.setAttribute('aria-readonly', 'true');
        resultEl.setAttribute('aria-live', 'polite');
        resultEl.placeholder = 'Translation result';
        resultEl.spellcheck = false;
        ['keydown', 'keypress', 'keyup'].forEach((eventName) => {
            resultEl.addEventListener(eventName, isolateTextAreaKeyboard);
        });

        statusEl = document.createElement('div');
        statusEl.className = 'wlqt-status';
        statusEl.setAttribute('aria-live', 'polite');
        retryBtnEl = document.createElement('button');
        retryBtnEl.type = 'button';
        retryBtnEl.className = 'wlqt-retry';
        retryBtnEl.textContent = 'Retry';
        retryBtnEl.hidden = true;
        retryBtnEl.setAttribute('aria-label', 'Retry translation');
        retryBtnEl.addEventListener('click', retryTranslation);

        const targetActions = document.createElement('div');
        targetActions.className = 'wlqt-box-actions';
        copyFeedbackEl = document.createElement('span');
        copyFeedbackEl.className = 'wlqt-copy-feedback';
        copyFeedbackEl.setAttribute('aria-live', 'polite');
        targetSpeakBtnEl = document.createElement('button');
        targetSpeakBtnEl.className = 'wlqt-action';
        targetSpeakBtnEl.type = 'button';
        targetSpeakBtnEl.textContent = 'Listen';
        targetSpeakBtnEl.setAttribute('aria-label', 'Listen to translation');
        targetSpeakBtnEl.addEventListener('click', () => speakText('target'));
        copyBtnEl = document.createElement('button');
        copyBtnEl.className = 'wlqt-action';
        copyBtnEl.type = 'button';
        copyBtnEl.textContent = 'Copy';
        copyBtnEl.setAttribute('aria-label', 'Copy translation');
        copyBtnEl.addEventListener('click', () => void copyResult());
        targetActions.append(copyFeedbackEl, targetSpeakBtnEl, copyBtnEl);

        targetBox.append(resultEl, statusEl, targetActions);

        const workspace = document.createElement('div');
        workspace.className = 'wlqt-workspace';
        workspace.append(sourceBox, targetBox);

        const resizeHandle = document.createElement('div');
        resizeHandle.className = 'wlqt-resize-handle';
        resizeHandle.setAttribute('aria-hidden', 'true');
        resizeHandle.dataset.wlqtResizeHandle = 'true';
        resizeHandle.addEventListener('pointerdown', startPanelResize);

        const compatInfo = document.createElement('div');
        compatInfo.className = 'wlqt-compat-info';
        const compatToggleBtn = document.createElement('button');
        compatToggleBtn.type = 'button';
        compatToggleBtn.className = 'wlqt-compat-toggle';
        compatToggleBtn.textContent = '!';
        compatToggleBtn.title = 'Compatibility info';
        compatToggleBtn.setAttribute('aria-label', 'Compatibility info');
        compatToggleBtn.setAttribute('aria-expanded', 'false');
        const compatPopover = document.createElement('div');
        compatPopover.className = 'wlqt-compat-popover';
        compatPopover.setAttribute('role', 'note');
        compatPopover.textContent =
            'Tema veya stil değiştiren uzantılar bazı görünüm ayarlarını etkileyebilir.';
        compatToggleBtn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            const isOpen = compatPopover.classList.toggle('is-open');
            compatToggleBtn.setAttribute('aria-expanded', String(isOpen));
        });
        compatInfo.append(compatToggleBtn, compatPopover);

        panelEl.append(header, settingsDrawerEl, languageBar, workspace, compatInfo, resizeHandle);
        overlay.appendChild(panelEl);
        shadow.appendChild(overlay);
        applyAppearancePreferences(appearance);
        updateActionStates();

        // Escape closes panel
        panelEl.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { e.preventDefault(); closePanel(); }
        });
    }

    function fillOptions(select) {
        for (const [code, label] of Object.entries(LANGUAGES)) {
            const opt = document.createElement('option');
            opt.value = code;
            opt.textContent = `${label} (${code.toUpperCase()})`;
            select.appendChild(opt);
        }
    }

    // ── Message listener ──
    chrome.runtime.onMessage.addListener((msg) => {
        if (msg?.action === 'toggleQuickTranslate') toggle();
    });
})();
