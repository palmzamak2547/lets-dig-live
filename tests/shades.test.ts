import assert from 'node:assert/strict'
import test from 'node:test'
import { effectNotes } from '../src/audio/score.ts'
import { BEAT } from '../src/core/beat.ts'
import { DigGame } from '../src/core/game.ts'
import { at, returnMargin, ROCK } from '../src/core/mine.ts'
import { fresh } from '../src/core/profile.ts'
import { SHADES, pursue, shadowed, species, type Monster, type ShadeId } from '../src/core/shades.ts'

const ids=[0,1,2,3,4,5] as const
const make=(kind:ShadeId):Monster=>({kind,hp:SHADES[kind].hp,x:3,y:0,born:0,touch:0,stun:0})
const encounter=(kind:ShadeId)=>{
  const g=new DigGame(fresh(31))
  g.phaseTo('camp')
  g.dive()
  g.mob=make(kind)
  return g
}
test('the moth lunges after its warning and only a resonant strike can hold it off',()=>{
  const moth=make(1)
  const step=(time:number)=>{
    const before=Math.hypot(moth.x,moth.y)
    pursue(moth,0,0,time,1/60,3)
    return before-Math.hypot(moth.x,moth.y)
  }
  const opening=step(.2)
  assert.ok(opening>0 && step(.94)>opening*2)
  const late=encounter(1)
  late.time=BEAT/2
  late.mob!.x=.82
  late.dig(0,1)
  assert.equal(late.mob!.stun,0)
  for(let i=0;i<33;i++)late.tick(1/60)
  assert.ok(late.mob!.touch>late.time)
  const clean=encounter(1)
  clean.mob!.x=.82
  clean.dig(0,1)
  assert.ok(clean.mob && clean.mob.stun>BEAT)
  clean.tick(BEAT)
  clean.dig(0,1)
  assert.equal(clean.mob,null)
  assert.equal(clean.shadow,1)
})
test('each shadow has its own approach, air intake and resonant hit count',()=>{
  assert.deepEqual([3,17,54,81,141,163].map(species),ids)
  const paths=new Set<string>(),sounds=new Set<string>()
  for(const id of ids){
    const m=make(id)
    for(let i=0;i<52;i++)pursue(m,0,0,i/60,1/60,4)
    paths.add(m.x.toFixed(2)+','+m.y.toFixed(2))
    sounds.add(JSON.stringify(effectNotes('monster',0,{time:0,air:1,scene:'mine',shade:id})))
    const g=encounter(id)
    assert.ok(g.danger>0)
    g.ping()
    assert.ok(g.targeting)
    assert.equal(g.danger,0)
    const count=Math.ceil(SHADES[id].hp/3)
    for(let k=0;k<count;k++){
      g.dig(0,1)
      if(k<count-1){assert.ok(g.mob);g.tick(BEAT)}
    }
    assert.equal(g.mob,null)
    assert.equal(g.shadow,SHADES[id].loot)
    assert.equal(g.y,0)
    assert.ok(g.air>returnMargin(g.y,0))
  }
  assert.equal(paths.size,6)
  assert.equal(sounds.size,6)
})
test('the missing answer is consistent in sonar and tools, including at the edge of a choir',()=>{
  for(const i of ids){
    const g=encounter(i),m=g.mob!
    m.x=1;m.y=2
    g.grid[at(1,2)]=2;g.grid[at(-2,2)]=3
    const size=SHADES[i].radius
    assert.equal(shadowed(m,1+size-.01,2),true)
    assert.equal(shadowed(m,1+size+.01,2),false)
    g.ping()
    g.tick(1.3)
    assert.ok(g.flash[at(1,2)]<0)
    assert.ok(g.flash[at(-2,2)]>=0)
  }
})
test('every contact steals air and ore, leaves a grace period and never leaves phantom flawless gems',()=>{
  for(const i of ids){
    const g=encounter(i)
    g.grid[at(0,1)]=ROCK
    g.bag[2]=g.gems[2]=3
    const m=g.mob!
    for(let k=0;k<260 && !m.touch;k++)g.tick(1/60)
    assert.ok(m.touch>g.time)
    assert.ok(g.cap-g.air>SHADES[i].air)
    const left=i>=4?1:2
    assert.equal(g.bag[2],left)
    assert.equal(g.gems[2],left)
    for(let k=0;k<140;k++)g.tick(1/60)
    assert.equal(g.bag[2],left)
  }
})
