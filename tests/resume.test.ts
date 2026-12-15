import assert from 'node:assert/strict'
import test from 'node:test'
import { journey } from '../scripts/descent.ts'
import { BEAT, slots } from '../src/core/beat.ts'
import { dailySeed, profileSlot } from '../src/core/day.ts'
import { DigGame, type Phase } from '../src/core/game.ts'
import { at, BOTTOM, EMPTY, WIDTH } from '../src/core/mine.ts'
import { fresh, type Profile } from '../src/core/profile.ts'
import { Recovery, type SaveIssue } from '../src/storage/recovery.ts'
import { capture } from '../src/storage/run.ts'
import { checksum, readSnapshot, snapshot } from '../src/storage/snapshot.ts'

const story = { key: profileSlot(false, ''), day: '', stage: false }
const key = story.key
class Memory {
  data = new Map<string, string>()
  writes = 0
  getItem(name: string) { return this.data.get(name) ?? null }
  setItem(name: string, text: string) {
    if (name === key) this.writes++
    this.data.set(name, text)
  }
}

function setup(p?: Profile) {
  const store = new Memory()
  const issues: SaveIssue[] = []
  if (p) store.setItem(key, JSON.stringify(p))
  const saves = new Recovery(issue => issues.push(issue), store)
  const g = saves.load(false, '', 42)
  for (let i = 0; i < 4; i++) { g.coldStrike(); g.tick(.6) }
  return { store, saves, g, issues }
}

function same(a: DigGame, b: DigGame) {
  assert.equal(b.phase, a.phase)
  assert.deepEqual(b.p, a.p)
  assert.deepEqual(capture(b), capture(a))
  assert.deepEqual(b.grid, a.grid)
  assert.deepEqual(b.events, [])
  assert.equal(b.paused, false)
  assert.equal(b.stage || b.attract, false)
}

function roundTrip(g: DigGame) {
  const result = readSnapshot(snapshot(g, story), story)
  assert.equal(result.note, undefined, 'restore failed in ' + g.phase + ' at ' + g.time)
  assert.equal(result.resumed, true)
  same(g, result.game)
  return result.game
}

test('v1 four-ore profiles, picks, Stage rehearsal, UTC maps and return timing remain isolated', () => {
  const p = fresh(3)
  p.stock[0] = 4
  p.picks.push({ dna: { version: 1, grade: 1, form: 0, alloy: [16, 0, 0, 0], seed: 123 }, reroll: 1 })
  p.equipped = 0
  const old = { ...p, stock: p.stock.slice(0, 4), flawless: p.flawless.slice(0, 4),
    seals: undefined, light: undefined, geodes: undefined }
  const memory = new Memory(), issues: SaveIssue[] = []
  let now = 4_000
  const saves = new Recovery(issue => issues.push(issue), memory, () => now)
  assert.equal(saves.load(false, '', 9).p.seed, 9)
  assert.equal(saves.awayMs, 0)
  memory.setItem(key, JSON.stringify(old))
  const g = saves.load(false, '', 10)
  assert.ok(saves.awayMs > 0)
  assert.deepEqual(g.p, p)
  g.phaseTo('camp')
  assert.ok(saves.flush(g))
  assert.deepEqual(JSON.parse(memory.getItem(key)!), p)
  now += 121_002
  assert.deepEqual(saves.load(false, '', 11).p, p)
  assert.equal(saves.awayMs, 121_002)
  now = 500
  saves.load(false, '', 11)
  assert.equal(saves.awayMs, 1)
  const day = '2026-12-13', daily = saves.load(false, day, 11)
  assert.equal(daily.p.seed, dailySeed(day))
  daily.phaseTo('camp')
  daily.dive()
  assert.ok(saves.flush(daily))
  const stage = saves.load(true, day, 16)
  stage.jump(4)
  assert.ok(!saves.flush(daily))
  assert.ok(saves.flush(stage))
  const original = memory.getItem(profileSlot(true, day))
  stage.attract = true
  assert.ok(!saves.flush(stage))
  assert.equal(memory.getItem(profileSlot(true, day)), original)
  assert.equal(saves.load(true, '', 0).phase, 'cold')
  assert.equal(saves.load(false, '2026-12-14', 12).phase, 'cold')
  same(daily, saves.load(false, day, 2))
  assert.deepEqual(saves.load(false, '', 0).p, p)
  assert.deepEqual(issues, [])
  saves.dispose()
})

test('shaft, pulse, monster and held ore resume from one atomic save with no repeated events', () => {
  const { saves, g, issues, store } = setup()
  g.dive()
  for (let i = 0; i < 12 && !g.mob; i++) { g.tick(.6); g.dig(0, 1) }
  assert.ok(g.mob)
  assert.ok(g.bag[0])
  g.ping()
  g.tick(.43)
  assert.ok(g.mob.stun > g.time && capture(g).wave.length > 0)
  assert.ok(saves.flush(g))
  const count = store.writes
  assert.ok(saves.flush(g))
  assert.equal(store.writes, count)
  const next = saves.load(false, '', 7)
  assert.equal(saves.resumed, true)
  same(g, next)
  g.events.length = 0
  for (let i = 0; i < 72; i++) {
    if (i === 36) { next.dig(0, 1); g.dig(0, 1) }
    next.tick(.05); g.tick(.05)
    assert.deepEqual(next.events, g.events)
    next.events.length = g.events.length = 0
  }
  same(g, next)
  assert.deepEqual(issues, [])
})

test('cold strikes, stalls and non-default forge selections resume exactly', () => {
  const cold = new DigGame(fresh(2))
  cold.coldStrike()
  cold.tick(.14)
  cold.coldStrike()
  const next = roundTrip(cold)
  for (let n = 0; n < 2; n++) { next.tick(.2); next.coldStrike() }
  assert.equal(next.phase, 'camp')
  next.p.met = true
  next.p.stock[1] = 7
  next.shop()
  next.sell(1)
  const forge = roundTrip(next)
  forge.forge()
  forge.selectForm(2)
  forge.adjust(1, 1)
  forge.rerollTool()
  const again = roundTrip(forge)
  assert.equal(again.mixTotal, 4)
  assert.equal(again.form, 2)
  assert.equal(again.p.stock[1], 5)
})

test('a first forge waits through idle, restore and recipe edits until the player starts', () => {
  let {g}=setup()
  g.p.stock[0]=6
  g.forge()
  g.startFire(false,true)
  g.readyFire()
  assert.ok(g.forgePreview)
  g.tick(12)
  g.hammer()
  g=roundTrip(g)
  g.tick(45)
  assert.ok(g.forgePreview)
  assert.equal(g.p.stock[0],6)
  assert.equal(g.heat.played,0)
  assert.ok(g.heat.results.every(n=>n===-1))
  g.back()
  assert.equal(g.phase,'forge')
  g.startFire(false,true)
  g.tick(3)
  g.readyFire()
  assert.ok(!g.forgePreview&&g.heat.start-g.time>=1.09)
  g=roundTrip(g)
  for(const beat of slots(g.heat)){
    g.tick(g.heat.start+beat*BEAT-g.time)
    g.hammer()
  }
  assert.deepEqual(g.heat.results,Array(7).fill(2))
  g.tick(.72)
  g.tick(3)
  assert.ok(g.p.tuned)
  g.forge()
  g.startFire(false,true)
  assert.equal(g.phase,'fire')
  assert.equal(g.forgePreview,false)
})

test('fire, timed reply, quench and birth keep the same tool, costs and grade across every beat', () => {
  let { g } = setup()
  g.p.stock[0] = 3
  g.p.flawless[0] = 1
  g.forge()
  g.selectForm(1)
  g.startFire()
  for (const beat of slots(g.heat)) {
    g.tick(g.heat.start + beat * BEAT - g.time)
    g = roundTrip(g)
    g.hammer()
    g = roundTrip(g)
  }
  assert.deepEqual(g.heat.results, [2, 2, 2, 2, 2, 2, 2])
  assert.equal(g.heat.played, 3)
  g.tick(.7)
  assert.equal(g.phase, 'quench')
  assert.equal(g.p.stock[0], 0)
  g = roundTrip(g)
  assert.equal(g.pick.dna.grade, 5)
  g.tick(3)
  assert.equal(g.phase, 'birth')
  assert.deepEqual(g.events.map(e => e.type), ['phase', 'birth'])
  g.rename()
  g = roundTrip(g)
  g.tick(15)
  assert.equal(g.p.picks.length, 1)
  assert.equal(g.pick.reroll, 1)
  assert.equal(g.p.nonce, 1)
  assert.equal(g.p.stock[0], 0)
  g.hall()
  const h = roundTrip(g)
  h.back()
  assert.equal(h.phase, 'birth')
})

test('an opened geode stays paid once, including the final shell and correct pitch bonus', () => {
  const { g } = setup()
  g.p.geodes = [at(0, 15)]
  g.p.cleared = [...g.p.geodes]
  g.grid[at(0, 15)] = EMPTY
  g.geodes()
  g.shakeStone()
  g.guessNote(g.stone!.ore)
  const saved = roundTrip(g)
  saved.crack()
  const prize = roundTrip(saved)
  assert.ok(prize.prize?.bonus)
  const { ore, amount } = prize.prize
  prize.crack()
  assert.equal(prize.p.stock[ore], amount + 1)
  assert.equal(prize.p.flawless[ore], 1)
  assert.equal(prize.p.geodes.length, 0)
})

test('last-breath boarding survives reloading on the lift and banks the full haul once', () => {
  const { g, saves, issues } = setup()
  g.dive()
  g.tick(.6)
  g.dig(0, 1)
  g.air = .001
  g.climb()
  g.tick(.83)
  const a = roundTrip(g)
  assert.equal(a.phase,'return')
  assert.equal(a.air,.001)
  a.climb()
  const b = roundTrip(a)
  b.tick(.48)
  b.tick(2.1)
  assert.equal(b.p.dives, 1)
  assert.equal(b.p.history[0].lost, false)
  assert.equal(b.p.history[0].count, g.bag.reduce((a,v)=>a+v,0))
  assert.equal(b.p.marks.length, 0)
  assert.equal(b.phase, 'camp')
  assert.ok(!saves.flush(b), 'a game from a different load cannot overwrite the active slot')
  assert.deepEqual(issues, [])
})

test('the renewable surface, sparse damage, all seal faces and all 36 floors survive real journeys', t => {
  const tick = DigGame.prototype.tick
  const phases = new Set<Phase>(), strata = new Set<number>()
  let sample = 0, partial = 0, highest = 0
  t.mock.method(DigGame.prototype, 'tick', function (this: DigGame, dt: number) {
    tick.call(this, dt)
    if (this.phase === 'camp' || !this.strikes) return
    highest = Math.max(highest, this.floor)
    if (this.phase === 'vista') strata.add(this.zone)
    if (phases.has(this.phase) && ++sample % 87 !== 0) return
    phases.add(this.phase)
    if (this.phase === 'mine' && this.damage.some((n, i) => n > 0 && this.grid[i] !== EMPTY)) partial++
    roundTrip(this)
  })
  for (let form = 0; form < 3; form++) assert.equal(journey(2 + form, .72, form).success, true)
  assert.ok(phases.has('mine') && phases.has('quench') && phases.has('return') && phases.has('forge'))
  assert.ok(partial > 0)
  assert.deepEqual([...strata].sort(), [0, 1, 2])
  assert.equal(highest, 36)
})

test('corrupt profiles reset visibly and stale actions, illegal coordinates and clocks fall back to the valid profile', () => {
  const { g, saves, issues, store } = setup()
  g.dive()
  g.tick(.6)
  g.dig(0, 1)
  g.climb()
  assert.ok(saves.flush(g))
  const before = store.getItem(key)!
  g.tick(1.4)
  assert.ok(saves.flush(g))
  const banked = JSON.parse(store.getItem(key)!)
  assert.equal(banked.resume, undefined)
  store.setItem(key, JSON.stringify({ ...banked, resume: JSON.parse(before).resume }))
  const recovered = saves.load(false, '', 500)
  assert.equal(recovered.phase, 'cold')
  assert.deepEqual(recovered.p, g.p)
  assert.deepEqual(issues, ['repaired'])
  for (const [name, n] of [['time', -1], ['entered', 100_000], ['x', WIDTH], ['y', BOTTOM], ['air', -1]]) {
    const { resume, ...old } = JSON.parse(before)
    resume[1][3].values[name] = n
    resume[0] = checksum(JSON.stringify(old) + JSON.stringify(resume[1]))
    store.setItem(key, JSON.stringify({ ...old, resume }))
    assert.equal(saves.load(false, '', 5).phase, 'cold')
    assert.equal(issues.at(-1), 'repaired')
  }
  for (const raw of ['{', '{}', 'null', JSON.stringify({ ...banked, picks: [{ dna: {} }] })]) {
    store.setItem(key, raw)
    assert.deepEqual(saves.load(false, '', 908).p, fresh(908))
    assert.equal(issues.at(-1), 'reset')
  }
  saves.dispose()
})
