(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowCaptions) return;

    const CHANNEL = 'wordlistener-flow-v1';
    let requestId = 0;
    const pendingRequests = new Map();

    function requestPage(type, payload = {}, timeoutMs = 8000) {
        return new Promise((resolve, reject) => {
            const id = `flow-${Date.now()}-${requestId += 1}`;
            const timeout = root.setTimeout(() => {
                pendingRequests.delete(id);
                reject(new Error('YouTube page bridge timed out.'));
            }, timeoutMs);

            pendingRequests.set(id, {
                resolve: (value) => {
                    root.clearTimeout(timeout);
                    resolve(value);
                },
                reject: (error) => {
                    root.clearTimeout(timeout);
                    reject(error);
                }
            });

            root.postMessage({
                source: CHANNEL,
                direction: 'request',
                requestId: id,
                type,
                ...payload
            }, root.location.origin);
        });
    }

    root.addEventListener('message', (event) => {
        const message = event.data;
        if (
            event.source !== root
            || event.origin !== root.location.origin
            || message?.source !== CHANNEL
            || message.direction !== 'response'
        ) return;

        const pending = pendingRequests.get(message.requestId);
        if (!pending) return;
        pendingRequests.delete(message.requestId);
        pending.resolve(message);
    });

    function parseJson(value) {
        if (value && typeof value === 'object') return value;
        if (typeof value !== 'string' || !value.trim()) return null;
        try {
            return JSON.parse(value);
        } catch {
            return null;
        }
    }

    function segmentText(segments) {
        if (!Array.isArray(segments)) return '';
        return segments
            .map((segment) => typeof segment?.utf8 === 'string' ? segment.utf8 : '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function segmentWords(segments, eventStart) {
        if (!Array.isArray(segments)) return undefined;
        const words = segments
            .map((segment) => {
                const text = typeof segment?.utf8 === 'string'
                    ? segment.utf8.replace(/\s+/g, ' ').trim()
                    : '';
                const offset = Number(segment?.tOffsetMs);
                const duration = Number(segment?.tDurationMs);
                if (!text || !Number.isFinite(offset) || !Number.isFinite(duration) || duration <= 0) {
                    return null;
                }
                return {
                    start: eventStart + offset / 1000,
                    end: eventStart + (offset + duration) / 1000,
                    text
                };
            })
            .filter(Boolean);

        return words.length ? words : undefined;
    }

    function parseJson3(payload) {
        const events = Array.isArray(payload?.events) ? payload.events : [];
        if (!events.length) return null;

        const cues = events
            .map((event, index) => {
                const start = Number(event?.tStartMs) / 1000;
                const duration = Number(event?.dDurationMs) / 1000;
                const text = segmentText(event?.segs);
                if (!Number.isFinite(start) || !text) return null;

                const words = segmentWords(event.segs, start);
                return {
                    id: `cue-${index}`,
                    start,
                    ...(Number.isFinite(duration) && duration > 0 ? { duration } : {}),
                    text,
                    ...(words ? { words } : {})
                };
            })
            .filter(Boolean);

        return cues.length ? cues : null;
    }

    function parseXml(payload) {
        if (typeof root.DOMParser !== 'function' || typeof payload !== 'string') return null;
        const document = new root.DOMParser().parseFromString(payload, 'text/xml');
        if (document.querySelector('parsererror')) return null;

        const cues = Array.from(document.querySelectorAll('text'))
            .map((node, index) => {
                const start = Number(node.getAttribute('start'));
                const duration = Number(node.getAttribute('dur'));
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
                if (!Number.isFinite(start) || !text) return null;

                return {
                    id: `cue-${index}`,
                    start,
                    ...(Number.isFinite(duration) && duration > 0 ? { duration } : {}),
                    text
                };
            })
            .filter(Boolean);

        return cues.length ? cues : null;
    }

    function parseCaptionPayload(rawPayload) {
        const json = parseJson(rawPayload);
        return parseJson3(json) || parseXml(rawPayload) || [];
    }

    function englishTracks(tracks) {
        return (Array.isArray(tracks) ? tracks : [])
            .filter((track) => /^en(?:[-_]|$)/i.test(String(track?.languageCode || '')))
            .sort((a, b) => Number(a.isAutoGenerated) - Number(b.isAutoGenerated));
    }

    async function load(videoId) {
        if (!videoId) {
            return { ok: false, status: 'unavailable', reason: 'missing-video-id' };
        }

        let trackResult;
        try {
            trackResult = await requestPage('getCaptionTracks');
        } catch (error) {
            return {
                ok: false,
                status: 'unavailable',
                reason: error?.message || 'caption-track-discovery-failed'
            };
        }

        const tracks = englishTracks(trackResult?.tracks).filter((track) => {
            try {
                const trackVideoId = new URL(track.baseUrl).searchParams.get('v');
                return !trackVideoId || trackVideoId === videoId;
            } catch {
                return false;
            }
        });
        if (!tracks.length) {
            return { ok: false, status: 'unavailable', reason: 'no-english-track' };
        }

        for (const track of tracks) {
            try {
                const payload = await requestPage('fetchCaption', { baseUrl: track.baseUrl });
                if (!payload?.ok || typeof payload.text !== 'string') continue;

                const cues = root.WL.FlowUtils.normalizeCueList(parseCaptionPayload(payload.text));
                if (!cues.length) continue;

                return {
                    ok: true,
                    videoId,
                    language: 'en',
                    isAutoGenerated: Boolean(track.isAutoGenerated),
                    trackName: track.name || '',
                    cues
                };
            } catch {
                // Try the next English track, usually the auto-generated fallback.
            }
        }

        return { ok: false, status: 'unavailable', reason: 'caption-fetch-failed' };
    }

    root.WL.FlowCaptions = Object.freeze({
        load,
        parseCaptionPayload,
        requestPage
    });
})(typeof globalThis !== 'undefined' ? globalThis : window);
