import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { azureTranslateProxy } from './vite-translate-proxy.js'

export default defineConfig({
  plugins: [react(), azureTranslateProxy()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|scheduler)\b/,
              priority: 20,
            },
            {
              name: 'supabase',
              test: /node_modules[\\/]@supabase[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
})
