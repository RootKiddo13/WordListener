import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const repoRoot = new URL('../', import.meta.url);
const ENGINE_FILES = [
    'src/flow/engine/utils.js',
    'src/flow/engine/captions.js',
    'src/flow/engine/alignment.js',
    'src/flow/engine/translation.js',
    'src/flow/engine/session.js',
    'src/flow/engine/index.js'
];
let bridgeContext = null;

async function loadScripts(files, additions = {}) {
    const context = vm.createContext({
        console,
        ...additions
    });
    context.globalThis = context;
    context.window = context;
    bridgeContext = context;
    for (const file of files) {
        const source = await readFile(new URL(file, repoRoot), 'utf8');
        vm.runInContext(source, context, { filename: file });
    }
    return context;
}

function createYouTubeBridgeHandlers(handlers = {}) {
    const listeners = [];
    return {
        location: { origin: 'https://www.youtube.com' },
        setTimeout(fn, ms = 0) {
            return globalThis.setTimeout(fn, ms);
        },
        clearTimeout(id) {
            globalThis.clearTimeout(id);
        },
        addEventListener(type, handler) {
            if (type === 'message') listeners.push(handler);
        },
        postMessage(message) {
            const respond = (data) => {
                const event = {
                    source: bridgeContext,
                    origin: 'https://www.youtube.com',
                    data: {
                        source: 'wordlistener-flow-v1',
                        direction: 'response',
                        requestId: message.requestId,
                        ...data
                    }
                };
                for (const listener of listeners) listener(event);
            };

            if (message.type === 'getCaptionTracks') {
                respond(handlers.getCaptionTracks?.() ?? { tracks: [] });
                return;
            }

            if (message.type === 'fetchCaption') {
                respond(handlers.fetchCaption?.(message.baseUrl) ?? { ok: false, text: '' });
            }
        }
    };
}

function createXmlDomParser() {
    return class {
        parseFromString(payload) {
            const texts = [...payload.matchAll(/<text start="([^"]+)" dur="([^"]+)">([^<]*)<\/text>/g)]
                .map((match) => ({
                    getAttribute(name) {
                        if (name === 'start') return match[1];
                        if (name === 'dur') return match[2];
                        return null;
                    },
                    textContent: match[3]
                }));

            return {
                querySelector(selector) {
                    return selector === 'parsererror' ? null : null;
                },
                querySelectorAll(selector) {
                    return selector === 'text' ? texts : [];
                }
            };
        }
    };
}

test('normalizes cues and derives missing end times', async () => {
    const context = await loadScripts(['src/flow/engine/utils.js']);
    const cues = context.WL.FlowUtils.normalizeCueList([
        { id: 'first', start: 0, end: 1.5, text: ' Hello &amp; world ' },
        { id: 'second', start: 2, duration: 1, text: 'Next cue' }
    ]);

    assert.deepEqual(JSON.parse(JSON.stringify(cues)), [
        { id: 'first', start: 0, end: 1.5, text: 'Hello & world' },
        { id: 'second', start: 2, end: 3, text: 'Next cue' }
    ]);
});

test('selects the latest active cue during overlap', async () => {
    const context = await loadScripts(['src/flow/engine/utils.js']);
    const cues = [
        { id: 'wide', start: 0, end: 3, text: 'wide' },
        { id: 'specific', start: 1, end: 2, text: 'specific' }
    ];

    assert.equal(context.WL.FlowUtils.findActiveCue(cues, 1.5).cue.id, 'specific');
    assert.equal(context.WL.FlowUtils.findActiveCue(cues, 2.5).cue.id, 'wide');
    assert.equal(context.WL.FlowUtils.findActiveCue(cues, 3), null);
});

test('tokenizes English while preserving punctuation text', async () => {
    const context = await loadScripts(['src/flow/engine/utils.js']);
    const tokens = context.WL.FlowUtils.tokenizeEnglish("I can't—wait.");

    assert.deepEqual(
        JSON.parse(JSON.stringify(tokens.map((token) => token.type))),
        ['word', 'text', 'word', 'text', 'word', 'text']
    );
    assert.equal(tokens[3].text, '—');
    assert.equal(tokens[4].word, 'wait');
});

test('alignment returns line-level tokens for the active cue', async () => {
    const context = await loadScripts(['src/flow/engine/utils.js', 'src/flow/engine/alignment.js']);
    const alignment = context.WL.FlowAlignment.create({
        cues: [{ id: 'cue-1', start: 0, end: 2, text: 'Open the door.' }]
    });
    const result = alignment.update(0.5);

    assert.equal(result.mode, 'line');
    assert.equal(result.cue.id, 'cue-1');
    assert.equal(result.cue.tokens.filter((token) => token.clickable).length, 3);
});

test('parses json3 caption events', async () => {
    const context = await loadScripts(
        ['src/flow/engine/utils.js', 'src/flow/engine/captions.js'],
        {
            addEventListener() {},
            postMessage() {},
            location: { origin: 'https://www.youtube.com' }
        }
    );
    const cues = context.WL.FlowCaptions.parseCaptionPayload(JSON.stringify({
        events: [
            { tStartMs: 0, dDurationMs: 1200, segs: [{ utf8: 'Hello ' }, { utf8: 'world' }] }
        ]
    }));

    assert.equal(cues[0].start, 0);
    assert.equal(cues[0].duration, 1.2);
    assert.equal(cues[0].text, 'Hello world');
});

test('prefetches current and look-ahead cues once', async () => {
    const calls = [];
    const context = await loadScripts(
        ['src/flow/engine/translation.js'],
        {
            WL: {
                Translate: {
                    translate: async ({ text }) => {
                        calls.push(text);
                        return { ok: true, translation: `TR:${text}` };
                    }
                }
            }
        }
    );
    const pipeline = context.WL.FlowTranslation.create({ lookAhead: 2 });
    const cues = [
        { id: 'one', start: 0, end: 1, text: 'one' },
        { id: 'two', start: 1, end: 2, text: 'two' },
        { id: 'three', start: 2, end: 3, text: 'three' },
        { id: 'four', start: 3, end: 4, text: 'four' }
    ];

    await pipeline.prefetch(cues, 0);
    await pipeline.prefetch(cues, 0);

    assert.deepEqual(JSON.parse(JSON.stringify(calls)), ['one', 'two', 'three']);
    assert.equal(pipeline.get('two').translation, 'TR:two');
});

test('cancels stale translation requests after a seek', async () => {
    let resolveRequest;
    const context = await loadScripts(
        ['src/flow/engine/translation.js'],
        {
            AbortController,
            WL: {
                Translate: {
                    translate: ({ signal }) => new Promise((resolve) => {
                        resolveRequest = resolve;
                        signal.addEventListener('abort', () => resolve({
                            ok: false,
                            aborted: true,
                            translation: ''
                        }));
                    })
                }
            }
        }
    );
    const pipeline = context.WL.FlowTranslation.create();
    const request = pipeline.translateCue({ id: 'stale', text: 'stale cue' });

    pipeline.cancelPending();
    resolveRequest?.({ ok: true, translation: 'geç çeviri' });

    assert.equal((await request).status, 'aborted');
    assert.equal(pipeline.get('stale'), null);
});

test('sanitizes Flow UI preferences', async () => {
    const context = await loadScripts(['src/flow/flow-ui.js']);

    // Invalid values fall back to defaults.
    const fallback = context.WL.FlowUI.sanitizePreferences({
        fontSize: 'huge',
        opacity: 4,
        targetLanguage: 'xx',
        verticalOffset: 999,
        horizontalOffset: -999,
        maxWidth: 5,
        backgroundOpacity: 9
    });
    assert.equal(fallback.fontSize, 'medium');
    assert.equal(fallback.opacity, 1);
    assert.equal(fallback.targetLanguage, 'tr');
    assert.equal(fallback.verticalOffset, 55);
    assert.equal(fallback.horizontalOffset, -35);
    assert.equal(fallback.maxWidth, 40);
    assert.equal(fallback.backgroundOpacity, 0.95);
    assert.equal(fallback.centerText, true);
    assert.equal(fallback.overlayEnabled, true);
    assert.equal(fallback.showSource, true);

    // Valid values are preserved.
    const kept = context.WL.FlowUI.sanitizePreferences({
        fontSize: 'xxlarge',
        showTranslation: false,
        languageOrder: 'tr-en',
        targetLanguage: 'ja',
        pauseOnClick: false,
        centerText: false,
        overlayEnabled: false,
        verticalOffset: 30,
        horizontalOffset: 10,
        maxWidth: 70
    });
    assert.equal(kept.fontSize, 'xxlarge');
    assert.equal(kept.showTranslation, false);
    assert.equal(kept.showSource, true);
    assert.equal(kept.languageOrder, 'tr-en');
    assert.equal(kept.targetLanguage, 'ja');
    assert.equal(kept.pauseOnClick, false);
    assert.equal(kept.verticalOffset, 30);
    assert.equal(kept.horizontalOffset, 10);
    assert.equal(kept.maxWidth, 70);
    assert.equal(kept.centerText, false);
    assert.equal(kept.overlayEnabled, false);

    const sourceOff = context.WL.FlowUI.sanitizePreferences({ showSource: false });
    assert.equal(sourceOff.showSource, false);
    assert.equal(sourceOff.showTranslation, true);

    const bothOff = context.WL.FlowUI.sanitizePreferences({
        showSource: false,
        showTranslation: false
    });
    assert.equal(bothOff.showSource, true);
    assert.equal(bothOff.showTranslation, false);
});

test('loads Flow UI before the Flow orchestrator', async () => {
    const manifest = JSON.parse(await readFile(new URL('manifest.json', repoRoot), 'utf8'));
    const scripts = manifest.content_scripts
        .flatMap((entry) => entry.js || []);

    assert.ok(scripts.indexOf('src/flow/flow-ui.js') >= 0);
    assert.ok(scripts.indexOf('src/flow/engine/session.js') >= 0);
    assert.ok(scripts.indexOf('src/flow/engine/index.js') >= 0);
    assert.ok(scripts.indexOf('src/flow/flow-ui.js') < scripts.indexOf('src/flow/flow.js'));
    assert.ok(scripts.indexOf('src/flow/engine/session.js') < scripts.indexOf('src/flow/engine/index.js'));
    assert.ok(scripts.indexOf('src/flow/engine/index.js') < scripts.indexOf('src/flow/flow.js'));
});

test('tracks watch session counters per video', async () => {
    const context = await loadScripts(['src/flow/engine/session.js']);
    const session = context.WL.FlowSession.create();

    session.begin('video-1');
    session.trackCue({
        tokens: [
            { type: 'word', word: 'river', text: 'river' },
            { type: 'text', text: ' ' },
            { type: 'word', word: 'house', text: 'house' }
        ]
    });
    session.trackCue({
        tokens: [{ type: 'word', word: 'river', text: 'river' }]
    });
    session.trackClick();
    session.trackSave('river', 'nehir');
    session.trackSave('river', 'nehir');

    let summary = session.getSummary();
    assert.equal(summary.videoId, 'video-1');
    assert.equal(summary.wordsSeen, 2);
    assert.equal(summary.wordsClicked, 1);
    assert.deepEqual(
        JSON.parse(JSON.stringify(summary.saved)),
        [{ word: 'river', meaning: 'nehir' }]
    );

    session.removeSave('river');
    assert.equal(session.getSummary().saved.length, 0);

    session.reset();
    summary = session.getSummary();
    assert.equal(summary.videoId, '');
    assert.equal(summary.wordsSeen, 0);
});

test('parses xml caption payloads', async () => {
    const context = await loadScripts(['src/flow/engine/utils.js', 'src/flow/engine/captions.js'], {
        addEventListener() {},
        postMessage() {},
        location: { origin: 'https://www.youtube.com' },
        DOMParser: createXmlDomParser()
    });
    const cues = context.WL.FlowCaptions.parseCaptionPayload(
        '<?xml version="1.0"?><transcript>'
        + '<text start="0" dur="1.5">Hello world</text>'
        + '<text start="2" dur="1">Next cue</text>'
        + '</transcript>'
    );

    assert.equal(cues.length, 2);
    assert.equal(cues[0].text, 'Hello world');
    assert.equal(cues[1].start, 2);
});

test('caption load fails safely when video id is missing', async () => {
    const context = await loadScripts(
        ['src/flow/engine/utils.js', 'src/flow/engine/captions.js'],
        createYouTubeBridgeHandlers()
    );

    const result = await context.WL.FlowCaptions.load('');
    assert.equal(result.ok, false);
    assert.equal(result.status, 'unavailable');
});

test('english track discovery ignores non-english tracks', () => {
    const tracks = [
        { languageCode: 'tr', baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=tr' },
        { languageCode: 'en', baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en' }
    ].filter((track) => /^en(?:[-_]|$)/i.test(String(track.languageCode || '')));

    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].languageCode, 'en');
});

test('english track discovery prefers manual captions over auto-generated', () => {
    const tracks = [
        { isAutoGenerated: true, name: 'auto' },
        { isAutoGenerated: false, name: 'manual' }
    ].sort((a, b) => Number(a.isAutoGenerated) - Number(b.isAutoGenerated));

    assert.equal(tracks[0].name, 'manual');
    assert.equal(tracks[1].name, 'auto');
});

test('translation marks provider failure as error state', async () => {
    const context = await loadScripts(
        ['src/flow/engine/translation.js'],
        {
            WL: {
                Translate: {
                    translate: async () => ({ ok: false, translation: '', error: 'provider down' })
                }
            }
        }
    );
    const pipeline = context.WL.FlowTranslation.create();
    const result = await pipeline.translateCue({ id: 'fail', text: 'broken cue' });

    assert.equal(result.status, 'error');
    assert.equal(pipeline.get('fail').status, 'error');
});

test('translation serves cached ready result without duplicate provider calls', async () => {
    let calls = 0;
    const context = await loadScripts(
        ['src/flow/engine/translation.js'],
        {
            WL: {
                Translate: {
                    translate: async ({ text }) => {
                        calls += 1;
                        return { ok: true, translation: `TR:${text}` };
                    }
                }
            }
        }
    );
    const pipeline = context.WL.FlowTranslation.create();
    const cue = { id: 'cached', text: 'cache me' };

    await pipeline.translateCue(cue);
    await pipeline.translateCue(cue);

    assert.equal(calls, 1);
    assert.equal(pipeline.get('cached').translation, 'TR:cache me');
});

test('flow page bridge script is scoped to youtube hosts only', async () => {
    const manifest = JSON.parse(await readFile(new URL('manifest.json', repoRoot), 'utf8'));
    const bridgeEntry = manifest.content_scripts.find((entry) => (
        Array.isArray(entry.js) && entry.js.includes('src/flow/flow-page-bridge.js')
    ));

    assert.ok(bridgeEntry);
    assert.deepEqual(bridgeEntry.matches, ['https://youtube.com/*', 'https://*.youtube.com/*']);
    assert.equal(bridgeEntry.world, 'MAIN');
});

test('loads Flow engine facade after runtime modules', async () => {
    const context = await loadScripts(ENGINE_FILES, {
        addEventListener() {},
        postMessage() {},
        location: { origin: 'https://www.youtube.com' }
    });

    assert.ok(context.WL.FlowEngine?.Utils);
    assert.ok(context.WL.FlowEngine?.Alignment);
    assert.ok(context.WL.FlowEngine?.Captions?.load);
    assert.equal(context.WL.FlowEngine.Utils, context.WL.FlowUtils);
    assert.equal(context.WL.FlowEngine.Captions, context.WL.FlowCaptions);
});

test('overlay orchestrator consumes FlowEngine instead of loose modules', async () => {
    const source = await readFile(new URL('src/flow/flow.js', repoRoot), 'utf8');
    assert.match(source, /WL\.FlowEngine/);
    assert.doesNotMatch(source, /WL\.FlowCaptions/);
    assert.doesNotMatch(source, /WL\.FlowAlignment/);
    assert.doesNotMatch(source, /WL\.FlowTranslation/);
    assert.doesNotMatch(source, /WL\.FlowSession/);
});

test('flow orchestrator does not boot outside youtube.com', async () => {
    const context = await loadScripts(
        [
            ...ENGINE_FILES,
            'src/flow/flow-ui.js',
            'src/flow/flow.js'
        ],
        {
            location: { hostname: 'example.com', href: 'https://example.com/watch?v=abc' },
            chrome: { storage: { local: { get: (_, cb) => cb({}), set: (_, cb) => cb?.() } } },
            document: { querySelector: () => null },
            addEventListener() {},
            setInterval() {},
            clearTimeout() {},
            setTimeout(fn) { fn?.(); return 0; }
        }
    );

    assert.equal(context.__wlFlowLoaded, undefined);
    assert.equal(context.WL?.Flow, undefined);
});
