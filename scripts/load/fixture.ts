import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHandler } from '../../server/app.ts'
import { makeChainApi } from '../../server/chain/index.ts'
import { ChainFault } from '../../server/chain/kub.ts'
import { Operations } from '../../server/ops.ts'
import { groupFor, publicOrigin, routes, target, validate } from './network.ts'
import { documentMap, hallState } from './seat.ts'
import { fixtureCheck } from './soak.ts'

process.env.LETSDIG_OFFLINE = '1'
for (const args of [[], ['http://127.0.0.1'], [publicOrigin + '/en'], [publicOrigin + '.invalid'], [publicOrigin, '--more']]) {
  assert.throws(() => target(args))
}
assert.equal(target([publicOrigin]), publicOrigin)
assert.throws(() => fixtureCheck(0))
for (const url of ['/api/chain/relay', '/api/audio/birth', '/api/session?x', '//example.invalid', '/assets/../x']) {
  assert.throws(() => groupFor(url))
}
assert.throws(() => documentMap(Buffer.from('<html>'), 'th'))
assert.throws(() => hallState(Buffer.from('{"status":"disabled","reason":"rate"}')))
assert.throws(() => hallState(Buffer.from('{"status":"online"}')))
assert.throws(() => validate('/assets/app-AbCdEf12.js', Buffer.from('index'), { 'content-type': 'text/html' }))
assert.throws(() => validate('/audio/practice.0000000000000000.ogg', Buffer.from('OggS'), {
  'content-type': 'audio/ogg', 'cache-control': 'immutable',
}))

let handler: Awaited<ReturnType<typeof createHandler>>
let starts = 0, received = 0, heardCookies = 0
const server = createServer((req, res) => {
  req.headers['x-real-ip'] = '127.0.0.1'
  req.headers['x-forwarded-proto'] = 'https'
  received++
  if (req.method === 'POST') {
    assert.equal(req.url, routes.session)
    starts++
  } else {
    assert.equal(req.method, 'GET')
    if (req.url?.startsWith('/api/') && req.headers.cookie) heardCookies++
  }
  void handler(req, res)
})
await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
try {
  const socket = server.address()
  assert.ok(socket && typeof socket === 'object')
  handler = await createHandler({
    mode: 'public', origins: 'https://127.0.0.1:' + socket.port,
    chain: makeChainApi(() => { throw new ChainFault('reserve') }), operations: new Operations(() => {}),
  })
  const result = await fixtureCheck(socket.port)
  await mkdir('work/live/load', { recursive: true })
  await writeFile('work/live/load/fixture.json', JSON.stringify(result, null, 2) + '\n')
  console.log({ pid: process.pid, received, starts, heardCookies, errors: result.errors, laps: result.laps,
    failed: result.traffic.failed, issues: result.players.map(row => row.failures), ok: result.ok })
  assert.equal(result.ok, true)
  assert.equal(received, result.traffic.requests)
  assert.equal(starts, 2)
  assert.equal(heardCookies, result.traffic.apiRequests - starts)
  assert.equal(result.traffic.distinctDeviceCookies, 2)
  assert.equal(result.traffic.groups.models.requests, 4)
  assert.deepEqual(result.players.map(row => row.lang), ['th', 'en'])
  assert.deepEqual(result.players.map(row => row.format), ['primary', 'AAC'])
} finally {
  await new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections() })
}
