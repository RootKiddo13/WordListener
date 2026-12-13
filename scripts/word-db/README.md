# Word DB Pipeline

Build-time English word database for WordListener (extension + web).

## Quick start

```bash
# From the repository root
npm run build:word-db -- --deploy

# Optional enrichment (top 10k by default)
npm run build:word-db -- --enrich --deploy

# Resume enrichment / custom limit
npm run build:word-db -- --enrich --enrich-limit 500 --deploy
```

## Outputs

- `extension/data/words/` — extension runtime shards (`index.json` + `levels/*.json`)
- `web/public/data/word-catalog.json` + `web/public/data/words/` — web Explorer catalog
- `scripts/word-db/dist/words.db` — build-time SQLite (gitignored)

## Runtime

Extension loads via `WL.WordData` (`word-data.js`) → `WL.CEFR.loadWordsForLevel()`.
