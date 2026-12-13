import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { LiveAudio, normalizeLive } from '../../server/audio/live.ts'
import { createAudioRoute } from '../../server/audio/index.ts'
import { writeJson } from '../../server/audio/files.ts'
import { Provider } from '../../server/audio/provider.ts'
import { mock, recipe, scratch, tone } from './fixture.ts'
import { echoWords } from '../../src/audio/facts.ts'

async function serve(t: TestContext, offline = false) {
  const dir = await scratch(t)
  const { book, calls } = mock(dir, { offline })
  const router = createAudioRoute(new LiveAudio(new Provider(book)))
  const server = createServer(async (req, res) => {
    if (!await router(req, res)) { res.writeHead(404); res.end() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>(resolve => {
    server.closeAllConnections()
    server.close(() => resolve())
  }))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected loopback server')
  const base = 'http://127.0.0.1:' + address.port
  const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
    fetch(base + '/api/audio/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
      body: JSON.stringify(data)
    })
  return { base, post, calls, dir }
}

test('offline birth and Echo remarks remain truthful with no API access', async t => {
  const { base, post, calls } = await serve(t, true)
  const res = await fetch(base + '/api/audio/status')
  assert.deepEqual(await res.json(), { enabled: false })
  const birth = await (await post('birth', { dna: recipe, lang: 'th' })).json()
  assert.equal(birth.fallback, true)
  assert.ok(birth.words.en && birth.words.th)
  assert.ok(!birth.signature && !birth.voice)
  const facts = { kind: 'memory', floor: 3, coins: 7, collapsed: true } as const
  const echo = await (await post('echo', { ...facts, lang: 'en' })).json()
  assert.deepEqual(echo.words, echoWords(facts))
  assert.match(echo.words.th, /3/)
  assert.equal(calls.length, 0)
})

test('a silent live clip cannot replace the audible fallback', async () => {
  const silent = tone(.65)
  silent.fill(0, 44)
  await assert.rejects(() => normalizeLive(silent, -16), /live-normalization/)
})

test('strict request shapes and rate limits prevent arbitrary generation', async t => {
  const { base, post, calls } = await serve(t, true)
  const data = { dna: recipe, lang: 'th' }
  assert.equal((await post('birth', data, { Origin: 'https://example.invalid' })).status, 403)
  assert.equal((await post('birth', data, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('birth', { ...data, text: 'x'.repeat(1024) })).status, 413)
  for (const bogus of [
    { ...data, text: 'send this' }, { ...data, lang: 'unknown' },
    { ...data, dna: { ...data.dna, model: 'untrusted' } },
    { ...data, dna: { ...data.dna, alloy: [0, 0, 0, 0] } }
  ]) assert.equal((await post('birth', bogus)).status, 400)
  assert.equal((await post('echo', {
    floor: -1, coins: 6, kind: 'memory', lang: 'en', collapsed: false
  })).status, 400)
  assert.equal((await fetch(base + '/api/audio/clip/not-a-hash.mp3')).status, 404)
  for (let i = 0; i < 12; i++) assert.equal((await post('birth', data)).status, 200)
  assert.equal((await post('birth', data)).status, 429)
  assert.equal((await post('replay', data)).status, 200)
  assert.equal(calls.length, 0)
})

test('live birth never designs a voice and caches one signature per DNA, replay is read-only', async t => {
  const { base, post, calls, dir } = await serve(t)
  await writeJson(join(dir, 'voices.json'), {
    room: 'hall', voices: { spirit: { id: 'voiceTest' }, echo: { id: 'echoVoice' } }
  })
  const data = { dna: recipe, lang: 'th' }
  const firstRead = await (await post('replay', data)).json()
  assert.equal(firstRead.fallback, true)
  assert.equal(calls.length, 0)
  const born = await (await post('birth', data)).json()
  assert.equal(born.fallback, false, born.reason)
  assert.ok(born.voice && born.signature)
  for (const url of [born.signature, born.voice]) {
    assert.match(url, /^\/api\/audio\/clip\/[0-9a-f]{64}\.mp3$/)
    const file = await fetch(base + url)
    assert.equal(file.headers.get('content-type'), 'audio/mpeg')
    assert.ok((await file.arrayBuffer()).byteLength > 1024)
  }
  const total = calls.length
  assert.deepEqual(await (await post('replay', data)).json(), born)
  assert.deepEqual(await (await post('birth', data)).json(), born)
  assert.equal(calls.length, total)
  const english = await (await post('birth', { lang: 'en', dna: {
    form: 0, seed: recipe.seed, alloy: recipe.alloy, grade: 3, version: 1
  } })).json()
  assert.equal(english.signature, born.signature)
  assert.notEqual(english.voice, born.voice)
  assert.equal(calls.filter(c => c.path === '/v1/sound-generation').length, 1)
  const beforeTrade = calls.length
  const trade = await (await post('echo', { kind: 'haul', coins: 40, floor: 5, collapsed: false, lang: 'th' })).json()
  assert.equal(trade.fallback, false)
  assert.match(trade.words.th, /40/)
  assert.equal(calls.at(-1)?.payload.text, trade.words.th)
  assert.deepEqual(calls.slice(beforeTrade).map(c => c.path), ['/v1/user/subscription', '/v1/text-to-speech/echoVoice'])
  assert.equal(calls.filter(c => c.path.includes('text-to-voice')).length, 0)
})
