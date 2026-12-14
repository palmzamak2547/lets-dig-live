import test from 'node:test'
import assert from 'node:assert/strict'
import { Dialogue } from '../src/core/dialogue.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { echoWords } from '../src/audio/facts.ts'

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
test('late mining alerts expire the moment a player boards',()=>{
  const g=start(),q=new Dialogue()
  g.climb()
  assert.equal(g.phase,'return')
  for(const id of ['low','hurt','hard','boss','forgeReady'] as const){
    q.line(g.time,id)
    assert.equal(q.next(g,0),undefined,id)
  }
})
test('an urgent line cannot arrive on the safe side of the lift',()=>{
  const g=start(),q=new Dialogue()
  q.line(g.time,'low',.48)
  g.climb()
  g.tick(1.31)
  assert.equal(g.phase,'camp')
  assert.equal(q.next(g,0),undefined)
})
test('short captions get time to read even when a clip finishes early or sound is off',()=>{
  const g=start(),q=new Dialogue()
  q.line(0,'who')
  assert.equal(q.next(g,0)?.line,'who')
  const read=q.captionTime(g.time,1.16,19)
  assert.ok(read>=2.65)
  q.line(0,'meet',2.06)
  g.time=2.06
  assert.equal(q.next(g,0),undefined)
  g.time=read
  assert.equal(q.next(g,0)?.line,'meet')
  const muted=q.captionTime(g.time,0,56)
  assert.ok(muted>=4)
  q.line(g.time,'perfect')
  g.time+=.4
  assert.equal(q.next(g,0),undefined)
  g.time+=muted
  assert.equal(q.next(g,0),undefined,'discard a compliment whose moment passed')
})
test('reading time never delays the air alarm or the call to answer the forge',()=>{
  const g=start(),q=new Dialogue()
  q.captionTime(0,2.75,43)
  q.line(0,'answer',3.1)
  g.time=3.1
  assert.equal(q.next(g,0)?.line,'answer')
  q.captionTime(g.time,2,26)
  q.line(g.time,'low')
  assert.equal(q.next(g,2)?.line,'low')
})
test('a return recap is optional and never talks over the start of a new dive',()=>{
  const g=start(),q=new Dialogue()
  const memory={type:'remark',kind:'memory',coins:0,collapsed:false,floor:4} as const
  const recap=()=>q.line(g.time,'again',0,memory)
  recap()
  g.lastStrike=g.time
  assert.equal(q.next(g,0),undefined)
  g.time=4
  g.jump(2)
  recap()
  assert.equal(q.next(g,0)?.line,'again')
  q.clear()
  g.time+=15
  recap()
  assert.equal(q.next(g,0),undefined,'another dive does not reset the reminder cooldown')
  q.line(g.time,'forgeReady')
  assert.equal(q.next(g,0)?.line,'forgeReady')
  g.time+=60
  recap()
  assert.equal(q.next(g,0)?.line,'again')
  q.clear()
  const freshSession=start()
  q.line(0,'again',0,memory)
  assert.equal(q.next(freshSession,0)?.line,'again')
})
test('a lost dive has a summary without another warning at the next start',()=>{
  const g=start(),q=new Dialogue()
  const facts={type:'remark',kind:'memory',floor:13,coins:0,collapsed:true} as const
  q.line(0,'again',0,facts)
  assert.equal(q.next(g,0),undefined)
  const copy=echoWords(facts)
  assert.match(copy.en,/floor 13.*before.*air/i)
  assert.match(copy.th,/ชั้น 13.*ก่อน.*อากาศ/)
})
test('rapid re-entry to the same counter avoids a second greeting but keeps the actual sale',()=>{
  const g=start(),q=new Dialogue()
  q.line(0,'shop')
  assert.equal(q.next(g,0)?.line,'shop')
  q.clear()
  g.time=6
  q.line(g.time,'shop')
  assert.equal(q.next(g,0),undefined)
  q.line(g.time,'rich',0,{type:'remark',kind:'haul',floor:1,coins:32,collapsed:false})
  assert.equal(q.next(g,0)?.facts?.coins,32)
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
  assert.equal(q.next(g,0),undefined)
  g.time=.8
  assert.equal(q.next(g,.45),undefined)
  g.time=1.6
  const sale=q.next(g,0)
  assert.equal(sale?.line,'rich')
  assert.equal(sale.facts?.coins,25)
  g.time=2
  assert.equal(q.next(g,0),undefined)
  q.clear()
  assert.equal(q.next(g,0),undefined)
})
test('sonar protects the first returning notes, keeps alarms and drops stale mining advice',()=>{
  const g=start(),q=new Dialogue()
  g.p.pingRank=1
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
