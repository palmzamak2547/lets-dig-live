import QRCode from 'qrcode'
import { liftPlate,refreshMetal,rollValues,setPlate } from './press.ts'
import { instrument } from './exhibit.ts'
import { mainTarget } from '../chain/main-song.ts'
import { SHADES } from '../core/shades.ts'
import { FLOORS, RUBBLE } from '../core/mine.ts'
import { BEAT, LISTEN_AT, REPLY_AT, beatError, forgeReward, grade } from '../core/beat.ts'
import { ORES, clamp, sum } from '../core/dna.ts'
import { HEROES, type Speaker, type Text } from '../core/lines.ts'
import { CLIMB, COMBO_STEP, DigGame, type GameEvent, type Phase } from '../core/game.ts'
import { fresh } from '../core/profile.ts'
import type { World } from '../world/index.ts'
import { coreNames, cueText, labels, pair, textFor } from './copy.ts'
import { icon, key, gem, esc } from './symbols.ts'
import { meters } from './cabinet.ts'
import { panel, top, settings, type PanelState } from './panels.ts'
const targets=new Map<string,HTMLElement>()
function node(selector:string){
  const cached=targets.get(selector)
  if(cached?.isConnected)return cached
  const element=document.querySelector<HTMLElement>(selector)!
  if(element)targets.set(selector,element)
  return element
}
const caption=(s:string,l:'en'|'th')=>esc(s.replace(/[!！]/g,l==='en'?'.':''))
const bars=Array.from({length:5},(_,n)=>[0,1,2,3].map(i=>'<i'+(i>=n?' class="off"':'')+'></i>').join(''))
const put=(selector:string,text: string|number)=>{
  const n=node(selector)
  if(n && n.textContent!==String(text))n.textContent=String(text)
}
const oreLabels=ORES.map((_,i)=>'#ore'+i)
const digit=(v:number)=>String(v).padStart(2,'0')
type Message={text:Text;expires:number;kind:string}
type Caption={text:Text;expires:number;speaker:Speaker}

/** Warm Skia's first-use shadow, gradient, glyph and SVG raster paths.
 * Chrome on D3D11 otherwise blocks the first mine frame for hundreds of ms.
 * This single inert layer is composited to black and discarded before input.
 */
export async function prepareHud({prefs,net,wide,desk}:PanelState,world:World,gpuReady:Promise<void>,rehearseUntil:number){
  const el=node('#hud')
  el.inert=true
  el.classList.add('warm')
  el.dataset.phase='mine'
  const g=new DigGame(fresh(1),true),data={g,prefs,net,wide,desk}
  const samples:string[]=[]
  g.jump(1)
  samples.push(top(data),panel(data))
  g.jump(2)
  samples.push(panel(data))
  for(const id of [6,7,11]) {
    g.jump(id)
    samples.push(panel(data))
  }
  g.hall()
  samples.push(panel(data))
  g.jump(7)
  g.startFire()
  samples.push(panel(data))
  el.innerHTML='<div id="panel">'+samples.map(s=>'<div class="prime">'+s+'</div>').join('')+'</div>'+
    '<div id="speech"><div class="speaker">'+icon('echo')+'Echo</div><div class="speech-text"><b>เอคโค</b><span>Kubit</span></div></div>'+
    '<div class="popup note" style="left:28%;top:30%;--tint:#bef7ff">C4</div><div id="announcement"><b>Echo</b><small>Ping</small></div>'
  el.querySelectorAll('[hidden]').forEach(n=>n.removeAttribute('hidden'))
  node('#air-meter').style.setProperty('--air','63%')
  node('#air-mark').style.left='25%'
  node('#aim').style.cssText='--power:.6;--expand:1.14;transform:translate3d(43vw,34vh,0) scale(1.23)'
  node('#aim').classList.add('lit')
  node('#rhythm').style.setProperty('--gap','3.8rem')
  node('#air-arc').setAttribute('stroke-dashoffset','37')
  node('#lesson').innerHTML=key('Q')+' Echo'
  node('#heat').style.height='73%'
  node('#hammer-track').style.setProperty('--beat','24%')
  node('#hits i').classList.add('perfect')
  node('#bossbar i').classList.add('filled')
  put('#air-number','52')
  put('#air-percent','62%')
  put('#floor','02')
  put('#row','02 of 06')
  put('#cost','7 O₂')
  put('#link-strength','▮▮▮▮')
  await document.fonts.ready
  await Promise.all([gpuReady,new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))])
  const finish=()=>{
    el.replaceChildren()
    el.className=''
    el.inert=false
  }
  // The live world and fonts are ready. On a slow GPU, skip any remaining
  // off-screen examples so the player's first four taps can land in camp.
  if(performance.now()>=rehearseUntil)return finish()
  // The oxygen dial and crosshair use different raster paths in motion.
  // Run both a normal frame and an alarm frame at their real sizes.
  el.className=''
  const rehearsal=new Hud(data,world)
  g.jump(2)
  for(let i=0;i<10;i++){
    if(performance.now()>=rehearseUntil)return finish()
    if (i===3) rehearsal.say(pair('สวัสดีครับ','Hello.'),'echo',1)
    if (i===5) {g.jump(5);rehearsal.invalidate()}
    if (i===8) g.ping()
    g.tick(.057)
    rehearsal.draw()
    world.presentBlack()
    node('#aim').style.transform='translate3d(50vw,55vh,0) translate(-50%,-50%) scale('+(1.112+i*.03)+')'
    await new Promise(requestAnimationFrame)
  }
  // The many engraved switches share a raster pass. Warm the real
  // access leaf without giving it focus or changing any preferences.
  if(desk){
    g.paused=true
    rehearsal.invalidate()
    rehearsal.draw()
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    g.paused=false
    rehearsal.invalidate()
  }
  // Return with a full bag to exercise the bank and the safe-lift summary.
  // This rehearsal never dispatches events to the live profile.
  g.climb()
  g.tick(CLIMB+.01)
  rehearsal.silence()
  rehearsal.draw()
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  // Clear the first raster of the counter, its receipt and the crucible.
  // The static icon sheet above cannot warm their live compositor layers.
  for(const id of [6,0,7]){
    if(performance.now()>=rehearseUntil)return finish()
    if(id)g.jump(id)
    else {g.sell();rehearsal.announce(pair('ขายแล้ว','Sold'),1,'good')}
    rehearsal.invalidate()
    rehearsal.draw()
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  }
  g.jump(11)
  rehearsal.invalidate()
  rehearsal.draw()
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  // The split gallery has different text masks and compositor layers.
  // Draw the same responsive layout that will receive the first real pick.
  g.hall()
  rehearsal.draw()
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  g.jump(9)
  g.tick(BEAT - g.time%BEAT)
  g.dig(0,1)
  rehearsal.draw()
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  finish()
}
export class Hud {
  private main=node('#hud')
  private scene:HTMLElement
  private toolbar:HTMLElement
  private overlay:HTMLElement
  private caption:HTMLElement
  private alert:HTMLElement
  private flags:HTMLElement
  private floating:HTMLElement
  private msg?:Message
  private voice?:Caption
  private prev:Phase|'init'='init'
  private redraw=true
  private sceneFade?:Animation
  private stamps=new Map<string,string>()
  private sounding=-1
  private lastSecond=-1
  private memo=''
  private beatIndex=-1
  private hits=-1
  private bossCount=-1
  private studs?:NodeListOf<HTMLElement>
  private qrs=new Map<string,string>()
  private lastNote=new Float64Array(ORES.length).fill(-100)
  private menuOpen=false
  private readAt=0
  private lastLang=''
  private captionKey:Caption|null|undefined=null
  private entry=-1
  private zone=-1
  constructor(private data:PanelState,private world:World) {
    this.main.innerHTML='<div id="panel"></div><div id="bar"></div><div id="events"></div><div id="announcement" role="status"></div><div id="speech" aria-live="polite"></div><div id="flags"></div><div id="options"></div>'
    this.scene=node('#panel')
    this.toolbar=node('#bar')
    this.overlay=node('#options')
    this.caption=node('#speech')
    this.alert=node('#announcement')
    this.flags=node('#flags')
    this.floating=node('#events')
  }
  highlight(ore:number){
    if(ore===this.sounding)return
    this.sounding=ore
    const row=this.scene.querySelector('.stand-notes')
    if(row){
      row.querySelector('.sounding')?.classList.remove('sounding')
      if(ore>=0)row.querySelector('[data-note="'+ore+'"]')?.classList.add('sounding')
    }else if(ore>=0){
      const o=ORES[ore]
      this.announce(pair(o.th+' เสียง '+o.note,o.en+' plays '+o.note),.595,'pinging')
    }
  }
  invalidate(){this.redraw=true}
  clear(){
    this.msg=this.voice=undefined
    this.floating.replaceChildren()
    this.prev='init'
    this.stamps.clear()
    this.invalidate()
  }
  announce(text:Text,duration=1.82,kind='') {
    this.msg={text,expires:this.data.g.time+duration,kind}
  }
  say(text:Text,who:Speaker,duration:number) {
    this.voice={text,expires:this.data.g.time+duration,speaker:who}
  }
  silence(){this.voice=undefined}
  clearReceipt(){this.msg=undefined}
  private float(markup:string,x:number,y:number,hue:string,kind=''){
    const item=document.createElement('div')
    item.className='popup '+kind
    item.innerHTML=markup
    item.style.cssText='left:'+x+'px;top:'+y+'px;--tint:'+hue
    this.floating.append(item)
    const finish=()=>item.remove()
    item.addEventListener('animationend',finish,{once:true})
    window.setTimeout(finish,1700)
  }
  event(e:GameEvent){
    const {g,prefs}=this.data
    const t=textFor(prefs.lang)
    if(e.type==='phase'){
      this.msg=undefined
      this.floating.replaceChildren()
      this.lastNote.fill(-100)
      this.entry=g.time
      this.invalidate()
    }
    if(e.type==='cue'){
      if(g.phase==='fire'&&['perfect','pulse','miss'].includes(e.id)){
        this.announce(e.id==='perfect'?pair('เป๊ะ +2 แต้ม +1 เหรียญ','Perfect +2 pts +1 coin'):
          e.id==='pulse'?pair('เกือบเป๊ะ +1 แต้ม','Close +1 pt'):pair('พลาด +0 แต้ม','Miss +0 pts'),.56,e.id==='miss'?'bad':'good')
        return
      }
      if(e.id==='sample'){
        this.announce(pair('ได้'+ORES[e.n].th+' ลองขุดด้านข้าง',ORES[e.n].en+' found! Try digging sideways.'),2.23,'good')
        return
      }
      const emergency=['low','lost','hurt','hard','monster','echoOre'].includes(e.id)
      if(e.id==='trade'){
        this.announce(cueText(e.n).trade,2.45,'profit')
        return
      }
      const importance=['perfect','upgrade','kill','flawless','stunned','saved','vent'].includes(e.id)
      if(e.id!=='low' && e.id!=='lost' && e.id!=='saved')this.announce(cueText(e.n,g.nextLink?.[0])[e.id],emergency?2.35:importance?1.46:1.14,emergency?'bad':importance?'good':'')
    }
    if(e.type==='bounty'){
      const air=Math.floor(e.air*10)/10
      const name=coreNames[e.core]
      const cores=e.loot+' '+name.en+(e.loot===1?'':'s')
      this.announce(pair(name.th+' '+e.loot+(air?' อากาศ +'+air:'')+(e.ore>=0?' ได้'+ORES[e.ore].th:''),
        cores+(air?', +'+air+' air':'')+(e.ore>=0?', +1 '+ORES[e.ore].en:'')),2.24,'good')
    }
    if(e.type==='geode'){
      this.invalidate()
      if(e.action==='found')this.announce(pair('ได้จีโอดแล้ว กลับไปเขย่าที่ค่าย','Geode found. Shake it at camp.'),2.3,'good')
      if(e.action==='shake'){
        const note=ORES[e.i].note
        this.announce(pair('หินนี้ให้เสียง '+note,'The stone sings '+note),1.8,'pinging')
      }
    }
    if(e.type==='ore' && g.phase==='mine'){
      const {x,y}=this.world.project(e.x,-e.y,.43)
      // Keep the first bearing of a repeated note. Each vein still answers
      // independently in the scene and stereo field.
      if(g.time-this.lastNote[e.i]>.247 && y>66 && y<innerHeight-48&&x>23&&x<innerWidth-23){
        this.lastNote[e.i]=g.time
        this.float(ORES[e.i].note,x,y,ORES[e.i].hue,'note')
      }
    }
    if(e.type==='impact'){
      const {x,y}=this.world.project(e.x,-e.y,.4)
      if(e.amount>0)this.float(gem(e.ore)+' +'+e.amount,x+15,y,ORES[e.ore].hue)
      else if(e.resonance && e.ore<0) this.float(t('เป๊ะ','On beat'),x,y,'#ffdc7d')
    }
    if(e.type==='fx'&&e.id==='ping')this.msg=undefined
    if(e.type==='save'||e.type==='reroll'||e.type==='chord'||e.type==='birth')this.invalidate()
  }
  private async qr(){
    for (const el of this.scene.querySelectorAll<HTMLElement>('[data-qr]')) {
      const url=el.dataset.qr!
      const key=url.slice((location.origin+'/?song=').length)
      const invite=url.startsWith(location.origin+'/?song=')&&(/^[1-9]\d{7,10}$/.test(key)||!!mainTarget(key)||!!mainTarget(key.split('&')[0])&&/^[^&]+(?:&duet=0x[0-9a-f]{64})?&lang=(th|en)$/i.test(key))
      if(!invite&&!url.startsWith('https://testnet.kubscan.com/tx/'))continue
      try {
        if(this.qrs.size>=16)this.qrs.clear()
        if(!this.qrs.has(url))this.qrs.set(url,await QRCode.toDataURL(url,{width:340,margin:4,errorCorrectionLevel:'M',color:{dark:'#0b1a22',light:'#fffdf6'}}))
        const img=document.createElement('img')
        img.alt=invite?'':'KUBScan QR'
        img.src=this.qrs.get(url)!
        el.replaceChildren(img)
      } catch { el.hidden=true }
    }
  }
  private messages() {
    const {g,prefs}=this.data,l=prefs.lang,other=l==='th'?'en':'th'
    if (this.voice && this.voice.expires<=g.time)this.voice=undefined
    if (this.msg && (this.msg.expires<=g.time || (this.msg.kind==='listening'&&!this.data.heard)))this.msg=undefined
    const c=this.voice,m=this.msg
    const show=!!c&&(prefs.stage||prefs.captions)&&g.phase!=='cold'
    const ck=show?c:undefined
    if(ck!==this.captionKey){
      this.captionKey=ck
      this.caption.hidden=!show
      if (show) {
        const who=c.speaker==='spirit'?textFor(l)('จิตแห่งอีเต้อ','Spirit'):HEROES[c.speaker]
        this.caption.innerHTML='<div class="speaker '+c.speaker+'">'+icon(c.speaker==='echo'?'echo':c.speaker==='kubit'?'wave':'pick')+who+'</div><div class="speech-text"><b>'+caption(c.text[l],l)+'</b>'+
          (prefs.stage?'<span>'+caption(c.text[other],other)+'</span>':'')+'</div>'
      } else this.caption.replaceChildren()
      this.main.classList.toggle('says',show)
    }
    if(g.phase==='shop'){
      const slip=node('#purchase')
      if(slip){
        const text=m?m.text[l]:''
        if(m?.kind==='profit'){
          const headline=labels.windfall[l]
          if(slip.textContent!==headline+' '+text){
            const title=document.createElement('b')
            title.textContent=headline
            slip.replaceChildren(title,' '+text)
          }
        }else if(slip.textContent!==text)slip.textContent=text
        if(slip.hidden===!!text)slip.hidden=!text
        const kind=m?.kind??''
        if(slip.className!==kind)slip.className=kind
        if(!this.alert.hidden)this.alert.hidden=true
        this.memo=''
        return
      }
    }
    const text=m?m.text[l]:''
    if(this.memo!==text) {
      this.memo=text
      this.alert.hidden=!m
      this.alert.className=m?.kind??''
      this.alert.innerHTML=m?'<b>'+caption(text,l)+'</b>'+(prefs.stage?'<small>'+caption(m.text[other],other)+'</small>':''):''
    }
  }
  private mine(){
    const {g,prefs}=this.data, l=prefs.lang, t=textFor(l)
    const amount=clamp(g.air/g.cap), air=Math.ceil(g.air)
    const beat=Math.abs(beatError(g.time,g.latency))
    const pulse=1-clamp(beat/.29)
    const reserve=g.reserve
    const low=g.phase==='mine' && g.air<=g.alarmAt
    const danger=low && g.air<=reserve
    this.main.classList.toggle('low',low)
    this.main.classList.toggle('danger',danger)
    this.main.classList.toggle('boss',g.atBoss)
    const fraction=air?Math.max(1,Math.round(amount*100)):0
    put('#air-number',air)
    put('#air-percent',fraction+'%')
    put('#cost',g.phase==='return'?t('ปลอดภัย','Safe'):reserve+' O₂')
    put('#breath-left',fraction+'%')
    const arc=node('#air-arc')
    if (arc.getAttribute('stroke-dashoffset')!==String(100-fraction)) {
      node('#air-fill').style.transform='scaleX('+(fraction*.01)+')'
      node('#rhythm').style.setProperty('--remaining',fraction+'%')
      node('.dial .pointer').style.transform='rotate('+fraction*3.6+'deg)'
      arc.setAttribute('stroke-dashoffset',String(100-fraction))
    }
    const safe=Math.round(1000*reserve/g.cap)/10
    const mark=safe+'%'
    const pin=node('#air-mark')
    if(pin.style.left!==mark){
      pin.style.left=mark
      node('.air-track').style.setProperty('--reserve',mark)
      node('.reserve-arc').setAttribute('stroke-dasharray',safe+' 100')
    }
    put('#floor',digit(g.floor))
    put('#row',digit(g.floor)+t(' จาก ',' of ')+FLOORS)
    for(let i=g.zone*4;i<(g.zone+1)*4;i++)put(oreLabels[i],g.bag[i])
    if(g.zone){
      let earlier=g.shadow-g.carriedCores[g.zone]
      for(let i=0;i<4*g.zone;i++)earlier+=g.bag[i]
      put('#earlier',earlier)
    }
    put('#drop',g.carriedCores[g.zone])
    put('#geode-count',g.stones.length)
    const bag=node('#geode-bag')
    if(bag.hidden===!!g.stones.length)bag.hidden=!g.stones.length
    put('#helped','+'+g.helped)
    const link=1+Math.round(g.hearing*3)
    const barsEl=node('#link-strength')
    if(barsEl.dataset.n!==String(link)){
      barsEl.innerHTML=bars[link]
      barsEl.dataset.n=String(link)
    }
    const urgent=node('#urgent')
    if(urgent.hidden===(low&&g.phase==='mine'))urgent.hidden=!low||g.phase!=='mine'
    if (low) {
      put('#urgent b',danger?t('รีบกดกลับค่ายเพื่อเก็บของ','Ascend now to keep your loot'):
        t('กลับค่ายก่อนอากาศหมด','Ascend before air runs out'))
    }
    const boss=node('#bossbar')
    if(boss.hidden===(g.atBoss&&g.phase==='mine'))boss.hidden=!g.atBoss||g.phase!=='mine'
    if(g.atBoss&&g.bossHits!==this.bossCount){
      this.bossCount=g.bossHits
      boss.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('filled',i<g.bossHits))
      put('#boss-count',g.bossHits+t(' จาก ',' of ')+g.needed)
    }
    if(g.phase!=='mine')return
    const r=this.world.projection
    const aim=node('#aim')
    const wave=g.bossWave, targetMark=node('#wave-mark')
    targetMark.hidden=!wave
    boss.classList.toggle('charging',!!wave)
    if(wave){
      const point=this.world.project(wave.x,-g.seal+.39,.4)
      targetMark.style.transform='translate3d('+point.x+'px,'+point.y+'px,0) translate(-50%,-50%) scale('+r.cell/96+')'
      targetMark.style.setProperty('--charge',String(Math.min(1,(g.time-wave.start)/g.waveDuration)))
    }
    const tip=node('#reach-tip')
    if(tip.hidden===g.outOfReach)tip.hidden=!g.outOfReach
    aim.classList.toggle('unreachable',g.outOfReach)
    if(g.outOfReach){
      const x=Math.max(59,Math.min(innerWidth-59,r.x))
      const y=g.atBoss?innerHeight*.48:r.y
      tip.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)'
    }
    aim.style.transform='translate3d('+r.x.toFixed(1)+'px,'+r.y.toFixed(1)+'px,0) translate(-50%,-50%) scale('+Math.max(.04,r.cell*.94/96).toFixed(4)+')'
    aim.style.setProperty('--power',pulse.toFixed(2))
    aim.style.setProperty('--expand',(1.5-.68*pulse).toFixed(2))
    aim.classList.toggle('lit',g.onPulse)
    aim.classList.toggle('fight',!!g.targeting)
    const target=g.get(g.x+g.dir.x,g.y+g.dir.y)
    const title=g.targeting?SHADES[g.targeting.kind][l]:target>=0?ORES[target][l]:''
    if(aim.title!==title)aim.title=title
    const meter=node('#rock-health'),hp=g.targetHealth
    if(meter.hidden===!!hp)meter.hidden=!hp
    if(hp){
      const value=hp.locked?t('แข็งเกินไป','Too hard'):Math.ceil(hp.remaining)+' HP'
      const ratio=Math.min(1,hp.remaining/hp.max).toFixed(3)
      if(meter.dataset.left!==ratio){
        meter.dataset.left=ratio
        meter.style.setProperty('--left',ratio)
      }
      put('#rock-health b',value)
    }
    const rhythm=node('#rhythm')
    // The moving notches, target, touch button and scoring share the same calibrated clock.
    rhythm.style.setProperty('--swing',(beat/BEAT*2).toFixed(3))
    rhythm.classList.toggle('pulse',g.onPulse)
    node('.mine-keys .dig-hit').classList.toggle('on-beat',g.onPulse)
    const recent=g.time-g.lastStrike<.86
    const streak=g.combo
    const reward=streak>0&&streak%COMBO_STEP===0
    const error=beatError(g.lastStrike,g.latency)
    const timing=low?t('กดกลับค่าย','Ascend now'):target===RUBBLE&&!g.mob?t('ทุบหินร่วนครั้งเดียว','Loose rock. One hit.'):streak
      ? (streak===1?t('ตรงจังหวะ','On beat'):t('คอมโบ ','Combo ')+streak)+
        (reward?t(' ใช้อากาศครึ่งเดียว',' Saved 50% air'):streak===COMBO_STEP-1?t(' จังหวะหน้าประหยัดอากาศ 50%',' Next beat saves 50% air'):'')
      : recent&&!g.hard&&Math.abs(error)>g.hitWindow
        ? error<0?t('เร็วไป รออีกนิด','Too early. Wait a bit.'):t('ช้าไป กดให้ไวขึ้นนิด','Too late. Tap sooner.')
        : !g.p.dives&&g.y<5&&!g.mob?t('กดขุดตอนรูปเพชรสว่าง','Dig when the diamond glows'):''
    const result=g.bossReply&&g.time-g.bossReply.at<.84?g.bossReply:null
    const sealHint=wave?wave.x!==g.x?t('ปลอดภัยแล้ว กดขุดต่อ','Safe! Keep digging'):
      t('ขยับหลบ หรือตีตรงจังหวะ '+g.countersLeft+' ครั้ง','Step aside or hit on beat ×'+g.countersLeft):
      result?result.result==='hurt'?t('โดนบอสตี เสียอากาศ ','Boss hit! Air −')+Number(result.cost.toFixed(2)):
        result.result==='counter'?t('ตีสวนสำเร็จ!','Countered!'):t('หลบได้!','Dodged!'):
      g.zone>0&&g.bossHits<2?t('ตีลงให้ตรงจังหวะ 2 ครั้ง','Dig on beat twice'):t('กดขุดจังหวะละครั้ง','Press Dig once per beat')
    rhythm.classList.toggle('earned',reward)
    const bend=g.bend
    if(rhythm.dataset.bend!==String(bend))rhythm.dataset.bend=String(bend)
    const turn=bend<0?t('← เลี้ยวซ้ายหาทางลง','← Go left to descend'):t('เลี้ยวขวาหาทางลง →','Go right to descend →')
    const intro=!g.p.dives&&!g.pick&&!low&&!g.mob&&!g.atBoss&&!g.hard
    const ore=intro?sum(g.bag):0
    const scan=intro&&!g.y&&g.lastPing<0&&g.lastStrike<0
    const home=intro&&ore>=3&&!recent
    const step=scan?'1':home?'3':intro&&g.y<5&&!recent&&!bend?'2':''
    const help=node('#beat-help')
    if(help.dataset.step!==step)help.dataset.step=step
    const boost=g.pingsUsed===0&&g.divePingBonus>0&&!g.y&&!low&&g.lastStrike<0
    put('#beat-help',boost?t('กดสแกนหาแร่ ไกลขึ้น '+g.divePingBonus+' ช่อง','Ping finds ore '+g.divePingBonus+(g.divePingBonus===1?' tile':' tiles')+' farther away'):scan?t('สแกนหาแร่ '+g.pingLimit+' ครั้งต่อเที่ยว',g.pingLimit===1?'Ping for ore once per dive':g.pingLimit+' pings per dive to find ore'):
      home?t('ได้แร่ครบแล้ว กดกลับค่าย','Ore ready! Press Ascend'):
      g.atBoss&&(wave||result)?sealHint:low?timing:g.atBoss?sealHint:bend?turn:g.targeting&&!streak?t('ตีปิดท้ายตรงจังหวะ ได้แร่เพิ่ม','Finish on beat for +1 ore'):timing)
    const cool=Math.ceil(g.cooldown)
    const ping=node('[data-do="ping"]') as HTMLButtonElement
    const leap=node('.mine-keys [data-do="jump"]') as HTMLButtonElement
    if(leap.disabled===g.jumpReady)leap.disabled=!g.jumpReady
    const empty=!g.pingsLeft,locked=empty||!!cool
    ping.classList.toggle('cool',locked)
    if(ping.disabled!==locked)ping.disabled=locked
    put('.ping-name',cool&&!empty?t('รอ '+cool+' วิ','Wait '+cool+'s'):t('สแกน','Ping'))
    put('.ping-count',g.pingsLeft)
    const description=empty?t('สแกนครบแล้ว ใช้ได้อีกเที่ยวหน้า','Out of pings until your next dive.'):
      t('สแกนได้อีก '+g.pingsLeft+' จาก '+g.pingLimit+' ครั้งต่อเที่ยว','Ping. '+g.pingsLeft+' of '+g.pingLimit+' left this dive.')
    if(ping.title!==description){
      ping.title=description
      ping.setAttribute('aria-label',description)
    }
    const lesson=node('#lesson'), targetVein=g.bearing
    const practice=rhythm.querySelector<HTMLButtonElement>('.practice-key')
    if(practice){
      const show=intro&&g.y<5&&ore<3
      if(practice.hidden===show)practice.hidden=!show
    }
    let html=''
    const idle=g.time-Math.max(g.entered,g.lastStrike,g.lastStep,g.lastPing)>1.64
    if (g.hard) html=key('R')+t(' กลับค่าย ต้องใช้แรงขุด '+g.resistance,' Ascend. You need '+g.resistance+' power')
    else if(g.mob && g.time-g.mob.born>.46){
      const foe=SHADES[g.mob.kind],hits=Math.ceil(g.mob.hp/3)
      const progress=foe[l]+' <span>'+'◆'.repeat(hits)+'◇'.repeat(Math.ceil(foe.hp/3)-hits)+'</span>'
      if(g.targeting)html=key('Space')+t(' กดขุดเพื่อตี',' Dig to hit ')+progress
      else if(empty)html=progress+t(' รอให้เข้าใกล้',' Wait until it’s close')
      else if(!cool)html=key('Q')+t(' สแกนเพื่อหยุด',' Ping to stun ')+progress
      else html=progress+t(' สแกนได้ใน ',' Ping in ')+cool+'s'
    }
    else if(g.atBoss)html=gem(g.bossOre)+t('รางวัล ','Reward ')+ORES[g.bossOre][l]+' × 3'
    else if(targetVein){
      const dx=targetVein.x-g.x,dy=targetVein.y-g.y,o=ORES[targetVein.i]
      html=gem(targetVein.i)+o[l]+' <strong>'+o.note+'</strong>'+
        (dx?' '+(dx<0?'←':'→')+Math.abs(dx):'')+(dy?' '+(dy<0?'↑':'↓')+Math.abs(dy):'')
    }
    else if(idle&&!g.pick && sum(g.bag)>=3 && (intro||g.y>=4))html=key('R')+t(' กลับค่ายไปตีอีเต้อ',' Ascend to forge your pick')
    else if (idle && g.p.dives===0 && g.y===0)html=g.lastPing<0?key('Q')+t(' สแกนหาแร่',' Ping to find ore'):key('Space')+t(' ขุดลงไป',' Dig down')
    else if (idle&&!g.pick&&g.y>0&&sum(g.bag)<3)html=t('เก็บแร่อีก '+(3-sum(g.bag))+' ชิ้นเพื่อตีอีเต้อ','Mine '+(3-sum(g.bag))+' more ore for your pick')
    else if (idle&&!g.atBoss&&g.y>=6&&g.p.dives<=2)html=t('ขุดแร่ด้านข้าง ได้เพิ่ม 1 ชิ้น','Mine side veins for +1 ore')
    if(low)html=''
    // Only the air alarm can interrupt an active move. A bearing is
    // useful even after the last hint has disappeared.
    const guide=low?'climb':!idle?'':g.hard?'climb':
      g.mob?g.targeting?'strike':!locked?'ping':'':
      home||!g.pick&&sum(g.bag)>=3&&g.y>=4?'climb':
      scan?'ping':intro&&g.y<5&&!bend?'strike':
      g.atBoss?'strike':''
    if(guide!==this.stamps.get('guide')){
      this.scene.querySelector('[data-guide]')?.removeAttribute('data-guide')
      if(guide)this.scene.querySelector('[data-do="'+guide+'"]')?.setAttribute('data-guide','')
      this.stamps.set('guide',guide)
    }
    if(html!==this.stamps.get('lesson')){this.stamps.set('lesson',html);lesson.innerHTML=html;lesson.hidden=!html}
  }
  private fire(){
    const {g,prefs}=this.data,t=textFor(prefs.lang),s=g.heat
    const preview=g.forgePreview
    const b=g.firePosition
    const listening=b>=3.67 && b<REPLY_AT-1.56
    const pumping=b<3.67
    const index=preview?3:pumping?0:listening?1:2
    if(preview){
      const ready=node('.dock [data-do="strike"]') as HTMLButtonElement
      if(ready.disabled!==(g.age<.35))ready.disabled=g.age<.35
    }
    const count=preview||listening?0:Math.max(0,Math.ceil((pumping?0:REPLY_AT)-b-.23))
    if(index!==this.beatIndex || this.lastSecond!==count) {
      this.lastSecond=count
      this.beatIndex=index
      put('#movement',preview?t('ดูตัวอย่างก่อนเริ่ม','Watch the demo'):
        count?(pumping?t('เริ่มสูบลมใน ','Pump in '):t('เริ่มตีใน ','Strike in '))+count:
        pumping?t('สูบลม 4 ครั้ง','Pump 4 times'):listening?t('ดูจังหวะไฟ','Watch the lights'):t('ตีตามจังหวะ','Repeat the rhythm'))
      put('#fire-cue',preview?t('สูบลม 4 ครั้ง แล้วตีตามจังหวะไฟ 3 ครั้ง','Pump 4 times. Watch the flashes, then strike 3 times.'):
        pumping?t('กดสูบลมตอนตัวเลขสว่าง','Tap Pump as each number lights up'):listening?t('ดูไฟกะพริบ 3 ครั้ง ยังไม่ต้องกด','Watch 3 flashes. Wait to tap.'):t('กดตีตอนไฟสว่าง เว้นช่องว่าง','Tap Strike on each flash. Skip the gap.'))
      this.main.dataset.score=String(index)
      put('.dock [data-do="strike"] span',preview?t('เริ่มตี','Start forging'):pumping?t('สูบลม','Pump'):listening?t('ฟัง','Listen'):t('ตี','Strike'))
    }
    const beat=pumping?b:b-(listening?LISTEN_AT:REPLY_AT)
    const track=node('#hammer-track')
    const progress=clamp(.125+beat*.25,0,1)
    node('.hammer-track .needle').style.transform='translate3d('+(progress*100-50)+'%,0,0)'
    node('.hammer-track .strike-line').style.transform='scaleX('+progress+')'
    track.classList.toggle('listening',listening)
    const studs=this.studs??=track.querySelectorAll<HTMLElement>('[data-i]')
    for(let i=0;i<studs.length;i++){
      const el=studs[i]
      const n=(pumping?i:s.pattern.indexOf(i))
      const hit=pumping?s.results[n]:listening?-1:s.results[n+4]
      const slot=n<0?'gap':hit===2?'perfect':hit===1?'ok':hit===0?'miss':Math.abs(beat-i)<.25?'now':''
      if(el.className!==slot)el.className=slot
      const name=n<0?'':hit>=0?'+'+hit:pumping?String(n+1):ORES[s.pitches[n]].note
      if(el.textContent!==name)el.textContent=name
    }
    let results=0
    for(let i=0;i<s.results.length;i++)results=results*4+s.results[i]+1
    if(this.hits!==results) {
      this.hits=results
      node('#hits').querySelectorAll('i').forEach((el,i)=>el.className=s.results[i]===2?'perfect':s.results[i]===1?'ok':s.results[i]===0?'miss':'')
      put('#grade',t('ขั้น ','Grade ')+['I','II','III','IV','V'][grade(s,g.mixFlawless)-1])
      const reward=forgeReward(s)
      put('#forge-points',reward.points+t(' แต้ม',reward.points===1?' pt':' pts'))
      put('#forge-coins','+'+reward.coins)
      let fuel=0
      for(let i=0;i<4;i++)fuel+=Math.max(0,s.results[i])
      const heat=clamp(fuel/8)
      node('#heat').style.transform='scaleY('+(.14+.8*heat)+')'
      node('#heat-mark').style.bottom=(13+80*heat)+'%'
    }
    node('#heat-mark').style.translate=prefs.motion?'0 '+(.15*Math.cos(b*6.283))+'rem':'none'
  }
  private settingsPage(animate:boolean){
    const markup=settings(this.data)
    if(this.menuOpen&&markup===this.stamps.get('options'))return
    const scroll=this.overlay.querySelector('.cabinet-scroll')
    const page=this.overlay.querySelector<HTMLElement>('[data-leaf]')?.dataset.leaf
    const keep=page===this.data.desk?.page
    // Avoid a forced scroll read, focus and full re-raster on every
    // lever or language key. This leaf never accepts typed input.
    const update=keep&&page==='access'&&!this.overlay.querySelector('.applied,.caution')&&
      !markup.includes('class="applied"')&&!markup.includes('class="caution"')
    const top=!update&&keep&&scroll?scroll.scrollTop:0
    const active=document.activeElement as HTMLElement|null
    const focus=active&&this.overlay.contains(active)?active:null
    const select=focus?.dataset.do?'[data-do="'+focus.dataset.do+'"]':focus?.dataset.var?'[data-var="'+focus.dataset.var+'"]':
      focus?.id==='journey-code'?'#journey-code':''
    const caret=focus instanceof HTMLTextAreaElement?[focus.selectionStart,focus.selectionEnd]:null
    if(update)refreshMetal(this.overlay,markup)
    else this.overlay.innerHTML=markup
    this.stamps.set('options',markup)
    setPlate(this.overlay,animate,!this.menuOpen)
    const warning=this.data.desk?.confirm
    const next=this.overlay.querySelector<HTMLElement>(warning?'[data-do="decline"]':select||'[data-do="resume"]')
    if(next&&next!==focus&&!this.main.inert&&(warning||!this.menuOpen||select)){
      next.focus({preventScroll:true})
      if(caret&&next instanceof HTMLTextAreaElement)next.setSelectionRange(caret[0],caret[1])
    }
    const area=this.overlay.querySelector('.cabinet-scroll')
    if(area&&top)area.scrollTop=top
    this.readAt=0
  }
  draw() {
    const {g,prefs}=this.data
    const change=this.prev!==g.phase || g.zone!==this.zone
    this.zone=g.zone
    if (this.redraw || change) {
      if(g.phase!=='hall')this.data.heard=undefined
      this.world.exhibit=g.phase==='hall'&&this.data.wide&&!this.data.net.state.main ?
        instrument(g.archive,g.pick,this.data.net.state.hall,this.data.heard)?.dna : undefined
      this.main.dataset.phase=g.phase
      this.main.dataset.zone=String(g.zone)
      this.main.classList.toggle('stage',prefs.stage)
      this.main.classList.toggle('motion',prefs.motion)
      this.main.classList.toggle('pause',g.paused)
      this.main.classList.toggle('attract',g.attract)
      if(!g.inPit)this.main.classList.remove('low','danger','boss')
      document.documentElement.lang=prefs.lang
      const warm=this.main.classList.contains('warm')
      const animate=prefs.motion&&!warm&&!this.main.inert
      const html=top(this.data)
      if(html!==this.stamps.get('bar')){
        this.toolbar.innerHTML=html
        this.stamps.set('bar',html)
      }
      const view=panel(this.data)
      if(change || this.stamps.get('body')!==view) {
        // Keep a scrolled row under the player's finger as the instrument changes.
        const scroll=g.phase==='hall' && !change &&
          !!this.scene.querySelector('.hall.archive')===g.archive ?
          Array.from(this.scene.querySelectorAll('.hall-grid>section'),el=>el.scrollTop):[]
        // The timed pump track must be visible on its first frame.
        if(change && g.phase!=='fire')liftPlate(this.scene,animate)
        if(!change&&(g.phase==='shop'||g.phase==='forge'))refreshMetal(this.scene,view)
        else this.scene.innerHTML=view
        setPlate(this.scene,animate,change)
        if(!warm)rollValues(this.scene,animate)
        this.sounding=-1
        if(scroll.length)this.scene.querySelectorAll('.hall-grid>section').forEach((el,i)=>el.scrollTop=scroll[i]||0)
        this.stamps.set('body',view)
        this.stamps.delete('lesson')
        this.stamps.delete('guide')
        this.beatIndex=-1
        this.hits=this.bossCount=-1
        this.studs=undefined
        if (view.includes('data-qr='))void this.qr()
      }
      if(this.menuOpen&&!g.paused)liftPlate(this.overlay,animate)
      if(g.paused)this.settingsPage(animate)
      else if(this.menuOpen){
        this.overlay.replaceChildren()
        this.stamps.delete('options')
      }
      // Keep the dimming layer steady even when pause follows L in the same frame.
      if(g.paused&&!this.menuOpen)this.sceneFade?.cancel()
      if(animate&&this.lastLang&&prefs.lang!==this.lastLang){
        const labels=g.paused?[this.overlay.querySelector('.settings')]:[this.toolbar,this.scene,this.caption]
        for(const el of labels){
          const fade=el?.animate?.([{opacity:.66},{opacity:1}],{duration:104})
          if(el===this.scene)this.sceneFade=fade
        }
      }
      this.lastLang=prefs.lang
      this.menuOpen=g.paused
      this.scene.inert=this.toolbar.inert=g.paused
      this.flags.innerHTML=g.attract?'<b>'+textFor(prefs.lang)('กดปุ่มใดก็ได้เพื่อเริ่ม','Press any key to play')+'</b>':''
      this.prev=g.phase
      this.redraw=false
      this.captionKey=null
    }
    if(this.menuOpen&&performance.now()>=this.readAt){
      meters(this.overlay,this.data)
      this.readAt=performance.now()+245
    }
    this.messages()
    const newScene=g.time-this.entry
    this.main.classList.toggle('scene-in',newScene<.5)
    this.main.classList.toggle('shine',prefs.flash && g.time-g.lastPerfect<.18)
    if (g.phase==='mine'||g.phase==='return'||g.phase==='collapse')this.mine()
    if (g.phase==='fire')this.fire()
  }
}
