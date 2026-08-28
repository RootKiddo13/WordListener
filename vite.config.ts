import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { azureTranslateProxy } from './vite-translate-proxy.js'

export default defineConfig({
  plugins: [react(), azureTranslateProxy()],
})
