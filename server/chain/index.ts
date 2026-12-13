import type { IncomingMessage, ServerResponse } from 'node:http'
import { MAX_CHECKS } from '../../src/chain/protocol.ts'
import { productionHall } from './config.ts'
import { ChainFault } from './kub.ts'
import type { Hall } from './hall.ts'

function slots() {
  const counters = new Map<string, number[]>()
  return (id: string, limit: number) => {
    const min = Date.now() - 60_000
    if (counters.size >= 512) {
      for (const [k, xs] of counters) if (xs.at(-1)! < min) counters.delete(k)
      if (counters.size >= 512 && !counters.has(id)) return false
    }
    const active = (counters.get(id) ?? []).filter(t => t >= min)
    if (active.length >= limit) return false
    counters.set(id, [...active, Date.now()])
    return true
  }
}

function sameOrigin(req: IncomingMessage) {
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return false
  if (!req.headers.origin) return true
  try {
    const from = new URL(req.headers.origin)
    return /^https?:$/.test(from.protocol) && from.host === req.headers.host?.toLowerCase()
  } catch { return false }
}

async function body(req: IncomingMessage) {
  const max = 2048
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '') ||
    Number(req.headers['content-length']) > max) return
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > max) return
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown } catch { return }
}

/** Only the Hall and a signed single-action relay are exposed to a browser. */
export function makeChainApi(resolve: () => Hall = productionHall) {
  const allow = slots()
  return async function chainApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (value: unknown, code = 200) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    const peer = req.socket.remoteAddress ?? 'unknown'
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const read = req.method === 'GET' && url.pathname === '/api/chain/hall'
    const post = req.method === 'POST' && url.pathname === '/api/chain/relay'
    if (!read && !post) return send({ error: 'not-found' }, 404)
    if (!sameOrigin(req)) return send({ error: 'origin' }, 403)
    if (!allow(req.method + ':' + peer, read ? 90 : 20)) {
      return send({ status: read ? 'offline' : 'retry', reason: 'rate' })
    }

    try {
      const hall = resolve()
      if (read) {
        const page = Number(url.searchParams.get('page') ?? 0)
        const anchor = Number(url.searchParams.get('anchor') ?? 0)
        const check = (url.searchParams.get('check') ?? '').split(',').filter(Boolean).map(Number)
        const inspect = (url.searchParams.get('inspect') ?? '').split(',').filter(Boolean)
        if (![page, anchor, ...check].every(n => Number.isSafeInteger(n) && n >= 0) || check.length > MAX_CHECKS ||
          inspect.length > MAX_CHECKS || !inspect.every(hash => /^0x[0-9a-f]{64}$/i.test(hash))) {
          return send({ error: 'parameters' }, 400)
        }
        return send(await hall.read(page, check, anchor, inspect))
      }
      const data = await body(req)
      if (!data || typeof data !== 'object') return send({ status: 'rejected', reason: 'invalid' }, 400)
      const { guest, action } = data as {guest?: unknown; action?: {kind?: unknown}}
      // Leave room for an explicit etch or release while the automatic Story backlog catches up.
      const automatic = action?.kind === 'land' || action?.kind === 'discover'
      const lane = automatic ? 'auto:' : 'guest:'
      if (typeof guest === 'string' && (!allow(lane + guest.toLowerCase(), 10) ||
        (automatic && !allow('auto:global', 26)) || !allow('global', 36))) {
        return send({ status: 'retry', reason: 'rate' })
      }
      return send(await hall.relay(data))
    } catch (error) {
      const reason = error instanceof ChainFault ? error.message : 'rpc'
      const disabled = ['not-deployed', 'deployment', 'no-signer', 'reserve', 'wrong-network'].includes(reason)
      send({ status: post ? 'retry' : disabled ? 'disabled' : 'offline', reason })
    }
  }
}

export const chainApi = makeChainApi()
