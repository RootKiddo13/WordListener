# WordListener

Learn English vocabulary while you browse and watch. WordListener has two parts that work together:

- **Chrome extension** (`extension/`): select a word on any page or catch it in a YouTube subtitle and save it with its Turkish meaning, CEFR level, examples and synonyms.
- **Web app** (`web/`): the home for your words. Browse your library, study with spaced repetition and listening practice, review YouTube watch sessions, and sync across devices.

## Extension

Plain JavaScript on Manifest V3. No framework and no build step.

- **Save from anywhere.** Select a word and save it from the floating button, the context menu or `Alt+Shift+W`.
- **Quick Translate** (`Alt+T`). A Full or Compact translation panel with text-to-speech and one-click save.
- **WordListener Flow** (`Alt+Shift+F`). A YouTube overlay that reads the video's captions, aligns them to playback and translates them in sync. Words can be captured straight from the subtitles.
- **CEFR levels.** A packaged A1–C2 word database with frequency ranks.
- **Word details.** Detailed meaning, other meanings, synonyms and example sentences.
- **Organize and practice.** Tags, notes, search, manual ordering, a quiz and a match game.
- **Import / Export.** JSON, Markdown and PDF.

### Install (developer mode)

1. Clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.

It works out of the box with free translation endpoints.

## Web app

React 19 + TypeScript + Vite. Optional accounts and cloud sync use Supabase.

- **Library.** Search, filter, tag and star your words. Words saved in the extension are imported through a small, origin-restricted bridge.
- **Learning hub.** Study modes, spaced repetition, learning stats, thematic word packs and graded listening passages.
- **Watch sessions.** Review the YouTube sessions you watched with Flow.
- **Backup.** Import and export, including PDF.
- **PWA.** Installable, with a mobile layout.

### Run locally

```bash
npm run web:install
cp web/.env.example web/.env   # fill in the values you need; all are optional for local use
npm run web:dev                # http://localhost:5173
```

The extension only talks to the web app on allowed origins (see `WEB_APP_ORIGINS` in `extension/src/content/content-script.js`).

## Translation proxy (optional)

By default translation falls back to the public MyMemory API. For better quality, both parts can use a small proxy (`web/workers/translate`, a Cloudflare Worker, or the Vite dev server) that keeps an Azure Translator key on the server side. No key ever ships in the client. Order: cache → Azure proxy → MyMemory.

## Repository layout

```
extension/
  manifest.json          MV3 config: permissions, content scripts, keyboard commands
  src/
    background/          Service worker (save, context menu, commands, TTS) + offscreen audio page
    content/             Runs on web pages: selection UI, Quick Translate, web app bridge
    shared/              Translation chain
    flow/                YouTube Flow overlay, UI and page bridge
      engine/            Caption ingest, alignment, translation, session (no DOM)
    popup/               Popup: popup.html + styles.css
      core/              State, bootstrap, events, saved words, word data, theme
      features/          CEFR, search, translator, notes, tags, synonyms, quiz, match game, import/export
  icons/  data/words/  lib/  tests/
web/
  src/                   React app (components, library, study modes, sync, extension bridge)
  public/data/           Word catalog and listening passages
  workers/translate/     Cloudflare Worker translation proxy
  supabase/migrations/   Database schema (row level security on)
scripts/word-db/         Builds the shared word database for both extension and web
```

More detail: [Flow engine](extension/src/flow/engine/README.md) · [Word DB pipeline](scripts/word-db/README.md)

## Development

```bash
npm run test:extension               # extension tests (Node 18+)
npm run web:test                     # web tests (Vitest)
npm run web:build                    # type-check and build the web app
npm run build:word-db -- --deploy    # rebuild the word database for both parts
```

## Data sources and credits

The word database is built from these public sources:

- [SCOWL](https://github.com/rdeits/SCOWL-mirror): English word lists
- [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave: frequency lists from OpenSubtitles (CC BY-SA 4.0)
- [google-10000-english](https://github.com/first20hours/google-10000-english): common English words
- The Oxford 3000 word list (© Oxford University Press): read only at build time to adjust approximate CEFR levels. The list itself is not included in this repository.
- [Free Dictionary API](https://dictionaryapi.dev/) and [Datamuse](https://www.datamuse.com/api/): definitions and related words
- [MyMemory](https://mymemory.translated.net/): fallback translation
- [jsPDF](https://github.com/parallax/jsPDF) and jsPDF-AutoTable (MIT): PDF export

Each of these sources keeps its own license.

## License

The code is released under the [MIT License](LICENSE). Third-party data and libraries keep their own licenses (see above).
