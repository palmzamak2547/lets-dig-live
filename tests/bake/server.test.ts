import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { LiveAudio, normalizeLive, signaturePrompt } from '../../server/audio/live.ts'
import { createAudioRoute, validBirth, validFacts } from '../../server/audio/index.ts'
import { readJson, writeJson } from '../../server/audio/files.ts'
import { Provider } from '../../server/audio/provider.ts'
import { mock, recipe, scratch, tone } from './fixture.ts'
import { echoWords } from '../../src/audio/facts.ts'
import { firstWords, FORMS, ORES, type DNA } from '../../src/core/dna.ts'
import { FLOORS } from '../../src/core/mine.ts'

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
  // Golden v1 addresses. A migration must not orphan an existing Hall recording.
  assert.equal(born.signature, '/api/audio/clip/e5966f15043fcbda229f84c56d91f5d289b9050bde24b309981f878d48ab0ef0.mp3')
  assert.equal(born.voice, '/api/audio/clip/e01bd1804c5c53fc2f8b477c66a359df066f762bfbed2678f00224bbbaca49cb.mp3')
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

test('twelve roots, three forms and five grades produce bounded templates and two real script lines', () => {
  const prompts = new Set<string>()
  for (const [i, ore] of ORES.entries()) for (const [form, item] of FORMS.entries()) for (let grade = 1; grade <= 5; grade++) {
    const dna: DNA = {
      version: 2, form, grade, seed: grade === 1 ? 0 : 0xffffffff,
      alloy: ORES.map((_, j) => j === i ? 5 : 1)
    }
    assert.ok(validBirth({ lang: 'th', dna }))
    const prompt = signaturePrompt(dna)
    assert.ok(prompt.includes('Root ' + ore.note) && prompt.toLowerCase().includes(item.en.toLowerCase()))
    assert.ok(prompt.length <= 450 && !/undefined|NaN|\[object/.test(prompt))
    for (const [j, ingredient] of ORES.entries()) assert.ok(prompt.includes(dna.alloy[j] + ' ' + ingredient.en))
    prompts.add(prompt)
    assert.match(firstWords(dna).th, /[ก-๙]/)
    assert.match(firstWords(dna).en, /[a-z]/)
  }
  assert.equal(prompts.size, 12 * 3 * 5)
})

const deep: DNA = { version: 2, form: 1, seed: 25925, grade: 4, alloy: [1, 0, 0, 0, 2, 0, 0, 0, 9, 0, 4, 0] }

test('version, alloy length, form and history bounds must agree before the provider is reachable', async t => {
  const { post, calls } = await serve(t)
  const memory = { kind: 'memory', floor: FLOORS, coins: 8, collapsed: true, lang: 'en' }
  assert.ok(validFacts(memory))
  assert.equal((await post('echo', { ...memory, floor: FLOORS + 1 })).status, 400)
  for (const dna of [
    { ...recipe, version: 2 }, { ...recipe, form: 1 }, { ...deep, version: 1 }, { ...deep, version: 3 },
    { ...deep, form: 3 }, { ...deep, form: 1.5 }, { ...deep, grade: 6 }, { ...deep, seed: 2 ** 32 },
    { ...deep, alloy: deep.alloy.slice(0, 11) }, { ...deep, alloy: [...deep.alloy, 0] },
    { ...deep, alloy: deep.alloy.map((x, i) => i === 8 ? '9' : x) }, { ...deep, text: 'untrusted' }
  ]) {
    assert.equal((await post('birth', { lang: 'th', dna })).status, 400)
  }
  assert.equal(calls.length, 0)
})

test('v2 voices follow language and dominant ore while the Hall shares a single strike per form', async t => {
  const { post, dir, calls } = await serve(t)
  await writeJson(join(dir, 'voices.json'), {
    room: 'hall', voices: { spirit: { id: 'glassVoice' }, bronze: { id: 'brassVoice' } }
  })
  const birth = async (dna: DNA, lang: 'en' | 'th') => (await post('birth', { dna, lang })).json()
  const signatures = new Set<string>()
  for (const form of [0, 1, 2]) {
    const dna = { ...deep, form }
    const born = await birth(dna, 'en')
    assert.equal(born.fallback, false, born.reason)
    assert.deepEqual(born.words, firstWords(dna))
    signatures.add(born.signature)
    const before = calls.length
    const replay = await (await post('replay', { dna, lang: 'th' })).json()
    assert.equal(replay.signature, born.signature)
    assert.equal(replay.voice, undefined)
    assert.equal(calls.length, before)
  }
  assert.equal(signatures.size, 3)
  const thai = await birth(deep, 'th')
  assert.ok(signatures.has(thai.signature))
  const lastLight = { ...deep, alloy: ORES.map((_, i) => i === 11 ? 16 : 0) }
  const bright = await birth(lastLight, 'en')
  assert.ok(bright.voice && !signatures.has(bright.signature))
  const fx = calls.filter(c => c.path === '/v1/sound-generation')
  assert.equal(fx.length, 4)
  assert.equal(fx[1].payload.text, signaturePrompt(deep))
  assert.equal(fx[1].payload.duration_seconds, 1.2)
  assert.equal(fx[1].payload.loop, false)
  const bronze = calls.filter(c => c.path === '/v1/text-to-speech/brassVoice')
  assert.equal(bronze.length, 4)
  assert.equal(bronze[3].payload.language_code, 'th')
  assert.equal(bronze[3].payload.text, firstWords(deep).th)
  assert.equal(calls.find(c => c.path === '/v1/text-to-speech/glassVoice')?.payload.text, firstWords(lastLight).en)
  const count = calls.length
  assert.deepEqual(await birth(deep, 'th'), thai)
  assert.equal(calls.length, count)
})

test('a single-signature cap keeps the strike and retries only unfunded first words after rollover', async t => {
  const dir = await scratch(t)
  const { book, state, calls } = mock(dir, { dailyCap: 48 })
  const live = new LiveAudio(new Provider(book))
  const born = await live.birth(deep, 'en')
  assert.ok(born.signature && !born.voice && born.fallback)
  await writeJson(join(dir, 'voices.json'), { voices: { spirit: { id: 'glassVoice' } } })
  const missed = await live.birth(deep, 'en')
  assert.equal(missed.reason, 'insufficient-credits')
  assert.equal(missed.signature, born.signature)
  state.now += 86400000
  const full = await live.birth(deep, 'en')
  assert.equal(full.fallback, false, full.reason)
  assert.equal(full.signature, born.signature)
  assert.equal(calls.filter(c => c.path === '/v1/sound-generation').length, 1)
  assert.equal(calls.filter(c => c.path.startsWith('/v1/text-to-speech/')).length, 1)
  const estimate = await readJson(join(dir, 'estimate-2026-12-16-live.json'), { plan: {} })
  assert.deepEqual(estimate.plan, { signature: 0, birth: firstWords(deep).en.length })
})
