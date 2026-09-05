(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowUtils) return;

    const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;

    function decodeText(value) {
        const text = String(value || '');
        if (typeof document === 'undefined') {
            return text
                .replace(/&amp;/gi, '&')
                .replace(/&lt;/gi, '<')
                .replace(/&gt;/gi, '>')
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/gi, "'");
        }

        const textarea = document.createElement('textarea');
        textarea.innerHTML = text;
        return textarea.value;
    }

    function cleanText(value) {
        return decodeText(value)
            .replace(/\s+/g, ' ')
            .trim();
    }

    function toFiniteNumber(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function normalizeCueList(rawCues) {
        if (!Array.isArray(rawCues)) return [];

        const entries = rawCues
            .map((raw, index) => {
                const start = toFiniteNumber(raw?.start);
                const explicitEnd = toFiniteNumber(raw?.end);
                const duration = toFiniteNumber(raw?.duration);
                return {
                    id: String(raw?.id || `cue-${index}`),
                    start,
                    end: explicitEnd ?? (start !== null && duration !== null ? start + duration : null),
                    text: cleanText(raw?.text),
                    words: Array.isArray(raw?.words) ? raw.words : undefined,
                    sourceIndex: index
                };
            })
            .filter((cue) => cue.start !== null && cue.text)
            .sort((a, b) => a.start - b.start || a.sourceIndex - b.sourceIndex);

        const normalized = [];
        for (let index = 0; index < entries.length; index += 1) {
            const cue = entries[index];
            const nextStart = entries[index + 1]?.start;
            const end = cue.end ?? (
                nextStart !== undefined && nextStart > cue.start
                    ? nextStart
                    : cue.start + 2
            );

            if (!Number.isFinite(end) || end <= cue.start) continue;

            normalized.push({
                id: cue.id,
                start: cue.start,
                end,
                text: cue.text,
                ...(cue.words ? { words: cue.words } : {})
            });
        }

        return normalized;
    }

    function normalizeWord(value) {
        return String(value || '')
            .trim()
            .toLocaleLowerCase('en-US');
    }

    function isWordToken(value) {
        const text = String(value || '');
        const match = text.match(WORD_PATTERN);
        return match?.[0] === text;
    }

    function tokenizeEnglish(value) {
        const text = String(value || '');
        const tokens = [];
        let cursor = 0;
        WORD_PATTERN.lastIndex = 0;

        for (const match of text.matchAll(WORD_PATTERN)) {
            const start = match.index ?? cursor;
            if (start > cursor) {
                tokens.push({ type: 'text', text: text.slice(cursor, start) });
            }

            tokens.push({
                type: 'word',
                text: match[0],
                word: normalizeWord(match[0]),
                clickable: true
            });
            cursor = start + match[0].length;
        }

        if (cursor < text.length) {
            tokens.push({ type: 'text', text: text.slice(cursor) });
        }

        return tokens;
    }

    function findActiveCue(cues, currentTime) {
        if (!Array.isArray(cues) || !cues.length || !Number.isFinite(currentTime)) {
            return null;
        }

        let low = 0;
        let high = cues.length - 1;
        let candidate = -1;

        while (low <= high) {
            const middle = Math.floor((low + high) / 2);
            if (cues[middle].start <= currentTime) {
                candidate = middle;
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }

        for (let index = candidate; index >= 0 && cues[index].start <= currentTime; index -= 1) {
            if (currentTime < cues[index].end) {
                return { index, cue: cues[index] };
            }
        }

        return null;
    }

    root.WL.FlowUtils = Object.freeze({
        cleanText,
        findActiveCue,
        isWordToken,
        normalizeCueList,
        normalizeWord,
        tokenizeEnglish
    });
})(typeof globalThis !== 'undefined' ? globalThis : window);
