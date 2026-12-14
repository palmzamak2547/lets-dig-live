import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { isDNA, type DNA } from '../../src/core/dna.ts'
import { FLOORS } from '../../src/core/mine.ts'
import type { EchoFacts } from '../../src/audio/facts.ts'
import type { Lang } from '../../src/core/lines.ts'
import { mark } from '../ops.ts'
import { limiter, sameOrigin } from '../policy.ts'
import { LiveAudio, type LiveResult } from './live.ts'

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

/** Unknown fields are rejected even if a client also supplies a valid recipe. */
export function createAudioRoute(live = new LiveAudio()) {
  const { allow, take } = limiter()
  const waiting = new Map<string, Promise<LiveResult>>()
  async function once(id: string, make: () => Promise<LiveResult>) {
    const work = waiting.get(id)
    if (work) return work
    if (waiting.size >= 16) return { fallback: true, error: 'busy' }
    const pending = make()
    waiting.set(id, pending)
    try { return await pending } finally { waiting.delete(id) }
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const path = (req.url ?? '').split('?')[0]
    if (!path.startsWith('/api/audio/')) return false
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    const reply = (status: number, object: unknown) => {
      const state = object as { enabled?: boolean; fallback?: boolean; error?: string }
      if (state?.enabled === false) mark(res, 'read-only')
      if (state?.fallback) mark(res, state.error === 'unavailable' ? 'error' : 'fallback')
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(object))
      return true
    }
    try {
      if (!sameOrigin(req)) return reply(403, { error: 'same-origin-only' })
      if (req.url !== path) return reply(400, { error: 'parameters' })
      if (req.method === 'GET' && !allow(req, 'audio-read', 180, 120)) return reply(429, { error: 'rate-limit' })
      if (path === '/api/audio/status' && req.method === 'GET') {
        const enabled = await live.api.book.canReserve(1).catch(() => false)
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
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
        return reply(415, { error: 'json-only' })
      }
      if (Number(req.headers['content-length']) > 1024) return reply(413, { error: 'oversized' })
      let input: unknown
      try { input = await body(req) }
      catch { return reply(400, { error: 'invalid-json' }) }
      const replay = path === '/api/audio/replay'
      const throttled = () => !allow(req, 'audio-paid', 12, 10) || !take('audio-global', 48)
      if (path === '/api/audio/echo') {
        if (!validFacts(input)) return reply(400, { error: 'invalid-facts' })
        if (throttled()) return reply(429, { fallback: true, error: 'rate-limit' })
        const key = [path, input.lang, input.kind, input.floor, input.coins, input.collapsed].join('|')
        return reply(200, await once(key, () => live.echo(input, input.lang)))
      }
      if (!validBirth(input)) return reply(400, { error: 'invalid-dna' })
      if (replay ? !allow(req, 'audio-replay', 120, 90) : throttled()) {
        return reply(429, { fallback: true, error: 'rate-limit' })
      }
      const { dna, lang } = input
      const key = [path, lang, dna.version, dna.seed, dna.form, dna.grade, ...dna.alloy].join('|')
      return reply(200, await once(key, () => live.birth(dna, lang, replay)))
    } catch {
      return reply(200, { fallback: true, error: 'unavailable' })
    }
  }
}

export const audioRoute = createAudioRoute()
