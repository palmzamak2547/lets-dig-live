import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism, freemem } from 'node:os'
import { isAbsolute, relative, resolve } from 'node:path'
import { assertCopy } from '../writing.ts'
import { affected, files, signatures, slash, testInputs } from './selection.ts'

// This inner loop never replaces the full gate at commit or publication.
const start = performance.now()
const dir = 'work/live/speed'
mkdirSync(dir, { recursive: true })
const args = process.argv.slice(2)
const force = args.includes('--force')
const build = args.includes('--build')
const all = args.includes('--all')
const paths = args.filter(arg => !['--force', '--build', '--all'].includes(arg))
if (paths.some(path => path.startsWith('-'))) throw Error('Unknown fast check option')
const git = (...args: string[]) => execFileSync('git', [...args, '-z'], {
  encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
}).split('\0').filter(Boolean)

function changes() {
  if (paths.length) return paths.map(path => slash(relative('.', resolve(path))))
  try {
    return [...git('diff', '--name-only', '--no-renames', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')]
  } catch {
    if (all) return []
    throw Error('Pass changed files or --all outside a Git checkout')
  }
}
const changed = new Set(changes())
for (const path of changed) {
  if (isAbsolute(path) || path.startsWith('../')) throw Error('Use files in this workspace')
  if (!path || /(?:^|\/)\./.test(path) || /^(?:work|outputs|node_modules|dist|dist-public)\//.test(path)) {
    changed.delete(path)
    continue
  }
  if (/\.(?:md|m?[jt]sx?|css|html|svg|json|txt|sol|cmd)$/.test(path) &&
    path !== 'package-lock.json' && existsSync(path)) assertCopy(path, readFileSync(path, 'utf8'))
}

const run = (label: string, args: string[]) => new Promise<void>((done, fail) => {
  const t = performance.now()
  const child = spawn(process.execPath, args, {
    windowsHide: true, stdio: 'inherit', env: { ...process.env, LETSDIG_OFFLINE: '1' },
  })
  console.log({ label, pid: child.pid })
  child.once('error', fail)
  child.once('close', status => {
    console.log({ label, status, ms: Math.round(performance.now() - t) })
    if (status) fail(new Error(label + ' failed'))
    else if (status === null) fail(new Error(label + ' was interrupted'))
    else done()
  })
})
const load = (path: string): Record<string, string> => {
  try { return JSON.parse(readFileSync(path, 'utf8')) ?? {} } catch { return {} }
}
function save(path: string, data: Record<string, string>) {
  const temp = path + '.' + process.pid + '.tmp'
  writeFileSync(temp, JSON.stringify(data))
  renameSync(temp, path)
}

async function test() {
  const cache = dir + '/tests.json'
  const prior = load(cache)
  const inputs = testInputs()
  const hash = signatures()
  const tests: string[] = []
  const passed: Record<string, string> = {}
  for (const [name, paths] of inputs) {
    if (!all && !affected(changed, paths)) continue
    const next = hash([...paths, 'scripts/fast/selection.ts', 'scripts/fast/index.ts'])
    if (!force && prior[name] === next) continue
    passed[name] = next
    tests.push(name)
  }
  console.log({ changed: [...changed].length, selected: tests.length, total: inputs.size })
  if (!tests.length) return
  const workers = Math.max(1, Math.min(6, availableParallelism() - 1, Math.floor(freemem() / 2 ** 30)))
  await run('Tests', ['--import', 'tsx', '--test', '--test-concurrency=' + workers, ...tests])
  save(cache, { ...prior, ...passed })
}

async function bundle() {
  const cache = dir + '/vite.json'
  const prior = load(cache)
  const inputs = () => signatures()([
    ...files('src/**/*.*'), ...files('public/**/*.*'), ...files('scripts/release/*.ts'),
    'package-lock.json', 'vite.config.ts', 'scripts/strike-pack.ts', 'index.html', 'turntable.html',
  ])
  const input = inputs()
  const output = () => signatures()(files('dist/**/*.*'))
  if (!force && input === prior.input && existsSync('dist/index.html') && output() === prior.output) {
    console.log('Vite build reused')
    return
  }
  await run('Build', ['node_modules/vite/bin/vite.js', 'build'])
  if (inputs() === input) save(cache, { input, output: output() })
}

console.log({ pid: process.pid })
const motion = build || all || [...changed].some(p => /^(?:assets|scripts\/animation|tests\/animation|public\/models|src\/world\/motion)\//.test(p))
  || !['echo', 'kubit', 'echo-motion'].every(name => existsSync('public/models/' + name + '.glb'))
const results = await Promise.allSettled([
  run('Types', ['node_modules/typescript/bin/tsc', '--noEmit', '--incremental', '--tsBuildInfoFile', dir + '/types.tsbuildinfo']),
  (async () => {
    if (motion) await run('Motion', ['--import', 'tsx', 'scripts/animation/index.ts'])
    const tasks = await Promise.allSettled([test(), ...(build ? [bundle()] : [])])
    for (const task of tasks) if (task.status === 'rejected') throw task.reason
  })(),
])
for (const result of results) if (result.status === 'rejected') throw result.reason
console.log({ seconds: Math.round(performance.now() - start) / 1000, fullGateRequired: true })
