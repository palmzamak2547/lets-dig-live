import test from 'node:test'
import assert from 'node:assert/strict'
import { DigGame, CLIMB } from '../src/core/game.ts'
import { fresh, restore, validProfile } from '../src/core/profile.ts'
import { bindHall, deliver, holdLight, LAST_LIGHT as light, QUARTZ as quartz, type LandingClaim } from '../src/core/supply.ts'
import { discover, reconcile, remember } from '../src/records.ts'
import { isAction, type Address } from '../src/chain/protocol.ts'
import type { ChainClient, ChainJob, ChainState, Landing } from '../src/chain/index.ts'

const a=(c:string):Address=>`0x${c.repeat(40)}`
const guest=a('7'),hall=a('a'),other=a('1')
const claim:LandingClaim={hall,guest,id:'5'.repeat(32),x:-1,y:193,floor:36,lost:false,rare:4,flawless:3}
function fixture(link=true){
  const p=fresh(878),g=new DigGame(p)
  p.tank=4
  const landings:Landing[]=[]
  const jobs=new Map<string,ChainJob>()
  const state:ChainState={status:link?'online':'disabled',contract:link?hall:undefined,address:guest,pending:0}
  let discoveries=0,writes=0
  const net={state,land:(l:Landing)=>{
    assert.equal(isAction({kind:'land',...l}),true)
    landings.push(l)
    jobs.set(l.id,{status:'pending'})
    return true
  },getLanding:(id:string)=>jobs.get(id),discover:()=>++discoveries} as unknown as ChainClient
  const save=()=>{assert.ok(validProfile(p));writes++}
  const refresh=()=>reconcile(g,net,save)
  refresh()
  const finish=(lost=false)=>{
    g.events.length=0
    g.phaseTo('camp');g.dive()
    g.deepest=215;g.y=193;g.x=-1
    g.air=lost?.01:g.cap
    g.bag[light]=4;g.gems[light]=3
    if(lost)g.tick(.01)
    else g.climb()
    g.tick(CLIMB+.01)
    if(lost)g.tick(2.1)
    const bank=g.events.find(e=>e.type==='bank')!
    assert.equal(bank.type,'bank')
    remember(g,bank,net,save)
  }
  const receipt=(id:string,granted:number,cached=false)=>jobs.set(id,{status:'confirmed',
    receipt:{id,granted,cached,block:6,blockHash:'hash',url:'',hash:'tx'}})
  return {p,g,state,finish,net,landings,refresh,receipt,jobs,counts:()=>({discoveries,writes})}
}

test('old saves migrate, malformed or repeated holds cannot create items',()=>{
  const p=fresh(42)
  assert.deepEqual(restore(JSON.stringify({...p,light:undefined}),82),p)
  p.light.hall=hall
  for(const invalid of [{flawless:5},{x:6},{floor:31},{id:'0'.repeat(32)},{guest:a('0')},{y:216},{rare:65536}]){
    p.light.pending=[{...claim,...invalid}]
    assert.equal(validProfile(p),false)
    assert.equal(restore(JSON.stringify(p),82).seed,82)
  }
  p.light.pending=[claim,claim]
  assert.equal(validProfile(p),false)
  p.light.pending=[]
  assert.equal(holdLight(p,claim),false)
})

test('no public Hall keeps local practice ore. Linking quarantines it even if the server then goes offline',()=>{
  const {p,g,finish,state,refresh,landings}=fixture(false)
  finish()
  assert.equal(landings.length,0)
  assert.equal(p.stock[light],4)
  g.phaseTo('forge');g.mix[light]=4
  state.contract=hall;refresh()
  assert.equal(g.mix[light],0)
  assert.deepEqual(p.light.stashes,[{hall:'',ore:4,flawless:3}])
  assert.equal(p.stock[light],0)
  state.contract=undefined;state.status='offline'
  refresh();finish()
  assert.equal(landings.length,1)
  assert.equal(p.stock[light],0)
  assert.equal(p.light.pending.length,1)
})

test('bank the real exit coordinates, deepest floor and only the surviving items on a collapse',()=>{
  const {p,finish,landings,refresh,receipt}=fixture()
  finish(true)
  assert.equal(p.history[0].lost,true)
  const [{id,...rest}]=landings
  assert.deepEqual(rest,{x:-1,y:193,floor:36,rare:2,lost:true,assisted:false})
  assert.equal(p.stock[light],0)
  receipt(id,1);refresh()
  assert.equal(p.stock[light],1);assert.equal(p.stock[quartz],1)
  assert.equal(p.flawless[light],1);assert.equal(p.flawless[quartz],1)
})

test('late, cached and cross-guest responses cannot pay. A partial live grant pays once and preserves flawless stones',()=>{
  const {p,finish,landings,refresh,receipt,state,counts}=fixture()
  finish()
  const id=landings[0].id
  assert.match(id,/^[0-9a-f]{32}$/)
  assert.equal(p.stock[light]+p.stock[quartz],0)
  receipt(id,4,true);refresh()
  assert.equal(p.light.pending.length,1)
  receipt(id,5);refresh()
  state.address=other;receipt(id,2);refresh()
  state.address=guest;state.contract=other;refresh()
  assert.equal(p.light.pending.length,1)
  state.contract=hall;refresh()
  const before=counts()
  refresh()
  assert.deepEqual(counts(),before)
  assert.deepEqual(p.light.last,{asked:4,granted:2})
  assert.equal(p.light.pending.length,0)
  assert.equal(p.stock[light],2);assert.equal(p.stock[quartz],2)
  assert.equal(p.flawless[light],2);assert.equal(p.flawless[quartz],1)
  assert.equal(deliver(p,id,2,guest),false)
  assert.ok(validProfile(p))
})

test('a recovered save reuses its exact landing id and waits for the connection. Exhausted supply and hard rejection both pay quartz',()=>{
  for(const rejected of [true,false]){
    const {p,g,finish,landings,refresh,receipt,state,jobs}=fixture()
    finish()
    g.p=restore(JSON.stringify(p),0)
    jobs.clear()
    state.status='offline';refresh()
    assert.equal(landings.length,1)
    state.status='online';refresh();refresh()
    assert.equal(landings.length,2);assert.deepEqual(landings[0],landings[1])
    if(rejected)jobs.set(landings[0].id,{status:'rejected'})
    else receipt(landings[0].id,0)
    refresh()
    assert.equal(g.p.stock[light],0)
    assert.equal(g.p.stock[quartz],4)
    assert.equal(g.p.flawless[quartz],3)
    assert.equal(g.p.light.pending.length,0)
  }
})

test('each contract retains its own balance across deploys. Unknown guest gets quartz',()=>{
  const {p,finish,state,landings}=fixture()
  p.stock[light]=4;p.flawless[light]=3
  assert.equal(bindHall(p,other),true)
  assert.equal(p.stock[light],0)
  p.stock[light]=6;p.flawless[light]=1
  assert.equal(bindHall(p,hall),true)
  assert.equal(p.stock[light],4)
  assert.deepEqual(p.light.stashes,[{hall:other,ore:6,flawless:1}])
  state.address=undefined;finish()
  assert.equal(p.stock[light],4)
  assert.equal(p.stock[quartz],4)
  assert.equal(landings[0].rare,0)
  assert.ok(validProfile(p))
})

test('stage, attract and assisted play never report discovery, supply or dive data',()=>{
  for(const mode of ['stage','assist','attract','eligible'] as const){
    const {g,p,net,finish,counts,landings}=fixture()
    if(mode!=='eligible')g[mode]=true
    p.picks=[{dna:{alloy:[16,0,0,0],form:0,grade:2,version:1,seed:3},reroll:1}]
    p.equipped=0
    discover(g,net);finish()
    assert.equal(counts().discoveries,Number(mode==='eligible'))
    assert.equal(landings.length,Number(mode==='eligible'))
    assert.equal(p.light.pending.length,Number(mode==='eligible'))
  }
})
