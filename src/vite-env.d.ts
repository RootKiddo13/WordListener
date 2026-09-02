/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TRANSLATE_PROXY_URL?: string
  readonly VITE_TTS_PROXY_URL?: string
  readonly VITE_PUBLIC_SITE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
