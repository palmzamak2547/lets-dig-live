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
   await p.waitForTimeout(168)
   await p.evaluate(()=>{
     const boot=document.querySelector('#boot')!
     const handoff=new MutationObserver(()=>{
       if(boot.isConnected)return
       handoff.disconnect()
       document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:191,clientY:416}))
     })
     handoff.observe(document.body,{childList:true})
   })
   console.log('Gesture accepted while rig still unavailable',await p.evaluate(()=>performance.getEntriesByName('first-playable')[0]?.startTime))
 } finally {release()}
 await p.waitForFunction(()=>Boolean(window.__dig))
 assert.equal((await p.evaluate(()=>window.__dig.view())).strikes,3,'a new tap during the first scene frame counts after a 168 ms gap')
 assert.equal(await p.locator('#first-tap').count(),0)
 await p.waitForTimeout(180)
 await p.touchscreen.tap(190,380)
 assert.equal((await p.evaluate(()=>window.__dig.view())).phase,'camp')
 assert.deepEqual(errors,[])
 console.log('Two taps during load plus one on the handoff frame and one after load reach camp exactly once')
 await p.close()
 // A fifth gesture starts a practice count, not a queue of digs.
 const slow=await browser.newPage({viewport:{width:640,height:360},hasTouch:true,locale:'en-GB'})
 let continueLoad!:()=>void
 const stopped=new Promise<void>(resolve=>{continueLoad=resolve})
 await slow.route(/\/models\//,async route=>{await stopped;await route.continue().catch(()=>undefined)})
 try{
   await slow.goto(app.origin+'/?qa=1&lang=en',{waitUntil:'domcontentloaded'})
   await slow.locator('#first-tap').waitFor()
   for(let i=0;i<5;i++){
     if(i)await slow.waitForTimeout(166)
     await slow.touchscreen.tap(312,179)
   }
   assert.equal(await slow.locator('#first-tap').getAttribute('data-streak'),'1')
   await slow.waitForTimeout(571)
   await slow.touchscreen.tap(315,179)
   assert.equal(await slow.locator('#first-tap').getAttribute('data-streak'),'2')
   const footer=await slow.locator('#boot .filings').boundingBox()
   const cue=await slow.locator('#first-tap b').boundingBox()
   assert.ok(footer&&cue&&footer.y>=cue.y+cue.height+5,'cue collides with progress')
   await slow.waitForTimeout(175)
   await slow.touchscreen.tap(315,179)
   assert.equal(await slow.locator('#first-tap').getAttribute('data-streak'),'0')
 }finally{continueLoad()}
 await slow.waitForFunction(()=>Boolean(window.__dig))
 const start=await slow.evaluate(()=>window.__dig.view())
 assert.equal(start.phase,'mine')
 assert.equal(start.strikes,4)
 assert.equal(start.bag.reduce((a:number,b:number)=>a+b,0),0)
 console.log('Practice keeps time while loading and hands off one dive without spending a pick stroke')
 await slow.close()
 const denied=await browser.newPage({locale:'th-TH',hasTouch:true,viewport:{width:360,height:640}})
 await denied.addInitScript("window.AudioContext=class{constructor(){throw new DOMException('Hardware denied','NotSupportedError')}}")
 const gone:string[]=[]
 denied.on('pageerror',e=>gone.push(e.name))
 await denied.addInitScript({path:'scripts/first-meter.js'})
 await denied.goto(app.origin+'/?lang=th',{waitUntil:'domcontentloaded'})
 await denied.waitForSelector('#first-tap,.cold-prompt,.emergency')
 await denied.touchscreen.tap(186,343)
 await denied.waitForTimeout(650)
 assert.deepEqual(gone,[],'exposed AudioContext rejects initialization')
 assert.equal(await denied.locator('.emergency').count(),0)
 await denied.waitForFunction(()=>Reflect.get(window,'firstSignal')?.running,null,{timeout:4200})
 console.log('Denied hardware context still plays the original strike via a media element')
 await denied.close()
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
