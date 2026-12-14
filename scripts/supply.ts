import assert from 'node:assert/strict'
import { player } from './player.ts'
import { checkpoints } from './descent.ts'
import { digKey } from './prod/deep.ts'
import { LAST_LIGHT as light } from '../src/core/supply.ts'
import { BOTTOM } from '../src/core/mine.ts'
import { DAILY_CAP } from '../src/chain/index.ts'
import { BEAT } from '../src/core/beat.ts'

// A returning Story miner earned every item in the pure simulation. Chrome
// makes the last dive with real controls. Only the local test Hall can sign.
process.env.LETSDIG_OFFLINE='1'
const {out,result}=checkpoints(2,.68,1)
const earned=out[out.findIndex(p=>p.seals===3)-1]
assert.ok(result.success&&earned.seals===2)
const {localTestChain}=await import('../tests/chain/harness.ts')
const chain=await localTestChain()
const p=await player('supply',{stage:false,chain:chain.chainApi}).catch(async e=>{await chain.close();throw e})
const {open,key,phase,page,capture,click,state,button}=p
const tapIn=async()=>{
  for(let i=0;i<4;i++)await key('Space',395)
  await phase('camp')
}
const beat=async()=>{
  await page.waitForFunction(b=>{
    const v=window.__dig.view(),n=(v.time+.017)/b
    return v.phase!=='mine'||Math.abs(n-Math.round(n))<.075
  },BEAT)
  const v=await state()
  if(v.phase==='mine')await key(digKey(v.bend),298)
}
const shot=async(name:string,delay=0)=>{
  assert.deepEqual(await capture(name,delay),[],name+' clipping')
  assert.ok(await page.evaluate(()=>{
    const vault=document.querySelector('.vault')?.getBoundingClientRect()
    const chapter=document.querySelector('.camp-label .chapter')?.getBoundingClientRect()
    return !vault||!chapter||vault.right<chapter.left||vault.top>=chapter.bottom
  }),name+' overlaps the camp title')
}
let ok=false
try{
  await open('en',earned)
  await page.waitForFunction(()=>window.__dig.view().network.status==='online')
  await tapIn()
  const first=await state()
  assert.equal(first.stock[light],0)
  assert.ok(first.light.hall)
  assert.equal(first.network.hall?.supply?.remaining,DAILY_CAP)
  await key('Space')
  await phase('mine')
  for(let i=0;i<290;i++){
    const v=await state()
    if(v.phase!=='mine')break
    if(v.mob&&v.mob.stun<=v.time && await button('ping').isEnabled())await key('q')
    if(v.y>=BOTTOM-16)await beat()
    else await key(digKey(v.bend),113)
  }
  const end=await state()
  assert.equal(end.phase,'vista')
  assert.equal(end.seals,3)
  const ask=end.bag[light],gems=end.gems[light]
  assert.ok(ask>=3&&gems>=1)
  chain.setOffline(true)
  await key('Space')
  await phase('camp')
  await page.waitForFunction(()=>window.__dig.view().network.status==='offline')
  const queued=await state()
  assert.equal(queued.history[0].assisted,false)
  assert.equal(queued.history[0].lost,false)
  assert.equal(queued.history[0].floor,36)
  assert.equal(queued.light.pending.length,1)
  assert.equal(queued.light.pending[0].rare,ask)
  assert.equal(queued.stock[light],0)
  assert.equal((await chain.hall.read(0)).hall?.totalMarkers,0)
  await shot('01-held',772)
  console.log('F36 offline landing held',ask,'Last Light, including',gems,'flawless.')
  await page.reload()
  await page.locator('.cold-prompt').waitFor()
  await page.waitForFunction(()=>window.__dig.view().network.status==='offline')
  await tapIn()
  assert.deepEqual((await state()).light.pending,queued.light.pending)
  assert.equal((await state()).stock[light],0)
  await key('h')
  await phase('hall')
  await click('archive')
  await shot('02-local-cache',362)
  chain.setOffline(false)
  await click('refresh')
  await page.waitForFunction(()=>window.__dig.view().network.pending===0&&window.__dig.view().light.pending.length===0)
  await page.locator('.marker.safe').waitFor()
  const paid=await state()
  assert.equal(paid.stock[light],ask);assert.equal(paid.flawless[light],gems)
  assert.equal(paid.network.hall?.supply?.remaining,DAILY_CAP-ask)
  assert.equal(paid.network.hall?.markers[0].granted,ask)
  assert.equal(paid.landmarkCount,1)
  assert.equal(paid.network.lastDive?.floor,36)
  await shot('03-local-reserve',333)
  await key('Escape')
  await phase('camp')
  await shot('04-granted',431)
  await page.reload()
  await page.locator('.cold-prompt').waitFor()
  await page.waitForFunction(()=>window.__dig.view().network.status==='online')
  await tapIn()
  assert.equal((await state()).stock[light],ask)
  assert.equal((await chain.hall.read(0)).hall?.totalMarkers,1)
  // Reach the old flag again and exhaust the tank underground. Boarding
  // the lift with any air left would protect the bag and the marker.
  await key('Space')
  await phase('mine')
  const deadline=performance.now()+40000
  for(;;){
    const v=await state()
    assert.equal(v.phase,'mine')
    assert.ok(performance.now()<deadline,'Failed to reach the old flag')
    if(v.y>=213)break
    if(v.mob&&v.mob.stun<=v.time&&await button('ping').isEnabled())await key('q')
    await key(digKey(v.bend),113)
  }
  await shot('05-pennant',536)
  await page.waitForFunction(()=>window.__dig.view().phase==='collapse',undefined,{timeout:100000})
  assert.equal((await state()).air,0)
  await phase('camp')
  await key('h')
  await phase('hall')
  if(await page.locator('[data-do="archive"][aria-pressed="false"]').count())await click('archive')
  await page.locator('.marker.lost').waitFor()
  await shot('06-local-loss',290)
  const final=(await chain.hall.read(0)).hall!
  assert.equal(final.totalMarkers,2)
  assert.equal(final.totalDives,1)
  assert.equal(final.markers.filter(m=>m.lost).length,1)
  assert.equal(final.supply?.remaining,DAILY_CAP-ask)
  assert.equal((await state()).stock[light],ask)
  console.log('One grant after two reloads,',final.supply?.remaining,'remaining, one safe and one lost marker, one best on isolated Anvil.')
  if(process.argv.includes('--pages')){
    await key('Escape')
    for(let i=0;i<7;i++){
      await key('Space')
      await phase('mine')
      await key('s',375)
      await key('r')
      await phase('camp')
      await page.waitForFunction(n=>window.__dig.view().network.hall?.totalMarkers===n,i+3)
    }
    await page.setViewportSize({width:1280,height:720})
    await key('h')
    await phase('hall')
    await click('archive')
    await page.locator('.marker').first().waitFor()
    assert.equal(await page.locator('.marker').count(),8)
    await shot('07-first-page',300)
    await click('page-up')
    await page.waitForFunction(()=>window.__dig.view().network.hall?.page===1)
    assert.equal((await state()).landmarkCount,1)
    assert.equal(await page.locator('.marker.safe').count(),1)
    await shot('08-last-page',423)
    await click('page-down')
    await page.waitForFunction(()=>window.__dig.view().network.hall?.page===0)
    assert.equal((await state()).landmarkCount,8)
    console.log('Nine actual landings paged in both directions at 1280 × 720.')
  }
  ok=true
}finally{
  try{await p.close(ok)}finally{await chain.close()}
}
