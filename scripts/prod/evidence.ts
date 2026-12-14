import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import type { Page } from 'playwright-core'
import { assertCopy } from '../writing.ts'

export type Engine='chromium'|'webkit'|'firefox'
export type Case={
  engine:Engine; lang:'th'|'en'; phone:boolean; slow:boolean; name:string
  userAgent?:string
}
export type Proof={
  name:string; version:string; width:number; height:number; touch:boolean; locale:string; throttle?:string
  errors:string[]; warnings:string[]; steps:string[]; requests:number; apiRequests:number; reloadRequests:number
  [key:string]:unknown
}

export function safeError(error:unknown) {
  return String(error).split('\n')[0].slice(0,280)
    .replace(/https?:\/\/[^\s]+/g,'[url]').replace(/(?:0x)?[\da-f]{40,}/ig,'[hash]')
    .replace(/\b(?:sk_|eyJ|pk_|Bearer )[^\s]+/g,'[redacted]')
}

/** Read only the visible interface, including accessible names and generated content. */
export async function readScreen(page:Page, label:string, proof:Proof,atFirstFrame=false) {
  const result=await page.evaluate(async opening=>{
    // Resolve on the same animation tick that makes the stamp playable.
    // Do all the usual checks without waiting for several locator retries
    // while the device starts compiling the 3D programs.
    const trace=Reflect.get(window,'lapTrace')
    if(opening){
      let timer:number|undefined
      try{
        const ready=await Promise.race([trace.opening,new Promise<never>((_,reject)=>{
          timer=window.setTimeout(()=>reject(Error('No visible stamp')),30000)
        })])
        if(!ready)return null
      }finally{window.clearTimeout(timer)}
    }
    const values=[document.title,document.querySelector<HTMLMetaElement>('meta[name=description]')?.content,document.body.innerText]
    const clipped:string[]=[]
    const sel='[title],[aria-label],[aria-description],[alt],[placeholder],button,li,a,h1,h2,.panel,#speech,.air-meter,.bank'
    for(const el of document.querySelectorAll<HTMLElement>(sel)){
      const box=el.getBoundingClientRect()
      if(!box.height||!box.width||getComputedStyle(el).visibility==='hidden'||el.closest('[hidden],[inert]'))continue
      for(const key of ['title','aria-label','aria-description','alt','placeholder'])values.push(el.getAttribute(key)??'')
      for(const pseudo of ['::before','::after','::marker']){
        const value=getComputedStyle(el,pseudo).content
        if(value.startsWith('"'))values.push(value.slice(1,-1))
      }
      if(!el.matches('button,a,h1,h2,.panel,#speech,.air-meter,.bank'))continue
      if(box.left>=-2&&box.right<=innerWidth+2&&box.top>=-2&&box.bottom<=innerHeight+2)continue
      let scrollX=false,scrollY=false
      for(let par=el.parentElement;par&&par!==document.body;par=par.parentElement){
        const s=getComputedStyle(par)
        if(/^(auto|scroll)$/.test(s.overflowY)&&par.scrollHeight>par.clientHeight)scrollY=true
        if(/^(auto|scroll)$/.test(s.overflowX)&&par.scrollWidth>par.clientWidth)scrollX=true
      }
      if((!scrollX&&(box.left< -2||box.right>innerWidth+2))||(!scrollY&&(box.top< -2||box.bottom>innerHeight+2)))
        clipped.push((el.dataset.do||el.id||el.tagName)+' '+[box.x,box.y,box.width,box.height].map(Math.round).join(','))
    }
    return {copy:values.filter(Boolean).join('\n'),clipped,firstFrame:trace?.firstFrame as number|undefined,
      stage:'__dig' in window||!!document.querySelector('.stage-switch,.jumpkeys,.stage-flag,[data-do="tab-stage"]')}
  },atFirstFrame)
  if(!result)return false
  if(result.firstFrame&&!proof.firstPlayableMs)proof.firstPlayableMs=result.firstFrame
  assertCopy(proof.name+'-'+label+'.rendered',result.copy)
  assert.ok(!result.stage,'Private controls on '+label)
  assert.ok(!result.clipped.length,'Clipped on '+label+' '+result.clipped.join(', '))
  proof.steps.push(label)
  return true
}

export async function throttle(page:Page){
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:90,downloadThroughput:4_000_000/8,uploadThroughput:1_500_000/8,connectionType:'cellular4g'})
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await cdp.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:4})
  await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:3}))
}

/** A wedged renderer must not hold the report open. Its last confirmed
 * readiness sample and the independent driver time survive even then. */
export async function failureState(page:Page,proof:Proof,began:number){
  proof.failedAtMs=Date.now()-began
  if(page.isClosed()){proof.failureState={closed:true};return}
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    const snapshot=await Promise.race([
      page.evaluate(()=>Reflect.get(window,'lapTrace')?.snapshot()).catch(()=>null),
      new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),3500)})
    ])
    proof.failureState=snapshot||{unavailable:true}
    if(snapshot?.firstFrame&&!proof.firstPlayableMs)proof.firstPlayableMs=snapshot.firstFrame
    if(snapshot?.firstHit&&!proof.firstHitMs)proof.firstHitMs=snapshot.firstHit
  }finally{clearTimeout(timer)}
}

export async function observe(page:Page,origin:string,proof:Proof,reload=false){
  const fail=(message:string)=>proof.errors.push(message)
  page.on('pageerror',err=>fail('page '+safeError(err)))
  page.on('crash',()=>fail('renderer crash'))
  page.on('popup',()=>fail('unexpected popup'))
  page.on('download',()=>fail('unexpected download'))
  page.on('console',m=>{
    if(['error','assert'].includes(m.type()))fail('console '+safeError(m.text()))
    if(m.type()==='warning'&&proof.warnings.length<24)proof.warnings.push(safeError(m.text()))
  })
  page.on('request',r=>{
    const url=new URL(r.url())
    if(!/^https?:$/.test(url.protocol))return
    if(url.origin!==origin)fail('unexpected external resource')
    if(reload)proof.reloadRequests++
    else proof.requests++
    if(url.pathname.startsWith('/api/'))proof.apiRequests++
  })
  const path=(s:string)=>safeError(new URL(s).pathname)
  page.on('requestfailed',r=>fail('failed '+path(r.url())+' '+safeError(r.failure()?.errorText)))
  page.on('response',res=>{if(res.status()>=400)fail('HTTP '+res.status()+' '+path(res.url()))})
  // Even if an operator enables spending mid-run, writes other than the
  // anonymous session count and read-only replay lookup must stay blocked.
  await page.route(/\/api\//i,async route=>{
    const request=route.request(),u=new URL(request.url())
    const read=request.method()==='GET'||request.method()==='HEAD'
    const offlineSpeech=u.hostname==='127.0.0.1'&&u.pathname==='/api/local-voice/play'
    const safePost=request.method()==='POST'&&(offlineSpeech||['/api/session','/api/audio/replay'].includes(u.pathname))
    if(u.origin===origin&&(read||safePost))return route.continue()
    fail('blocked API request '+path(request.url()))
    await route.abort('blockedbyclient')
  })
  await page.addInitScript({path:'scripts/first-meter.js'})
  // Plain JavaScript avoids injecting TypeScript function-name helpers into
  // the isolated browser realm when this script is launched through tsx.
  await page.addInitScript({content:`(() => {
    const frames=[],rendered=[]
    const data={frames,rendered,peak:0,firstFrame:0,firstHit:0}
    Reflect.set(window,'lapTrace',data)
    // Report only status codes and counts. No UI strings, addresses,
    // application storage or media content leave the frame observer.
    let liveAudio=null,sources=0
    if(typeof AudioContext!=='undefined'&&typeof AudioBufferSourceNode!=='undefined'){
      const target=AudioBufferSourceNode.prototype,start=target.start
      target.start=function(...args){
        const result=start.apply(this,args)
        if(this.context instanceof AudioContext){liveAudio=this.context;sources++}
        return result
      }
    }
    data.clock=()=>({state:liveAudio?.state||'none',ms:Math.round((liveAudio?.currentTime||0)*1000),sources})
    data.snapshot=()=>{
      const hud=document.getElementById('hud'),scene=document.getElementById('scene')
      const phase=hud?.dataset.phase,stamp=document.querySelector('.striker'),signal=window.firstSignal
      const known=['cold','camp','mine','return','collapse','shop','forge','fire','quench','birth','hall','vista','geode']
      const names=['first-playable','world-start','world-built','rig-ready','gpu-submitted','gpu-ready','hud-ready','dig-ready']
      const marks=Object.fromEntries(performance.getEntriesByType('mark')
        .filter(mark=>names.includes(mark.name)).map(mark=>[mark.name,Math.round(mark.startTime)]))
      return {
        atMs:Math.round(performance.now()),marks,hidden:document.hidden,firstFrame:data.firstFrame,firstHit:data.firstHit,
        phase:known.includes(phase)?phase:null,inert:hud?.inert,stamp:stamp?Number(stamp.dataset.hits):null,
        modal:!!document.querySelector('.resume-box'),fallback:!!document.querySelector('.emergency'),
        canvas:scene?[scene.width,scene.height]:null,callbacks:frames.length,draws:rendered.length,
        lastDrawMs:Math.round(lastDraw),longestMs:Math.round(rendered.reduce((n,v)=>Math.max(n,v),0)),
        clock:data.clock(),native:!!signal?.native,soundStarted:!!signal?.firstStart,soundRunning:!!signal?.running
      }
    }
    // Timestamp the accepted strike on the page. A slow driver can be busy
    // compiling shaders when the controller next asks for the current time.
    addEventListener('pointerdown',()=>{
      if(!document.querySelector('.striker[data-hits="0"]'))return
      const change=new MutationObserver(()=>{
        if(!document.querySelector('.striker[data-hits="1"]'))return
        data.firstHit=Math.round(performance.now())
        change.disconnect()
      })
      change.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-hits']})
      setTimeout(()=>change.disconnect(),10000)
    },{capture:true,once:true})
    let prev=0,lastDraw=0,started=false,announce
    data.opening=new Promise(resolve=>{announce=resolve})
    // One sample per animation tick with WebGL work on the game's canvas.
    // The renderer has multiple passes. Collapse them into a single frame.
    if(typeof WebGL2RenderingContext!=='undefined'){
      const target=WebGL2RenderingContext.prototype,clear=target.clear
      target.clear=function(mask){
        if(started&&this.canvas.id==='scene'&&prev!==lastDraw){
          if(lastDraw)rendered.push(prev-lastDraw)
          lastDraw=prev
        }
        return clear.call(this,mask)
      }
    }
    const tick=t=>{
      if(announce){
        const stamp=document.querySelector('.striker')
        if(document.querySelector('.emergency')){announce(false);announce=null}
        else if(stamp&&performance.getEntriesByName('first-playable').length&&
          stamp.getClientRects().length&&getComputedStyle(stamp).visibility==='visible'){
          data.firstFrame=Math.round(performance.now())
          announce(true)
          announce=null
        }
      }
      if(!started)started=performance.getEntriesByName('dig-ready').length>0
      if(started){
        if(prev>0)frames.push(t-prev)
        prev=t
      }
      if(frames.length%30===0){
        const heap=Reflect.get(performance,'memory')?.usedJSHeapSize
        if(heap)data.peak=Math.max(data.peak,heap)
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })()`})
  return async()=>{
    const raw=await page.evaluate(useDetail=>{
      const trace=Reflect.get(window,'lapTrace') as {frames:number[];rendered:number[];peak:number;firstFrame:number}
      const signal=Reflect.get(window,'firstSignal') as {firstStart?:number;firstTap?:number;running?:boolean;error?:number;native?:boolean}
      const gl=document.querySelector<HTMLCanvasElement>('#scene')?.getContext('webgl2')
      const details=useDetail&&gl?.getExtension('WEBGL_debug_renderer_info')
      const renderer=gl?.getParameter(details?details.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
      const marks=Object.fromEntries(performance.getEntriesByType('mark').map(e=>[e.name,Math.round(e.startTime)]))
      const sizes=(performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map(x=>x.transferSize)
      return {marks,signal,renderer,peak:trace.peak,frames:trace.rendered,callbacks:trace.frames,firstFrame:trace.firstFrame,
        transferred:sizes.reduce((n,v)=>n+(Number(v)||0),0)}
    },!proof.name.startsWith('firefox-'))
    const samples=raw.frames.filter(n=>n>0).sort((a,b)=>a-b)
    const quantile=(q:number)=>Number(samples[Math.floor((samples.length-1)*q)]?.toFixed(2))
    Object.assign(proof,{marks:raw.marks,firstPlayableMs:raw.firstFrame,renderer:raw.renderer,
      callbacks:raw.callbacks.length,sampleCount:samples.length,frameP50Ms:quantile(.50),frameP95Ms:quantile(.95),frameP99Ms:quantile(.99),
      longestMs:quantile(1),over50Ms:samples.filter(n=>n>50).length,
      peakJSBytes:raw.peak||null,resourceTimingBytes:raw.transferred||null,audio:raw.signal})
    reload=true
    return raw
  }
}

/** Aggregate resident memory sampled on the browser process and descendants.
 * Shared pages count in each process. This is distinct from the JS heap. */
export function memory(pid:number,pids:number[]){
  let peak=0,count=0,stopped=false
  const win=process.platform==='win32'
  const script='while([Console]::ReadLine() -eq "sample"){ '+
    '$ps=Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize; '+
    'foreach($p in $ps){[Console]::WriteLine("$($p.ProcessId) $($p.ParentProcessId) $($p.WorkingSetSize)")}; '+
    '[Console]::WriteLine("DONE") }'
  let text=''
  const agent=win?spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {windowsHide:true,stdio:['pipe','pipe','ignore']}):null
  if(agent?.pid)pids.push(agent.pid)
  const closed=new Promise<void>(resolve=>{
    if(!agent)return resolve()
    agent.once('close',()=>resolve())
    agent.once('error',()=>resolve())
    agent.stdin.on('error',()=>{})
    agent.stdout.on('data',part=>{
      text+=part
      if(text.includes('DONE')){
        consume(text.split('DONE')[0])
        text=''
      }
    })
  })
  function consume(data:string){
    const rows=data.trim().split(/\r?\n/).map(s=>s.trim().split(/\s+/).map(Number))
    const members=new Set([pid])
    for(let n=0;n<6;n++)for(const [child,parent] of rows)if(members.has(parent))members.add(child)
    const bytes=rows.reduce((n,[child,,size])=>n+(members.has(child)?size:0),0)*(win?1:1024)
    if(bytes){peak=Math.max(peak,bytes);count++}
  }
  let active:Promise<void>|undefined
  function sample(){
    if(stopped||active)return
    if(agent){agent.stdin.write('sample\n');return}
    active=new Promise<void>(resolve=>{
      const processList=spawn('ps',['-eo','pid=,ppid=,rss='],{stdio:['ignore','pipe','ignore'],timeout:5000})
      if(processList.pid)pids.push(processList.pid)
      let rows=''
      processList.stdout.on('data',value=>rows+=value)
      processList.on('error',()=>resolve())
      processList.on('close',code=>{
        if(!code)consume(rows)
        resolve()
      })
    }).finally(()=>active=undefined)
  }
  sample()
  const timer=setInterval(sample,3000)
  return async()=>{
    clearInterval(timer)
    stopped=true
    agent?.stdin.end()
    const kill=setTimeout(()=>agent?.kill(),3500)
    await closed
    clearTimeout(kill)
    await active
    return {browserWorkingSetPeakBytes:peak||null,memorySamples:count}
  }
}
