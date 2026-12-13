            // ═══════════════════════════════════════════════════════════════════════════════
            // WORDLISTENER — Text Selection Floating Action Menu (Google Translate Style)
            // ═══════════════════════════════════════════════════════════════════════════════
            (function() {
                'use strict';

                console.log('WordListener: Content script loading...');

                if (window.__wordListenerContentScriptLoaded) {
                    console.log('WordListener: Already loaded, skipping');
                    return;
                }
                window.__wordListenerContentScriptLoaded = true;
                console.log('WordListener: Content script loaded successfully');

                // Web app bridge: only the WordListener web app may read, delete or
                // translate through the extension. This script runs on every page,
                // so any other origin is ignored. Add the production origin here
                // when the web app is deployed.
                const WEB_APP_ORIGINS = [
                    'http://localhost:5173',
                    'http://127.0.0.1:5173'
                ];
                const isWebAppPage = WEB_APP_ORIGINS.includes(window.location.origin);
                const isWebAppRequest = (event, type) => (
                    isWebAppPage
                    && event.source === window
                    && event.origin === window.location.origin
                    && event.data?.source === 'wordlistener-web'
                    && event.data?.type === type
                );

                chrome.runtime.onMessage.addListener((message) => {
                    if (!isWebAppPage) return;
                    if (message?.action !== 'flowWordSaved' || !message.word) return;
                    window.postMessage({
                        source: 'wordlistener-extension',
                        type: 'FLOW_WORD_SAVED',
                        word: message.word,
                    }, window.location.origin);
                });

                window.addEventListener('message', (event) => {
                    const message = event.data;
                    if (!isWebAppRequest(event, 'GET_EXTENSION_WORDS')) return;

                    const respond = (words, error) => {
                        window.postMessage({
                            source: 'wordlistener-extension',
                            type: 'EXTENSION_WORDS_RESPONSE',
                            requestId: message.requestId,
                            words: Array.isArray(words) ? words : [],
                            ...(error ? { error } : {})
                        }, window.location.origin);
                    };

                    // Extension yeniden yüklendiyse bu content script "yetim" kalır:
                    // chrome.* API'leri çalışmaz ama postMessage atabilir. Sessiz
                    // timeout yerine web tarafına net bir hata kodu dönüyoruz.
                    if (!chrome.runtime?.id) {
                        respond([], 'reloaded');
                        return;
                    }

                    try {
                        chrome.runtime.sendMessage({ action: 'registerWebApp' });
                        chrome.storage.local.get(['wordListenerWords'], (result) => {
                            if (chrome.runtime.lastError) {
                                respond([], 'storage');
                                return;
                            }
                            respond(result.wordListenerWords);
                        });
                    } catch {
                        respond([], 'reloaded');
                    }
                });

                window.addEventListener('message', (event) => {
                    const message = event.data;
                    if (!isWebAppRequest(event, 'DELETE_EXTENSION_WORDS')) return;

                    const respond = (ok, error) => {
                        window.postMessage({
                            source: 'wordlistener-extension',
                            type: 'DELETE_EXTENSION_WORDS_RESPONSE',
                            requestId: message.requestId,
                            ok,
                            ...(error ? { error } : {})
                        }, window.location.origin);
                    };

                    if (!chrome.runtime?.id) {
                        respond(false, 'reloaded');
                        return;
                    }

                    const words = Array.isArray(message.words)
                        ? message.words.filter((word) => typeof word === 'string' && word.trim())
                        : [];

                    if (!words.length) {
                        respond(true);
                        return;
                    }

                    try {
                        chrome.runtime.sendMessage({ action: 'unsaveWords', words }, (response) => {
                            if (chrome.runtime.lastError) {
                                respond(false, 'storage');
                                return;
                            }
                            respond(Boolean(response?.success));
                        });
                    } catch {
                        respond(false, 'reloaded');
                    }
                });

                // Web uygulaması, extension'ın çeviri motorunu (cache → Azure
                // proxy → MyMemory) kullanabilsin diye köprü: böylece web'de
                // ayrıca proxy yapılandırmaya gerek kalmadan aynı kalite alınır.
                window.addEventListener('message', (event) => {
                    const message = event.data;
                    if (!isWebAppRequest(event, 'TRANSLATE_TEXT')) return;

                    const respond = (payload) => {
                        window.postMessage({
                            source: 'wordlistener-extension',
                            type: 'TRANSLATE_TEXT_RESPONSE',
                            requestId: message.requestId,
                            ...payload
                        }, window.location.origin);
                    };

                    if (!chrome.runtime?.id) {
                        respond({ ok: false, error: 'reloaded' });
                        return;
                    }

                    const engine = window.WL && window.WL.Translate;
                    if (!engine || typeof engine.translate !== 'function') {
                        respond({ ok: false, error: 'unavailable' });
                        return;
                    }

                    Promise.resolve(engine.translate({
                        text: String(message.text || ''),
                        sourceLanguage: String(message.sourceLanguage || 'en'),
                        targetLanguage: String(message.targetLanguage || 'tr')
                    })).then((result) => {
                        if (result?.ok && result.translation) {
                            respond({ ok: true, translation: result.translation, provider: result.provider || 'extension' });
                        } else {
                            respond({ ok: false, error: result?.error || 'failed' });
                        }
                    }).catch((error) => {
                        respond({ ok: false, error: error?.message || 'failed' });
                    });
                });

                // State
                let triggerBtn = null;
                let actionPanel = null;
                let currentSelection = '';
                let isExpanded = false;
                let isWordSaved = false;
                let currentTranslation = '';
                let currentAlternatives = [];
                let currentTranslationStatus = 'failed';
                let currentTranslationError = '';
                let notificationTimer = null;

                // Shadow DOM
                let shadowHost = null;
                let shadowRoot = null;

                // Icon URLs
                const ICON_LOGO = chrome.runtime.getURL('icons/logoicon.png');
                const ICON_ADD = chrome.runtime.getURL('icons/add.png');
                const ICON_STAR_OUTLINE = chrome.runtime.getURL('icons/star-outline.png');
                const ICON_STAR_FILLED = chrome.runtime.getURL('icons/star-filled.png');
                const ICON_VOLUME = chrome.runtime.getURL('icons/volume-up-white.png');

                // Inject styles
                const styleSheet = document.createElement('style');
                styleSheet.textContent = `
                /* Trigger Button - Like Google Translate */
                #wordlistener-trigger {
                all: initial !important;
                position: absolute !important;
                z-index: 2147483647 !important;
                width: 44px !important;
                height: 44px !important;
                border-radius: 50% !important;
                background: linear-gradient(135deg, #24273a 0%, #1e2030 100%) !important;
                border: 3px solid #ff0000 !important;
                cursor: pointer !important;
                display: none !important;
                align-items: center !important;
                justify-content: center !important;
                box-shadow: 0 4px 15px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(166, 218, 149, 0.3) !important;
                transition: all 0.2s ease !important;
                animation: wl-trigger-pop 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                padding: 0 !important;
                margin: 0 !important;
                box-sizing: border-box !important;
                line-height: 0 !important;
                overflow: hidden !important;
                }

                @keyframes wl-trigger-pop {
                    0% { opacity: 0; transform: scale(0) rotate(-45deg); }
                    70% { transform: scale(1.1) rotate(5deg); }
                    100% { opacity: 1; transform: scale(1) rotate(0deg); }
                }

                #wordlistener-trigger:hover {
                transform: scale(1.1);
                box-shadow: 0 6px 20px rgba(166, 218, 149, 0.4);
                }

                #wordlistener-trigger:active {
                transform: scale(0.95);
                }

                #wordlistener-trigger img {
                all: initial !important;
                width: 28px !important;
                height: 28px !important;
                pointer-events: none !important;
                display: block !important;
                margin: auto !important;
                padding: 0 !important;
                box-sizing: border-box !important;
                object-fit: contain !important;
                }

                #wordlistener-trigger .wl-fallback {
                all: initial !important;
                display: none !important;
                font-size: 18px !important;
                font-weight: bold !important;
                color: #a6da95 !important;
                }

                /* Action Panel */
                #wordlistener-action-panel {
                all: initial;
                position: absolute;
                z-index: 2147483647;
                display: none;
                background: linear-gradient(135deg, #2a2d3d 0%, #1e2230 100%);
                border-radius: 20px;
                padding: 0;
                box-shadow: 0 6px 25px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.08);
                animation: wl-panel-pop 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                box-sizing: border-box;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                min-width: 220px;
                max-width: 300px;
                flex-direction: column;
                }

                /* Translation Card Layout */
                .wl-text-container {
                    padding: 12px 16px;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .wl-source-word {
                    font-size: 16px;
                    font-weight: 700;
                    color: #ffffff;
                    margin: 0;
                    line-height: 1.3;
                    word-break: break-word;
                }

                .wl-translation-render {
                    font-size: 13px;
                    color: #a6da95;
                    margin: 0;
                    line-height: 1.4;
                    min-height: 18px;
                    font-style: italic;
                }

                .wl-button-row {
                    display: flex;
                    gap: 8px;
                    padding: 10px 12px;
                    justify-content: flex-end;
                    align-items: center;
                }

                @keyframes wl-panel-pop {
                    from { opacity: 0; transform: scale(0.8) translateY(8px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }

                /* Ensure all action buttons share the exact same beautiful circular layout */
                #wordlistener-action-panel .wl-btn {
                width: 32px !important;
                height: 32px !important;
                border-radius: 50% !important;
                background: rgba(255, 255, 255, 0.08) !important;
                border: none !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                cursor: pointer !important;
                padding: 0 !important;
                margin: 0 4px !important;
                transition: background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease !important;
                outline: none !important;
                box-sizing: border-box !important;
                overflow: hidden !important;
                }

                /* Specific overrides or hover effects for the voice button */
                #wordlistener-action-panel .wl-listen-btn {
                /* Inherits base .wl-btn styles automatically now */
                }

                #wordlistener-action-panel .wl-btn:hover {
                background: rgba(255, 255, 255, 0.16) !important;
                transform: scale(1.05);
                }

                #wordlistener-action-panel .wl-btn:active {
                transform: scale(0.95);
                }

                /* Make sure images inside buttons center perfectly without breaking alignment */
                #wordlistener-action-panel .wl-btn img {
                display: block !important;
                max-width: 100% !important;
                max-height: 100% !important;
                pointer-events: none !important;
                object-fit: contain !important;
                }
                `;

                // Initialize Shadow DOM
                function initShadowDOM() {
                    if (shadowHost) return;
                    shadowHost = document.createElement('div');
                    shadowHost.id = 'wordlistener-shadow-host';
                    shadowHost.style.cssText = 'position:static;display:block;';
                    document.body.appendChild(shadowHost);
                    shadowRoot = shadowHost.attachShadow({ mode: 'open' });
                    const styleEl = document.createElement('style');
                    styleEl.textContent = `
                    :host{position:static;display:block;}
                    #wordlistener-trigger{position:fixed;z-index:2147483647;width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#24273a,#1e2030);border:2px solid #a6da95;cursor:pointer;display:none;align-items:center;justify-content:center;box-shadow:0 4px 15px rgba(0,0,0,.4);transition:all .2s ease;animation:wl-trigger-pop .25s cubic-bezier(.175,.885,.32,1.275);padding:0;margin:0;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
                    @keyframes wl-trigger-pop{0%{opacity:0;transform:scale(0) rotate(-45deg)}70%{transform:scale(1.1) rotate(5deg)}100%{opacity:1;transform:scale(1) rotate(0deg)}}
                    #wordlistener-trigger:hover{transform:scale(1.1)}
                    #wordlistener-trigger img{width:28px;height:28px;pointer-events:none;display:block;object-fit:contain}
                    #wordlistener-action-panel{position:fixed;z-index:2147483647;display:none;background:linear-gradient(135deg,#24273a 0%,#1e2030 100%);border:1px solid #494d64;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.4);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;width:auto;min-width:320px;max-width:700px;overflow:hidden;animation:wl-panel-pop .2s ease-out;padding:10px 16px;box-sizing:border-box}
                    @keyframes wl-panel-pop{from{opacity:0;transform:scale(.9) translateY(-10px)}to{opacity:1;transform:scale(1) translateY(0)}}
                    .wl-panel-content{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:18px;width:100%}
                    .wl-text-container{display:flex;flex-direction:column;gap:4px;flex-grow:1;min-width:0}
                    .wl-source-word{font-size:15px;font-weight:700;color:#fff;margin:0;line-height:1.4;white-space:normal!important;word-break:break-word!important}
                    .wl-translation{font-size:13px;font-weight:400;color:#a6da95;margin:0;line-height:1.4;white-space:normal!important;word-break:break-word!important}
                    .wl-alt-meanings{display:none;font-size:11px;font-weight:400;color:rgba(255,255,255,0.5);margin:4px 0 0 0;line-height:1.3;white-space:normal!important;word-break:break-word!important}
                    .wl-button-row{display:flex;flex-direction:row;gap:12px;align-items:center;flex-shrink:0}
                    .wl-btn{width:36px!important;height:36px!important;border:none!important;border-radius:50%!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important;background:rgba(255,255,255,.08)!important;transition:all .15s ease!important;padding:0!important;font-family:inherit!important;box-sizing:border-box!important;}
                    .wl-btn:hover{transform:scale(1.1);background:rgba(255,255,255,.15)}
                    .wl-btn img{width:18px;height:18px;display:block;pointer-events:none;object-fit:contain}
                    .wl-save-btn:hover{background:rgba(166,218,149,.25)!important}
                    .wl-listen-btn:hover{background:rgba(139,168,228,.25)!important}
                    .wl-close-btn{color:#a5adcb;font-size:18px;font-weight:bold;background:rgba(255,255,255,.08)}
                    .wl-close-btn:hover{color:#ff6b6b;background:rgba(255,107,107,.2)!important}
                    .wl-notification{position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:280px;padding:10px 12px;border:1px solid #ed8796;border-radius:9px;background:#363a4f;color:#f5bde6;font:600 12px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)}
                    `;
                    shadowRoot.appendChild(styleEl);
                }

                function createElements() {
                    try {
                        if (triggerBtn || !shadowRoot) return;
                        triggerBtn = document.createElement('button');
                        triggerBtn.id = 'wordlistener-trigger';
                        triggerBtn.innerHTML = `<img src="${ICON_LOGO}" alt="WL">`;
                        triggerBtn.title = 'WordListener - Click to save or listen';
                        shadowRoot.appendChild(triggerBtn);
                        actionPanel = document.createElement('div');
                        actionPanel.id = 'wordlistener-action-panel';
                        actionPanel.innerHTML = `
                        <div class="wl-panel-content">
                        <div class="wl-text-container">
                        <p class="wl-source-word" id="wl-source-word">-</p>
                        <p class="wl-translation" id="wl-translation">Translating...</p>
                        <p class="wl-alt-meanings" id="wl-alt-meanings"></p>
                        </div>
                        <div class="wl-button-row">
                        <button class="wl-btn wl-listen-btn" title="Listen pronunciation">
                        <img src="${ICON_VOLUME}" width="18" height="18" alt="🔊">
                        </button>
                        <button class="wl-btn wl-save-btn" title="Add to WordListener">
                        <img class="wl-add-img" src="${ICON_ADD}" width="18" height="18" alt="+">
                        </button>
                        <button class="wl-btn wl-fav-btn" title="Add as Favorite">
                        <img class="wl-fav-img" src="${ICON_STAR_OUTLINE}" width="18" height="18" alt="⭐">
                        </button>
                        <button class="wl-btn wl-close-btn" title="Close">✕</button>
                        </div>
                        </div>
                        `;

                        // Bind listeners
                        actionPanel.querySelector('.wl-listen-btn').addEventListener('click', handleListen);
                        actionPanel.querySelector('.wl-save-btn').addEventListener('click', (e) => handleSave(e, false, currentTranslation, currentAlternatives, currentTranslationStatus, currentTranslationError));
                        actionPanel.querySelector('.wl-fav-btn').addEventListener('click', (e) => handleSave(e, true, currentTranslation, currentAlternatives, currentTranslationStatus, currentTranslationError));
                        actionPanel.querySelector('.wl-close-btn').addEventListener('click', () => hideAll());
                        shadowRoot.appendChild(actionPanel);
                        triggerBtn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            showActionPanel();
                        });
                    } catch (err) {
                        console.error('createElements error:', err);
                    }
                }

                // Get selected text with surrounding sentence
                function getSelectionInfo() {
                    const selection = window.getSelection();
                    const selectedText = selection.toString().trim();
                    if (!selectedText) return null;

                    let surroundingSentence = '';
                    try {
                        const range = selection.getRangeAt(0);
                        const container = range.commonAncestorContainer;
                        const textContent = container.nodeType === Node.TEXT_NODE ?
                        container.textContent : container.innerText || container.textContent;

                        const selectionStart = range.startOffset;
                        const selectionEnd = range.endOffset;

                        let sentenceStart = selectionStart;
                        for (let i = selectionStart - 1; i >= 0; i--) {
                            if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                                sentenceStart = i + 1;
                                break;
                            }
                        }

                        let sentenceEnd = selectionEnd;
                        for (let i = selectionEnd; i < textContent.length; i++) {
                            if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                                sentenceEnd = i + 1;
                                break;
                            }
                        }

                        surroundingSentence = textContent.substring(sentenceStart, sentenceEnd).trim();
                    } catch (e) {
                        surroundingSentence = '';
                    }

                    return { selectedText, surroundingSentence };
                }

                // Calculate position based on selection (Google Translate style - near the end of selection)
                function getSelectionPosition() {
                    const selection = window.getSelection();
                    const range = selection.getRangeAt(0);
                    const rect = range.getBoundingClientRect();
                    const scrollX = window.scrollX || window.pageXOffset;
                    const scrollY = window.scrollY || window.pageYOffset;

                    // Position at the end of the selection, slightly above
                    return {
                        left: rect.right + scrollX + 5,
                        top: rect.top + scrollY - 50
                    };
                }

                // Show trigger button near selection
                function showTrigger() {
                    const selectionInfo = getSelectionInfo();
                    if (!selectionInfo) {
                        console.log('WordListener: No selection info');
                        return;
                    }

                    currentSelection = selectionInfo.selectedText;
                    console.log('WordListener: Showing trigger for:', currentSelection);

                    if (!currentSelection) {
                        hideAll();
                        return;
                    }

                    initShadowDOM();
                    createElements();

                    const range = window.getSelection().getRangeAt(0);
                    const rect = range.getBoundingClientRect();
                    const viewportWidth = window.innerWidth;

                    // Position at end of selection, slightly above
                    let left = rect.right + 5;
                    let top = rect.top - 50;

                    // Keep within bounds
                    if (left + 44 > viewportWidth) {
                        left = viewportWidth - 54;
                    }
                    if (left < 5) {
                        left = 5;
                    }
                    if (top < 5) {
                        top = rect.bottom + 10;
                    }

                    console.log('WordListener: Positioning trigger at', left, top);

                    triggerBtn.style.left = `${left}px`;
                    triggerBtn.style.top = `${top}px`;
                    triggerBtn.style.display = 'flex';
                    console.log('WordListener: Trigger button displayed');
                }

                async function fetchTranslation(word) {
                    const q = (word || '').trim();
                    if (!q) {
                        return { translation: 'Çeviri alınamadı', alternatives: [], status: 'failed', error: 'Çevrilecek metin boş.' };
                    }

                    const result = await WL.Translate.translate({ text: q, source: 'en', target: 'tr' });
                    if (result.ok) {
                        return {
                            ok: true,
                            translation: result.translation,
                            alternatives: [],
                            status: 'ok',
                            error: ''
                        };
                    }

                    return {
                        translation: 'Çeviri alınamadı',
                        alternatives: [],
                        status: 'failed',
                        error: result.error || 'Çeviri alınamadı'
                    };
                }

                function showNotification(message) {
                    if (!shadowRoot) return;
                    let notification = shadowRoot.querySelector('.wl-notification');
                    if (!notification) {
                        notification = document.createElement('div');
                        notification.className = 'wl-notification';
                        shadowRoot.appendChild(notification);
                    }
                    notification.textContent = message;
                    notification.style.display = 'block';
                    clearTimeout(notificationTimer);
                    notificationTimer = setTimeout(() => {
                        notification.style.display = 'none';
                    }, 3500);
                }

                // Show action panel with live translation
                async function showActionPanel() {
                    try {
                        if (!triggerBtn || !actionPanel) return;

                        const btnRect = triggerBtn.getBoundingClientRect();

                        // Position panel relative to trigger button (using fixed positioning)
                        let left = btnRect.left - 20;
                        let top = btnRect.top - 55;

                        // Bounds check
                        const panelWidth = 250;
                        const viewportWidth = window.innerWidth;

                        if (left + panelWidth > viewportWidth) {
                            left = viewportWidth - panelWidth - 10;
                        }
                        if (left < 5) {
                            left = 5;
                        }
                        if (top < 5) {
                            top = btnRect.bottom + 10;
                        }

                        triggerBtn.style.display = 'none';
                        isWordSaved = false;
                        currentTranslation = 'Çeviri alınamadı';
                        currentAlternatives = [];
                        currentTranslationStatus = 'failed';
                        currentTranslationError = 'Çeviri henüz tamamlanmadı.';

                        // Reset panel states
                        isWordSaved = false;
                        const saveBtn = actionPanel?.querySelector('.wl-save-btn');
                        const favBtn = actionPanel?.querySelector('.wl-fav-btn');
                        const favImg = favBtn?.querySelector('.wl-fav-img');
                        const addImg = saveBtn?.querySelector('.wl-add-img');

                        if (favBtn && favImg) {
                            favImg.src = ICON_STAR_OUTLINE; // Reset to standard outline state
                            favImg.style.transform = 'none';
                            favBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                            favBtn.title = 'Add as Favorite';
                        }
                        if (saveBtn && addImg) {
                            addImg.style.transform = 'none';
                            addImg.style.filter = '';
                            saveBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                            saveBtn.title = 'Add to WordListener';
                        }
                        const listenBtn = actionPanel?.querySelector('.wl-listen-btn');
                        if (listenBtn) {
                            listenBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                        }

                        // Update text content
                        const sourceEl = actionPanel.querySelector('#wl-source-word');
                        const transEl = actionPanel.querySelector('#wl-translation');
                        const altEl = actionPanel.querySelector('#wl-alt-meanings');
                        if (sourceEl) sourceEl.textContent = currentSelection;
                        if (transEl) transEl.textContent = 'Translating...';
                        if (altEl) {
                            altEl.style.display = 'none';
                            altEl.textContent = '';
                        }

                        actionPanel.style.left = `${left}px`;
                        actionPanel.style.top = `${top}px`;
                        actionPanel.style.display = 'flex';
                        isExpanded = true;

                        // Calculate word count for smart alternatives display
                        const wordCount = currentSelection.trim().split(/\s+/).length;

                        // Fetch and display translation
                        let translationResult = null;
                        try {
                            translationResult = await fetchTranslation(currentSelection);
                            if (transEl) transEl.textContent = translationResult.translation || translationResult;

                            // Store translation result for save operations
                            currentTranslation = translationResult.translation || '';
                            currentAlternatives = translationResult.alternatives || [];
                            currentTranslationStatus = translationResult.status || 'failed';
                            currentTranslationError = translationResult.error || '';

                            // Display alternatives only for single words or short phrases (< 3 words)
                            if (wordCount < 3 && translationResult.alternatives && translationResult.alternatives.length > 0) {
                                if (altEl) {
                                    altEl.textContent = translationResult.alternatives.join(', ');
                                    altEl.style.display = 'block';
                                }
                            }
                        } catch (err) {
                            console.error('Translation error:', err);
                            if (transEl) transEl.textContent = 'Çeviri alınamadı';
                            currentTranslation = '';
                            currentAlternatives = [];
                            currentTranslationStatus = 'failed';
                            currentTranslationError = err?.message || 'Çeviri hazırlanırken beklenmeyen bir hata oluştu.';
                        }
                    } catch (err) {
                        console.error('showActionPanel error:', err);
                    }
                }

                function hideAll() {
                    if (triggerBtn) triggerBtn.style.display = 'none';
                    if (actionPanel) actionPanel.style.display = 'none';
                    isExpanded = false;
                    currentSelection = '';
                    isWordSaved = false;

                    // Reset panel states
                    isWordSaved = false;
                    const saveBtn = actionPanel?.querySelector('.wl-save-btn');
                    const favBtn = actionPanel?.querySelector('.wl-fav-btn');
                    const favImg = favBtn?.querySelector('.wl-fav-img');
                    const addImg = saveBtn?.querySelector('.wl-add-img');

                    if (favBtn && favImg) {
                        favImg.src = ICON_STAR_OUTLINE; // Reset to standard outline state
                        favImg.style.transform = 'none';
                        favBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                        favBtn.title = 'Add as Favorite';
                    }
                    if (saveBtn && addImg) {
                        addImg.style.transform = 'none';
                        addImg.style.filter = '';
                        saveBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                        saveBtn.title = 'Add to WordListener';
                    }
                    const listenBtn = actionPanel?.querySelector('.wl-listen-btn');
                    if (listenBtn) {
                        listenBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                    }
                }

                // Handle save and favorite actions with toggle state logic
                function handleSave(e, isFavorite, translation = '', alternatives = [], translationStatus = 'failed', translationError = '') {
                    if (e) {
                        e.stopPropagation();
                        e.preventDefault();
                    }

                    if (!currentSelection) return;

                    const saveBtn = actionPanel.querySelector('.wl-save-btn');
                    const favBtn = actionPanel.querySelector('.wl-fav-btn');
                    const addImg = saveBtn?.querySelector('.wl-add-img');
                    const favImg = favBtn?.querySelector('.wl-fav-img');

                    if (isFavorite) {
                        // Favorite button toggle logic
                        if (!isWordSaved) {
                            // SAVING MODE: Optimistic UI update
                            if (favImg) {
                                favImg.src = ICON_STAR_FILLED;
                                favImg.style.transform = 'scale(1.1)';
                            }
                            if (favBtn) {
                                favBtn.style.background = 'rgba(245, 169, 127, 0.25)';
                            }

                            chrome.runtime.sendMessage({
                                action: 'saveWord',
                                word: currentSelection,
                                url: window.location.href,
                                sentence: window.getSelection() ? window.getSelection().toString() : '',
                                                       isFavorite: true,
                                                       translation: translation,
                                                       alternatives: alternatives,
                                                       translationStatus: translationStatus,
                                                       translationError: translationError
                            }, (response) => {
                                if (chrome.runtime.lastError) {
                                    console.error('WordListener Save Runtime Error:', chrome.runtime.lastError);
                                    // Roll back UI on error
                                    if (favImg) {
                                        favImg.src = ICON_STAR_OUTLINE;
                                        favImg.style.transform = 'none';
                                    }
                                    if (favBtn) {
                                        favBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                                    }
                                    return;
                                }

                                if (response && response.success) {
                                    isWordSaved = true;
                                    if (favBtn) favBtn.title = 'Saved to Favorites!';
                                    if (response.translationStatus === 'failed') {
                                        showNotification('Kelime kaydedildi, ancak çevirisi alınamadı.');
                                    }
                                } else {
                                    console.error('WordListener Save Failed:', response?.error || 'Unknown error');
                                    // Roll back UI on failure
                                    if (favImg) {
                                        favImg.src = ICON_STAR_OUTLINE;
                                        favImg.style.transform = 'none';
                                    }
                                    if (favBtn) {
                                        favBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                                    }
                                }
                            });
                        } else {
                            // UNSAVING MODE
                            chrome.runtime.sendMessage({
                                action: 'unsaveWord',
                                word: currentSelection
                            }, (response) => {
                                if (chrome.runtime.lastError) {
                                    console.error('WordListener Unsave Runtime Error:', chrome.runtime.lastError);
                                    return;
                                }

                                if (response && response.success) {
                                    isWordSaved = false;
                                    // Revert UI to outline state
                                    if (favImg) {
                                        favImg.src = ICON_STAR_OUTLINE;
                                        favImg.style.transform = 'none';
                                    }
                                    if (favBtn) {
                                        favBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                                        favBtn.title = 'Add as Favorite';
                                    }
                                    // Reset save button background as well
                                    if (saveBtn) {
                                        saveBtn.style.background = 'rgba(255, 255, 255, 0.08)';
                                        saveBtn.title = 'Add to WordListener';
                                    }
                                    if (addImg) {
                                        addImg.style.transform = 'none';
                                        addImg.style.filter = '';
                                    }
                                } else {
                                    console.error('WordListener Unsave Failed:', response?.error || 'Unknown error');
                                }
                            });
                        }
                    } else {
                        // Standard add button (non-favorite) - keep existing behavior
                        if (isWordSaved) return;

                        chrome.runtime.sendMessage({
                            action: 'saveWord',
                            word: currentSelection,
                            url: window.location.href,
                            sentence: window.getSelection() ? window.getSelection().toString() : '',
                                                   isFavorite: false,
                                                   translation: translation,
                                                   alternatives: alternatives,
                                                   translationStatus: translationStatus,
                                                   translationError: translationError
                        }, (response) => {
                            if (chrome.runtime.lastError) {
                                console.error('WordListener Save Runtime Error:', chrome.runtime.lastError);
                                return;
                            }

                            if (response && response.success) {
                                isWordSaved = true;
                                if (response.translationStatus === 'failed') {
                                    showNotification('Kelime kaydedildi, ancak çevirisi alınamadı.');
                                }
                                if (addImg) {
                                    addImg.style.transform = 'scale(1.1)';
                                    addImg.style.filter = 'drop-shadow(0 0 4px rgba(166, 218, 149, 0.6))';
                                }
                                if (saveBtn) {
                                    saveBtn.style.background = 'rgba(166, 218, 149, 0.25)';
                                    saveBtn.title = 'Saved!';
                                }
                            } else {
                                console.error('WordListener Save Failed:', response?.error || 'Unknown error');
                            }
                        });
                    }
                }

                // Handle listen button click
                function handleListen(e) {
                    if (e) {
                        e.stopPropagation();
                        e.preventDefault();
                    }

                    if (!currentSelection) {
                        console.warn('WordListener: No text selected for pronunciation.');
                        return;
                    }

                    // Delegate speech synthesis to background worker using native extension privileges
                    chrome.runtime.sendMessage({
                        action: 'speak',
                        text: currentSelection
                    }, (response) => {
                        if (chrome.runtime.lastError) {
                            console.error('WordListener TTS Runtime Error:', chrome.runtime.lastError);
                        } else {
                            console.log('WordListener: Background TTS initiated for:', currentSelection);
                        }
                    });
                }

                // Event listeners with Shadow DOM composedPath check
                document.addEventListener('mouseup', (e) => {
                    const path = e.composedPath();
                    if (path.includes(shadowHost) || path.includes(triggerBtn) || path.includes(actionPanel)) {
                        return;
                    }
                    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) {
                        return;
                    }

                    const selection = window.getSelection().toString().trim();
                    console.log('WordListener: Selection detected:', selection);

                    if (selection && selection.length > 0 && selection.length < 1000) {
                        showTrigger();
                    } else {
                        hideAll();
                    }
                });

                document.addEventListener('mousedown', (e) => {
                    const path = e.composedPath();
                    if (!path.includes(shadowHost) && !path.includes(triggerBtn) && !path.includes(actionPanel)) {
                        hideAll();
                    }
                });

                window.addEventListener('scroll', () => hideAll(), { passive: true });

                document.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') hideAll();
                });

            })();
