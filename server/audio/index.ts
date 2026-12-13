import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { isDNA, type DNA } from '../../src/core/dna.ts'
import { FLOORS } from '../../src/core/mine.ts'
import type { EchoFacts } from '../../src/audio/facts.ts'
import type { Lang } from '../../src/core/lines.ts'
import { LiveAudio } from './live.ts'

function exact(value: unknown, fields: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key))
}

type Birth = { dna: DNA; lang: Lang }
type Echo = EchoFacts & { lang: Lang }
const language = (v: unknown): v is Lang => v === 'en' || v === 'th'
const integer = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max

export function validBirth(input: unknown): input is Birth {
  return exact(input, ['lang', 'dna']) && language(input.lang) &&
    exact(input.dna, ['version', 'seed', 'grade', 'alloy', 'form']) && isDNA(input.dna)
}

export function validFacts(input: unknown): input is Echo {
  return exact(input, ['lang', 'kind', 'floor', 'coins', 'collapsed']) &&
    language(input.lang) && (input.kind === 'memory' || input.kind === 'haul') &&
    integer(input.floor, 0, FLOORS) && integer(input.coins, 0, 1_000_000) && typeof input.collapsed === 'boolean'
}

async function body(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 1024) throw new RangeError('Request too long')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function sameOrigin(req: IncomingMessage) {
  const site = req.headers['sec-fetch-site']
  if (site && !['same-origin', 'none'].includes(site)) return false
  if (!req.headers.origin) return true
  try {
    const origin = new URL(req.headers.origin)
    return origin.host === req.headers.host && ['http:', 'https:'].includes(origin.protocol)
  } catch { return false }
}

/** Unknown fields are rejected even if a client also supplies a valid recipe. */
export function createAudioRoute(live = new LiveAudio()) {
  let requests: { ip: string; time: number }[] = []
  function allow(ip: string) {
    const now = Date.now()
    requests = requests.filter(event => now - event.time < 60000)
    if (requests.length >= 48 || requests.filter(x => x.ip === ip).length >= 12) return false
    requests.push({ ip, time: now })
    return true
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const path = (req.url ?? '').split('?')[0]
    if (!path.startsWith('/api/audio/')) return false
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    const reply = (status: number, object: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(object))
      return true
    }
    try {
      if (path === '/api/audio/status' && req.method === 'GET') {
        const enabled = !live.api.book.blocked
        // Loading the SDK can take a few seconds on a cold Windows disk. No generation.
        if (enabled) setImmediate(() => { void import('@elevenlabs/elevenlabs-js').catch(() => undefined) })
        return reply(200, { enabled })
      }
      const clip = path.match(/^\/api\/audio\/clip\/([0-9a-f]{64}\.mp3)$/)
      if (clip && req.method === 'GET') {
        const audio = await readFile(join(live.base, clip[1])).catch(() => null)
        if (!audio) return reply(404, { error: 'unknown-clip' })
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg', 'Content-Length': audio.length,
          'Cache-Control': 'private,max-age=31536000,immutable'
        })
        res.end(audio)
        return true
      }
      if (!['/api/audio/birth', '/api/audio/replay', '/api/audio/echo'].includes(path)) {
        return reply(404, { error: 'unknown-route' })
      }
      if (req.method !== 'POST') return reply(405, { error: 'post-only' })
      if (!sameOrigin(req)) return reply(403, { error: 'same-origin-only' })
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
        return reply(415, { error: 'json-only' })
      }
      if (Number(req.headers['content-length']) > 1024) return reply(413, { error: 'oversized' })
      let input: unknown
      try { input = await body(req) }
      catch { return reply(400, { error: 'invalid-json' }) }
      const replay = path === '/api/audio/replay'
      const throttled = () => !allow(req.socket.remoteAddress ?? 'local')
      if (path === '/api/audio/echo') {
        if (!validFacts(input)) return reply(400, { error: 'invalid-facts' })
        if (throttled()) return reply(429, { fallback: true, error: 'rate-limit' })
        return reply(200, await live.echo(input, input.lang))
      }
      if (!validBirth(input)) return reply(400, { error: 'invalid-dna' })
      if (!replay && throttled()) return reply(429, { fallback: true, error: 'rate-limit' })
      return reply(200, await live.birth(input.dna, input.lang, replay))
    } catch {
      return reply(200, { fallback: true, error: 'unavailable' })
    }
  }
}

export const audioRoute = createAudioRoute()
