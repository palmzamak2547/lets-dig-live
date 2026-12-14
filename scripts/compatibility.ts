import { confirmForge } from './forge-preview.ts'
import assert from 'node:assert/strict'
import { mkdir,writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium,firefox,webkit,type Browser,type BrowserContextOptions } from 'playwright-core'
import { testOrigin } from './public-origin.ts'
import sharp from 'sharp'

process.env.LETSDIG_OFFLINE='1'
const directory=process.env.LETSDIG_MEASUREMENTS||'work/verification/compatibility'
type Engine='chrome'|'edge'|'chromium'|'firefox'|'webkit'
type Spec={engine?:Engine;w:number;h:number;scale?:number;ua?:string;touch?:boolean;slow?:boolean;turn?:[number,number];lang?:string;forge?:boolean}
const android='Mozilla/5.0 (Linux; Android 11; Pixel 4a Build/RP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36'
const apple='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const phone={w:390,h:844,touch:true,scale:2,lang:'th-TH'}
const small={...phone,w:360,h:640,scale:1.5}
const laptop={w:1366,h:768}
const suite:Record<string,Spec>={
  'native-audio':{...phone},
  'mobile-4g':{...small,slow:true,ua:android+' Line/15.7.0',forge:true},
  chrome:{w:1920,h:1080,forge:true},edge:{...laptop,engine:'edge'},chromium:{...laptop,engine:'chromium'},
  firefox:{...laptop,engine:'firefox'},webkit:{...laptop,engine:'webkit'},
  mac:{w:1512,h:902,scale:2,ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'},
  linux:{...laptop,ua:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'},
  tablet:{w:1024,h:1366,touch:true,scale:2,turn:[1366,1024],ua:'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'},
  fold:{...small,w:344,h:882,turn:[884,790],ua:android},
  split:{...laptop,turn:[595,768]},
  android:{...phone,ua:android.replace('; wv','').replace('Version/4.0 ',''),turn:[844,390]},
  ios17:{...small,ua:apple.replace('18_5','17_7').replace('Mobile/','Version/17.7 Mobile/')+' Safari/604.1'},
  ios18:{...phone,ua:apple.replace('Mobile/','Version/18.5 Mobile/')+' Safari/604.1',turn:[844,390]},
  ios26:{...phone,w:402,h:874,ua:apple.replace('18_5','26_0').replace('Mobile/','Version/26.0 Mobile/')+' Safari/604.1'},
  line:{...small,ua:android+' Line/15.7.0'},
  facebook:{...phone,ua:android+' [FB_IAB/FB4A;FBAV/511.0.0.34.75;]'},
  instagram:{...phone,ua:apple+' Instagram 365.0.0.0.0 (iPhone14,5; iOS 18_5; en_US)'},
  tiktok:{...small,ua:android+' musical_ly_40.0.0 JsSdk/2.0 TikTok 40.0.0'},
  x:{...phone,ua:apple+' Twitter for iPhone/10.90'},
  'android-view':{...small,ua:android,turn:[640,360]},
  'ios-view':{...phone,ua:apple,turn:[844,390]},
}
const requested=process.argv.slice(2)
const cases=requested.length?requested:Object.keys(suite)
for(const k of cases)assert.ok(Object.hasOwn(suite,k),'Unknown preset')
await mkdir(directory,{recursive:true})
let browser:Browser|undefined,active:Engine|undefined
const app=await testOrigin()
const open=async(engine:Engine)=>{
  const headless=process.env.LETSDIG_SHOW!=='1'
  if(engine==='edge'||engine==='chrome')return chromium.launch({channel:engine==='edge'?'msedge':'chrome',headless,args:['--mute-audio','--no-first-run','--disable-background-networking']})
  const explicit=process.env['LETSDIG_TEST_'+engine.toUpperCase()]
  const driver={chromium,firefox,webkit}[engine]
  const executablePath=explicit||driver.executablePath()
  if(!existsSync(executablePath))throw new Error('Install '+engine+' or set LETSDIG_TEST_'+engine.toUpperCase())
  return driver.launch({headless,executablePath,...(engine==='chromium'?{args:['--mute-audio','--no-first-run']}:{}),timeout:18000})
}
let bad=0
try{
 for(const name of cases){
  const spec=suite[name],engine=spec.engine??'chrome'
  const issues:string[]=[],warnings:string[]=[]
  const meta:Record<string,unknown>={name,engine,width:spec.w,height:spec.h,dpr:spec.scale||1,viewportEmulation:true,uaEmulation:!!spec.ua,
    touch:!!spec.touch,rotate:spec.turn,slow:spec.slow,issues,warnings}
  const counts=new Map<string,number>()
  const before=app.stats()
  let step='launch'
  try{
    if(!browser||active!==engine){
      await browser?.close()
      browser=undefined
      browser=await open(engine)
      active=engine
    }
    meta.version=browser.version()
    const options:BrowserContextOptions={viewport:{width:spec.w,height:spec.h},locale:spec.lang||'en-US',
      hasTouch:!!spec.touch,deviceScaleFactor:spec.scale||1,ignoreHTTPSErrors:true,
      ...(spec.ua?{userAgent:spec.ua}:{}),...(spec.touch?{isMobile:true}:{})}
    const p=await browser.newPage(options)
    try{
      p.setDefaultTimeout(8500)
      const wait=(ms:number)=>p.waitForTimeout(ms)
      const press=async(selector:string,ms=30)=>{
        const el=p.locator(selector)
        if(spec.touch)await el.tap()
        else await el.click()
        if(ms)await wait(ms)
      }
      const hit=async(x:number,y:number)=>spec.touch?p.touchscreen.tap(x,y):p.mouse.click(x,y)
      const action=(id:string,ms=30)=>press('#panel [data-do="'+id+'"]',ms)
      const phase=(value:string)=>p.waitForSelector('#hud:not([inert])[data-phase="'+value+'"]',{timeout:15000})
      p.on('pageerror',e=>issues.push('page '+e.message.slice(0,145)))
      p.on('console',m=>{
        if(m.type()==='warning')warnings.push(m.text().slice(0,380))
        if(['error','assert'].includes(m.type()))issues.push(m.text().slice(0,145))
      })
      p.on('popup',()=>issues.push('popup'))
      p.on('download',()=>issues.push('download'))
      p.on('crash',()=>issues.push('renderer crash'))
      p.on('requestfailed',r=>issues.push('failure '+new URL(r.url()).pathname+' '+r.failure()?.errorText))
      p.on('request',r=>{
        if(!/^https?:/.test(r.url()))return
        const u=new URL(r.url())
        if(u.origin!==app.origin)issues.push('external fetch')
        if(!u.pathname.startsWith('/api/')&&!r.headers().range)counts.set(u.pathname,1+(counts.get(u.pathname)||0))
      })
      p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+new URL(r.url()).pathname)})
      if(spec.slow){
        const c=await p.context().newCDPSession(p)
        await c.send('Network.enable')
        await c.send('Network.setCacheDisabled',{cacheDisabled:true})
        await c.send('Network.emulateNetworkConditions',{offline:false,latency:90,downloadThroughput:4_000_000/8,uploadThroughput:1_500_000/8,connectionType:'cellular4g'})
        await c.send('Emulation.setCPUThrottlingRate',{rate:4})
        await c.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:4})
        await p.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:3}))
      }
      if(name==='native-audio')await p.addInitScript('delete window.AudioContext;delete window.OfflineAudioContext')
      await p.addInitScript({path:'scripts/first-meter.js'})
      step='entry'
      await p.goto(app.origin+'/?stage=1&qa=1',{waitUntil:'domcontentloaded',timeout:23000})
      await p.waitForFunction(()=>!!document.querySelector('#first-tap,.cold-prompt,.emergency'),undefined,{timeout:20000})
      step='gestures'
      if(!await p.locator('.emergency').count()){
        const presses:number[]=[]
        for(let i=0;i<4;i++){
          await hit(Math.round(spec.w*.49),Math.round(spec.h*.45))
          presses.push(await p.evaluate(()=>Math.round(performance.now())))
          if(!i)Object.assign(meta,await p.evaluate(()=>({
            firstPlayable:Math.round(performance.getEntriesByName('first-playable')[0].startTime),
            firstHit:performance.now(),visibleHits:document.querySelector('.striker')?.getAttribute('data-hits'),
          })))
          await wait(spec.slow?308:205)
        }
        meta.presses=presses
      }
      step='scene'
      await p.waitForFunction(()=>performance.getEntriesByName('dig-ready').length||document.querySelector('.emergency'),null,{timeout:40000})
      const measures=await p.evaluate(()=>({
        marks:Object.fromEntries(performance.getEntriesByType('mark').map(e=>[e.name,Math.round(e.startTime)])),
        resources:(performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(t=>/glb$|\.js$|Bed\./.test(t.name)).map(t=>[new URL(t.name).pathname,Math.round(t.startTime),Math.round(t.responseEnd),t.transferSize]),
        language:document.documentElement.lang,input:document.documentElement.dataset.input,
        localQA:'__dig' in window,stageControls:!!document.querySelector('.stage-switch,.jumpkeys'),
        webgl2:typeof WebGL2RenderingContext!=='undefined',
        signal:Reflect.get(window,'firstSignal'),
      }))
      Object.assign(meta,measures)
      assert.ok(!measures.localQA&&!measures.stageControls)
      if(await p.locator('.emergency').count()){
        step='fallback'
        const text=await p.locator('.emergency').innerText()
        meta.notice=text.slice(0,150)
        assert.match(text,/WebGL/)
        await p.locator('.emergency video').evaluate(async e=>{const v=e as HTMLVideoElement;v.muted=true;await Promise.race([v.play(),new Promise((_,reject)=>setTimeout(()=>reject(Error('play timeout')),7000))])})
        await p.waitForFunction(()=>(document.querySelector('video')?.currentTime??0)>.25,undefined,{timeout:6800})
        meta.status='recording'
      }else{
        await phase('camp')
        assert.equal(measures.language,spec.lang?'th':'en')
        assert.equal(measures.input,spec.touch?'touch':'keys')
        step='dive'
        await action('dive',317)
        await phase('mine')
        await p.keyboard.press('9')
        await action('ping',448)
        await action('strike',406)
        const air=await p.locator('#air-number').textContent()
        assert.ok(Number(air)>0)
        if(spec.turn){
          await p.setViewportSize({width:spec.turn[0],height:spec.turn[1]})
          await wait(317)
          await phase('mine')
        }
        step='controls'
        await press('#bar [data-do="settings"]',240)
        await p.waitForSelector('#options .settings')
        assert.equal(await p.locator('#options .jumpkeys,#options .stage-switch,#options [data-do="tab-stage"]').count(),0)
        await press('#options [data-do="language"]',187)
        assert.notEqual(await p.locator('html').getAttribute('lang'),measures.language)
        await press('#options [data-do="resume"]',224)
        await phase('mine')
        await action('strike',302)
        const layout=await p.evaluate(()=>[...document.querySelectorAll<HTMLElement>('.mine-keys button,#air-meter,#air-number,#bar button')].flatMap(el=>{
          const b=el.getBoundingClientRect()
          const ok=!b.width||!b.height||b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1
          return ok?[]:[el.dataset.do||el.id]
        }))
        meta.layout=layout
        assert.deepEqual(layout,[])
        const screenshot=await p.screenshot({type:'jpeg',quality:82,scale:'css'})
        const stats=await sharp(screenshot).stats()
        meta.entropy=+stats.entropy.toFixed(2)
        assert.ok(stats.entropy>2,'empty or flat view')
        await writeFile(directory+'/'+name+'.jpg',screenshot)
        step='return'
        if(spec.forge)for(let i=0;i<6;i++)await action('strike',309)
        await action('climb',65)
        await phase('camp')
        assert.equal(await p.locator('.safe-summary').count(),1)
        if(spec.forge){
          step='forge'
          await action('forge',320)
          await phase('forge')
          await action('fire',140)
          await phase('fire')
          await confirmForge(p,()=>action('strike'))
          await p.waitForFunction(()=>document.querySelector('#hud')?.getAttribute('data-phase')==='birth',undefined,{timeout:17600})
          assert.ok(await p.locator('.birth-title').isVisible())
        }
        await wait(405)
        meta.status=spec.forge?'first pick':'banked'
        meta.signal=await p.evaluate(()=>Reflect.get(window,'firstSignal'))
        const signal=meta.signal as {firstStart?:number;firstTap?:number;running?:boolean;error?:number;native?:boolean}
        assert.ok(signal.firstStart&&signal.firstTap,'no audio attempt on contact')
        if(!signal.running&&signal.native&&signal.error===4&&engine==='webkit'){
          assert.match(await p.locator('#bar [data-do="mute"]').getAttribute('title')||'',/เสียงไม่ได้|unavailable/)
          meta.status='banked without audio'
        }else assert.ok(signal.running,'audio did not start on contact')
        if(spec.slow)assert.ok(Number(meta.firstPlayable)<3000&&Number(meta.firstHit)<3000,'first interaction took over three seconds')
      }
      meta.duplicates=Array.from(counts).filter(([,n])=>n>1)
      meta.staticFiles=counts.size
      meta.storage=await p.evaluate(()=>Boolean(localStorage.getItem('letsdig.story.v1')))
      if(meta.status!=='recording')assert.ok(meta.storage)
      assert.deepEqual(meta.duplicates,[])
      assert.deepEqual(issues,[])
    }catch(e){
      await p.screenshot({path:directory+'/'+name+'-failure.jpg',type:'jpeg',quality:74,scale:'css',timeout:2800}).catch(()=>{})
      throw e
    }finally{await p.context().close().catch(()=>{})}
  }catch(error){
    meta.failed=step
    meta.reason=String(error).replaceAll(app.origin,'(local)').slice(0,340)
    bad++
  }
  const after=app.stats()
  meta.served={requests:after.requests-before.requests,bytes:after.bytes-before.bytes,failed:after.failures-before.failures}
  await writeFile(directory+'/'+name+'.json',JSON.stringify(meta,null,2))
  console.log(name,meta.version,meta.failed||meta.status,meta.firstPlayable,Math.round(Number(meta.firstHit)),meta.entropy,
    'issues',issues.length,'warnings',warnings.length,meta.failed?String(meta.reason).slice(0,124):'')
 }
}finally{await browser?.close();await app.close()}
if(bad)throw Error(bad+' environment(s) need review')
