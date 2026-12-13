(function (root) {
    'use strict';

    root.WL = root.WL || {};
    if (root.WL.FlowAlignment) return;

    function create(captionDocument) {
        const cues = Array.isArray(captionDocument?.cues)
            ? captionDocument.cues
            : [];
        let activeId = null;

        function update(currentTime) {
            const match = root.WL.FlowUtils.findActiveCue(cues, currentTime);
            const nextId = match?.cue?.id || null;
            const changed = nextId !== activeId;
            activeId = nextId;

            if (!match) {
                return {
                    changed,
                    index: -1,
                    cue: null,
                    mode: 'line'
                };
            }

            return {
                changed,
                index: match.index,
                cue: {
                    ...match.cue,
                    tokens: root.WL.FlowUtils.tokenizeEnglish(match.cue.text)
                },
                mode: 'line'
            };
        }

        function reset() {
            activeId = null;
        }

        return Object.freeze({
            get cues() {
                return cues;
            },
            reset,
            update
        });
    }

    root.WL.FlowAlignment = Object.freeze({ create });
})(typeof globalThis !== 'undefined' ? globalThis : window);
