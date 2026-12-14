import type { IncomingMessage, ServerResponse } from 'node:http'
import { mark } from '../ops.ts'
import { limiter } from '../policy.ts'
import { Companion } from './service.ts'

const local = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const disabled = { enabled: false, seconds: 0 }

async function language(req: IncomingMessage) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '') ||
      Number(req.headers['content-length']) > 128) return
  const chunks: Buffer[] = []
  let length = 0
  for await (const part of req) {
    length += part.length
    if (length > 128) return
    chunks.push(part)
  }
  const value = JSON.parse(Buffer.concat(chunks).toString()) as { lang?: unknown }
  if (value && typeof value === 'object' && Object.keys(value).length === 1 &&
      (value.lang === 'th' || value.lang === 'en')) return value.lang
}

export function createAgentRoute(agent = new Companion()) {
  let last = 0, active = false
  const { allow } = limiter()
  return async function agentRoute(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    if (!req.url?.startsWith('/api/agent/')) return false
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const reply = (status: number, data?: unknown) => {
      if (data) res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.writeHead(status)
      res.end(data ? JSON.stringify(data) : undefined)
      return true
    }
    const host = req.headers.host ?? ''
    const loopback = local.has(req.socket.remoteAddress ?? '') && /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(host)
    if (req.url === '/api/agent/status' && req.method === 'GET') {
      return reply(200, loopback && allow(req, 'status', 60, 30) ? await agent.status() : disabled)
    }
    if (req.url !== '/api/agent/session' || req.method !== 'POST') return reply(404, disabled)
    if (!loopback || req.headers.origin !== 'http://' + host ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
      return reply(403, disabled)
    }
    const lang = await language(req).catch(() => undefined)
    if (!lang) return reply(400, disabled)
    if (!allow(req, 'session', 6, 4) || active || Date.now() - last < 10000) return reply(429, disabled)
    last = Date.now()
    active = true
    try { return reply(200, await agent.session(lang)) }
    catch { mark(res, 'fallback'); return reply(204) }
    finally { active = false }
  }
}

export const agentRoute = createAgentRoute()
