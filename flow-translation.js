(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowTranslation) return;

    function create(options = {}) {
        const lookAhead = Math.max(0, Number(options.lookAhead) || 3);
        const target = options.target || 'tr';
        const translations = new Map();
        const inFlight = new Map();
        let generation = 0;

        function get(cueId) {
            return translations.get(cueId) || null;
        }

        function clearLoading(cueId) {
            if (translations.get(cueId)?.status === 'loading') {
                translations.delete(cueId);
            }
        }

        function cancelPending() {
            generation += 1;
            for (const request of inFlight.values()) {
                request.controller?.abort();
            }
            inFlight.clear();
        }

        async function waitForProvider(requestGeneration) {
            for (let attempt = 0; attempt < 20; attempt += 1) {
                if (root.WL.Translate?.translate) return true;
                if (requestGeneration !== generation) return false;
                await new Promise((resolve) => root.setTimeout(resolve, 100));
            }
            return Boolean(root.WL.Translate?.translate);
        }

        function translateCue(cue) {
            if (!cue?.id || !cue.text) {
                return Promise.resolve({
                    cueId: cue?.id || '',
                    status: 'error',
                    translation: '',
                    error: 'Empty cue.'
                });
            }

            const stored = translations.get(cue.id);
            if (stored?.status === 'ready' || stored?.status === 'error') {
                return Promise.resolve(stored);
            }

            const existing = inFlight.get(cue.id);
            if (existing) return existing.promise;

            const requestGeneration = generation;
            const controller = typeof root.AbortController === 'function'
                ? new root.AbortController()
                : null;
            translations.set(cue.id, {
                cueId: cue.id,
                status: 'loading',
                translation: ''
            });

            const request = (async () => {
                if (!await waitForProvider(requestGeneration)) {
                    if (requestGeneration !== generation) {
                        clearLoading(cue.id);
                        return {
                            cueId: cue.id,
                            status: 'aborted',
                            translation: ''
                        };
                    }
                    const unavailable = {
                        cueId: cue.id,
                        status: 'error',
                        translation: '',
                        error: 'Translation engine unavailable.'
                    };
                    return unavailable;
                }
                if (requestGeneration !== generation) {
                    clearLoading(cue.id);
                    return {
                        cueId: cue.id,
                        status: 'aborted',
                        translation: ''
                    };
                }

                try {
                    const result = await root.WL.Translate.translate({
                        text: cue.text,
                        source: 'en',
                        target,
                        signal: controller?.signal
                    });

                    if (requestGeneration !== generation || result?.aborted) {
                        clearLoading(cue.id);
                        return {
                            cueId: cue.id,
                            status: 'aborted',
                            translation: ''
                        };
                    }

                    const translation = typeof result?.translation === 'string'
                        ? result.translation.trim()
                        : '';
                    const entry = result?.ok && translation
                        ? { cueId: cue.id, status: 'ready', translation }
                        : {
                            cueId: cue.id,
                            status: 'error',
                            translation: '',
                            error: result?.error || 'Translation unavailable.'
                        };
                    translations.set(cue.id, entry);
                    return entry;
                } catch (error) {
                    if (requestGeneration !== generation || error?.name === 'AbortError') {
                        clearLoading(cue.id);
                        return {
                            cueId: cue.id,
                            status: 'aborted',
                            translation: ''
                        };
                    }

                    const entry = {
                        cueId: cue.id,
                        status: 'error',
                        translation: '',
                        error: error?.message || 'Translation unavailable.'
                    };
                    translations.set(cue.id, entry);
                    return entry;
                }
            })();

            inFlight.set(cue.id, {
                promise: request,
                controller
            });
            request.finally(() => {
                if (inFlight.get(cue.id)?.promise === request) {
                    inFlight.delete(cue.id);
                }
            });
            return request;
        }

        async function prefetch(cues, activeIndex) {
            if (!Array.isArray(cues) || activeIndex < 0) return;
            const requestGeneration = generation;
            const end = Math.min(cues.length, activeIndex + lookAhead + 1);

            for (let index = activeIndex; index < end; index += 1) {
                if (requestGeneration !== generation) return;
                await translateCue(cues[index]);
            }
        }

        function reset() {
            cancelPending();
            translations.clear();
        }

        return Object.freeze({
            cancelPending,
            get,
            prefetch,
            reset,
            translateCue
        });
    }

    root.WL.FlowTranslation = Object.freeze({ create });
})(typeof globalThis !== 'undefined' ? globalThis : window);
