# Flow Engine (V5.1)

Surface-independent subtitle engine used by WordListener Flow.

## Modules

| Module | File | Responsibility |
|---|---|---|
| Utils | `utils.js` | cue normalize, tokenize, active cue lookup |
| Alignment | `alignment.js` | playback-time cue alignment |
| Translation | `translation.js` | cue translation prefetch/cache/abort |
| Session | `session.js` | in-memory watch counters |
| Captions | `captions.js` | ingest parse + YouTube source adapter |

`index.js` exposes the shared facade as `WL.FlowEngine`. Overlay code (`flow.js`, `flow-ui.js`) consumes the facade, not the loose module names.

## Surfaces

- **V5.0 A (extension overlay)** — YouTube host + native CC nudge stay in `flow.js`; ingest/align/translate come from this engine
- **V5.2+ C (hybrid web)** — Watch history already lives on the web; a future web player can reuse this same facade

## Rule

Engine input/output/failure contracts stay independent from DOM overlay code (`flow-ui.js`, `flow.js`).
The YouTube page-bridge client is isolated inside `captions.js`; parsers and cue contracts do not know about overlay DOM.
