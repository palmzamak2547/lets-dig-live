import assert from 'node:assert/strict'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium,firefox,webkit,type BrowserContextOptions } from 'playwright-core'
import { zipSync } from 'fflate'
import { failureState,memory,observe,safeError,throttle,type Case,type Engine,type Proof } from './evidence.ts'
import { play,type Seat } from './journey.ts'

const deployed='https://lets-dig.palmzamak2547.workers.dev'
const {positionals,values}=parseArgs({allowPositionals:true,options:{
  local:{type:'boolean'},engine:{type:'string'},lang:{type:'string'},size:{type:'string'},
  capture:{type:'boolean'},regular:{type:'boolean'},'4g':{type:'boolean'},
  record:{type:'boolean'},from:{type:'string'},parallel:{type:'boolean'},first:{type:'boolean'},
  headed:{type:'boolean'},'in-app':{type:'boolean'}
}})
const focus=values.from
const local=values.local
const directory=process.env.LETSDIG_MEASUREMENTS||'work/live/player'
const checkpoint=join(directory,'seats.json')
const selected=values.engine||((focus||values.record)?'chromium':undefined)
const size=values.size||((focus||values.record)?'desktop':undefined)
const locale=values.lang||((focus||values.record)?'th':undefined)
assert.ok(!selected||['chromium','webkit','firefox'].includes(selected),'Choose chromium, webkit or firefox')
assert.ok(!size||['desktop','phone'].includes(size),'Choose desktop or phone')
assert.ok(!locale||['th','en'].includes(locale),'Choose th or en')
assert.ok(!(values.regular&&values['4g']),'Choose one throttle mode')
assert.ok(!(values.record&&focus),'Record checkpoints separately from resuming')
assert.ok(!(values.record||focus)||local,'Checkpoints require --local')
assert.ok(!focus||/^[a-z][a-z-]{0,23}$/.test(focus),'Expected a checkpoint name')
assert.ok(positionals.length<=1&&(!local||!positionals.length),'Give one HTTPS origin or --local')

const drivers={chromium,firefox,webkit}
const matrix:Case[]=[]
if(values['in-app']){
  assert.ok(!values.record&&!focus&&!values['4g']&&size!=='desktop','In-app emulation requires a fresh phone')
  const android='Mozilla/5.0 (Linux; Android 11; Pixel 4a Build/RP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36'
  const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
  const agents={
    line:android+' Line/15.7.0',facebook:android+' [FB_IAB/FB4A;FBAV/511.0.0.34.75;]',
    instagram:ios+' Instagram 365.0.0.0.0 (iPhone14,5; iOS 18_5; en_US)',
    tiktok:android+' musical_ly_40.0.0 JsSdk/2.0 TikTok 40.0.0',x:ios+' Twitter for iPhone/10.90'
  }
  for(const [app,userAgent] of Object.entries(agents)){
    const lang=locale==='en'?'en':'th'
    const engine:Engine=userAgent.startsWith(ios)?'webkit':'chromium'
    if(selected&&selected!==engine)continue
    matrix.push({engine,lang,phone:true,slow:false,userAgent,name:[engine,app,lang].join('-')})
  }
}else for(const engine of ['chromium','webkit','firefox'] as const){
  if(selected&&selected!==engine)continue
  for(const phone of [false,true])for(const lang of ['th','en'] as const){
    const device=phone?'phone':'desktop'
    if((size&&device!==size)||(locale&&lang!==locale))continue
    if(!values['4g'])matrix.push({engine,lang,phone,slow:false,name:[engine,device,lang].join('-')})
    if(!values.regular&&!focus&&!values.record&&engine==='chromium'&&phone&&lang===(locale||'th'))
      matrix.push({engine,lang,phone,slow:true,name:[engine,device,lang,'4g'].join('-')})
  }
}
assert.ok(matrix.length,'No cases selected')
await mkdir(directory,{recursive:true})
const savedFocus=focus&&!['cold','contact','camp'].includes(focus)
const seats:Record<string,Seat>=savedFocus
  ?JSON.parse(await readFile(checkpoint,'utf8').catch(()=>{throw Error('Create local saves first with --local --record')})):{}
if(savedFocus)assert.ok(Object.hasOwn(seats,focus),'Missing seat. Choose '+Object.keys(seats).join(', '))

async function rehearsal(){
  process.env.LETSDIG_OFFLINE='1'
  const {testOrigin}=await import('../public-origin.ts')
  return testOrigin()
}
function target(input?:string){
  if(!input||!URL.canParse(input))throw Error('Expected a plain HTTPS origin')
  const u=new URL(input)
  assert.ok(u.protocol==='https:'&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password,'Expected a plain HTTPS origin')
  return u.origin
}

const app=local?await rehearsal():null
const origin=app?.origin||target(positionals[0]||process.env.LETSDIG_PUBLIC_URL||deployed)
const results:Proof[]=[]
const started=Date.now()
const pass=focus?'focus-'+focus:values.record?'record':local?'local':'prod'
const prefix=join(directory,pass+'-'+started)
const images:Record<string,Uint8Array>={}
const pids=[process.pid]
const cleanEnv=Object.fromEntries(Object.entries(process.env).filter(([name,value])=>value!==undefined&&
  (name==='XAUTHORITY'||!/(?:KEY|PASSWORD|SECRET|TOKEN|CREDENTIAL|PRIVATE|AUTH|COOKIE)/i.test(name)))) as Record<string,string>
async function run(engine:Engine,onlySlow=false){
  const cases=matrix.filter(v=>v.engine===engine&&(!values.parallel||v.slow===onlySlow))
  if(!cases.length)return
  const driver=drivers[engine]
  const executablePath=process.env['LETSDIG_TEST_'+engine.toUpperCase()]||driver.executablePath()
  const mesa=process.platform==='linux'&&engine==='chromium'&&values.headed&&process.env.LETSDIG_CHROMIUM_GL==='mesa'
  const args=engine==='chromium'?['--mute-audio','--no-first-run','--disable-background-networking','--enable-precise-memory-info']:[]
  // Xvfb has no hardware GPU. Confirm a working Mesa context in about:blank
  // before visiting the site. Never change the game, graphics prefs or a lap's budget.
  const start=async(backend:string)=>{
    const flags=[...args]
    if(mesa){
      flags.push('--use-gl=angle','--use-angle='+backend,'--ignore-gpu-blocklist')
      if(backend==='vulkan')flags.push('--enable-features=Vulkan','--use-vulkan=native','--disable-vulkan-surface')
    }
    const server=await driver.launchServer({executablePath,headless:!values.headed,host:'127.0.0.1',env:cleanEnv,timeout:25000,args:flags})
    const pid=server.process().pid!
    pids.push(pid)
    console.log('Started',engine,pid,backend)
    if(mesa){
      try{
        const browser=await driver.connect(server.wsEndpoint(),{timeout:18000})
        try{
          const probe=await browser.newPage()
          const renderer=await probe.evaluate(()=>{
            const canvas=document.createElement('canvas')
            const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,desynchronized:true,powerPreference:'high-performance',stencil:false})
            if(!gl)return ''
            const ext=gl.getExtension('WEBGL_debug_renderer_info')
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.finish()
            return gl.isContextLost()?'':String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER))
          })
          await probe.close()
          console.log('Xvfb WebGL 2',backend,renderer||'unavailable')
          if(renderer&&!/swiftshader/i.test(renderer))return {server,pid,backend}
        }finally{await browser.close()}
      }catch(e){console.log('Display initialization',backend,safeError(e))}
      await server.close().catch(()=>server.kill())
      console.log('Stopped',engine,pid)
      return null
    }
    return {server,pid,backend}
  }
  const display=mesa?await start('gl')??await start('gles')??await start('vulkan'):await start('default')
  assert.ok(display,'Xvfb needs a WebGL 2 driver')
  const {server,pid,backend}=display
  try{
    const browser=await driver.connect(server.wsEndpoint(),{timeout:18000})
    for(const spec of cases){
      const began=Date.now()
      const {phone,slow,lang,name}=spec
      const [width,height]=slow?[360,640]:phone?[390,844]:[1366,768]
      const locale=lang==='th'?'th-TH':'en-US'
      const proof:Proof={name,version:browser.version(),width,height,touch:phone,locale,errors:[],warnings:[],
        headed:!!values.headed,userAgentEmulation:!!spec.userAgent,glBackend:mesa?'mesa-'+backend:'default',
        steps:[],requests:0,apiRequests:0,reloadRequests:0}
      results.push(proof)
      const seat=focus?seats[focus]:undefined
      const options:BrowserContextOptions={viewport:{width,height},hasTouch:phone,locale,userAgent:spec.userAgent,deviceScaleFactor:phone?1.5:1,
        ignoreHTTPSErrors:!!app,...(engine!=='firefox'&&phone?{isMobile:true}:{}),
        ...(seat?{storageState:{cookies:[],origins:[{origin,localStorage:[
          {name:'letsdig.story.v1',value:seat.profile},...(seat.hall?[{name:'letsdig.hall.v1',value:seat.hall}]:[])
        ]}]}}:{})}
      const context=await browser.newContext(options)
      const page=await context.newPage()
      const stopMemory=memory(pid,pids)
      try{
        if(slow){
          await throttle(page)
          proof.throttle='4 Mbps down, 1.5 Mbps up, 90 ms latency, 4 times CPU slowdown, 4 cores, 3 GB hint'
        }
        const finish=await observe(page,origin,proof)
        const url=origin+(lang==='en'?'/en':'/')
        const take=(label:string,image:Buffer)=>{images[name+'/'+label+'.jpg']=image}
        const first=values.first||slow||!!spec.userAgent
        proof.route=focus?'focus':first?'first pick':'full story'
        await play(page,spec,url,proof,finish,values.capture?take:undefined,{record:values.record?seats:undefined,focus,seat,first})
        if(!proof.errors.length)proof.at='passed'
      }catch(error){
        proof.errors.push(safeError(error))
        const active=context.pages().at(-1)||page
        await failureState(active,proof,began)
        await active.screenshot({type:'jpeg',quality:80,scale:'css',timeout:3500})
          .then(image=>{images[name+'/failure.jpg']=image}).catch(()=>{})
      }finally{
        Object.assign(proof,await stopMemory())
        await context.close()
        proof.elapsedMs=Date.now()-began
        console.log(name,proof.version,proof.at,proof.steps.length,'screens',proof.elapsedMs,'ms elapsed',
          ...(focus?[]:[proof.firstPlayableMs,'ms to play',proof.firstPickMs,'ms to pick']),
          proof.requests,'requests',proof.errors.length,'errors',proof.warnings.length,'warnings',proof.errors[0]||'')
      }
    }
    await browser.close()
  }finally{
    await server.close().catch(()=>server.kill())
    console.log('Stopped',engine,pid)
  }
}
console.log('Player',process.pid,'at',origin,'cases',matrix.length)
try{
  const engines=(Object.keys(drivers) as Engine[]).filter(engine=>matrix.some(item=>item.engine===engine))
  if(values.parallel){
    // Keep the cold mobile budget independent of the other GPU workloads.
    const all=await Promise.allSettled(engines.map(engine=>run(engine)))
    if(matrix.some(v=>v.slow))await run('chromium',true)
    for(const result of all)if(result.status==='rejected')throw result.reason
  }else for(const engine of engines)await run(engine)
}finally{
  await app?.close()
  if(Object.keys(images).length)await writeFile(prefix+'.zip',zipSync(images,{level:0}))
  const passed=results.filter(r=>r.at==='passed'&&!r.errors.length).length
  const report={origin,local:!!app,focus,started:new Date(started).toISOString(),elapsedMs:Date.now()-started,pids,
    expected:matrix.length,passed,results}
  await writeFile(prefix+'.json',JSON.stringify(report,null,2)+'\n')
  if(values.record&&passed===matrix.length)await writeFile(checkpoint,JSON.stringify(seats))
  console.log('Passed',passed,'of',matrix.length,'in',report.elapsedMs,'ms. Evidence',prefix+'.json')
  if(passed!==matrix.length)process.exitCode=1
}
