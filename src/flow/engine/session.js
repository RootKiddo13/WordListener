(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowSession) return;

    function create() {
        let videoId = '';
        let startedAt = 0;
        let clickCount = 0;
        const seenWords = new Set();
        const savedWords = [];

        function begin(nextVideoId) {
            videoId = String(nextVideoId || '');
            startedAt = videoId ? Date.now() : 0;
            clickCount = 0;
            seenWords.clear();
            savedWords.length = 0;
        }

        function trackCue(cue) {
            if (!videoId || !cue) return;
            const tokens = Array.isArray(cue.tokens) ? cue.tokens : [];
            for (const token of tokens) {
                if (token?.type === 'word' && token.word) {
                    seenWords.add(token.word);
                }
            }
        }

        function trackClick() {
            if (videoId) clickCount += 1;
        }

        function trackSave(word, meaning = '') {
            if (!videoId || !word) return;
            if (savedWords.some((entry) => entry.word === word)) return;
            savedWords.push({ word, meaning: meaning || '' });
        }

        function removeSave(word) {
            const index = savedWords.findIndex((entry) => entry.word === word);
            if (index >= 0) savedWords.splice(index, 1);
        }

        function getSummary() {
            return {
                videoId,
                startedAt,
                wordsSeen: seenWords.size,
                wordsClicked: clickCount,
                saved: savedWords.map((entry) => ({ ...entry }))
            };
        }

        function reset() {
            begin('');
        }

        return Object.freeze({
            begin,
            getSummary,
            removeSave,
            reset,
            trackClick,
            trackCue,
            trackSave
        });
    }

    root.WL.FlowSession = Object.freeze({ create });
})(typeof globalThis !== 'undefined' ? globalThis : window);
