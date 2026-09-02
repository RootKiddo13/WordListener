import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const node = process.execPath

for (const script of ['build-listening-easy.mjs', 'build-listening-medium.mjs', 'build-listening-hard.mjs']) {
  const result = spawnSync(node, [join(root, script)], { stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
