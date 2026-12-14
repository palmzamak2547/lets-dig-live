import assert from 'node:assert/strict'
import test from 'node:test'
import { zlibSync } from 'fflate'
import { dailySeed } from '../src/core/day.ts'
import { fresh } from '../src/core/profile.ts'
import { practice } from '../src/core/supply.ts'
import { pack, unpack } from '../src/storage/code.ts'
import { Recovery, type SaveIssue } from '../src/storage/recovery.ts'
import { checksum, maxSave } from '../src/storage/snapshot.ts'

function session(day = '', stage = false) {
  const data = new Map<string, string>()
  const issues: SaveIssue[] = []
  const saves = new Recovery(issue => issues.push(issue), {
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v) },
  })
  const g = saves.load(stage, day, 369)
  g.phaseTo('camp')
  g.strikes = 4
  return { g, saves, issues, data }
}

function source() {
  const a = session()
  const p = a.g.p
  p.light.hall = '0x' + '1'.repeat(40)
  p.light.pending.push({
    hall: p.light.hall, guest: '0x' + '2'.repeat(40), id: 'a'.repeat(32), x: 0, y: 215,
    floor: 36, lost: false, rare: 5, flawless: 1,
  })
  p.stock[0] = 4
  p.best = p.record = 11
  p.dives = 7
  p.history.push({ floor: 11, lost: false, count: 39, bonus: 1, seconds: 44, assisted: false })
  p.picks.push({ dna: { version: 1, form: 0, grade: 3, seed: 119, alloy: [5, 7, 4, 0] }, reroll: 2 })
  p.equipped = 0
  // Data that belongs to other stores must not become portable accidentally.
  Object.assign(p, { privateKey: 'excluded', etch: { signed: 'excluded' }, address: p.light.hall })
  Object.assign(p.history[0], { proof: 'excluded' })
  Object.assign(p.picks[0].dna, { owner: 'excluded' })
  a.g.dive()
  a.g.tick(.6)
  a.g.dig(0, 1)
  a.g.ping()
  return a
}

test('compact codes preserve the shaft and inventory while excluding identities, signed history and unsettled claims', async () => {
  const { saves, g } = source()
  const code = await saves.exportCode(g)
  assert.ok(code && /^LD1\.[0-9a-f]{8}\.[\w-]+$/.test(code))
  const raw = await unpack(code)
  assert.ok(code.length < raw.length)
  assert.doesNotMatch(raw, /excluded|0x[\da-f]{40}|a{32}|privateKey|address|proof|etch/)
  const b = session()
  const restored = await b.saves.importCode(' \n' + code.slice(0, 44) + ' \n' + code.slice(44))
  assert.ok(restored)
  assert.equal(b.saves.resumed, true)
  assert.equal(restored.phase, 'mine')
  assert.equal(restored.y, g.y)
  assert.equal(restored.shaft?.landing,24)
  assert.equal(restored.lift,24)
  assert.deepEqual(restored.grid, g.grid)
  assert.deepEqual(restored.bag, g.bag)
  assert.deepEqual(restored.p.light, practice())
  assert.equal(restored.p.history[0].assisted, true)
  assert.equal(restored.p.best + restored.p.record, 0)
  assert.equal(restored.p.picks[0].reroll, 2)
  assert.equal(restored.assist, true)
  assert.equal(restored.stage || restored.attract, false)
  assert.equal(restored.events.length, 0)
  restored.climb()
  restored.tick(1.4)
  assert.ok(restored.p.history[0].assisted)
  assert.equal(restored.p.record, 0)
  assert.equal(restored.p.dives, 8)
  assert.ok(b.saves.flush(restored))
  const later = b.saves.load(false, '', 0)
  assert.ok(later.assist)
  assert.equal(later.p.dives, 8)
  assert.deepEqual(b.issues, [])
  assert.equal(g.p.light.pending.length, 1)
})

test('recomputed checksums confer no signed status or Stage controls', async () => {
  const { saves, g } = source()
  const { resume, ...p } = JSON.parse(await unpack((await saves.exportCode(g))!))
  p.best = 36
  p.record = 36
  p.stage = true
  p.history[0].assisted = false
  p.light = g.p.light
  resume[1][2] = false
  resume[1][3].stage = true
  resume[1][3].attract = true
  resume[1][3].events = [{ type: 'quench' }]
  resume[0] = checksum(JSON.stringify(p) + JSON.stringify(resume[1]))
  const code = await pack(JSON.stringify({ ...p, resume }))
  const b = session()
  const restored = await b.saves.importCode(code)
  assert.ok(restored?.assist)
  assert.equal(restored.stage || restored.attract, false)
  assert.deepEqual(restored.events, [])
  assert.equal(restored.p.history[0].assisted, true)
  assert.equal(restored.p.best + restored.p.record, 0)
  assert.deepEqual(restored.p.light, practice())
  assert.equal('stage' in restored.p, false)
})

test('invalid copies, old maps, Stage and pending balances cannot replace the active save', async () => {
  const { g, saves } = session()
  g.p.stock[3] = 1
  const code = (await saves.exportCode(g))!
  const dst = session()
  dst.g.p.coins = 99
  dst.saves.flush(dst.g)
  const previous = dst.data.get('letsdig.story.v1')
  for (const bad of ['', 'DM1.', code.slice(1), code.slice(0, -1), code + 'a', await pack('{}'), await pack(JSON.stringify(fresh(1)))]) {
    assert.equal(await dst.saves.importCode(bad), null)
    assert.equal(dst.issues.at(-1), 'invalid')
    assert.equal(dst.data.get('letsdig.story.v1'), previous)
  }
  const held = source()
  assert.equal(await held.saves.importCode(code), null)
  assert.deepEqual(held.issues, ['pending'])
  assert.equal(held.g.p.light.pending.length, 1)
  const daily = session('2026-12-13')
  assert.equal(await daily.saves.importCode(code), null)
  assert.deepEqual(daily.issues, ['different-day'])
  const dayCode = (await daily.saves.exportCode(daily.g))!
  assert.equal(await session('2026-12-14').saves.importCode(dayCode), null)
  const sameDay = session('2026-12-13')
  const imported = await sameDay.saves.importCode(dayCode)
  assert.equal(imported?.p.seed, dailySeed('2026-12-13'))
  assert.equal(imported?.assist, true)
  const stage = session('', true)
  assert.equal(await stage.saves.exportCode(stage.g), null)
  assert.equal(await stage.saves.importCode(code), null)
})

test('codes recover offline with older codec support and bound the decoded size', async () => {
  const payload = 'A small ore sample'
  const native = await pack(payload)
  const cs = globalThis.CompressionStream, ds = globalThis.DecompressionStream
  let older: string
  const oversized = Buffer.from(zlibSync(new Uint8Array(maxSave + 2))).toString('base64url')
  const tooBig = 'LD1.' + checksum(oversized) + '.' + oversized
  await assert.rejects(unpack(tooBig))
  try {
    Reflect.set(globalThis, 'CompressionStream', undefined)
    Reflect.set(globalThis, 'DecompressionStream', undefined)
    older = await pack(payload)
    assert.equal(await unpack(native), payload)
    await assert.rejects(unpack(tooBig))
  } finally {
    globalThis.CompressionStream = cs
    globalThis.DecompressionStream = ds
  }
  assert.equal(await unpack(older), payload)
})

test('a slot switch cancels in-progress replacement and never writes into the new slot', async () => {
  const a = source(), dst = session()
  const code = (await a.saves.exportCode(a.g))!
  const importing = dst.saves.importCode(code)
  const active = dst.saves.load(false, '2026-12-14', 100)
  assert.ok(dst.saves.flush(active))
  assert.equal(await importing, null)
  assert.equal(dst.data.has('letsdig.story.v1'), false)
  assert.equal(active.p.nonce, 100)
  assert.equal(active.assist, false)
  assert.deepEqual(dst.issues, [])
})
