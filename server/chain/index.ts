import { mainQuery, mainSong } from './mainnet.ts'
import { chainHead, songQuery } from './rpc.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { MAX_CHECKS } from '../../src/chain/protocol.ts'
import { mark } from '../ops.ts'
import { limiter, sameOrigin } from '../policy.ts'
import { deployment } from './deployment.ts'
import { ChainFault } from './budget.ts'
import type { Hall } from './hall.ts'

const decimal = /^(?:0|[1-9]\d{0,15})$/
const keys = new Set(['page', 'anchor', 'check', 'inspect'])
function parameters(query: URLSearchParams) {
  for (const name of query.keys()) if (!keys.has(name) || query.getAll(name).length !== 1) return
  const number = (v: string) => decimal.test(v) && Number.isSafeInteger(Number(v))
  const page = query.get('page') ?? '0', anchor = query.get('anchor') ?? '0'
  const checks = query.get('check')?.split(',') ?? []
  const hashes = query.get('inspect')?.split(',') ?? []
  if (checks.length === 1 && !checks[0]) checks.length = 0
  if (hashes.length === 1 && !hashes[0]) hashes.length = 0
  if (!number(page) || !number(anchor) || checks.length > MAX_CHECKS || hashes.length > MAX_CHECKS ||
    !checks.every(s => s !== '0' && number(s)) || !hashes.every(s => /^0x[\da-f]{64}$/i.test(s))) return
  return [Number(page), [...new Set(checks.map(Number))], Number(anchor), [...new Set(hashes)]] as const
}

function snapshots() {
  type Entry = { hall: Hall; until: number; request: ReturnType<Hall['read']> }
  const reads = new Map<string, Entry>()
  const get = (hall: Hall, args: NonNullable<ReturnType<typeof parameters>>) => {
    const key = JSON.stringify(args)
    const prior = reads.get(key)
    if (prior && prior.hall === hall && prior.until > performance.now()) return prior.request
    if (reads.size >= 64) {
      for (const [id, entry] of reads) if (entry.until <= performance.now()) reads.delete(id)
      if (reads.size >= 64) throw new ChainFault('rate')
    }
    const entry: Entry = { hall, until: Infinity, request: hall.read(...args) }
    reads.set(key, entry)
    void entry.request.then(() => {
      // Live blocks arrive roughly once a second. Test nodes advance synchronously on writes.
      entry.until = performance.now() + (hall.kub?.local ? 0 : 400)
    }, () => { if (reads.get(key) === entry) reads.delete(key) })
    return entry.request
  }
  return { get, invalidate: () => reads.clear() }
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

async function installed() {
  if (process.env.LETSDIG_OFFLINE === '1') throw new ChainFault('offline-mode')
  const current = deployment()
  if (!current) throw new ChainFault('not-deployed')
  return (await import('./config.ts')).productionHall(current)
}

/** Only the Hall and a signed single-action relay are exposed to a browser. */
export function makeChainApi(resolve: () => Hall | Promise<Hall> = installed) {
  const { allow, take } = limiter()
  const cache = snapshots()
  return async function chainApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (value: unknown, code = 200) => {
      const status = (value as { status?: string } | undefined)?.status
      if (status === 'retry' || status === 'rejected') mark(res, status)
      if (status === 'disabled') mark(res, 'read-only')
      if (status === 'offline') mark(res, 'fallback')
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const mainnet = url.pathname === '/api/chain/mainnet'
    const head = url.pathname === '/api/chain/head'
    const read = req.method === 'GET' && (mainnet || head || url.pathname === '/api/chain/hall')
    const post = req.method === 'POST' && url.pathname === '/api/chain/relay'
    if (!read && !post) return send({ error: 'not-found' }, 404)
    if (!sameOrigin(req)) return send({ error: 'origin' }, 403)
    if (!allow(req, read ? 'reads' : 'relay', read ? 90 : 20, read ? 75 : 18)) {
      return send({ status: read ? 'offline' : 'retry', reason: 'rate' })
    }

    try {
      if (mainnet) {
        if (!mainQuery(url.searchParams)) return send({ error: 'parameters' }, 400)
        return send(process.env.LETSDIG_OFFLINE === '1' ? { status: 'offline' } : await mainSong(url.searchParams.get('song')!))
      }
      if (head) {
        if (!songQuery(url.searchParams)) return send({ error: 'parameters' }, 400)
        return send(process.env.LETSDIG_OFFLINE === '1' ? { status: 'offline' } : await chainHead(url.searchParams))
      }
      if (read) {
        const args = parameters(url.searchParams)
        if (!args) return send({ error: 'parameters' }, 400)
        return send(await cache.get(await resolve(), args))
      }
      if (url.search) return send({ error: 'parameters' }, 400)
      const data = await body(req)
      if (!data || typeof data !== 'object') return send({ status: 'rejected', reason: 'invalid' }, 400)
      const { guest, action } = data as {guest?: unknown; action?: {kind?: unknown}}
      // Leave room for an explicit etch or release while the automatic Story backlog catches up.
      const automatic = action?.kind === 'land' || action?.kind === 'discover'
      const lane = automatic ? 'auto:' : 'guest:'
      if (typeof guest === 'string' && (!take(lane + guest.toLowerCase(), 10) ||
        (automatic && !take('auto:global', 26)) || !take('global', 36))) {
        return send({ status: 'retry', reason: 'rate' })
      }
      const result = await (await resolve()).relay(data)
      if (result.status === 'confirmed') cache.invalidate()
      return send(result)
    } catch (error) {
      const reason = error instanceof ChainFault ? error.message : 'rpc'
      const disabled = ['not-deployed', 'deployment', 'no-signer', 'reserve', 'daily-gas', 'journal', 'wrong-network'].includes(reason)
      send({ status: post ? 'retry' : disabled ? 'disabled' : 'offline', reason })
    }
  }
}

export const chainApi = makeChainApi()
