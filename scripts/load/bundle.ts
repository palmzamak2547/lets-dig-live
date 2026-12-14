import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { check, publicOrigin } from './network.ts'

// Produce a portable HTTP simulation in memory. Never archive a checkout
// or load provider settings to run a public, read-only gameplay check.
const output = 'work/live/load/players.mjs'
const result = await build({
  stdin: { contents: "import './scripts/load/soak.ts'", sourcefile: 'entry.ts', resolveDir: process.cwd(), loader: 'ts' },
  define: { __PLAYER_RUNNER__: 'true' },
  platform: 'node', target: 'node24', format: 'esm', bundle: true, write: false, minify: true, charset: 'utf8',
  legalComments: 'none', sourcemap: false, metafile: true, logLevel: 'silent',
})
check(result.outputFiles.length === 1, 'Expected one standalone program')
const file = result.outputFiles[0]
const graph = Object.values(result.metafile.outputs)[0]
for (const [path, row] of Object.entries(graph.inputs)) {
  if (!row.bytesInOutput) continue
  check(/^(?:scripts\/load\/(?:network|seat|game|soak)\.ts|src\/(?:core\/\w+\.ts|audio\/(?:score\.ts|paths\.ts|loading\.ts|lineEdits\.json)|chain\/(?:protocol|cache|codec)\.ts))$/.test(path),
    'Unexpected module in public runner')
}
check(graph.imports.every(item => item.external && /^node:(?:fs\/promises|timers\/promises|crypto|https|path|url|zlib)$/.test(item.path)),
  'Only built-in modules may remain')
check(!/127\.0\.0\.1|process\.env|\.local\b|\.env\b|private_key|api_key|bearer |sk_[\w-]{16,}|BEGIN [A-Z ]*PRIVATE KEY/i.test(file.text),
  'Unwanted private or local configuration in standalone program')
check(file.text.includes(publicOrigin), 'Missing target')
await mkdir('work/live/load', { recursive: true })
await writeFile(output, file.contents)
const syntax = spawnSync(process.execPath, ['--check', output], { windowsHide: true })
check(syntax.status === 0, 'Invalid standalone JavaScript')
const refusal = spawnSync(process.execPath, [output, publicOrigin + '/en'], { encoding: 'utf8', windowsHide: true })
check(refusal.status === 1 && refusal.stderr.includes('Expected the exact public game origin'), 'Missing origin guard')
console.log({ output, pid: process.pid, checks: [syntax.pid, refusal.pid], bytes: file.contents.length,
  sha256: createHash('sha256').update(file.contents).digest('hex') })
