import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT } from '../src/core/beat.ts'
import { profileSlot } from '../src/core/day.ts'
import { CLIMB, DigGame } from '../src/core/game.ts'
import {
  at, bendAt, BOTTOM, CHIME_END, EMPTY, FLOORS, newShaft,
  RIDGE, ROWS, SEALS, SIDE, tankRate, WIDTH,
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

test('records cannot add stops, every biome still requires a turn before its seal',()=>{
  const stops=[0,CHIME_END,SEALS[1]]
  for(let seals=0;seals<=SEALS.length;seals++)for(let best=0;best<=FLOORS;best++){
    const g=camp(seals)
    g.p.best=best
    const eligible=stops.slice(0,seals+1)
    assert.deepEqual(g.liftStops,eligible)
    assert.equal(g.destination,eligible.at(-1))
    for(let row=0;row<BOTTOM;row+=ROWS){
      if(!eligible.includes(row))assert.equal(g.chooseStop(row),false)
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

test('biome stops respect seals, current power and one trip per selection',()=>{
  for(const zone of [0,1,2,3]){
    const g=camp(zone)
    assert.ok(!g.chooseStop(13))
    assert.ok(!g.chooseStop(BOTTOM))
    assert.deepEqual(g.liftStops,[0,...SEALS.slice(0,Math.min(2,zone))])
  }
  for(const row of [0,36,120]){
    const g=camp(3)
    g.p.best=36
    assert.deepEqual(g.liftStops,[0,36,120])
    assert.ok(g.chooseStop(row))
    g.dive()
    assert.equal(g.y,row)
    assert.equal(g.get(0,row),EMPTY)
    assert.ok(!g.chooseStop(0))
    assert.equal(readSnapshot(snapshot(g,story),story).game.shaft?.landing,row)
    g.climb()
    g.tick(CLIMB+.01)
    assert.equal(g.destination,120)
    assert.ok(g.chooseStop(120))
    g.p.equipped=-1
    assert.deepEqual(g.liftStops,[0])
    g.dive()
    assert.equal(g.y,0)
  }
})

test('walking on a seal keeps aim down, an empty ceiling gives feedback and only Jump starts the arc',()=>{
  for(const [zone,seal] of SEALS.entries()){
    const g=camp(zone)
    g.dive()
    g.y=g.deepest=seal-1
    g.time=BEAT
    g.dig(-1,0)
    assert.equal(g.x,-1)
    assert.deepEqual(g.dir,{x:0,y:1})
    g.dig()
    assert.equal(g.bossHits,1)
    g.tick(BEAT)
    g.dig(1,0)
    assert.equal(g.x,0)
    g.grid[at(0,g.y-1)]=EMPTY
    g.dig(0,-1)
    assert.equal(g.jumping,false)
    assert.ok(g.outOfReach)
    assert.equal(g.y,seal-1)
    g.leap()
    assert.ok(!g.outOfReach)
    g.tick(.25)
    assert.ok(g.jumping&&g.jumpLift>0)
    g.tick(.83)
    assert.equal(g.y,seal-1)
    assert.deepEqual(g.dir,{x:0,y:1})
  }
})

test('a personal best and a retry both stay at the biome entrance',()=>{
  const g=camp()
  g.dive()
  reach(g,14)
  const best=g.floor
  assert.equal(g.lift,0)
  g.climb()
  g.tick(CLIMB+.01)
  assert.equal(g.p.best,best)
  const landing=0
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

test('a portable profile and Stage use seals regardless of history and demo shortcuts start at the surface',()=>{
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

test('an old mid-biome stop keeps its own map on reload and transfer even after the ranked best is stripped',()=>{
  const g=camp(2)
  g.p.best=35
  g.p.dives=11
  g.p.history=[{floor:35,count:7,seconds:41,bonus:0,lost:false,assisted:false}]
  g.dive()
  const landing=33*ROWS
  assert.equal(g.y,SEALS[1])
  // Recreate an interrupted trip that started at an old landing.
  g.shaft={turn:11,landing}
  g.y=g.deepest=landing
  Object.assign(g,{nextEncounter:landing+3})
  g.grid=newShaft(g.p,11,landing)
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
  assert.equal(loaded.y,CHIME_END)
  assert.ok(loaded.canBreak(loaded.y+1)&&!loaded.canBreak(SEALS[1]+1))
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

test('an upward swing mines from a stable foothold. Empty air and barriers never charge a strike',()=>{
  for(const form of [0,1,2]){
    const g=camp(0,form)
    g.dive()
    for(const y of [0,8]){
      g.y=g.deepest=y
      if(y)g.grid[at(0,y-1)]=EMPTY
      const air=g.air
      for(let i=0;i<5;i++)g.dig(0,-1)
      assert.ok(g.outOfReach)
      assert.equal(capture(g).counters.strikeCount,0)
      assert.equal(g.air,air)
      assert.equal(g.y,y)
      assert.equal(g.jumping,false)
    }
    g.grid[at(0,7)]=RIDGE
    g.dig(0,-1)
    assert.equal(capture(g).counters.strikeCount,0)
    g.grid[at(0,7)]=0
    g.dig(0,-1)
    assert.equal(g.lastSwing.y,-1)
    assert.equal(g.get(0,7),EMPTY)
    assert.ok(!g.outOfReach&&g.bag[0]>0)
    assert.equal(g.y,8)
    assert.equal(capture(g).counters.strikeCount,1)
    g.dig(0,-1)
    assert.equal(capture(g).counters.strikeCount,1)
    assert.ok(g.outOfReach)
    g.tick(1.1)
    assert.ok(!g.outOfReach)
  }
})

test('each deep air pocket pays once, including after a reload and a return to the same row',()=>{
  for(const zone of [0,1,2]){
    let g=camp(zone)
    g.dive()
    const target=g.y+2*ROWS
    g.y=g.deepest=target-1
    g.air=12
    g.low=true
    Object.assign(g,{nextEncounter:target+2})
    g.grid[at(0,target)]=EMPTY
    g.p.cleared.push(at(0,target))
    g.events.length=0
    g.tick(.45)
    assert.equal(g.y,target)
    const expected=[51,51,84][zone]
    assert.ok(g.air<=12+expected&&g.air>9+expected)
    const events=g.events.filter(e=>e.type==='cue'&&e.id==='vent')
    assert.equal(events.length,1)
    assert.equal(g.low,false)
    g=reload(g)
    g.air=9
    g.y=target-1
    g.events.length=0
    g.grid[at(0,target)]=EMPTY
    g.tick(.3)
    assert.equal(g.y,target)
    assert.ok(g.air<9)
    assert.equal(g.events.some(e=>e.type==='cue'&&e.id==='vent'),false)
  }
})

function challenge(zone:number) {
  const g=camp(zone)
  g.dive()
  g.y=g.deepest=g.seal-1
  g.bossKnown=true
  g.time=BEAT
  g.dig(0,1)
  assert.equal(g.bossHits,1)
  assert.equal(g.bossWave?.x,0)
  return g
}

test('each guardian attacks the marked column once, pauses and persists through a reload',()=>{
  for(const zone of [0,1,2]){
    const g=challenge(zone)
    g.tick(BEAT/2)
    g.paused=true
    g.tick(6)
    assert.equal(g.time,1.5*BEAT)
    g.paused=false
    const next=reload(g)
    assert.equal(next.countersLeft,zone?2:1)
    next.tick(next.waveDuration-BEAT/2-.05)
    assert.ok(next.bossWave)
    const before=next.air
    next.tick(.06)
    assert.equal(next.bossWave,null)
    assert.equal(next.bossReply?.result,'hurt')
    const damage=(2+zone)*tankRate(next.p.tank)
    assert.ok(Math.abs(next.bossReply!.cost-damage)<1e-6)
    assert.ok(before-next.air>=damage&&before-next.air<damage+.5)
    const guard=challenge(zone)
    guard.p.skills[1]=3
    guard.tick(guard.waveDuration+.01)
    assert.ok(Math.abs(guard.bossReply!.cost-damage*.55)<1e-6)
    const after=next.air
    next.tick(.1)
    assert.ok(after-next.air<1)
  }
})

test('the existing strike, step, jump and lift controls answer a telegraphed attack',()=>{
  for(const zone of [0,1,2]){
    const g=challenge(zone)
    for(let i=0;i<(zone?2:1);i++){g.tick(BEAT);g.dig(0,1)}
    assert.equal(g.bossReply?.result,'counter')
    assert.equal(g.bossWave,null)
    while(g.bossHits<4){g.tick(BEAT);g.dig(0,1)}
    assert.equal(reload(g).bossWave?.hits,4)
    for(const dir of [-1,1]){
      const step=challenge(zone)
      step.tick(.25)
      step.dig(dir,0)
      step.tick(step.waveDuration)
      assert.equal(step.bossReply?.result,'evade')
      assert.equal(step.bossHits,1)
      assert.deepEqual(step.dir,{x:0,y:1})
    }
    const jump=challenge(zone)
    jump.tick(jump.waveDuration-.18)
    jump.grid[at(jump.x,jump.y-1)]=EMPTY
    jump.leap()
    assert.ok(jump.jumping)
    jump.tick(.22)
    assert.equal(jump.bossReply?.result,'evade')
    const lift=challenge(zone)
    lift.climb()
    assert.equal(lift.bossWave,null)
    lift.tick(CLIMB+.01)
    assert.equal(lift.phase,'camp')
  }
})

test('a fatal guardian hit has its own cause and invalid wave saves are rejected',()=>{
  const g=challenge(2)
  const frame=capture(g)
  for(const patch of [{x:SIDE+1},{start:g.time+.1},{hits:2}]){
    assert.throws(()=>resume(new DigGame(g.p),{...frame,bossWave:{...frame.bossWave!,...patch}}),/Unreadable progress/)
  }
  g.tick(g.waveDuration-.05)
  g.air=1
  g.tick(.1)
  assert.equal(g.failure,'guardian')
  assert.equal(g.bossWave,null)
})
