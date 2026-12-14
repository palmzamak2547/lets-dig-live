import { createHash } from 'node:crypto'
import { Agent as HttpAgent, request as http, type IncomingHttpHeaders } from 'node:http'
import { Agent as HttpsAgent, request as https } from 'node:https'
import { extname } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import type { Lang } from '../../src/core/lines.ts'
import { completeTrack } from '../../src/audio/paths.ts'

// The standalone build excludes the loopback transport and fixture entry.
declare const __PLAYER_RUNNER__: boolean
export const publicOrigin = 'https://lets-dig.palmzamak2547.workers.dev'
export const routes = {
  session: '/api/session',
  status: '/api/audio/status',
  hall: '/api/chain/hall?page=0&check=&anchor=0&inspect=',
  version: '/version.json',
} as const

class Fault extends Error {}
export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Fault(reason)
}
export const reason = (e: unknown) => e instanceof Fault ? e.message :
  e instanceof SyntaxError ? 'invalid JSON' : e instanceof Error && e.name === 'AbortError' ? 'timeout' : 'transport'
export function target(args: string[]) {
  check(args.length === 1 && [publicOrigin, publicOrigin + '/'].includes(args[0]), 'Expected the exact public game origin')
  return publicOrigin
}

const byExt: Record<string, [string, RegExp]> = {
  '.js': ['scripts', /^(?:text|application)\/javascript$/],
  '.css': ['styles', /^text\/css$/], '.woff2': ['fonts', /^font\/woff2$/],
  '.webp': ['textures', /^image\/webp$/],
  '.glb': ['models', /^(?:model\/gltf-binary|application\/octet-stream)$/],
  '.ogg': ['audio', /^(?:audio|application)\/ogg$/],
  '.flac': ['audio', /^audio\/(?:x-)?flac$/],
  '.m4a': ['audio', /^audio\/(?:mp4|x-m4a)$/],
  '.json': ['audioIndex', /^application\/json$/],
}
// A player only needs these content-addressed objects. Never follow an
// absolute URI found inside a document, or ask the API for an asset.
export function publicObject(path: string) {
  return /^\/assets\/[\w.-]+-[\w-]{8,16}\.(?:js|css|webp|woff2)$/.test(path) ||
    /^\/models\/(?:kubit|echo-motion)\.[\da-f]{16}\.glb$/.test(path) ||
    /^\/audio\/[\w.]+\.[\da-f]{16}\.(?:json|ogg|flac|m4a)$/.test(path)
}
export function groupFor(path: string) {
  if (path === '/' || path === '/en') return 'document'
  for (const [name, value] of Object.entries(routes)) if (path === value) return name
  const entry = byExt[extname(path)]
  check(publicObject(path) && entry, 'unexpected resource')
  return entry[0]
}

const digest = (body: Buffer | string) => createHash('sha256').update(body).digest('hex')
const cap = 4 * 1024 * 1024
export function validate(path: string, bytes: Buffer, headers: IncomingHttpHeaders) {
  const kind = groupFor(path)
  if (kind === 'session') { check(!bytes.length, 'session body'); return }
  const mime = headers['content-type']?.split(';')[0].trim().toLowerCase()
  check(bytes.length && mime, 'empty response')
  if (kind === 'document') { check(mime === 'text/html', 'HTML type'); return }
  if (path.startsWith('/api/') || path === routes.version) {
    check(mime === 'application/json', 'JSON type')
    return
  }
  const ext = extname(path)
  check(byExt[ext][1].test(mime), 'asset type')
  check(/\bimmutable\b/i.test(headers['cache-control'] ?? ''), 'immutable cache missing')
  const stamp = path.match(/\.([a-f0-9]{16})\.[a-z0-9]+$/)?.[1]
  if (stamp) check(digest(bytes).startsWith(stamp), 'asset digest')
  const magic = bytes.toString('ascii', 0, 4)
  switch (ext) {
    case '.glb': check(bytes.length >= 20 && magic === 'glTF' && bytes.readUInt32LE(4) === 2 &&
      bytes.readUInt32LE(8) === bytes.length, 'model contents'); break
    case '.ogg': check(magic === 'OggS', 'Ogg contents'); break
    case '.flac': check(magic === 'fLaC', 'FLAC contents'); break
    case '.m4a': check(bytes.toString('ascii', 4, 8) === 'ftyp', 'AAC contents'); break
    case '.webp': check(magic === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP', 'WebP contents'); break
    case '.woff2': check(magic === 'wOF2', 'font contents'); break
    case '.css': check(bytes.includes('{') && !bytes.includes('<html'), 'style contents'); break
    case '.js': check(bytes.length > 60 && !/^\s*</.test(bytes.toString('utf8', 0, 128)), 'script contents'); break
    case '.json': JSON.parse(bytes.toString()); break
  }
}

type Sample = { group: string; ms: number; status: number; wire: number; decoded: number; failure?: string }
export const metrics = (values: Sample[]) => {
  const times = values.map(s => s.ms).sort((a, b) => a - b)
  const p = (fraction: number) => +(times[Math.max(0, Math.ceil(times.length * fraction) - 1)] ?? 0).toFixed(1)
  return {
    requests: values.length, failed: values.filter(s => s.failure).length, p50ms: p(.5), p95ms: p(.95), maxMs: p(1),
    transferredBodyBytes: values.reduce((n, s) => n + s.wire, 0), decodedBytes: values.reduce((n, s) => n + s.decoded, 0),
  }
}

export class Monitor {
  api = 0
  active = 0
  maxRequests = 0
  private assets = new Map<string, string>()
  private publicFiles = new Map<string, string>()
  private jars = new Set<string>()
  readonly samples: Sample[] = []
  claim(cookie: string) {
    const fingerprint = digest(cookie)
    check(!this.jars.has(fingerprint), 'shared device cookie')
    this.jars.add(fingerprint)
  }
  confirm(path: string, body: Buffer) {
    const sha = digest(body)
    if (publicObject(path)) {
      check(!this.assets.has(path) || this.assets.get(path) === sha, 'immutable content changed')
      this.assets.set(path, sha)
    }
    this.publicFiles.set(path, sha)
  }
  summary() {
    const groups = new Set(this.samples.map(s => s.group))
    const statuses: Record<string, number> = {}
    for (const s of this.samples) statuses[s.status] = (statuses[s.status] ?? 0) + 1
    return { ...metrics(this.samples), apiRequests: this.api, distinctDeviceCookies: this.jars.size,
      peakConcurrentRequests: this.maxRequests, distinctImmutableFiles: this.assets.size, statuses,
      sha256: Object.fromEntries([...this.publicFiles.entries()].sort()),
      groups: Object.fromEntries([...groups].sort().map(g => [g, metrics(this.samples.filter(s => s.group === g))])) }
  }
}

/** A separate connection pool and in-memory cookie jar per simulated player.
 * Only the anonymous play counter can POST. No redirects, dynamic hostnames,
 * third party requests or writes to any audio or chain route. */
export class Device {
  readonly samples: Sample[] = []
  readonly failures: string[] = []
  private readonly agent: HttpsAgent | HttpAgent
  private readonly origin: string
  private cookie?: string

  constructor(private monitor: Monitor, private lang: Lang, private fixturePort?: number) {
    if (fixturePort !== undefined) check(Number.isInteger(fixturePort) && fixturePort > 0 && fixturePort < 65536, 'local port')
    this.origin = typeof __PLAYER_RUNNER__ === 'undefined' && fixturePort ? 'https://127.0.0.1:' + fixturePort : publicOrigin
    const Pool = typeof __PLAYER_RUNNER__ === 'undefined' && fixturePort ? HttpAgent : HttpsAgent
    this.agent = new Pool({ keepAlive: true, maxSockets: 3, maxFreeSockets: 2 })
  }

  private acceptCookie(headers: IncomingHttpHeaders) {
    const name = typeof __PLAYER_RUNNER__ === 'undefined' && this.fixturePort ? '__Secure-ld=' : '__Host-ld='
    const value = headers['set-cookie']?.find(v => v.startsWith(name))
    if (!value) return
    check(/;\s*Secure(?:;|$)/i.test(value) && /;\s*HttpOnly(?:;|$)/i.test(value), 'unsafe device cookie')
    const next = value.split(';')[0]
    check(next.length > 24 && next.length < 1024 && !/\s/.test(next), 'invalid device cookie')
    if (!this.cookie) this.monitor.claim(next)
    else check(this.cookie === next, 'lost device cookie')
    this.cookie = next
  }

  async read<T>(path: string, parse: (bytes: Buffer) => T): Promise<T> {
    const group = groupFor(path)
    const api = path.startsWith('/api/')
    if (api) check(++this.monitor.api <= 1000, 'API request budget')
    const start = performance.now()
    const row: Sample = { group, ms: 0, status: 0, wire: 0, decoded: 0 }
    this.monitor.maxRequests = Math.max(this.monitor.maxRequests, ++this.monitor.active)
    try {
      const post = path === routes.session
      const body = post ? JSON.stringify({ kind: 'start' }) : undefined
      const headers = {
        'Accept-Encoding': 'br, gzip', 'Accept-Language': this.lang === 'th' ? 'th-TH' : 'en-US',
        'User-Agent': 'LetsDig-ReleaseCheck', 'Sec-Fetch-Site': 'same-origin',
        Origin: this.origin, Referer: this.origin + (this.lang === 'en' ? '/en' : '/'),
        ...(api && this.cookie ? { Cookie: this.cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
      }
      const signal = AbortSignal.timeout(api ? 8_000 : 22_000)
      const response = await new Promise<import('node:http').IncomingMessage>((done, fail) => {
        const options = { path, headers, signal, method: post ? 'POST' : 'GET' }
        const req = typeof __PLAYER_RUNNER__ === 'undefined' && this.fixturePort
          ? http({ ...options, hostname: '127.0.0.1', port: this.fixturePort, agent: this.agent }, done)
          : https({ ...options, path:completeTrack(path), hostname: new URL(publicOrigin).hostname, agent: this.agent as HttpsAgent,
            rejectUnauthorized: true }, done)
        req.once('error', fail)
        req.end(body)
      })
      row.status = response.statusCode ?? 0
      const chunks: Buffer[] = []
      for await (const chunk of response) {
        row.wire += chunk.length
        check(row.wire <= cap, 'response too large')
        chunks.push(chunk)
      }
      check(response.complete, 'incomplete response')
      check(row.status === (post ? 204 : 200), 'HTTP ' + row.status)
      this.acceptCookie(response.headers)
      if (api) check(this.cookie, 'missing device cookie')
      const wire = Buffer.concat(chunks)
      const codec = response.headers['content-encoding'] ?? 'identity'
      check(['identity', 'br', 'gzip'].includes(codec), 'unexpected encoding')
      const data = codec === 'br' ? brotliDecompressSync(wire, { maxOutputLength: cap }) :
        codec === 'gzip' ? gunzipSync(wire, { maxOutputLength: cap }) : wire
      row.decoded = data.length
      validate(path, data, response.headers)
      if (!api) this.monitor.confirm(path, data)
      return parse(data)
    } catch (e) {
      row.failure = reason(e)
      this.failures.push(group + ' ' + row.failure)
      throw e
    } finally {
      this.monitor.active--
      row.ms = performance.now() - start
      this.samples.push(row)
      this.monitor.samples.push(row)
    }
  }
  close() { this.agent.destroy() }
}
