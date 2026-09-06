(function (root) {
    'use strict';

    /**
     * V5.1 shared subtitle engine facade.
     * Surface adapters (extension overlay, future web viewer) consume this API.
     */
    root.WL = root.WL || {};
    if (root.WL.FlowEngine) return;

    root.WL.FlowEngine = Object.freeze({
        Utils: root.WL.FlowUtils,
        Alignment: root.WL.FlowAlignment,
        Translation: root.WL.FlowTranslation,
        Session: root.WL.FlowSession,
        Captions: root.WL.FlowCaptions
    });

    // Backward-compatible aliases while extension surfaces migrate.
    if (root.WL.FlowUtils && !root.WL.FlowEngineUtils) {
        root.WL.FlowEngineUtils = root.WL.FlowUtils;
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
