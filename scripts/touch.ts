import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { player } from './player.ts'
import { ceiling } from '../src/ui/device.ts'
import { checkpoints } from './descent.ts'
import { BEAT, slots } from '../src/core/beat.ts'
import { sum } from '../src/core/dna.ts'

// Chrome touch emulation. All play and stage navigation goes through visible
// controls. The temporary Hall is used only to inspect QR and transfer layouts.
process.env.LETSDIG_OFFLINE='1'
const small=process.argv.includes('--small'),land=process.argv.includes('--landscape')
const quick=process.argv.includes('--layout')
const short=small?360:390,long=small?640:844
const size=(wide=land)=>({width:wide?long:short,height:wide?short:long})
const name='touch-'+(quick?'':'story-')+(small?'small-':'')+(land?'land':'port')
const chain=quick?undefined:await (await import('../tests/chain/harness.ts')).localTestChain()
const p=await player(name,{...size(),scale:2,touch:true,stage:quick,chain:chain?.chainApi}).catch(async e=>{await chain?.close();throw e})
const {page,state,click,phase,capture,button,wait}=p
const trace:object[]=[],bad:string[]=[]
const shot=async(id:string,delay=0)=>{
  const outside=await capture(id,delay)
  const metrics=await page.evaluate(()=>{
    const clipped:string[]=[],occluded:string[]=[],tiny:string[]=[],scroll:string[]=[]
    // A nested scrolling leaf ends above the fixed foot rail. Exercise each
    // control at the centre of its own scrollport as well as the initial view.
    const leaf=document.querySelector<HTMLElement>('.cabinet-scroll')
    if(leaf){
      const y=leaf.scrollTop
      for(const el of leaf.querySelectorAll<HTMLElement>('button:enabled,select:enabled,input:enabled')){
        el.scrollIntoView({block:'center',behavior:'instant'})
        const r=el.getBoundingClientRect(),box=leaf.getBoundingClientRect()
        if(r.top<box.top-1||r.bottom>box.bottom+1||!el.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)))
          occluded.push('scroll to '+(el.dataset.do||el.dataset.var))
      }
      leaf.scrollTop=y
    }
    for(const e of document.querySelectorAll<HTMLElement>('#hud .panel,.forge-body,#hud button,#speech,#announcement,.thumbpad,.rhythm,.lesson,.air-meter,.echoLink,.bossbar,.urgent,.depth-badge,.vault,.birth-title,.haul,.camp-label,.mast,#radio,#wallet-dialog[open]')){
      const rect=e.getBoundingClientRect(),panel=e.parentElement?.closest<HTMLElement>('.panel,.hall-grid>section,.forge-body,.cabinet-scroll')
      if(!rect.width||getComputedStyle(e).visibility!=='visible')continue
      const label=e.dataset.do||e.id||e.className
      const x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2
      if(e.matches('.panel,.forge-body')&&e.scrollHeight>e.clientHeight+2)scroll.push(label+'+'+(e.scrollHeight-e.clientHeight))
      if(rect.left<-1||rect.right>innerWidth+1||(!panel&&(rect.top<-1||rect.bottom>innerHeight+1))||e.scrollWidth>e.clientWidth+3&&e.tagName==='BUTTON')clipped.push(label)
      if(!e.matches('button:enabled'))continue
      if(Math.min(rect.width,rect.height)<29)tiny.push(label)
      if(panel){
        const pr=panel.getBoundingClientRect()
        if(y<pr.top||y>pr.bottom)continue
      }
      if(document.querySelector('dialog[open]')||document.querySelector('#radio:not([hidden])')||document.querySelector('#hud.pause')&&!e.closest('.settings'))continue
      if(!e.contains(document.elementFromPoint(x,y)))occluded.push(label)
    }
    return {clipped,occluded,tiny,scroll}
  })
  trace.push({id,outside,...metrics})
  if(metrics.clipped.length||metrics.occluded.length||metrics.tiny.length)bad.push(id+' '+JSON.stringify(metrics))
}
const pressIn=async()=>{
  await page.locator('.cold-prompt').waitFor()
  const start=await state()
  assert.equal(start.world.light,true)
  assert.equal(start.world.quality,'low')
  // This device uses a two-times display. Check both dimensions against
  // the rotation-safe Low budget and the separate low-power cap.
  const {width,height}=page.viewportSize()!
  const scale=Math.min(2,(ceiling(start.display)===0?1280:1600)/Math.max(width,height))
  assert.deepEqual([start.world.width,start.world.height],[Math.round(width*scale),Math.round(height*scale)])
  assert.equal(await page.locator('html').getAttribute('data-input'),'touch')
  for(let i=0;i<4;i++){await click('strike');await wait(248)}
  await phase('camp')
}
const jump=async(id:string)=>{
  await click('settings')
  await click('tab-stage')
  await click('go-'+id)
}
const move=async(i:number)=>{
  const r=await page.locator('.thumbpad>i').nth(i).boundingBox()
  assert.ok(r)
  await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
}
const fire=async()=>{
  await click('fire')
  await phase('fire')
  if(await page.locator('#hud[data-score="3"]').isVisible())await shot('09-preview',580)
  await confirmForge(page,()=>click('strike'))
  const {heat}=await state()
  const r=await button('strike').boundingBox()
  assert.ok(r)
  await shot('10-fire')
  for(const n of slots(heat)){
    await page.waitForFunction(t=>window.__dig.view().time>=t-.053,heat.start+n*BEAT)
    await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
  }
  await phase('birth')
  assert.ok((await state()).grade>=3)
  await shot('11-first-word',873)
  await shot('12-pick',3103)
  assert.ok(await page.locator('#panel .dock .camp-return').isVisible())
}
let ok=false
try{
  await p.open(land?'en':'th')
  await page.screenshot({path:p.dir+'/01-cold.jpg',quality:94,scale:'css'})
  assert.match(await page.locator('.cold-prompt').innerText(),/Tap to strike|แตะเพื่อตีทั่ง/)
  await pressIn()
  await shot('02-title',1350)
  await click('dive')
  await phase('mine')
  await shot('03-meet',1490)
  assert.equal(await page.locator('#breath-left').innerText(),await page.locator('#air-percent').innerText())
  assert.ok(await page.locator('#beat-help').isVisible())
  assert.ok(await page.locator('#rhythm').evaluate(el=>{
    const r=el.getBoundingClientRect()
    const target=document.querySelector('#aim')!.getBoundingClientRect()
    const speech=document.querySelector('#speech')!.getBoundingClientRect()
    return r.y<innerHeight*.7 && r.bottom<innerHeight*.8 && r.top>=target.bottom &&
      (!speech.height||r.bottom<=speech.top)
  }))
  assert.ok(await button('ping').isEnabled())
  await shot('04-ping-ready',608)
  await move(3)
  assert.ok((await state()).y>0)
  await wait(530)
  // Keep a real finger on the D-pad, slide off and release, then confirm
  // that a second finger can ping while the first is down.
  const session=await page.context().newCDPSession(page)
  const rect=await page.locator('.thumbpad').boundingBox()
  assert.ok(rect)
  const cur={x:rect.x+rect.width*.5,y:rect.y+rect.height*.844,id:1}
  await button('ping').waitFor()
  await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('[data-do=ping]')!.disabled)
  const ping=await button('ping').boundingBox()
  assert.ok(ping)
  const cap=page.locator('.thumbpad>.spindle')
  const center={...cur,y:rect.y+rect.height*.5}
  const beforeDrag=await state()
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]})
  await wait(120)
  assert.equal((await state()).lastStrike,beforeDrag.lastStrike,'Touching the center must not dig before choosing a direction')
  await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[cur]})
  await page.locator('.thumbpad[data-direction=ArrowDown]').waitFor()
  const underFinger=await cap.boundingBox()
  assert.ok(underFinger && Math.hypot(underFinger.x+underFinger.width/2-cur.x,underFinger.y+underFinger.height/2-cur.y)<4)
  await wait(379)
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[cur,{x:ping.x+ping.width/2,y:ping.y+ping.height/2,id:2}]})
  await wait(145)
  assert.ok(await button('ping').isDisabled())
  assert.equal(await button('ping').locator('.ping-count').innerText(),'0')
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[cur]})
  await wait(437)
  await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cur.x,y:rect.y+rect.height*.5,id:1}]})
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.equal(await page.locator('.thumbpad').getAttribute('data-direction'),null)
  await wait(230)
  const reset=await cap.boundingBox()
  assert.ok(reset&&Math.hypot(reset.x+reset.width/2-center.x,reset.y+reset.height/2-center.y)<1)
  if(quick){
    await wait(363)
    const target=await button('strike').boundingBox()
    assert.ok(target)
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x+target.width/2,y:target.y+target.height/2,id:4}]})
    await wait(104)
    const start=await state()
    assert.ok(start.time-start.lastStrike<.3)
    await wait(312)
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await wait(104)
    assert.equal((await state()).lastStrike,start.lastStrike,'release must not trigger a second strike')
  }
  await session.detach()
  for(let i=0;i<5&&sum((await state()).bag)<5;i++){await wait(384);await move(3)}
  await shot('05-haul',134)
  assert.ok(sum((await state()).bag)>=3)
  await click('climb')
  await phase('camp')
  assert.equal((await state()).history[0].assisted,quick)
  await shot('06-bank',881)
  await click('shop')
  await phase('shop')
  await shot('07-shop',768)
  await click('sell')
  await click('forge')
  await phase('forge')
  await shot('08-recipe',630)
  assert.ok(await page.locator('#panel .forge-panel .camp-return').isVisible())
  assert.ok(await page.locator('#panel .ore-forecast').first().isVisible())
  if(land&&quick){
    const list=page.locator('.forge-body')
    const body=await list.boundingBox()
    assert.ok(body)
    if(await list.evaluate(n=>n.scrollHeight>n.clientHeight+4)){
      const swipe=await page.context().newCDPSession(page)
      const x=body.x+body.width*.52
      for(let i=0;i<=7;i++){
        await swipe.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
          touchPoints:[{x,y:body.y+body.height*(.84-i*.096),id:1}]})
        await wait(21)
      }
      await swipe.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await swipe.detach()
      await wait(251)
      assert.ok(await list.evaluate(n=>n.scrollTop>0),'swipe recipe')
      await shot('08-swipe')
    }
  }
  await click('form-2')
  await click('audition')
  assert.equal((await state()).form,2)
  await shot('09-alloy',371)
  await fire()
  if(chain){
    await click('etch')
    await page.waitForFunction(()=>window.__dig.view().job?.status==='confirmed')
    await page.locator('.qr img').waitFor()
    await shot('13-local-etch')
    assert.ok(await button('wallet').evaluate(e=>{
      const r=e.getBoundingClientRect(),p=e.closest('.panel')!.getBoundingClientRect()
      return r.top>=p.top&&r.bottom<=p.bottom
    }),'wallet visible without scrolling past the receipt')
    await click('wallet')
    await shot('14-wallet')
    const dialog=await page.locator('#wallet-dialog').boundingBox()
    assert.ok(dialog&&dialog.x>=0&&dialog.x+dialog.width<=size().width+.5)
    assert.ok(await page.locator('[data-wallet=review]').isDisabled())
    await page.locator('[data-wallet=cancel]').tap()
  }
  await click('hall')
  await phase('hall')
  await shot('15-hall',378)
  await click('archive')
  await shot('16-firsts',386)
  await click('back')
  await phase('birth')
  await click('back')
  await phase('camp')
  await click('radio')
  await shot('17-radio',248)
  await page.locator('#radio [data-close]').tap()
  await click('language')
  await click('settings')
  await shot('18-settings')
  await click('resume')
  if(quick){
    await jump('5')
    await shot('19-low',688)
    await jump('9')
    await shot('20-boss',992)
    assert.ok(await page.locator('#bossbar').evaluate(bar=>{
      const b=bar.getBoundingClientRect()
      const tip=document.querySelector('#announcement')!.getBoundingClientRect()
      return b.height>0 && (!tip.height || b.bottom<=tip.top || b.right<=tip.left || tip.right<=b.left || tip.bottom<=b.top)
    }),'A boss hint must leave the hit counter visible')
    assert.ok(await page.locator('#rhythm').evaluate(rail=>{
      const speech=document.querySelector('#speech')!.getBoundingClientRect()
      return !speech.height || rail.getBoundingClientRect().bottom<=speech.top
    }),'Boss dialogue must leave the beat hint visible')
    await jump('−')
    await shot('21-vista',3151)
    await click('climb')
    await phase('camp')
  }
  const {out}=checkpoints(2,.68,1),earned=out[out.findIndex(p=>p.seals===3)-1]
  await page.evaluate(({key,data})=>localStorage.setItem(key,data),{key:quick?'letsdig.stage.v1':'letsdig.story.v1',data:JSON.stringify(earned)})
  await page.reload()
  await pressIn()
  await shot('22-inventory',459)
  await click('stones')
  await phase('geode')
  await click('shake')
  await shot('23-geodes',380)
  await click('back')
  await click('shop')
  await click('zone-2')
  await shot('24-upgrades',495)
  await click('forge')
  await click('zone-2')
  await shot('25-deep',601)
  await page.setViewportSize(size(!land))
  await shot('26-rotate',617)
  await click('back')
  await phase('camp')
  await click('dive')
  await phase('mine')
  await shot('27-rotate',551)
  console.log('Chrome touch',short,long,land?'landscape':'portrait',trace.length,'frames. Layout flags',bad.length)
  if(bad.length)console.log(bad.slice(0,6).join('\n'))
  assert.deepEqual(bad,[])
  ok=true
}finally{
  await writeFile(p.dir+'/layout.json',JSON.stringify(trace,null,2))
  try{await p.close(ok)}finally{await chain?.close()}
}
