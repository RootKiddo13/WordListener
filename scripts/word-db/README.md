# Word DB Pipeline

Build-time English word database for WordListener (extension + web).

## Quick start

```bash
# From Word_Listener repo root
npm run build:word-db -- --deploy

# Optional enrichment (top 10k by default)
npm run build:word-db -- --enrich --deploy

# Resume enrichment / custom limit
npm run build:word-db -- --enrich --enrich-limit 500 --deploy
```

## Outputs

- `data/words/` — extension runtime shards (`index.json` + `levels/*.json`)
- `../Word_Listener_Web/public/data/word-catalog.json` — web Explorer catalog
- `scripts/word-db/dist/words.db` — build-time SQLite (gitignored)

## Runtime

Extension loads via `WL.WordData` (`word-data.js`) → `WL.CEFR.loadWordsForLevel()`.
