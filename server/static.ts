import { createReadStream } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { discoveryFiles } from '../src/discovery.ts'

export const html = 'text/html; charset=utf-8'
const mime: Record<string, string> = {
  '.html': html, '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm',
}

export function fingerprinted(path: string) {
  return /\.[0-9a-f]{12,64}\.[a-z0-9]+$/.test(path) ||
    /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,16}\.[a-z0-9]+$/.test(path)
}

export function publicObject(path: string) {
  return /^\/(?:(?:assets|audio|fonts|models)\/)?[A-Za-z0-9_][A-Za-z0-9_.-]*\.[a-z0-9]+$/.test(path) &&
    fingerprinted(path) && !!mime[extname(path)] && !path.endsWith('.html')
}

/** Vite alone produces an intermediate shell without the audio and models.
 * Refuse that directory before the public listener accepts connections. */
export function releaseTable(source: string): Record<string, string> {
  const encoded = source.match(/\sdata-assets='([^']+)'/)?.[1]
  if (!encoded || /\bdata-stage=["']1["']/.test(source)) throw new Error('Run npm run release first')
  const table = JSON.parse(encoded) as Record<string, string>
  const required = ['/audio/manifest.json', '/audio/aac.json', '/models/kubit.glb', '/models/echo-motion.glb', '/lap.mp4']
  if (!table || !required.every(key => typeof table[key] === 'string' && publicObject(table[key])) ||
      !Object.values(table).every(path => typeof path === 'string' && publicObject(path))) {
    throw new Error('Missing public release objects')
  }
  return table
}

type Encoding = 'br' | 'gzip' | 'identity'
function preferences(header = '') {
  const weights = new Map<string, number>()
  for (const token of header.toLowerCase().split(',')) {
    const [name, param] = token.trim().split(/\s*;\s*/)
    const q = param === undefined ? 1 : /^q=(0(\.\d{0,3})?|1(\.0{0,3})?)$/.test(param) ? Number(param.slice(2)) : 0
    weights.set(name, q)
  }
  const weight = (name: Encoding) => weights.get(name) ??
    (name === 'identity' ? weights.get('*') === 0 ? 0 : .001 : weights.get('*') ?? 0)
  const formats: Encoding[] = ['br', 'gzip', 'identity']
  return formats.filter(name => weight(name) > 0).sort((a, b) => weight(b) - weight(a))
}

type Variant = { path: string; size: number; tag: string; encoding: Encoding }
const textOrModel = /\.(?:m?js|css|json|txt|svg|html|glb|wasm)$/
const media = /\.(?:mp4|webm|m4a|mp3|flac|ogg|wav)$/

function byteRange(input: string, size: number) {
  const parts = /^bytes=(\d*)-(\d*)$/.exec(input)
  if (!parts || (!parts[1] && !parts[2])) return
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]))
  const end = parts[2] && parts[1] ? Math.min(size - 1, Number(parts[2])) : size - 1
  if (start < size && start <= end) return { start, end }
}

export async function staticClient(directory: string, stage: boolean, packaged = false) {
  const root = await realpath(directory)
  const inside = (file: string) => file.startsWith(root + sep)
  const indexFile = await realpath(resolve(root, 'index.html'))
  if (!inside(indexFile)) throw new Error('Invalid game directory')
  const index = Buffer.from((await readFile(indexFile, 'utf8')).replace('data-stage="0"', 'data-stage="' + Number(stage) + '"'))
  if (packaged) {
    const table = releaseTable(index.toString('utf8'))
    for (const asset of Object.values(table)) {
      const file = await realpath(resolve(root, '.' + asset))
      if (!inside(file) || !(await stat(file)).isFile()) throw new Error('Incomplete public release')
    }
  }
  const shells = new Map<Encoding, Buffer>([['identity', index]])
  if (!stage) {
    for (const [name, extension, decode] of [['br', '.br', brotliDecompressSync], ['gzip', '.gz', gunzipSync]] as const) {
      try {
        const file = await realpath(indexFile + extension)
        if (!inside(file) || (await stat(file)).size > 1024 * 1024) continue
        const bytes = await readFile(file)
        if (decode(bytes, { maxOutputLength: index.length }).equals(index)) shells.set(name, bytes)
      } catch { /* Missing or stale sidecars never replace the current entry point. */ }
    }
  }
  const cached = new Map<string, Variant>()
  async function lookup(path: string, formats: Encoding[], immutable: boolean) {
    const key = path + ':' + formats.join()
    if (immutable && cached.has(key)) return cached.get(key)
    const uncompressed = resolve(root, '.' + path)
    if (!inside(uncompressed)) return
    for (const encoding of formats) {
      const file = uncompressed + ({ br: '.br', gzip: '.gz', identity: '' }[encoding])
      const real = await realpath(file).catch(() => null)
      if (!real || !inside(real)) continue
      const info = await stat(real).catch(() => null)
      if (!info?.isFile()) continue
      const tag = '"' + info.size + '-' + Math.trunc(info.mtimeMs) + '-' + encoding + '"'
      const result = { path: real, size: info.size, tag, encoding }
      if (immutable && cached.size < 768) cached.set(key, result)
      return result
    }
  }

  return async (req: IncomingMessage, res: ServerResponse, path: string) => {
    const end = (code: number) => { res.writeHead(code); res.end() }
    if (packaged && (path === '/en' || path === '/en.html' || path === '/version.json' || discoveryFiles.includes(path.slice(1)))) {
      const name = path === '/en' ? 'en.html' : path.slice(1)
      const file = await realpath(resolve(root, name)).catch(() => null)
      if (!file || !inside(file)) return end(404)
      const bytes = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[extname(name)], 'Cache-Control': 'no-store', 'Content-Length': bytes.length })
      res.end(req.method === 'HEAD' ? undefined : bytes)
      return
    }
    if (path === '/' || path === '/index.html') {
      const encoding = preferences(req.headers['accept-encoding']).find(name => shells.has(name))
      if (!encoding) return end(406)
      const bytes = shells.get(encoding)!
      res.setHeader('Vary', 'Accept-Encoding')
      if (encoding !== 'identity') res.setHeader('Content-Encoding', encoding)
      res.writeHead(200, { 'Content-Type': html, 'Cache-Control': 'no-store', 'Content-Length': bytes.length })
      res.end(req.method === 'HEAD' ? undefined : bytes)
      return
    }
    if (path.endsWith('/')) path += 'index.html'
    const type = mime[extname(path)]
    if (!type) return end(404)
    const immutable = fingerprinted(path)
    const vary = textOrModel.test(path)
    const formats = preferences(req.headers['accept-encoding'])
    const chosen = vary ? formats : formats.filter(s => s === 'identity')
    if (!chosen.length) return end(406)
    const file = await lookup(path, chosen, immutable)
    if (!file) return end(chosen.includes('identity') ? 404 : 406)
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache')
    res.setHeader('ETag', file.tag)
    if (vary) res.setHeader('Vary', 'Accept-Encoding')
    if (file.encoding !== 'identity') res.setHeader('Content-Encoding', file.encoding)
    const tags = req.headers['if-none-match']?.split(/\s*,\s*/)
    if (tags?.includes(file.tag) || tags?.includes('*')) return end(304)
    let range
    if (media.test(path)) {
      res.setHeader('Accept-Ranges', 'bytes')
      if (req.headers.range && (!req.headers['if-range'] || req.headers['if-range'] === file.tag)) {
        range = byteRange(req.headers.range, file.size)
        if (!range) {
          res.setHeader('Content-Range', 'bytes */' + file.size)
          return end(416)
        }
        res.setHeader('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + file.size)
      }
    }
    res.writeHead(range ? 206 : 200, { 'Content-Length': range ? range.end - range.start + 1 : file.size })
    if (req.method === 'HEAD') { res.end(); return }
    const stream = createReadStream(file.path, range)
    res.once('close', () => stream.destroy())
    stream.on('error', () => res.destroy()).pipe(res)
  }
}
