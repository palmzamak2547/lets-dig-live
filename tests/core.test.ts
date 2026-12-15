import test from 'node:test'
import assert from 'node:assert/strict'
import { BEAT, beatError, calibrate, grade, onBeat, scoreFor, slots, tapScore } from '../src/core/beat.ts'
import { alloyPercentages, chord, firstWords, hash, isDNA, nameOf, quantize, stats, sum, type DNA } from '../src/core/dna.ts'
import { CHIME_END as BOTTOM, BOSS_HITS, EMPTY, ROWS, at, capacity, returnMargin, drainRate, grid, hardness, tankRate, tile } from '../src/core/mine.ts'
import { DigGame, ECHO_COST, TANK_COST } from '../src/core/game.ts'
import { counts, fresh, restore, validProfile } from '../src/core/profile.ts'
import { packDNA, sigil, sigilWave, unpackDNA } from '../src/chain/codec.ts'
import { run } from '../scripts/sim.ts'

const dna: DNA = {version:1, form:0, grade:5, seed:0xfeedbeef, alloy:[6,4,6,0]}
test('quantisation, voicing, grade and ownership code are stable', () => {
  assert.deepEqual(quantize([3,2,3,0]),dna.alloy)
  assert.deepEqual(quantize([1,1,1,0]),[6,5,5,0])
  assert.equal(chord([2,2,1,0]),'harmony')
  assert.equal(chord([0,0,1,1]),'discord')
  assert.equal(chord([0,5,0,0]),'purity')
  assert.equal(chord([1,0,0,1]),'discord')
  for (const wrong of [[0,0,0,0],[1.2,2,3,0],[0,2,3],[-1,2,0,0],[0,17,0,0]]) assert.throws(()=>quantize(wrong))
  const encoded = packDNA(dna)
  assert.deepEqual(unpackDNA(encoded),dna)
  assert.deepEqual(stats(dna),stats(unpackDNA(encoded)))
  assert.equal(sigil(dna),sigil(unpackDNA(encoded)))
  assert.match(firstWords(dna).th,/[ก-๙]/)
  const names = new Set(Array.from({length:32},(_,i)=>nameOf(dna,i).en))
  assert.equal(names.size,32)
  assert.equal(packDNA(dna),encoded)
  for(const patch of [{version:2},{form:1},{seed:-1},{grade:6},{alloy:[17,0,0,0]},{grade:0},{seed:1e20},{alloy:[2,2,2,2]}]) assert.ok(!isDNA({...dna,...patch}))
})
test('displayed alloy sums to 100 without changing the sixteen encoded steps',()=>{
  assert.deepEqual(alloyPercentages([7,6,3,0]),[44,37,19,0])
  function check(units:number[]) {
    const src=units.slice(),display=alloyPercentages(units)
    assert.equal(sum(display),100)
    assert.deepEqual(units,src)
    for(let j=0;j<src.length;j++){
      assert.ok(Math.abs(display[j]-src[j]*100/16)<1)
      if(!src[j])assert.equal(display[j],0)
    }
  }
  for(let a=0;a<=16;a++)for(let b=0;b<=16-a;b++)for(let c=0;c<=16-a-b;c++){
    check([a,b,c,16-a-b-c])
  }
  for(let seed=0;seed<1024;seed++){
    const units=Array(12).fill(0)
    for(let i=0;i<16;i++)units[hash(16*seed+i)%12]++
    check(units)
  }
})

test('the beat clock handles offset, wrap, duplicate taps, phrase gaps and grade ceiling', () => {
  assert.ok(Math.abs(beatError(.58)+.02)<1e-8)
  assert.ok(onBeat(.725,.125))
  assert.ok(!onBeat(.726,.125))
  assert.ok(onBeat(.75,.1,.12))
  assert.equal(calibrate([0,.3,.4,.5]),0)
  assert.ok(Math.abs(calibrate([0,.66,1.26,1.86])-.06)<1e-8)
  const score = scoreFor([1,2,0,0],42)
  assert.equal(tapScore(score,score.start-1),-1)
  for (const [i,b] of slots(score).entries()) {
    assert.equal(tapScore(score,score.start+b*BEAT),i)
    assert.equal(tapScore(score,score.start+b*BEAT),-1)
  }
  assert.equal(grade(score,true),5)
  assert.equal(grade(score,false),4)
})
test('seeded grid persists deep shafts and refreshes first-floor ore', () => {
  for(let i=0;i<120;i++) {
    const p = fresh(hash(i))
    const a = grid(p)
    p.dives++
    p.cleared.push(at(1,ROWS + 2))
    assert.equal(grid(p)[at(1,ROWS+2)],EMPTY)
    assert.equal(grid(p)[at(0,1)],0)
    assert.equal(a[at(0,1)],tile(p.seed,0,1,0))
    assert.ok(hardness(ROWS)<=1)
  }
})
const mine = () => {
  const g = new DigGame(fresh(100))
  g.phaseTo('camp')
  g.dive()
  return g
}
function wait(g:DigGame,dt:number) {
  for (let t = 0; t < dt - 1e-8; t += .04) g.tick(Math.min(.04,dt-t))
}
test('four consecutive calibrated strikes halve just the fourth air charge and never create free ore',()=>{
  const g=mine()
  g.latency=.092
  for(let i=1;i<=4;i++){
    wait(g,i*BEAT+g.latency-g.time)
    assert.equal(g.onPulse,true)
    const air=g.air
    g.dig(0,1)
    assert.equal(g.combo,i)
    assert.ok(Math.abs(air-g.air-g.tool.strikeAir*(i===4?.5:1))<1e-6)
    g.dig(0,1)
    assert.equal(g.combo,i)
  }
  wait(g,2*BEAT)
  assert.equal(g.combo,0)
  g.dig(0,1)
  assert.equal(g.combo,1)
  wait(g,BEAT*.46)
  assert.equal(g.onPulse,false)
  g.dig(0,1)
  assert.equal(g.combo,0)
  g.climb()
  wait(g,2)
  g.dive()
  assert.equal(g.combo,0)
})
test('last breath protects the full haul even across large frames or repeated inputs',()=>{
  for(const oxygen of [.001,.1,1,2,6]){
    const g=mine()
    g.air=oxygen
    g.bag=counts([4,3,0,0])
    g.climb()
    g.climb()
    g.dig(0,1)
    g.tick(1.299)
    assert.equal(g.phase,'return')
    assert.equal(g.air,oxygen)
    g.tick(5)
    assert.equal(g.phase,'camp')
    assert.equal(g.p.history.length,1)
    assert.equal(g.p.history[0].count,7)
    assert.equal(g.p.history[0].lost,false)
    assert.equal(g.p.marks.length,0)
  }
})
test('running dry before boarding loses half and banks Echo, any positive air protects the next haul', () => {
  const g = mine()
  assert.ok(drainRate(30,0)>drainRate(1,0))
  assert.ok(drainRate(27,1)<drainRate(27,0))
  assert.ok(capacity(1)>capacity(0))
  assert.ok(returnMargin(34,0)>returnMargin(5,0))
  wait(g,10)
  assert.equal(g.helped,1)
  g.bag = counts([2,1,1,1])
  g.shadow = 1
  g.air = 0
  g.climb()
  wait(g,1.32)
  assert.equal(g.air,0)
  assert.equal(g.phase,'collapse')
  wait(g,2.2)
  assert.equal(g.p.marks.length,1)
  assert.equal(g.p.history[0].lost,true)
  assert.equal(sum(g.p.stock)+g.p.shadows,4)
  assert.equal(g.p.record,0)
  assert.equal(g.p.best,0)
  g.dive()
  g.bag = counts([3,0,0,0])
  g.air = .01
  g.climb()
  wait(g,1.4)
  assert.equal(g.p.record,1)
  assert.equal(sum(g.p.stock)+g.p.shadows,7)
  assert.ok(validProfile(g.p))
})
test('the sonar clock, protected ascent and token waveform match what is drawn',()=>{
  const g=mine()
  g.ping()
  const reply=g.arrival(0,1)
  assert.ok(reply>g.carrierTime)
  wait(g,reply-.001)
  assert.ok(!g.events.some(e=>e.type==='ore'))
  wait(g,.002)
  assert.ok(g.events.some(e=>e.type==='ore' && e.i===0 && e.x===0 && e.y===1))
  assert.ok(Math.abs(g.flash[at(0,1)]-reply)<.002)
  g.climb()
  const boarded=g.air
  wait(g,.52)
  assert.equal(g.phase,'return')
  assert.equal(g.air,boarded)
  const wave=sigilWave(dna)
  assert.equal(wave.length,21)
  assert.ok(sigil(dna).includes(wave.map((h,i)=>'M'+(38+9*i)+' '+(128-h)+'v'+(2*h)).join('')))
})
test('real time, cooldown, ping stun, resonant battle and the distinct prize', () => {
  const g = mine()
  g.p.pingRank=1
  g.ping()
  wait(g,.6)
  assert.ok(g.flash[at(0,1)]>0)
  g.ping()
  assert.ok(g.events.some(e=>e.type==='cue' && e.id==='cooldown'))
  wait(g,3.6)
  for(let i=0;i<12&&!g.mob;i++){ g.dig(0,1); wait(g,.6) }
  assert.ok(g.mob)
  g.ping()
  assert.ok(g.mob.stun>g.time)
  g.dig()
  assert.equal(g.mob,null)
  assert.equal(g.shadow,1)
  assert.ok(g.gems.some(n=>n>0))
})
test('safe sale, upgrades, reroll cost, quick forge gate and persistence',()=>{
  const g = mine()
  g.climb()
  wait(g,2)
  g.p.stock = counts([11,6,2,ECHO_COST])
  g.p.flawless = counts([2,1,0,0])
  g.shop()
  g.sell()
  assert.ok(g.p.coins>=TANK_COST)
  assert.equal(g.p.stock[3],ECHO_COST)
  g.upgrade('tank')
  g.upgrade('helper')
  assert.equal(g.p.tank,1)
  assert.equal(g.p.helper,1)
  g.forge()
  g.p.stock[1]++
  const a = g.dna(2)
  const preview = stats(a).gift
  assert.equal(preview,stats(g.dna(5)).gift)
  assert.equal(preview,stats({...a,alloy:counts([0,0,0,16])}).gift)
  g.rerollTool()
  assert.notEqual(g.dna(2).seed,a.seed)
  assert.notEqual(stats(g.dna(2)).gift,preview)
  const rerolled = stats(g.dna(2)).gift
  g.startFire(true)
  assert.equal(g.phase,'fire')
  wait(g,14)
  assert.equal(g.pick.dna.grade,1)
  assert.equal(stats(g.pick.dna).gift,rerolled)
  assert.ok(g.p.tuned)
  g.p.stock[0]+=4
  g.forge()
  g.startFire(true)
  wait(g,3)
  assert.equal(g.pick.dna.grade,2)
  assert.deepEqual(restore(JSON.stringify(g.p),1),g.p)
  assert.deepEqual(restore('{}',1),fresh(1))
  assert.deepEqual(restore('{',1),fresh(1))
})
test('a missed Motherlode strike spends air, no rollback, assisted records are withheld',()=>{
  const g = new DigGame(fresh(7),true)
  g.jump(9)
  assert.equal(g.y,BOTTOM-1)
  g.dig(0,1)
  assert.equal(g.bossHits,1)
  wait(g,.3)
  const before = g.air
  g.dig(0,1)
  assert.ok(Math.abs(before - g.air - (g.tool.strikeAir + 1.2) * tankRate(g.p.tank)) < 1e-8)
  assert.equal(g.bossHits,1)
  wait(g,.3)
  for (let i=1; i<BOSS_HITS; i++) {g.dig(0,1);wait(g,.6)}
  assert.equal(g.phase,'vista')
  wait(g,9)
  assert.ok(g.p.opened)
  assert.equal(g.p.record,0)
  assert.equal(g.p.best,0)
  assert.ok(g.p.history[0].assisted)
  assert.ok(!g.events.some(e=>e.type==='bank' && e.record))
})
test('a range of repeatable first-time playthroughs reaches the reveal',()=>{
  for (const aim of [.45,.67,.91]) for(let i=1;i<=16;i++){
    const r = run(i,aim)
    assert.ok(r.first>0 && r.success, JSON.stringify(r))
  }
})
