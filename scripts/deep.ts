import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { BEAT } from '../src/core/beat.ts'
import { SEALS } from '../src/core/mine.ts'
import { unpackDNA } from '../src/chain/codec.ts'
import { validProfile } from '../src/core/profile.ts'
import { checkpoints } from './descent.ts'
import { digKey } from './prod/deep.ts'

/** The pure game earns these profiles. Chrome then drives the same production
 * controls as a returning player. No injected inventory, UI events or receipts. */
const dir='work/verification/deep'+(process.argv.includes('--en')?'-en':'-th')
await mkdir(dir,{recursive:true})
const lang=process.argv.includes('--en')?'en':'th'
const mute=process.argv.includes('--mute'),record=process.argv.includes('--capture')
const {out,result}=checkpoints(2,.68,1)
assert.ok(result.success && out.every(validProfile))
process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({port:0,stage:true})
const browser=await chromium.launch({channel:'chrome'}).catch(async e=>{await app.close();throw e})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const issues:string[]=[],trace:object[]=[]
page.on('pageerror',e=>issues.push(e.message.slice(0,125)))
page.on('console',m=>{if(['warning','error','assert'].includes(m.type()))issues.push(m.type()+' '+m.text().slice(0,125))})
page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+new URL(r.url()).pathname)})
await page.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.protocol.startsWith('http')&&u.origin!==app.origin || /^\/api\/(agent|audio\/(birth|echo)|chain\/(record|etch))/.test(u.pathname)){
    issues.push('Unexpected '+u.pathname)
    return route.abort()
  }
  return route.continue()
})
page.setDefaultTimeout(15000)
const key=async(k:string,dt=0)=>{await page.keyboard.press(k);if(dt)await page.waitForTimeout(dt)}
const click=async(k:string)=>page.locator('[data-do="'+k+'"]:visible').first().click()
const phase=(id:string)=>page.waitForFunction(id=>window.__dig.view().phase===id,id)
const state=()=>page.evaluate(()=>window.__dig.view())
const shot=async(id:string,dt=0)=>{
  if(dt)await page.waitForTimeout(dt)
  const v=await state(),pixel=await page.evaluate(()=>window.__dig.pixels())
  assert.ok(pixel[0]>5,id+' blank render')
  const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('#hud button,.panel,.air-meter,.depth-badge,.bossbar,.haul,.birth-title')).filter(el=>{
    const r=el.getBoundingClientRect()
    return r.width>0&&(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)
  }).map(n=>n.className+' '+n.dataset.do))
  if(clipped.length)issues.push(id+' clipped '+clipped.join(','))
  trace.push({id,phase:v.phase,y:v.y,age:+v.age.toFixed(2),zone:v.zone,seals:v.seals,air:Math.floor(v.air),pixels:pixel})
  if(record)await page.screenshot({path:dir+'/'+id+'.jpg',quality:92})
}
const beat=async()=>{
  await page.waitForFunction(b=>{
    const v=window.__dig.view(),n=(v.time+.017)/b
    return v.phase!=='mine'||Math.abs(n-Math.round(n))<.075
  },BEAT)
  const v=await state()
  if(v.phase==='mine')await key(digKey(v.bend),298)
}
try{
  await page.goto(app.origin+'/?qa=1&lang='+lang)
  await page.locator('.cold-prompt').waitFor()
  if(mute)await key('m')
  for(const zone of [1,2]){
    const index=out.findIndex(p=>p.seals===zone+1)-1
    assert.ok(index>=0)
    await page.evaluate(value=>localStorage.setItem('letsdig.stage.v1',value),JSON.stringify(out[index]))
    await page.reload()
    await page.locator('.cold-prompt').waitFor()
    await key('1')
    await phase('camp')
    const start=await state()
    assert.equal(start.seals,zone)
    assert.equal(start.history.length,out[index].history.length)
    assert.ok(start.audio.expected>0)
    assert.equal(start.audio.loaded,start.audio.expected)
    assert.deepEqual(start.audio.issues,[])
    console.log('Entering zone',zone,'after',out[index].dives,'earned dives. Tank',start.cap,'power',start.power)
    if(zone===2){
      await page.setViewportSize({width:1280,height:720})
      await key('t')
      await phase('shop')
      await click('zone-2')
      await shot('10-counter',640)
      await click('forge')
      await phase('forge')
      for(const i of [2,0,1]){
        await click('zone-'+i)
        await click('form-'+i)
        await shot('11-forge-'+i,436)
      }
      await key('Escape',64)
      await page.setViewportSize({width:1920,height:1080})
    }
    if(record&&!mute)await page.evaluate(()=>window.__dig.capture())
    await key('Space')
    await phase('mine')
    let spotted=false,marked=false,hit=false
    const end=SEALS[zone]-1,entry=SEALS[zone-1]
    for(let i=0;i<240;i++){
      const v=await state()
      if(v.phase!=='mine')break
      if(v.mob&&v.mob.stun<=v.time && await page.locator('[data-do=ping]').isEnabled())await key('q')
      if(v.y>=entry&&!spotted){
        spotted=true
        await shot(zone===1?'01-brass':'12-hush',316)
      }
      if(v.y>=entry+26&&!marked){
        marked=true
        await shot(zone===1?'02-waterfall':'13-wedges')
      }
      if(v.y>=end){
        if(!hit){await shot(zone===1?'03-foundry':'14-iris',518);hit=true}
        if(v.boss===4)await shot(zone===1?'04-core':'15-core')
        await beat()
      }else if(v.y<entry||v.y<end-15){
        await key(digKey(v.bend),113)
      }else await beat()
      if(v.air<=1)throw Error('Air failure at '+v.y)
    }
    const revealed=await state()
    console.log('Zone exit',zone,revealed.phase,revealed.y,revealed.boss,'spare',Math.round(revealed.air-revealed.reserve))
    assert.equal(revealed.phase,'vista')
    assert.ok(!!spotted&&!!marked&&!!hit)
    assert.equal(revealed.seals,zone+1)
    assert.equal(revealed.boss,zone===1?8:10)
    await shot(zone===1?'05-black':'16-final',1509)
    await shot(zone===1?'06-bell':'17-colour',3197)
    await key('Space')
    await phase('camp')
    const done=await state()
    assert.equal(done.history[0].assisted,true)
    assert.equal(done.history[0].floor,zone===1?20:36)
    if(record&&!mute){
      const mix=await page.evaluate(()=>window.__dig.stop())
      await writeFile(dir+'/mix-'+zone+'.webm',Buffer.from(mix,'base64'))
    }
  }
  await shot('18-camp',860)
  await key('f',422)
  await click('form-2')
  await key('g')
  await phase('birth')
  await shot('19-hammer',1018)
  assert.equal(unpackDNA((await state()).dna).form,2)
  assert.deepEqual(issues,[])
  console.log('Deep dives, three equip previews, inventory tabs, final chord and output bounds passed.')
}catch(e){
  await page.screenshot({path:dir+'/failure.jpg'})
  const v=await state().catch(()=>null)
  console.log('Failure',v?.phase,v?.y,v?.air,issues.slice(0,4))
  throw e
}finally{
  await writeFile(dir+'/report.json',JSON.stringify({trace,issues},null,2))
  await browser.close()
  await app.close()
}
