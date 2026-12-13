import assert from 'node:assert/strict'
import { nameOf, ORES } from '../src/core/dna.ts'
import { DigGame } from '../src/core/game.ts'
import { fresh } from '../src/core/profile.ts'
import { guestFor } from '../src/chain/guest.ts'
import { packDNA } from '../src/chain/codec.ts'
import { memoryStore } from '../tests/chain/support.ts'
import { localTestChain } from '../tests/chain/harness.ts'
import { player } from './player.ts'

/** These minted specimens exist only on the disposable validation chain. */
process.env.LETSDIG_OFFLINE='1'
const local=await localTestChain()
const p=await player('gallery',{chain:local.chainApi}).catch(async e=>{await local.close();throw e})
const {page,open,key,state,phase,click,button,wait,capture}=p
const guest=guestFor(memoryStore())
const stand=page.locator('.listening-stand')
const title=stand.locator('h2')
const selected=()=>page.locator('.hall-row.current button').getAttribute('data-do')
let ok=false
async function mint(i:number){
  const g=new DigGame(fresh(380+i),true)
  g.jump(7)
  g.form=i%3
  g.mix=ORES.map((_,o)=>i===2?Number(o<8):Number(o===i%12)+Number(o===(i+3)%12)+Number(o===(i+4)%12))
  const dna=g.dna(1+i%5)
  const request=await guest.sign({kind:'etch',dna:packDNA(dna),reroll:i},local.hall.contract)
  const job=await local.hall.relay(request)
  assert.equal(job.status,'confirmed')
  return {name:nameOf(dna,i),dna}
}
async function shot(id:string,delay=350) {
  const outside=await capture(id,delay)
  // A long Hall on a short screen scrolls within the two lists. Verify
  // reachability inside that region rather than dropping off-screen controls.
  for(const action of outside){
    assert.match(action,/^play-\d+$/)
    const row=button(action)
    assert.ok(await row.evaluate(el=>{
      const list=el.closest('section')
      if(!list||getComputedStyle(list).overflowY!=='auto'||list.scrollHeight<=list.clientHeight)return false
      const saved=list.scrollTop
      el.scrollIntoView({block:'center',behavior:'instant'})
      const r=el.getBoundingClientRect(), box=list.getBoundingClientRect()
      const hittable=el.contains(document.elementFromPoint((r.left+r.right)*.5,(r.top+r.bottom)*.5))
      list.scrollTop=saved
      return hittable&&r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom
    }),action+' not reachable')
  }
  const spill=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>(
    '.hall,.hall-grid>section,.hall-tabs,.hall-foot,.hall-row,.rank,.receipt,.stand-title,.stand-player'
  )).filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className))
  assert.deepEqual(spill,[],id+' horizontal overflow')
  assert.deepEqual((await state()).audio.issues,[])
}
async function sync(count:number){
  await click('refresh')
  await page.waitForFunction(n=>window.__dig.view().network.hall?.totalPicks===n,count)
}
try{
  await open('th')
  await key('0',840)
  await key('=',990)
  await phase('birth')
  await key('n')
  const spec=await state()
  await key('h')
  await phase('hall')
  await page.waitForFunction(()=>window.__dig.view().network.status==='online')
  await shot('01-local',820)
  assert.equal(await stand.getAttribute('data-source'),'device')
  assert.equal(await page.locator('.hall-row').count(),0)
  assert.equal(await title.innerText(),spec.name!.th)
  await p.startAudio()
  await key('q')
  await page.waitForSelector('.stand-notes .sounding')
  await shot('02-hear',0)
  await wait(2420)
  await mint(1)
  const active=await mint(2)
  await sync(2)
  await click('play-0')
  await shot('03-hammer')
  assert.equal(await title.innerText(),active.name.th)
  assert.equal(await stand.locator('.stand-notes span').count(),8)
  await mint(3)
  await sync(3)
  assert.equal(await title.innerText(),active.name.th)
  assert.equal(await selected(),'play-1')
  await key('l')
  assert.equal(await title.innerText(),active.name.en)
  await shot('04-refreshed')
  await p.stopAudio()
  for(let i=4;i<=9;i++)await mint(i)
  await sync(9)
  await key('l')
  await page.setViewportSize({width:1280,height:720})
  await click('play-7')
  await shot('05-page',520)
  assert.equal(await selected(),'play-7')
  const inside=await button('play-7').evaluate(el=>{
    const b=el.getBoundingClientRect(),r=el.closest('section')!.getBoundingClientRect()
    return b.top>=r.top&&b.bottom<=r.bottom+1
  })
  assert.ok(inside,'a selected last row should stay in view')
  await click('page-up')
  await page.waitForFunction(()=>window.__dig.view().network.hall?.page===1)
  await shot('06-next')
  assert.equal(await page.locator('.hall-row').count(),1)
  await click('page-down')
  await page.waitForFunction(()=>window.__dig.view().network.hall?.page===0)
  await click('play-1')
  await page.waitForSelector('.stand-notes .sounding')
  await click('archive')
  await shot('07-empty')
  assert.equal(await stand.count(),0)
  await click('picks')
  await wait(650)
  assert.equal(await page.locator('.sounding').count(),0)
  local.setOffline(true)
  await click('refresh')
  await page.waitForFunction(()=>window.__dig.view().network.hall?.cached===true)
  await shot('08-cached')
  assert.match(await stand.innerText(),/สำเนา/)
  await page.setViewportSize({width:390,height:844})
  await shot('09-portrait')
  assert.equal(await stand.count(),0)
  await click('play-0')
  await page.waitForFunction(()=>document.querySelector('#announcement')?.className==='pinging')
  await page.setViewportSize({width:844,height:390})
  await shot('10-landscape')
  await click('play-7')
  assert.equal(await selected(),'play-7')
  await shot('10b-scrolled')
  await page.setViewportSize({width:1920,height:1080})
  await shot('11-wide',830)
  assert.equal(await stand.count(),1)
  await key('Escape',172)
  await phase('birth')
  assert.equal((await state()).dna,spec.dna)
  const real=(await local.hall.read(0)).hall!
  assert.equal(real.totalPicks,9)
  assert.equal(real.totalFirsts+real.totalDives+real.totalMarkers,0)
  console.log('Hall passed. Empty ledger, local pick, 9 isolated mints, 3 forms, 8 ore replies, stable selection, paging, cache, phone and return.')
  ok=true
}finally{try{await p.close(ok)}finally{await local.close()}}
