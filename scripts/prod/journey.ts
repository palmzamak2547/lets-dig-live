import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import { observe,readScreen,throttle,type Case,type Proof } from './evidence.ts'
import { deep } from './deep.ts'

type Archive=(label:string,image:Buffer)=>void
export type Seat={profile:string;phase:string;hall?:string}
export type Replay={record?:Record<string,Seat>;focus?:string;seat?:Seat;first?:boolean}

export async function play(page:Page,spec:Case,url:string,proof:Proof,finish:()=>Promise<{
  signal:{running?:boolean;firstStart?:number;native?:boolean;error?:number};firstFrame:number;frames:number[]
}>,archive:Archive|undefined,replay:Replay){
  const slow=spec.slow
  page.setDefaultTimeout(16000)
  const wait=(ms:number)=>page.waitForTimeout(ms)
  const phase=async(name:string,timeout=28000)=>{
    proof.at='enter '+name
    // Check the displayed HUD in the page, including intermediate phases
    // shorter than a round trip through a software-rendered browser.
    const ready=await page.waitForFunction(expected=>{
      const hud=document.getElementById('hud')
      if(!hud||hud.hasAttribute('inert')||hud.dataset.phase!==expected)return false
      const box=hud.getBoundingClientRect()
      return !!box.width&&!!box.height&&getComputedStyle(hud).visibility==='visible'
    },name,{timeout,polling:35})
    await ready.dispose()
  }
  const press=async(selector:string,key?:string)=>{
    proof.at='press '+selector
    const control=page.locator(selector)
    if(spec.phone)await control.tap()
    else if(key)await page.keyboard.press(key)
    else await control.click()
  }
  const act=(id:string,key?:string)=>press('#panel [data-do="'+id+'"]',key)
  const snap=async(label:string,ms=0)=>{
    if(ms)await wait(ms)
    proof.at=label
    await readScreen(page,label,proof)
    if(replay.record){
      // Only a local, keyless game is eligible. Retain the actual unmodified
      // progress checkpoint. Never export browser storage or a guest key.
      const saved=await page.evaluate(()=>{
        const profile=localStorage.getItem('letsdig.story.v1')
        if(!profile)return null
        const hall=localStorage.getItem('letsdig.hall.v1')
        const phase=document.getElementById('hud')?.dataset.phase||''
        const savedPhase=JSON.parse(profile).resume?.[1]?.[3]?.phase||'camp'
        if(phase!==savedPhase)return null
        const cache=JSON.parse(hall||'{}')
        const offline=hall&&!cache.contract&&!/signature|privateKey|secret/i.test(hall)
        return {profile,phase,hall:offline?JSON.stringify({jobs:cache.jobs}):undefined}
      })
      if(saved&&saved.phase)replay.record[label]=saved
    }
    if(archive&&!(slow&&['cold','contact'].includes(label))){
      const start=performance.now()
      const image=await page.screenshot({type:'jpeg',quality:80,scale:'css'})
      proof.captureMs??=Math.round(performance.now()-start)
      archive(label,image)
    }
  }
  const resume=async()=>{
    await press('.resume-box button')
    await page.locator('.resume-box').waitFor({state:'detached'})
  }
  const openSettings=async()=>{
    await press('#bar [data-do="settings"]')
    await page.locator('#options .settings').waitFor()
  }
  const settingsTab=async(id:string)=>{
    const tab='#options [data-do="'+id+'"]'
    await press(tab)
    await page.locator(tab+'[aria-pressed="true"]').waitFor()
  }
  const switchLanguage=async(language:Case['lang'])=>{
    await press('#options [data-do="language"]')
    await page.locator('html[lang="'+language+'"]').waitFor()
  }
  const askEcho=async()=>{
    if(spec.phone&&!await page.locator('#bar [data-do="radio"]').isVisible()){
      await openSettings()
      await press('#options [data-do="radio"]')
    }else await press('#bar [data-do="radio"]','c')
    const response=page.locator('#radio #response')
    const first=await response.innerText()
    await press('#radio [data-ask="memory"]')
    await page.waitForFunction(before=>document.querySelector('#radio #response')?.textContent!==before,first)
    assert.ok((await response.innerText()).trim().length>1,'Missing local reply')
    assert.equal(await page.locator('#voice-link:visible').count(),0,'Public radio must remain local')
  }
  const listen=async()=>{
    await page.locator('.listening-stand[data-source="device"]').waitFor()
    const notes=page.locator('.stand-notes [data-note]')
    await notes.first().waitFor()
    const expected=await notes.evaluateAll(items=>items.map(item=>item.getAttribute('data-note')!))
    assert.ok(expected.length,'Empty ore signature')
    const title=await page.locator('#bar [data-do="mute"]').getAttribute('title')
    if(/เสียงไม่ได้|unavailable/.test(title||'')){
      await act('sound-pick','q')
      await notes.first().waitFor()
      proof.hallNotes={expected,captions:true}
      return
    }
    // The sound engine adopts the new scene on a frame. On a busy
    // software driver, seeing the Hall panel can precede that frame.
    const sample=await page.evaluate(()=>Reflect.get(window,'lapTrace').rendered.length as number)
    await page.waitForFunction(n=>Reflect.get(window,'lapTrace').rendered.length>n,sample)
    // A single ore lights for 420 ms. Playwright retries a locator at up
    // to 500 ms intervals, so arm a DOM observer before the real strike.
    const watcher=await page.evaluateHandle(count=>{
      const trace=Reflect.get(window,'lapTrace')
      const heard=new Set<string>()
      const before=trace.clock()
      const frames=trace.rendered.length
      let observer!:MutationObserver
      const playback=new Promise<void>(resolve=>{
        observer=new MutationObserver(changes=>{
          for(const {target} of changes){
            if(!(target instanceof HTMLElement)||!target.matches('.stand-notes [data-note].sounding'))continue
            if(target.getClientRects().length&&getComputedStyle(target).visibility!=='hidden')heard.add(target.dataset.note!)
          }
          if(heard.size===count)resolve()
        })
        observer.observe(document.getElementById('panel')!,{subtree:true,attributes:true,attributeFilter:['class']})
      })
      return {before,frames,heard,observer,playback}
    },expected.length)
    try{
      await act('sound-pick','q')
      proof.at='Hall notes'
      // Start the deadline after Playwright has delivered the real input,
      // not while the button may still be scrolling or becoming stable.
      const {actual,...clock}=await watcher.evaluate(async data=>{
        const trace=Reflect.get(window,'lapTrace')
        let timer:number|undefined
        try{
          await Promise.race([data.playback,new Promise<void>(resolve=>{timer=window.setTimeout(resolve,12000)})])
          return {actual:[...data.heard],before:data.before,after:trace.clock(),draws:trace.rendered.length-data.frames}
        }finally{
          window.clearTimeout(timer)
          data.observer.disconnect()
        }
      })
      proof.hallNotes={expected,actual}
      proof.hallClock=clock
      if(!actual.length&&clock.after.ms===clock.before.ms)throw Error('Hall audio clock did not advance')
      assert.deepEqual(actual,expected,'Timed ore responses in Hall')
    }finally{await watcher.dispose()}
  }
  const enter=async()=>{
    proof.at='open'
    await page.goto(url,{waitUntil:'commit',timeout:30000})
    const started=performance.now()
    if(slow){
      proof.at='cold'
      if(!await readScreen(page,'cold',proof,true))return
    }else{
      await page.locator('.striker, .emergency').first().waitFor({timeout:30000})
      if(await page.locator('.emergency').count())return
      await snap('cold')
    }
    if(replay.focus==='cold')return
    for(let i=0;i<4;i++){
      proof.at='strike '+(i+1)
      const {width,height}=page.viewportSize()!
      const x=Math.round(width*.49),y=Math.round(height*.45)
      if(spec.phone)await page.touchscreen.tap(x,y)
      else if(!i)await page.mouse.click(x,y)
      else await page.keyboard.press('Space')
      if(i===0){
        await page.locator('.striker[data-hits="1"]').waitFor()
        const hit=await page.evaluate(()=>{
          const trace=Reflect.get(window,'lapTrace')
          return {accepted:trace.firstHit as number,first:trace.firstFrame as number,confirmed:Math.round(performance.now())}
        })
        assert.ok(hit.accepted>0&&hit.accepted<=hit.confirmed,'Unobserved first strike')
        if(hit.first)proof.firstPlayableMs=hit.first
        proof.firstHitMs=hit.accepted
        proof.firstHitConfirmedMs=hit.confirmed
        await snap('contact')
        if(replay.focus==='contact')return
      }else if(i<3){
        const accepted=await page.waitForFunction(n=>{
          const strike=document.querySelector<HTMLElement>('.striker')
          return Number(strike?.dataset.hits)===n||!!document.querySelector('.emergency')
        },i+1,{timeout:38000,polling:30})
        await accepted.dispose()
      }
      if(i<3)await wait(slow?304:225)
    }
    proof.at='world handoff'
    const transition=await page.waitForFunction(()=>{
      if(!performance.getEntriesByName('dig-ready').length&&!document.querySelector('.emergency'))return false
      return Reflect.get(window,'lapTrace').snapshot()
    },undefined,{timeout:38000,polling:35})
    proof.handoffMs=Math.round(performance.now()-started)
    const state=await transition.jsonValue()
    await transition.dispose()
    proof.bootState=state
    if(state.firstFrame)proof.firstPlayableMs=state.firstFrame
  }
  if(replay.focus&&replay.seat&&replay.seat.phase!=='camp'){
    await page.goto(url,{waitUntil:'commit'})
    if(replay.focus==='resume'){
      await page.locator('.resume-box').waitFor({timeout:30000})
      await snap('resume')
      return
    }
    await resume()
    await phase(replay.seat.phase)
  }else await enter()
  if(await page.locator('.emergency').count()){
    proof.at='fallback'
    const film=page.locator('.emergency video')
    assert.equal(await film.count(),1)
    await snap('recording')
    await film.evaluate(v=>{const m=v as HTMLVideoElement;m.muted=true;void m.play().catch(()=>{})})
    await page.waitForFunction(()=>(document.querySelector('video')?.currentTime??0)>.25,undefined,{timeout:7500})
    proof.recordingPlayed=true
    throw Error('Fallback film played. Interactive lap unavailable.')
  }
  if(replay.focus){
    if(replay.focus==='cold'||replay.focus==='contact')return
    if(!replay.seat||replay.seat.phase==='camp')await phase('camp')
    if(replay.focus==='echo')await askEcho()
    if(replay.focus==='settings'||replay.focus==='other-language'||replay.focus.startsWith('tab-')){
      await openSettings()
      if(replay.focus.startsWith('tab-'))await settingsTab(replay.focus)
      if(replay.focus==='other-language')await switchLanguage(spec.lang==='th'?'en':'th')
    }
    const landmark:Record<string,string>={
      pump:'#hud[data-score="0"]',listen:'#hammer-track.listening',reply:'#hud[data-score="2"]',
      queued:'.etch-pending',restored:'.etch-pending','kept-pick':'.etch-pending',
      archive:'.hall.archive',hall:'.hall .pending',bank:'.safe-summary:not(:has(.red))',
      recovered:'.safe-summary .red',motherlode:'#bossbar:not([hidden])',low:'#urgent:not([hidden])'
    }
    const selector=landmark[replay.focus]
    if(selector)await page.locator(selector).first().waitFor({timeout:3200})
    await snap(replay.focus,['pump','listen','reply','return','quench','collapse'].includes(replay.focus)?119:370)
    if(replay.focus==='hall')await listen()
    return
  }
  await phase('camp',45000)
  proof.at='camp input'
  const device=await page.evaluate(()=>({lang:document.documentElement.lang,input:document.documentElement.dataset.input}))
  assert.equal(device.lang,spec.lang,'Wrong document language')
  assert.equal(device.input,spec.phone?'touch':'keys','Wrong default input')
  await snap('camp',410)
  await act('dive','Space')
  await phase('mine')
  await snap('dive',388)
  await act('ping','q')
  await snap('ping',431)
  assert.ok(Number(await page.locator('#air-number').textContent())>0,'No oxygen')
  await openSettings()
  await snap('settings',303)
  await switchLanguage(spec.lang==='th'?'en':'th')
  await snap('other-language',150)
  await switchLanguage(spec.lang)
  for(const tab of ['picture','sound','play','save']){
    await settingsTab('tab-'+tab)
    await snap('tab-'+tab,184)
  }
  await press('#options [data-do="resume"]')
  await phase('mine')
  let ore=0
  const opening:{ore:number;air:number;cost:number;ping:boolean}[]=[]
  proof.opening=opening
  for(let i=0;i<17;i++){
    await act('strike','Space')
    await wait(352)
    const gauge=await page.evaluate(()=>({
      ore:[...document.querySelectorAll('.haul [id^="ore"]')].reduce((n,el)=>n+Number(el.textContent),0),
      air:Number(document.getElementById('air-number')?.textContent),
      cost:parseInt(document.getElementById('cost')?.textContent??'',10),
      ping:!!document.querySelector('.mine-keys [data-do="ping"]:enabled')
    }))
    assert.ok(gauge.air>0&&Number.isFinite(gauge.cost),'Missing first dive gauges')
    opening.push(gauge)
    ore=gauge.ore
    // A slow touch driver can spend most of the air trying for one more
    // gem. Read the same reserve as in the deeper dive and repel shades.
    if(i>=5&&(ore>=6||ore>=4&&gauge.air<=gauge.cost+9))break
    if(i<16&&gauge.ping)await act('ping','q')
  }
  proof.ore=ore
  assert.ok(ore>=4,'No tradable ore in first bag')
  await snap('mined')
  await act('climb','r')
  await phase('return')
  await snap('return',233)
  await phase('camp')
  assert.equal(await page.locator('.safe-summary .result.red').count(),0,'Missed the opening lift')
  await page.locator('.safe-summary .result:not(.red)').waitFor()
  await snap('bank',354)
  await askEcho()
  await snap('echo',327)
  await press('#radio [data-close]','Escape')
  await page.locator('#radio').waitFor({state:'hidden'})
  await act('shop','t')
  await phase('shop')
  await snap('shop',371)
  await act('sell')
  await page.waitForFunction(()=>Number(document.querySelector('[data-value="coins"]')?.textContent)>0)
  await snap('sold',302)
  const purse=Number(await page.locator('[data-value="coins"]').textContent())
  const price=Number(await page.locator('[data-do="tank"] .coin').textContent())
  if(purse>=price){
    await act('tank','u')
    await page.waitForFunction(n=>Number(document.querySelector('[data-value="coins"]')?.textContent)<n,purse)
    await snap('tank',185)
  }
  await act('forge','f')
  await phase('forge')
  await snap('forge',395)
  await act('audition','q')
  await wait(325)
  await act('fire','Space')
  await phase('fire')
  const demo=page.locator('#hud[data-score="3"] #fire-cue')
  await demo.waitFor({timeout:4200})
  await wait(720)
  assert.ok(await demo.evaluate(el=>Number(getComputedStyle(el).opacity)>.9))
  await act('strike','Space')
  await page.locator('#hud[data-score="0"]').waitFor({timeout:4000})
  await snap('pump',221)
  const strike=page.locator('.dock [data-do="strike"]')
  const bounds=await strike.boundingBox()
  assert.ok(bounds)
  const strokes:string[]=[]
  // Respond to the same lit studs a player sees. Timing is deliberately
  // independent of any game state, performance clock, DNA or test tools.
  for(const [name,limit] of [['pump',4],['reply',3]] as const){
    if(name==='reply'){
      await page.locator('#hammer-track.listening').waitFor({timeout:24000})
      await snap('listen',410)
    }
    // On software renderers the same pulse can span several input turns.
    // Wait for the next numbered stud instead of sleeping a fixed interval.
    let last=''
    for(let i=0;i<limit;i++){
      const hit=await page.waitForFunction(({pump,last})=>{
        if(document.querySelector('#hud')?.getAttribute('data-phase')!=='fire')return 'end'
        if(pump&&document.querySelector('#hammer-track.listening'))return 'end'
        const stud=document.querySelector('#hammer-track:not(.listening) [data-i].now')?.getAttribute('data-i')
        return stud&&stud!==last?stud:''
      },{pump:name==='pump',last},{timeout:19000})
      last=await hit.jsonValue()
      await hit.dispose()
      if(last==='end')break
      if(spec.phone)await page.touchscreen.tap(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5)
      else await page.keyboard.press('Space')
      strokes.push(name+' '+last)
    }
    if(name==='reply'&&await page.locator('#hammer-track').count())await snap('reply',100)
  }
  proof.strokes=strokes.length
  proof.studs=strokes
  assert.ok(strokes.length>=5,'Missed the forge rhythm')
  await phase('quench')
  await snap('quench',301)
  await phase('birth')
  proof.firstPickMs=await page.evaluate(()=>Math.round(performance.now()))
  await snap('birth',609)
  const grade=await page.locator('.birth-title .stars .lit').count()
  proof.grade=grade
  assert.ok(grade>=2,'No rhythm grade')
  const shares=await page.locator('.recipe .resource').allTextContents()
  assert.equal(shares.reduce((n,value)=>n+Number.parseInt(value,10),0),100,'Alloy percentages')
  const title=page.locator('.birth-title h1')
  const first=await title.innerText()
  await act('sound-pick','q')
  await wait(390)
  await act('rename','n')
  await page.waitForFunction(original=>document.querySelector('.birth-title h1')?.textContent!==original,first)
  const renamed=await title.innerText()
  assert.ok(renamed.trim().length>1)
  await snap('reroll',318)
  assert.equal(await page.locator('.network.online').count(),0,'Paid relay must be disabled for this check')
  await act('etch','e')
  await page.locator('.etch-pending').waitFor()
  assert.equal(await page.locator('.qr,[data-do="wallet"]').count(),0,'No receipt can be shown')
  assert.equal(await page.locator('[data-do="rename"]').count(),0,'Queued name should be final')
  await snap('queued',334)
  await act('hall','h')
  await phase('hall')
  await page.locator('.hall .pending').waitFor()
  await snap('hall',385)
  await listen()
  await act('archive')
  await page.locator('.hall.archive').waitFor()
  await snap('archive',321)
  assert.equal(await page.locator('#announcement:visible').filter({hasText:/Listening to |กำลังฟัง /}).count(),0,
    'The old listening announcement covers the archive heading')
  await act('picks')
  await act('back','Escape')
  await phase('birth')
  await snap('before-reload',421)
  if(!replay.first){
    await deep(page,spec.phone,proof,{act,phase,snap})
    await act('pick','p')
    await phase('birth')
    await snap('kept-pick',418)
    assert.equal(await title.innerText(),renamed,'Pick switched after recovery')
  }
  const {signal,frames,firstFrame}=await finish()
  assert.ok(firstFrame>0&&frames.length>20,'No live frame trace')
  if(slow)assert.ok(firstFrame<3000&&Number(proof.firstHitMs)<3000,'First playable contact exceeded 3 seconds')
  assert.ok(signal.firstStart,'No audio attempt on contact')
  if(!signal.running&&signal.native&&signal.error===4&&spec.engine==='webkit'){
    assert.match(await page.locator('#bar [data-do="mute"]').getAttribute('title')||'',/เสียงไม่ได้|unavailable/)
    proof.captionMode=true
  }else assert.ok(signal.running,'No sound after contact')
  if(slow){
    proof.at='close and reopen'
    const profile=page.context()
    await page.close()
    assert.ok(page.isClosed())
    page=await profile.newPage()
    page.setDefaultTimeout(16000)
    await throttle(page)
    await observe(page,new URL(url).origin,proof,true)
    await page.goto(url,{waitUntil:'commit',timeout:30000})
    proof.tabClosed=true
  }else{
    proof.at='reload'
    await page.reload({waitUntil:'commit',timeout:30000})
  }
  await page.locator('.resume-box').waitFor({timeout:38000})
  await snap('resume')
  const change='#retake [data-do=language]'
  const original=await page.locator('.resume-box p').innerText()
  for(const lang of [spec.lang==='th'?'en':'th',spec.lang]){
    await press(change)
    await page.locator('html[lang="'+lang+'"] #retake .resume-box').waitFor()
    assert.equal(await page.locator('#hud').evaluate(el=>el.hasAttribute('inert')),true)
    assert.equal(await page.locator('.resume-box p').innerText()===original,lang===spec.lang)
  }
  await resume()
  await phase('birth')
  assert.equal(await page.locator('.birth-title h1').innerText(),renamed,'Forged name lost after reload')
  await page.locator('.etch-pending').waitFor()
  assert.equal(await page.locator('.birth-title .stars .lit').count(),grade,'Grade changed after reload')
  await snap('restored',410)
  proof.restored=true
}
