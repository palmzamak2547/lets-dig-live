import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir,writeFile } from 'node:fs/promises'
import type { Profile } from '../src/core/profile.ts'
import type { ListenOptions } from '../server/app.ts'
import type { Phase } from '../src/core/game.ts'

/** A real, single-player production origin with no paid routes and no chain.
 * Supply the in-process Anvil fixture explicitly to exercise receipts.
 * Capture failures before closing both ends, even for an interrupted run. */
export async function player(name:string,opts:{width?:number;height?:number;scale?:number;touch?:boolean;stage?:boolean;chain?:ListenOptions['chain']}={}){
  process.env.LETSDIG_OFFLINE='1'
  const dir='work/verification/'+name
  await mkdir(dir,{recursive:true})
  const {startServer}=await import('../server/app.ts')
  const app=await startServer({port:0,stage:opts.stage??true,chain:opts.chain})
  const browser=await chromium.launch({channel:'chrome'}).catch(async e=>{await app.close();throw e})
  const page=await browser.newPage({viewport:{width:opts.width??1920,height:opts.height??1080},hasTouch:opts.touch,isMobile:opts.touch,deviceScaleFactor:opts.scale})
  const issues:string[]=[],trace:object[]=[]
  page.on('pageerror',e=>issues.push(e.message.slice(0,125)))
  page.on('console',m=>{if(['warning','error','assert'].includes(m.type()))issues.push(m.type()+' '+m.text().slice(0,125))})
  page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+new URL(r.url()).pathname)})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.protocol.startsWith('http')&&u.origin!==app.origin || /^\/api\/(agent|audio\/(birth|echo))/.test(u.pathname) || !opts.chain && /^\/api\/chain\/(record|etch)/.test(u.pathname)){
      issues.push('Unexpected '+u.pathname)
      return route.abort()
    }
    return route.continue()
  })
  page.setDefaultTimeout(15000)
  const state=()=>page.evaluate(()=>window.__dig.view())
  const wait=(n:number)=>page.waitForTimeout(n)
  const key=async(k:string,dt=0)=>{await page.keyboard.press(k);if(dt)await wait(dt)}
  const phase=(id:Phase)=>page.waitForFunction(id=>window.__dig.view().phase===id,id)
  const button=(id:string)=>page.locator('[data-do="'+id+'"]:visible').first()
  const click=async(id:string)=>{
    if(opts.touch&&(id==='radio'||id==='photo')&&!await button(id).isVisible())await button('settings').tap()
    return opts.touch?button(id).tap():button(id).click()
  }
  const open=async(lang='th',p?:Profile)=>{
    if(p)await page.addInitScript(({data,key})=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,data)
    },{data:JSON.stringify(p),key:opts.stage===false?'letsdig.story.v1':'letsdig.stage.v1'})
    await page.goto(app.origin+'/?qa=1&lang='+lang)
    await page.locator('.cold-prompt').waitFor()
  }
  const capture=async(id:string,delay=0)=>{
    if(delay)await wait(delay)
    const s=await state(),pixel=await page.evaluate(()=>window.__dig.pixels())
    assert.ok(pixel[0]>4,id+' blank')
    const off=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('#hud button,.panel,.air-meter,.depth-badge,.bossbar,.haul,.birth-title')).filter(el=>{
      const r=el.getBoundingClientRect()
      return r.width>0&&(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)
    }).map(e=>e.dataset.do||e.className))
    trace.push({id,phase:s.phase,y:s.y,air:s.air,pixel,off,viewport:page.viewportSize()})
    await page.screenshot({path:dir+'/'+id+'.jpg',quality:94,scale:'css'})
    return off
  }
  const startAudio=()=>page.evaluate(()=>window.__dig.capture())
  const stopAudio=async(id='mix')=>{
    const mix=await page.evaluate(()=>window.__dig.stop())
    await writeFile(dir+'/'+id+'.webm',Buffer.from(mix,'base64'))
  }
  const close=async(success:boolean)=>{
    if(!success)await page.screenshot({path:dir+'/failure.jpg',scale:'css'}).catch(()=>{})
    await writeFile(dir+'/report.json',JSON.stringify({issues,trace},null,2))
    await browser.close()
    await app.close()
    if(success)assert.deepEqual(issues,[])
  }
  return {dir,page,state,wait,key,button,click,phase,capture,startAudio,stopAudio,open,close}
}
