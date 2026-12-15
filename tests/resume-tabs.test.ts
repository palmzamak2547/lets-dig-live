import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { fresh } from '../src/core/profile.ts'
import { Recovery, type SaveIssue } from '../src/storage/recovery.ts'

const key = 'letsdig.story.v1'
class Memory {
  data = new Map<string, string>()
  writes = 0
  blocked = false
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) {
    if (this.blocked) throw new Error('Storage unavailable')
    if (k === key) this.writes++
    this.data.set(k, v)
  }
}

function tab(store: Memory, locks?: LockManager) {
  const issues: SaveIssue[] = []
  const saves = new Recovery(issue => issues.push(issue), store, Date.now, locks)
  const g = saves.load(false, '', 77)
  return { saves, g, issues }
}
function fakeLocks() {
  const names = new Set<string>()
  return {
    request: async (name: string, options: { ifAvailable: boolean }, body: (lock: object | null) => Promise<void> | void) => {
      assert.equal(options.ifAvailable, true)
      await Promise.resolve()
      if (names.has(name)) return body(null)
      names.add(name)
      try { await body({ name }) } finally { names.delete(name) }
    },
  } as unknown as LockManager
}

test('Web Locks elect one writer, settle early writes and release ownership when the page closes', async () => {
  const memory = new Memory(), locks = fakeLocks()
  const a = tab(memory, locks)
  a.g.phaseTo('camp')
  a.g.dive()
  a.g.tick(.6)
  a.g.dig(0, 1)
  assert.equal(a.saves.flush(a.g), false, 'no relay is authorized while the write lock is pending')
  await setImmediate()
  assert.equal(memory.writes, 1)
  const b = tab(memory, locks)
  await setImmediate()
  assert.equal(b.saves.conflict, true)
  assert.equal(b.saves.check(), false)
  assert.deepEqual(b.issues, ['conflict'])
  assert.equal(b.saves.flush(b.g), false)
  a.g.climb()
  a.g.tick(1.31)
  assert.ok(a.saves.flush(a.g))
  a.saves.dispose()
  await setImmediate()
  const next = b.saves.load(false, '', 999)
  await setImmediate()
  assert.equal(next.p.dives, 1)
  assert.equal(next.p.history.length, 1)
  assert.equal(b.saves.conflict, false)
  assert.equal(a.saves.flush(a.g), false)
  assert.deepEqual(a.issues, [])
  b.saves.dispose()
})

test('old WebViews retire the stale tab before it can repay a bank or clobber a newer profile', () => {
  const memory = new Memory()
  const a = tab(memory)
  a.g.phaseTo('camp')
  a.g.dive()
  a.g.tick(.6)
  a.g.dig(0, 1)
  a.g.climb()
  a.g.tick(.5)
  assert.ok(a.saves.flush(a.g))
  const b = tab(memory)
  assert.equal(b.g.phase, 'return')
  b.g.tick(1)
  assert.ok(b.saves.flush(b.g))
  const settled = memory.getItem(key)
  a.g.tick(1)
  assert.equal(a.saves.flush(a.g), false)
  assert.equal(a.saves.check(), false)
  assert.equal(memory.getItem(key), settled)
  assert.deepEqual(a.issues, ['conflict'])
  const current = tab(memory)
  assert.equal(current.g.p.dives, 1)
  assert.equal(current.g.p.history.length, 1)
  assert.deepEqual(current.g.p.stock, b.g.p.stock)
})

test('external replacement survives old pagehide and same-slot reload', () => {
  const memory = new Memory()
  const old = tab(memory)
  old.g.phaseTo('camp')
  old.g.dive()
  old.saves.flush(old.g)
  const newer = fresh(111)
  newer.coins = 52
  memory.setItem(key, JSON.stringify(newer))
  assert.equal(old.saves.flush(old.g), false)
  assert.deepEqual(old.issues, ['conflict'])
  assert.deepEqual(old.saves.load(false, '', 1).p, newer)
})

test('an impossible transient balance cannot displace a valid previous save', () => {
  const memory = new Memory()
  const { saves, g } = tab(memory)
  g.phaseTo('camp')
  g.p.stock[0] = 3
  assert.ok(saves.flush(g))
  const safe = memory.getItem(key)
  g.p.stock[0] = -1
  assert.equal(saves.flush(g), false)
  assert.equal(memory.getItem(key), safe)
  assert.equal(saves.load(false, '', 1).p.stock[0], 3)
})

test('idle JSON waits for a change and a synchronous boundary cancels older work', () => {
  const memory = new Memory()
  const { saves, g } = tab(memory)
  const queued = new Map<number, IdleRequestCallback>()
  let id = 0
  const before = globalThis.requestIdleCallback, cancel = globalThis.cancelIdleCallback
  try {
    globalThis.requestIdleCallback = fn => { queued.set(++id, fn); return id }
    globalThis.cancelIdleCallback = key => { queued.delete(key) }
    const fire = () => {
      const tasks = [...queued.values()]
      queued.clear()
      for (const fn of tasks) fn({ didTimeout: false, timeRemaining: () => 12 })
    }
    for (let i = 0; i < 120; i++) saves.track(g)
    assert.equal(queued.size, 0)
    g.phaseTo('camp')
    g.dive()
    g.tick(.6)
    for (let i = 0; i < 120; i++) saves.track(g)
    assert.equal(queued.size, 1)
    assert.equal(memory.writes, 0)
    fire()
    assert.equal(memory.writes, 1)
    saves.track(g)
    assert.equal(queued.size, 0)
    g.dig(0, 1)
    saves.track(g)
    assert.equal(queued.size, 1)
    g.paused = true
    assert.ok(saves.flush(g))
    assert.equal(queued.size, 0)
    fire()
    assert.equal(memory.writes, 2)
    const partial = saves.load(false, '', 0)
    assert.equal(partial.y, 0)
    assert.ok(partial.targetHealth!.remaining < 4)
    assert.deepEqual(partial.targetHealth, g.targetHealth)
    g.paused = false
    const current = saves.load(false, '', 1)
    current.tick(1)
    saves.track(current)
    assert.equal(queued.size, 1)
    saves.dispose()
    assert.equal(queued.size, 0)
    fire()
    assert.equal(memory.writes, 2)
  } finally {
    globalThis.requestIdleCallback = before
    globalThis.cancelIdleCallback = cancel
  }
})

test('quota errors retain the previous save and unavailable storage keeps portable recovery usable', async () => {
  const memory = new Memory()
  const { saves, g, issues } = tab(memory)
  g.phaseTo('camp')
  g.p.coins = 7
  assert.ok(saves.flush(g))
  const saved = memory.getItem(key)
  memory.blocked = true
  g.p.coins = 32
  assert.equal(saves.flush(g), false)
  assert.equal(saves.flush(g), false)
  assert.deepEqual(issues, ['unavailable'])
  assert.equal(memory.getItem(key), saved)
  const code = await saves.exportCode(g)
  assert.ok(code)
  const denied = tab(memory)
  assert.equal(denied.g.p.coins, 7)
  assert.deepEqual(denied.issues, ['unavailable'])
  const temporary = await denied.saves.importCode(code)
  assert.equal(temporary?.p.coins, 32)
  assert.equal(temporary?.assist, true)
  assert.equal(memory.getItem(key), saved)
  memory.blocked = false
  assert.ok(saves.flush(g))
  assert.equal(tab(memory).g.p.coins, 32)
  const unavailable: SaveIssue[] = []
  const privateMode = new Recovery(issue => unavailable.push(issue), {
    getItem: () => { throw new Error('Private') },
    setItem: () => { throw new Error('Private') },
  })
  assert.deepEqual(privateMode.load(false, '', 888).p, fresh(888))
  assert.deepEqual(unavailable, ['unavailable'])
  assert.equal((await privateMode.importCode(code))?.p.coins, 32)
})
