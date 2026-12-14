import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { CLIMB, DigGame } from '../src/core/game.ts'
import {
  at, bendAt, BOTTOM, CHIME_END, EMPTY, FLOORS, landingRow, newShaft,
  requiredPower, RIDGE, ROWS, SEALS, SIDE, WIDTH,
} from '../src/core/mine.ts'
import { blank, fresh } from '../src/core/profile.ts'
import { capture, resume, type Frame } from '../src/storage/run.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'

const story={key:profileSlot(false,''),day:'',stage:false}
const columns=Array.from({length:WIDTH},(_,i)=>i-SIDE)

function camp(zone=0,form=0){
  const p=fresh(247)
  p.seals=zone
  p.opened=zone>0
  p.met=true
  p.tank=4
  const alloy=blank()
  alloy[11]=16
  p.picks.push({dna:{version:2,form,grade:5,seed:3,alloy},reroll:0})
  p.equipped=0
  const g=new DigGame(p)
  g.phaseTo('camp')
  return g
}

function step(g:DigGame,straight=false){
  for(let i=0;i<12;i++)g.tick(BEAT/12)
  assert.equal(g.phase,'mine')
  if(g.mob&&!g.cooldown)g.ping()
  const dx=straight?0:g.bend
  g.dig(dx,dx?0:1)
}

function reach(g:DigGame,y:number,straight=false){
  for(let i=0;i<64&&g.y<y;i++)step(g,straight)
  assert.ok(g.y>=y)
}

function reload(g:DigGame){
  const saved=readSnapshot(snapshot(g,story),story)
  assert.equal(saved.resumed,true)
  assert.deepEqual(saved.game.grid,g.grid)
  assert.deepEqual(capture(saved.game),capture(g))
  return saved.game
}

test('every pair of shelves forces a turn and every column has a reachable gap',()=>{
  for(const seed of [0,247,0xffffffff])for(const turn of [0,1,7,32]){
    const a=newShaft(fresh(seed),turn,0)
    let start=0
    for(const end of SEALS){
      let prior:number[]=[]
      let shelves=0
      for(let y=start+1;y<end;y++){
        if(!columns.some(x=>a[at(x,y)]===RIDGE))continue
        const gaps=columns.filter(x=>a[at(x,y)]===EMPTY)
        assert.ok(gaps.length>0&&gaps.every(x=>!prior.includes(x)))
        for(const x of columns){
          assert.equal(a[at(x,y-1)],EMPTY)
          let col=x
          for(let n=0;n<2&&!gaps.includes(col);n++){
            const dx=bendAt(a,col,y-1)
            assert.equal(Math.abs(dx),1)
            col+=dx
            assert.ok(Math.abs(col)<=SIDE)
          }
          assert.ok(gaps.includes(col))
          assert.equal(bendAt(a,col,y-1),0)
        }
        prior=gaps
        shelves++
      }
      assert.ok(shelves>=2)
      start=end
    }
  }
})

test('every lift stop leaves a turn before the seal and respects a weaker equipped tool',()=>{
  const powers=new Set(Array.from({length:BOTTOM},(_,i)=>requiredPower(i+1)))
  const stops=new Set<number>()
  for(let seals=0;seals<=SEALS.length;seals++)for(let best=0;best<=FLOORS;best++){
    const limit=Math.max(0,Math.min((best-2)*ROWS,(SEALS[seals]??BOTTOM)-2*ROWS))
    for(const power of powers){
      const y=landingRow(best,power,seals)
      assert.ok(y>=0&&y<=limit&&y%ROWS===0)
      assert.ok(requiredPower(y+1)<=power)
      assert.ok(y===limit||requiredPower(y+ROWS+1)>power)
      stops.add(y)
    }
  }
  for(const landing of stops){
    const p=fresh(9)
    const a=newShaft(p,0,landing),b=newShaft(p,1,landing)
    const end=SEALS.find(y=>y>landing)!
    let y=landing
    while(y<end&&!columns.some(x=>a[at(x,y)]===RIDGE))y++
    assert.ok(y<end)
    assert.equal(a[at(0,landing)],EMPTY)
    assert.equal(a[at(0,y)],RIDGE)
    assert.equal(bendAt(b,0,y-1),-bendAt(a,0,y-1))
  }
})

test('even a drill stops in all eleven lanes of each zone and the indicated steps restore downward aim',()=>{
  let twoSteps=false
  for(const form of [0,1,2])for(const zone of SEALS.keys())for(const x of columns){
    const g=camp(zone,form)
    const base=zone?SEALS[zone-1]:0
    g.p.best=base/ROWS+2
    g.dive()
    assert.equal(g.y,base)
    assert.equal(g.get(x,base),EMPTY)
    g.x=x
    const row=g.grid.findIndex((value,i)=>value===RIDGE&&i>at(x,base)&&i%WIDTH===x+SIDE)
    const stop=Math.floor(row/WIDTH)-1
    assert.ok(stop>base&&stop<SEALS[zone])
    for(let i=0;i<48&&(g.y<stop||g.mob);i++)step(g,true)
    assert.equal(g.y,stop)
    for(let i=0;i<3;i++)step(g,true)
    assert.deepEqual([g.x,g.y,g.grid[row],g.damage[row]],[x,stop,RIDGE,0])
    assert.ok(!g.p.cleared.includes(row))
    assert.ok(g.bend)
    for(let i=0;i<2&&g.bend;i++)step(g)
    assert.equal(g.bend,0)
    assert.equal(g.get(g.x,g.y+1),EMPTY)
    assert.deepEqual(g.dir,{x:0,y:1})
    if(Math.abs(g.x-x)===2)twoSteps=true
    g.tick(.2)
    assert.ok(g.y>stop)
  }
  assert.ok(twoSteps,'Exercise the second step at a side wall')
})

test('only a safe return advances the lift, retry keeps it and the surface override lasts one trip',()=>{
  const g=camp()
  g.dive()
  reach(g,14)
  const best=g.floor
  assert.equal(g.lift,0)
  g.climb()
  g.tick(CLIMB+.01)
  assert.equal(g.p.best,best)
  const landing=(best-2)*ROWS
  assert.ok(landing>0)
  g.dive()
  assert.equal(g.y,landing)
  reach(g,23)
  g.air=.001
  g.tick(.05)
  assert.equal(g.phase,'collapse')
  g.retry()
  assert.equal(g.p.best,best)
  assert.deepEqual(g.shaft,{turn:2,landing})
  g.climb()
  g.tick(CLIMB+.01)
  g.fromSurface=true
  g.dive()
  assert.equal(g.y,0)
  assert.equal(g.fromSurface,false)
  g.climb()
  g.tick(CLIMB+.01)
  g.dive()
  assert.equal(g.y,landing)
})

test('a portable profile and Stage can use safe history while demo shortcuts still start at the surface',()=>{
  const g=camp(2)
  const trip={count:2,seconds:18,bonus:0,assisted:false}
  g.p.history=[{...trip,lost:true,floor:31},{...trip,lost:false,floor:22}]
  g.p.dives=2
  const copy=readSnapshot(snapshot(g,story,true),story,true).game
  assert.ok(copy.assist)
  assert.equal(copy.p.best,0)
  assert.equal(copy.lift,20*ROWS)
  const stage=new DigGame(copy.p,true)
  stage.jump(1)
  stage.dive()
  assert.equal(stage.y,copy.lift)
  for(const id of [2,3,4,5,9,10]){
    stage.jump(id)
    assert.equal(stage.shaft?.landing,0)
    assert.equal(stage.y,id<4?0:id<9?4:CHIME_END-1)
  }
  assert.equal(stage.p.best,0)
})

test('reload preserves cuts and bends through boarding and trade, then fresh rock covers old cuts exactly once',()=>{
  const g=camp()
  g.dive()
  reach(g,9,true)
  const bend=g.bend
  assert.ok(bend)
  const first=reload(g)
  assert.equal(first.bend,bend)
  step(first)
  const gap=reload(first)
  gap.climb()
  const boarded=reload(gap)
  boarded.tick(CLIMB+.01)
  boarded.shop()
  const next=reload(boarded)
  assert.equal(next.p.dives,1)
  assert.equal(next.shaft?.turn,0)
  next.back()
  next.fromSurface=true
  next.dive()
  assert.equal(next.shaft?.turn,1)
  assert.equal(next.get(0,ROWS),0)
  assert.notDeepEqual(next.grid.slice(WIDTH*12),g.grid.slice(WIDTH*12))
  reach(next,9,true)
  assert.equal(next.bend,-bend)
  assert.equal(next.p.cleared.filter(id=>id===at(0,ROWS)).length,1)
  reload(next)
})

test('a deep stop keeps its own map on reload and transfer even after the ranked best is stripped',()=>{
  const g=camp(2)
  g.p.best=35
  g.p.dives=11
  g.p.history=[{floor:35,count:7,seconds:41,bonus:0,lost:false,assisted:false}]
  g.dive()
  const landing=33*ROWS
  assert.deepEqual(g.shaft,{turn:11,landing})
  const surface=newShaft(g.p,11,0)
  assert.ok(surface.some((tile,i)=>tile===RIDGE&&g.grid[i]===EMPTY))
  reach(g,landing+3,true)
  assert.ok(g.bend)
  const loaded=reload(g)
  const transfer=readSnapshot(snapshot(g,story,true),story,true)
  assert.ok(transfer.resumed&&transfer.game.assist)
  assert.equal(transfer.game.p.best,0)
  assert.deepEqual(transfer.game.grid,loaded.grid)
  reach(loaded,landing+7)
  reach(transfer.game,landing+7)
  assert.deepEqual(capture(transfer.game),capture(loaded))
  loaded.climb()
  loaded.tick(CLIMB+.01)
  loaded.p.picks.push({dna:{version:1,grade:1,form:0,seed:5,alloy:[16,0,0,0]},reroll:0})
  loaded.p.equipped=1
  loaded.dive()
  assert.ok(loaded.y>0&&loaded.y<landing)
  assert.ok(loaded.canBreak(loaded.y+1)&&!loaded.canBreak(loaded.y+ROWS+1))
})

test('invalid turns, stops, duplicate cuts and attempts to reopen a ridge cannot be resumed',()=>{
  const g=camp()
  g.dive()
  reach(g,9,true)
  const ridge=at(g.x,g.y+1)
  assert.equal(g.grid[ridge],RIDGE)
  // An old profile can have mined the same coordinate before the shelves existed.
  g.p.cleared.push(ridge)
  const frame=capture(g),shaft=frame.shaft!
  assert.ok(shaft.cuts.length&&!shaft.cuts.includes(ridge))
  assert.equal(reload(g).grid[ridge],RIDGE)
  const bad:Partial<NonNullable<Frame['shaft']>>[]=[
    {turn:1},{turn:-1},{landing:1},{landing:2*ROWS},{landing:CHIME_END},
    {cuts:[shaft.cuts[0],shaft.cuts[0]]},{cuts:[at(SIDE,ROWS)]},{cuts:[ridge]},
  ]
  for(const change of bad){
    assert.throws(()=>resume(new DigGame(g.p),{...frame,shaft:{...shaft,...change}}),/Unreadable progress/)
  }
  frame.values.deepest=CHIME_END-1
  assert.throws(()=>resume(new DigGame(g.p),{...frame,shaft:{...shaft,landing:CHIME_END-ROWS}}),/Unreadable progress/)
})
