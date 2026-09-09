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
        centerText: true,
        overlayEnabled: true,
        showSource: true,
        showTranslation: true,
        languageOrder: 'en-tr',
        targetLanguage: 'tr',
        pauseOnClick: true,
        hideUnavailableNotice: false,
        keepInPopup: true,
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
        const showTranslation = value.showTranslation !== false;
        const showSource = value.showSource !== false || !showTranslation;

        return {
            fontSize: Object.prototype.hasOwnProperty.call(FONT_SIZES, value.fontSize)
                ? value.fontSize
                : DEFAULT_PREFERENCES.fontSize,
            opacity: clampNumber(value.opacity, 0.5, 1, DEFAULT_PREFERENCES.opacity),
            backgroundOpacity: clampNumber(
                value.backgroundOpacity, 0, 0.95, DEFAULT_PREFERENCES.backgroundOpacity
            ),
            letterSpacing: clampNumber(value.letterSpacing, -1, 8, DEFAULT_PREFERENCES.letterSpacing),
            centerText: value.centerText !== false,
            overlayEnabled: value.overlayEnabled !== false,
            showSource,
            showTranslation,
            languageOrder: orders.has(value.languageOrder)
                ? value.languageOrder
                : DEFAULT_PREFERENCES.languageOrder,
            targetLanguage: TARGET_LANGUAGE_CODES.has(value.targetLanguage)
                ? value.targetLanguage
                : DEFAULT_PREFERENCES.targetLanguage,
            pauseOnClick: value.pauseOnClick !== false,
            hideUnavailableNotice: value.hideUnavailableNotice === true,
            keepInPopup: value.keepInPopup !== false,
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
        let stateDismissed = false;
        let lastStatePhase = '';
        let toastEl = null;
        let toastTitle = null;
        let toastMeaning = null;
        let toastUndoBtn = null;
        let toastTimer = null;
        let toastUndoHandler = null;
        let wordCard = null;
        let wordCardWord = null;
        let wordCardMeaning = null;
        let wordCardSave = null;
        let wordCardAnchor = null;
        let wordCardDetail = null;
        let wordCardHideTimer = null;
        let wordCardRequestId = 0;
        const savedWordTimers = new Map();
        let sessionBadge = null;
        let sessionPanel = null;
        let sessionCounts = null;
        let sessionList = null;
        let sessionOpen = false;
        let sessionSummary = null;
        let sessionInboxHandler = null;
        let settingsPanel = null;
        let enabledInput = null;
        let hideUnavailableInput = null;
        let keepInPopupInput = null;
        let translationInput = null;
        let sourceInput = null;
        let pauseInput = null;
        let fontInput = null;
        let opacityInput = null;
        let backgroundInput = null;
        let letterInput = null;
        let centerInput = null;
        let orderInput = null;
        let languageInput = null;
        let verticalInput = null;
        let horizontalInput = null;
        let widthInput = null;
        let settingsOpen = false;
        let settingsTab = 'genel';
        let settingsResizeObserver = null;
        let settingsPanelAnim = 0;
        let controlRetryTimer = null;
        let preferences = sanitizePreferences(options.preferences);
        let lastRenderKey = '';
        let lastControlKey = '';

        function iconUrl() {
            return extension?.runtime?.getURL
                ? extension.runtime.getURL('icons/flow-logo.png')
                : '';
        }

        function assetUrl(name) {
            return extension?.runtime?.getURL
                ? extension.runtime.getURL(`icons/${name}`)
                : '';
        }

        function setSettingsOpen(open) {
            settingsOpen = Boolean(open);
            if (settingsPanel) settingsPanel.hidden = !settingsOpen;
            controlButton?.setAttribute('aria-expanded', String(settingsOpen));
            if (open) {
                root.requestAnimationFrame(() => {
                    layoutSettingsChrome(true);
                    settingsPanel
                        ?.querySelector(`.wl-flow-settings__group[data-tab="${settingsTab}"]`)
                        ?.classList.add('is-revealed');
                });
            }
        }

        function notifyPreferences() {
            options.onPreferencesChange?.({ ...preferences });
            applyPreferences();
        }

        function updatePreference(key, value) {
            preferences = sanitizePreferences({ ...preferences, [key]: value });
            if (key === 'hideUnavailableNotice' && value === false) {
                stateDismissed = false;
                lastRenderKey = '';
            }
            syncInputs();
            notifyPreferences();
        }

        function syncInputs() {
            if (hideUnavailableInput) hideUnavailableInput.checked = !preferences.hideUnavailableNotice;
            if (keepInPopupInput) keepInPopupInput.checked = preferences.keepInPopup;
            if (translationInput) translationInput.checked = preferences.showTranslation;
            if (sourceInput) sourceInput.checked = preferences.showSource;
            if (pauseInput) pauseInput.checked = preferences.pauseOnClick;
            if (fontInput) fontInput.value = preferences.fontSize;
            if (opacityInput) opacityInput.value = String(preferences.opacity);
            if (backgroundInput) backgroundInput.value = String(preferences.backgroundOpacity);
            if (letterInput) letterInput.value = String(preferences.letterSpacing);
            if (centerInput) centerInput.checked = preferences.centerText;
            if (enabledInput) enabledInput.checked = preferences.overlayEnabled;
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
            subtitleRoot.style.setProperty(
                '--wl-flow-shift',
                `${preferences.centerText ? 0 : preferences.horizontalOffset}%`
            );
            subtitleRoot.style.setProperty('--wl-flow-max-width', `${preferences.maxWidth}%`);
            subtitleRoot.dataset.order = preferences.languageOrder;
            subtitleRoot.dataset.center = preferences.centerText ? '1' : '0';
            if (englishLine) englishLine.hidden = !preferences.showSource;
            translationLine.hidden = !preferences.showTranslation;
            if (horizontalInput) {
                horizontalInput.disabled = preferences.centerText;
                horizontalInput.closest('.wl-flow-setting')?.classList.toggle(
                    'wl-flow-setting--disabled',
                    preferences.centerText
                );
            }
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

        function createGroup(tabId, settings) {
            const group = document.createElement('div');
            group.className = 'wl-flow-settings__group';
            group.dataset.tab = tabId;
            group.setAttribute('role', 'tabpanel');
            group.setAttribute('aria-labelledby', `wl-flow-tab-${tabId}`);
            for (const setting of settings) group.appendChild(setting);
            return group;
        }

        function createTabBar() {
            const tabs = [
                ['genel', 'Genel'],
                ['dil', 'Dil'],
                ['yazi', 'Yazı'],
                ['konum', 'Konum']
            ];
            const bar = document.createElement('div');
            bar.className = 'wl-flow-settings__tabs';
            bar.setAttribute('role', 'tablist');
            bar.setAttribute('aria-label', 'Ayar grupları');

            const thumb = document.createElement('span');
            thumb.className = 'wl-flow-settings__thumb';
            thumb.setAttribute('aria-hidden', 'true');
            bar.appendChild(thumb);

            for (const [id, label] of tabs) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'wl-flow-settings__tab';
                button.dataset.tab = id;
                button.setAttribute('role', 'tab');
                button.id = `wl-flow-tab-${id}`;
                const text = document.createElement('span');
                text.className = 'wl-flow-settings__tab-label';
                text.textContent = label;
                button.appendChild(text);
                button.addEventListener('click', (event) => {
                    event.stopPropagation();
                    setSettingsTab(id);
                });
                bar.appendChild(button);
            }
            return bar;
        }

        function reducedMotion() {
            return Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
        }

        function settingsTabIndex(id) {
            const order = ['genel', 'dil', 'yazi', 'konum'];
            const index = order.indexOf(id);
            return index < 0 ? 0 : index;
        }

        function syncTabThumb(instant) {
            const bar = settingsPanel?.querySelector('.wl-flow-settings__tabs');
            const thumb = bar?.querySelector('.wl-flow-settings__thumb');
            const active = bar?.querySelector(`[role="tab"][data-tab="${settingsTab}"]`);
            const label = active?.querySelector('.wl-flow-settings__tab-label') || active;
            if (!bar || !thumb || !label) return;
            const barRect = bar.getBoundingClientRect();
            const labelRect = label.getBoundingClientRect();
            if (barRect.width < 8) return;
            const padX = 8;
            const x = Math.max(2, labelRect.left - barRect.left - padX);
            const width = Math.min(barRect.width - x - 2, labelRect.width + padX * 2);
            const snap = instant || reducedMotion();
            if (snap) thumb.style.transition = 'none';
            thumb.style.width = `${width}px`;
            thumb.style.transform = `translateX(${x}px)`;
            if (snap) {
                void thumb.offsetWidth;
                thumb.style.transition = '';
            }
        }

        function layoutSettingsPanels(fromId, toId, instant) {
            const viewport = settingsPanel?.querySelector('.wl-flow-settings__panels');
            const groups = [...(settingsPanel?.querySelectorAll('.wl-flow-settings__group') || [])];
            const next = groups.find((group) => group.dataset.tab === toId);
            if (!viewport || !next) return;

            const skip = instant || reducedMotion() || fromId === toId;
            settingsPanelAnim += 1;
            const token = settingsPanelAnim;

            const clearInline = (group) => {
                group.style.position = '';
                group.style.left = '';
                group.style.right = '';
                group.style.top = '';
                group.style.transform = '';
                group.style.opacity = '';
                group.classList.remove('is-exit', 'is-enter');
            };

            if (skip) {
                for (const group of groups) {
                    const on = group.dataset.tab === toId;
                    clearInline(group);
                    group.hidden = !on;
                    group.classList.toggle('is-active', on);
                    group.classList.remove('is-revealed');
                }
                viewport.style.transition = 'none';
                viewport.style.height = `${next.scrollHeight}px`;
                void viewport.offsetHeight;
                viewport.style.transition = '';
                return;
            }

            const prev = groups.find((group) => group.dataset.tab === fromId);
            const dir = settingsTabIndex(toId) >= settingsTabIndex(fromId) ? 1 : -1;

            next.hidden = false;
            next.classList.add('is-active', 'is-enter');
            next.classList.remove('is-revealed');
            next.style.transform = `translateX(${dir * 16}px)`;
            next.style.opacity = '0';
            void next.offsetHeight;

            if (prev && prev !== next) {
                prev.classList.remove('is-active', 'is-revealed');
                prev.classList.add('is-exit');
                prev.style.position = 'absolute';
                prev.style.left = '0';
                prev.style.right = '0';
                prev.style.top = '0';
            }

            viewport.style.height = `${next.scrollHeight}px`;

            root.requestAnimationFrame(() => {
                root.requestAnimationFrame(() => {
                    if (token !== settingsPanelAnim) return;
                    next.classList.add('is-revealed');
                    next.style.transform = 'translateX(0)';
                    next.style.opacity = '1';
                    if (prev && prev !== next) {
                        prev.style.transform = `translateX(${dir * -12}px)`;
                        prev.style.opacity = '0';
                    }
                });
            });

            root.setTimeout(() => {
                if (token !== settingsPanelAnim) return;
                for (const group of groups) {
                    const on = group.dataset.tab === toId;
                    clearInline(group);
                    group.hidden = !on;
                    group.classList.toggle('is-active', on);
                    group.classList.toggle('is-revealed', on);
                }
                viewport.style.height = `${next.scrollHeight}px`;
            }, 430);
        }

        function layoutSettingsChrome(instant) {
            syncTabThumb(instant);
            const active = settingsPanel?.querySelector(`.wl-flow-settings__group[data-tab="${settingsTab}"]`);
            const viewport = settingsPanel?.querySelector('.wl-flow-settings__panels');
            if (!viewport || !active) return;
            if (instant) {
                viewport.style.transition = 'none';
                viewport.style.height = `${active.scrollHeight}px`;
                void viewport.offsetHeight;
                viewport.style.transition = '';
            }
        }

        function setSettingsTab(id, instant = false) {
            const previous = settingsTab;
            settingsTab = id;
            if (!settingsPanel) return;
            const tabs = settingsPanel.querySelectorAll('[role="tab"]');
            for (const tab of tabs) {
                const selected = tab.dataset.tab === id;
                tab.setAttribute('aria-selected', String(selected));
                tab.tabIndex = selected ? 0 : -1;
            }
            const snap = instant || previous === id;
            syncTabThumb(snap);
            layoutSettingsPanels(previous, id, snap);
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

            enabledInput = makeToggle(() => updatePreference('overlayEnabled', enabledInput.checked));
            hideUnavailableInput = makeToggle(() => {
                updatePreference('hideUnavailableNotice', !hideUnavailableInput.checked);
            });
            keepInPopupInput = makeToggle(() => updatePreference('keepInPopup', keepInPopupInput.checked));
            sourceInput = makeToggle(() => updatePreference('showSource', sourceInput.checked));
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
            centerInput = makeToggle(() => {
                const centered = centerInput.checked;
                preferences = sanitizePreferences({
                    ...preferences,
                    centerText: centered,
                    horizontalOffset: centered ? 0 : preferences.horizontalOffset
                });
                syncInputs();
                notifyPreferences();
            });

            orderInput = makeSelect([
                ['en-tr', 'EN üstte'],
                ['tr-en', 'Çeviri üstte']
            ], () => updatePreference('languageOrder', orderInput.value));

            languageInput = makeSelect(TARGET_LANGUAGES, () => updatePreference('targetLanguage', languageInput.value));

            verticalInput = makeRange(4, 55, 1, () => updatePreference('verticalOffset', verticalInput.value));
            horizontalInput = makeRange(-35, 35, 1, () => updatePreference('horizontalOffset', horizontalInput.value));
            widthInput = makeRange(40, 96, 1, () => updatePreference('maxWidth', widthInput.value));

            const panels = document.createElement('div');
            panels.className = 'wl-flow-settings__panels';
            panels.append(
                createGroup('genel', [
                    createSetting('Flow', enabledInput),
                    createSetting('Extension’da tut', keepInPopupInput),
                    createSetting('Kaynak satırı', sourceInput),
                    createSetting('Çeviri satırı', translationInput),
                    createSetting('Tıklayınca durdur', pauseInput),
                    createSetting('Altyazı bulunamadı uyarısı', hideUnavailableInput)
                ]),
                createGroup('dil', [
                    createSetting('Çeviri dili', languageInput),
                    createSetting('Dil sırası', orderInput)
                ]),
                createGroup('yazi', [
                    createSetting('Yazı boyutu', fontInput),
                    createSetting('Yazı opaklığı', opacityInput),
                    createSetting('Arka plan', backgroundInput),
                    createSetting('Harf aralığı', letterInput),
                    createSetting('Yazıyı ortala', centerInput)
                ]),
                createGroup('konum', [
                    createSetting('Dikey', verticalInput),
                    createSetting('Yatay', horizontalInput),
                    createSetting('Genişlik', widthInput)
                ])
            );

            settingsPanel.append(header, createTabBar(), panels);
            setSettingsTab(settingsTab, true);
            settingsResizeObserver?.disconnect();
            settingsResizeObserver = null;
            if (typeof root.ResizeObserver === 'function') {
                settingsResizeObserver = new root.ResizeObserver(() => {
                    if (!settingsOpen) return;
                    syncTabThumb(true);
                });
                const tabBar = settingsPanel.querySelector('.wl-flow-settings__tabs');
                if (tabBar) settingsResizeObserver.observe(tabBar);
            }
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
    left: calc(50% + var(--wl-flow-shift));
    bottom: var(--wl-flow-bottom);
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    box-sizing: border-box;
    width: max-content;
    max-width: var(--wl-flow-max-width);
    transform: translateX(-50%);
    opacity: var(--wl-flow-opacity);
    text-align: center;
    pointer-events: none;
    transition: bottom .16s ease, opacity .16s ease, transform .16s ease, max-width .16s ease;
}
.wl-flow-subtitles[data-order="tr-en"] .wl-flow-en { order: 2; }
.wl-flow-subtitles[data-order="tr-en"] .wl-flow-tr { order: 1; }
.wl-flow-line {
    box-sizing: border-box;
    width: max-content;
    max-width: 100%;
    min-width: 0;
    padding: 2px 8px 3px;
    border-radius: 5px;
    background: rgba(16, 17, 25, var(--wl-flow-bg));
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    text-align: center;
    overflow-wrap: break-word;
    text-shadow: 0 2px 5px rgba(0, 0, 0, .9);
}
.wl-flow-subtitles[data-center="0"] {
    text-align: start;
    align-items: flex-start;
}
.wl-flow-subtitles[data-center="0"] .wl-flow-line {
    text-align: start;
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
    display: inline;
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
.wl-flow-word--saved {
    color: #f5bde6 !important;
    background: rgba(245, 189, 230, .24);
    box-shadow:
        inset 0 -2px 0 #f5bde6,
        0 0 12px rgba(245, 189, 230, .42);
}
.wl-flow-word-card {
    position: absolute;
    z-index: 8;
    width: 224px;
    box-sizing: border-box;
    padding: 8px;
    border: 1px solid rgba(177, 123, 255, .58);
    border-radius: 11px;
    background:
        linear-gradient(145deg, rgba(42, 27, 70, .98), rgba(20, 18, 34, .98));
    color: #f3efff;
    box-shadow:
        0 16px 34px rgba(0, 0, 0, .48),
        0 0 0 1px rgba(255, 255, 255, .06) inset,
        0 0 24px rgba(132, 82, 222, .22);
    pointer-events: auto;
    animation: wl-flow-word-card-in .18s cubic-bezier(.22, 1, .36, 1) both;
}
.wl-flow-word-card[hidden] { display: none !important; }
.wl-flow-word-card::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -6px;
    width: 10px;
    height: 10px;
    border-right: 1px solid rgba(177, 123, 255, .58);
    border-bottom: 1px solid rgba(177, 123, 255, .58);
    background: #25183e;
    transform: translateX(-50%) rotate(45deg);
}
.wl-flow-word-card__header {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 5px;
}
.wl-flow-word-card__brand {
    display: flex;
    align-items: center;
    gap: 6px;
    justify-content: flex-start;
    flex: 1;
    color: #bda6e9;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: .18em;
}
.wl-flow-word-card__close {
    all: unset;
    width: 22px;
    height: 22px;
    border-radius: 5px;
    color: #9993af;
    cursor: pointer;
    font: 20px/20px system-ui, sans-serif;
    text-align: center;
}
.wl-flow-word-card__close:hover,
.wl-flow-word-card__close:focus-visible {
    background: rgba(255, 255, 255, .08);
    color: #fff;
    outline: none;
}
.wl-flow-word-card__word {
    position: relative;
    z-index: 1;
    display: block;
    color: #fff;
    font-size: 16px;
    letter-spacing: .01em;
    text-align: center;
}
.wl-flow-word-card__meaning {
    position: relative;
    z-index: 1;
    display: block;
    min-height: 16px;
    margin-top: 2px;
    color: #d9c4ff;
    font-size: 12px;
    line-height: 1.35;
    text-align: center;
}
.wl-flow-word-card__meaning[data-state="loading"] {
    color: #a7a0bb;
}
.wl-flow-word-card__meaning[data-state="empty"] {
    color: #c7a9b8;
}
.wl-flow-word-card__save {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    flex: 1;
    width: auto;
    margin-top: 7px;
    padding: 6px 10px;
    border: 1px solid rgba(177, 123, 255, .52);
    border-radius: 7px;
    background: rgba(177, 123, 255, .18);
    color: #f0e7ff;
    cursor: pointer;
    font: 650 12px/1.2 system-ui, sans-serif;
    transition: background .16s ease, border-color .16s ease, transform .16s ease;
}
.wl-flow-word-card__actions {
    position: relative;
    z-index: 1;
    display: flex;
    gap: 8px;
}
.wl-flow-word-card__save img,
.wl-flow-word-card__speak img {
    width: 14px;
    height: 14px;
    object-fit: contain;
    filter: brightness(0) invert(1);
}
.wl-flow-word-card__speak {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 1 1 0;
    width: auto;
    margin-top: 7px;
    padding: 6px 10px;
    border: 1px solid rgba(255, 255, 255, .18);
    border-radius: 7px;
    background: rgba(255, 255, 255, .08);
    cursor: pointer;
    transition: background .16s ease, border-color .16s ease, transform .16s ease;
}
.wl-flow-word-card__save:hover,
.wl-flow-word-card__save:focus-visible,
.wl-flow-word-card__speak:hover,
.wl-flow-word-card__speak:focus-visible {
    border-color: rgba(222, 198, 255, .9);
    background: rgba(177, 123, 255, .38);
    outline: none;
    transform: translateY(-1px);
}
@keyframes wl-flow-word-card-in {
    from { opacity: 0; transform: translateY(5px) scale(.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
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
.wl-flow-state__header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
}
.wl-flow-state__header > span {
    flex: 1;
    min-width: 0;
}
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
.wl-flow-state__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
}
.wl-flow-state__dismiss {
    all: unset;
    color: #a89fc4;
    cursor: pointer;
    font-size: 10px;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
}
.wl-flow-state__dismiss:hover,
.wl-flow-state__dismiss:focus-visible {
    color: #e8ddff;
    outline: none;
}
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
    display: flex;
    flex-direction: column;
    width: 264px;
    max-height: min(420px, calc(100% - 72px));
    box-sizing: border-box;
    padding: 6px;
    overflow: hidden;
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
.wl-flow-settings__group[hidden],
.wl-flow-state[hidden],
.wl-flow-subtitles[hidden],
.wl-flow-en[hidden],
.wl-flow-tr[hidden],
.wl-flow-auto[hidden] { display: none !important; }
.wl-flow-settings__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px 6px;
}
.wl-flow-settings__tabs {
    position: relative;
    display: flex;
    gap: 2px;
    margin: 0 2px 6px;
    padding: 2px;
    isolation: isolate;
    border-radius: 8px;
    background: rgba(255, 255, 255, .04);
}
.wl-flow-settings__thumb {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: 0;
    z-index: 0;
    width: 48px;
    border-radius: 6px;
    background:
        linear-gradient(180deg, rgba(201, 168, 255, .32), rgba(177, 123, 255, .16));
    box-shadow:
        inset 0 -2px 0 #b17bff,
        0 0 14px rgba(177, 123, 255, .22);
    transform: translateX(2px);
    transition:
        transform .44s cubic-bezier(.22, 1, .36, 1),
        width .44s cubic-bezier(.22, 1, .36, 1);
    pointer-events: none;
}
.wl-flow-settings__tab {
    all: unset;
    position: relative;
    z-index: 1;
    flex: 1;
    box-sizing: border-box;
    padding: 6px 2px;
    border-radius: 6px;
    color: #a89fc4;
    cursor: pointer;
    font: 600 11px/1.2 "IBM Plex Sans", system-ui, sans-serif;
    text-align: center;
    transition: color .28s ease;
}
.wl-flow-settings__tab-label {
    display: inline-block;
}
.wl-flow-settings__tab:hover {
    color: #ece8f6;
}
.wl-flow-settings__tab[aria-selected="true"] {
    color: #fff;
}
.wl-flow-settings__tab:focus-visible {
    outline: 2px solid rgba(177, 123, 255, .6);
    outline-offset: 1px;
}
.wl-flow-settings__panels {
    position: relative;
    overflow: hidden;
    transition: height .42s cubic-bezier(.22, 1, .36, 1);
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
    min-height: 0;
    padding: 4px;
    overflow-y: auto;
    border-radius: 10px;
    background: rgba(255, 255, 255, .03);
    transition: opacity .34s ease, transform .42s cubic-bezier(.22, 1, .36, 1);
}
.wl-flow-settings__group.is-revealed .wl-flow-setting {
    animation: wl-flow-row-in .4s cubic-bezier(.22, 1, .36, 1) both;
}
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(1) { animation-delay: .02s; }
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(2) { animation-delay: .05s; }
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(3) { animation-delay: .08s; }
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(4) { animation-delay: .11s; }
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(5) { animation-delay: .14s; }
.wl-flow-settings__group.is-revealed .wl-flow-setting:nth-child(6) { animation-delay: .17s; }
@keyframes wl-flow-row-in {
    from { opacity: 0; transform: translateY(7px); }
    to { opacity: 1; transform: none; }
}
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
.wl-flow-setting--disabled {
    opacity: .42;
    pointer-events: none;
}
.wl-flow-setting input[type="range"]:disabled {
    cursor: default;
}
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
    .wl-flow-word-card,
    .wl-flow-setting input[type="checkbox"],
    .wl-flow-setting input[type="checkbox"]::after,
    .wl-flow-settings__thumb,
    .wl-flow-settings__tab,
    .wl-flow-settings__panels,
    .wl-flow-settings__group { transition: none; }
    .wl-flow-word-card { animation: none; }
    .wl-flow-settings__group.is-revealed .wl-flow-setting { animation: none; }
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
            const stateHeader = document.createElement('div');
            stateHeader.className = 'wl-flow-state__header';
            const stateCloseBtn = document.createElement('button');
            stateCloseBtn.type = 'button';
            stateCloseBtn.className = 'wl-flow-settings__close';
            stateCloseBtn.textContent = '×';
            stateCloseBtn.setAttribute('aria-label', 'Bildirimi kapat');
            stateCloseBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                stateDismissed = true;
                stateBubble.hidden = true;
            });
            stateHeader.append(stateText, stateCloseBtn);

            stateRetryBtn = document.createElement('button');
            stateRetryBtn.type = 'button';
            stateRetryBtn.className = 'wl-flow-state__retry';
            stateRetryBtn.textContent = 'Tekrar dene';
            stateRetryBtn.hidden = true;
            stateRetryBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                stateDismissed = false;
                options.onRetry?.();
            });

            const stateActions = document.createElement('div');
            stateActions.className = 'wl-flow-state__actions';

            const stateDismissForeverBtn = document.createElement('button');
            stateDismissForeverBtn.type = 'button';
            stateDismissForeverBtn.className = 'wl-flow-state__dismiss';
            stateDismissForeverBtn.textContent = 'Bir daha gösterme';
            stateDismissForeverBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                stateDismissed = true;
                stateBubble.hidden = true;
                updatePreference('hideUnavailableNotice', true);
            });

            stateActions.append(stateRetryBtn, stateDismissForeverBtn);
            stateBubble.append(stateHeader, stateActions);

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

            wordCard = document.createElement('aside');
            wordCard.className = 'wl-flow-word-card';
            wordCard.hidden = true;
            wordCard.setAttribute('role', 'dialog');
            wordCard.setAttribute('aria-label', 'Kelime anlamı');

            const wordCardHeader = document.createElement('div');
            wordCardHeader.className = 'wl-flow-word-card__header';

            const wordCardBrand = document.createElement('div');
            wordCardBrand.className = 'wl-flow-word-card__brand';
            const wordCardLabel = document.createElement('span');
            wordCardLabel.textContent = 'FLOW';
            wordCardBrand.append(wordCardLabel);

            const wordCardClose = document.createElement('button');
            wordCardClose.type = 'button';
            wordCardClose.className = 'wl-flow-word-card__close';
            wordCardClose.textContent = '×';
            wordCardClose.setAttribute('aria-label', 'Kelime kartını kapat');
            wordCardClose.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                hideWordCard();
            });
            wordCardHeader.append(wordCardBrand, wordCardClose);

            wordCardWord = document.createElement('strong');
            wordCardWord.className = 'wl-flow-word-card__word';
            wordCardMeaning = document.createElement('span');
            wordCardMeaning.className = 'wl-flow-word-card__meaning';

            wordCardSave = document.createElement('button');
            wordCardSave.type = 'button';
            wordCardSave.className = 'wl-flow-word-card__save';
            const wordCardSaveIcon = document.createElement('img');
            wordCardSaveIcon.src = assetUrl('add.png');
            wordCardSaveIcon.alt = '';
            wordCardSaveIcon.setAttribute('aria-hidden', 'true');
            wordCardSave.title = 'Kelimeyi kaydet';
            wordCardSave.setAttribute('aria-label', 'Kelimeyi kaydet');
            wordCardSave.append(wordCardSaveIcon);
            wordCardSave.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                const detail = wordCardDetail;
                hideWordCard();
                if (detail) options.onWordClick?.(detail);
            });

            const wordCardSpeak = document.createElement('button');
            wordCardSpeak.type = 'button';
            wordCardSpeak.className = 'wl-flow-word-card__speak';
            wordCardSpeak.title = 'Kelimeyi dinle';
            wordCardSpeak.setAttribute('aria-label', 'Kelimeyi dinle');
            const wordCardSpeakIcon = document.createElement('img');
            wordCardSpeakIcon.src = assetUrl('volume-up-white.png');
            wordCardSpeakIcon.alt = '';
            wordCardSpeakIcon.setAttribute('aria-hidden', 'true');
            wordCardSpeak.append(wordCardSpeakIcon);
            wordCardSpeak.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                options.onWordSpeak?.(wordCardDetail);
            });

            const wordCardActions = document.createElement('div');
            wordCardActions.className = 'wl-flow-word-card__actions';
            wordCardActions.append(wordCardSave, wordCardSpeak);

            wordCard.append(wordCardHeader, wordCardWord, wordCardMeaning, wordCardActions);
            wordCard.addEventListener('mouseenter', cancelWordCardHide);
            wordCard.addEventListener('mouseleave', scheduleWordCardHide);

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

            layer.append(subtitleRoot, wordCard, stateBubble, toastEl, sessionBadge, sessionPanel, buildSettingsPanel());
            shadow.append(style, layer);
            applyPreferences();
            syncInputs();
        }

        function buildControlButton() {
            if (controlButton?.isConnected) return;
            const controls = player?.querySelector('.ytp-right-controls');
            if (!controls) {
                if (!controlRetryTimer) {
                    controlRetryTimer = root.setTimeout(() => {
                        controlRetryTimer = null;
                        buildControlButton();
                    }, 350);
                }
                return;
            }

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
            image.addEventListener('error', () => {
                image.src = assetUrl('logoicon.png');
            }, { once: true });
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
            hideWordCard();
            hideSession();
            if (controlRetryTimer) {
                root.clearTimeout(controlRetryTimer);
                controlRetryTimer = null;
            }
            savedWordTimers.forEach((timer) => root.clearTimeout(timer));
            savedWordTimers.clear();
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
            stateDismissed = false;
            lastStatePhase = '';
            toastEl = null;
            toastTitle = null;
            toastMeaning = null;
            toastUndoBtn = null;
            wordCard = null;
            wordCardWord = null;
            wordCardMeaning = null;
            wordCardSave = null;
            wordCardAnchor = null;
            wordCardDetail = null;
            sessionBadge = null;
            sessionPanel = null;
            sessionCounts = null;
            sessionList = null;
            settingsPanel = null;
            settingsResizeObserver?.disconnect();
            settingsResizeObserver = null;
            settingsPanelAnim += 1;
            enabledInput = null;
            hideUnavailableInput = null;
            keepInPopupInput = null;
            settingsOpen = false;
            lastRenderKey = '';
            lastControlKey = '';
        }

        function onKeyDown(event) {
            if (event.key !== 'Escape') return;
            if (wordCard && !wordCard.hidden) {
                event.stopPropagation();
                hideWordCard();
            } else if (settingsOpen) {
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

        function cancelWordCardHide() {
            if (wordCardHideTimer) {
                root.clearTimeout(wordCardHideTimer);
                wordCardHideTimer = null;
            }
        }

        function hideWordCard() {
            cancelWordCardHide();
            wordCardRequestId += 1;
            wordCardAnchor = null;
            wordCardDetail = null;
            if (wordCard) wordCard.hidden = true;
        }

        function scheduleWordCardHide() {
            cancelWordCardHide();
            wordCardHideTimer = root.setTimeout(hideWordCard, 180);
        }

        function flashWord(word) {
            const normalized = String(word || '').trim().toLocaleLowerCase();
            if (!normalized || !englishLine) return;

            const buttons = [...englishLine.querySelectorAll('.wl-flow-word')]
                .filter((button) => button.dataset.word === normalized);
            if (!buttons.length) return;

            buttons.forEach((button) => button.classList.add('wl-flow-word--saved'));
            const previousTimer = savedWordTimers.get(normalized);
            if (previousTimer) root.clearTimeout(previousTimer);
            const timer = root.setTimeout(() => {
                buttons.forEach((button) => button.classList.remove('wl-flow-word--saved'));
                savedWordTimers.delete(normalized);
            }, 1600);
            savedWordTimers.set(normalized, timer);
        }

        function positionWordCard() {
            if (!wordCard || !wordCardAnchor || !player) return;

            const anchorRect = wordCardAnchor.getBoundingClientRect();
            const playerRect = player.getBoundingClientRect();
            const cardWidth = wordCard.offsetWidth || 224;
            const cardHeight = wordCard.offsetHeight || 92;
            const gap = 12;
            const maxLeft = Math.max(12, player.clientWidth - cardWidth - 12);
            const left = Math.min(
                maxLeft,
                Math.max(12, anchorRect.left - playerRect.left + (anchorRect.width / 2) - (cardWidth / 2))
            );
            const above = anchorRect.top - playerRect.top - cardHeight - gap;
            const below = anchorRect.bottom - playerRect.top + gap;
            const top = above >= 12 ? above : Math.min(
                Math.max(12, below),
                Math.max(12, player.clientHeight - cardHeight - 12)
            );

            wordCard.style.left = `${left}px`;
            wordCard.style.top = `${top}px`;
        }

        async function showWordCard(anchor, detail) {
            if (!wordCard || !anchor || !detail?.word) return;
            cancelWordCardHide();
            wordCardAnchor = anchor;
            wordCardDetail = detail;
            const requestId = ++wordCardRequestId;

            wordCardWord.textContent = detail.displayWord || detail.word;
            wordCardMeaning.textContent = 'Anlam aranıyor…';
            wordCardMeaning.dataset.state = 'loading';
            wordCardSave.disabled = false;
            wordCardSave.setAttribute('aria-label', `${detail.displayWord || detail.word} kelimesini kaydet`);
            wordCard.hidden = false;
            positionWordCard();

            const result = await Promise.resolve(options.onWordHover?.(detail));
            if (requestId !== wordCardRequestId || wordCardAnchor !== anchor) return;

            const meaning = result?.text?.trim();
            wordCardMeaning.textContent = meaning || 'Anlam bulunamadı';
            wordCardMeaning.dataset.state = meaning ? 'ready' : 'empty';
            positionWordCard();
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

            const overlayOn = preferences.overlayEnabled !== false;
            const controlKey = [overlayOn, state.phase, state.label].join('|');
            if (controlKey === lastControlKey) return;
            lastControlKey = controlKey;

            enabledInput && (enabledInput.checked = overlayOn);
            controlButton.style.opacity = overlayOn ? '1' : '.58';
            controlButton.setAttribute('aria-pressed', String(overlayOn));
            controlButton.title = overlayOn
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
            hideWordCard();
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
                button.dataset.word = String(token.word || token.text).trim().toLocaleLowerCase();
                button.setAttribute('aria-label', `${token.text} kelimesini kaydet`);
                const detail = {
                    word: token.word || token.text,
                    displayWord: token.text,
                    cue
                };
                button.addEventListener('mouseenter', () => {
                    void showWordCard(button, detail);
                });
                button.addEventListener('mouseleave', scheduleWordCardHide);
                button.addEventListener('focus', () => {
                    void showWordCard(button, detail);
                });
                button.addEventListener('blur', scheduleWordCardHide);
                button.addEventListener('click', (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    hideWordCard();
                    options.onWordClick?.(detail);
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
            const overlayOn = preferences.overlayEnabled !== false;
            const renderKey = [
                overlayOn,
                state.phase,
                cue?.id || '',
                translationStatus,
                translationState?.translation || '',
                state.isAutoGenerated,
                preferences.showTranslation,
                preferences.showSource,
                preferences.hideUnavailableNotice,
                preferences.languageOrder,
                preferences.fontSize,
                preferences.opacity,
                preferences.position
            ].join('|');
            if (renderKey === lastRenderKey) return;
            lastRenderKey = renderKey;

            stateBubble.hidden = true;
            subtitleRoot.hidden = !overlayOn || !cue;
            if (!overlayOn) return;

            if (state.phase !== lastStatePhase) {
                if (state.phase !== 'unavailable' && state.phase !== 'error') {
                    stateDismissed = false;
                }
                lastStatePhase = state.phase;
            }

            if (state.phase === 'unavailable' || state.phase === 'error') {
                subtitleRoot.hidden = true;
                if (preferences.hideUnavailableNotice || stateDismissed) {
                    stateBubble.hidden = true;
                    return;
                }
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
            englishLine.hidden = !preferences.showSource;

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
            flashWord,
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
