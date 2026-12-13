import test from 'node:test'
import assert from 'node:assert/strict'
import { Dialogue } from '../src/core/dialogue.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'

function start() {
  const game=new DigGame(fresh(1),true)
  game.jump(2)
  return game
}
test('let dialogue finish, ditch stale tutorials, never talk through the collapse',()=>{
  const g=start(),q=new Dialogue()
  q.line(0,'who',.65)
  q.line(0,'meet',2.48)
  g.time=.9
  assert.equal(q.next(g,0)?.line,'who')
  g.time=2.5
  assert.equal(q.next(g,.22),undefined)
  g.time=2.85
  assert.equal(q.next(g,0)?.line,'meet')
  q.line(3,'perfect')
  q.line(3,'monster')
  g.time=4.7
  assert.equal(q.next(g,0),undefined)
  q.line(4.7,'low')
  assert.equal(q.next(g,1.2)?.line,'low')
  g.air=0
  q.line(4.7,'again')
  assert.equal(q.next(g,0),undefined)
})
test('a fast ping advances teaching and sales use the actual coins',()=>{
  const g=start(),q=new Dialogue()
  q.line(0,'who')
  q.line(0,'meet')
  q.ping()
  assert.equal(q.next(g,0),undefined)
  q.line(0,'shop')
  q.line(0,'poor',.09,{type:'remark',kind:'haul',floor:2,coins:9,collapsed:false})
  q.line(0,'poor',.09,{type:'remark',kind:'haul',floor:2,coins:16,collapsed:false})
  assert.equal(q.next(g,0)?.line,'shop')
  g.time=.8
  assert.equal(q.next(g,.45),undefined)
  g.time=1.6
  const sale=q.next(g,0)
  assert.equal(sale?.line,'rich')
  assert.equal(sale.facts?.coins,25)
  q.clear()
  assert.equal(q.next(g,0),undefined)
})
test('the personal kit survives stage jumps, the local ledger never fabricates a dive',()=>{
  const g=start()
  g.jump(6)
  g.upgrade('helper')
  g.forge()
  g.startFire()
  for(let i=0;i<150;i++)g.tick(.1)
  g.rename()
  const pick=structuredClone(g.pick)
  g.jump(9)
  assert.equal(g.p.helper,1)
  assert.deepEqual(g.pick,pick)
  g.jump(11)
  assert.deepEqual(g.pick,pick)
  assert.equal(g.p.history.length,0)
  assert.equal(g.p.record,0)
  g.jump(0)
  assert.equal(g.p.picks.length,0)
  assert.equal(g.p.helper,0)
})
