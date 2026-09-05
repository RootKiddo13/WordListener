(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowUI) return;

    const TARGET_LANGUAGES = Object.freeze([
        ['tr', 'Türkçe'],
        ['de', 'Almanca'],
        ['fr', 'Fransızca'],
        ['es', 'İspanyolca'],
        ['it', 'İtalyanca'],
        ['pt', 'Portekizce'],
        ['nl', 'Felemenkçe'],
        ['ru', 'Rusça'],
        ['uk', 'Ukraynaca'],
        ['pl', 'Lehçe'],
        ['ar', 'Arapça'],
        ['fa', 'Farsça'],
        ['az', 'Azerbaycanca'],
        ['el', 'Yunanca'],
        ['hi', 'Hintçe'],
        ['ja', 'Japonca'],
        ['ko', 'Korece'],
        ['zh', 'Çince']
    ]);
    const TARGET_LANGUAGE_CODES = new Set(TARGET_LANGUAGES.map(([code]) => code));

    const FONT_SIZES = Object.freeze({
        xsmall: 16,
        small: 19,
        medium: 22,
        large: 27,
        xlarge: 33,
        xxlarge: 40
    });

    const DEFAULT_PREFERENCES = Object.freeze({
        fontSize: 'medium',
        opacity: 0.96,
        backgroundOpacity: 0.55,
        letterSpacing: 0,
        showTranslation: true,
        languageOrder: 'en-tr',
        targetLanguage: 'tr',
        pauseOnClick: true,
        verticalOffset: 12,
        horizontalOffset: 0,
        maxWidth: 82
    });

    function clampNumber(value, min, max, fallback) {
        const num = Number(value);
        return Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback;
    }

    function sanitizePreferences(value = {}) {
        const orders = new Set(['en-tr', 'tr-en']);

        return {
            fontSize: Object.prototype.hasOwnProperty.call(FONT_SIZES, value.fontSize)
                ? value.fontSize
                : DEFAULT_PREFERENCES.fontSize,
            opacity: clampNumber(value.opacity, 0.5, 1, DEFAULT_PREFERENCES.opacity),
            backgroundOpacity: clampNumber(
                value.backgroundOpacity, 0, 0.95, DEFAULT_PREFERENCES.backgroundOpacity
            ),
            letterSpacing: clampNumber(value.letterSpacing, -1, 8, DEFAULT_PREFERENCES.letterSpacing),
            showTranslation: value.showTranslation !== false,
            languageOrder: orders.has(value.languageOrder)
                ? value.languageOrder
                : DEFAULT_PREFERENCES.languageOrder,
            targetLanguage: TARGET_LANGUAGE_CODES.has(value.targetLanguage)
                ? value.targetLanguage
                : DEFAULT_PREFERENCES.targetLanguage,
            pauseOnClick: value.pauseOnClick !== false,
            verticalOffset: clampNumber(value.verticalOffset, 4, 55, DEFAULT_PREFERENCES.verticalOffset),
            horizontalOffset: clampNumber(
                value.horizontalOffset, -35, 35, DEFAULT_PREFERENCES.horizontalOffset
            ),
            maxWidth: clampNumber(value.maxWidth, 40, 96, DEFAULT_PREFERENCES.maxWidth)
        };
    }

    function create(options = {}) {
        const extension = options.extension;
        let player = null;
        let shadow = null;
        let controlButton = null;
        let statusDot = null;
        let subtitleRoot = null;
        let englishLine = null;
        let translationLine = null;
        let autoBadge = null;
        let stateBubble = null;
        let stateText = null;
        let stateRetryBtn = null;
        let toastEl = null;
        let toastTitle = null;
        let toastMeaning = null;
        let toastUndoBtn = null;
        let toastTimer = null;
        let toastUndoHandler = null;
        let sessionBadge = null;
        let sessionPanel = null;
        let sessionCounts = null;
        let sessionList = null;
        let sessionOpen = false;
        let sessionSummary = null;
        let sessionInboxHandler = null;
        let settingsPanel = null;
        let enabledInput = null;
        let translationInput = null;
        let pauseInput = null;
        let fontInput = null;
        let opacityInput = null;
        let backgroundInput = null;
        let letterInput = null;
        let orderInput = null;
        let languageInput = null;
        let verticalInput = null;
        let horizontalInput = null;
        let widthInput = null;
        let settingsOpen = false;
        let preferences = sanitizePreferences(options.preferences);
        let lastRenderKey = '';
        let lastControlKey = '';

        function iconUrl() {
            return extension?.runtime?.getURL
                ? extension.runtime.getURL('icons/flow-logo.png')
                : '';
        }

        function setSettingsOpen(open) {
            settingsOpen = Boolean(open);
            if (settingsPanel) settingsPanel.hidden = !settingsOpen;
            controlButton?.setAttribute('aria-expanded', String(settingsOpen));
        }

        function notifyPreferences() {
            options.onPreferencesChange?.({ ...preferences });
            applyPreferences();
        }

        function updatePreference(key, value) {
            preferences = sanitizePreferences({ ...preferences, [key]: value });
            syncInputs();
            notifyPreferences();
        }

        function syncInputs() {
            if (translationInput) translationInput.checked = preferences.showTranslation;
            if (pauseInput) pauseInput.checked = preferences.pauseOnClick;
            if (fontInput) fontInput.value = preferences.fontSize;
            if (opacityInput) opacityInput.value = String(preferences.opacity);
            if (backgroundInput) backgroundInput.value = String(preferences.backgroundOpacity);
            if (letterInput) letterInput.value = String(preferences.letterSpacing);
            if (orderInput) orderInput.value = preferences.languageOrder;
            if (languageInput) languageInput.value = preferences.targetLanguage;
            if (verticalInput) verticalInput.value = String(preferences.verticalOffset);
            if (horizontalInput) horizontalInput.value = String(preferences.horizontalOffset);
            if (widthInput) widthInput.value = String(preferences.maxWidth);
        }

        function applyPreferences() {
            if (!subtitleRoot) return;
            const fontSize = FONT_SIZES[preferences.fontSize] || FONT_SIZES.medium;
            subtitleRoot.style.setProperty('--wl-flow-font-size', `${fontSize}px`);
            subtitleRoot.style.setProperty('--wl-flow-opacity', String(preferences.opacity));
            subtitleRoot.style.setProperty('--wl-flow-bg', String(preferences.backgroundOpacity));
            subtitleRoot.style.setProperty('--wl-flow-letter-spacing', `${preferences.letterSpacing}px`);
            subtitleRoot.style.setProperty('--wl-flow-bottom', `${preferences.verticalOffset}%`);
            subtitleRoot.style.setProperty('--wl-flow-shift', `${preferences.horizontalOffset}%`);
            subtitleRoot.style.setProperty('--wl-flow-max-width', `${preferences.maxWidth}%`);
            subtitleRoot.dataset.order = preferences.languageOrder;
            translationLine.hidden = !preferences.showTranslation;
        }

        function createSetting(labelText, control) {
            const label = document.createElement('label');
            label.className = 'wl-flow-setting';
            if (control?.type === 'range') label.classList.add('wl-flow-setting--range');
            const text = document.createElement('span');
            text.textContent = labelText;
            label.append(text, control);
            return label;
        }

        function makeToggle(onChange) {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.addEventListener('change', onChange);
            return input;
        }

        function makeSelect(options, onChange) {
            const select = document.createElement('select');
            for (const [value, label] of options) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = label;
                select.appendChild(option);
            }
            select.addEventListener('change', onChange);
            return select;
        }

        function makeRange(min, max, step, onChange) {
            const input = document.createElement('input');
            input.type = 'range';
            input.min = String(min);
            input.max = String(max);
            input.step = String(step);
            input.addEventListener('input', onChange);
            return input;
        }

        function createGroup(caption, settings) {
            const group = document.createElement('div');
            group.className = 'wl-flow-settings__group';
            if (caption) {
                const captionEl = document.createElement('div');
                captionEl.className = 'wl-flow-settings__caption';
                captionEl.textContent = caption;
                group.appendChild(captionEl);
            }
            for (const setting of settings) group.appendChild(setting);
            return group;
        }

        function buildSettingsPanel() {
            settingsPanel = document.createElement('div');
            settingsPanel.className = 'wl-flow-settings';
            settingsPanel.hidden = true;
            settingsPanel.setAttribute('role', 'dialog');
            settingsPanel.setAttribute('aria-label', 'Flow ayarları');
            settingsPanel.addEventListener('click', (event) => event.stopPropagation());

            const header = document.createElement('div');
            header.className = 'wl-flow-settings__header';
            const brand = document.createElement('img');
            brand.className = 'wl-flow-settings__brand';
            brand.src = iconUrl();
            brand.alt = '';
            brand.setAttribute('aria-hidden', 'true');
            const title = document.createElement('span');
            title.className = 'wl-flow-settings__title';
            title.textContent = 'WordListener Flow';
            const closeButton = document.createElement('button');
            closeButton.type = 'button';
            closeButton.className = 'wl-flow-settings__close';
            closeButton.textContent = '×';
            closeButton.setAttribute('aria-label', 'Ayarları kapat');
            closeButton.addEventListener('click', () => setSettingsOpen(false));
            header.append(brand, title, closeButton);

            enabledInput = makeToggle(() => options.onToggle?.(enabledInput.checked));
            translationInput = makeToggle(() => updatePreference('showTranslation', translationInput.checked));
            pauseInput = makeToggle(() => updatePreference('pauseOnClick', pauseInput.checked));

            fontInput = makeSelect([
                ['xsmall', 'Çok küçük'],
                ['small', 'Küçük'],
                ['medium', 'Orta'],
                ['large', 'Büyük'],
                ['xlarge', 'Çok büyük'],
                ['xxlarge', 'Dev']
            ], () => updatePreference('fontSize', fontInput.value));

            opacityInput = makeRange(0.5, 1, 0.05, () => updatePreference('opacity', opacityInput.value));
            backgroundInput = makeRange(0, 0.95, 0.05, () => updatePreference('backgroundOpacity', backgroundInput.value));
            letterInput = makeRange(-1, 8, 0.5, () => updatePreference('letterSpacing', letterInput.value));

            orderInput = makeSelect([
                ['en-tr', 'EN üstte'],
                ['tr-en', 'Çeviri üstte']
            ], () => updatePreference('languageOrder', orderInput.value));

            languageInput = makeSelect(TARGET_LANGUAGES, () => updatePreference('targetLanguage', languageInput.value));

            verticalInput = makeRange(4, 55, 1, () => updatePreference('verticalOffset', verticalInput.value));
            horizontalInput = makeRange(-35, 35, 1, () => updatePreference('horizontalOffset', horizontalInput.value));
            widthInput = makeRange(40, 96, 1, () => updatePreference('maxWidth', widthInput.value));

            settingsPanel.append(
                header,
                createGroup('Genel', [
                    createSetting('Flow', enabledInput),
                    createSetting('Çeviri satırı', translationInput),
                    createSetting('Tıklayınca durdur', pauseInput)
                ]),
                createGroup('Dil', [
                    createSetting('Çeviri dili', languageInput),
                    createSetting('Dil sırası', orderInput)
                ]),
                createGroup('Yazı', [
                    createSetting('Yazı boyutu', fontInput),
                    createSetting('Yazı opaklığı', opacityInput),
                    createSetting('Arka plan', backgroundInput),
                    createSetting('Harf aralığı', letterInput)
                ]),
                createGroup('Konum', [
                    createSetting('Dikey', verticalInput),
                    createSetting('Yatay', horizontalInput),
                    createSetting('Genişlik', widthInput)
                ])
            );
            return settingsPanel;
        }

        function buildShadowUI() {
            if (!shadow) return;
            shadow.replaceChildren();

            const style = document.createElement('style');
            style.textContent = `
:host { all: initial; }
.wl-flow-layer {
    position: absolute;
    inset: 0;
    color: #cad3f5;
    font-family: "IBM Plex Sans", system-ui, sans-serif;
    pointer-events: none;
}
.wl-flow-subtitles {
    --wl-flow-font-size: 22px;
    --wl-flow-opacity: .96;
    --wl-flow-bg: .55;
    --wl-flow-letter-spacing: 0px;
    --wl-flow-bottom: 12%;
    --wl-flow-shift: 0%;
    --wl-flow-max-width: 82%;
    position: absolute;
    left: 50%;
    bottom: var(--wl-flow-bottom);
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    width: var(--wl-flow-max-width);
    transform: translateX(calc(-50% + var(--wl-flow-shift)));
    opacity: var(--wl-flow-opacity);
    text-align: center;
    pointer-events: none;
    transition: bottom .16s ease, opacity .16s ease, transform .16s ease, width .16s ease;
}
.wl-flow-subtitles[data-order="tr-en"] .wl-flow-en { order: 2; }
.wl-flow-subtitles[data-order="tr-en"] .wl-flow-tr { order: 1; }
.wl-flow-line {
    max-width: 100%;
    padding: 2px 8px 3px;
    border-radius: 5px;
    background: rgba(16, 17, 25, var(--wl-flow-bg));
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    text-shadow: 0 2px 5px rgba(0, 0, 0, .9);
}
.wl-flow-en {
    color: #fff;
    font-size: var(--wl-flow-font-size);
    font-weight: 650;
    line-height: 1.28;
    letter-spacing: var(--wl-flow-letter-spacing);
}
.wl-flow-tr {
    color: #d9c4ff;
    font-size: calc(var(--wl-flow-font-size) * .72);
    font-weight: 550;
    line-height: 1.25;
    letter-spacing: var(--wl-flow-letter-spacing);
}
.wl-flow-word {
    all: unset;
    border-radius: 4px;
    cursor: pointer;
    pointer-events: auto;
    transition: color .12s ease, background .12s ease, box-shadow .12s ease;
}
.wl-flow-word:hover,
.wl-flow-word:focus-visible {
    color: #f4ebff;
    background: rgba(177, 123, 255, .32);
    box-shadow: inset 0 -2px 0 #b17bff;
    outline: none;
}
.wl-flow-auto {
    order: 3;
    padding: 2px 6px;
    border: 1px solid rgba(177, 123, 255, .38);
    border-radius: 999px;
    background: rgba(30, 32, 48, .78);
    color: #c8b7df;
    font-size: 10px;
    font-weight: 600;
}
.wl-flow-state {
    position: absolute;
    right: 72px;
    bottom: 56px;
    z-index: 4;
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 245px;
    padding: 8px 10px;
    border: 1px solid #494d64;
    border-radius: 7px;
    background: rgba(30, 32, 48, .96);
    color: #cad3f5;
    font-size: 11px;
    line-height: 1.35;
    box-shadow: 0 8px 20px rgba(0, 0, 0, .24);
    pointer-events: auto;
}
.wl-flow-state[data-tone="error"] { border-color: rgba(238, 179, 85, .58); color: #f3cf8e; }
.wl-flow-state__retry {
    all: unset;
    align-self: flex-start;
    padding: 3px 8px;
    border: 1px solid rgba(177, 123, 255, .5);
    border-radius: 5px;
    color: #d9c4ff;
    cursor: pointer;
    font-size: 11px;
    font-weight: 650;
}
.wl-flow-state__retry:hover,
.wl-flow-state__retry:focus-visible {
    background: rgba(177, 123, 255, .24);
    outline: none;
}
.wl-flow-state__retry[hidden] { display: none !important; }
.wl-flow-toast {
    position: absolute;
    left: 16px;
    bottom: 58px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 300px;
    padding: 9px 12px;
    border: 1px solid #494d64;
    border-radius: 7px;
    background: rgba(30, 32, 48, .97);
    color: #cad3f5;
    font-size: 12px;
    line-height: 1.3;
    box-shadow: 0 8px 20px rgba(0, 0, 0, .28);
    pointer-events: auto;
}
.wl-flow-toast[hidden] { display: none !important; }
.wl-flow-toast__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    flex: none;
    border-radius: 50%;
    border: 1.5px solid #b17bff;
    color: #b17bff;
    font-size: 11px;
    font-weight: 700;
}
.wl-flow-toast[data-kind="error"] .wl-flow-toast__icon {
    border-color: #ed8796;
    color: #ed8796;
}
.wl-flow-toast__body {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}
.wl-flow-toast__title {
    color: #fff;
    font-weight: 650;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.wl-flow-toast__meaning {
    color: #c9b1f2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.wl-flow-toast__undo {
    all: unset;
    margin-left: 4px;
    color: #b17bff;
    cursor: pointer;
    font-size: 11px;
    font-weight: 650;
}
.wl-flow-toast__undo:hover,
.wl-flow-toast__undo:focus-visible {
    text-decoration: underline;
}
.wl-flow-toast__undo[hidden] { display: none !important; }
.wl-flow-session-badge {
    all: unset;
    position: absolute;
    right: 76px;
    bottom: 58px;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border: 1px solid rgba(177, 123, 255, .5);
    border-radius: 999px;
    background: rgba(30, 32, 48, .96);
    color: #d9c4ff;
    cursor: pointer;
    font: 600 11px/1.2 "IBM Plex Sans", system-ui, sans-serif;
    box-shadow: 0 6px 16px rgba(0, 0, 0, .26);
    pointer-events: auto;
}
.wl-flow-session-badge:hover,
.wl-flow-session-badge:focus-visible {
    background: rgba(177, 123, 255, .22);
    outline: none;
}
.wl-flow-session-badge[hidden] { display: none !important; }
.wl-flow-session {
    position: absolute;
    right: 76px;
    bottom: 96px;
    z-index: 6;
    width: 262px;
    box-sizing: border-box;
    padding: 10px 12px;
    border: 1px solid #494d64;
    border-radius: 7px;
    background: rgba(30, 32, 48, .98);
    color: #cad3f5;
    font-size: 12px;
    box-shadow: 0 10px 24px rgba(0, 0, 0, .3);
    pointer-events: auto;
}
.wl-flow-session[hidden] { display: none !important; }
.wl-flow-session__counts {
    padding: 8px 0;
    color: #fff;
    font-weight: 650;
}
.wl-flow-session__list {
    margin: 0 0 8px;
    padding: 0 0 0 16px;
    max-height: 132px;
    overflow-y: auto;
    color: #a5adcb;
    line-height: 1.5;
}
.wl-flow-session__list:empty { display: none; }
.wl-flow-session__list b { color: #d9c4ff; font-weight: 650; }
.wl-flow-session__cta {
    all: unset;
    display: block;
    box-sizing: border-box;
    width: 100%;
    padding: 6px 0;
    border-radius: 5px;
    background: rgba(177, 123, 255, .24);
    color: #ecdcff;
    cursor: pointer;
    text-align: center;
    font-weight: 650;
}
.wl-flow-session__cta:hover,
.wl-flow-session__cta:focus-visible {
    background: rgba(177, 123, 255, .38);
    outline: none;
}
.wl-flow-settings {
    position: absolute;
    right: 76px;
    bottom: 58px;
    z-index: 5;
    width: 264px;
    box-sizing: border-box;
    padding: 6px;
    border: 1px solid rgba(148, 122, 199, .28);
    border-radius: 14px;
    background:
        radial-gradient(120% 80% at 100% 0%, rgba(177, 123, 255, .12), transparent 60%),
        rgba(24, 25, 38, .97);
    color: #e6e2f2;
    box-shadow: 0 18px 44px rgba(0, 0, 0, .5), inset 0 1px 0 rgba(255, 255, 255, .05);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    pointer-events: auto;
}
.wl-flow-settings[hidden],
.wl-flow-state[hidden],
.wl-flow-subtitles[hidden],
.wl-flow-tr[hidden],
.wl-flow-auto[hidden] { display: none !important; }
.wl-flow-settings__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 8px 10px;
}
.wl-flow-settings__brand {
    width: 20px;
    height: 20px;
    flex: none;
    border-radius: 6px;
    object-fit: cover;
    box-shadow: 0 0 0 1px rgba(177, 123, 255, .4);
}
.wl-flow-settings__title {
    flex: 1;
    min-width: 0;
    color: #fff;
    font: 600 13px/1.2 "IBM Plex Sans", system-ui, sans-serif;
    letter-spacing: .2px;
}
.wl-flow-settings__close {
    all: unset;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    color: #a89fc4;
    cursor: pointer;
    font-size: 17px;
    line-height: 1;
    transition: background .12s ease, color .12s ease;
}
.wl-flow-settings__close:hover,
.wl-flow-settings__close:focus-visible {
    background: rgba(177, 123, 255, .16);
    color: #fff;
    outline: none;
}
.wl-flow-settings__group {
    padding: 4px;
    border-radius: 10px;
    background: rgba(255, 255, 255, .03);
}
.wl-flow-settings__group + .wl-flow-settings__group { margin-top: 6px; }
.wl-flow-settings__caption {
    padding: 4px 8px 2px;
    color: #8f86b0;
    font: 600 9px/1.4 "IBM Plex Sans", system-ui, sans-serif;
    letter-spacing: .8px;
    text-transform: uppercase;
}
.wl-flow-setting {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 34px;
    padding: 4px 8px;
    border-radius: 7px;
    color: #d7d1e8;
    font: 500 12px/1.3 "IBM Plex Sans", system-ui, sans-serif;
    transition: background .12s ease;
}
.wl-flow-setting:hover { background: rgba(255, 255, 255, .04); }
.wl-flow-setting > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.wl-flow-setting select {
    width: 116px;
    flex: none;
    padding: 5px 26px 5px 9px;
    border: 1px solid rgba(148, 122, 199, .3);
    border-radius: 7px;
    background:
        url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="6" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" fill="none" stroke="%23b8aede" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>') no-repeat right 9px center,
        rgba(43, 43, 64, .9);
    color: #ece8f6;
    font: 500 12px/1.2 "IBM Plex Sans", system-ui, sans-serif;
    cursor: pointer;
    appearance: none;
    -webkit-appearance: none;
    transition: border-color .12s ease, background-color .12s ease;
}
.wl-flow-setting select:hover { background-color: rgba(53, 53, 78, .95); }
.wl-flow-setting select:focus-visible {
    border-color: rgba(177, 123, 255, .7);
    outline: none;
}
.wl-flow-setting input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    position: relative;
    width: 36px;
    height: 21px;
    flex: none;
    margin: 0;
    border-radius: 999px;
    background: rgba(140, 132, 168, .35);
    cursor: pointer;
    transition: background .18s ease;
}
.wl-flow-setting input[type="checkbox"]::after {
    content: "";
    position: absolute;
    top: 2.5px;
    left: 2.5px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, .35);
    transition: transform .18s cubic-bezier(.4, 0, .2, 1);
}
.wl-flow-setting input[type="checkbox"]:checked {
    background: linear-gradient(135deg, #b17bff, #8a5cf0);
}
.wl-flow-setting input[type="checkbox"]:checked::after { transform: translateX(15px); }
.wl-flow-setting input[type="checkbox"]:focus-visible {
    outline: 2px solid rgba(177, 123, 255, .6);
    outline-offset: 2px;
}
.wl-flow-setting--range { flex-wrap: wrap; }
.wl-flow-setting input[type="range"] {
    width: 116px;
    flex: none;
    height: 4px;
    margin: 0;
    border-radius: 999px;
    background: rgba(140, 132, 168, .35);
    cursor: pointer;
    appearance: none;
    -webkit-appearance: none;
}
.wl-flow-setting input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, .4), 0 0 0 3px rgba(177, 123, 255, .5);
    cursor: pointer;
}
.wl-flow-setting input[type="range"]::-moz-range-thumb {
    width: 15px;
    height: 15px;
    border: none;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, .4), 0 0 0 3px rgba(177, 123, 255, .5);
    cursor: pointer;
}
@media (prefers-reduced-motion: reduce) {
    .wl-flow-subtitles,
    .wl-flow-word,
    .wl-flow-setting input[type="checkbox"],
    .wl-flow-setting input[type="checkbox"]::after { transition: none; }
}
`;

            const layer = document.createElement('div');
            layer.className = 'wl-flow-layer';

            subtitleRoot = document.createElement('div');
            subtitleRoot.className = 'wl-flow-subtitles';
            subtitleRoot.hidden = true;

            englishLine = document.createElement('div');
            englishLine.className = 'wl-flow-line wl-flow-en';
            englishLine.setAttribute('lang', 'en');

            translationLine = document.createElement('div');
            translationLine.className = 'wl-flow-line wl-flow-tr';
            translationLine.setAttribute('lang', 'tr');

            autoBadge = document.createElement('span');
            autoBadge.className = 'wl-flow-auto';
            autoBadge.textContent = 'Otomatik altyazı';
            autoBadge.hidden = true;

            subtitleRoot.append(englishLine, translationLine, autoBadge);

            stateBubble = document.createElement('div');
            stateBubble.className = 'wl-flow-state';
            stateBubble.setAttribute('role', 'status');
            stateBubble.setAttribute('aria-live', 'polite');
            stateBubble.hidden = true;

            stateText = document.createElement('span');
            stateRetryBtn = document.createElement('button');
            stateRetryBtn.type = 'button';
            stateRetryBtn.className = 'wl-flow-state__retry';
            stateRetryBtn.textContent = 'Tekrar dene';
            stateRetryBtn.hidden = true;
            stateRetryBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                options.onRetry?.();
            });
            stateBubble.append(stateText, stateRetryBtn);

            toastEl = document.createElement('div');
            toastEl.className = 'wl-flow-toast';
            toastEl.setAttribute('role', 'status');
            toastEl.setAttribute('aria-live', 'polite');
            toastEl.hidden = true;

            const toastIcon = document.createElement('span');
            toastIcon.className = 'wl-flow-toast__icon';
            toastIcon.textContent = '✓';
            toastIcon.setAttribute('aria-hidden', 'true');

            const toastBody = document.createElement('div');
            toastBody.className = 'wl-flow-toast__body';
            toastTitle = document.createElement('strong');
            toastTitle.className = 'wl-flow-toast__title';
            toastMeaning = document.createElement('span');
            toastMeaning.className = 'wl-flow-toast__meaning';
            toastBody.append(toastTitle, toastMeaning);

            toastUndoBtn = document.createElement('button');
            toastUndoBtn.type = 'button';
            toastUndoBtn.className = 'wl-flow-toast__undo';
            toastUndoBtn.textContent = 'Geri al';
            toastUndoBtn.hidden = true;
            toastUndoBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                const handler = toastUndoHandler;
                toastUndoHandler = null;
                toastUndoBtn.hidden = true;
                handler?.();
            });

            toastEl.append(toastIcon, toastBody, toastUndoBtn);

            sessionBadge = document.createElement('button');
            sessionBadge.type = 'button';
            sessionBadge.className = 'wl-flow-session-badge';
            sessionBadge.textContent = '✓ Oturum özeti';
            sessionBadge.setAttribute('aria-haspopup', 'dialog');
            sessionBadge.hidden = true;
            sessionBadge.addEventListener('click', (event) => {
                event.stopPropagation();
                setSessionOpen(!sessionOpen);
            });

            sessionPanel = document.createElement('div');
            sessionPanel.className = 'wl-flow-session';
            sessionPanel.hidden = true;
            sessionPanel.setAttribute('role', 'dialog');
            sessionPanel.setAttribute('aria-label', 'Watch Session özeti');
            sessionPanel.addEventListener('click', (event) => event.stopPropagation());

            const sessionHeader = document.createElement('div');
            sessionHeader.className = 'wl-flow-settings__header';
            const sessionTitle = document.createElement('strong');
            sessionTitle.textContent = 'Watch Session';
            const sessionClose = document.createElement('button');
            sessionClose.type = 'button';
            sessionClose.className = 'wl-flow-settings__close';
            sessionClose.textContent = '×';
            sessionClose.setAttribute('aria-label', 'Özeti kapat');
            sessionClose.addEventListener('click', () => setSessionOpen(false));
            sessionHeader.append(sessionTitle, sessionClose);

            sessionCounts = document.createElement('div');
            sessionCounts.className = 'wl-flow-session__counts';

            sessionList = document.createElement('ul');
            sessionList.className = 'wl-flow-session__list';

            const sessionCta = document.createElement('button');
            sessionCta.type = 'button';
            sessionCta.className = 'wl-flow-session__cta';
            sessionCta.textContent = 'Inbox’ta çalış';
            sessionCta.addEventListener('click', () => {
                setSessionOpen(false);
                sessionInboxHandler?.();
            });

            sessionPanel.append(sessionHeader, sessionCounts, sessionList, sessionCta);

            layer.append(subtitleRoot, stateBubble, toastEl, sessionBadge, sessionPanel, buildSettingsPanel());
            shadow.append(style, layer);
            applyPreferences();
            syncInputs();
        }

        function buildControlButton() {
            if (controlButton?.isConnected) return;
            const controls = player?.querySelector('.ytp-right-controls');
            if (!controls) return;

            const existing = controls.querySelector('.wl-flow-control');
            if (existing) existing.remove();

            controlButton = document.createElement('button');
            controlButton.type = 'button';
            controlButton.className = 'ytp-button wl-flow-control';
            controlButton.setAttribute('aria-label', 'WordListener Flow ayarları');
            controlButton.setAttribute('aria-haspopup', 'dialog');
            controlButton.setAttribute('aria-expanded', 'false');
            controlButton.title = 'WordListener Flow';
            controlButton.style.cssText = 'position:relative;width:40px;padding:0;display:inline-flex;align-items:center;justify-content:center;vertical-align:top;';

            const image = document.createElement('img');
            image.src = iconUrl();
            image.alt = '';
            image.setAttribute('aria-hidden', 'true');
            image.style.cssText = 'width:22px;height:22px;border-radius:50%;object-fit:cover;pointer-events:none;';

            statusDot = document.createElement('span');
            statusDot.style.cssText = 'position:absolute;right:5px;top:6px;width:6px;height:6px;border-radius:50%;display:none;box-shadow:0 0 0 2px rgba(20,20,20,.88);pointer-events:none;';
            controlButton.append(image, statusDot);
            controlButton.addEventListener('click', (event) => {
                event.stopPropagation();
                setSettingsOpen(!settingsOpen);
            });

            const autoplay = controls.querySelector('.ytp-autonav-toggle-button-container')
                || controls.querySelector('.ytp-autonav-toggle-button');
            if (autoplay?.parentElement === controls) {
                controls.insertBefore(controlButton, autoplay);
            } else {
                controls.prepend(controlButton);
            }
            lastControlKey = '';
        }

        function mount(nextPlayer, nextShadow) {
            const playerChanged = player !== nextPlayer;
            const shadowChanged = shadow !== nextShadow;
            if (!playerChanged && !shadowChanged && controlButton?.isConnected) return;

            if (playerChanged) controlButton?.remove();
            player = nextPlayer;
            shadow = nextShadow;
            buildShadowUI();
            buildControlButton();
            document.addEventListener('keydown', onKeyDown);
            document.addEventListener('click', onDocumentClick);
        }

        function unmount() {
            hideToast();
            hideSession();
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('click', onDocumentClick);
            controlButton?.remove();
            controlButton = null;
            statusDot = null;
            if (shadow) shadow.replaceChildren();
            player = null;
            shadow = null;
            subtitleRoot = null;
            englishLine = null;
            translationLine = null;
            autoBadge = null;
            stateBubble = null;
            stateText = null;
            stateRetryBtn = null;
            toastEl = null;
            toastTitle = null;
            toastMeaning = null;
            toastUndoBtn = null;
            sessionBadge = null;
            sessionPanel = null;
            sessionCounts = null;
            sessionList = null;
            settingsPanel = null;
            settingsOpen = false;
            lastRenderKey = '';
            lastControlKey = '';
        }

        function onKeyDown(event) {
            if (event.key !== 'Escape') return;
            if (settingsOpen) {
                event.stopPropagation();
                setSettingsOpen(false);
                controlButton?.focus();
            } else if (sessionOpen) {
                event.stopPropagation();
                setSessionOpen(false);
            }
        }

        function onDocumentClick() {
            if (settingsOpen) setSettingsOpen(false);
            if (sessionOpen) setSessionOpen(false);
        }

        function setSessionOpen(open) {
            sessionOpen = Boolean(open) && Boolean(sessionSummary);
            if (!sessionPanel) return;
            sessionPanel.hidden = !sessionOpen;
            sessionBadge?.setAttribute('aria-expanded', String(sessionOpen));
            if (!sessionOpen || !sessionSummary) return;

            const savedCount = sessionSummary.saved.length;
            sessionCounts.textContent =
                `${sessionSummary.wordsSeen} kelime gördün · ${savedCount} kelime kaydettin`;

            sessionList.replaceChildren();
            for (const entry of sessionSummary.saved.slice(0, 20)) {
                const item = document.createElement('li');
                const wordEl = document.createElement('b');
                wordEl.textContent = entry.word;
                item.appendChild(wordEl);
                if (entry.meaning) {
                    item.appendChild(document.createTextNode(` — ${entry.meaning}`));
                }
                sessionList.appendChild(item);
            }
        }

        function showSessionBadge(summary, handlers = {}) {
            if (!sessionBadge || !summary) return;
            sessionSummary = summary;
            sessionInboxHandler = handlers.onOpenInbox || null;
            sessionBadge.hidden = false;
        }

        function hideSession() {
            sessionSummary = null;
            sessionInboxHandler = null;
            sessionOpen = false;
            if (sessionBadge) sessionBadge.hidden = true;
            if (sessionPanel) sessionPanel.hidden = true;
        }

        function hideToast() {
            if (toastTimer) {
                root.clearTimeout(toastTimer);
                toastTimer = null;
            }
            toastUndoHandler = null;
            if (toastEl) toastEl.hidden = true;
        }

        function showToast({ kind = 'info', title = '', meaning = '', onUndo = null, duration } = {}) {
            if (!toastEl) return;
            if (toastTimer) root.clearTimeout(toastTimer);

            toastEl.dataset.kind = kind;
            toastEl.querySelector('.wl-flow-toast__icon').textContent = kind === 'error' ? '!' : '✓';
            toastTitle.textContent = title;
            toastMeaning.textContent = meaning;
            toastMeaning.hidden = !meaning;
            toastUndoHandler = typeof onUndo === 'function' ? onUndo : null;
            toastUndoBtn.hidden = !toastUndoHandler;
            toastEl.hidden = false;

            toastTimer = root.setTimeout(hideToast, Number(duration) || (toastUndoHandler ? 5000 : 3000));
        }

        function updateControl(state = {}) {
            buildControlButton();
            if (!controlButton) return;

            const controlKey = [state.enabled, state.phase, state.label].join('|');
            if (controlKey === lastControlKey) return;
            lastControlKey = controlKey;

            enabledInput && (enabledInput.checked = Boolean(state.enabled));
            controlButton.style.opacity = state.enabled ? '1' : '.58';
            controlButton.setAttribute('aria-pressed', String(Boolean(state.enabled)));
            controlButton.title = state.enabled
                ? `WordListener Flow${state.label ? ` · ${state.label}` : ''}`
                : 'WordListener Flow kapalı';

            const colors = {
                loading: '#b17bff',
                unavailable: '#eeb355',
                error: '#ed8796'
            };
            const color = colors[state.phase];
            statusDot.style.display = color ? 'block' : 'none';
            statusDot.style.background = color || 'transparent';
        }

        function renderEnglish(cue) {
            englishLine.replaceChildren();
            for (const token of cue.tokens || [{ type: 'text', text: cue.text }]) {
                if (token.type !== 'word' || !token.clickable) {
                    englishLine.append(document.createTextNode(token.text));
                    continue;
                }

                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'wl-flow-word';
                button.textContent = token.text;
                button.setAttribute('aria-label', `${token.text} kelimesini kaydet`);
                button.addEventListener('click', (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    options.onWordClick?.({
                        word: token.word || token.text,
                        displayWord: token.text,
                        cue
                    });
                });
                englishLine.appendChild(button);
            }
        }

        function render(state = {}) {
            if (!subtitleRoot || !englishLine || !translationLine) return;
            updateControl(state);

            const cue = state.cue;
            const translationState = state.translation;
            const translationStatus = translationState?.status || 'loading';
            const renderKey = [
                state.enabled,
                state.phase,
                cue?.id || '',
                translationStatus,
                translationState?.translation || '',
                state.isAutoGenerated,
                preferences.showTranslation,
                preferences.languageOrder,
                preferences.fontSize,
                preferences.opacity,
                preferences.position
            ].join('|');
            if (renderKey === lastRenderKey) return;
            lastRenderKey = renderKey;

            stateBubble.hidden = true;
            subtitleRoot.hidden = !state.enabled || !cue;
            if (!state.enabled) return;

            if (state.phase === 'unavailable' || state.phase === 'error') {
                subtitleRoot.hidden = true;
                stateBubble.hidden = false;
                stateBubble.dataset.tone = 'error';
                stateText.textContent = state.phase === 'unavailable'
                    ? 'İngilizce altyazı bulunamadı. Flow bu videoda kullanılamıyor.'
                    : 'Altyazı yüklenemedi. Video normal şekilde devam ediyor.';
                stateRetryBtn.hidden = !options.onRetry;
                return;
            }

            if (!cue) return;
            renderEnglish(cue);
            autoBadge.hidden = !state.isAutoGenerated;

            if (!preferences.showTranslation) {
                translationLine.hidden = true;
            } else {
                translationLine.hidden = false;
                if (translationStatus === 'ready') {
                    translationLine.textContent = translationState.translation;
                } else if (translationStatus === 'error') {
                    translationLine.textContent = 'Çeviri kullanılamıyor';
                } else {
                    translationLine.textContent = 'Çevriliyor…';
                }
            }
            applyPreferences();
        }

        function setPreferences(nextPreferences) {
            preferences = sanitizePreferences(nextPreferences);
            syncInputs();
            applyPreferences();
            lastRenderKey = '';
        }

        return Object.freeze({
            hideSession,
            hideToast,
            mount,
            render,
            setPreferences,
            setSessionOpen,
            setSettingsOpen,
            showSessionBadge,
            showToast,
            unmount,
            updateControl
        });
    }

    root.WL.FlowUI = Object.freeze({
        DEFAULT_PREFERENCES,
        create,
        sanitizePreferences
    });
})(typeof globalThis !== 'undefined' ? globalThis : window);
