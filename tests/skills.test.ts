import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame, SHADE_ID, SHADE_PRICE, SKILL_COSTS } from '../src/core/game.ts'
import { at, hardness, seamStrength, ROCK } from '../src/core/mine.ts'
import { fresh, validProfile } from '../src/core/profile.ts'
import { BEAT } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'
import { capture, resume } from '../src/storage/run.ts'

const slot={stage:false,day:'',key:profileSlot(false,'')}
function shop(){
  const p=fresh(111)
  p.met=true
  const g=new DigGame(p)
  g.phaseTo('camp')
  g.shop()
  return g
}

test('skills require both resources and reject stale or invalid purchases without debiting',()=>{
  const g=shop(),p=g.p
  p.pingRank=2
  p.coins=95
  assert.equal(g.learn(0,0),false)
  assert.equal(p.coins,95)
  p.coins--
  p.shadows=1
  assert.equal(g.learn(0,0),false)
  assert.equal(p.shadows,1)
  p.coins=10000
  p.shadows=40
  p.deepCores=[12,9]
  for(const i of [-1,4,1.1,NaN])assert.equal(g.learn(i,0),false)
  for(let i=0;i<3;i++){
    for(const [rank,cost] of SKILL_COSTS.entries()){
      const {coins,shadows}=p
      assert.ok(g.learn(i,rank))
      assert.equal(g.learn(i,rank),false)
      assert.deepEqual([p.coins,p.shadows,p.skills[i]],[coins-cost.coins,shadows-cost.cores,rank+1])
    }
    assert.equal(g.learn(i,3),false)
  }
  g.sell()
  assert.equal(p.shadows,0)
  assert.equal(p.coins,10000-3*1715+10*SHADE_PRICE)
  assert.ok(validProfile(p))
  for(const transfer of [false,true]){
    const restored=readSnapshot(snapshot(g,slot,transfer),slot,transfer)
    assert.deepEqual(restored.game.p.skills,[3,3,3])
    assert.equal(restored.game.p.coins,p.coins)
  }
})

test('the surplus counter protects pending ranks and manual sale takes one core',()=>{
  const g=shop(),p=g.p
  p.shadows=15
  p.deepCores=[4,3]
  p.pingRank=2
  p.skills=[0,1,2]
  g.sell()
  assert.equal(p.shadows,13)
  assert.equal(p.coins,2*SHADE_PRICE)
  g.sell(SHADE_ID)
  assert.equal(p.shadows,12)
  assert.equal(p.coins,3*SHADE_PRICE)
  g.back()
  p.coins=800
  assert.equal(g.learn(0,0),false)
  const old=JSON.parse(snapshot(g,slot))
  delete old.skills
  assert.deepEqual(readSnapshot(JSON.stringify(old),slot).game.p.skills,[0,0,0])
  for(const ranks of [[4,0,0],[-1,0,0],[1,0],[1.5,0,0]])assert.ok(!validProfile({...old,skills:ranks}))
})

test('a high total never substitutes for a missing region or consumes any partial payment',()=>{
  const g=shop(),p=g.p
  p.coins=5000
  p.pingRank=2
  p.skills=[1,2,3]
  p.shadows=30
  assert.ok(!g.learn(0,1))
  p.deepCores=[2,0]
  assert.ok(!g.learn(1,2))
  p.deepCores=[2,28]
  assert.ok(!g.learn(1,2))
  assert.deepEqual([p.coins,p.shadows,p.skills],[5000,30,[1,2,3]])
  p.deepCores=[8,7]
  g.sell()
  assert.deepEqual(g.storedCores,[3,6,6])
  assert.ok(g.learn(1,2))
  assert.deepEqual(g.storedCores,[2,4,3])
  g.sell(SHADE_ID+1)
  g.sell(SHADE_ID+2)
  assert.deepEqual(g.storedCores,[2,3,2])
  assert.ok(validProfile(p))
})

test('core kinds survive transfer and one lift payment, old totals stay common',()=>{
  const g=shop(),p=g.p
  p.skills=[2,1,0]
  p.shadows=11
  p.deepCores=[3,4]
  g.back()
  g.dive()
  g.shadow=8
  g.deepCores=[2,3]
  g.climb()
  for(const transfer of [false,true]){
    const {game:u,resumed}=readSnapshot(snapshot(g,slot,transfer),slot,transfer)
    assert.ok(resumed)
    assert.deepEqual(u.storedCores,[4,3,4])
    assert.deepEqual(u.carriedCores,[3,2,3])
    u.tick(2)
    u.climb()
    u.tick(2)
    assert.deepEqual(u.storedCores,[7,5,7])
    assert.deepEqual(u.carriedCores,[0,0,0])
  }
  const legacy=JSON.parse(JSON.stringify(p))
  delete legacy.deepCores
  const u=readSnapshot(JSON.stringify(legacy),slot).game
  assert.deepEqual(u.p.skills,p.skills)
  assert.deepEqual(u.storedCores,[11,0,0])
  const frame=capture(g)
  Reflect.deleteProperty(frame,'deepCores')
  resume(u,frame)
  assert.deepEqual(u.carriedCores,[8,0,0])
  for(const bad of [[8,4],[2.5,0],[0,-1],[],null,{},[1,2,3]]){
    assert.ok(!validProfile({...legacy,deepCores:bad}))
    assert.throws(()=>resume(new DigGame(fresh(111)),Object.assign({},frame,{deepCores:bad})))
  }
})

test('collapse never duplicates cores or converts them to a different kind',()=>{
  const g=shop()
  g.back()
  g.dive()
  g.shadow=9
  g.deepCores=[3,3]
  g.air=0
  g.climb()
  g.tick(4)
  assert.deepEqual(g.storedCores,[0,1,3])
  assert.deepEqual(g.carriedCores,[0,0,0])
})

test('deeper rock resists more while the mining passive rewards only a timed cut',()=>{
  for(const y of [1,6,10])assert.equal(seamStrength(y,ROCK),hardness(y))
  for(const y of [18,45,153])assert.ok(seamStrength(y,ROCK)>hardness(y))
  const damage=(rank:number,t:number)=>{
    const g=shop()
    g.p.skills[0]=rank
    g.back();g.dive()
    g.time=t
    const i=at(1,6)
    g.grid[i]=2
    g.y=g.deepest=6
    g.dig(1,0)
    assert.ok(!g.canBreak(42))
    return g.damage[i]
  }
  assert.ok(Math.abs(damage(1,BEAT)/damage(0,BEAT)-1.12)<.001)
  assert.equal(damage(3,BEAT/2),damage(0,BEAT/2))
})

test('guard reduces air loss on contact and breath adds air only on a kill',()=>{
  function loss(rank:number,attack:boolean){
    const g=shop()
    g.p.skills=[0,rank,rank]
    g.back();g.dive()
    g.air=23;g.time=2*BEAT
    g.mob={kind:0,x:.1,y:0,hp:3,born:0,stun:0,touch:0}
    if(attack)g.dig(0,1)
    else g.tick(.01)
    return 23-g.air
  }
  assert.ok(Math.abs(loss(0,false)-loss(3,false)-6.7*.45)<1e-5)
  assert.equal(loss(0,true)-loss(3,true),6)
})
