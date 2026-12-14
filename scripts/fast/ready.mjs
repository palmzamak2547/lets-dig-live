// Run from a checkout, including before tsx and dev dependencies exist.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import console from 'node:console'
import { join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { dependencyKey, matches } from './dependencies.ts'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const dir = 'work/live/speed'
const installed = 'node_modules/.package-lock.json'
const manifest = 'package-lock.json'

function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', windowsHide: true })
  console.log({ pid: result.pid, status: result.status })
  if (result.error || result.status !== 0) throw Error('Setup failed')
}

async function ready() {
  const args = process.argv.slice(2)
  if (args.some(flag => !['--install', '--browsers'].includes(flag))) throw Error('Unknown setup option')
  const pkg = read('package.json'), lock = read(manifest)
  const key = dependencyKey(pkg, lock)
  const stamp = join(dir, 'deps.json')
  let snapshot
  const check = () => {
    try {
      const tree = read(installed).packages
      if (!matches(lock.packages, tree)) return false
      for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        if (hash(pkg[group]) !== hash(lock.packages[''][group])) return false
      }
      snapshot = JSON.stringify({ key, installed: hash(tree) })
      if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== snapshot) {
        for (const [path, entry] of Object.entries(tree)) {
          if (read(join(path, 'package.json')).version !== entry.version) return false
        }
      }
      return true
    } catch { return false }
  }
  const hit = check()
  if (!hit) {
    if (!args.includes('--install')) throw Error('Dependencies do not match. Use npm run ready -- --install')
    if (!process.env.npm_execpath) throw Error('Run through npm')
    run([process.env.npm_execpath, 'ci', '--include=dev', '--prefer-offline', '--no-audit', '--no-fund'])
    if (!check()) throw Error('The new dependency tree failed validation')
  }
  mkdirSync(dir, { recursive: true })
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== snapshot) writeFileSync(stamp, snapshot)
  console.log({ pid: process.pid, dependencies: hit ? 'reused' : 'installed', key: key.slice(0, 12) })
  if (args.includes('--browsers')) {
    const engines = ['chromium', 'firefox', 'webkit']
    const playwright = await import('playwright-core')
    const pins = read('node_modules/playwright-core/browsers.json')
    const registry = playwright.chromium.executablePath().replace(/[\\/]chromium-\d+[\\/].*$/, '')
    const shell = pins.browsers.find(b => b.name === 'chromium-headless-shell')
    const marker = join(registry, 'chromium_headless_shell-' + shell.revision, 'INSTALLATION_COMPLETE')
    const missing = () => engines.filter(engine => !existsSync(playwright[engine].executablePath()) ||
      (engine === 'chromium' && !existsSync(marker)))
    const needed = missing()
    if (needed.length) run(['node_modules/playwright-core/cli.js', 'install', ...needed])
    if (missing().length) throw Error('Missing pinned browser executables')
    console.log({ browsers: engines, installed: needed, key: hash(pins).slice(0, 12) })
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await ready()
