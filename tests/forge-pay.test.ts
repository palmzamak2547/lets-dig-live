import test from 'node:test'
import assert from 'node:assert/strict'
import { END_AT, forgeBeat, forgeReward, slots } from '../src/core/beat.ts'
import { stats } from '../src/core/dna.ts'
import { DigGame } from '../src/core/game.ts'
import { canPump } from '../src/core/hum.ts'
import { fresh } from '../src/core/profile.ts'
import { capture, resume } from '../src/storage/run.ts'
import { panel, type PanelState } from '../src/ui/panels.ts'
import { defaults } from '../src/ui/settings.ts'

function begin(flawless=false){
  const g=new DigGame(fresh(42))
  g.p.coins=17
  g.p.stock[0]=6
  if(flawless)g.p.flawless[0]=1
  g.phaseTo('camp')
  g.forge()
  g.startFire(false,true,125)
  g.tick(1)
  g.hammer()
  assert.deepEqual(forgeReward(g.heat),{points:0,coins:0})
  g.readyFire()
  return g
}
function play(g:DigGame,results:number[]){
  const beat=forgeBeat(g.heat)
  for(const [i,t] of slots(g.heat).entries()){
    g.tick(g.fireStart+t*beat+(results[i]===1?.16:0)-g.time)
    if(!results[i])continue
    if(i<4&&results[i]===2)assert.ok(canPump(g.heat,g.time,0,.2))
    g.hammer()
    g.hammer()
    assert.ok(!canPump(g.heat,g.time,0,.2))
    assert.equal(g.p.coins,17)
  }
  g.tick(g.fireStart+(END_AT+.01)*beat-g.time)
  assert.equal(g.phase,'quench')
  assert.deepEqual(g.heat.results,results)
}
for(const flawless of [true,false]){
  test('seven perfect hits pay once even at the grade cap, flawless '+flawless,()=>{
    const g=begin(flawless)
    play(g,Array(7).fill(2))
    const dna=g.pick!.dna
    assert.equal(dna.grade,flawless?5:4)
    assert.deepEqual(forgeReward(g.heat),{points:14,coins:7})
    const base=stats({...dna,grade:1})
    for(const lang of ['th','en']){
      const html=panel({g,prefs:defaults(false,lang,true,false)} as PanelState)
      assert.ok(html.includes('+'+(stats(dna).power-base.power).toFixed(2)))
      assert.ok(html.includes('+'+7+(lang==='th'?' เหรียญ':' coins')))
      assert.ok(html.includes((100*base.bonus).toFixed(1)+'% → '+(100*stats(dna).bonus).toFixed(1)+'%'))
    }
    const copy=new DigGame(g.p),frame=capture(g)
    resume(copy,frame)
    assert.equal(copy.forgeCoins,7)
    copy.tick(3)
    assert.equal(copy.p.coins,24)
    assert.equal(copy.p.picks.length,1)
    assert.throws(()=>resume(new DigGame(g.p),{...frame,forgeCoins:6}))
    Reflect.deleteProperty(frame,'forgeCoins')
    const legacy=new DigGame(g.p)
    resume(legacy,frame)
    assert.equal(legacy.forgeCoins,0)
    assert.equal(legacy.p.coins,24)
  })
}
test('a near tap gives one point, only perfect taps pay and quick forging never reuses the old result',()=>{
  const g=begin()
  play(g,[2,1,0,0,1,1,2])
  assert.deepEqual(forgeReward(g.heat),{points:7,coins:2})
  assert.equal(g.p.coins,19)
  assert.equal(g.pick?.dna.grade,3)
  g.birth()
  g.phaseTo('camp')
  g.forge()
  g.startFire(true)
  assert.equal(g.forgeCoins,0)
  assert.equal(g.p.coins,19)
  assert.equal(g.pick?.dna.grade,2)
})
test('missed notes pay zero and still produce the base pick',()=>{
  const g=begin()
  play(g,Array(7).fill(0))
  assert.equal(g.p.coins,17)
  assert.equal(g.pick?.dna.grade,1)
})
