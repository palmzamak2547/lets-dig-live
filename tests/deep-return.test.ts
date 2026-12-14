import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT } from '../src/core/beat.ts'
import { CLIMB } from '../src/core/game.ts'
import { FLOORS, MAX_LEVEL, SEALS, drainRate } from '../src/core/mine.ts'
import { Recovery, type SaveIssue } from '../src/storage/recovery.ts'

function device() {
  const store = new Map<string, string>()
  const issues: SaveIssue[] = []
  const saves = new Recovery(issue => issues.push(issue), {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, value) },
  })
  return { saves, issues, load: () => saves.load(false, '', 42) }
}

function atSeal(zone: number) {
  const source = device()
  const g = source.load()
  g.p.tank = MAX_LEVEL
  g.p.opened = zone > 0
  g.p.seals = zone
  g.phaseTo('camp')
  g.dive()
  g.y = g.deepest = SEALS[zone] - 1
  assert.ok(g.atBoss)
  return { ...source, g }
}

function finalFloor() {
  const source = atSeal(2)
  const { g } = source
  g.bag[11] = 5
  g.gems[11] = 2
  g.air = drainRate(g.y, g.p.tank) / 60 + .001
  g.tick(1 / 60)
  assert.ok(g.floor === FLOORS && g.atBoss && g.low && g.air > 0 && g.air < .002)
  return source
}

test('a max tank on the final floor protects a near-empty ride through pause, reload and a portable save', async () => {
  const { g, saves, load, issues } = finalFloor()
  const air = g.air
  g.climb()
  g.tick(CLIMB / 2)
  g.paused = true
  g.tick(60)
  assert.equal(g.phase, 'return')
  assert.equal(g.air, air)
  assert.ok(saves.flush(g))
  const code = await saves.exportCode(g)
  assert.ok(code)
  const other = device()
  other.load()
  assert.ok(await other.saves.checkCode(code))
  const imported = await other.saves.importCode(code)
  assert.ok(imported)
  for (const ride of [load(), imported]) {
    assert.equal(ride.phase, 'return')
    assert.equal(ride.p.tank, MAX_LEVEL)
    assert.equal(ride.air, air)
    ride.climb()
    ride.dig(0, 1)
    ride.tick(CLIMB / 2 + .01)
    ride.tick(5)
    assert.equal(ride.phase, 'camp')
    assert.equal(ride.p.dives, 1)
    assert.equal(ride.p.history[0].floor, FLOORS)
    assert.equal(ride.p.history[0].lost, false)
    assert.equal(ride.p.stock[11], 5)
    assert.equal(ride.p.flawless[11], 2)
    assert.equal(ride.p.record, ride === imported ? 0 : FLOORS)
  }
  assert.deepEqual([...issues, ...other.issues], [])
})

test('one extra frame underground at the last breath still loses half exactly once after reload', () => {
  const { g, saves, load, issues } = finalFloor()
  g.tick(1 / 60)
  g.climb()
  assert.equal(g.phase, 'collapse')
  assert.ok(saves.flush(g))
  const restored = load()
  restored.climb()
  restored.tick(3)
  assert.equal(restored.phase, 'camp')
  assert.equal(restored.p.history[0].lost, true)
  assert.equal(restored.p.stock[11], 2)
  assert.equal(restored.p.marks.length, 1)
  assert.ok(saves.flush(restored))
  const camp = load()
  assert.equal(camp.p.stock[11], 2)
  assert.equal(camp.p.dives, 1)
  assert.deepEqual(issues, [])
})

test('only deeper seals need a pair and remember the lead-in or a missed beat across a reload', () => {
  for (const zone of [0, 1, 2]) {
    const { g, saves, load } = atSeal(zone)
    g.latency = .19
    g.tick(BEAT + g.latency)
    g.dig(0, 1)
    g.tick(BEAT / 2)
    g.dig(0, 1)
    assert.ok(saves.flush(g))
    const afterMiss = load()
    assert.equal(afterMiss.bossHits, 1)
    afterMiss.tick(1.5 * BEAT)
    afterMiss.dig(0, 1)
    assert.equal(afterMiss.bossHits, zone ? 1 : 2)
    assert.ok(saves.flush(afterMiss))
    const resumed = load()
    resumed.tick(2 * BEAT)
    resumed.dig(0, 1)
    assert.equal(resumed.bossHits, zone ? 2 : 3)
    const earned = resumed.bossHits
    resumed.tick(BEAT / 2)
    resumed.dig(0, 1)
    assert.equal(resumed.bossHits, earned)
    resumed.tick(BEAT / 2)
    for (let i = earned; i < resumed.needed; i++) {
      resumed.tick(2 * BEAT)
      resumed.dig(0, 1)
    }
    assert.equal(resumed.phase, 'vista')
    assert.equal(resumed.p.seals, zone + 1)
  }
})

test('rapid taps and held direction never play a deep seal on their own', () => {
  for (const zone of [1, 2]) {
    for (const period of [.095, .322]) {
      const { g } = atSeal(zone)
      g.dig(0, 1)
      for (let i = 0; i < 12 / period; i++) {
        g.tick(period)
        g.dig(0, 1)
      }
      assert.equal(g.phase, 'mine')
      assert.equal(g.bossHits, 1)
      assert.equal(g.p.seals, zone)
      // Stop hammering, catch the pulse and finish at ordinary speed.
      g.tick(Math.ceil(g.time / BEAT) * BEAT + BEAT - g.time)
      g.dig(0, 1)
      g.tick(BEAT)
      g.dig(0, 1)
      assert.equal(g.bossHits, 2)
      // A player cannot switch back to a rapid repeat after the pair.
      for (let i = 0; i < 3 / period; i++) {
        g.tick(period)
        g.dig(0, 1)
      }
      assert.equal(g.bossHits, 2)
      g.tick(Math.ceil(g.time / BEAT) * BEAT + BEAT - g.time)
      for (let i = 2; i < g.needed; i++) {
        g.dig(0, 1)
        g.tick(BEAT)
      }
      assert.equal(g.phase, 'vista')
    }
  }
})
