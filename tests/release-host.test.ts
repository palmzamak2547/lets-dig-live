import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { Writable } from 'node:stream'
import test from 'node:test'
import { createHandler } from '../server/app.ts'
import { Operations } from '../server/ops.ts'

class ResponseSink extends Writable {
  headers = new Map<string, string>()
  body: Buffer[] = []
  statusCode = 200
  setHeader(key: string, value: string) { this.headers.set(key.toLowerCase(), value) }
  writeHead(status: number, extra: Record<string, string> = {}) {
    this.statusCode = status
    for (const [k, v] of Object.entries(extra)) this.setHeader(k, String(v))
  }
  _write(chunk: Buffer, _: BufferEncoding, done: () => void) { this.body.push(chunk); done() }
}

async function from(app: Awaited<ReturnType<typeof createHandler>>, path: string) {
  const req = {
    url: path, method: 'GET', socket: { remoteAddress: '127.0.0.1' },
    headers: { host: 'play.example', 'x-real-ip': '192.0.2.8', 'x-forwarded-proto': 'https' },
  } as unknown as IncomingMessage
  const res = new ResponseSink()
  const finished = once(res, 'finish')
  await app(req, res as unknown as ServerResponse)
  await finished
  return res
}

test('public static handler exposes the shell and fingerprinted objects only', async t => {
  const base = resolve('work/pass2/release')
  await mkdir(base, { recursive: true })
  const dir = await mkdtemp(join(base, 'site-'))
  t.after(async () => {
    assert.equal(dirname(resolve(dir)), base)
    await rm(dir, { recursive: true, force: true })
  })
  const icon = 'mark.f6ac59801fe604d9.svg'
  const privateFiles = ['release-input.json', 'turntable.html', 'scratch.js', 'probe.0123456789abcdef.html']
  await writeFile(join(dir, 'index.html'), '<html data-assets=\'{}\'>game</html>')
  await writeFile(join(dir, icon), '<svg/>')
  for (const file of privateFiles) await writeFile(join(dir, file), 'excluded')
  const app = await createHandler({ mode: 'public', origins: 'https://play.example', directory: dir, operations: new Operations() })
  const page = await from(app, '/')
  assert.equal(page.statusCode, 200)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  const mark = await from(app, '/' + icon)
  assert.equal(mark.statusCode, 200)
  assert.match(mark.headers.get('cache-control')!, /immutable/)
  for (const file of privateFiles) assert.equal((await from(app, '/' + file)).statusCode, 404, file)
})
