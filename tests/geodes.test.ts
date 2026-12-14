import assert from 'node:assert/strict'
import test from 'node:test'
import { DigGame } from '../src/core/game.ts'
import { at, EMPTY, BOTTOM } from '../src/core/mine.ts'
import { contents, isGeode } from '../src/core/geode.ts'
import { fresh, restore, validProfile } from '../src/core/profile.ts'
import { sum } from '../src/core/dna.ts'

function dig(){
  const p=fresh(12346)
  p.picks.push({dna:{alloy:[0,0,0,16],seed:238,version:1,form:0,grade:5},reroll:0})
  p.equipped=0
  const g=new DigGame(p)
  g.phaseTo('camp')
  g.dive()
  g.y=14
  g.dig(0,1)
  assert.deepEqual(g.stones,[at(0,15)])
  assert.equal(g.get(0,15),EMPTY)
  return g
}
test('unopened geodes cost a bag slot, drop once per rock and cannot create Last Light',()=>{
  for(let seed=0;seed<110;seed++)for(let row=12;row<BOTTOM;row++)if(isGeode(seed,0,row)){
    const a=contents(seed,at(0,row))
    assert.ok(a.ore<11 && a.ore>=a.zone*4 && a.ore<a.zone*4+4)
    assert.ok(a.amount>=2 && a.amount<=4)
  }
  const g=dig()
  const n=sum(g.bag)+1
  assert.equal(g.p.geodes.length,0)
  g.climb()
  g.tick(2)
  assert.equal(g.p.history[0].count,n)
  assert.deepEqual(g.p.geodes,[at(0,15)])
  g.dive()
  assert.notEqual(g.get(0,15),EMPTY)
  g.y=14
  for(let i=0;i<3&&g.y===14;i++){g.time+=.6;g.dig(0,1)}
  assert.equal(g.get(0,15),EMPTY)
  assert.equal(g.stones.length,0)
  assert.ok(validProfile(g.p))
})
test('running dry in the mine loses half including the geode without a duplication route',()=>{
  const g=dig()
  const all=sum(g.bag)+g.stones.length
  g.air=.01
  g.tick(.2)
  g.climb()
  g.tick(2)
  assert.equal(g.p.geodes.length,0)
  assert.equal(g.p.history[0].count,Math.floor(all/2))
  assert.ok(g.p.history[0].lost)
  g.geodes()
  assert.equal(g.phase,'camp')
  assert.ok(validProfile(g.p))
})
test('a shake, a new session and a wrong guess do not reroll the prize. A right note adds one flawless ore only once',()=>{
  const g=dig()
  g.climb();g.tick(2)
  const json=JSON.stringify(g.p)
  g.geodes()
  g.shakeStone()
  g.shakeStone()
  assert.equal(g.events.filter(e=>e.type==='geode'&&e.action==='shake').length,1)
  assert.equal(JSON.stringify(g.p),json)
  const stone=g.stone!
  g.guessNote((stone.ore+1)%4)
  g.crack()
  assert.equal(g.prize?.bonus,false)
  const again=new DigGame(restore(json,7))
  again.phaseTo('camp')
  again.geodes()
  assert.deepEqual(again.stone,stone)
  again.guessNote(-1)
  assert.equal(again.guess,-1)
  again.guessNote(stone.ore)
  again.crack();again.crack()
  assert.equal(again.p.stock[stone.ore],g.p.stock[stone.ore]+1)
  assert.equal(again.p.flawless[stone.ore],g.p.flawless[stone.ore]+1)
  assert.equal(again.p.geodes.length,0)
  assert.ok(validProfile(again.p))
  again.geodes()
  assert.equal(again.phase,'camp')
  const bad={...g.p,geodes:[stone.cell,stone.cell]}
  assert.ok(!validProfile(bad))
  assert.deepEqual(restore(JSON.stringify(bad),7),fresh(7))
})
