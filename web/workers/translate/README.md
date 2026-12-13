# WordListener Translate Worker

Cloudflare Worker that proxies translation (Azure → Google → MyMemory) and TTS without exposing API keys in the browser.

## Prerequisites

### 1. Azure Translator (recommended — same quality as extension)

1. Open [Azure Portal](https://portal.azure.com) → **Create a resource** → search **Translator**.
2. Choose **Translator** (Text Translation), create on **Free F0** tier.
3. After deploy: **Keys and Endpoint** → copy **Key 1** and **Location/Region** (e.g. `westeurope`).

### 2. Cloudflare account

Free tier is enough. Install deps from repo root: `npm install`.

## Deploy (first time)

Run these in a terminal (login opens a browser tab):

```bash
cd Word_Listener_Web
npx wrangler login
npx wrangler secret put AZURE_TRANSLATOR_KEY --config workers/translate/wrangler.toml
npx wrangler secret put AZURE_TRANSLATOR_REGION --config workers/translate/wrangler.toml
npm run worker:deploy
```

Copy the printed URL (e.g. `https://wordlistener-translate.<subdomain>.workers.dev`) into `.env.local`:

```
VITE_TRANSLATE_PROXY_URL=https://wordlistener-translate.<subdomain>.workers.dev
VITE_TTS_PROXY_URL=https://wordlistener-translate.<subdomain>.workers.dev/tts
```

Restart `npm run dev` and verify: `npm run check:translate`

**Without Azure secrets** the worker still deploys but uses Google/MyMemory only (weaker quality).

## Extension

Point the extension at the same worker URL:

```js
chrome.storage.sync.set({ translateProxyUrl: 'https://wordlistener-translate.<subdomain>.workers.dev' })
```

## Local dev without Worker

Use Vite's built-in proxy instead:

```
VITE_TRANSLATE_PROXY_URL=/api/translate
AZURE_TRANSLATOR_KEY=<your-azure-key>
AZURE_TRANSLATOR_REGION=westeurope
```

Run `npm run dev` — no Cloudflare needed.
