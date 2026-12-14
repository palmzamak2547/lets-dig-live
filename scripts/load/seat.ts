import { firstHits } from '../../src/audio/loading.ts'
import { pageFor } from '../../src/chain/cache.ts'
import { address, type NetworkState } from '../../src/chain/protocol.ts'
import type { Lang } from '../../src/core/lines.ts'
import { Player } from './game.ts'
import { Device, type Monitor, check, metrics, publicObject, routes } from './network.ts'

const json = (data: Buffer) => JSON.parse(data.toString())
const discard = () => {}
type Cue = { id: string; url: string; loop: boolean; fallback: boolean }
type Boot = { version: string; paths: Record<string, string>; entries: string[] }
export function documentMap(data: Buffer, lang: Lang): Boot {
  const doc = data.toString()
  const version = doc.match(/\bdata-version="([a-f0-9]{20})"/)?.[1]
  check(version && doc.includes('<title>Let\'s Dig</title>') && doc.includes('lang="' + lang + '"'), 'wrong document')
  check(!doc.includes('__dig') && !doc.includes('data-stage="1"'), 'unexpected rehearsal controls')
  const table = doc.match(/\sdata-assets='([^']+)'/)?.[1]
  check(table, 'missing public object table')
  const paths = JSON.parse(table)
  for (const key of ['/audio/manifest.json', '/audio/aac.json', '/models/kubit.glb', '/models/echo-motion.glb']) {
    check(typeof paths?.[key] === 'string' && publicObject(paths[key]), 'invalid asset path')
  }
  const entries = [...doc.matchAll(/(?:src|href)="(\/assets\/[\w.-]+\.(?:js|css))"/g)].map(m => m[1])
  check(entries.some(v => v.endsWith('.js')) && entries.some(v => v.endsWith('.css')), 'missing entry')
  return { version, paths, entries }
}

export function hallState(data: Buffer) {
  const reply: NetworkState = json(data)
  if (reply.status === 'disabled') {
    check(['reserve', 'not-deployed', 'no-signer', 'daily-gas'].includes(reply.reason ?? '') &&
      !reply.hall && !reply.contract, 'invalid queue status')
    return reply.reason!
  }
  check(reply.status === 'online' && address(reply.contract) && pageFor(reply.contract, reply.hall, false),
    'Hall unavailable')
  return 'online'
}

/** Traverse the shipped entry modules rather than a hardcoded list of local
 * paths. The optional save exporter stays lazy. Each seat has its own cache. */
async function graph(boot: Boot, lang: Lang, device: Device) {
  const seen = new Set<string>()
  const queue = [...boot.entries]
  while (queue.length) {
    const url = queue.shift()!
    if (seen.has(url)) continue
    seen.add(url)
    check(seen.size <= 48, 'unexpected entry graph')
    await device.read(url, data => {
      if (!/\.(js|css)$/.test(url)) return
      for (const match of data.toString().matchAll(/(?:\.\/|\/?assets\/)([\w.-]+-[\w-]{8,16}\.(?:js|css|woff2|webp))\b/g)) {
        const name = match[1]
        if (name.startsWith('browser-') || lang === 'en' && name.includes('-thai-')) continue
        queue.push('/assets/' + name)
      }
    })
  }
  for (const key of ['main-', 'renderer-', 'impulse.worker-', 'foundry-']) {
    check([...seen].some(path => path.startsWith('/assets/' + key)), 'incomplete entry graph')
  }
  for (const file of ['/models/kubit.glb', '/models/echo-motion.glb']) await device.read(boot.paths[file], discard)
}

async function playback(boot: Boot, aac: boolean, device: Device) {
  const bank = await device.read(boot.paths['/audio/manifest.json'], data => {
    const { assets, version, rate, bpm } = json(data)
    check(version === 1 && rate === 48000 && bpm === 100 && assets, 'invalid playback index')
    const cues = Object.entries(assets) as [string, Cue][]
    check(cues.length >= 166 && cues.length <= 400, 'incomplete playback index')
    for (const [name, cue] of cues) {
      check(cue.id === name && cue.fallback === false && typeof cue.loop === 'boolean' &&
        /^\/audio\/[\w.]+\.[0-9a-f]{16}\.(?:ogg|flac)$/.test(cue.url) &&
        cue.url.startsWith('/audio/' + name + '.'), 'invalid playback cue')
    }
    return new Map(cues)
  })
  const replacements = aac && await device.read(boot.paths['/audio/aac.json'], data => {
    const { version, guard, gain, files } = json(data)
    check(version === 1 && guard === 2048 && gain === .6875 && files, 'invalid alternate index')
    for (const cue of bank.values()) {
      const path = files[cue.url]
      check(typeof path === 'string' && /^\/audio\/[\w.]+\.[0-9a-f]{16}\.m4a$/.test(path) &&
        path.startsWith('/audio/' + cue.id + '.'), 'missing alternate cue')
    }
    return files as Record<string, string>
  })
  const audio = new Map<string, string>()
  for (const [id, cue] of bank) audio.set(id, replacements ? replacements[cue.url] : cue.url)
  return audio
}

export class Seat {
  readonly player: Player
  readonly device: Device
  readonly lang: Lang
  readonly aac: boolean
  private bank!: Map<string, string>
  private loaded = new Set<string>()
  private queue: string[] = []
  private stream?: Promise<void>
  private watching?: Promise<void>
  private comparing?: Promise<void>
  private nextVersion = 180
  private nextHall = 120
  private visits = 0
  private hall = ''
  version = ''
  bootMs = 0

  constructor(readonly id: number, monitor: Monitor, fixturePort?: number) {
    this.lang = id % 2 ? 'en' : 'th'
    this.aac = (id % 5 === 1)
    this.device = new Device(monitor, this.lang, fixturePort)
    this.player = new Player(id, this.lang, key => this.enqueue(key))
  }

  async open() {
    const start = performance.now()
    const boot = await this.device.read(this.lang === 'th' ? '/' : '/en', data => documentMap(data, this.lang))
    this.version = boot.version
    this.bank = await playback(boot, this.aac, this.device)
    await graph(boot, this.lang, this.device)
    for (const name of firstHits) {
      const path = this.bank.get(name)
      check(path, 'missing opening cue')
      await this.device.read(path, discard)
      this.loaded.add(name)
    }
    this.bootMs = Math.round(performance.now() - start)
  }

  private async pollHall() {
    this.hall = await this.device.read(routes.hall, hallState)
  }
  private async compare() {
    await this.device.read(routes.version, data => {
      check(json(data).id === this.version, 'release changed during measurement')
    })
  }

  async begin() {
    await this.device.read(routes.session, discard)
    await this.device.read(routes.status, data => check(typeof json(data).enabled === 'boolean', 'bad audio status'))
    await this.pollHall()
    this.nextHall = this.hall === 'online' ? 18 : 120
    await this.compare()
  }

  private enqueue(name: string) {
    if (this.loaded.has(name)) return
    const path = this.bank.get(name)
    check(path, 'unknown cue')
    this.loaded.add(name)
    this.queue.push(path)
    // One stream per simulated player keeps the request burst below a
    // browser's ordinary prefetch fanout. Every device still fetches its files.
    if (!this.stream) this.stream = this.play().finally(() => { this.stream = undefined })
  }
  private async play() {
    while (this.queue.length) await this.device.read(this.queue.shift()!, discard).catch(discard)
  }

  advance(seconds: number) {
    this.player.advance(seconds)
    if (seconds >= 600) return
    if (!this.watching && (seconds >= this.nextHall || this.player.facts.hallVisits > this.visits)) {
      this.visits = this.player.facts.hallVisits
      this.watching = this.pollHall().catch(discard).finally(() => {
        this.nextHall = this.player.facts.gameSeconds + (this.hall === 'online' ? 18 : 120)
        this.watching = undefined
      })
    }
    if (!this.comparing && seconds >= this.nextVersion) {
      this.nextVersion += 180
      this.comparing = this.compare().catch(discard).finally(() => { this.comparing = undefined })
    }
  }

  async finish() {
    await Promise.all([this.stream, this.watching, this.comparing])
    this.device.close()
    const { facts, phases } = this.player
    const samples = this.device.samples
    const hallRequests = samples.filter(s => s.group === 'hall').length
    const versionChecks = samples.filter(s => s.group === 'version').length
    const audioRequests = samples.filter(s => s.group === 'audio').length
    const ok = !this.device.failures.length && facts.laps > 0 && facts.gameSeconds === 600 &&
      facts.picks >= facts.laps && facts.hallVisits >= facts.laps && phases.has('vista') && phases.has('birth') &&
      !this.queue.length && audioRequests >= 70 && audioRequests === this.loaded.size &&
      hallRequests >= 5 && versionChecks === 4
    return { player: this.id + 1, lang: this.lang, format: this.aac ? 'AAC' : 'primary', version: this.version, ok,
      coldGraphMs: this.bootMs, ...facts, phases: [...phases].sort(), hall: this.hall,
      hallRequests, versionChecks, audioRequests, ...metrics(samples),
      apiRequests: samples.filter(s => ['status', 'hall', 'session'].includes(s.group)).length,
      failures: this.device.failures.slice(0, 8) }
  }
}
