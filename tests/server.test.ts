import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, dirname, join, resolve } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { test, type TestContext } from 'node:test'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { createHandler } from '../server/app.ts'
import { createAudioRoute } from '../server/audio/index.ts'
import { LiveAudio } from '../server/audio/live.ts'
import { Provider } from '../server/audio/provider.ts'
import { creditCap, CreditBook, periodName, type BudgetOptions } from '../server/audio/ledger.ts'
import type { Hall } from '../server/chain/hall.ts'
import { makeChainApi } from '../server/chain/index.ts'
import { Operations } from '../server/ops.ts'
import { accessPolicy, limiter, origins } from '../server/policy.ts'

type Route = (req: IncomingMessage, res: ServerResponse) => unknown
const local = { host: '127.0.0.1:4317' }
const origin = 'https://game.example'
const proxy = { host: 'game.example', 'x-forwarded-proto': 'https', 'x-real-ip': '192.0.2.12' }
const json = { 'content-type': 'application/json', origin: 'http://' + local.host }
const birth = { lang: 'en', dna: { version: 1, form: 0, grade: 2, seed: 71, alloy: [0, 0, 3, 13] } }
const now = Date.parse('2026-12-15T02:00:00Z')

async function scratch(t: TestContext) {
  const root = resolve('work/verification/server')
  await mkdir(root, { recursive: true })
  const path = await mkdtemp(join(root, 'service-'))
  t.after(async () => {
    if (dirname(path) === root && basename(path).startsWith('service-')) await rm(path, { recursive: true, force: true })
  })
  return path
}

class Reply extends Writable {
  headers = new Map<string, string>()
  statusCode = 200
  body: Buffer[] = []
  headersSent = false
  getHeader(name: string) { return this.headers.get(name.toLowerCase()) }
  setHeader(name: string, value: string) { this.headers.set(name.toLowerCase(), String(value)) }
  writeHead(status: number, headers: Record<string, string> = {}) {
    this.statusCode = status
    this.headersSent = true
    for (const [key, value] of Object.entries(headers)) this.setHeader(key, value)
  }
  _write(data: Buffer, _encoding: BufferEncoding, done: () => void) { this.body.push(data); done() }
  text() { return Buffer.concat(this.body).toString('utf8') }
}

/** Pure handler calls with in-memory streams. Never starts a listener or contacts a network. */
async function request(route: Route, url: string, options: {
  method?: string; headers?: Record<string, string>; body?: unknown; peer?: string
} = {}) {
  const { method = options.body === undefined ? 'GET' : 'POST', headers = {}, body, peer = '127.0.0.1' } = options
  const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
    url, method, headers: { ...local, ...headers },
    socket: { remoteAddress: peer, localAddress: '127.0.0.1', localPort: 4317 },
  })
  const res = new Reply()
  const done = once(res, 'finish')
  await route(req as unknown as IncomingMessage, res as unknown as ServerResponse)
  await done
  return res
}

async function site(t: TestContext) {
  const dir = await scratch(t)
  await Promise.all(['assets', 'audio', 'review'].map(d => mkdir(join(dir, d))))
  const js = Buffer.from('const note = 329.63;'.repeat(20))
  const br = brotliCompressSync(js), gz = gzipSync(js)
  const asset = '/assets/app-AbCdEf12.js'
  const audio = '/audio/ore.0123456789abcdef.ogg'
  await Promise.all([
    writeFile(join(dir, 'index.html'), '<html data-stage="0">Static</html>'),
    writeFile(join(dir, 'index.html.br'), brotliCompressSync('<html data-stage="0">Static</html>')),
    writeFile(join(dir, 'review/index.html'), 'internal'),
    writeFile(join(dir, 'assets/logo.svg'), '<svg/>'),
    writeFile(join(dir, 'assets/source.map'), 'private'),
    writeFile(join(dir, asset), js), writeFile(join(dir, asset + '.br'), br), writeFile(join(dir, asset + '.gz'), gz),
    writeFile(join(dir, audio), '0123456789'),
  ])
  return { dir, asset, js, br, gz, audio }
}

test('public HTTPS origin allowlist, loopback proxy and host isolation', async t => {
  const { dir } = await site(t)
  for (const value of ['', '*', 'http://game.example', origin + '/', origin + '/path', 'https://*.example']) {
    assert.throws(() => origins(value))
  }
  assert.deepEqual([...origins(origin + ', https://play.example')], [origin, 'https://play.example'])
  await assert.rejects(createHandler({ mode: 'public', stage: true, directory: dir, origins: origin }))
  const chain = makeChainApi(() => ({ read: async () => ({ status: 'disabled' }) }) as unknown as Hall)
  const app = await createHandler({ mode: 'public', directory: dir, origins: origin, operations: new Operations(), chain })
  const page = await request(app, '/', { headers: proxy })
  assert.equal(page.statusCode, 200)
  assert.match(page.text(), /data-stage="0"/)
  assert.equal(page.getHeader('cache-control'), 'no-store')
  const csp = page.getHeader('content-security-policy')!
  assert.match(csp, /default-src 'none'/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/)
  assert.match(csp, /worker-src 'self' blob:/)
  assert.doesNotMatch(csp, /'unsafe-eval'|\*\.elevenlabs/)
  assert.equal(page.getHeader('x-frame-options'), 'DENY')
  assert.equal(page.getHeader('x-content-type-options'), 'nosniff')
  assert.match(page.getHeader('permissions-policy')!, /microphone=\(self\)/)
  assert.equal((await request(app, '/', { headers: { ...proxy, host: 'other.invalid' } })).statusCode, 403)
  const encoded = await request(app, '/', { headers: { ...proxy, 'accept-encoding': 'br' } })
  assert.equal(encoded.getHeader('content-encoding'), 'br')
  assert.equal((await request(app, '/', { headers: { ...proxy, 'x-real-ip': 'not-an-ip' } })).statusCode, 403)
  assert.equal((await request(app, '/', { headers: proxy, peer: '192.0.2.15' })).statusCode, 403)
  assert.equal((await request(app, '/ops/', { headers: proxy })).statusCode, 404)
  for (const path of ['/review/', '/assets/source.map', '/scripts/app.js', '/tests/fixture.json', '/.private']) {
    assert.equal((await request(app, path, { headers: proxy })).statusCode, 404)
  }
  assert.equal((await request(app, '/healthz', { headers: proxy })).text(), '{"ok":true}')
  assert.equal((await request(app, '/healthz')).text(), '{"ok":true}')
  const read = await request(app, '/api/chain/hall', { headers: { ...proxy, 'sec-fetch-site': 'same-origin' } })
  assert.equal(read.statusCode, 200)
  assert.equal(JSON.parse(read.text()).status, 'disabled')
  const other = { ...proxy, origin: 'https://unrelated.invalid' }
  assert.equal((await request(app, '/api/chain/hall', { headers: other })).statusCode, 403)
  assert.equal((await request(app, '/api/chain/relay', { headers: proxy, body: {} })).statusCode, 403)
  assert.equal((await request(app, '/api/agent/status', { headers: proxy })).text(), '{"enabled":false,"seconds":0}')
  const posted = { ...proxy, origin, 'content-type': 'application/json' }
  assert.equal((await request(app, '/api/agent/session', { headers: posted, body: {} })).statusCode, 404)
  assert.equal((await request(app, '/api/local-voice/play', { headers: posted, body: {} })).statusCode, 204)
  const lan = await createHandler({ mode: 'lan', directory: dir })
  assert.equal((await request(lan, '/', { headers: { host: 'unknown.invalid' }, peer: '192.0.2.5' })).statusCode, 403)
})

test('fingerprints, precompressed representations, conditional reads, HEAD and media ranges', async t => {
  const { dir, asset, audio, js, br, gz } = await site(t)
  const app = await createHandler({ mode: 'local', directory: dir, stage: true })
  assert.match((await request(app, '/')).text(), /data-stage="1"/)
  assert.match((await request(app, '/', { headers: { 'accept-encoding': 'br' } })).text(), /data-stage="1"/)
  assert.equal((await request(app, '/assets/logo.svg')).getHeader('cache-control'), 'no-cache')
  assert.match((await request(app, audio)).getHeader('cache-control')!, /immutable/)
  const plain = await request(app, asset)
  assert.deepEqual(Buffer.concat(plain.body), js)
  const response = await request(app, asset, { headers: { 'accept-encoding': 'gzip, br' } })
  assert.equal(response.getHeader('vary'), 'Accept-Encoding')
  assert.equal(response.getHeader('content-encoding'), 'br')
  assert.deepEqual(Buffer.concat(response.body), br)
  assert.match(response.getHeader('cache-control')!, /immutable/)
  assert.notEqual(response.getHeader('etag'), plain.getHeader('etag'))
  const gzip = await request(app, asset, { headers: { 'accept-encoding': 'br;q=0, gzip;q=0.9' } })
  assert.deepEqual(Buffer.concat(gzip.body), gz)
  const same = await request(app, asset, {
    headers: { 'accept-encoding': 'br', 'if-none-match': response.getHeader('etag')! },
  })
  assert.equal(same.statusCode, 304)
  assert.equal(same.body.length, 0)
  const head = await request(app, asset, { method: 'HEAD', headers: { 'accept-encoding': 'gzip' } })
  assert.equal(head.getHeader('content-length'), String(gz.length))
  assert.equal(head.body.length, 0)
  const range = await request(app, audio, { headers: { range: 'bytes=3-5' } })
  assert.equal(range.statusCode, 206)
  assert.equal(range.getHeader('content-range'), 'bytes 3-5/10')
  assert.equal(range.text(), '345')
  assert.equal((await request(app, audio, { headers: { range: 'bytes=-2' } })).text(), '89')
  assert.equal((await request(app, audio, { headers: { range: 'bytes=88-' } })).statusCode, 416)
})

test('a signed browser cookie supplements independent peer limits across network changes', async () => {
  let clock = 0
  const { allow } = limiter(() => clock)
  const access = accessPolicy('public', origin)
  const guarded = (req: IncomingMessage, res: ServerResponse) => {
    res.writeHead(!access(req, res, true) ? 403 : allow(req, 'test', 2, 1) ? 200 : 429)
    res.end()
  }
  const headers = { ...proxy, origin }
  const call = (h: Record<string, string>) => request(guarded, '/api/status', { headers: h, body: {} })
  const initial = await call(headers)
  const token = initial.getHeader('set-cookie')!
  assert.match(token, /HttpOnly; SameSite=Strict; Secure/)
  const cookie = token.split(';')[0]
  assert.equal((await call({ ...headers, cookie })).statusCode, 200)
  assert.equal((await call(headers)).statusCode, 429)
  const changed = { ...headers, cookie, 'x-real-ip': '192.0.2.15' }
  assert.equal((await call(changed)).statusCode, 429)
  clock += 60_001
  assert.equal((await call(changed)).statusCode, 200)
  assert.equal((await call({ ...changed, origin: 'https://unknown.invalid' })).statusCode, 403)
  assert.equal((await call({ ...changed, 'sec-fetch-site': 'cross-site' })).statusCode, 403)
  assert.equal((await call(proxy)).statusCode, 403)
})

test('local operation totals include alerts and allowlisted logs, never caller data or stack traces', async t => {
  const { dir } = await site(t)
  const lines: string[] = []
  class Example extends Operations {
    page() {
      const common = { day: '2026-12-15', events: 3, note: 'Reserved' }
      return super.page(async () => [
        { ...common, label: 'Credits', used: 80n, cap: 100n, held: 50n },
        { ...common, label: 'Testnet', used: 10n ** 17n, cap: 10n ** 17n, held: 0n },
      ])
    }
  }
  const operations = new Example(line => lines.push(line))
  const secret = 'redaction-check-42'
  const app = await createHandler({
    mode: 'local', directory: dir, operations, chain: async () => { throw new Error(secret) },
  })
  const fail = await request(app, '/api/chain/hall?trace=' + secret, { headers: { cookie: secret } })
  assert.equal(fail.statusCode, 500)
  assert.equal(fail.text(), '')
  const view = await request(app, '/ops/')
  assert.equal(view.statusCode, 200)
  assert.equal(view.getHeader('cache-control'), 'no-store')
  assert.match(view.text(), /At least 80%/)
  assert.match(view.text(), /Daily limit reached/)
  assert.match(view.text(), /0\.1 of 0\.1/)
  assert.match(view.text(), /Hall<\/th><td>1<\/td><td>1/)
  assert.ok(!view.text().includes(secret))
  assert.equal(lines.length, 1)
  assert.ok(!lines[0].includes(secret))
  assert.deepEqual(Object.keys(JSON.parse(lines[0])), ['time', 'route', 'status', 'result', 'ms'])
})

test('unsigned origins, noncanonical query parameters and duplicated Hall reads stop before expensive work', async () => {
  let relays = 0, reads = 0
  const fake = {
    read: async () => { reads++; await Promise.resolve(); return { status: 'online' } },
    relay: async () => { relays++; return { status: 'confirmed' } },
  } as unknown as Hall
  const route = makeChainApi(() => fake)
  const base = '/api/chain/hall'
  const submit = '/api/chain/relay'
  assert.equal((await request(route, submit, { headers: { 'content-type': 'application/json' }, body: {} })).statusCode, 403)
  assert.equal(relays, 0)
  for (const q of ['page=1&page=2', 'unused=1', 'page=1e1', 'check=1,,3', 'anchor=-1', 'inspect=incomplete']) {
    assert.equal((await request(route, base + '?' + q)).statusCode, 400)
  }
  assert.equal(reads, 0)
  await Promise.all([request(route, base), request(route, base + '?page=0&check=&inspect=&anchor=0')])
  assert.equal(reads, 1)
  await request(route, submit, { headers: json, body: {} })
  assert.equal(relays, 1)
  await request(route, base)
  assert.equal(reads, 2)
})

test('valid birth work coalesces while missing Origin and free text never reach the provider double', async () => {
  let requests = 0
  let finish: () => void = () => {}
  const done = new Promise<void>(resolve => { finish = resolve })
  const audio = createAudioRoute({
    birth: async () => { requests++; await done; return { fallback: true } },
  } as unknown as LiveAudio)
  const route = '/api/audio/birth'
  assert.equal((await request(audio, route, { headers: { 'content-type': 'application/json' }, body: birth })).statusCode, 403)
  assert.equal((await request(audio, route, { headers: json, body: { ...birth, text: 'any' } })).statusCode, 400)
  assert.equal(requests, 0)
  const one = request(audio, route, { headers: json, body: birth })
  const two = request(audio, route, { headers: json, body: birth })
  await new Promise<void>(resolve => setImmediate(resolve))
  finish()
  assert.equal((await one).statusCode, 200)
  assert.equal((await two).statusCode, 200)
  assert.equal(requests, 1)
})

const book = (dir: string, options: Partial<BudgetOptions> = {}) => new CreditBook({
  dir, now: () => now, key: 'test-double-only', offline: false, dailyCap: 20,
  send: async () => { throw new Error('No transport expected') }, ...options,
})

test('credit limits fail closed for malformed configuration, ledger damage, exhausted days and clock rollback', async t => {
  const dir = await scratch(t)
  assert.equal(creditCap('100'), 100)
  for (const cap of ['0', '00', '1e2', '-1', 'NaN', '2.5', '0xa', ' 42']) assert.equal(creditCap(cap), 0)
  const key = periodName(now)
  const charge = {
    at: new Date(now).toISOString(), purpose: 'hold', id: '1'.repeat(64), reserved: 20, debit: 20, state: 'reserved',
  }
  const day = { starting: 20, cap: 20, charges: [charge] }
  const save = (periods: unknown) => writeFile(join(dir, 'ledger.json'), JSON.stringify({ version: 1, periods }))
  const credits = book(dir)
  for (const bad of [[], { [key]: null }, { [key]: { ...day, charges: 'invalid' } },
    { [key]: { ...day, charges: [{ ...charge, debit: 0 }] } }, { '2026-12-16': day }]) {
    await save(bad)
    await assert.rejects(credits.canReserve(1), /invalid-ledger/)
  }
  await save({ [key]: day })
  assert.equal(await credits.canReserve(1), false)
  const summary = await credits.summary()
  assert.equal(summary.charged, 20)
  assert.equal(summary.held, 20)
  const status = await request(createAudioRoute({ api: { book: credits } } as LiveAudio), '/api/audio/status')
  assert.deepEqual(JSON.parse(status.text()), { enabled: false })
  assert.equal(credits.requests, 0)
})

test('quota requests that cross Bangkok midnight cannot send a paid operation on the old allowance', async t => {
  const dir = await scratch(t)
  let time = Date.parse('2026-12-15T16:59:59Z')
  let sends = 0
  const credits = book(dir, {
    now: () => time,
    send: async input => {
      if (new URL(String(input)).pathname === '/v1/user/subscription') {
        time += 1500
        return Response.json({ character_limit: 100, character_count: 0, voice_limit: 2, voice_slots_used: 0 })
      }
      sends++
      return Response.json({ fake: true })
    },
  })
  const path = '/v1/sound-generation'
  const call = credits.transport({ path, params: { fixture: true }, purpose: 'fixture', reserve: 20 })
  await assert.rejects(call.wrapped('https://api.elevenlabs.io' + path, { method: 'POST' }), /day-changed/)
  assert.equal(sends, 0)
  assert.equal(credits.paid, 0)
})

test('empty responses keep the full credit hold even if a zero-cost header arrived first', async t => {
  const dir = await scratch(t)
  const credits = book(dir, {
    send: async input => new URL(String(input)).pathname === '/v1/user/subscription'
      ? Response.json({ character_limit: 100, character_count: 0, voice_limit: 2, voice_slots_used: 0 })
      : new Response('', { headers: { 'character-cost': '0' } }),
  })
  const path = '/v1/sound-generation'
  const call = credits.transport({ path, params: { fixture: true }, purpose: 'fixture', reserve: 20 })
  await assert.rejects(call.wrapped('https://api.elevenlabs.io' + path, { method: 'POST' }), /invalid-response/)
  assert.equal((await credits.summary()).charged, 20)
  assert.equal(await credits.canReserve(1), false)
})

test('an already exhausted day serves fallback audio without even a quota lookup', async t => {
  const dir = await scratch(t)
  const period = { starting: 20, cap: 20, charges: [{
    at: new Date(now).toISOString(), purpose: 'hold', id: '2'.repeat(64), reserved: 20, debit: 20, state: 'reserved',
  }] }
  await writeFile(join(dir, 'ledger.json'), JSON.stringify({ version: 1, periods: { [periodName(now)]: period } }))
  await writeFile(join(dir, 'voices.json'), JSON.stringify({ voices: { echo: { id: 'exampleEcho' } } }))
  const credits = book(dir)
  const audio = createAudioRoute(new LiveAudio(new Provider(credits)))
  const words = { kind: 'haul', coins: 123, floor: 4, collapsed: false, lang: 'en' }
  for (const [path, body] of [['birth', birth], ['echo', words]] as const) {
    const reply = await request(audio, '/api/audio/' + path, { body, headers: json })
    assert.equal(JSON.parse(reply.text()).fallback, true)
  }
  assert.equal(credits.requests, 0)
})
