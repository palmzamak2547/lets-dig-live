import { slowStart } from './launch/slow-start.ts'
import { confirmForge } from './forge-preview.ts'
import { assertCopy } from './writing.ts'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { strToU8, zipSync } from 'fflate'
import { chromium, type Page } from 'playwright-core'
import { packDNA, sigil } from '../src/chain/codec.ts'
import { MIN_MIX, SHADE_ID, SHADE_PRICE } from '../src/core/game.ts'
import { sum } from '../src/core/dna.ts'
import { BEAT, REPLY_AT, type ForgeScore } from '../src/core/beat.ts'
import type { ChainJob, ChainState } from '../src/chain/protocol.ts'
import type { History } from '../src/core/profile.ts'

type View = {
  bend:number;landing?:number;spoils:number;jumping:boolean
  phase:string;day:string;seed:number;strikes:number;lastStrike:number;time:number;age:number;lang:string;paused:boolean;stage:boolean;attract:boolean
  lastPing:number;targeting:boolean;y:number;x:number;bag:number[];gems:number[];low:boolean;mob:{kind:number;hp:number;stun:number}|null
  display:import('../src/ui/device.ts').Device
  help:number;air:number;reserve:number;combo:number;heat:ForgeScore;firstForge:number;boot:number;latency:number
  world:{textures:number;geometries:number;programs:number;shadows:boolean;detail:number;renderer:string;light:boolean;width:number;height:number;quality:string;internalHeight:number;calls:number;triangles:number}
  audio:{muted:boolean;playing:number;spoken:{language:string;start:number;speaker:string}|null;state:string;loaded:number;expected:number;issues:string[];localVoices:number;loops:{actual:number;expected:number}[]}
  network:ChainState;history:History[];marks:unknown[];zone:number;needed:number;orePage:number;form:number;seals:number;power:number;job:ChainJob|null;name:{en:string;th:string}|null
  landmarkCount:number;light:import('../src/core/supply.ts').LightSupply
  geodes:number;stones:number;geode:import('../src/core/geode.ts').Geode|null;prize:import('../src/core/geode.ts').Opened|null;flawless:number[];guess:number
  tank:number;cap:number;helper:number;mix:number[];coins:number;stock:number[];grade:number;dna:string;boss:number;opened:boolean
}
declare global {
  interface Window {
    __dig:{view:()=>View;clock:()=>number;readFrames:()=>{frames:number[];scenes:string[];times:number[]};capture:()=>void;stop:()=>Promise<string>;pixels:()=>Promise<number[]>}
  }
}
const record=process.argv.includes('--capture')
const headed=process.argv.includes('--headed')
const lang=process.argv.includes('--en')?'en':'th'
const root='work/verification/'+(record?'rehearsal-':'checks-')+lang
const samples:Record<string,Uint8Array>={}
const captureTimes:number[]=[]
const issues:string[]=[],events:Record<string,unknown>[]=[],calls:Record<string,number>={}
const view=(page:Page)=>page.evaluate(()=>window.__dig.view())
const delay=(ms:number)=>new Promise(done=>setTimeout(done,ms))
const fail=(msg:string)=>{issues.push(msg);console.error(msg)}
async function lap(){
  process.env.LETSDIG_OFFLINE='1'
  await mkdir(root,{recursive:true})
  const [{startServer},{localTestChain}]=await Promise.all([import('../server/app.ts'),import('../tests/chain/harness.ts')])
  const local=await localTestChain()
  const app=await startServer({port:0,stage:true,chain:local.chainApi}).catch(async e=>{await local.close();throw e})
  const browser=await chromium.launch({channel:'chrome',headless:!headed,args:['--no-first-run','--disable-background-networking']}).catch(async e=>{await app.close();await local.close();throw e})
  const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  p.setDefaultTimeout(20000)
  p.on('console',m=>{if(['error','warning','assert'].includes(m.type()))fail(m.type()+' in browser. '+m.text().slice(0,230))})
  p.on('pageerror',e=>fail('Page exception. '+e.message))
  p.on('response',r=>{if(r.status()>=400)fail(r.status()+' '+r.url().slice(0,160))})
  p.on('request',r=>{
    const url=new URL(r.url())
    if(url.protocol.startsWith('http') && url.origin!==app.origin)fail('External request '+url.origin)
    if(url.pathname.startsWith('/api/')) {
      calls[url.pathname]=(calls[url.pathname]??0)+1
      if(['/api/audio/birth','/api/audio/echo'].includes(url.pathname))fail('Generation route called during offline test')
    }
  })
  const press=(code:string)=>p.keyboard.press(code)
  const step=async(code:string,wait=0)=>{await press(code);if(wait)await delay(wait)}
  const phase=async(value:string,timeout=7500)=>{await p.waitForFunction(v=>window.__dig?.view().phase===v,value,{timeout})}
  const enter=async(stage:boolean)=>{
    await p.goto(app.origin+'/?qa=1&stage='+Number(stage)+'&lang='+lang)
    await p.locator('.cold-prompt').waitFor()
    await p.waitForFunction(()=>{
      const {audio,network}=window.__dig.view()
      return network.status!=='checking' && audio.expected>0 && audio.loaded===audio.expected
    })
  }
  const checkScreen=async(label:string)=>{
    const copy=await p.evaluate(()=>{
      const values=[document.title,document.querySelector<HTMLMetaElement>('meta[name=description]')?.content,document.body.innerText]
      for(const el of document.querySelectorAll<HTMLElement>('[title],[aria-label],[aria-description],[alt],[placeholder],button,li')){
        if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue
        for(const key of ['title','aria-label','aria-description','alt','placeholder'])values.push(el.getAttribute(key)??'')
        for(const pseudo of ['::before','::after','::marker']){
          const value=getComputedStyle(el,pseudo).content
          if(value.startsWith('"'))values.push(value.slice(1,-1))
        }
      }
      return values.filter(Boolean).join('\n')
    })
    const file=root+'/'+label+'.rendered'
    samples[label+'.rendered']=strToU8(copy)
    assertCopy(file,copy)
  }
  const capture=async(label:string,wait=0)=>{
    if(wait)await delay(wait)
    const state=await view(p)
    const pixels=state.phase!=='cold' || state.strikes ? await p.evaluate(()=>window.__dig.pixels()):[]
    if(pixels.length && state.phase!=='collapse' && state.phase!=='cold')assert.ok(pixels[0]>4,label+' blank frame')
    const over=await p.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('button,a,h1,h2,.panel,#speech,.air-meter,.bank')).filter(el=>{
      const r=el.getBoundingClientRect()
      return r.width>0 && r.height>0 && getComputedStyle(el).visibility!=='hidden' && !el.closest('[hidden]') && (r.left< -2 || r.right>innerWidth+2 || r.top< -2 || r.bottom>innerHeight+2)
    }).map(el=>el.getAttribute('data-do')||el.className).slice(0,8))
    assert.deepEqual(over,[],label+' off screen '+over.join(','))
    await checkScreen(label)
    events.push({label,clock:+state.time.toFixed(2),phase:state.phase,floor:state.y,air:+state.air.toFixed(1),pixels})
    if(record){
      const t=performance.now()
      samples[label+'.png']=await p.screenshot({timeout:8000})
      captureTimes.push(performance.now()-t)
    }
  }
  const beat=async (target?:number)=>{
    await p.waitForFunction(({b,t})=>{
      const v=window.__dig.view()
      return t===null ? Math.abs((v.time+.016)/b-Math.round((v.time+.016)/b))<.064 : v.time>=t-.036
    },{b:BEAT,t:target??null},{timeout:7500})
    await press('Space')
  }
  const cold=async(art:boolean)=>{
    for(let i=1;i<=4;i++){
      await press('Space')
      if(art && i<4)await capture('0'+i+'-strike',record?93:355)
      else if(i<4)await delay(art?410:192)
    }
    await phase('camp')
  }
  let result:Record<string,unknown>={}
  try{
    await enter(true)
    const initial=await view(p)
    console.log('Chrome',browser.version(),'using',initial.world.renderer)
    console.log('Ready',Math.round(initial.boot),'ms with',initial.audio.loaded,'clips and',initial.audio.localVoices,'OS voices')
    assert.equal(initial.network.status,'online')
    assert.equal(initial.network.hall?.totalPicks,0)
    assert.equal(initial.network.hall?.totalDives,0)
    assert.deepEqual(initial.audio.issues,[])
    assert.equal(initial.audio.loops.length,12)
    for(const l of initial.audio.loops)assert.equal(l.actual,l.expected)
    if(record)await p.evaluate(()=>window.__dig.capture())
    await capture('00-cold')
    await cold(true)
    await capture('04-title',record?1510:610)
    await step('l')
    assert.equal((await view(p)).lang,lang==='en'?'th':'en')
    await step('l')
    await step('Space')
    await phase('mine')
    await capture('05-meet',record?2890:367)
    if(!record){
      assert.equal(await p.locator('[data-do="jump"] kbd').textContent(),'E')
      await press('j')
      assert.equal((await view(p)).jumping,false)
      await press('e')
      assert.equal((await view(p)).jumping,true)
      await p.waitForFunction(()=>!window.__dig.view().jumping)
      await p.setViewportSize({width:390,height:844})
      await capture('05-narrow',300)
      await p.setViewportSize({width:1920,height:1080})
      await delay(220)
    }
    await step('q')
    await capture('06-ping',551)
    await p.locator('#scene').click({position:{x:957,y:609}})
    await delay(332)
    assert.equal((await view(p)).y,0)
    assert.ok(await p.locator('#rock-health').isVisible())
    for(let i=0;i<14 && (await view(p)).y<3;i++)await step('s',377)
    assert.ok((await view(p)).mob)
    await capture('07-shade',607)
    await p.waitForFunction(()=>window.__dig.view().time-window.__dig.view().lastPing>3.7)
    assert.ok(await p.locator('[data-do="ping"]').isDisabled())
    const previousPing=(await view(p)).lastPing
    await press('q')
    const afterPing=await view(p)
    assert.equal(afterPing.lastPing,previousPing)
    // A shade recoils for 0.75s after contact even without a sonar stun.
    assert.ok(afterPing.mob!.stun<=afterPing.time+.75)
    await p.waitForFunction(()=>window.__dig.view().targeting)
    await beat()
    if ((await view(p)).mob) {await delay(280);await beat()}
    assert.equal((await view(p)).mob,null)
    await capture('08-mined',226)
    await step('5')
    await p.waitForFunction(()=>window.__dig.view().low)
    await capture('09-low',record?1754:311)
    assert.ok((await view(p)).air>(await view(p)).reserve)
    await press('r')
    await phase('camp')
    const bank=await view(p)
    assert.equal(bank.history[0].lost,false)
    assert.ok(bank.history[0].assisted)
    assert.ok(sum(bank.stock)>=MIN_MIX)
    await capture('10-banked',412)
    await press('t')
    await phase('shop')
    await capture('11-shop',record?900:341)
    await p.locator('[data-do="skills"]').click()
    await capture('11-passives',235)
    await p.locator('.skills-panel [data-do="back"]').click()
    await p.locator('[data-do="sell"]').click()
    assert.ok((await view(p)).coins>0)
    assert.equal(await p.locator('#purchase.profit b').innerText(),lang==='th'?'รวยไม่ไหวแล้ว!':'We’re rich!')
    await capture('12-sale',record?631:105)
    // Surplus preserves the only core. Explicitly trade it to afford the first tank.
    const purse=(await view(p)).coins
    await p.locator('[data-do="sell-'+SHADE_ID+'"]').click()
    assert.equal((await view(p)).coins,purse+SHADE_PRICE)
    await press('u')
    assert.equal((await view(p)).tank,1)
    await step('6',121)
    await press('e')
    assert.equal((await view(p)).helper,1)
    await press('f')
    await phase('forge')
    await capture('13-crucible',record?1055:358)
    const before=(await view(p)).mix
    await p.locator('.icon-btn[data-do="add-0"]').click()
    assert.equal((await view(p)).mix[0],before[0]+1)
    await press('Space')
    await phase('fire')
    assert.ok(await p.locator('#hud[data-score="3"] #fire-cue').isVisible())
    await capture('13-preview',640)
    await confirmForge(p)
    const {heat,coins:beforeHammer}=await view(p)
    await capture('14-fire',record?141:75)
    for(let i=0;i<4;i++)await beat(heat.start+i*BEAT)
    await capture('15-listen',record?1520:794)
    for (const n of heat.pattern)await beat(heat.start+(REPLY_AT+n)*BEAT)
    await phase('quench')
    await capture('16-quench',681)
    await phase('birth')
    const born=await view(p)
    assert.equal(born.coins,beforeHammer+born.heat.results.filter(n=>n===2).length)
    assert.ok(born.grade>=3,'Expected rhythmic forging success. Got '+JSON.stringify(born.heat))
    await capture('17-birth',record?1451:680)
    const shares=await p.locator('.recipe .resource').allTextContents()
    assert.equal(sum(shares.map(value=>Number.parseInt(value,10))),100,'Displayed alloy total')
    await press('n')
    const rerolled=await view(p)
    assert.notDeepEqual(rerolled.name,born.name)
    assert.equal(rerolled.dna,born.dna)
    // A jump prepares the boss challenge. The grade and break below are played by real keypresses.
    await step('9',356)
    await capture('18-motherlode',337)
    for(let i=0;i<12 && (await view(p)).phase==='mine';i++){
      await beat()
      await delay(282)
    }
    await phase('vista')
    await capture('19-reveal',record?2490:1120)
    assert.equal((await view(p)).opened,true)
    await press('Space')
    await phase('camp')
    await press('p')
    await phase('birth')
    const beforeTx=await view(p)
    assert.equal(beforeTx.dna,rerolled.dna,'Boss shortcut must carry the pick we forged')
    assert.deepEqual(beforeTx.name,rerolled.name)
    await press('e')
    await p.waitForFunction(()=>window.__dig.view().job?.status==='confirmed')
    await press('e')
    await press('n')
    const confirmed=await view(p)
    assert.equal(confirmed.job?.status,'confirmed')
    assert.equal(confirmed.name?.en,beforeTx.name?.en)
    assert.ok(confirmed.job?.receipt?.block)
    await p.locator('.qr img').waitFor()
    await capture('20-local-receipt',425)
    await press('h')
    await phase('hall')
    await p.locator('[data-do="play-0"]').waitFor()
    await p.locator('[data-do="play-0"]').click()
    await capture('21-local-hall',257)
    await p.waitForSelector('.listening-stand[data-source="pick"]')
    assert.equal(await p.locator('.stand-title h2').textContent(),confirmed.name![lang])
    await p.waitForSelector('.stand-notes .sounding',{timeout:3200})
    const chain=(await local.hall.read(0)).hall!
    assert.equal(chain.totalDives,0)
    assert.equal(chain.totalMarkers,0)
    assert.equal(chain.totalFirsts,0)
    assert.equal(chain.totalPicks,1)
    assert.equal(packDNA(chain.picks[0].dna),confirmed.dna)
    assert.match(sigil(chain.picks[0].dna),/^<svg/)
    await p.locator('[data-do="archive"]').click()
    await capture('21-records',290)
    await p.locator('[data-do="archive"]').click()
    const timed=(await view(p)).time
    if(record){
      const base64=await p.evaluate(()=>window.__dig.stop())
      samples['master.webm']=Buffer.from(base64,'base64')
    }
    console.log('Stage lap',Math.round(timed*10)/10,'game seconds, local mint block',confirmed.job?.receipt?.block,'with no assisted record')
    assert.ok(timed<180)
    local.setOffline(true)
    await enter(true)
    await step('1')
    await step('h')
    await phase('hall')
    const cached=await view(p)
    assert.equal(cached.network.status,'offline')
    assert.equal(cached.network.hall?.cached,true)
    assert.equal(cached.network.lastEtch?.cached,true)
    await p.locator('.qr img').waitFor()
    await capture('22-local-cached',347)
    await step('5',624)
    // Stay underground to test a real collapse. A boarded lift cannot fail.
    await p.waitForFunction(()=>window.__dig.view().phase==='collapse',undefined,{timeout:24000})
    assert.equal((await view(p)).air,0)
    await capture('23-collapse',846)
    await phase('camp')
    const failed=await view(p)
    assert.equal(failed.marks.length,1)
    assert.equal(failed.history[0].lost,true)
    assert.ok(failed.history[0].bonus>=1)
    await step('Escape',111)
    assert.ok((await view(p)).paused)
    await capture('24-pause')
    for(const tab of ['picture','sound','play','save','stage']){
      await p.locator('[data-do="tab-'+tab+'"]').click()
      await checkScreen('24-'+tab)
    }
    await step('Escape')
    await step('0')
    await phase('cold')
    assert.equal((await view(p)).strikes,0)
    local.setOffline(false)
    await p.setViewportSize({width:1280,height:720})
    await enter(false)
    await cold(false)
    await step('Space')
    await phase('mine')
    await step('q',701)
    await capture('25-normal-mine')
    for(let i=0;i<9 && (await view(p)).y<2;i++)await step('s',411)
    assert.ok(sum((await view(p)).bag)>=2)
    await step('r')
    await phase('camp')
    await p.waitForFunction(()=>!!window.__dig.view().network.lastDive)
    const normal=await view(p)
    assert.ok(!normal.history[0].assisted)
    const observed=(await local.hall.read(0)).hall!
    assert.equal(observed.totalDives,1)
    assert.equal(observed.totalMarkers,1)
    assert.equal(observed.markers[0].lost,false)
    assert.equal(observed.markers[0].floor,1)
    assert.equal(observed.totalFirsts,0)
    assert.equal(observed.dives[0].floor,1)
    assert.equal(observed.totalPicks,1)
    await capture('26-normal-record',399)
    await step('/',296)
    await p.locator('[data-do="tab-save"]').click()
    await capture('27-save',253)
    await step('Escape',300)
    await step('c',551)
    await capture('28-echo',226)
    await step('Escape',155)
    await step('h',500)
    await capture('29-hall',452)
    await p.locator('[data-do="archive"]').click()
    await capture('30-markers',405)
    console.log('Recall, collapse, restored queue and unassisted local dive verified.')
    result={initial:initial.world,browser:browser.version(),loadMs:initial.boot,audio:initial.audio,lapSeconds:timed,
      chain:'isolated local Anvil',testReceipt:confirmed.job?.receipt?.block,testDive:normal.network.lastDive?.block}
    assert.deepEqual(issues,[],'No browser errors, warnings or remote requests')
    if(!record){
      await p.close()
      await slowStart(browser,app.origin,lang)
    }
  }catch(e){
    if(!p.isClosed())await p.screenshot().then(bytes=>{samples['failure.png']=bytes}).catch(()=>{})
    const s=await view(p).catch(()=>null)
    if(s)console.log('Last state',s.phase,s.time,s.y,s.air,s.network.status,s.audio.issues)
    throw e
  }finally{
    await browser.close()
    await app.close()
    await local.close()
    samples['run.json']=strToU8(JSON.stringify({result,events,calls,issues,captureTimes},null,2))
    await writeFile(root+'/pass.zip',zipSync(samples,{level:record?0:4}))
    console.log(Object.keys(samples).filter(name=>name.endsWith('.rendered')).length,'screen texts checked in',root+'/pass.zip')
  }
}
await lap()
