import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { ViteDevServer } from 'vite'
import type { chainApi } from './chain/index.ts'
import { mark, Operations } from './ops.ts'
import { accessPolicy, limiter, localOperator, sameOrigin, securityHeaders, type Mode } from './policy.ts'
import { html, publicObject, staticClient } from './static.ts'

export type ListenOptions = {
  stage?: boolean
  lan?: boolean
  port?: number
  dev?: boolean
  publicBuild?: boolean
  origins?: string
  chain?: typeof chainApi
}

type AppOptions = Pick<ListenOptions, 'stage' | 'origins' | 'chain'> & {
  mode: Mode
  directory?: string
  vite?: ViteDevServer
  operations?: Operations
}

/** Build the handler separately so tests can exercise the production rules without opening a port. */
export async function createHandler({ mode, stage = false, origins, chain, directory, vite, operations }: AppOptions) {
  const hosted = mode === 'public'
  if (hosted && (stage || vite)) throw new Error('Public service cannot run development or Stage mode')
  const access = accessPolicy(mode, origins)
  const serve = vite ? undefined : await staticClient(directory ?? (hosted ? 'dist-public' : 'dist'), stage, hosted && !directory)
  const ops = operations ?? new Operations(hosted ? line => console.info(line) : undefined)
  const { allow } = limiter()

  return async (req: IncomingMessage, res: ServerResponse) => {
    securityHeaders(mode, res)
    ops.watch(req, res)
    const end = (code: number) => { res.writeHead(code); res.end() }
    const send = (body: string, type = 'application/json; charset=utf-8') => {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) })
      res.end(req.method === 'HEAD' ? undefined : body)
    }
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//') || /[\\#]/.test(req.url)) return end(400)
      if (req.url.length > 3072) return end(414)
      let path: string
      try { path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname) }
      catch { return end(400) }
      const reading = req.method === 'GET' || req.method === 'HEAD'
      const api = path.startsWith('/api/')
      if (path === '/ops/' || path === '/ops') {
        if (!localOperator(req) || !sameOrigin(req) || !reading || !allow(req, 'ops', 24, 24)) return end(404)
        return send(await ops.page(), html)
      }
      const health = path === '/healthz'
      if (!(health && localOperator(req)) && !access(req, res, api)) return end(403)
      if (health) return reading ? send('{"ok":true}') : end(405)
      if (api) {
        if (path.startsWith('/api/chain/')) {
          const handler = chain ?? (await import('./chain/index.ts')).chainApi
          return await handler(req, res)
        }
        if (path.startsWith('/api/local-voice/')) {
          if (hosted || !localOperator(req) || !allow(req, 'voice', 60, 40)) return end(204)
          return await (await import('../scripts/sound/local.ts')).localVoices(req, res)
        }
        if (path.startsWith('/api/agent/')) {
          if (hosted || !localOperator(req)) {
            return path === '/api/agent/status' && reading ? send('{"enabled":false,"seconds":0}') : end(404)
          }
          if (await (await import('./agent/index.ts')).agentRoute(req, res)) return
        }
        if (path.startsWith('/api/audio/') && await (await import('./audio/index.ts')).audioRoute(req, res)) return
        return end(404)
      }
      if (!reading) return end(405)
      if (hosted && path !== '/' && path !== '/index.html' && !publicObject(path)) return end(404)
      if (path.includes('\\') || path.includes('\0') ||
        /^\/(?:work|server|scripts|outputs|tests|contracts)(?:\/|$)/i.test(path) ||
        /(?:^|\/)\.(?!vite\/)/.test(path) ||
        (hosted && /^\/(?:review|qa|debug|src|node_modules)(?:\/|$)/i.test(path))) return end(404)
      if (vite) return vite.middlewares(req, res, () => end(404))
      return await serve!(req, res, path)
    } catch {
      mark(res, 'error')
      if (!res.headersSent) end(500)
      else res.destroy()
    }
  }
}

export async function startServer({
  stage = false, lan = false, port = 4317, dev = false, publicBuild = false, origins, chain,
}: ListenOptions = {}) {
  if ((dev && lan) || (publicBuild && (stage || dev || lan))) throw new Error('Incompatible server modes')
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port')
  const mode: Mode = publicBuild ? 'public' : dev ? 'dev' : lan ? 'lan' : 'local'
  const host = lan ? '0.0.0.0' : '127.0.0.1'
  const voices = publicBuild ? undefined : await import('../scripts/sound/local.ts')
  const vite = dev ? await (await import('vite')).createServer({
    server: { middlewareMode: true, hmr: false }, appType: 'spa',
  }) : undefined
  const handler = await createHandler({ mode, stage, origins, chain, vite })
  const server = createServer((req, res) => { void handler(req, res) })
  server.requestTimeout = 15_000
  server.headersTimeout = 10_000
  server.maxConnections = 512
  try {
    await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, host, done) })
  } catch (error) {
    await vite?.close()
    throw error
  }
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw new Error('Expected local TCP listener')
  const origin = 'http://127.0.0.1:' + addr.port
  void voices?.primeVoices()
  return {
    origin,
    close: async () => {
      voices?.stopVoices()
      server.closeAllConnections()
      await Promise.all([vite?.close(), new Promise<void>(done => server.close(() => done()))])
    },
  }
}
