const registeredWebAppTabs = new Set();
const WEB_APP_TABS_KEY = 'wordListenerWebAppTabIds';

function saveRegisteredWebAppTabs() {
    if (!chrome.storage.session) return;
    void chrome.storage.session.set({ [WEB_APP_TABS_KEY]: [...registeredWebAppTabs] });
}

function loadRegisteredWebAppTabs() {
    return new Promise((resolve) => {
        if (!chrome.storage.session) {
            resolve([...registeredWebAppTabs]);
            return;
        }
        chrome.storage.session.get([WEB_APP_TABS_KEY], (result) => {
            const ids = Array.isArray(result?.[WEB_APP_TABS_KEY])
                ? result[WEB_APP_TABS_KEY].filter((id) => Number.isInteger(id))
                : [];
            ids.forEach((id) => registeredWebAppTabs.add(id));
            resolve([...registeredWebAppTabs]);
        });
    });
}

// Message handler for content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'registerWebApp') {
        if (typeof sender.tab?.id === 'number') {
            registeredWebAppTabs.add(sender.tab.id);
            saveRegisteredWebAppTabs();
        }
        sendResponse({ success: true });
        return false;
    }

    if (request.action === 'saveWord') {
        kelimeyiGonder(
            request.word,
            request.url,
            request.sentence,
            request.isFavorite,
            request.translation,
            request.alternatives,
            request.translationStatus,
            request.translationError,
            request.videoSource
        )
        .then((result) => {
            if (request.videoSource && result?.word) {
                void broadcastFlowWord(result.word);
            }
            sendResponse({ success: true, ...result });
        })
        .catch(err => {
            console.error('Save word error:', err);
            sendResponse({ success: false, error: err.message });
        });
        return true; // Keep channel open for async response
    }

    if (request.action === 'unsaveWord') {
        (async () => {
            try {
                const deleted = await removeStoredWords([request.word]);
                console.log(`"${request.word}" removed from WordListener.`);
                sendResponse({ success: true, deleted });
            } catch (err) {
                console.error('Unsave word error:', err);
                sendResponse({ success: false, error: err.message });
            }
        })();
        return true; // Keep channel open for async response
    }

    if (request.action === 'unsaveWords') {
        (async () => {
            try {
                const flow = await loadFlowPreferences();
                const deleted = await removeStoredWords(request.words, {
                    keepFlow: flow.keepInPopup,
                });
                sendResponse({ success: true, deleted });
            } catch (err) {
                console.error('Unsave words error:', err);
                sendResponse({ success: false, error: err.message });
            }
        })();
        return true;
    }

    if (request.action === 'speak') {
        playAudioViaOffscreen(request.text)
        .then(() => sendResponse({ success: true }))
        .catch(err => {
            console.error('WordListener Offscreen Speak Error:', err);
            sendResponse({ success: false, error: err.message });
        });
        return true; // Keep channel open for async offscreen response
    }
});

// 1. Sağ Tık Menüsünü Oluştur
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: "wordListener",
            title: "WordListener'a Ekle",
            contexts: ["selection"]
        });
    });
});

// 2. Sağ Tık Tıklama Olayı
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === "wordListener" && info.selectionText) {
        // Try to capture surrounding sentence for context menu as well
        chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
                const selection = window.getSelection();
                const selectedText = selection.toString().trim();

                if (!selectedText) return '';

                // Get the surrounding sentence by expanding to nearest sentence boundaries
                const range = selection.getRangeAt(0);
                const container = range.commonAncestorContainer;
                const textContent = container.nodeType === Node.TEXT_NODE ?
                container.textContent : container.innerText || container.textContent;

                // Find sentence boundaries around the selection
                const selectionStart = range.startOffset;
                const selectionEnd = range.endOffset;

                // Expand left to find sentence start
                let sentenceStart = selectionStart;
                for (let i = selectionStart - 1; i >= 0; i--) {
                    if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                        sentenceStart = i + 1;
                        break;
                    }
                }

                // Expand right to find sentence end
                let sentenceEnd = selectionEnd;
                for (let i = selectionEnd; i < textContent.length; i++) {
                    if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                        sentenceEnd = i + 1;
                        break;
                    }
                }

                return textContent.substring(sentenceStart, sentenceEnd).trim();
            }
        }).then(results => {
            const surroundingSentence = results && results[0] && results[0].result ? results[0].result : '';
            kelimeyiGonder(info.selectionText.trim(), tab.url, surroundingSentence);
        }).catch(err => {
            console.error('Context menu script execution error:', err);
            // Fallback: save without sentence
            kelimeyiGonder(info.selectionText.trim(), tab.url, '');
        });
    }
});

// 3. Klavye Kısayolu (Shortcut) Dinleyicisi
chrome.commands.onCommand.addListener((command) => {
    if (command === "ekle-kisayol") {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (!tabs[0]) return;

            chrome.scripting.executeScript({
                target: { tabId: tabs[0].id },
                func: () => {
                    const selection = window.getSelection();
                    const selectedText = selection.toString().trim();

                    if (!selectedText) return { selectedText: '', surroundingSentence: '' };

                    // Get the surrounding sentence by expanding to nearest sentence boundaries
                    const range = selection.getRangeAt(0);
                    const container = range.commonAncestorContainer;
                    const textContent = container.nodeType === Node.TEXT_NODE ?
                    container.textContent : container.innerText || container.textContent;

                    // Find sentence boundaries around the selection
                    const selectionStart = range.startOffset;
                    const selectionEnd = range.endOffset;

                    // Expand left to find sentence start
                    let sentenceStart = selectionStart;
                    for (let i = selectionStart - 1; i >= 0; i--) {
                        if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                            sentenceStart = i + 1;
                            break;
                        }
                    }

                    // Expand right to find sentence end
                    let sentenceEnd = selectionEnd;
                    for (let i = selectionEnd; i < textContent.length; i++) {
                        if (textContent[i] === '.' || textContent[i] === '!' || textContent[i] === '?' || textContent[i] === '\n') {
                            sentenceEnd = i + 1;
                            break;
                        }
                    }

                    const surroundingSentence = textContent.substring(sentenceStart, sentenceEnd).trim();

                    return {
                        selectedText: selectedText,
                        surroundingSentence: surroundingSentence
                    };
                }
            }).then(results => {
                const result = results[0].result;
                if (result && result.selectedText && result.selectedText.trim().length > 0) {
                    kelimeyiGonder(result.selectedText.trim(), tabs[0].url, result.surroundingSentence);
                }
            }).catch(err => {
                console.error('Script execution error:', err);
                // Fallback: try to get just the selection without sentence
                chrome.scripting.executeScript({
                    target: { tabId: tabs[0].id },
                    func: () => window.getSelection().toString()
                }).then(fallbackResults => {
                    const selection = fallbackResults[0].result;
                    if (selection && selection.trim().length > 0) {
                        kelimeyiGonder(selection.trim(), tabs[0].url, '');
                    }
                });
            });
        });
    }

    if (command === "quick-translate") {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || typeof tab.id !== 'number') return;

            chrome.tabs.sendMessage(
                tab.id,
                { action: 'toggleQuickTranslate' },
                { frameId: 0 },
                () => {
                    if (chrome.runtime.lastError) {
                        console.warn(
                            'WordListener Quick Translate: message delivery failed:',
                            chrome.runtime.lastError.message
                        );
                    }
                }
            );
        });
    }

    if (command === "flow-toggle") {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || typeof tab.id !== 'number') return;

            chrome.tabs.sendMessage(
                tab.id,
                { action: 'toggleFlow' },
                { frameId: 0 },
                () => {
                    if (chrome.runtime.lastError) {
                        console.warn(
                            'WordListener Flow: message delivery failed:',
                            chrome.runtime.lastError.message
                        );
                    }
                }
            );
        });
    }
});

const STORAGE_KEY = 'wordListenerWords';
const EXAMPLE_FALLBACK = 'Bu kelime için örnek cümle bulunamadı.';

function normalizeWord(w) {
    return (w || '').trim().toLowerCase();
}

function getStoredWords() {
    return new Promise((resolve, reject) => {
        chrome.storage.local.get([STORAGE_KEY], (result) => {
            if (chrome.runtime.lastError) {
                reject(chrome.runtime.lastError);
                return;
            }
            const arr = result[STORAGE_KEY];
            resolve(Array.isArray(arr) ? arr : []);
        });
    });
}

function setStoredWords(words) {
    return new Promise((resolve, reject) => {
        chrome.storage.local.set({ [STORAGE_KEY]: words }, () => {
            if (chrome.runtime.lastError) {
                reject(chrome.runtime.lastError);
                return;
            }
            resolve();
        });
    });
}

function isFlowCaptureRow(row) {
    return Boolean(row && row.videoSource && row.videoSource.platform);
}

async function broadcastFlowWord(word) {
    if (!isFlowCaptureRow(word)) return;
    const tabIds = await loadRegisteredWebAppTabs();
    if (!tabIds.length) return;

    await Promise.all(tabIds.map((tabId) => new Promise((resolve) => {
        chrome.tabs.sendMessage(tabId, { action: 'flowWordSaved', word }, { frameId: 0 }, () => {
            if (chrome.runtime.lastError) registeredWebAppTabs.delete(tabId);
            resolve();
        });
    })));
    saveRegisteredWebAppTabs();
}

chrome.tabs.onRemoved.addListener((tabId) => {
    registeredWebAppTabs.delete(tabId);
    saveRegisteredWebAppTabs();
});

async function loadFlowPreferences() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['wordListenerFlow'], (result) => {
            if (chrome.runtime.lastError) {
                resolve({ keepInPopup: true });
                return;
            }
            const value = result.wordListenerFlow;
            const preferences = value && typeof value === 'object' ? value.preferences : null;
            resolve({
                keepInPopup: preferences?.keepInPopup !== false,
            });
        });
    });
}

async function removeStoredWords(words, options = {}) {
    const keys = new Set(
        (Array.isArray(words) ? words : [words])
            .map((word) => normalizeWord(word))
            .filter(Boolean)
    );
    if (!keys.size) return 0;

    const keepFlow = options.keepFlow === true;
    const stored = await getStoredWords();
    const next = stored.filter((row) => {
        const key = normalizeWord(row.word);
        if (!keys.has(key)) return true;
        if (keepFlow && isFlowCaptureRow(row)) return true;
        return false;
    });
    const deleted = stored.length - next.length;
    if (deleted) await setStoredWords(next);
    return deleted;
}

function collectExamplesFromDictionaryData(data) {
    const examples = [];
    if (!Array.isArray(data)) return examples;
    for (const entry of data) {
        const meanings = entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const m of meanings) {
            const defs = m.definitions;
            if (!Array.isArray(defs)) continue;
            for (const d of defs) {
                const ex = d && typeof d.example === 'string' ? d.example.trim() : '';
                if (ex) examples.push(ex);
            }
        }
    }
    return examples;
}

async function getExampleSentence(word) {
    const w = (word || '').trim();
    if (!w) return EXAMPLE_FALLBACK;
    try {
        const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!res.ok) return EXAMPLE_FALLBACK;
        const data = await res.json().catch(() => null);
        const list = collectExamplesFromDictionaryData(data);
        if (!list.length) return EXAMPLE_FALLBACK;
        return list[Math.floor(Math.random() * list.length)];
    } catch {
        return EXAMPLE_FALLBACK;
    }
}

async function enrichSavedExample(word) {
    try {
        const example = await getExampleSentence(word);
        if (!example || example === EXAMPLE_FALLBACK) return;

        const words = await getStoredWords();
        const row = words.find((candidate) => normalizeWord(candidate.word) === normalizeWord(word));
        if (!row || (row.example && row.example !== EXAMPLE_FALLBACK)) return;

        row.example = example;
        await setStoredWords(words);
    } catch (err) {
        console.warn('WordListener example enrichment failed:', err);
    }
}

// 4. Kelimeyi chrome.storage.local'e kaydeden ve ikonu canlandıran fonksiyon
async function kelimeyiGonder(
    kelime,
    sourceUrl = '',
    sourceSentence = '',
    isFavorite = false,
    translation = '',
    alternatives = [],
    translationStatus = '',
    translationError = '',
    videoSource = null
) {
    const trimmed = (kelime || '').trim();
    if (!trimmed) throw new Error('Kaydedilecek kelime boş olamaz.');

    try {
        const words = await getStoredWords();
        const key = normalizeWord(trimmed);
        const exists = words.some((row) => normalizeWord(row.word) === key);
        if (exists) {
            const existingRow = words.find((row) => normalizeWord(row.word) === key);
            if (isFlowCaptureRow({ videoSource })) {
                Object.assign(existingRow, {
                    sourceUrl: sourceUrl || existingRow.sourceUrl || '',
                    sourceSentence: sourceSentence || existingRow.sourceSentence || '',
                    videoSource,
                });
                await setStoredWords(words);
            }
            console.log(`"${trimmed}" zaten WordListener listesinde var.`);
            ikonAnimasyonu();
            return { alreadyExists: true, word: existingRow };
        }

        const isTranslationSuccessful = translationStatus === 'ok'
            || (!translationStatus && !!translation && translation !== 'Çeviri alınamadı');
        const meaning = isTranslationSuccessful ? translation : 'Çeviri alınamadı';
        const savedTranslationStatus = isTranslationSuccessful ? 'ok' : 'failed';
        // Extract domain from URL for cleaner display
        let domain = '';
        if (sourceUrl) {
            try {
                const urlObj = new URL(sourceUrl);
                domain = urlObj.hostname.replace(/^www\./, '');
            } catch {
                domain = sourceUrl;
            }
        }

        const newRow = {
            word: trimmed,
            meaning,
            example: EXAMPLE_FALLBACK,
            sourceUrl: sourceUrl || '',
            sourceSentence: sourceSentence || '',
            is_favorite: !!isFavorite,
            alternatives: alternatives || [],
            translationStatus: savedTranslationStatus,
            translationError: savedTranslationStatus === 'failed'
                ? (translationError || 'Çeviri servisi geçerli bir yanıt vermedi.')
                : '',
            translationFailedAt: savedTranslationStatus === 'failed' ? Date.now() : null,
            ...(videoSource && typeof videoSource === 'object' ? { videoSource } : {}),
            created_at: Date.now()
        };

        words.push(newRow);
        await setStoredWords(words);
        console.log(`"${trimmed}" WordListener'a kaydedildi (Favori: ${!!isFavorite}). Kaynak: ${domain || 'Bilinmiyor'}`);
        ikonAnimasyonu();
        void enrichSavedExample(trimmed);
        return { translationStatus: savedTranslationStatus, word: newRow };
    } catch (err) {
        console.error('WordListener kayıt hatası:', err);
        throw err;
    }
}

// 5. Minimalist İkon Animasyonu (Renk Değişimi)
function ikonAnimasyonu() {
    // İkonu Pembe (logopink.png) yap
    chrome.action.setIcon({
        path: "/icons/logopink.png"
    }, () => {
        if (chrome.runtime.lastError) {
            console.error("Pembe logo hatası:", chrome.runtime.lastError);
            return;
        }

        // 800 milisaniye sonra orijinal haline (logoicon.png) geri döndür
        setTimeout(() => {
            chrome.action.setIcon({
                path: "/icons/logoicon.png"
            }, () => {
                if (chrome.runtime.lastError) {
                    console.error("Orijinal logo hatası:", chrome.runtime.lastError);
                }
            });
        }, 800);
    });
}

// Helper to create or reuse an offscreen document for playing real Google TTS audio streams
async function playAudioViaOffscreen(text) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=en&client=tw-ob`;

    // Check if offscreen document already exists
    const contexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT']
    });

    if (contexts.length === 0) {
        // Create a new offscreen document
        await chrome.offscreen.createDocument({
            url: 'src/background/offscreen.html',
            reasons: ['AUDIO_PLAYBACK'],
            justification: 'Playing word pronunciation audio streams without webpage CSP restrictions'
        });
    }

    // Forward the audio URL to the offscreen document
    return chrome.runtime.sendMessage({
        action: 'playAudio',
        url: url
    });
}
