import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame, PING_DELAY } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { at, EMPTY, ROCK } from '../src/core/mine.ts'
import { bearingNotes } from '../src/audio/score.ts'

function pit(level=0){
  const p=fresh(901)
  p.helper=level;p.tank=4;p.met=true;p.seals=1
  const g=new DigGame(p,true)
  g.jump(2)
  g.y=24
  g.grid.fill(ROCK)
  g.grid[at(0,g.y)]=EMPTY
  return g
}
function advance(g:DigGame,seconds:number){
  for(let t=0;t<seconds-.0001;t+=.01)g.tick(.01)
}
test('long-range sound and light reach even the last tile before the next ping',()=>{
  for(let level=0;level<=4;level++){
    const g=pit(level)
    const y=g.y+g.range
    g.grid[at(0,y)]=3
    g.ping()
    const when=g.arrival(0,y)
    assert.ok(when+.23+.36<PING_DELAY)
    if(level===0)assert.equal(g.waveStep,.17)
    advance(g,Math.floor(when*100)/100-.01)
    assert.equal(g.events.filter(e=>e.type==='ore').length,0)
    advance(g,.03)
    assert.equal(g.events.filter(e=>e.type==='ore').length,1)
    assert.ok(Math.abs(g.flash[at(0,y)]-when)<.025)
    advance(g,.245)
    assert.equal(g.bearing?.y,y)
    assert.equal(g.events.filter(e=>e.type==='bearing').length,1)
    advance(g,3)
    assert.equal(g.bearing,undefined)
    assert.equal(g.cooldown,0)
  }
})

test('the last note follows the nearest still audible rare vein and respects danger',()=>{
  const g=pit()
  g.p.pingRank=1
  g.grid[at(0,25)]=2
  g.grid[at(2,25)]=3
  g.grid[at(-2,28)]=3
  g.ping()
  advance(g,1.72)
  assert.equal(g.bearing?.x,2)
  g.grid[at(2,25)]=EMPTY
  assert.equal(Boolean(g.bearing),false)
  advance(g,2.01)
  g.ping()
  advance(g,1.72)
  assert.equal(g.bearing?.x,-2)
  g.climb()
  assert.equal(g.bearing,undefined)
  for(const cancel of ['low','mined','left','plain']){
    const p=pit()
    p.grid[at(2,25)]=cancel==='plain'?0:3
    p.ping()
    if(cancel==='low')p.low=true
    if(cancel==='mined')p.grid[at(2,25)]=EMPTY
    if(cancel==='left')p.climb()
    advance(p,2)
    assert.equal(p.events.some(e=>e.type==='bearing'),false,cancel)
    assert.equal(p.bearing,undefined)
  }
})

test('mono retains the direction in the number of attacks, stereo also pans toward the vein',()=>{
  for(const ore of [2,3,6,7,10,11])for(const dx of [-5,-1,0,1,5]){
    const n=bearingNotes(ore,dx,.4)
    const roots=n.filter(x=>x.id==='ore'+ore&&x.rate===1)
    assert.equal(roots.length,dx<0?2:dx>0?3:1)
    assert.ok(n.every(x=>Math.sign(x.pan)===Math.sign(dx)&&x.delay<.4))
    assert.ok(roots.every((x,i)=>i===0||x.delay>roots[i-1].delay+.11))
  }
})
