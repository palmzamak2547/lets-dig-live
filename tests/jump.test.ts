import assert from 'node:assert/strict'
import test from 'node:test'
import { profileSlot } from '../src/core/day.ts'
import { DigGame } from '../src/core/game.ts'
import { at, EMPTY, ROCK, SEAL, SIDE } from '../src/core/mine.ts'
import { fresh } from '../src/core/profile.ts'
import { readSnapshot, snapshot } from '../src/storage/snapshot.ts'
import { mine, type PanelState } from '../src/ui/panels.ts'
import { applyStored, defaults } from '../src/ui/settings.ts'

function setup(y=0){
  const g=new DigGame(fresh(47))
  g.phaseTo('camp')
  g.dive()
  g.y=g.deepest=y
  g.grid[at(0,y)]=EMPTY
  if(y)g.grid[at(0,y-1)]=EMPTY
  g.grid[at(0,y+1)]=ROCK
  return g
}

test('a jump follows a single arc, freezes on pause and recovers on the ground',()=>{
  const g=setup()
  g.leap()
  const air=g.air
  g.tick(.2)
  const rising=g.jumpLift
  assert.ok(rising>.5 && rising<1)
  g.paused=true
  g.tick(5)
  g.leap()
  assert.equal(g.jumpLift,rising)
  g.paused=false
  g.tick(.25)
  assert.ok(g.jumpLift>=1)
  g.leap()
  g.dig(0,1)
  assert.equal(g.get(0,1),ROCK)
  g.tick(.34)
  assert.ok(g.jumpLift>0 && g.jumpLift<rising)
  g.tick(.11)
  assert.equal(g.jumpLift,0)
  assert.ok(g.air<air)
  g.leap()
  assert.equal(g.jumping,false)
  g.tick(.26)
  g.leap()
  assert.equal(g.jumping,true)
  g.climb()
  assert.equal(g.phase,'return')
  assert.equal(g.jumping,false)
  g.leap()
  assert.equal(g.jumpLift,0)
})

test('early horizontal input lands on an open ledge on either side without mining the support',()=>{
  for(const side of [-1,1]){
    const g=setup(2)
    g.grid[at(side,1)]=EMPTY
    g.grid[at(side,2)]=0
    const grid=g.grid.slice()
    g.leap()
    g.tick(.15)
    g.dig(side,0)
    g.tick(.29)
    assert.ok(g.jumpShift*side>.3&&g.jumpShift*side<.7)
    g.tick(.1)
    assert.deepEqual([g.x,g.y,g.deepest],[side,1,2])
    assert.equal(g.jumping,false)
    assert.deepEqual(g.grid,grid)
    assert.equal(g.bag[0],0)
  }
})

test('a solid ceiling, a corner, a seal, the shaft boundary or free fall prevent shortcuts',()=>{
  for(const tile of [ROCK,0,SEAL]){
    const g=setup(2)
    g.grid[at(0,1)]=tile
    g.leap()
    assert.ok(!g.jumping)
    g.grid[at(0,1)]=EMPTY
    g.grid[at(1,1)]=tile
    g.grid[at(1,2)]=EMPTY
    g.leap(1)
    g.tick(.91)
    assert.deepEqual([g.x,g.y,g.get(1,1)],[0,2,tile])
  }
  const g=setup()
  g.x=SIDE
  g.grid[at(SIDE,1)]=ROCK
  g.leap(1)
  g.tick(.92)
  assert.equal(g.x,SIDE)
  g.tick(.35)
  g.grid[at(SIDE,1)]=EMPTY
  g.leap()
  assert.ok(!g.jumping)
})

test('a clear side shaft resumes gravity after landing with small or large steps',()=>{
  for(const ticks of [1,60,120]){
    const g=setup(1)
    for(const y of [0,1,2])g.grid[at(1,y)]=EMPTY
    g.grid[at(1,3)]=ROCK
    g.leap(1)
    for(let i=0;i<ticks;i++)g.tick(1.04/ticks)
    assert.deepEqual([g.x,g.y],[1,2])
  }
})

test('an incoming shade can miss once under a jump and still hurt after landing',()=>{
  function meet(){
    const g=setup()
    g.tick(1)
    g.bag[0]=2
    g.mob={kind:0,hp:3,born:0,x:.2,y:0,stun:0,touch:0}
    return g
  }
  const g=meet()
  g.leap()
  g.tick(.3)
  assert.equal(g.bag[0],2)
  assert.equal(g.mob?.hp,3)
  g.tick(.75)
  assert.equal(g.bag[0],1)
  const late=meet()
  late.leap()
  late.tick(.05)
  assert.equal(late.bag[0],1)
})

test('a save taken in flight restores the last safe tile and preserves the air clock',()=>{
  const story={key:profileSlot(false,''),day:'',stage:false}
  const g=new DigGame(fresh(47))
  for(let i=0;i<4;i++){g.coldStrike();g.tick(.6)}
  g.dive()
  g.leap(1)
  g.tick(.42)
  assert.ok(g.jumping&&g.jumpShift>0)
  const loaded=readSnapshot(snapshot(g,story),story)
  assert.ok(loaded.resumed)
  assert.deepEqual([loaded.game.x,loaded.game.y,loaded.game.air],[g.x,g.y,g.air])
  assert.ok(!loaded.game.jumping)
  const low=setup()
  low.air=.01
  low.leap()
  low.tick(.25)
  assert.equal(low.phase,'collapse')
  assert.ok(!low.jumping)
})

test('jump instructions work in both languages and keep custom bindings from before the jump key',()=>{
  const g=setup()
  for(const lang of ['th','en']){
    const prefs=defaults(false,lang,true,false)
    assert.equal(prefs.keys.jump,'KeyE')
    const html=mine({prefs,g} as PanelState)
    assert.equal(html.match(/data-do="jump"/g)?.length,1)
    assert.ok(html.includes(lang==='th'?'กระโดด':'Jump'))
    assert.ok(html.includes('data-face="RB">E'))
    const keys={...prefs.keys}
    Reflect.deleteProperty(keys,'jump')
    keys.strike='KeyJ'
    applyStored(prefs,{keys})
    assert.equal(prefs.keys.strike,'KeyJ')
    assert.equal(prefs.keys.jump,'KeyE')
  }
})

test('only the previous default J migrates to a free E',()=>{
  const freshKeys=()=>defaults(false,'en',true,false)
  const old={...freshKeys().keys,jump:'KeyJ'}
  assert.equal(applyStored(freshKeys(),{keys:old}).keys.jump,'KeyE')
  const occupied={...old,ping:'KeyE'}
  assert.deepEqual(applyStored(freshKeys(),{keys:occupied}).keys,occupied)
  const custom={...old,jump:'KeyK'}
  assert.deepEqual(applyStored(freshKeys(),{keys:custom}).keys,custom)
  const chosen={...freshKeys(),keys:old}
  assert.deepEqual(applyStored(freshKeys(),chosen).keys,old)
})
