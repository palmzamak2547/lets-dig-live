import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import { mkdir,writeFile,statfs } from 'node:fs/promises'
import { freemem } from 'node:os'
import { performance } from 'node:perf_hooks'
import { chromium } from 'playwright-core'
import { BEAT,REPLY_AT } from '../src/core/beat.ts'
import { begin,latency,observe,Recordings,round,sample } from './frame-report.ts'

const windowed=process.argv.includes('--window')
const tier=process.argv.includes('--low')?'low':'ultra'
const seconds=Number(process.argv.find(s=>s.startsWith('--seconds='))?.split('=')[1]??1800)
assert.ok(Number.isInteger(seconds)&&seconds>0&&seconds<=7200)
const dir=process.env.LETSDIG_MEASUREMENTS||'work/verification'
const mode=windowed?'window':'headless'
const base=dir+'/soak-'+mode+'-'+tier
const safe=async()=>{
  const {bsize,bavail}=await statfs('.')
  assert.ok(bsize*bavail>2250*1048576&&freemem()>1_200_000_000,'Leave room for the host')
}
await safe()
await mkdir(dir,{recursive:true})
process.env.LETSDIG_OFFLINE='1'
const {startServer}=await import('../server/app.ts')
const app=await startServer({stage:true,port:0})
const browser=await chromium.launch({channel:'chrome',headless:!windowed,args:[
  ...(windowed?['--start-fullscreen']:[]),'--mute-audio','--no-first-run','--disable-background-networking','--enable-precise-memory-info',
]}).catch(async e=>{await app.close();throw e})
const issues:string[]=[]
const requested=new Map<string,number>()
const trace=new Recordings()
const M=1048576
let laps=0,actions=0,elapsed=0
let rand=29976
const random=(n:number)=>Math.floor((rand=Math.imul(rand,1664525)+1013904223>>>0)*n/4294967296)
const browserVersion=browser.version()
const rows:object[]=[]
const transitions=new Set<string>()
let renderer=''
try {
  const p=await browser.newPage({viewport:windowed?null:{width:1366,height:768},locale:'th-TH'})
  const cdp=await p.context().newCDPSession(p)
  p.setDefaultTimeout(20000)
  if(windowed){
    const {windowId}=await cdp.send('Browser.getWindowForTarget')
    await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'fullscreen'}})
    await p.waitForFunction(()=>Math.abs(innerWidth-screen.width)<2&&Math.abs(innerHeight-screen.height)<2)
  }
  await observe(p)
  p.on('pageerror',err=>issues.push(err.name+' '+err.message.slice(0,112)))
  p.on('console',msg=>{if(['error','warning','assert'].includes(msg.type()))issues.push(msg.text().slice(0,130))})
  p.on('crash',()=>issues.push('renderer crash'))
  p.on('request',req=>{
    if(!req.url().startsWith('http'))return
    const u=new URL(req.url())
    if(u.origin!==app.origin)issues.push('unexpected external request')
    if(u.pathname.startsWith('/api/'))return
    requested.set(u.pathname,1+(requested.get(u.pathname)??0))
  })
  p.on('requestfailed',req=>issues.push('network failure '+new URL(req.url()).pathname.slice(0,85)))
  p.on('response',resp=>{if(resp.status()>=400)issues.push(resp.status()+' '+new URL(resp.url()).pathname)})
  await p.addInitScript(tier=>localStorage.setItem('letsdig.prefs.v1',JSON.stringify({quality:tier})),tier)
  await p.goto(app.origin+'/?qa=1&stage=1&timing')
  await p.waitForFunction(()=>!!window.__dig&&window.__dig.view().audio.loaded>=1)
  await p.locator('.cold-prompt').waitFor()
  const view=()=>p.evaluate(()=>window.__dig.view())
  const wait=(ms:number)=>p.waitForTimeout(ms)
  const key=async(k:string,ms=0)=>{
    await p.keyboard.press(k)
    actions++
    if(ms)await wait(ms)
  }
  const phase=async(target:string,timeout=9500)=>{
    await p.waitForFunction(x=>window.__dig.view().phase===x,target,{polling:100,timeout})
    transitions.add(target)
  }
  const beat=async(target?:number)=>{
    await p.waitForFunction(({mark,b})=>{
      const v=window.__dig.view().time+.018
      return mark===null?Math.abs(v/b-Math.round(v/b))<.077:v>=mark-.02
    },{mark:target??null,b:BEAT},{timeout:target===undefined?3000:Math.ceil((REPLY_AT+1)*BEAT*1000)+1500})
    await key('Space')
  }
  const state=await view()
  renderer=state.world.renderer
  if(windowed){
    assert.ok(renderer&&!/swiftshader|llvmpipe|warp|software|basic render/i.test(renderer))
    assert.equal(state.world.width,1920)
    assert.equal(state.world.height,1080)
  }
  console.log('Chrome',browserVersion,mode,renderer,tier,state.world.width,state.world.height,'target seconds',seconds)
  assert.equal(state.audio.loaded,state.audio.expected)
  assert.equal(state.world.quality,tier)
  const memory=async(force=false)=>{
    if(force)await cdp.send('HeapProfiler.collectGarbage')
    const [heap,dom,data]=await Promise.all([cdp.send('Runtime.getHeapUsage'),cdp.send('Memory.getDOMCounters'),view()])
    return {
      heapMiB:round(heap.usedSize/M),backingMiB:round(heap.backingStorageSize/M),nodes:dom.nodes,
      listeners:dom.jsEventListeners,documents:dom.documents,programs:data.world.programs,
      textures:data.world.textures,geometries:data.world.geometries,playing:data.audio.playing,
    }
  }
  const check=async()=>{
    const s=await sample(p)
    trace.add(s)
    const a=s.snap
    assert.equal(s.visibility,'visible')
    assert.ok(s.result.frames.length>0,'no rendered frames during a bot step')
    assert.equal(a.world.quality,tier)
    assert.equal(a.audio.state,'running')
    assert.equal(a.audio.expected,a.audio.loaded)
    assert.deepEqual(a.audio.issues,[])
    for(const n of [a.y,a.time,a.air,a.cap,a.coins,a.tank,a.helper,...a.bag,...a.stock,...a.gems,...a.mix])
      assert.ok(Number.isFinite(n)&&n>=0,'invalid state in '+a.phase)
    transitions.add(a.phase)
    assert.deepEqual(issues,[])
    elapsed=round(s.current.elapsed/1000)
    return a
  }
  // Reset the practice profile between laps. Game and rendering objects,
  // audio, the room and the surrounding page live for the entire test.
  const reset=async()=>{
    await key('0',315)
    for(let i=0;i<4;i++)await key('Space',217+random(116))
    await phase('camp')
    await wait(1830)
  }
  await reset()
  const initial=await memory(true)
  await begin(p)
  const clock=performance.now()
  const lapTimes:number[]=[]
  do {
    const t0=performance.now()
    const f0=trace.intervals.length
    await key('Space',445)
    await phase('mine')
    await key('q',806)
    await p.keyboard.down('s')
    await wait(2220+random(410))
    await p.keyboard.up('s')
    actions+=2
    const options=['s','d','a','Space','q','s','s','s','w']
    for(let i=0;i<9;i++){
      await key(options[random(options.length)],111+random(188))
      if(i===4)await key('s')
    }
    await check()
    await key('/',250)
    assert.equal((await view()).paused,true)
    await key('l',133)
    await key('Escape',307)
    assert.equal((await view()).paused,false)
    await key('5',1392)
    await key('r',2174)
    await phase('camp')
    const bank=await check()
    assert.equal(bank.history[0].lost,false)
    assert.equal(bank.history[0].assisted,true)
    await key('6',763)
    await phase('shop')
    await key('Space',423)
    await key('u',517)
    await key('6',280)
    await key('e',477)
    await key('7',803)
    await phase('forge')
    await key('Space')
    await phase('fire')
    await confirmForge(p)
    const {heat}=await view()
    for(let bar=0;bar<4;bar++)await beat(heat.start+bar*BEAT)
    await check()
    for(const mark of heat.pattern)await beat(heat.start+(REPLY_AT+mark)*BEAT)
    await phase('quench')
    await phase('birth')
    await wait(1324)
    const born=await check()
    assert.ok(born.dna&&born.grade>=1&&born.grade<=5)
    await key('9',605)
    let hits=0
    while((await view()).phase==='mine'&&hits<15){
      await beat()
      await wait(251)
      hits++
    }
    await phase('vista')
    await check()
    await wait(3213)
    await key('Space',311)
    await phase('camp')
    await key('p',842)
    await key('h',867)
    await phase('hall')
    await key('l',443)
    await check()
    await reset()
    await check()
    laps++
    const span=round((performance.now()-t0)/1000)
    lapTimes.push(span)
    const frames=latency(trace.intervals.slice(f0))
    const m=await memory(false)
    const row={lap:laps,elapsed,span,actions,...m,frames}
    rows.push(row)
    console.log(JSON.stringify(row))
    if(laps%4===0)await safe()
  }while(elapsed<seconds)
  await wait(84)
  await check()
  const final=await memory(true)
  const duplicates=[...requested.entries()].filter(([,n])=>n>1)
  const timing=trace.report()
  const result={
    mode,tier,renderer,browserVersion,width:state.world.width,height:state.world.height,internalHeight:state.world.internalHeight,
    elapsed,laps,actions,age:round((performance.now()-clock)/1000),spans:lapTimes,scenes:[...transitions],
    staticPaths:requested.size,duplicates,initial,final,heapGrowthMiB:round(final.heapMiB-initial.heapMiB),
    issues,rows,timing,
  }
  await writeFile(base+'.json',JSON.stringify(result,null,2))
  console.log('Complete',JSON.stringify({laps,actions,elapsed,initial,final,duplicates,issues,tasks:timing.tasks.length,timing:timing.intervals,input:timing.submitted}))
  assert.equal(duplicates.length,0,'duplicate static requests')
  assert.ok(result.heapGrowthMiB<12&&final.nodes<=initial.nodes+260,'retained heap or node growth')
  assert.ok(final.geometries<=initial.geometries+40&&final.textures<=initial.textures+5,'unbounded GL resources')
  assert.ok(final.listeners<=initial.listeners+60&&final.playing<32,'listener or audio growth')
  assert.deepEqual(issues,[])
} catch(e) {
  await writeFile(base+'.interrupted.json',JSON.stringify({laps,actions,elapsed,renderer,issues,rows,timing:trace.report()},null,2))
  throw e
} finally {await browser.close();await app.close()}
