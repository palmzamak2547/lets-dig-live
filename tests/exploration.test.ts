import assert from 'node:assert/strict'
import test from 'node:test'
import { hash, ORES, sum } from '../src/core/dna.ts'
import { DigGame, LINK_COSTS, MIN_MIX } from '../src/core/game.ts'
import { isGeode } from '../src/core/geode.ts'
import { at, BOTTOM, CHIME_END, EMPTY, ROCK, ROWS, RUBBLE, SEAL, SEALS, SIDE, tile, visibleOre } from '../src/core/mine.ts'
import { blank, fresh } from '../src/core/profile.ts'
import { capture, resume } from '../src/storage/run.ts'

test('lamp, delayed Echo replies and shadow silence reveal exactly the reachable ore',()=>{
  const g=new DigGame(fresh(19))
  g.phaseTo('camp')
  g.dive()
  const seen=(x:number,y:number)=>visibleOre(x-g.x,y-g.y,g.time-g.flash[at(x,y)])
  assert.ok(seen(2,1))
  assert.ok(!seen(2,2))
  g.grid.fill(ROCK)
  g.grid[at(1,4)]=0
  g.grid[at(-1,4)]=1
  g.mob={x:-1,y:4,hp:3,kind:0,born:g.time,touch:0,stun:0}
  g.ping()
  g.tick(g.arrival(1,4)-.01)
  assert.ok(!seen(1,4))
  g.tick(.02)
  assert.ok(seen(1,4))
  assert.ok(!seen(-1,4))
  g.tick(2.51)
  assert.ok(!seen(1,4))
  assert.equal(g.get(1,4),0)
})

test('starter ore stays reliable while richer, rarer veins justify lateral travel in every stratum',()=>{
  let middle=0,side=0,total=0,rare=0
  for(let seed=1;seed<=64;seed++){
    const cell=(x:number,y:number)=>tile(hash(seed),x,y,0)
    let starter=0
    for(let y=1;y<=ROWS;y++)if(cell(0,y)>=0)starter++
    assert.ok(starter>=MIN_MIX+1)
    assert.ok([-1,1].some(x=>cell(x,ROWS)===2))
    const sides=blank()
    for(let y=ROWS;y<BOTTOM;y++){
      if(SEALS.some(end=>end===y))continue
      for(let x=-SIDE;x<=SIDE;x++){
        const ore=cell(x,y)
        total++
        if(ore<0)continue
        if(ore%4===3)rare++
        if(x===0){
          assert.notEqual(ore%4,3)
          middle+=ORES[ore].price
        }else{
          sides[ore]++
          side+=ORES[ore].price
        }
      }
    }
    for(const [id,price] of LINK_COSTS)assert.ok(sides[id]>=price)
    assert.ok(sides[11]>0)
  }
  assert.ok(rare/total<.025)
  assert.ok(side/(2*SIDE)>middle*1.2)
})

test('a cleared shaft stops at loose rock, never repays its geodes and stays open after a reload',()=>{
  const p=fresh(248)
  p.dives=2
  for(let y=ROWS;y<CHIME_END-1;y++)p.cleared.push(at(0,y))
  assert.ok(isGeode(p.seed,0,24))
  const g=new DigGame(p)
  g.phaseTo('camp')
  g.dive()
  assert.deepEqual(capture(g).rubble,[at(0,6),at(0,24)])
  const prior=p.cleared.slice()
  g.y=g.deepest=23
  g.tick(.8)
  assert.equal(g.y,23)
  assert.equal(g.get(0,24),RUBBLE)
  assert.ok(!g.canBreak(24))
  g.dig(0,1)
  assert.equal(g.y,24)
  assert.equal(sum(g.bag),0)
  assert.deepEqual(g.stones,[])
  assert.deepEqual(p.cleared,prior)
  const frame=capture(g)
  const loaded=resume(new DigGame(p),frame)
  assert.deepEqual(loaded.grid,g.grid)
  assert.equal(loaded.get(0,24),EMPTY)
  assert.equal(loaded.get(0,6),RUBBLE)
  assert.throws(()=>resume(new DigGame(p),{...frame,rubble:[at(0,7)]}))
  // Pre-update saves had no rubble. A player already inside the shaft must
  // resume at exactly that point, with no new obstruction on the next step.
  Reflect.deleteProperty(frame,'rubble')
  const old=resume(new DigGame(p),frame)
  assert.equal(old.get(0,6),EMPTY)
  assert.equal(old.get(0,24),EMPTY)
  p.seals=1
  p.opened=true
  const next=new DigGame(p)
  next.phaseTo('camp')
  next.dive()
  assert.equal(next.get(0,6),EMPTY)
  assert.equal(next.get(0,24),EMPTY)
  assert.equal(next.get(0,CHIME_END),EMPTY)
  assert.equal(next.get(0,SEALS[1]),SEAL)
})
