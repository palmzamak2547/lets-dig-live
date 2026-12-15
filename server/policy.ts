import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isIP } from 'node:net'

export type Mode = 'dev' | 'local' | 'lan' | 'public'
type Caller = { peer: string; origin: string; device?: string }
const callers = new WeakMap<IncomingMessage, Caller>()
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const localHost = /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i

export function origins(value?: string) {
  const result = new Set<string>()
  for (const raw of (value ?? '').split(',')) {
    const name = raw.trim()
    let url: URL
    try { url = new URL(name) } catch { throw new Error('Set LETSDIG_PUBLIC_ORIGINS to exact HTTPS origins') }
    if (url.protocol !== 'https:' || name !== url.origin || url.hostname.includes('*')) {
      throw new Error('Each public origin must be an exact HTTPS origin without a path')
    }
    result.add(url.origin)
  }
  return result
}

export function localOperator(req: IncomingMessage) {
  const h = req.headers
  return loopback.has(req.socket.remoteAddress ?? '') && localHost.test(h.host ?? '') &&
    !Object.keys(h).some(k => k.startsWith('x-forwarded-') || k === 'forwarded' || k === 'x-real-ip')
}

export function sameOrigin(req: IncomingMessage) {
  const site = req.headers['sec-fetch-site']
  const write = req.method !== 'GET' && req.method !== 'HEAD'
  if (site && site !== 'same-origin' && (write || site !== 'none')) return false
  const origin = req.headers.origin
  if (origin === undefined) return !write
  const expected = callers.get(req)?.origin ?? 'http://' + req.headers.host?.toLowerCase()
  return origin === expected
}

function identify(req: IncomingMessage, mode: Mode, allowed: Set<string>): Caller | undefined {
  const host = req.headers.host?.toLowerCase()
  const peer = req.socket.remoteAddress ?? ''
  if (!host || !peer) return
  if (mode === 'public') {
    // Only a local TLS proxy may supply these values. It must replace both headers.
    const ip = req.headers['x-real-ip']
    if (!loopback.has(peer) || req.headers['x-forwarded-proto'] !== 'https' ||
      typeof ip !== 'string' || !isIP(ip) || !allowed.has('https://' + host)) return
    return { peer: ip, origin: 'https://' + host }
  }
  if (localOperator(req)) return { peer, origin: 'http://' + host }
  if (mode !== 'lan') return
  // LAN play uses the address of this interface. Do not accept arbitrary DNS names.
  const local = req.socket.localAddress
  const port = req.socket.localPort
  if (!local || !isIP(local) || host !== local + (port === 80 ? '' : ':' + port)) return
  return { peer, origin: 'http://' + host }
}

/** Browser limits supplement the independent peer, guest and global limits.
 * Short-lived random cookies have no account data and are never logged. */
export function accessPolicy(mode: Mode, names?: string) {
  const publicMode = mode === 'public'
  const allowed = publicMode ? origins(names) : new Set<string>()
  const key = randomBytes(32)
  const cookie = publicMode ? '__Secure-ld' : 'ld-local'
  const mac = (id: string) => createHmac('sha256', key).update(id).digest().subarray(0, 16)
  return (req: IncomingMessage, res: ServerResponse, api: boolean) => {
    const caller = identify(req, mode, allowed)
    if (!caller) return false
    callers.set(req, caller)
    if (!api) return true
    if (!sameOrigin(req)) return false
    const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1)
    if (token && /^[0-9a-f]{32}\.[0-9a-f]{32}$/.test(token) &&
      timingSafeEqual(mac(token.slice(0, 32)), Buffer.from(token.slice(33), 'hex'))) {
      caller.device = token.slice(0, 32)
    } else {
      const id = randomBytes(16).toString('hex')
      res.setHeader('Set-Cookie', cookie + '=' + id + '.' + mac(id).toString('hex') +
        '; Path=/api; Max-Age=86400; HttpOnly; SameSite=Strict' + (publicMode ? '; Secure' : ''))
    }
    return true
  }
}

/** Bounded, request-driven sliding windows. No timers or background cleanup. */
export function limiter(clock = () => performance.now()) {
  const counters = new Map<string, number[]>()
  const take = (id: string, limit: number) => {
    const now = clock(), cutoff = now - 60_000
    if (counters.size >= 2048 && !counters.has(id)) {
      for (const [k, xs] of counters) if (xs.at(-1)! <= cutoff) counters.delete(k)
      if (counters.size >= 2048) return false
    }
    const times = (counters.get(id) ?? []).filter(t => t > cutoff)
    if (times.length >= limit) return false
    times.push(now)
    counters.set(id, times)
    return true
  }
  const allow = (req: IncomingMessage, lane: string, ip: number, device: number) => {
    const caller = callers.get(req)
    const peer = caller?.peer ?? req.socket.remoteAddress ?? 'unknown'
    return take(lane + '/peer/' + peer, ip) &&
      (!caller?.device || take(lane + '/browser/' + caller.device, device))
  }
  return { allow, take }
}

export function securityHeaders(mode: Mode, res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=()')
  res.setHeader('Cache-Control', 'no-store')
  if (mode === 'dev') return
  const remote = mode === 'local' ? ' https://*.elevenlabs.io wss://*.elevenlabs.io https://*.livekit.cloud wss://*.livekit.cloud' : ''
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "frame-src https://verify.walletconnect.org", "form-action 'none'", "object-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'" + (mode === 'local' ? ' blob:' : ''), "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data: blob:",
    "media-src 'self' blob: data:", "worker-src 'self' blob:", "manifest-src 'self'", "connect-src 'self' blob: data: https://rpc.bitkubchain.io wss://relay.walletconnect.com wss://relay.walletconnect.org" + remote,
  ].join('; '))
  if (mode === 'public') res.setHeader('Strict-Transport-Security', 'max-age=2592000')
}
