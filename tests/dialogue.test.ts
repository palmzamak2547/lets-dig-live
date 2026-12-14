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
  assert.equal(q.next(g,0),undefined,'leave a short breath between speakers')
  g.time=2.90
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
test('an urgent line cannot arrive on the safe side of the lift',()=>{
  const g=start(),q=new Dialogue()
  q.line(g.time,'low',.48)
  g.climb()
  g.tick(1.31)
  assert.equal(g.phase,'camp')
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
test('sonar protects the first returning notes, keeps alarms and drops stale mining advice',()=>{
  const g=start(),q=new Dialogue()
  g.time=3
  g.ping()
  assert.ok(g.listening)
  q.line(g.time,'perfect')
  g.time+=.45
  assert.equal(q.next(g,0),undefined)
  g.time+=1.07
  assert.ok(!g.listening)
  assert.equal(q.next(g,0)?.line,'perfect')
  q.line(g.time,'ping')
  g.lastStrike=g.time
  g.time+=.22
  assert.equal(q.next(g,0),undefined)
  g.time+=4
  g.ping()
  assert.ok(g.listening)
  q.line(g.time,'low')
  assert.equal(q.next(g,1.5)?.line,'low')
  g.low=true
  assert.ok(!g.listening)
  g.jump(1)
  assert.ok(!g.listening)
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

test('the low-air shortcut carries a recent alarm across the jump without repeating it',()=>{
  const g=start()
  g.air=15
  g.tick(.1)
  const alarm=()=>g.events.filter(e=>'id' in e && e.id==='low').map(e=>e.type)
  assert.deepEqual(alarm(),['cue','fx','line'])
  g.tick(1.45)
  g.jump(5)
  g.tick(.1)
  assert.ok(g.low && g.assist)
  assert.equal(g.shadow,1)
  assert.deepEqual(g.bag.slice(0,2),[6,4])
  assert.ok(g.air>g.reserve)
  assert.deepEqual(alarm(),[])
  assert.ok(!g.events.some(e=>e.type==='fx' && e.id==='dive'))
  g.tick(2.2)
  g.jump(5)
  g.tick(.1)
  assert.deepEqual(alarm(),[])
  g.tick(.2)
  g.jump(5)
  g.tick(.1)
  assert.deepEqual(alarm(),['cue','fx','line'],'a later intentional replay can speak again')
  g.jump(1)
  g.jump(5)
  g.tick(.1)
  assert.deepEqual(alarm(),['cue','fx','line'],'leaving the scene always resets the shortcut')
})

test('the presenter supplies the counter without restarting a visit or interrupting a trade',()=>{
  const g=start()
  g.jump(6)
  const greetings=()=>g.events.filter(e=>e.type==='line'&&e.id==='shop').length
  assert.equal(greetings(),1)
  g.p.stock[3]=0
  g.p.stock[1]=11
  g.p.coins=44
  g.upgrade('tank')
  g.tick(1.5)
  const before=structuredClone(g.events)
  g.jump(6)
  g.jump(6)
  assert.ok(g.assist)
  assert.equal(g.phase,'shop')
  assert.equal(g.age,1.5)
  assert.equal(g.p.tank,1)
  assert.equal(g.p.coins,2)
  assert.equal(g.p.stock[1],11)
  assert.equal(g.p.stock[3],2)
  assert.deepEqual(g.events,before,'keep the upgrade line and avoid a second greeting')
  g.upgrade('helper')
  assert.equal(g.p.helper,1)
  assert.equal(g.p.stock[3],0)
  g.jump(1)
  g.jump(6)
  assert.equal(greetings(),1,'a new visit greets the player again')
})
