import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame } from '../src/core/game.ts'
import { fresh, validProfile } from '../src/core/profile.ts'
import { profileSlot } from '../src/core/day.ts'
import { respond } from '../src/echo/tools.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'
import { capture, resume } from '../src/storage/run.ts'

const slot={stage:false,day:'',key:profileSlot(false,'')}
function camp(rank=0){
  const p=fresh(111)
  p.pingRank=rank
  p.met=true
  const g=new DigGame(p)
  g.phaseTo('camp')
  return g
}

test('one shared ping per trip, even after cooldown, with no free stun or remote scan',()=>{
  const g=camp()
  g.ping()
  g.dive()
  g.paused=true
  g.ping()
  g.paused=false
  assert.equal(g.pingsLeft,1)
  g.ping()
  const sent=g.lastPing
  assert.equal(g.pingsLeft,0)
  assert.ok(respond(g,'mark','nearest').signal)
  g.tick(4)
  assert.equal(g.cooldown,0)
  g.mob={kind:0,x:1,y:0,born:g.time,hp:3,stun:0,touch:0}
  g.ping()
  assert.equal(g.mob.stun,0)
  assert.match(respond(g,'ping').message.en,/No pings/)
  assert.equal(respond(g,'mark','nearest').signal,undefined)
  assert.equal(g.lastPing,sent)
  assert.equal(g.pingsLeft,0)
  g.climb()
  g.tick(3)
  assert.equal(g.phase,'camp')
  g.dive()
  assert.equal(g.pingsLeft,1)
  assert.equal(g.cooldown,0)
})

test('extra ping reserves only its two recipes, charges once and caps at three',()=>{
  const g=camp(),p=g.p
  g.shop()
  p.skills=[3,3,3]
  p.coins=1000
  p.shadows=10
  p.deepCores=[4,2]
  g.sell()
  assert.deepEqual(g.storedCores,[2,2,0])
  p.coins=475
  assert.equal(g.learn(3,1),false)
  assert.equal(g.learn(3,0),true)
  assert.equal(g.learn(3,0),false)
  assert.deepEqual([g.pingLimit,p.coins,...g.storedCores],[2,380,1,2,0])
  p.deepCores=[1,0]
  assert.equal(g.learn(3,1),false)
  p.deepCores=[2,0]
  assert.ok(g.learn(3,1))
  assert.deepEqual([g.pingLimit,p.coins,p.shadows],[3,0,0])
  p.coins=5000
  p.shadows=12
  p.deepCores=[4,4]
  assert.equal(g.learn(3,2),false)
  assert.deepEqual([g.pingLimit,p.coins,p.shadows],[3,5000,12])
  assert.ok(validProfile(p))
  g.back()
  g.dive()
  assert.equal(g.pingsLeft,3)
  respond(g,'mark','nearest')
  g.ping()
  assert.equal(g.pingsLeft,2)
  g.tick(4)
  respond(g,'ping')
  assert.equal(g.pingsLeft,1)
  g.tick(4)
  g.ping()
  assert.equal(g.pingsLeft,0)
})

test('restoring or transferring an active trip never refills the ping button',()=>{
  for(const rank of [0,1,2]){
    const g=camp(rank)
    g.dive()
    for(let used=0;used<=rank+1;used++){
      if(used){g.tick(4);g.ping()}
      for(const transfer of [false,true]){
        const loaded=readSnapshot(snapshot(g,slot,transfer),slot,transfer)
        assert.ok(loaded.resumed)
        assert.equal(loaded.game.pingLimit,rank+1)
        assert.equal(loaded.game.pingsLeft,rank+1-used)
        assert.equal(loaded.game.cooldown,g.cooldown)
      }
    }
  }
})

test('old trips infer the first use from their last ping, bad counts are rejected',()=>{
  const g=camp()
  const legacy=JSON.parse(snapshot(g,slot))
  delete legacy.pingRank
  assert.equal(readSnapshot(JSON.stringify(legacy),slot).game.pingLimit,1)
  g.dive()
  for(const used of [0,1]){
    if(used)g.ping()
    const f=capture(g)
    Reflect.deleteProperty(f,'pingsUsed')
    assert.equal(resume(camp(),f).pingsLeft,1-used)
    for(const n of [1-used,-1,.5,2,null,'1'])assert.throws(()=>resume(camp(),Object.assign({},f,{pingsUsed:n})))
  }
  for(const pingRank of [-1,.5,3,null,'1'])assert.ok(!validProfile(Object.assign({},g.p,{pingRank})))
})
