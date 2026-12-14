import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { CreditBook, periodName } from '../../server/audio/ledger.ts'
import { Provider } from '../../server/audio/provider.ts'
import { mock, scratch } from './fixture.ts'

const readLedger = async (dir: string) => JSON.parse(await readFile(join(dir, 'ledger.json'), 'utf8')).periods

test('missing key, offline verification, build deadline and invalid caps all prevent transport', async t => {
  const dir = await scratch(t)
  for (const overrides of [
    { key: undefined }, { dailyCap: 0 }, { dailyCap: NaN }, { offline: true },
    { now: () => Date.parse('2026-12-13T23:00:00Z') }
  ]) {
    const { book, calls } = mock(dir, overrides)
    await assert.rejects(() => book.estimate({ sample: 40 }))
    assert.equal(calls.length, 0)
  }
  assert.equal(periodName(Date.parse('2026-12-14T16:59:59Z')), '2026-12-14')
  assert.equal(periodName(Date.parse('2026-12-14T17:00:00Z')), '2026-12-15')
})

test('guard binds host and endpoint before any credential can be attached', async t => {
  const { book, calls } = mock(await scratch(t))
  const spec = { path: '/v1/sound-generation', params: { local: true }, reserve: 100, purpose: 'fixture' }
  const tx = book.transport(spec)
  await assert.rejects(() => tx.wrapped('https://example.invalid/v1/sound-generation'), /wrong-endpoint/)
  await assert.rejects(() => tx.wrapped('https://api.elevenlabs.io/v1/music'), /wrong-endpoint/)
  const endpoint = 'https://api.elevenlabs.io/v1/sound-generation'
  await assert.rejects(() => book.transport({ ...spec, reserve: 0 }).wrapped(endpoint, { method: 'POST' }), /invalid-reservation/)
  await assert.rejects(() => book.transport({ ...spec, attempt: 4 }).wrapped(endpoint, { method: 'POST' }), /invalid-reservation/)
  assert.equal(calls.length, 0)
})

test('two processes serialize duplicate requests and enforce the same daily cap', async t => {
  const dir = await scratch(t)
  const { book, config, calls } = mock(dir, { dailyCap: 75 })
  const api = new Provider(book), other = new Provider(new CreditBook(config))
  const results = await Promise.all([api.effect('one bell', 1, false), other.effect('one bell', 1, false)])
  assert.deepEqual(results[0].data, results[1].data)
  assert.equal(results.filter(item => item.cached).length, 1)
  assert.equal(calls.filter(c => c.path === '/v1/sound-generation').length, 1)
  await assert.rejects(() => api.effect('two bells', 1, false), /insufficient-credits/)
  const ledger = await readLedger(dir)
  const period = ledger['2026-12-15']
  assert.equal(period.cap, 75)
  assert.equal(period.charges.length, 1)
  assert.equal(period.charges[0].debit, 40)
  assert.deepEqual(period.charges[0].concurrency, [1, 2])
  assert.ok(calls.every(x => x.authenticated && x.redirect === 'error'))
  assert.equal(JSON.stringify(ledger).includes(config.key!), false)
})

test('an ambiguous network result stays charged and cannot be submitted twice', async t => {
  const dir = await scratch(t)
  const { state, book, calls } = mock(dir, { dailyCap: 90 })
  const api = new Provider(book)
  state.interrupted = '/v1/sound-generation'
  await assert.rejects(() => api.effect('uncertain', 1, false), /network/)
  state.interrupted = ''
  await assert.rejects(() => api.effect('uncertain', 1, false), /previous-attempt-uncertain/)
  assert.equal(calls.filter(c => c.path === '/v1/sound-generation').length, 1)
  const first = (await readLedger(dir))['2026-12-15'].charges[0]
  assert.equal(first.debit, 40)
  assert.equal(first.state, 'failed')
  await assert.rejects(() => api.effect('over cap', 2, false), /insufficient-credits/)
})

test('bad quota, held costs without headers and price drift all fail conservatively', async t => {
  const dir = await scratch(t)
  const { state, book, calls } = mock(dir)
  const api = new Provider(book)
  state.available = -10
  await assert.rejects(() => api.effect('unknown quota', 1, false), /quota-format/)
  state.available = 8000
  state.noCost = true
  const res = await api.effect('header omitted', 1, false)
  assert.equal(res.reported, false)
  assert.equal(res.debit, 40)
  state.noCost = false
  state.misprice = '/v1/sound-generation'
  await api.effect('pricing changed', 1, false)
  const requests = calls.length
  await assert.rejects(() => api.effect('should refuse', 1, false), /price-review/)
  assert.equal(calls.length, requests)
})

test('a batch snapshot charges intervening reservations and refreshes without leaking into live checks', async t => {
  const dir = await scratch(t)
  const { state, calls, book, config } = mock(dir)
  const api = new Provider(book)
  const other = new Provider(new CreditBook(config))
  const reads = () => calls.filter(c => c.path === '/v1/user/subscription').length
  state.available = 5000
  await book.estimate({ scenes: 120 })
  state.available = 95
  state.now += 12500
  await api.effect('bell', 1, false)
  await other.effect('sonar', 1, false)
  await assert.rejects(() => api.effect('tap', 1, false), /insufficient-credits/)
  assert.equal(reads(), 3)
  state.available = 124
  await book.estimate({ birth: 40 }, 'live')
  assert.equal(reads(), 4)
  state.now += 1700
  state.available = 0
  await assert.rejects(() => api.effect('tap', 1, false), /insufficient-credits/)
  assert.equal(reads(), 5)
})
