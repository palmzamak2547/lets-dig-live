import { Recordings,observe,begin,sample as capture } from './frame-report.ts'
import {chromium} from 'playwright-core'
import {writeFile,mkdir} from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const quality=(['low','medium','high','ultra'] as const).find(level=>process.argv.includes('--'+level))??'auto'
const dir=process.env.LETSDIG_MEASUREMENTS||'work/verification'
const path=dir+'/bench-'+quality
await mkdir(dir,{recursive:true})
const start=performance.now()
const app=await startServer({stage:true,port:0})
const serve=performance.now()-start
// The fullscreen window keeps the laptop's real desktop pixel ratio. No screenshot or video I/O.
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--start-fullscreen','--enable-precise-memory-info','--mute-audio','--no-first-run','--disable-background-networking']}).catch(async e=>{await app.close();throw e})
try{
  const p=await browser.newPage({viewport:null})
  const trace=new Recordings()
  await observe(p)
  p.setDefaultTimeout(18000)
  const warnings:string[]=[]
  p.on('console',msg=>{if(['error','warning','assert'].includes(msg.type()))warnings.push(msg.text().slice(0,100))})
  p.on('pageerror',e=>warnings.push(e.name+' '+e.message.slice(0,90)))
  p.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith(app.origin+'/'))warnings.push('external request')})
  const delay=(ms:number)=>p.waitForTimeout(ms)
  const k=async (key:string,ms=0)=>{await p.keyboard.press(key);if(ms)await delay(ms)}
  const state=()=>p.evaluate(()=>window.__dig.view())
  const beats=async(target?:number)=>{
   await p.waitForFunction(x=>{const v=window.__dig.view();return x===null?Math.abs((v.time+.016)/.6-Math.round((v.time+.016)/.6))<.057:v.time>=x-.034},target??null)
   await k('Space')
  }
  const until=(phase:string)=>p.waitForFunction(phase=>window.__dig.view().phase===phase,phase)
  const cdp=await p.context().newCDPSession(p)
  const {windowId}=await cdp.send('Browser.getWindowForTarget')
  await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'fullscreen'}})
  await cdp.detach()
  await p.waitForFunction(()=>Math.abs(innerWidth-screen.width)<2 && Math.abs(innerHeight-screen.height)<2)
  const startLoad=performance.now()
  if(quality!=='auto')await p.addInitScript(h=>localStorage.setItem('letsdig.prefs.v1',JSON.stringify({quality:h})),quality)
  await p.goto(app.origin+'/?qa=1&timing')
  await p.locator('.cold-prompt').waitFor()
  const ready=performance.now()-startLoad
  await p.waitForFunction(()=>{const {audio}=window.__dig.view();return audio.expected>0 && audio.loaded===audio.expected})
  const info=await p.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,screen:[screen.width,screen.height],hidden:document.hidden,quality:window.__dig.view().world.quality}))
  const first=await state()
  const renderer=first.world.renderer
  const hw=!!renderer&&!/swiftshader|llvmpipe|software|warp|basic render|software raster|virtualbox/i.test(renderer)
  console.log('Chrome',browser.version(),renderer,info,'server',Math.round(serve),'load',Math.round(ready),'init',Math.round(first.boot))
  if(!hw)throw Error('No hardware renderer. Performance measurements skipped.')
  if(info.hidden || first.world.height!==1080 || first.world.width!==1920)throw Error('Must benchmark a visible 1080p game canvas')
  const segments:(ReturnType<typeof metrics>&{visible:boolean;name:string;internal:number;tier:string})[]=[],frames:number[]=[],scenes:string[]=[]
  const rounded=(x:number)=>Number(x.toFixed(2))
  function metrics(values:number[]){
   const a=values.slice().sort((x,y)=>x-y),s=a.reduce((x,y)=>x+y,0)
   return {renderer,seconds:rounded(s/1000),n:a.length,fps:rounded(a.length*1000/s),p50:rounded(a[Math.floor(a.length*.5)]||0),p95:rounded(a[Math.floor(a.length*.95)]||0),p99:rounded(a[Math.floor(a.length*.99)]||0),max:rounded(a.at(-1)||0),over50:a.filter(v=>v>50).length}
  }
  async function mark(name:string){
   const sample=await capture(p)
   trace.add(sample)
   const f=sample.result.frames
   if(!f.length)return
   const w=sample.snap.world
   frames.push(...f);scenes.push(...sample.result.scenes)
   const entry={name,...metrics(f),time:rounded(sample.snap.time),tier:w.quality,internal:w.internalHeight,calls:w.calls,triangles:w.triangles,visible:sample.visibility==='visible',mode:sample.snap.phase}
   segments.push(entry)
   console.log(renderer,name,entry.mode,entry.tier,entry.fps+' fps',entry.p95+' p95',entry.max+' max',entry.over50+' over 50ms',w.calls,w.triangles)
  }
  await delay(390)
  await begin(p)
  for(let i=0;i<4;i++)await k('Space',598)
  await delay(2650)
  await mark('cold & camp')
  await k('Space',2612)
  await k('q',1460)
  await mark('Echo & sonar')
  await p.keyboard.down('s')
  await delay(5420)
  await p.keyboard.up('s')
  await k('q',1281)
  await mark('dig & combat')
  await k('5',2904)
  await k('r',2051)
  await mark('low air & lift')
  {
   await k('t',1360)
   await k('Space',1000)
   await k('u',728)
   await mark('shop')
   await k('7',1812)
   await k('Space')
   const heat=(await state()).heat
   for(let j=0;j<4;j++)await beats(heat.start+j*.6)
   for (const n of heat.pattern)await beats(heat.start+(11+n)*.6)
   await until('quench')
   await mark('forge')
   await until('birth')
   await delay(3300)
   await mark('birth')
  }
  await k('9',1781)
  for(let n=0;n<10 && (await state()).phase==='mine';n++){await beats();await delay(275)}
  await until('vista')
  await mark('motherlode')
  await delay(4700)
  await mark('brass deeps')
  await k('Space')
  await until('camp')
  await k('p',1043)
  await k('h',1663)
  await mark('Hall')
  const total=metrics(frames)
  const target={sixty:total.fps>=60&&segments.every(s=>s.fps>=60),noHitches:total.over50===0,ready:ready<5000}
  const timing=trace.report()
  console.log('JS p99',timing.js.p99,'over 33',timing.intervals.over33,'long tasks',timing.tasks.length,
    'shader compiles',timing.compiles.length,'input p99',timing.nextCallback.p99,'submitted',timing.submitted.p99,'heap MiB',timing.peakHeapMiB)
  const diag={quality,timing,target,renderer,browser:browser.version(),info,serverInit:serve,loadMs:first.boot,ready,initial:first.world,warnings,segments,total}
  await writeFile(path+'.json',JSON.stringify(diag,null,2))
  await writeFile(path+'.frames.json',JSON.stringify({renderer,frames,scenes}))
  console.log('Total',total,'target',target,'warnings',warnings)
  if (segments.length!==10 || (quality!=='auto' && segments.some(s=>s.tier!==quality)) ||
      ((quality==='high' || quality==='ultra') && segments.some(s=>s.internal!==1080)))throw Error('Unexpected scene count, quality or render height')
  if(process.argv.includes('--strict') && !Object.values(target).every(Boolean))throw Error('Missed performance target. See '+path+'.json')
  if(warnings.length || segments.some(s=>!s.visible))throw Error('Browser visibility or console issue. Review the report.')
}finally{await browser.close();await app.close()}
