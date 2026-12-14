import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({port:0})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']}).catch(async e=>{await app.close();throw e})
try{
  const p=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true})
  const interactive=process.argv.includes('--interactive')
  const restricted=process.argv.includes('--no-worker')
  const quiet=['muted','master','effects','key'].find(k=>process.argv.includes('--quiet='+k))
  if(quiet&&quiet!=='key')await p.addInitScript(k=>localStorage.setItem('letsdig.prefs.v1',JSON.stringify(
    k==='muted'?{muted:true}:{levels:{[k]:0}}
  )),quiet)
  if(restricted)await p.addInitScript("delete window.Worker")
  if(interactive){
    const c=await p.context().newCDPSession(p)
    await c.send('Emulation.setCPUThrottlingRate',{rate:4})
  }
  const errors:string[]=[]
  p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,84)))
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,112))})
  let allow!:()=>void
  const paused=new Promise<void>(done=>allow=done)
  await p.route(/\/(?:audio\/manifest\.json|models\/[^/]+\.glb)$/,async r=>{await paused;await r.continue().catch(()=>{})})
  // Only instrument the Web Audio output. No microphone or OS capture.
  await p.addInitScript(()=>{
    const data={gestures:[] as number[],onsets:[] as number[],starts:[] as number[],shortBlows:0,lateBlows:0,peak:0,over:0}
    Object.defineProperty(window,'attackData',{value:data})
    window.addEventListener('pointerdown',()=>data.gestures.push(performance.now()),true)
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.context instanceof AudioContext){
        const ahead=Math.max(0,(args[0]||0)-this.context.currentTime)
        data.starts.push(ahead)
        if(this.buffer?.sampleRate===24000&&this.buffer.length===3600)data.shortBlows++
        if(this.buffer&&Math.abs(this.buffer.duration-3.8)<.001&&this.playbackRate.value<.8)data.lateBlows++
        if(ahead<=.05)data.onsets.push(performance.now()+ahead*1000)
      }
      return start.apply(this,args)
    }
    const wire=AudioNode.prototype.connect as (node:AudioNode)=>AudioNode
    AudioNode.prototype.connect=function(this:AudioNode,...args:Parameters<typeof wire>){
      if(args[0] instanceof AudioDestinationNode&&this.context instanceof AudioContext){
        const tap=this.context.createAnalyser()
        tap.fftSize=32_768
        wire.call(this,tap)
        wire.call(tap,args[0])
        Object.defineProperty(window,'strikeMeter',{value:tap})
        return args[0]
      }
      return Reflect.apply(wire,this,args)
    } as typeof AudioNode.prototype.connect
  })
  const read=()=>p.evaluate(()=>{
    const data=Reflect.get(window,'attackData') as {gestures:number[];onsets:number[];starts:number[];shortBlows:number;lateBlows:number;peak:number;over:number}
    const meter=Reflect.get(window,'strikeMeter') as AnalyserNode
    const samples=new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(samples)
    for(const n of samples){
      data.peak=Math.max(data.peak,Math.abs(n))
      if(Math.abs(n)>1)data.over++
    }
    return {...data,device:meter.context.currentTime,state:meter.context.state}
  })
  await p.goto(app.origin+(interactive?'/?lang=en':'/?qa=1'),{waitUntil:'domcontentloaded'})
  try{
    await p.locator('#first-tap').waitFor()
    if(quiet==='key')await p.keyboard.press('m')
    for(let i=0;i<4;i++){
      await p.touchscreen.tap(166,335)
      await p.waitForTimeout(255)
      let s=await read()
      if(i===0&&s.peak<.03&&s.device<.09){
        await p.waitForFunction(()=>(Reflect.get(window,'strikeMeter') as AnalyserNode).context.currentTime>=.1,undefined,{timeout:2000})
        s=await read()
      }
      assert.equal(await p.locator('#first-tap').getAttribute('data-hits'),String(i+1))
      const at=s.gestures[i]
      assert.deepEqual(errors,[])
      if(i===0)console.log('First tap to Web Audio (ms)',Math.round(s.onsets[0]-at),'context',s.state,'interactive',interactive,'worker blocked',restricted)
      assert.ok(s.onsets.some(t=>t>=at&&t-at<50),'no prompt strike on tap '+(i+1)+' at '+s.device+' seconds, scheduled offsets '+s.starts.join(','))
      if(quiet)assert.ok(s.peak<.00001,quiet+' leaked audio at startup, peak '+s.peak)
      else if(i===0)assert.ok(s.peak>.03,'the first strike must reach the output')
      assert.equal(s.over,0)
    }
    const s=await read()
    if(quiet)console.log('Silent start',quiet,'stayed silent through all four hits')
    console.log('First onsets (ms) with the entire sound bank delayed',s.gestures.map(at=>+(s.onsets.find(t=>t>=at)!-at).toFixed(1)),'output peak',s.peak.toFixed(3))
  }finally{allow()}
  await p.waitForSelector('#hud:not([inert])[data-phase="camp"]',{timeout:32000})
  await p.waitForFunction(()=>performance.getEntriesByName('rooms-audible').length===1,undefined,{timeout:5800})
  if(!interactive)assert.equal(await p.evaluate(()=>window.__dig.view().strikes),4)
  const after=await read()
  assert.equal(after.shortBlows,4)
  assert.equal(after.lateBlows,0,'no second attack after the long clips arrive')
  assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
