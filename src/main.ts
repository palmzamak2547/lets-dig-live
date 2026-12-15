import './ui/menu.css'
import { Duet } from './ui/duet.ts'
import { BlockRound } from './ui/block.ts'
import { songNumber,phrase } from './chain/song.ts'
import { mainTarget, scanBonus } from './chain/main-song.ts'
import { publicBuild } from './assets.ts'
import './ui/input.css'
import './ui/phone.css'
import './ui/hum.css'
import './ui/day.css'
import { Hum } from './input/hum.ts'
import { boundControl,direction,PadMenu,type Control } from './input/pad.ts'
import { recordedRemark } from './audio/facts.ts'
import { occlusion, type Scene, type SoundFrame } from './audio/index.ts'
import { qa,prefs,canvas,audio,localBank,boot,failed as bootFailed,rehearseUntil,readPad,takeOver,rescue,progress,title,count } from './first.ts'
import { discover,reconcile,remember } from './records.ts'
import { ChainClient, packDNA } from './chain/index.ts'
import { BEAT, calibrate, forgeBeat } from './core/beat.ts'
import { clamp, firstWords, nameOf, sum } from './core/dna.ts'
import { DigGame, type GameEvent } from './core/game.ts'
import { Contact } from './core/contact.ts'
import { thumbPoint, type ThumbDirection } from './input/thumb.ts'
import { Journal } from './ui/journal.ts'
import { BeatCoach } from './ui/coach.ts'
import './ui/coach.css'
import './ui/journal.css'
import { Dialogue } from './core/dialogue.ts'
import { LINES, type LineId } from './core/lines.ts'
import { utcDay } from './core/day.ts'
import { Recovery,type SaveIssue } from './storage/recovery.ts'
import { interruption,returning,resumePlate,type Notice } from './ui/returning.ts'
import { watchRelease } from './ui/update.ts'
import { restore } from './core/profile.ts'
import { Photo } from './ui/photo.ts'
import { WalletDialog } from './ui/wallet.ts'
import { Hud, prepareHud } from './ui/hud.ts'
import { instrument } from './ui/exhibit.ts'
import type { PanelState } from './ui/panels.ts'
import { scan } from './ui/scan.ts'
import { probe,FramePolicy } from './ui/device.ts'
import { adjust,selectOption,bindKey,progressCode } from './ui/adjust.ts'
import type { Cabinet } from './ui/cabinet.ts'
import { prompts } from './ui/symbols.ts'
import { keep, settingsKey, buses, deviceLang, keyCodes, switchLanguage, type Binding, type Bus, type Choice, type Pin } from './ui/settings.ts'
import { World } from './world/index.ts'
import { Radio } from './echo/radio.ts'
import { pair } from './ui/copy.ts'
import { pressAt } from './ui/press.ts'
import './ui/casting.css'
import './ui/diving.css'
import './ui/ironwork.css'
import './ui/archive.css'
import './ui/returning.css'
import './ui/bench.css'
import './ui/chime.css'
import './ui/pulse.css'

const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
let prepared=false
let stopUpdates:(()=>void)|undefined
let issue:SaveIssue|undefined
const saves=new Recovery(reason=>{
  issue=reason
  if(prepared)reportSave()
})
const load=()=>saves.load(prefs.stage,prefs.day,seed())
let g=load()
g.latency=prefs.latency
let hud:Hud
let world:World

let muted=prefs.muted
let checksum=''
let lastTime=performance.now()
let lastUse=lastTime
let liveMode=!qa
let checkpointAt=0
let restoreGreeting=false
let tapped:number[]=[]
const dialogue=new Dialogue()
const landing=new Contact()
let idleStep=-1
let idleTime=0
let storedGame:DigGame|undefined
let held=''
let repeatAfter=0
let contact=-1
let thumb:ThumbDirection=''
let centerTap=false
const journal=new Journal()
const coach=new BeatCoach()
let stick:HTMLElement|undefined
// A pause or a lost tab can take the pointer away before its release arrives.
// Reset the engraved spindle along with the held action, including toggle mode.
function stopMoving(latched=false){
  contact=-1
  centerTap=false
  thumb=''
  stick?.style.removeProperty('--thumb-x')
  stick?.style.removeProperty('--thumb-y')
  stick?.removeAttribute('data-drag')
  if(latched)return
  held=''
  stick?.removeAttribute('data-direction')
  stick=undefined
}
const round=new BlockRound()
const duet=new Duet(()=>prefs.lang,()=>hud?.invalidate(),()=>{
  lastUse=lastTime=performance.now()
  stopMoving()
  if(!modal&&!document.hidden)audio.release()
})
let invitation=new URLSearchParams(location.search).get('song')
if(!mainTarget(invitation)&&invitation!=='live'&&!songNumber(invitation))invitation=null
const chain=new ChainClient(()=>{
  if(!hud)return
  duet.sync(chain.state.main?.status==='verified'?chain.state.main.song:undefined)
  syncClaims()
  wallet.refresh()
  photo.paint()
  hud.invalidate()
  const last=chain.state.lastEtch
  if(last && checksum && last.hash!==checksum && !last.cached) {
    audio.fx('etch')
    if(g.phase==='birth')dialogue.line(g.time,'etched')
  }
  checksum=last?.hash??'-'
})
const gallery=matchMedia('(min-width: 1024px) and (min-height: 561px) and (min-aspect-ratio: 7/5)')
const device=probe(()=>{
  if(!prepared)return
  if(!prefs.manual.motion)prefs.motion=!device.reduced
  if(!prefs.manual.shake)prefs.shake=prefs.motion
  if(!prefs.manual.flash)prefs.flash=!device.reduced
  if(!prefs.manual.contrast)prefs.contrast=device.contrast
  if(!prefs.manual.lang&&!prefs.stage)prefs.lang=deviceLang(navigator.language)
  if(inputMode==='pad'&&!device.gamepad)setInputMode(device.touch?'touch':'keys')
  policy.configure()
  applyPrefs(false)
})
const policy=new FramePolicy(device,prefs,()=>{
  const warning=pair('ภาพกระตุก เลยกลับไปใช้ค่าเดิมให้แล้วครับ','Dropped below 30 fps. Your last settings are back.')
  if(g.paused)desk.status=warning
  else hud.announce(warning,4.8,'bad')
  applyPrefs()
})
let forceDraw=true
const desk:Cabinet={page:'access',details:false,policy,input:device.touch?'touch':'keys',text:'',busy:false,gamepad:false}
const data:PanelState={g,prefs,net:chain,wide:gallery.matches,desk,duet}
gallery.addEventListener('change',()=>{data.wide=gallery.matches;hud?.invalidate()})
const hum=new Hum(audio,prefs,()=>hud.announce(pair('เปิดไมค์ไม่ได้ กดตามจังหวะได้เลย','Mic unavailable. Tap on the beat.'),3,'bad'))
const photo=new Photo(()=>g,chain,prefs,()=>{
  stopMoving()
  lastTime=lastUse=performance.now()
  audio.release()
},()=>hud.announce(pair('บันทึกภาพไม่ได้','Couldn’t save this image'),3,'bad'),()=>{
  action('language')
  photo.layout()
})
const wallet=new WalletDialog(chain,()=>g,prefs,()=>{lastUse=lastTime=performance.now();stopMoving()},
  ()=>{action('language');hud.draw()},id=>audio.ui(id))
const radio=new Radio({game:()=>g,prefs,audio,online:!publicBuild&&!qa,project:(x,y)=>world.project(x,y,.47),
  active:()=>{lastUse=performance.now();stopMoving();audio.unlock()},
  refresh:()=>{hud.invalidate();afterInput()},
})

function reportSave(){
  if(!issue)return
  const fault=issue
  issue=undefined
  if(fault==='conflict'){
    pause(true)
    renderNotice('conflict')
    return
  }
  const notice=interruption[fault]
  if(g.paused){
    data.notice=notice
    hud.invalidate()
  }else hud.announce(notice,5.7,'bad')
}
function save(){
  if(g.attract||!hud||saves.conflict)return false
  return saves.flush(g)
}
function track(){
  if(prepared&&!g.attract&&!g.paused&&!saves.conflict)saves.track(g)
}
function syncClaims(){
  if(!g.attract&&!saves.conflict&&saves.check())reconcile(g,chain,save)
}
function syncDisplay(){
  const root=document.documentElement
  root.lang=prefs.lang
  root.dataset.input=prefs.controls==='auto'?desk.input:prefs.controls
  root.dataset.touch=String(device.touch&&device.narrow)
  root.dataset.hand=prefs.hand
  root.dataset.motion=String(prefs.motion)
  root.dataset.flash=String(prefs.flash)
  root.dataset.size=prefs.size==='auto'?(device.narrow?'large':'normal'):prefs.size
  root.dataset.contrast=String(prefs.contrast)
  root.dataset.colour=String(prefs.colour)
  title()
  prompts(prefs)
  forceDraw=true
}
function calibrateDevice(){
  if(g.strikes!==4||tapped.length!==4)return
  device.calibrated=calibrate(tapped)
  if(!prefs.manual.latency)g.latency=prefs.latency=device.calibrated
}
function applyPrefs(persist=true){
  syncDisplay()
  if(prefs.stage)prefs.captions=true
  g.latency=prefs.latency
  muted=prefs.muted
  audio.mute(muted)
  for(const b of buses)audio.volume(b,prefs.levels[b])
  if(persist)keep(settingsKey,prefs)
  hud.invalidate()
}
// The score compares adjacent snapshots for scene and clock changes.
const scores:SoundFrame[]=[{time:0,scene:'cold',air:1},{time:0,scene:'cold',air:1}]
let scoreSlot=0
const outputHelp=pair('เปิดเสียงไม่ได้ ลองเล่นในเบราว์เซอร์อื่นดูนะครับ','This browser can’t play audio. Try another one.')
function updateAudio(){
  if(audio.noOutput&&!data.noOutput&&hud){
    data.noOutput=true
    if(!prefs.manual.captions)prefs.captions=true
    hud.announce(outputHelp,3.6)
    hud.invalidate()
  }
  let scene:Scene='surface'
  if(g.phase==='cold')scene='cold'
  else if(g.phase==='return')scene='surface'
  else if(g.phase==='vista' && g.age>.87)scene='vista'
  else if(g.inPit)scene=g.atBoss?'boss':'mine'
  else if(g.phase==='shop' || g.phase==='hall' || g.phase==='birth')scene=g.phase
  else if(g.forging)scene='forge'
  const score=scores[scoreSlot^=1]
  score.time=g.time
  score.scene=scene
  score.ascending=g.phase==='return'
  score.homeSong=g.homeSong
  score.combo=g.combo
  score.working=g.phase==='fire'&&!g.forgePreview
  score.forgeStart=g.phase==='fire'?g.fireStart:undefined
  score.forgeBeat=g.phase==='fire'?forgeBeat(g.heat):undefined
  score.listening=g.listening
  score.air=score.ascending?1:g.inPit?g.air/g.cap:1
  score.depth=g.inPit?g.floor:0
  score.shade=g.mob?.kind
  score.threat=g.danger
  score.layers=g.layers
  score.bag=g.inPit?g.bag:undefined
  // The journal freezes game time even though the Settings panel is closed.
  score.paused=journal.open?'journal':g.paused
  score.link=g.inPit?g.hearing:1
  score.stage=g.stage
  score.lang=prefs.lang
  score.live=liveMode&&!g.attract&&scene!=='hall'
  audio.update(score)
}
function speak(id:LineId){
  if(g.air<=0)return
  const entry=LINES[id]
  const seconds=audio.say(id)
  hud.say(entry,entry.speaker,dialogue.captionTime(g.time,seconds,entry[prefs.lang].length))
}
function loadHall(){
  if(invitation&&mainTarget(invitation))void chain.openMain(invitation)
  else void chain.openHall(invitation==='live'?'live':songNumber(invitation))
  invitation=null
}
let surveyId=0
let surveyAt=-Infinity
let surveyGame:DigGame|undefined
function survey(){
  if(prefs.day||g.attract||g.stage)return
  if(surveyGame===g&&performance.now()-surveyAt<20000)return
  const id=++surveyId
  const run=surveyGame=g
  surveyAt=performance.now()
  void chain.oreBlock().then(source=>{
    if(id===surveyId&&run===g&&!prefs.day&&!g.attract)run.nextBlock=source
  })
}
function event(e: GameEvent) {
  world.event(e,g,audio.level,e.type==='fx'&&e.id==='anvil'&&audio.starting)
  hud.event(e)
  switch(e.type) {
    case 'phase':
      round.reset(audio)
      stopMoving()
      dialogue.clear()
      if(e.phase==='camp')survey()
      if(e.phase==='camp'&&restoreGreeting)greet()
      // The first vista line is 1.85 s after the fracture. Leave a short
      // warning tail intact, and ease a longer call out under the impact.
      if(e.phase==='vista'){
        if(audio.voiceRemaining>1.55){audio.stopVoice(.23);hud.silence()}
        else if(!audio.voiceRemaining)hud.silence()
      }else if(['cold','fire','quench','collapse','geode','return'].includes(e.phase)){audio.stopVoice();hud.silence()}
      if(e.phase==='hall'&&!g.attract)loadHall()
      break
    case 'fx':
      if(e.id==='ping')dialogue.ping()
      audio.fx(e.id,e.power,e.pan)
      break
    case 'line':
      dialogue.line(g.time,e.id,e.after)
      break
    case 'geode':
      if(e.action==='found')audio.fx('flawless',.61)
      if(e.action==='shake'){
        audio.fx('step',.77,-.44)
        audio.ore(e.i,-.43,.53,.046)
        audio.ore(e.i,.41,.28,.211)
        audio.ore(e.i,0,.12,.448)
      }
      if(e.action==='note')audio.ore(e.i,0,.14)
      if(e.action==='crack'){
        audio.fx('rock',1.14);audio.fx('flawless',.36)
        audio.ore(e.i,0,0,.221)
      }
      break
    case 'bearing':
      audio.bearing(e.i,e.dx,e.distance)
      break
    case 'ore':
      audio.ore(e.i,clamp((e.x-g.x)/Math.max(1,g.range),-1,1),e.distance,0,e.distance>0?occlusion(g,e.x,e.y):0)
      break
    case 'impact':
      if(g.pick)audio.signature(g.pick.dna,!g.attract)
      if(e.ore>=0)audio.ore(e.ore,(e.x-g.x)*.3,.17)
      break
    case 'bank':
      hud.silence()
      audio.bank(e.result)
      if(saves.check())remember(g,e,chain,save)
      break
    case 'remark':
      // Leave two beats for a player to start digging or ping before a recap.
      if(e.kind==='memory')dialogue.line(g.time,'again',2*BEAT,e)
      else dialogue.line(g.time,e.coins>=20?'rich':'poor',.09,e)
      break
    case 'chord':audio.chord(g.mix);break
    case 'quench':
      if(save()&&!saves.conflict){discover(g,chain);syncClaims()}
      hud.silence()
      audio.quench(g.pick.dna)
      break
    case 'birth':
      audio.birth(g.pick.dna)
      hud.say(firstWords(g.pick.dna),'spirit',3.68)
      break
    case 'save':save();break
  }
}
function flush(){
  // A link can open the Hall after the normal intro. Never interrupt a
  // dive, replace a save, or send the player straight through a dialog.
  if(invitation&&!modal&&!g.paused&&!g.attract&&g.phase==='camp'&&!saves.conflict)g.hall()
  if(hum.active)hum.step(g)
  updateAudio()
  if(g.phase==='collapse')landing.clear()
  else if(!g.paused)landing.land(g.time,event)
  for(const e of g.events){
    if((g.phase==='mine'||g.phase==='vista')&&landing.capture(e,g.lastStrike))continue
    event(e)
  }
  g.events.length=0
  if(!g.paused)landing.land(g.time,event)
  const next=dialogue.next(g,audio.voiceRemaining)
  if(!next)return
  const e=next.facts
  if(!e){speak(next.line);return}
  // The Thai receipt and its recorded celebration apply to every sale,
  // even a single inexpensive shard. Never synthesize this on a live visit.
  if(e.kind==='haul'&&e.coins>0&&prefs.lang==='th'){speak('rich');return}
  const facts={kind:e.kind,coins:e.coins,floor:e.floor,collapsed:e.collapsed}
  const line=recordedRemark(facts)
  void audio.remark(facts,line,!g.attract).then(words=>{
    if(words)hud.say(words,'echo',dialogue.captionTime(g.time,audio.voiceRemaining,words[prefs.lang].length))
  })
}
function changeGame(next:DigGame) {
  landing.clear()
  hum.close()
  wallet.close()
  radio.close(true)
  g=data.g=next
  survey()
  syncClaims()
  g.latency=prefs.latency
  stopMoving()
  tapped=[]
  dialogue.clear()
  hud.clear()
  audio.reset()
}
function startIdle(){
  if(!g.stage||g.attract||g.paused)return
  storedGame=g
  changeGame(new DigGame(restore(null,seed()),true))
  g.attract=true
  liveMode=false
  idleStep=-1
  idleTime=0
}
function showIdle(dt:number){
  idleTime-=dt
  if(idleTime>0)return
  const tour=[[1,4.3],[2,4.9],[3,2.5],[4,2.68],[7,2.81],[8,5.63],[9,2.762],[10,6.22]]
  idleStep=(idleStep+1)%tour.length
  const [jump,seconds]=tour[idleStep]
  g.jump(jump)
  g.attract=true
  idleTime=seconds
}
function inactive(){
  lastUse=performance.now()
  if(!g.attract) return false
  changeGame(storedGame ?? load())
  storedGame=undefined
  liveMode=!qa
  flush()
  hud.draw()
  return g.phase!=='cold'
}
function pause(state:boolean) {
  if(!state&&desk.busy)return
  if(g.paused!==state){
    desk.page='access'
    desk.status=desk.bind=desk.confirm=desk.code=undefined
    data.notice=undefined
    desk.text=''
  }
  stopMoving()
  g.paused=state
  if(state){round.reset(audio);hum.close();radio.close(true);audio.stopVoice();hud.silence()}
  lastTime=performance.now()
  hud.invalidate()
}
function jump(n:number){
  if(publicBuild || !prefs.stage || g.attract || !Number.isInteger(n) || n<0 || n>11)return
  landing.clear()
  if(g.paused)pause(false)
  hum.close()
  radio.close(true)
  tapped=[]
  stopMoving()
  if(n===6 && g.phase==='shop'){
    g.jump(6)
    hud.invalidate()
    return
  }
  dialogue.clear()
  if(n===0) {
    changeGame(new DigGame(restore(null,seed()),true))
    save()
    return
  }
  g.jump(n)
  if(n===5 && g.low)return // Keep a natural low-air warning playing.
  hud.clear()
  audio.reset()
}
function lesson(){
  pause(false)
  dialogue.clear()
  audio.stopVoice()
  if(g.phase==='collapse'){
    hud.announce(pair('กดกลับค่ายก่อนอากาศหมด ขาขึ้นปลอดภัย','Choose Ascend before your air runs out. The ride up is safe.'),4)
    return
  }
  if(g.phase==='mine'&&g.mob&&!g.pingsLeft&&!g.low&&!g.hard){
    hud.announce(pair('รอให้เงาเข้ามาใกล้ แล้วกดขุดตอนเพชรสว่าง','When the shade gets close, press Dig as the diamond lights up.'),3)
    return
  }
  const voice:LineId=g.phase==='mine'?g.low?'low':g.hard?'hard':g.atBoss?'boss':g.mob?'monster':
    sum(g.bag)>=3?'forgeReady':g.lastPing<g.entered?'meet':'ping':
    g.phase==='fire'?g.listening?'answer':'fire':g.phase==='forge'?'alloy':
    g.phase==='shop'?'shop':g.phase==='birth'?'awaken':'open'
  updateAudio()
  speak(voice)
}
function startForge(quick=false){
  g.startFire(quick,!hum.active,prefs.forgeTempo==='125'?125:100)
}
function action(id:string){
  if(id==='duet'&&g.phase==='hall'&&chain.state.main?.status==='verified'&&!g.paused&&!g.archive){
    if(!prefs.day&&(round.won||duet.proof)){
      stopMoving();dialogue.clear();audio.stopVoice();hud.silence();audio.hold()
      duet.show()
    }
    return
  }
  if(g.phase==='hall'&&!g.paused&&!g.archive&&chain.melody&&
    (id==='melody'||id.startsWith('gemkey-'))){
    dialogue.clear();audio.stopVoice();hud.silence()
    if(id==='melody')round.start(chain.melody,audio)
    else if(round.tap(Number(id.slice(7)),audio)&&chain.state.main?.status==='verified'&&!prefs.day){
      g.nextPingBonus=Math.max(g.nextPingBonus,scanBonus(chain.state.main.song))
      const {block,hash}=chain.state.main.song
      g.earnedBlock={block,hash}
      if(duet.proof)audio.duetReply(phrase(chain.state.main.song))
      else if(duet.team)action('duet')
    }
    world.strum(g.time)
    return
  }
  audio.ui(id==='strike'&&g.phase==='forge'?'fire':id)
  if(id==='practice'&&(g.paused||g.phase==='mine')){
    stopMoving()
    audio.hold()
    coach.show(prefs.lang,g.hitWindow,prefs.keys.strike,()=>{
      lastTime=lastUse=performance.now()
      if(!modal&&!document.hidden)audio.release()
    })
    return
  }
  if(id==='journal'&&!g.paused&&g.phase==='camp'){
    stopMoving()
    dialogue.clear()
    hud.silence()
    journal.show(g.p,prefs.lang)
    return
  }
  const [kind,tail]=id.split('-')
  const index=Number(tail)
  if(id==='settings'||id==='resume') {
    if(desk.confirm||desk.bind){desk.confirm=desk.bind=undefined;hud.invalidate()}
    else pause(!g.paused)
    return
  }
  if(id==='language'||id==='language-choice'){
    switchLanguage(prefs)
    applyPrefs();return
  }
  if(id==='mute'&&audio.noOutput){hud.announce(outputHelp,3.6);return}
  if(id==='mute'){prefs.muted=!prefs.muted;prefs.manual.muted=true;applyPrefs();return}
  if(g.paused&&(id==='radio'||id==='photo')&&!desk.busy&&!desk.confirm&&desk.page==='access'){
    pause(false)
    hud.draw()
  }
  if(g.paused){
    if(kind==='code'){
      void progressCode(desk,data,saves,tail,next=>{
        changeGame(next)
        g.paused=true
        syncClaims()
      },()=>{hud.invalidate();hud.draw()})
      return
    }
    if(id==='try-beat'){audio.fx('anvil');return}
    if(id==='lesson'){lesson();return}
    if(adjust(desk,data,id)){applyPrefs();return}
  }
  if(!publicBuild&&kind==='go'){
    if(tail==='H'){pause(false);jump(1);g.hall()}
    else jump(tail==='−'?10:tail==='='?11:index)
    return
  }
  if(kind==='toggle'){
    if(!publicBuild&&tail==='stage'){
      save()
      prefs.stage=!prefs.stage
      changeGame(load())
      if(!saves.resumed){g.phaseTo('camp');g.strikes=4}
      pause(true)
      desk.page='access'
      if(!prefs.manual.lang)prefs.lang=prefs.stage?'th':deviceLang(navigator.language)
    }
    applyPrefs();return
  }
  if(g.paused)return
  if(publicBuild&&id==='update'&&data.update&&g.phase==='camp'&&!g.stage&&!g.attract){
    if(chain.queueInMemoryOnly&&chain.state.pending){
      hud.announce(pair('ยังมีคำขออยู่ในแท็บนี้ รอส่งให้เสร็จก่อนอัปเดต','This tab holds unsent requests. Wait for them before updating.'),5,'bad')
    }else if(save())location.reload()
    else if(!saves.conflict)hud.announce(interruption.unavailable,5,'bad')
    return
  }
  if(id==='daily'&&g.phase==='camp'&&!prefs.stage&&!g.attract){
    save()
    prefs.day=prefs.day?'':utcDay()
    changeGame(load())
    if(!saves.resumed){g.phaseTo('camp');g.strikes=4}
    applyPrefs()
    save()
    audio.fx('ui')
    hud.announce(prefs.day?
      pair('เหมืองประจำวันที่ '+prefs.day+' UTC','Daily mine for '+prefs.day+' UTC'):
      pair('กลับเหมืองเดิมแล้ว','Story restored'),2.44,'good')
    return
  }
  if(id==='photo'){
    photo.request()
    if(photo.pending){radio.close(true);stopMoving()}
    return
  }
  if(id==='wallet'){stopMoving();dialogue.clear();audio.stopVoice();hud.silence();wallet.show();return}
  if(id==='radio'){stopMoving();hum.close();radio.toggle();return}
  if(id==='hum'&&!radio.open&&!g.forgePreview){void hum.toggle(g);return}
  if(g.phase==='shop'){
    if(id==='skills'||(g.skillPage&&id==='back')){
      g.skillPage=!g.skillPage
      hud.silence()
      hud.clearReceipt()
      hud.invalidate()
      return
    }
    if(g.skillPage){
      if(kind==='learn')g.learn(index,Number(id.split('-')[2]))
      return
    }
  }
  if(id==='back') {
    if (['camp','mine','fire'].includes(g.phase)&&!g.forgePreview)pause(true)
    else g.back()
    return
  }
  if(id==='retry'||(id==='strike'&&g.phase==='collapse')){g.retry();return}
  if(id==='jump'){g.leap(arrows[held]?.[0]);return}
  if(id==='strike'){
    if(g.phase==='cold'){
      const n=g.strikes
      g.coldStrike()
      if(g.strikes>n){tapped.push(g.time);hud.invalidate()}
      calibrateDevice()
    } else if(g.phase==='camp'||g.phase==='birth')g.dive()
    else if(g.phase==='mine')g.dig()
    else if(g.phase==='geode'){
      if(g.prize){if(g.time-g.openedAt>.76)g.geodes()}
      else g.crack()
    }
    else if(g.phase==='shop'){if(g.sellable)g.sell();else{g.back();g.dive()}}
    else if(g.phase==='forge')startForge()
    else if(g.forgePreview){g.readyFire();hud.invalidate()}
    else if(g.phase==='fire')g.hammer()
    else if(g.phase==='vista')g.climb()
    return
  }
  if(id==='mineagain'&&(g.phase==='shop'||g.phase==='forge')){g.back();g.dive()}
  else if(id==='stones')g.geodes()
  else if(id==='shake')g.shakeStone()
  else if(kind==='guess')g.guessNote(index)
  else if(id==='geoprev'||id==='geonext')g.geodes(id==='geoprev'?-1:1)
  else if(id==='dive')g.dive()
  else if (id==='shop')g.shop()
  else if (id==='forge')g.forge()
  else if (id==='pick')g.showPick()
  else if (id==='hall'){
    if(!publicBuild&&prefs.stage&&!['camp','shop','birth','hall'].includes(g.phase)){jump(1)}
    g.hall()
  }
  else if (g.phase==='hall' && (id==='ping'||id==='sound-pick'||id==='audition-pick'||kind==='play'||kind==='first')){
    round.reset(audio)
    if(chain.state.main)return
    const page=chain.state.hall
    if(kind==='play'||kind==='first'){
      const entry=kind==='play'?page?.picks[index]:page?.firsts[index]
      if(!entry)return
      data.heard=packDNA(entry.dna)
    }
    const focus=instrument(g.archive,g.pick,page,data.heard)
    if(!focus)return
    dialogue.clear();audio.stopVoice();hud.silence()
    data.heard=packDNA(focus.dna)
    audio.listen(focus.dna)
    world.strum(g.time)
    hud.announce(pair('กำลังฟัง '+focus.name.th,'Listening to '+focus.name.en),2.07,'listening')
    hud.invalidate()
  }
  else if (id==='ping')g.ping()
  else if (id==='climb')g.climb()
  else if (id==='sell')g.sell()
  else if (kind==='sell')g.sell(index)
  else if (id==='tank'||id==='helper')g.upgrade(id)
  else if(kind==='zone'){g.selectPage(index);hud.invalidate()}
  else if(kind==='form'){g.selectForm(index);hud.invalidate()}
  else if (kind==='add'||kind==='sub')g.adjust(index,kind==='add'?1:-1)
  else if (id==='audition')audio.chord(g.mix)
  else if (id==='fire'||id==='quick')startForge(id==='quick')
  else if (id==='gift')g.rerollTool()
  else if (id==='prev'||id==='next')g.showPick(id==='prev'?-1:1)
  else if (id==='sound-pick' && g.pick){
    dialogue.clear();audio.stopVoice();hud.silence()
    audio.signature(g.pick.dna)
    hud.announce(pair('เสียงอีเต้อ','Pick sound'),1.37,'good')
  }
  else if (id==='rename' && g.pick && !chain.getEtch(g.pick.dna))g.rename()
  else if (id==='etch' && !g.attract && g.pick && g.phase==='birth'){
    if(chain.etch(g.pick.dna,g.pick.reroll))audio.fx('ui')
    else chain.retry()
    hud.invalidate()
  }
  else if((id==='archive'||id==='picks') && g.phase==='hall'){
    round.reset(audio)
    g.archive=id==='archive'
    world.strum()
    audio.stopReplies()
    data.heard=undefined
    hud.invalidate()
    if(chain.state.status==='online')void chain.refresh(0)
  }
  else if (g.phase==='hall'&&(id==='mainnet'||id==='refresh'&&chain.state.main)){
    round.reset(audio)
    audio.stopReplies()
    g.archive=false
    data.heard=undefined
    void chain.openMain()
  }
  else if (id==='refresh'||(id==='records'&&g.phase==='hall')){
    round.reset(audio)
    audio.stopReplies()
    if(id==='records')g.archive=false
    void chain.openHall(id==='refresh'&&chain.state.song?'live':undefined)
  }
  else if (kind==='page'){
    world.strum()
    audio.stopReplies()
    data.heard=undefined
    void chain.refresh((chain.state.hall?.page??0)+(tail==='up'?1:-1))
  }
}

const arrows: Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1]}
const actions:Record<string,string>={KeyO:'daily',KeyI:'photo',KeyV:'hum',KeyB:'stones',KeyC:'radio',KeyQ:'ping',KeyR:'climb',KeyT:'shop',KeyF:'forge',KeyH:'hall',KeyE:'etch',KeyP:'pick',
  KeyN:'rename',KeyU:'tank',KeyG:'quick',Space:'strike',Enter:'strike',Escape:'back',Slash:'settings',KeyL:'language',KeyM:'mute'}
const stageDigits:Record<string,number>={Minus:10,Equal:11}
function move(code:string) {
  const [x,y]=arrows[code]
  g.dig(x,y)
}
function beforeInput(ascending=false){
  forceDraw=true
  if(!prepared||wallet.open||duet.open||photo.busy||modal||journal.open||coach.open||document.hidden)return false
  if(!g.attract)count?.('start')
  if(document.documentElement.dataset.unlock)delete document.documentElement.dataset.unlock
  audio.unlock()
  if(inactive())return false
  // Do not queue one more automatic swing on the same frame as a lift request.
  if(ascending&&g.phase==='mine')stopMoving()
  advance(performance.now())
  return true
}
function afterInput(){
  flush()
  track()
  hud.draw()
  if(radio.open)radio.draw()
}
const menu=new PadMenu()
let inputMode:Cabinet['input']=desk.input
function setInputMode(mode:Cabinet['input']){
  if(mode===inputMode)return
  if(inputMode==='pad')menu.clear()
  inputMode=desk.input=mode
  document.documentElement.dataset.input=prefs.controls==='auto'?mode:prefs.controls
  stopMoving()
}
const bindings=Object.keys(keyCodes) as Binding[]
function canonical(code:string){
  let occupied=false
  for(const k of bindings){
    // E has separate, fixed actions in the shop and on the finished pick.
    if(k==='jump'&&g.phase!=='mine')continue
    if(prefs.keys[k]===code)return keyCodes[k]
    if(keyCodes[k]===code)occupied=true
  }
  return occupied?'':code
}
const padScene=()=>g.paused?'pause':radio.open?'radio':g.phase
const padDirs={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}
function handlePad(c:Control,repeating=false){
  if(!prepared)return
  forceDraw=true
  if(g.paused&&desk.bind?.device==='pad'){
    if(!repeating&&bindKey(desk,prefs,c)){audio.ui('bind');applyPrefs();hud.draw()}
    return
  }
  c=boundControl(c,prefs.pad)
  if(duet.open){if(c==='back')duet.close();return}
  if(coach.open){if(!repeating)coach.control(c);return}
  if(journal.open){if(!repeating)journal.control(c);return}
  if(repeating&&(!direction(c)||!g.paused&&g.phase==='mine'&&(prefs.repeat==='toggle'||prefs.repeat==='single')))return
  if(modal){
    if(c==='language')translateNotice()
    else if(c==='confirm')takeSeat()
    return
  }
  if(photo.busy){
    if(c==='back'||c==='pause')photo.close()
    if(c==='language'){action('language');photo.layout()}
    return
  }
  if(wallet.open){
    if(c==='back')wallet.close()
    else if(c==='language')wallet.translate()
    return
  }
  setInputMode('pad')
  // Browsers may require a trusted click before allowing gamepad audio.
  if(navigator.userActivation?.hasBeenActive===false){
    document.documentElement.dataset.unlock='true'
    if(inactive())return
  }else if(!beforeInput(c==='ascend'))return
  menu.paint(padScene())
  if(radio.open&&c!=='language'&&c!=='mute'&&c!=='pause'){
    if(c==='back'||c==='radio')radio.close()
    else if(c==='confirm')menu.ask()
    else if(c==='ascend'&&g.phase==='mine'){radio.close();action('climb')}
    else menu.move(c)
    afterInput()
    return
  }
  if(c==='language'||c==='mute')action(c)
  else if(c==='pause')action('settings')
  else if(c==='back')action(g.paused?'resume':'back')
  else if(!g.paused&&g.phase==='cold')action('strike')
  else if(!g.paused&&c==='radio')action('radio')
  else if(!g.paused&&g.phase==='mine'){
    if(direction(c)){
      const dir=padDirs[c]
      if(prefs.repeat==='toggle')latch(dir)
      else move(dir)
    }
    else if(c==='ping')action('ping')
    else if(c==='ascend')action('climb')
    else if(c==='next')action('jump')
    else if(c==='strike'||c==='confirm')action('strike')
  }
  else if(!g.paused&&(g.phase==='fire'||g.phase==='vista'||g.phase==='collapse')){
    if(c==='strike'||c==='confirm')action('strike')
  }
  else if(!g.paused&&c==='ping'&&g.phase==='hall')action('audition-pick')
  else if(!g.paused&&c==='ping'&&g.phase==='geode')action('shake')
  else if(!g.paused&&c==='ping'&&g.phase==='birth')action('sound-pick')
  else if(!g.paused&&c==='ping'&&g.phase==='forge')action('audition')
  else if(c==='confirm'){
    const id=menu.choose()
    if(id)action(id)
  }else menu.move(c)
  afterInput()
}
function latch(code:string){
  if(held===code){held='';return}
  held=code
  move(code)
  repeatAfter=g.time+.314
}
function moveTouchPad(e:PointerEvent,el:HTMLElement){
  const point=thumbPoint(el.getBoundingClientRect(),e.clientX,e.clientY,thumb)
  if(!point.center)centerTap=false
  el.dataset.drag='true'
  el.style.setProperty('--thumb-x',point.x*100+'%')
  el.style.setProperty('--thumb-y',point.y*100+'%')
  const dir=point.direction
  if(thumb===dir)return
  thumb=dir
  if(prefs.repeat==='toggle'){
    if(dir)latch(dir)
    el.dataset.direction=held
    afterInput()
    return
  }
  held=dir
  el.dataset.direction=dir
  if(dir&&g.phase==='mine'&&!g.paused){
    move(dir)
    repeatAfter=g.time+.314
    afterInput()
  }
}
function endTouch(e:PointerEvent){
  if(e.pointerId!==contact)return
  // A tap on the cap digs on release. Leaving it to steer must never
  // strike the old target first or spend that strike's air.
  const tap=centerTap&&e.type==='pointerup'&&stick?.isConnected&&
    thumbPoint(stick.getBoundingClientRect(),e.clientX,e.clientY).center
  stopMoving(prefs.repeat==='toggle'&&e.type==='pointerup')
  if(tap&&g.phase==='mine'&&!g.paused&&beforeInput()&&g.phase==='mine'){
    action('strike')
    afterInput()
  }
}
window.addEventListener('resize',()=>stopMoving())
window.addEventListener('gamepaddisconnected',()=>{if(inputMode==='pad')stopMoving();menu.clear()})
document.addEventListener('pointermove',e=>{
  if(e.pointerId!==contact)return
  if(stick?.isConnected)moveTouchPad(e,stick)
  else stopMoving()
})
for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)document.addEventListener(name,endTouch)

document.addEventListener('keydown',e=>{
  if(duet.open||journal.open||coach.open)return
  if(!prepared || wallet.open || e.altKey || e.ctrlKey || e.metaKey || ['F5','F11','F12','ShiftLeft','ShiftRight'].includes(e.code))return
  if(modal){
    const language=notice?.querySelector<HTMLInputElement>('[data-do=language]')
    if(e.code==='Tab'){
      e.preventDefault()
      const target=e.target===language?notice?.querySelector('button'):language
      target?.focus({preventScroll:true})
    }else if(e.code==='Space'||e.code==='Enter'){
      e.preventDefault()
      if(e.repeat)return
      if(e.target===language)translateNotice(true)
      else takeSeat()
    }else if(e.code===prefs.keys.language&&!e.repeat){e.preventDefault();translateNotice(e.target===language)}
    return
  }
  if(e.code==='Tab')return
  if(photo.busy){
    if(e.code==='KeyI'||e.code==='Escape'){e.preventDefault();if(!e.repeat)photo.close()}
    else if(e.code==='KeyL'){e.preventDefault();if(!e.repeat){action('language');photo.layout()}}
    else if(e.code==='KeyM'){e.preventDefault();if(!e.repeat)action('mute')}
    return
  }
  setInputMode('keys')
  if(e.target instanceof HTMLTextAreaElement&&e.code!=='Escape')return
  if(g.paused&&desk.bind?.device==='keys'){
    e.preventDefault()
    if(!e.repeat&&bindKey(desk,prefs,e.code)){audio.ui('bind');applyPrefs();hud.draw()}
    return
  }
  const code=canonical(e.code)
  if(!code)return
  if(radio.open){
    lastUse=performance.now()
    if(code==='Escape'){e.preventDefault();radio.close();return}
    if(e.target instanceof HTMLInputElement && e.target.closest('#radio'))return
    if(code==='KeyV'){e.preventDefault();if(!e.repeat)radio.hold(true);return}
  }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) {
    if(code!=='Escape' && code!=='Slash' && code!=='KeyL' && code!=='KeyM')return
  }
  if(e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&['Space','Enter'].includes(code))return
  if(e.repeat){e.preventDefault();return}
  if(!beforeInput(actions[code]==='climb')){e.preventDefault();return}
  const digit=code.startsWith('Digit')?Number(code.at(-1)):stageDigits[code]
  if(code==='KeyL' || code==='KeyM')action(actions[code])
  else if(g.paused){if(code==='Escape'||code==='Slash')action('resume')}
  else if(!publicBuild&&prefs.stage && digit!==undefined)jump(digit)
  else if(g.phase==='hall'&&!g.archive&&chain.melody&&digit>=1&&digit<=4)action('gemkey-'+(digit-1))
  else if(code==='Slash'||code==='Escape'&&g.phase==='cold')action('settings')
  else if(g.phase==='cold') action('strike')
  else if(g.phase==='mine'&&code===keyCodes.jump)action('jump')
  else if(g.phase==='mine' && code in arrows){
    if(prefs.repeat==='toggle')latch(code)
    else {
      move(code)
      held=prefs.repeat==='single'?'':code
      repeatAfter=g.time+.314
    }
  }
  else if(g.phase==='geode' && code==='KeyQ')action('shake')
  else if(g.phase==='geode' && g.stone && digit>=1&&digit<=4)g.guessNote(g.stone.zone*4+digit-1)
  else if(g.phase==='geode' && !g.prize && (code==='ArrowLeft'||code==='ArrowRight'))action(code==='ArrowLeft'?'geoprev':'geonext')
  else if(g.phase==='birth' && (code==='ArrowLeft'||code==='ArrowRight'))action(code==='ArrowLeft'?'prev':'next')
  else if(g.phase==='forge'&&digit>=1&&digit<=4)g.adjust(g.orePage*4+digit-1,e.shiftKey?-1:1)
  else if(g.phase==='forge' && code==='KeyX')action('form-'+((g.form+1)%3))
  else if((g.phase==='shop'||g.phase==='forge')&&['BracketLeft','BracketRight'].includes(code))
    action('zone-'+((g.orePage+(code==='BracketLeft'?g.unlocked:1))%(g.unlocked+1)))
  else if(g.phase==='shop'&&code==='KeyE')action('helper')
  else if(code in actions)action(actions[code])
  else return
  e.preventDefault()
  afterInput()
})
document.addEventListener('keyup',e=>{if(e.code==='KeyV')radio.hold(false);if(prefs.repeat!=='toggle'&&canonical(e.code)===held)held=''})
window.addEventListener('blur',()=>{stopMoving();hum.close();radio.hold(false)})
let modal:Notice|undefined,notice:HTMLDivElement|undefined
let graphicsTimer=0
const canResume=()=>!saves.conflict&&!document.hidden
function translateNotice(focusLanguage=false){
  if(!modal)return
  action('language')
  renderNotice(modal,focusLanguage)
}
function renderNotice(kind:Notice,focusLanguage=false){
  if(!prepared)return
  journal.control('close')
  coach.close()
  if(saves.conflict)kind='conflict'
  if(kind==='graphics'||kind==='conflict'){wallet.close();radio.close(true);photo.close()}
  if(!notice){
    notice=document.createElement('div')
    notice.id='retake'
    notice.setAttribute('role','alertdialog')
    notice.setAttribute('aria-modal','true')
    notice.setAttribute('aria-labelledby','resume-title')
    notice.setAttribute('aria-describedby','resume-copy')
    document.body.append(notice)
    notice.addEventListener('pointerdown',e=>e.stopPropagation())
    notice.addEventListener('click',e=>{
      const target=e.target as Element
      if(target.closest('[data-do=language]'))translateNotice(true)
      else if(target.closest('button'))takeSeat()
    })
  }
  modal=kind
  notice.innerHTML=resumePlate(g,prefs.lang,kind,saves.awayMs)
  notice.querySelector<HTMLElement>(focusLanguage?'[data-do=language]':'button')!.focus({preventScroll:true})
  document.getElementById('hud')!.inert=true
  stopMoving()
  lastDraw=0
  audio.hold()
}
function takeSeat(){
  if(!g.attract)count?.('start')
  if(!modal)return
  if(modal==='conflict'||modal==='graphics'){location.reload();return}
  if(!canResume())return
  const greeting=modal==='continue'
  modal=undefined
  notice?.remove()
  notice=undefined
  document.getElementById('hud')!.inert=false
  lastTime=lastUse=performance.now()
  if(navigator.userActivation?.hasBeenActive!==false)audio.release()
  hud.invalidate()
  if(greeting&&!g.paused)greet()
  else audio.ui('resume')
}
function greet(){
  restoreGreeting=false
  if(g.attract||g.stage||saves.conflict||g.paused||g.phase==='cold'||g.phase==='collapse')return
  const line=returning(g,saves.awayMs)
  if(g.phase==='fire'||g.phase==='quench'||g.phase==='vista')return
  hud.say(line,'echo',Math.min(5,Math.max(2.7,line[prefs.lang].length/16)))
  audio.ui('resume')
}
function shelter(){
  round.reset(audio)
  policy.clear()
  lastTime=performance.now()
  if(!prepared)return
  stopMoving()
  coach.close()
  photo.close()
  hum.close()
  radio.close(true)
  wallet.close()
  if(!g.attract)save()
  if(!duet.open&&!modal&&!g.paused&&!g.attract&&g.phase!=='cold')renderNotice('back')
  audio.hold()
}
function foreground(){
  policy.clear()
  lastTime=performance.now()
  lastDraw=0
  if(!prepared||document.hidden||!saves.check())return
  if(!duet.open&&!modal&&navigator.userActivation?.hasBeenActive===true)audio.release()
  syncClaims()
  hud.invalidate()
}
document.addEventListener('change',event=>{
  const select=event.target
  if(!(select instanceof HTMLSelectElement)||select.id!=='lift-stop')return
  if(g.chooseStop(Number(select.value))){
    select.blur()
    hud.invalidate()
    hud.draw()
  }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)shelter();else foreground()})
document.addEventListener('freeze',shelter)
document.addEventListener('resume',foreground)
window.addEventListener('pageshow',e=>{if(e.persisted)foreground()})
window.addEventListener('storage',e=>{
  if(e.key===null||e.key.startsWith('letsdig.'))saves.check()
})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  if(!prepared)return
  save()
  renderNotice('graphics')
  clearTimeout(graphicsTimer)
  graphicsTimer=window.setTimeout(()=>{if(modal==='graphics')notice?.classList.add('retry')},4000)
})
canvas.addEventListener('webglcontextrestored',()=>{
  clearTimeout(graphicsTimer)
  if(modal==='graphics'){
    notice?.classList.remove('retry')
    world.resize()
    renderNotice('back')
  }
})
const immediateTouch='.mine-keys button[data-do],#hud[data-phase=fire] .dock button[data-do=strike]'
document.addEventListener('pointerdown',e=>{
  if(duet.open||journal.open||coach.open)return
  if(photo.busy||wallet.open||(e.target as HTMLElement).closest('#radio'))return
  if (!prepared || e.button!==0 && e.button!==2)return
  pressAt(e.clientX,e.clientY)
  setInputMode(e.pointerType==='touch'?'touch':'keys')
  if (!beforeInput(!!(e.target as HTMLElement).closest('[data-do="climb"]'))) {e.preventDefault();return}
  const pad=(e.target as HTMLElement).closest<HTMLElement>('.thumbpad')
  if(pad&&g.phase==='mine'&&!g.paused){
    e.preventDefault()
    if(contact<0){
      contact=e.pointerId
      stick=pad
      thumb=''
      centerTap=true
      pad.setPointerCapture(contact)
      moveTouchPad(e,pad)
    }
    return
  }
  const instant=(e.target as HTMLElement).closest<HTMLButtonElement>(immediateTouch)
  if(instant)centerTap=false
  // A second finger may never generate a click. Judge taps at touch-down,
  // while keeping ordinary keyboard activation and single click semantics.
  if(e.pointerType==='touch'&&instant&&!g.paused){
    e.preventDefault()
    if(!instant.disabled){action(instant.dataset.do!);afterInput()}
    return
  }
  if ((e.target as HTMLElement).closest('input,select,button,a,label,.panel,.mine-keys'))return
  if (g.paused)return
  if (e.button===2)g.ping()
  else if(g.phase==='mine') {
    const at=world.point(e.clientX,e.clientY)
    const dx=at.x-g.x,dy=at.y-g.y
    if(!dx&&!dy)g.dig()
    else if(Math.abs(dx)>Math.abs(dy))g.dig(Math.sign(dx),0)
    else g.dig(0,Math.sign(dy))
  } else if(g.phase==='cold'||g.phase==='fire'&&!g.forgePreview||g.phase==='vista')action('strike')
  afterInput()
})
document.addEventListener('contextmenu',e=>{
  if(!(e.target as Element).closest('input,textarea,code,.proof img,a'))e.preventDefault()
})
document.addEventListener('click',e=>{
  const link=(e.target as Element).closest('a[href]')
  if(link instanceof HTMLAnchorElement&&link.matches('.block-invite')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&navigator.clipboard?.writeText){
    e.preventDefault()
    const label=link.querySelector('[aria-live]')!
    void navigator.clipboard.writeText(link.href).then(()=>{
      label.textContent=prefs.lang==='th'?'คัดลอกลิงก์แล้ว':'Link copied'
    },()=>{
      label.textContent=link.href
      link.style.userSelect='text'
    })
    return
  }
  if(link&&prepared){save();audio.ui('link')}
},true)
document.addEventListener('click',e=>{
  const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]')
  if(!b||b.disabled||inputMode==='touch'&&e.detail>0&&b.matches(immediateTouch)||!beforeInput(b.dataset.do==='climb'))return
  if(e.detail)b.blur()
  action(b.dataset.do!)
  afterInput()
})
document.addEventListener('input',e=>{
  const el=e.target
  if(!g.paused)return
  if(el instanceof HTMLTextAreaElement&&el.id==='journey-code'){desk.text=el.value;return}
  if(el instanceof HTMLSelectElement&&el.dataset.var){
    const field=el.dataset.var as Choice
    selectOption(desk,prefs,field,el.value)
    audio.ui('toggle-'+field)
    applyPrefs()
    hud.draw()
    return
  }
  if(!(el instanceof HTMLInputElement)||!el.dataset.var)return
  const field=el.dataset.var!, value=el.valueAsNumber
  audio.ui('slider-'+field+'-'+(field==='latency'?Math.round((value+220)/4.4):value))
  prefs.manual[field as Pin]=true
  el.closest('.gain')?.querySelector('.auto-notch')?.setAttribute('aria-pressed','false')
  const out=el.parentElement?.querySelector('output')
  if(field==='latency')g.latency=prefs.latency=value/1000
  else if (buses.includes(field as Bus)) {
    prefs.levels[field as Bus]=value/100
    audio.volume(field as Bus,value/100)
  }
  if(out)out.textContent=value+(field==='latency'?' ms':'%')
  keep(settingsKey,prefs)
})

function advance(now:number) {
  const dt=clamp((now-lastTime)/1000,0,.25)
  if(now>lastTime)lastTime=now
  if(!duet.open&&!g.paused&&!photo.busy&&!modal&&!journal.open&&!document.hidden){
    if(!publicBuild&&g.stage&&!g.attract&&!wallet.open&&now-lastUse>75_000 && !qa)startIdle()
    if(!publicBuild&&g.attract)showIdle(dt)
    g.tick(dt)
    if(held&&g.phase!=='mine')stopMoving()
    if(held && prefs.repeat!=='single' && g.phase==='mine' && g.time>repeatAfter){
      // Stop repeated input at a decision, keeping contact so a thumb
      // can roll from down to left or right in a single gesture.
      if((arrows[held][0]&&g.dir.y===1&&!g.atBoss)||(arrows[held][1]&&g.atBoss)||(arrows[held][1]===1&&g.bend)
        ||(arrows[held][1]===-1&&(g.outOfReach||g.dir.y===1)))held=''
      else move(held)
      repeatAfter=g.time+.322
    }
  }
  return dt
}
let lastDraw=0
const detailed=!publicBuild&&qa&&new URLSearchParams(location.search).has('timing')
const diagnostics={frames:[] as number[],phase:[] as string[],times:[] as number[],firstFrame:0,ready:0,quality:[] as string[]}
let pixel:((value:number[])=>void)|undefined
function frame(stamp:number){
  if(!prepared)return
  const now=performance.now()
  readPad(now,handlePad)
  if(photo.open||document.hidden||coach.open){
    if(coach.open&&!document.hidden)coach.paint(now)
    lastTime=now
    lastDraw=0
    requestAnimationFrame(frame)
    return
  }
  if(scan.fps&&scan.fps!==device.refresh)device.refresh=scan.fps
  if(!policy.tick(stamp,forceDraw||photo.pending,g.paused)){requestAnimationFrame(frame);return}
  forceDraw=false
  policy.sample(now,!modal&&(g.paused||g.phase!=='cold'||g.strikes>0))
  const dt=advance(now)
  const inspect=detailed&&lastDraw!==0
  if(qa && lastDraw && !document.hidden){
    if(diagnostics.frames.length>=8192){
      diagnostics.frames.length=diagnostics.phase.length=diagnostics.times.length=0
    }
    diagnostics.frames.push(now-lastDraw)
    diagnostics.phase.push(g.phase)
  }
  lastDraw=now
  flush()
  if(now>=checkpointAt){track();checkpointAt=now+257}
  const beforeDraw=inspect?performance.now():0
  world.draw(g,audio,photo.pending||modal?0:dt)
  const beforeHUD=inspect?performance.now():0
  if(photo.pending){
    photo.expose(canvas)
    if(photo.open)audio.hold()
  }
  hud.draw()
  if(g.phase==='hall'){
    const board=chain.melody&&document.querySelector<HTMLElement>('.block-instrument')
    if(board)round.draw(board,prefs.lang,audio,chain.state.main?.status==='verified'?g.nextPingBonus:0)
    if(!board||round.idle)hud.highlight(audio.reply)
    else hud.highlight(-1)
  }
  if(hum.active)hum.draw()
  if(inputMode==='pad')menu.paint(padScene())
  radio.draw()
  // This optional, bounded trace is stripped from the public build. All
  // clocks share performance.timeOrigin with the input and browser probes.
  if(inspect)diagnostics.times.push(now,stamp,beforeDraw-now,beforeHUD-beforeDraw,performance.now()-beforeHUD)
  if (!publicBuild&&pixel) {
    const gl=world.renderer.getContext(), n=32, buffer=new Uint8Array(n*n*4)
    gl.readPixels(Math.floor(gl.drawingBufferWidth/2-n/2),Math.floor(gl.drawingBufferHeight*.47-n/2),n,n,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
    let peak=0,total=0
    for(let i=0;i<buffer.length;i+=4) {
      const v=Math.max(buffer[i],buffer[i+1],buffer[i+2])
      peak=Math.max(v,peak)
      total+=v
    }
    pixel([peak,total/n/n])
    pixel=undefined
  }
  requestAnimationFrame(frame)
}
function diagnosticsApi(){
  let recorder:MediaRecorder
  let packets:Blob[]=[]
  const api={
    view:()=>({
      phase:g.phase,stage:g.stage,day:g.stage?'':prefs.day,seed:g.p.seed,attract:g.attract,lang:prefs.lang,paused:g.paused,time:g.time,age:g.age,
      jumping:g.jumping,jumpLift:g.jumpLift,jumpShift:g.jumpShift,
      strikes:g.strikes,lastStrike:g.lastStrike,x:g.x,y:g.y,dir:g.dir,air:g.air,cap:g.cap,reserve:g.reserve,combo:g.combo,low:g.low,bag:g.bag,gems:g.gems,
      mob:g.mob,lastPing:g.lastPing,targeting:!!g.targeting,help:g.helped,grade:g.pick?.dna.grade,stock:g.p.stock,flawless:g.p.flawless,
      skills:g.p.skills,pingRank:g.p.pingRank,pingsLeft:g.pingsLeft,pingLimit:g.pingLimit,cores:g.p.shadows,coreTypes:g.storedCores,bagCoreTypes:g.carriedCores,coins:g.p.coins,tank:g.p.tank,helper:g.p.helper,mix:g.mix,heat:g.heat,history:g.p.history,
      landmarkCount:g.landmarks.length,light:g.p.light,geodes:g.p.geodes.length,stones:g.stones.length,geode:g.stone,prize:g.prize,guess:g.guess,
      bend:g.bend,landing:g.shaft?.landing,spoils:g.spoils,marks:g.p.marks,boss:g.bossHits,needed:g.needed,zone:g.zone,seals:g.p.seals,form:g.form,orePage:g.orePage,power:g.tool.power,opened:g.p.opened,firstForge:g.firstForgeAt,dna:g.pick?packDNA(g.pick.dna):'',
      name:g.pick?nameOf(g.pick.dna,g.pick.reroll):null,job:g.pick?chain.getEtch(g.pick.dna):null,
      display:{...device,mode:desk.input,fps:policy.fps,target:policy.limit,scale:policy.scale,shade:policy.shadow,fx:policy.effects,trial:policy.seconds},
      network:chain.state,world:world.info,audio:audio.status,beat:g.phase==='fire'?forgeBeat(g.heat):BEAT,latency:g.latency,boot:diagnostics.ready,
    }),
    clock:()=>audio.inputContext.currentTime,
    readFrames:()=>({frames:diagnostics.frames.splice(0),scenes:diagnostics.phase.splice(0),times:diagnostics.times.splice(0)}),
    pixels:()=>new Promise<number[]>(ok=>pixel=ok),
    capture:()=>{
      packets=[]
      recorder=new MediaRecorder(audio.capture(),{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
      recorder.ondataavailable=e=>packets.push(e.data)
      recorder.start(500)
    },
    stop:()=>new Promise<string>(ok=>{
      recorder.onstop=()=>{
        const reader=new FileReader()
        reader.onload=()=>ok(String(reader.result).split(',')[1])
        reader.readAsDataURL(new Blob(packets,{type:'audio/webm'}))
      }
      recorder.stop()
    }),
  }
  Object.defineProperty(window,'__dig',{value:api})
}
async function bootGame(){
  if(bootFailed)return
  progress(1)
  performance.mark('world-start')
  device.refresh=scan.fps
  policy.configure()
  world=new World(canvas,prefs,policy)
  performance.mark('world-built')
  chain.start()
  survey()
  const fonts=Promise.all(['700 26px Chakra','500 19px Plex','600 20px Plex','700 23px Plex'].map(f=>document.fonts.load(f,'ลงเหมือง Dig')))
  const gpuReady=world.load(g).then(()=>progress(3))
  progress(2)
  await fonts
  performance.mark('fonts')
  await Promise.all([prepareHud(data,world,gpuReady,rehearseUntil),(prefs.stage||qa)?localBank:audio.first])
  performance.mark('hud-ready')
  // A delayed import or GPU pass can finish after the fallback film opens.
  // Only an explicit retry should replace that screen or restart audio.
  if(bootFailed)return
  hud=new Hud(data,world)
  syncClaims()
  const early=takeOver()
  inputMode=desk.input=early.input
  applyPrefs()
  if(!publicBuild&&qa)diagnosticsApi()
  const continuing=saves.resumed&&g.phase!=='cold'
  restoreGreeting=!prefs.stage&&saves.awayMs>0&&g.p.met
  // A reload takes longer than the anti-repeat window. Honour the first tap.
  if(saves.resumed&&g.phase==='cold')g.lastStrike=Math.min(g.lastStrike,g.time-.11)
  for(let i=0;!continuing&&i<early.times.length;i++){
    if(i>0)g.tick((early.times[i]-early.times[i-1])/1000)
    g.coldStrike()
    tapped.push(g.time)
  }
  // Handoff is not another strike. Retain the elapsed time since the
  // physical hit so a fresh press on the first frame is not debounced.
  if(!continuing&&early.times.length&&g.phase==='cold')
    g.tick(Math.min(.11,(performance.now()-early.times[early.times.length-1])/1000))
  // Sound already landed in the original gesture. Keep the last physical
  // reaction and the title cue without repeating earlier anvil attacks.
  if(!continuing&&early.times.length&&g.strikes){
    for(const e of g.events){
      if(e.type==='fx'&&e.id==='anvil')continue
      event(e)
    }
    g.events.length=0
    world.event({type:'fx',id:'anvil',power:.68+g.strikes*.14,pan:0},g,audio.level,false)
    calibrateDevice()
    if(early.next)g.dive()
    flush()
  }
  if(early.opening&&!saves.conflict)pause(true)
  // Restoring a Hall save skips the phase event. Use the link again for
  // read-only verification, including after a mobile wallet round trip.
  if(continuing&&g.phase==='hall'&&!g.attract&&!saves.conflict)loadHall()
  hud.draw()
  const activate=document.createElement('button')
  activate.id='pad-audio'
  activate.textContent=prefs.lang==='th'?'แตะเพื่อเปิดเสียง':'Tap for audio'
  document.body.append(activate)
  prepared=true
  lastTime=lastUse=performance.now()
  diagnostics.ready=lastTime
  performance.mark('dig-ready')
  boot.remove()
  const build=document.documentElement.dataset.version
  if(publicBuild&&build)stopUpdates=watchRelease(build,changed=>{
    data.update=changed
    if(g.phase==='camp')hud.invalidate()
  })
  if(early.focus&&!g.paused&&g.phase==='cold')document.querySelector<HTMLButtonElement>('#hud [data-do="'+early.focus+'"]')?.focus({preventScroll:true})
  if(issue)reportSave()
  if(document.hidden)shelter()
  else if(!saves.conflict&&continuing&&!early.next&&!early.opening)renderNotice('continue')
  else if(!saves.conflict&&restoreGreeting&&g.phase!=='cold')greet()
  requestAnimationFrame(frame)
}
let fatal=false
function suspendOnError(){
  if(fatal)return
  fatal=true
  if(prepared){
    try{save()}catch{/* Keep the last atomic checkpoint. */}
    notice?.remove()
    prepared=false
  }
  rescue('play')
}
window.addEventListener('error',e=>{if(e.error&&e.target===window)suspendOnError()})
window.addEventListener('unhandledrejection',e=>{
  if((e.reason as Error)?.name!=='AbortError')suspendOnError()
})
void bootGame().catch(()=>rescue('load'))
window.addEventListener('pagehide',e=>{
  shelter()
  if(e.persisted)return
  stopUpdates?.()
  saves.dispose()
  hum.close()
  radio.close(true)
  chain.stop()
  audio.dispose()
})
