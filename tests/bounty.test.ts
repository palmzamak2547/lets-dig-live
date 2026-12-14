import assert from 'node:assert/strict'
import test from 'node:test'
import { BEAT } from '../src/core/beat.ts'
import { CLIMB, DigGame } from '../src/core/game.ts'
import { EMPTY, SEALS } from '../src/core/mine.ts'
import { blank, fresh } from '../src/core/profile.ts'
import { SHADES, species } from '../src/core/shades.ts'
import { LAST_LIGHT, QUARTZ } from '../src/core/supply.ts'
import { Recovery, type SaveIssue } from '../src/storage/recovery.ts'

for(const perfect of [false,true])test(perfect
  ? 'closing on the beat adds one local mineral to each shade bounty'
  : 'closing off the beat still banks the cores and restores air',()=>{
  // Each species has an open shelf here. Strike twice so the final blow
  // decides the reward and a nonlethal hit pays nothing.
  for(const y of [9,21,45,81,129,165])for(const full of [false,true]){
    const g=new DigGame(fresh(712))
    const kind=species(y), zone=Math.floor(kind/2)
    g.p.seals=zone
    g.p.opened=zone>0
    g.phaseTo('camp')
    g.dive()
    // The smallest shade cannot survive a resonant blow. For every
    // other shade, make the penultimate hit the opposite of the finish.
    const firstPerfect=!perfect && SHADES[kind].hp>=4
    g.tick(firstPerfect?BEAT:BEAT/2)
    g.y=g.deepest=y
    if(g.get(g.x,y+1)===EMPTY)g.x=1
    assert.equal(g.zone,zone)
    assert.equal(g.get(g.x,y),EMPTY)
    g.mob={kind,hp:firstPerfect?4:2,x:g.x+1,y,born:0,stun:g.time+1,touch:0}
    g.dig(1,0)
    assert.equal(g.mob?.hp,1)
    assert.equal(g.shadow,0)
    assert.deepEqual(g.bag,blank())
    assert.ok(!g.events.some(e=>e.type==='bounty'))
    g.tick(perfect!==firstPerfect?BEAT/2:BEAT)
    assert.equal(g.onPulse,perfect)
    g.air=full?g.cap-.125:g.alarmAt-.5
    g.low=!full
    const remaining=g.air-g.tool.strikeAir
    const air=Math.min([3,5,7][zone],g.cap-remaining)
    const ore=perfect?[2,6,QUARTZ][zone]:-1
    const loot=SHADES[kind].loot
    const bag=blank()
    if(perfect)bag[ore]=1
    g.dig(1,0)
    assert.equal(g.mob,null)
    assert.equal(g.shadow,loot)
    assert.equal(g.air,full?g.cap:remaining+air)
    assert.equal(g.low,false)
    assert.deepEqual(g.events.filter(e=>e.type==='bounty'),[{type:'bounty',air,ore,loot,core:zone}])
    const expected=[0,0,0]
    expected[zone]=loot
    assert.deepEqual(g.carriedCores,expected)
    assert.deepEqual(g.bag,bag)
    assert.deepEqual(g.gems,blank())
    g.climb()
    g.tick(CLIMB+.01)
    assert.equal(g.p.shadows,loot)
    assert.deepEqual(g.storedCores,expected)
    assert.deepEqual(g.carriedCores,[0,0,0])
    assert.deepEqual(g.p.stock,bag)
  }
})

test('all three guardian rewards survive the reveal and lift exactly once, with Last Light only on the first clear',()=>{
  const store=new Map<string,string>(), issues:SaveIssue[]=[]
  const saves=new Recovery(issue=>issues.push(issue),{
    getItem:key=>store.get(key)??null,
    setItem:(key,value)=>{store.set(key,value)},
  })
  const load=()=>saves.load(false,'',712)
  let g=load()
  function reload(){
    assert.ok(saves.flush(g))
    const phase=g.phase
    g=load()
    assert.deepEqual(issues,[])
    // At camp only the profile is saved. A fresh visit starts at the anvil.
    assert.equal(g.phase,phase==='camp'?'cold':phase)
    assert.ok(!g.events.some(e=>e.type==='bank'))
  }
  const stock=blank(), flawless=blank()
  for(const [turn,ore] of [3,7,LAST_LIGHT,QUARTZ].entries()){
    const zone=Math.min(2,turn)
    for(let i=0;i<4;i++){
      g.coldStrike()
      g.tick(BEAT)
    }
    g.dive()
    g.y=g.deepest=SEALS[zone]-1
    g.x=1
    g.dig(-1,0)
    assert.ok(g.atBoss && g.bossKnown)
    for(let i=0;i<g.needed;i++){
      assert.deepEqual(g.bag,blank())
      g.tick(BEAT)
      g.dig(0,1)
    }
    assert.equal(g.phase,'vista')
    assert.equal(g.p.seals,zone+1)
    const haul=blank(), gems=blank()
    haul[ore]=3
    gems[ore]=1
    function unbanked(){
      assert.equal(g.spoils,ore)
      assert.deepEqual(g.bag,haul)
      assert.deepEqual(g.gems,gems)
      assert.deepEqual(g.p.stock,stock)
      assert.deepEqual(g.p.flawless,flawless)
    }
    unbanked()
    g.tick(.4)
    reload()
    g.dig(0,1)
    unbanked()
    g.tick(7)
    assert.equal(g.phase,'return')
    g.tick(CLIMB/2)
    reload()
    unbanked()
    g.climb()
    g.dig(0,1)
    g.tick(CLIMB/2+.01)
    assert.equal(g.phase,'camp')
    g.tick(8)
    const deposits=g.events.filter(e=>e.type==='bank')
    assert.equal(deposits.length,1)
    assert.equal(deposits[0].rare,ore===LAST_LIGHT?3:0)
    assert.equal(deposits[0].flawless,ore===LAST_LIGHT?1:0)
    stock[ore]+=3
    flawless[ore]++
    assert.equal(g.spoils,-1)
    reload()
    assert.equal(g.p.dives,turn+1)
    assert.equal(g.p.history.length,turn+1)
    assert.equal(g.p.history[0].count,3)
    assert.deepEqual(g.p.stock,stock)
    assert.deepEqual(g.p.flawless,flawless)
  }
})
