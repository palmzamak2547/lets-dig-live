import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'

process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({port:0})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']}).catch(async e=>{await app.close();throw e})
try{
 const errors:string[]=[]
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'th-TH'})
 p.setDefaultTimeout(24000)
 p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,100)))
 p.on('console',m=>{if(['warning','error','assert'].includes(m.type()))errors.push(m.text().slice(0,125))})
 let release!:()=>void
 const latch=new Promise<void>(resolve=>{release=resolve})
 await p.route(/\/models\//,async route=>{await latch;await route.continue().catch(()=>undefined)})
 await p.goto(app.origin+'/?qa=1',{waitUntil:'domcontentloaded'})
 const early=p.locator('#first-tap')
 try {
   await early.waitFor({timeout:2500})
   await p.touchscreen.tap(187,442)
   await p.waitForTimeout(180)
   await p.touchscreen.tap(182,458)
   assert.equal(await early.getAttribute('data-hits'),'2')
   assert.equal(await p.locator('#hud').evaluate(e=>(e as HTMLElement).inert || !e.querySelector('.cold-prompt')),true)
   console.log('Gesture accepted while rig still unavailable',await p.evaluate(()=>performance.getEntriesByName('first-playable')[0]?.startTime))
 } finally {release()}
 await p.waitForFunction(()=>Boolean(window.__dig))
 assert.equal((await p.evaluate(()=>window.__dig.view())).strikes,2)
 assert.equal(await p.locator('#first-tap').count(),0)
 await p.waitForTimeout(180)
 await p.touchscreen.tap(190,366)
 await p.waitForTimeout(180)
 await p.touchscreen.tap(190,380)
 assert.equal((await p.evaluate(()=>window.__dig.view())).phase,'camp')
 assert.deepEqual(errors,[])
 console.log('Two taps during load plus two taps after load reach camp exactly once')
 await p.close()
 const minimal=await browser.newPage({locale:'en-GB',viewport:{width:360,height:640}})
 await minimal.addInitScript("const create=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:create.call(this,t,...a)}")
 await minimal.goto(app.origin+'/?lang=en',{waitUntil:'domcontentloaded'})
 const movie=minimal.locator('.emergency video')
 await movie.waitFor({timeout:10000})
 await movie.evaluate(async v=>{const el=v as HTMLVideoElement;el.muted=true;await el.play()})
 await minimal.waitForFunction(()=>(document.querySelector('video')?.currentTime??0)>.25)
 assert.match(await minimal.locator('.emergency').innerText(),/WebGL/)
 console.log('WebGL2 unavailable, recorded lap actually plays')
}finally{await browser.close();await app.close()}
