/**
 * Quick smoke test for the configured translation proxy.
 * Usage: node scripts/check-translate-proxy.mjs
 *
 * Loads .env.local then .env (same order as Vite).
 */

import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function loadEnvFile(name) {
  const path = resolve(root, name)
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnvFile('.env')
loadEnvFile('.env.local')

const proxyUrl = (process.env.VITE_TRANSLATE_PROXY_URL || '/api/translate').replace(/\/$/, '')
const hasAzureKey = Boolean(process.env.AZURE_TRANSLATOR_KEY?.trim())
const isRelative = proxyUrl.startsWith('/')

console.log('Translation proxy check')
console.log('  VITE_TRANSLATE_PROXY_URL:', proxyUrl)
console.log('  AZURE_TRANSLATOR_KEY:', hasAzureKey ? 'set' : 'missing')
console.log('')

if (isRelative) {
  console.log('Relative URL — this only works while `npm run dev` is running.')
  console.log('Start the dev server, then re-run this script.')
  process.exit(hasAzureKey ? 0 : 1)
}

const endpoint = proxyUrl
const body = JSON.stringify({
  text: 'performance',
  sourceLanguage: 'English',
  targetLanguage: 'Turkish',
})

try {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    console.error('FAIL', response.status, payload.error || payload)
    process.exit(1)
  }
  console.log('OK', response.status)
  console.log('  provider:', payload.provider || 'unknown')
  console.log('  translation:', payload.translation)
  process.exit(0)
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.message : error)
  process.exit(1)
}
