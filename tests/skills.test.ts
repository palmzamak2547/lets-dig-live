import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame, SHADE_ID, SHADE_PRICE, SKILL_COSTS } from '../src/core/game.ts'
import { at, hardness, seamStrength, ROCK } from '../src/core/mine.ts'
import { fresh, validProfile } from '../src/core/profile.ts'
import { BEAT } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'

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
  p.coins=95
  assert.equal(g.learn(0,0),false)
  assert.equal(p.coins,95)
  p.coins--
  p.shadows=1
  assert.equal(g.learn(0,0),false)
  assert.equal(p.shadows,1)
  p.coins=10000
  p.shadows=40
  for(const i of [-1,3,1.1,NaN])assert.equal(g.learn(i,0),false)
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

test('the surplus counter protects a next rank in each skill and manual sale takes one core',()=>{
  const g=shop(),p=g.p
  p.shadows=12
  p.skills=[0,1,2]
  g.sell()
  assert.equal(p.shadows,10)
  assert.equal(p.coins,2*SHADE_PRICE)
  g.sell(SHADE_ID)
  assert.equal(p.shadows,9)
  assert.equal(p.coins,3*SHADE_PRICE)
  g.back()
  p.coins=800
  assert.equal(g.learn(0,0),false)
  const old=JSON.parse(snapshot(g,slot))
  delete old.skills
  assert.deepEqual(readSnapshot(JSON.stringify(old),slot).game.p.skills,[0,0,0])
  for(const ranks of [[4,0,0],[-1,0,0],[1,0],[1.5,0,0]])assert.ok(!validProfile({...old,skills:ranks}))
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
