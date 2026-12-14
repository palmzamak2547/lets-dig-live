import assert from 'node:assert/strict'
import test from 'node:test'
import type { ChainClient, Landing } from '../src/chain/index.ts'
import type { Address } from '../src/chain/protocol.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh, validProfile } from '../src/core/profile.ts'
import { LAST_LIGHT as light } from '../src/core/supply.ts'
import { discover, reconcile, remember } from '../src/records.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'

const oldHall = ('0x' + 'a'.repeat(40)) as Address
const newHall = ('0x' + 'b'.repeat(40)) as Address
const guest = ('0x' + '1'.repeat(40)) as Address
const story = { key: 'letsdig.story.v1', stage: false, day: '' }
function fixture(hall: Address | '') {
  const p = fresh(80)
  p.met = p.opened = true
  p.seals = 2
  p.stock[light] = 5
  p.flawless[light] = 4
  p.light.hall = hall
  const g = new DigGame(p)
  g.strikes = 4
  g.phaseTo('camp')
  const state = { address: guest, contract: hall || undefined, status: 'online' }
  const operations: string[] = [], submitted: Landing[] = []
  const net = {
    state,
    discover: () => { operations.push('discover') },
    getLanding: (id: string) => submitted.find(done => done.id === id),
    land: (landing: Landing) => { operations.push('land'); submitted.push(landing) },
  } as unknown as ChainClient
  const save = () => { assert.ok(validProfile(g.p)); operations.push('save'); return true }
  return { g, state, net, save, operations, submitted }
}

for (const previous of ['', oldHall] as const) {
  test((previous ? 'a different Hall' : 'practice') + ' retains the paid ingredients when a Hall becomes available mid-fire', () => {
    const { g, state, net, operations } = fixture(previous)
    g.p.light.stashes.push({ hall: newHall, ore: 7, flawless: 2 })
    g.forge()
    g.startFire()
    g.tick(4)
    const loaded = readSnapshot(snapshot(g, story), story).game
    const save = () => { assert.ok(validProfile(loaded.p)); operations.push('save'); return true }
    state.contract = newHall
    reconcile(loaded, net, save)
    assert.equal(loaded.phase, 'fire')
    assert.equal(loaded.p.light.hall, previous)
    assert.equal(loaded.p.stock[light], 5)
    assert.equal(loaded.mix[light], 3)
    assert.deepEqual(operations, [])
    loaded.tick(10)
    assert.equal(loaded.phase, 'quench')
    assert.equal(loaded.p.picks.length, 1)
    assert.equal(loaded.p.stock[light], 2)
    assert.equal(loaded.p.flawless[light], 1)
    assert.ok(save())
    discover(loaded, net)
    reconcile(loaded, net, save)
    assert.equal(loaded.p.light.hall, newHall)
    assert.equal(loaded.p.stock[light], 7)
    assert.equal(loaded.p.flawless[light], 2)
    assert.deepEqual(loaded.p.light.stashes, [{ hall: previous, ore: 2, flawless: 1 }])
    // A second callback while quenching cannot attribute yesterday's ore to the new Hall either.
    discover(loaded, net)
    assert.deepEqual(operations, ['save', 'save'])
  })
}

test('the funding Hall can discover its own alloy and ordinary recipes can bind immediately', () => {
  const a = fixture(oldHall)
  a.g.forge()
  a.g.startFire()
  a.state.contract = newHall
  reconcile(a.g, a.net, a.save)
  a.state.contract = oldHall
  reconcile(a.g, a.net, a.save)
  a.g.tick(13)
  discover(a.g, a.net)
  assert.deepEqual(a.operations, ['discover'])
  assert.equal(a.g.p.stock[light], 2)
  const b = fixture('')
  b.g.p.stock[0] = 3
  b.g.p.stock[light] = b.g.p.flawless[light] = 0
  b.g.forge()
  b.g.startFire()
  b.state.contract = newHall
  reconcile(b.g, b.net, b.save)
  assert.equal(b.g.p.light.hall, newHall)
  b.g.tick(13)
  discover(b.g, b.net)
  assert.deepEqual(b.operations, ['save', 'discover'])
})

test('an unsaved landing never submits, including retry until its exact original hold is durable', () => {
  const { g, net, submitted, operations, save } = fixture(oldHall)
  g.dive()
  g.y = g.deepest = 215
  g.p.tank = 4
  g.air = g.cap
  g.bag[light] = 2
  g.climb()
  g.tick(1.4)
  const event = g.events.find(e => e.type === 'bank')!
  assert.equal(event.type, 'bank')
  remember(g, event, net, () => false)
  assert.equal(submitted.length, 0)
  const claim = g.p.light.pending[0]
  assert.equal(claim.rare, 2)
  reconcile(g, net, () => false)
  assert.equal(submitted.length, 0)
  reconcile(g, net, save)
  reconcile(g, net, save)
  assert.equal(submitted.length, 1)
  assert.equal(submitted[0].id, claim.id)
  assert.deepEqual(operations, ['save', 'land'])
})

test('ordinary markers also wait for a committed bank without opening a second inventory save', () => {
  for (const durable of [false, true]) {
    const { g, net, submitted, operations, save } = fixture(oldHall)
    g.dive()
    g.tick(.6)
    g.dig(0, 1)
    g.climb()
    g.tick(1.4)
    const event = g.events.find(e => e.type === 'bank')!
    assert.equal(event.type, 'bank')
    remember(g, event, net, durable ? save : () => false)
    assert.equal(submitted.length, Number(durable))
    assert.deepEqual(operations, durable ? ['save', 'land'] : [])
  }
})

test('a synchronous queue callback cannot recurse through every offline claim or repeatedly save the same inventory', () => {
  const { g, net, submitted, save, operations } = fixture(oldHall)
  for (let i = 1; i <= 14; i++) {
    g.p.light.pending.push({ hall: oldHall, id: i.toString(16).padStart(32, '0'), guest,
      x: 0, y: 212, floor: 36, lost: false, rare: 1, flawless: 0 })
  }
  let depth = 0, maximum = 0
  const enqueue = net.land
  net.land = (landing: Landing) => {
    maximum = Math.max(maximum, ++depth)
    enqueue(landing)
    reconcile(g, net, save)
    depth--
    return true
  }
  reconcile(g, net, save)
  assert.equal(submitted.length, 14)
  assert.equal(new Set(submitted.map(h => h.id)).size, 14)
  assert.equal(maximum, 1)
  assert.equal(operations.filter(n => n === 'save').length, 1)
})
