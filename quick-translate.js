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
    let requestCounter = 0;
    let debounceTimer = null;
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
    let sourceSelectEl = null;
    let targetSelectEl = null;
    let swapBtnEl = null;
    let sourceSpeakBtnEl = null;
    let sourceCopyBtnEl = null;
    let targetSpeakBtnEl = null;
    let copyBtnEl = null;
    let copyFeedbackEl = null;
    let sourceCopyFeedbackEl = null;
    let dragState = null;
    let resizeState = null;
    let panelOpenToken = 0;

    // ── Language preferences ──
    // Reuses the same storage key as popup translate.js
    const LANG_STORAGE_KEY = 'translateLanguages';
    const PANEL_STORAGE_KEY = 'quickTranslatePanel';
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

    function getPanelSizeLimits() {
        return {
            minWidth: Math.min(560, Math.max(1, window.innerWidth - 24)),
            maxWidth: Math.max(1, window.innerWidth - 24),
            minHeight: Math.min(360, Math.max(1, window.innerHeight - 24)),
            maxHeight: Math.max(1, window.innerHeight - 24)
        };
    }

    function clampPanelValue(value, minimum, maximum) {
        return Math.min(maximum, Math.max(minimum, value));
    }

    async function loadPanelPreferences() {
        try {
            const data = await chrome.storage.local.get([PANEL_STORAGE_KEY]);
            const prefs = data?.[PANEL_STORAGE_KEY];
            if (!prefs || typeof prefs !== 'object') return null;

            const limits = getPanelSizeLimits();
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

    function applyPanelPreferences(preferences) {
        if (!preferences) return;

        const limits = getPanelSizeLimits();
        if (preferences.width !== null) {
            panelEl.style.width = `${clampPanelValue(
                preferences.width,
                limits.minWidth,
                limits.maxWidth
            )}px`;
        }
        if (preferences.height !== null) {
            panelEl.style.height = `${clampPanelValue(
                preferences.height,
                limits.minHeight,
                limits.maxHeight
            )}px`;
        }

        const panelWidth = preferences.width ?? Math.min(760, window.innerWidth - 32);
        const panelHeight = preferences.height ??
            Math.min(360, Math.max(1, window.innerHeight - 24));
        if (Number.isFinite(preferences.x) && Number.isFinite(preferences.y)) {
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
            await chrome.storage.local.set({
                [PANEL_STORAGE_KEY]: {
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height
                }
            });
        } catch {
            // Persistence is non-critical for the current panel session.
        }
    }

    function syncSelects() {
        if (sourceSelectEl) sourceSelectEl.value = sourceLang;
        if (targetSelectEl) targetSelectEl.value = targetLang;
    }

    function onLangChange(type, value) {
        if (!LANGUAGES[value]) return;
        stopSpeech();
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
        syncSelects();
        saveLangPrefs();
        updateActionStates();
        scheduleTranslation();
    }

    // ── Translation (mirrors api.js translateWithFallback pattern) ──
    // Google primary, MyMemory fallback. Explicit sourceLang/targetLang in every request.

    async function translateMyMemory(text, src, tgt) {
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(tgt)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
        const json = await res.json().catch(() => ({}));
        const t = json?.responseData?.translatedText;
        if (typeof t !== 'string' || !t.trim()) throw new Error('MyMemory empty response');
        return t.trim();
    }

    async function translateGoogle(text, src, tgt) {
        const url = `https://translate.google.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
        const json = await res.json().catch(() => null);
        if (!Array.isArray(json?.[0])) throw new Error('Google bad response');
        const out = json[0]
            .filter(p => Array.isArray(p) && typeof p[0] === 'string')
            .map(p => p[0])
            .join('')
            .trim();
        if (!out) throw new Error('Google empty translation');
        return out;
    }

    async function translate(text, src, tgt) {
        try { return await translateGoogle(text, src, tgt); } catch { /* fall through */ }
        return await translateMyMemory(text, src, tgt);
    }

    // ── Perform translation with race-condition guard ──

    async function doTranslate() {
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

        const rid = ++requestCounter;
        if (activeSpeechSide === 'target') stopSpeech();
        setLoading(true);
        resultEl.value = '';
        resultEl.classList.remove('has-result');
        setCopyFeedback('');
        setStatus('Çevriliyor…', 'loading');
        updateActionStates();

        try {
            const out = await translate(text, sourceLang, targetLang);
            if (rid !== requestCounter) return;
            resultEl.value = out;
            resultEl.classList.add('has-result');
            setStatus('');
            updateActionStates();
        } catch (err) {
            if (rid !== requestCounter) return;
            resultEl.value = '';
            resultEl.classList.remove('has-result');
            setStatus('Çeviri alınamadı.', 'error');
            updateActionStates();
        } finally {
            if (rid === requestCounter) setLoading(false);
        }
    }

    function setLoading(on) {
        if (sourceSelectEl) sourceSelectEl.disabled = on;
        if (targetSelectEl) targetSelectEl.disabled = on;
        if (swapBtnEl) swapBtnEl.disabled = on;
    }

    function setStatus(msg, type) {
        if (!statusEl) return;
        statusEl.textContent = msg;
        statusEl.className = 'wlqt-status' + (type ? ' is-' + type : '');
    }

    function invalidateCurrentResult() {
        if (activeSpeechSide === 'target') stopSpeech();
        requestCounter++;
        clearTimeout(debounceTimer);
        debounceTimer = null;
        if (resultEl) {
            resultEl.value = '';
            resultEl.classList.remove('has-result');
        }
        setCopyFeedback('');
        setStatus('');
        setLoading(false);
        updateActionStates();
    }

    function scheduleTranslation() {
        clearTimeout(debounceTimer);
        requestCounter++;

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

        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            void doTranslate();
        }, 400);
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
        const preferences = await loadPanelPreferences();
        if (!isOpen || openToken !== panelOpenToken) return;
        applyPanelPreferences(preferences);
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
        finishPanelDrag();
        finishPanelResize();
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
        if (event?.type === 'pointerup') void savePanelPreferences();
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
        if (event.target?.closest?.('button, select, input, textarea, a, [contenteditable="true"], [data-wlqt-resize-handle]')) return;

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
        if (event?.type === 'pointerup') void savePanelPreferences();
    }

    function movePanelResize(event) {
        if (!resizeState || event.pointerId !== resizeState.pointerId) return;

        const minWidth = Math.min(560, window.innerWidth - 24);
        const minHeight = Math.min(360, window.innerHeight - 24);
        const maxWidth = Math.max(minWidth, window.innerWidth - resizeState.left - 24);
        const maxHeight = Math.max(minHeight, window.innerHeight - resizeState.top - 24);
        const nextWidth = resizeState.startWidth + event.clientX - resizeState.startX;
        const nextHeight = resizeState.startHeight + event.clientY - resizeState.startY;

        panelEl.style.width = `${Math.min(maxWidth, Math.max(minWidth, nextWidth))}px`;
        panelEl.style.height = `${Math.min(maxHeight, Math.max(minHeight, nextHeight))}px`;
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
    font-family: "IBM Plex Sans", sans-serif;
    font-size: 14px; font-weight: 450;
}

.wlqt-panel {
    --bg: #24273a;
    --surface: #24273a;
    --footer-bg: #1e2030;
    --border: #494d64;
    --text-main: #cad3f5;
    --text-mute: #a5adcb;
    --accent: #8aadf4;
    position: fixed; left: 50%; top: 50%;
    transform: translate(-50%, -50%) scale(0.94);
    display: flex; flex-direction: column;
    width: min(760px, calc(100vw - 32px));
    min-width: min(560px, calc(100vw - 24px));
    max-width: calc(100vw - 24px);
    min-height: min(360px, calc(100vh - 24px));
    max-height: calc(100vh - 24px);
    box-sizing: border-box; padding: 18px 20px 20px;
    border: 1px solid rgba(73,77,100,0.86); border-radius: 7px;
    background: var(--footer-bg); color: var(--text-main);
    box-shadow: 0 10px 24px rgba(0,0,0,0.24);
    opacity: 0; pointer-events: auto; overflow: auto;
    transition: opacity 0.18s ease, transform 0.18s ease;
}
.wlqt-panel.is-visible {
    opacity: 1; transform: translate(-50%, -50%) scale(1);
}
.wlqt-panel.is-dragging {
    transition: none; cursor: grabbing; user-select: none;
}
.wlqt-panel.is-resizing {
    transition: none; cursor: nwse-resize; user-select: none;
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
    color: var(--text-mute); font-size: 10px;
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
    color: var(--text-mute); font-size: 14px;
    line-height: 1; opacity: 0.62; pointer-events: none;
}
.wlqt-title {
    margin: 0; color: var(--text-main);
    font-size: 16px; font-weight: 600; letter-spacing: 0.01em;
}
.wlqt-close {
    width: 26px; height: 26px; border: 1px solid transparent; border-radius: 4px;
    background: transparent; color: var(--text-mute);
    font: inherit; font-size: 17px; line-height: 1; cursor: pointer;
}
.wlqt-close:hover, .wlqt-close:focus {
    outline: none; border-color: var(--border);
    background: rgba(255,255,255,0.05); color: var(--text-main);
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
    flex: 0 0 auto; color: var(--text-mute);
    font-size: 10px; font-weight: 600;
    letter-spacing: 0.04em; text-transform: uppercase;
}
.wlqt-lang-select {
    min-width: 0; max-width: 150px; padding: 3px 2px;
    border: 0; border-radius: 3px; background: transparent;
    color: var(--text-main); font: inherit; font-size: 13px;
    font-weight: 500; cursor: pointer; color-scheme: dark;
}
.wlqt-lang-select:hover, .wlqt-lang-select:focus {
    outline: none; background: rgba(255,255,255,0.05);
}
.wlqt-lang-select option {
    background: var(--surface); color: var(--text-main);
    font-family: "IBM Plex Sans", sans-serif; font-weight: 500;
}
.wlqt-lang-select option:checked {
    background: #363a4f; color: #cad3f5;
}
.wlqt-lang-select:disabled { opacity: 0.5; cursor: wait; }

.wlqt-swap {
    justify-self: center; width: 24px; height: 24px;
    border: 1px solid rgba(73,77,100,0.82); border-radius: 4px;
    background: var(--footer-bg); color: var(--text-mute);
    font: inherit; font-size: 14px; line-height: 1; cursor: pointer;
}
.wlqt-swap:hover, .wlqt-swap:focus {
    outline: none; border-color: var(--accent);
    background: rgba(138,173,244,0.08); color: var(--text-main);
}
.wlqt-swap:disabled { opacity: 0.5; cursor: wait; }

.wlqt-workspace {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px; align-items: stretch;
    min-height: 260px; padding-top: 14px;
}
.wlqt-box {
    display: flex; flex-direction: column; min-width: 0; min-height: 240px;
    border: 1px solid rgba(73,77,100,0.76); border-radius: 6px;
    background: rgba(36,39,58,0.48); overflow: hidden;
    transition: border-color 0.18s ease;
}
.wlqt-box:focus-within { border-color: rgba(138,173,244,0.72); }
.wlqt-input, .wlqt-output {
    display: block; flex: 1; width: 100%; min-height: 0;
    box-sizing: border-box; resize: none; overflow: auto;
    padding: 16px; border: 0; outline: none;
    background: transparent; color: var(--text-main);
    font-family: "IBM Plex Sans", sans-serif;
    font-size: 15px; line-height: 1.6;
}
.wlqt-input::placeholder, .wlqt-output::placeholder {
    color: var(--text-mute); opacity: 0.68;
}
.wlqt-output {
    cursor: default; opacity: 0.74;
    transition: opacity 0.18s ease;
}
.wlqt-output.has-result { opacity: 1; }

.wlqt-box-actions {
    display: flex; align-items: center; justify-content: flex-end;
    gap: 8px; min-height: 32px; padding: 0 12px 8px;
}
.wlqt-action {
    padding: 3px 5px; border: 0; border-radius: 3px;
    background: transparent; color: var(--text-mute);
    font: inherit; font-size: 11px; cursor: pointer;
}
.wlqt-action:hover, .wlqt-action:focus {
    outline: none; background: rgba(138,173,244,0.08);
    color: var(--text-main);
}
.wlqt-action:disabled { opacity: 0.35; cursor: default; }
.wlqt-action.is-speaking { color: var(--accent); }
.wlqt-copy-feedback {
    min-width: 58px; color: var(--text-mute);
    font-size: 11px; text-align: right;
}
.wlqt-copy-feedback.is-error { color: #ed8796; }
.wlqt-status {
    min-height: 17px; padding: 6px 16px 3px;
    color: var(--text-mute); font-size: 12px;
}
.wlqt-status.is-loading {
    color: var(--accent); letter-spacing: 0.16em;
    animation: wlqt-pulse 1s ease-in-out infinite;
}
.wlqt-status.is-error { color: #ed8796; }
@keyframes wlqt-pulse { 50% { opacity: 0.38; } }

@media (max-width: 680px) {
    .wlqt-panel { width: calc(100vw - 24px); padding: 15px; }
    .wlqt-language-bar { gap: 7px; }
    .wlqt-language-side { gap: 5px; }
    .wlqt-language-kind { font-size: 9px; }
    .wlqt-lang-select { max-width: 112px; font-size: 12px; }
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
        const title = document.createElement('h2');
        title.className = 'wlqt-title';
        title.textContent = 'Quick Translate';
        const closeBtn = document.createElement('button');
        closeBtn.className = 'wlqt-close';
        closeBtn.type = 'button';
        closeBtn.textContent = '×';
        closeBtn.setAttribute('aria-label', 'Kapat');
        closeBtn.addEventListener('click', closePanel);
        header.append(title, closeBtn);
        header.addEventListener('pointerdown', startPanelDrag);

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
        const sourceLanguageKind = document.createElement('span');
        sourceLanguageKind.className = 'wlqt-language-kind';
        sourceLanguageKind.textContent = 'Source';
        sourceLanguageSide.append(sourceLanguageKind, sourceSelectEl);

        const targetLanguageSide = document.createElement('div');
        targetLanguageSide.className = 'wlqt-language-side is-target';
        const targetLanguageKind = document.createElement('span');
        targetLanguageKind.className = 'wlqt-language-kind';
        targetLanguageKind.textContent = 'Target';
        targetLanguageSide.append(targetSelectEl, targetLanguageKind);

        swapBtnEl = document.createElement('button');
        swapBtnEl.className = 'wlqt-swap';
        swapBtnEl.type = 'button';
        swapBtnEl.setAttribute('aria-label', 'Dilleri değiştir');
        swapBtnEl.textContent = '⇄';
        swapBtnEl.addEventListener('click', swapLanguages);

        const languageBar = document.createElement('div');
        languageBar.className = 'wlqt-language-bar';
        languageBar.append(sourceLanguageSide, swapBtnEl, targetLanguageSide);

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
        sourceActions.append(sourceCopyFeedbackEl, sourceSpeakBtnEl, sourceCopyBtnEl);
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

        panelEl.append(header, languageBar, workspace, resizeHandle);
        overlay.appendChild(panelEl);
        shadow.appendChild(overlay);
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
