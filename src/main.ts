import './ui/menu.css'
import { publicBuild } from './assets.ts'
import './ui/input.css'
import './ui/phone.css'
import './ui/hum.css'
import './ui/day.css'
import { Hum } from './input/hum.ts'
import { direction,PadMenu,pollPads,type Control } from './input/pad.ts'
import { recordedRemark } from './audio/facts.ts'
import { occlusion, type Scene } from './audio/index.ts'
import { qa,prefs,canvas,audio,localBank,boot,takeOver,rescue,progress } from './first.ts'
import { discover,reconcile,remember } from './records.ts'
import { ChainClient, packDNA } from './chain/index.ts'
import { BEAT, calibrate } from './core/beat.ts'
import { clamp, firstWords, nameOf } from './core/dna.ts'
import { DigGame, type GameEvent } from './core/game.ts'
import { Contact } from './core/contact.ts'
import { Dialogue } from './core/dialogue.ts'
import { LINES, type LineId } from './core/lines.ts'
import { utcDay } from './core/day.ts'
import { Recovery,type SaveIssue } from './storage/recovery.ts'
import { interruption,returning,resumePlate,type Notice } from './ui/returning.ts'
import { restore } from './core/profile.ts'
import { Photo } from './ui/photo.ts'
import { WalletDialog } from './ui/wallet.ts'
import { Hud, prepareHud } from './ui/hud.ts'
import { instrument } from './ui/exhibit.ts'
import type { PanelState } from './ui/panels.ts'
import { keep, settingsKey, buses, type Bus } from './ui/settings.ts'
import { World } from './world/index.ts'
import { Radio } from './echo/radio.ts'
import { pair } from './ui/copy.ts'
import { pressAt } from './ui/press.ts'
import './ui/casting.css'
import './ui/diving.css'
import './ui/ironwork.css'
import './ui/archive.css'
import './ui/returning.css'

const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
let prepared=false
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
const chain=new ChainClient(()=>{
  if(!hud)return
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
const data:PanelState={g,prefs,net:chain,wide:gallery.matches}
gallery.addEventListener('change',()=>{data.wide=gallery.matches;hud?.invalidate()})
const hum=new Hum(audio,prefs,()=>hud.announce(pair('เปิดไมค์ไม่ได้ กดตามจังหวะได้เลย','Mic unavailable. Tap on the beat.'),3,'bad'))
const photo=new Photo(()=>g,chain,prefs,()=>{
  held=''
  lastTime=lastUse=performance.now()
  audio.release()
},()=>hud.announce(pair('บันทึกภาพไม่ได้','Couldn’t save this image'),3,'bad'),()=>{
  action('language')
  photo.layout()
})
const wallet=new WalletDialog(chain,()=>g,prefs,()=>{lastUse=lastTime=performance.now();held=''})
const radio=new Radio({game:()=>g,prefs,audio,online:!publicBuild&&!qa,project:(x,y)=>world.project(x,y,.47),
  active:()=>{lastUse=performance.now();held='';audio.unlock()},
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
function applyPrefs(){
  if(prefs.stage)prefs.captions=true
  g.latency=prefs.latency
  muted=prefs.muted
  audio.mute(muted)
  for(const b of buses)audio.volume(b,prefs.levels[b])
  keep(settingsKey,prefs)
  hud.invalidate()
}
function updateAudio(){
  let scene:Scene='surface'
  if(g.phase==='cold')scene='cold'
  else if(g.phase==='vista' && g.age>.87)scene='vista'
  else if(g.inPit)scene=g.atBoss?'boss':'mine'
  else if(g.phase==='shop' || g.phase==='hall' || g.phase==='birth')scene=g.phase
  else if(g.forging)scene='forge'
  audio.update({time:g.time,scene,working:g.phase==='fire',listening:g.listening,air:g.inPit?g.air/g.cap:1,depth:g.inPit?g.floor:0,shade:g.mob?.kind,threat:g.danger,layers:g.layers,
    bag:g.inPit?g.bag:undefined,paused:g.paused,link:g.inPit?g.hearing:1,stage:g.stage,lang:prefs.lang,live:liveMode&&!g.attract&&scene!=='hall'})
}
function speak(id:LineId){
  if(g.air<=0)return
  const entry=LINES[id]
  const seconds=audio.say(id)
  hud.say(entry,entry.speaker,Math.max(2.29,seconds+.53,entry[prefs.lang].length/16))
}
function event(e: GameEvent) {
  world.event(e,g,audio.level,e.type==='fx'&&e.id==='anvil'&&audio.starting)
  hud.event(e)
  switch(e.type) {
    case 'phase':
      held=''
      contact=-1
      dialogue.clear()
      if(e.phase==='camp'&&restoreGreeting)greet()
      // The first vista line is 1.85 s after the fracture. Leave a short
      // warning tail intact, and ease a longer call out under the impact.
      if(e.phase==='vista'){
        if(audio.voiceRemaining>1.55){audio.stopVoice(.23);hud.silence()}
        else if(!audio.voiceRemaining)hud.silence()
      }else if(['cold','fire','quench','collapse','geode'].includes(e.phase)){audio.stopVoice();hud.silence()}
      if(e.phase==='hall'&&!g.attract)void chain.refresh()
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
      dialogue.line(g.time,e.kind==='memory'?'again':e.coins>=20?'rich':'poor',.09,e)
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
  const facts={kind:e.kind,coins:e.coins,floor:e.floor,collapsed:e.collapsed}
  const line=recordedRemark(facts)
  void audio.remark(facts,line,!g.attract).then(words=>{
    if(words)hud.say(words,'echo',Math.max(2.65,audio.voiceRemaining+.35,words[prefs.lang].length/14))
  })
}
function changeGame(next:DigGame) {
  landing.clear()
  hum.close()
  wallet.close()
  radio.close(true)
  g=data.g=next
  syncClaims()
  g.latency=prefs.latency
  held=''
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
  held=''
  g.paused=state
  if(state){hum.close();radio.close(true);audio.stopVoice();hud.silence()}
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
  held=''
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
function action(id:string){
  audio.ui(id==='strike'&&g.phase==='forge'?'fire':id)
  const [kind,tail]=id.split('-')
  const index=Number(tail)
  if(id==='settings'||id==='resume') {pause(!g.paused);return}
  if(id==='language'){
    prefs.lang=prefs.lang==='en'?'th':'en'
    document.title="Let's Dig · "+(prefs.lang==='th'?'ฟังให้ดี แล้วขุดให้ลึก':'Listen before you dig.')
    applyPrefs();return
  }
  if(id==='mute'){prefs.muted=!prefs.muted;applyPrefs();return}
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
    } else if (tail==='captions'||tail==='motion'||tail==='flash'||tail==='shake'){
      if(tail==='captions'&&prefs.stage)return
      prefs[tail]=!prefs[tail]
      if(tail==='motion'&&!prefs.motion)prefs.shake=false
    }
    applyPrefs();return
  }
  if(g.paused)return
  if(id==='daily'&&g.phase==='camp'&&!prefs.stage&&!g.attract){
    save()
    prefs.day=prefs.day?'':utcDay()
    changeGame(load())
    if(!saves.resumed){g.phaseTo('camp');g.strikes=4}
    applyPrefs()
    save()
    audio.fx('ui')
    hud.announce(prefs.day?
      pair('เหมืองประจำวัน · '+prefs.day+' UTC','Daily mine · '+prefs.day+' UTC'):
      pair('กลับเหมืองเดิมแล้ว','Story restored'),2.44,'good')
    return
  }
  if(id==='photo'){
    photo.request()
    if(photo.pending){radio.close(true);held='';contact=-1}
    return
  }
  if(id==='wallet'){held='';dialogue.clear();audio.stopVoice();hud.silence();wallet.show();return}
  if(id==='radio'){held='';hum.close();radio.toggle();return}
  if(id==='hum'&&!radio.open){void hum.toggle(g);return}
  if(id==='back') {
    if (['camp','mine','fire'].includes(g.phase))pause(true)
    else g.back()
    return
  }
  if(id==='retry'||(id==='strike'&&g.phase==='collapse')){g.retry();return}
  if(id==='strike'){
    if(g.phase==='cold'){
      const n=g.strikes
      g.coldStrike()
      if(g.strikes>n){tapped.push(g.time);hud.invalidate()}
      if(g.strikes===4 && !prefs.latency)g.latency=calibrate(tapped)
    } else if(g.phase==='camp'||g.phase==='birth')g.dive()
    else if(g.phase==='mine')g.dig()
    else if(g.phase==='geode'){
      if(g.prize){if(g.time-g.openedAt>.76)g.geodes()}
      else g.crack()
    }
    else if(g.phase==='shop'){if(g.sellable)g.sell();else{g.back();g.dive()}}
    else if(g.phase==='forge')g.startFire()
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
    hud.announce(pair('กำลังฟัง · '+focus.name.th,'Listening · '+focus.name.en),2.07,'good')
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
  else if (id==='fire'||id==='quick')g.startFire(id==='quick')
  else if (id==='gift')g.rerollTool()
  else if (id==='prev'||id==='next')g.showPick(id==='prev'?-1:1)
  else if (id==='sound-pick' && g.pick){
    dialogue.clear();audio.stopVoice();hud.silence()
    audio.signature(g.pick.dna)
    hud.announce(pair('เสียงอีเต้อ','Pick signature'),1.37,'good')
  }
  else if (id==='rename' && g.pick && !chain.getEtch(g.pick.dna))g.rename()
  else if (id==='etch' && !g.attract && g.pick && g.phase==='birth'){
    if(chain.etch(g.pick.dna,g.pick.reroll))audio.fx('ui')
    else chain.retry()
    hud.invalidate()
  }
  else if((id==='archive'||id==='picks') && g.phase==='hall'){
    g.archive=id==='archive'
    world.strum()
    audio.stopReplies()
    data.heard=undefined
    hud.invalidate()
    if(chain.state.status==='online')void chain.refresh(0)
  }
  else if (id==='refresh')void chain.refresh()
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
function beforeInput(){
  if(!prepared||wallet.open||photo.busy||modal||document.hidden)return false
  if(document.documentElement.dataset.unlock)delete document.documentElement.dataset.unlock
  audio.unlock()
  if(inactive())return false
  advance(performance.now())
  return true
}
function afterInput(){
  flush()
  track()
  hud.draw()
}
const menu=new PadMenu()
let inputMode='keys'
const touchOnly=matchMedia('(pointer:coarse)')
function setInputMode(mode:'keys'|'pad'|'touch'){
  // Keep the touch targets on a small phone with an external keyboard.
  if(mode==='keys'&&touchOnly.matches&&Math.min(innerWidth,innerHeight)<=620)mode='touch'
  if(mode===inputMode)return
  if(inputMode==='pad')menu.clear()
  inputMode=mode
  document.documentElement.dataset.input=mode
  held=''
}
if(touchOnly.matches)setInputMode('touch')
const padScene=()=>g.paused?'pause':radio.open?'radio':g.phase
const padDirs={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}
function handlePad(c:Control){
  if(!prepared)return
  if(modal){if(c==='confirm')takeSeat();return}
  if(photo.busy){
    if(c==='back'||c==='pause')photo.close()
    if(c==='language'){action('language');photo.layout()}
    return
  }
  if(wallet.open){
    if(c==='back')wallet.close()
    return
  }
  setInputMode('pad')
  // Browsers may require a trusted click before allowing gamepad audio.
  if(navigator.userActivation?.hasBeenActive===false){
    document.documentElement.dataset.unlock='true'
    if(inactive())return
  }else if(!beforeInput())return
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
    if(direction(c))move(padDirs[c])
    else if(c==='ping')action('ping')
    else if(c==='ascend')action('climb')
    else if(c==='strike'||c==='confirm')action('strike')
  }
  else if(!g.paused&&(g.phase==='fire'||g.phase==='vista')){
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
const readPad=pollPads(handlePad)
let contact=-1
let padBox:DOMRect|undefined
function moveTouchPad(e:PointerEvent,el:HTMLElement){
  const r=padBox??=el.getBoundingClientRect()
  const dx=(e.clientX-r.left)/r.width-.5
  const dy=(e.clientY-r.top)/r.height-.5
  const d=Math.max(Math.abs(dx),Math.abs(dy))
  const dir=d<.09||d>.74?'':Math.abs(dx)>Math.abs(dy)?dx<0?'ArrowLeft':'ArrowRight':dy<0?'ArrowUp':'ArrowDown'
  if(held===dir)return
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
  contact=-1
  padBox=undefined
  held=''
  document.querySelector('.thumbpad')?.removeAttribute('data-direction')
}
window.addEventListener('resize',()=>{padBox=undefined;held='';contact=-1})
document.addEventListener('pointermove',e=>{
  if(e.pointerId!==contact)return
  const el=document.querySelector<HTMLElement>('.thumbpad')
  if(el)moveTouchPad(e,el)
})
for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)document.addEventListener(name,endTouch)

document.addEventListener('keydown',e=>{
  if(!prepared || wallet.open || e.altKey || e.ctrlKey || e.metaKey || ['Tab','F5','F11','F12','ShiftLeft','ShiftRight'].includes(e.code))return
  if(modal){
    if(!e.repeat&&(e.code==='Space'||e.code==='Enter')){e.preventDefault();takeSeat()}
    if(e.code==='KeyL'&&!e.repeat){e.preventDefault();action('language');renderNotice(modal)}
    return
  }
  if(photo.busy){
    if(e.code==='KeyI'||e.code==='Escape'){e.preventDefault();if(!e.repeat)photo.close()}
    else if(e.code==='KeyL'){e.preventDefault();if(!e.repeat){action('language');photo.layout()}}
    else if(e.code==='KeyM'){e.preventDefault();if(!e.repeat)action('mute')}
    return
  }
  setInputMode('keys')
  const code=e.code
  if(radio.open){
    lastUse=performance.now()
    if(code==='Escape'){e.preventDefault();radio.close();return}
    if(e.target instanceof HTMLInputElement && e.target.closest('#radio'))return
    if(code==='KeyV'){e.preventDefault();if(!e.repeat)radio.hold(true);return}
  }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) {
    if(code!=='Escape' && code!=='KeyL' && code!=='KeyM')return
  }
  if(e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&['Space','Enter'].includes(code))return
  if(e.repeat){e.preventDefault();return}
  if(!beforeInput()){e.preventDefault();return}
  const digit=code.startsWith('Digit')?Number(code.at(-1)):stageDigits[code]
  if(code==='KeyL' || code==='KeyM')action(actions[code])
  else if(g.paused){if(code==='Escape'||code==='Slash')action('resume')}
  else if(!publicBuild&&prefs.stage && digit!==undefined)jump(digit)
  else if(g.phase==='cold') action('strike')
  else if(g.phase==='mine' && code in arrows){
    move(code)
    held=code
    repeatAfter=g.time+.314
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
document.addEventListener('keyup',e=>{if(e.code==='KeyV')radio.hold(false);if(e.code===held)held=''})
window.addEventListener('blur',()=>{held='';contact=-1;hum.close();radio.hold(false)})
let modal:Notice|undefined,notice:HTMLDivElement|undefined
let graphicsTimer=0
const canResume=()=>!saves.conflict&&!document.hidden
function renderNotice(kind:Notice){
  if(!prepared)return
  if(saves.conflict)kind='conflict'
  if(kind==='graphics'||kind==='conflict'){wallet.close();radio.close(true);photo.close()}
  if(!notice){
    notice=document.createElement('div')
    notice.id='retake'
    notice.setAttribute('role','alertdialog')
    notice.setAttribute('aria-modal','true')
    document.body.append(notice)
    notice.addEventListener('click',e=>{if((e.target as Element).closest('button'))takeSeat()})
  }
  modal=kind
  notice.innerHTML=resumePlate(g,prefs.lang,kind,saves.awayMs)
  notice.querySelector('button')!.focus({preventScroll:true})
  document.getElementById('hud')!.inert=true
  held=''
  contact=-1
  lastDraw=0
  audio.hold()
}
function takeSeat(){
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
  if(g.phase==='fire'||g.phase==='quench')return
  hud.say(line,'echo',Math.min(5,Math.max(2.7,line[prefs.lang].length/16)))
  audio.ui('resume')
}
function shelter(){
  lastTime=performance.now()
  if(!prepared)return
  held=''
  contact=-1
  photo.close()
  hum.close()
  radio.close(true)
  wallet.close()
  if(!g.attract)save()
  if(!modal&&!g.paused&&!g.attract&&g.phase!=='cold')renderNotice('back')
  audio.hold()
}
function foreground(){
  lastTime=performance.now()
  lastDraw=0
  if(!prepared||document.hidden||!saves.check())return
  if(!modal&&navigator.userActivation?.hasBeenActive===true)audio.release()
  syncClaims()
  hud.invalidate()
}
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
  if(photo.busy||wallet.open||(e.target as HTMLElement).closest('#radio'))return
  if (!prepared || e.button!==0 && e.button!==2)return
  pressAt(e.clientX,e.clientY)
  setInputMode(e.pointerType==='touch'?'touch':'keys')
  if (!beforeInput()) {e.preventDefault();return}
  const pad=(e.target as HTMLElement).closest<HTMLElement>('.thumbpad')
  if(pad&&g.phase==='mine'&&!g.paused){
    e.preventDefault()
    if(contact<0){
      contact=e.pointerId
      pad.setPointerCapture(contact)
      padBox=pad.getBoundingClientRect()
      if(Math.abs((e.clientX-padBox.left)/padBox.width-.5)<.09&&Math.abs((e.clientY-padBox.top)/padBox.height-.5)<.09){
        action('strike')
        afterInput()
      }else moveTouchPad(e,pad)
    }
    return
  }
  const instant=(e.target as HTMLElement).closest<HTMLButtonElement>(immediateTouch)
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
  } else if(g.phase==='cold'||g.phase==='fire'||g.phase==='vista')action('strike')
  afterInput()
})
document.addEventListener('contextmenu',e=>e.preventDefault())
document.addEventListener('click',e=>{
  const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]')
  if(!b||b.disabled||inputMode==='touch'&&e.detail>0&&b.matches(immediateTouch)||!beforeInput())return
  if(e.detail)b.blur()
  action(b.dataset.do!)
  afterInput()
})
document.addEventListener('input',e=>{
  const el=e.target
  if (el instanceof HTMLSelectElement && el.dataset.var==='quality') {
    prefs.quality=el.value as typeof prefs.quality
    keep(settingsKey,prefs)
  }
  if(!(el instanceof HTMLInputElement)||!el.dataset.var)return
  const field=el.dataset.var!, value=el.valueAsNumber
  audio.ui('slider-'+field+'-'+(field==='latency'?Math.round((value+220)/4.4):value))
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
  if(!g.paused&&!photo.busy&&!modal&&!document.hidden){
    if(!publicBuild&&g.stage&&!g.attract&&!wallet.open&&now-lastUse>75_000 && !qa)startIdle()
    if(!publicBuild&&g.attract)showIdle(dt)
    g.tick(dt)
    if(held && g.phase==='mine' && g.time>repeatAfter){
      move(held)
      repeatAfter=g.time+.322
    }
  }
  return dt
}
let lastDraw=0
const diagnostics={frames:[] as number[],phase:[] as string[],firstFrame:0,ready:0,quality:[] as string[]}
let pixel:((value:number[])=>void)|undefined
function frame(){
  if(!prepared)return
  const now=performance.now()
  readPad(now)
  if(photo.open||document.hidden){
    lastTime=now
    lastDraw=0
    requestAnimationFrame(frame)
    return
  }
  const dt=advance(now)
  if(qa && lastDraw && !document.hidden){
    diagnostics.frames.push(now-lastDraw)
    diagnostics.phase.push(g.phase)
  }
  lastDraw=now
  flush()
  if(now>=checkpointAt){track();checkpointAt=now+257}
  world.draw(g,audio,photo.pending||modal?0:dt)
  if(photo.pending){
    photo.expose(canvas)
    if(photo.open)audio.hold()
  }
  hud.draw()
  if(g.phase==='hall')hud.highlight(audio.reply)
  if(hum.active)hum.draw()
  if(inputMode==='pad')menu.paint(padScene())
  radio.draw()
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
      strikes:g.strikes,lastStrike:g.lastStrike,x:g.x,y:g.y,air:g.air,cap:g.cap,reserve:g.reserve,low:g.low,bag:g.bag,gems:g.gems,
      mob:g.mob,help:g.helped,grade:g.pick?.dna.grade,stock:g.p.stock,flawless:g.p.flawless,
      coins:g.p.coins,tank:g.p.tank,helper:g.p.helper,mix:g.mix,heat:g.heat,history:g.p.history,
      landmarkCount:g.landmarks.length,light:g.p.light,geodes:g.p.geodes.length,stones:g.stones.length,geode:g.stone,prize:g.prize,guess:g.guess,
      marks:g.p.marks,boss:g.bossHits,needed:g.needed,zone:g.zone,seals:g.p.seals,form:g.form,orePage:g.orePage,power:g.tool.power,opened:g.p.opened,firstForge:g.firstForgeAt,dna:g.pick?packDNA(g.pick.dna):'',
      name:g.pick?nameOf(g.pick.dna,g.pick.reroll):null,job:g.pick?chain.getEtch(g.pick.dna):null,
      network:chain.state,world:world.info,audio:audio.status,beat:BEAT,latency:g.latency,boot:diagnostics.ready,
    }),
    clock:()=>audio.inputContext.currentTime,
    readFrames:()=>({frames:diagnostics.frames.splice(0),scenes:diagnostics.phase.splice(0)}),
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
  progress(1)
  performance.mark('world-start')
  world=new World(canvas,prefs)
  performance.mark('world-built')
  chain.start()
  const fonts=Promise.all(['700 26px Chakra','500 19px Plex','600 20px Plex','700 23px Plex'].map(f=>document.fonts.load(f,'ลงเหมือง Dig')))
  const gpuReady=world.load(g).then(()=>progress(3))
  progress(2)
  await fonts
  performance.mark('fonts')
  await Promise.all([prepareHud(data,world,gpuReady),(prefs.stage||qa)?localBank:audio.first])
  performance.mark('hud-ready')
  hud=new Hud(data,world)
  syncClaims()
  applyPrefs()
  if(!publicBuild&&qa)diagnosticsApi()
  const early=takeOver()
  const continuing=saves.resumed&&g.phase!=='cold'
  restoreGreeting=!prefs.stage&&saves.awayMs>0&&g.p.met
  // A reload takes longer than the anti-repeat window. Honour the first tap.
  if(saves.resumed&&g.phase==='cold')g.lastStrike=Math.min(g.lastStrike,g.time-.11)
  for(let i=0;!continuing&&i<early.times.length;i++){
    if(i>0)g.tick((early.times[i]-early.times[i-1])/1000)
    g.coldStrike()
    tapped.push(g.time)
  }
  // Sound already landed in the original gesture. Keep the last physical
  // reaction and the title cue without repeating earlier anvil attacks.
  if(!continuing&&early.times.length&&g.strikes){
    for(const e of g.events){
      if(e.type==='fx'&&e.id==='anvil')continue
      event(e)
    }
    g.events.length=0
    world.event({type:'fx',id:'anvil',power:.68+g.strikes*.14,pan:0},g,audio.level,false)
    if(g.strikes===4&&!prefs.latency)g.latency=calibrate(tapped)
    if(early.next)g.dive()
    flush()
  }
  hud.draw()
  const activate=document.createElement('button')
  activate.id='pad-audio'
  activate.textContent='แตะเพื่อเปิดเสียง · Tap for audio'
  document.body.append(activate)
  prepared=true
  lastTime=lastUse=performance.now()
  diagnostics.ready=lastTime
  performance.mark('dig-ready')
  boot.remove()
  if(issue)reportSave()
  if(document.hidden)shelter()
  else if(!saves.conflict&&continuing&&!early.next)renderNotice('continue')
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
  saves.dispose()
  hum.close()
  radio.close(true)
  chain.stop()
  audio.dispose()
})
