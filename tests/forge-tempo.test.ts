import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT, END_AT, LISTEN_AT, forgeBeat, scoreFor, slots, tapScore, type ForgeBpm } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { DigGame } from '../src/core/game.ts'
import { canPump } from '../src/core/hum.ts'
import { fresh } from '../src/core/profile.ts'
import { capture, resume } from '../src/storage/run.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'
import { fire, type PanelState } from '../src/ui/panels.ts'
import { applyStored, defaults } from '../src/ui/settings.ts'

const story = { key: profileSlot(false, ''), day: '', stage: false }
function begin(bpm?: ForgeBpm) {
  const g = new DigGame(fresh(42))
  for (let i=0;i<4;i++) { g.coldStrike(); g.tick(BEAT) }
  g.p.stock[0]=6
  g.forge()
  g.startFire(false,true,bpm)
  return g
}
function restore(g: DigGame) {
  const result=readSnapshot(snapshot(g,story),story)
  assert.ok(result.resumed)
  assert.deepEqual(result.game.heat,g.heat)
  return result.game
}

test('new and old profiles keep the standard tempo unless the faster setting was chosen',()=>{
  const base=()=>defaults(false,'th',true,false)
  assert.equal(base().forgeTempo,'100')
  assert.equal(applyStored(base(),{forgeTempo:'125'}).forgeTempo,'125')
  const g=begin(),legacy=capture(g)
  Reflect.deleteProperty(legacy.heat,'bpm')
  const again=new DigGame(g.p)
  resume(again,legacy)
  assert.equal(forgeBeat(again.heat),BEAT)
  Reflect.set(legacy.heat,'bpm',120)
  assert.throws(()=>resume(new DigGame(g.p),legacy))
})

for(const bpm of [100,125] as const){
  test('preview, pump, model notes, replies and saves share '+bpm+' BPM',()=>{
    let g=begin(bpm)
    const beat=60/bpm
    assert.equal(BEAT,.6)
    g.tick(beat*4.5)
    g=restore(g)
    assert.ok(g.forgePreview && Math.abs(g.firePosition)<1e-7)
    for(const lang of ['th','en']){
      const prefs=defaults(false,lang,true,false)
      assert.ok(fire({prefs,g} as PanelState).includes(bpm+' BPM'))
    }
    g.readyFire()
    assert.ok(!g.forgePreview && g.fireStart-g.time>=1.099)
    const at=(i:number)=>g.tick(g.fireStart+i*beat-g.time)
    for(const i of slots(g.heat).slice(0,4)){
      at(i)
      assert.ok(canPump(g.heat,g.time,0,.2))
      g.hammer()
    }
    for(const [n,i] of g.heat.pattern.entries()){
      at(LISTEN_AT+i+.001)
      assert.equal(g.heat.played,n+1)
    }
    g=restore(g)
    for(const i of slots(g.heat).slice(4)){
      at(i)
      g.hammer()
    }
    assert.deepEqual(g.heat.results,Array(7).fill(2))
    at(END_AT+.001)
    assert.equal(g.phase,'quench')
  })

  test('accuracy and calibrated late taps retain their time windows at '+bpm+' BPM',()=>{
    const g=begin(bpm)
    g.tick(1)
    g.readyFire()
    g.latency=.22
    g.tick(g.fireStart+g.latency+.20-g.time)
    g.hammer()
    assert.equal(g.heat.results[0],1)
    for(const [delay,result] of [[.116,2],[.118,1],[.209,1],[.211,-1]]){
      const s=scoreFor(g.mix,0,bpm)
      tapScore(s,s.start+delay)
      assert.equal(s.results[0],result)
    }
  })
}
