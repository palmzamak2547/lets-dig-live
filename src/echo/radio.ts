import { requestLimit } from '../network.ts'
import { publicBuild } from '../assets.ts'
import './radio.css'
import type { Sound } from '../audio/index.ts'
import { ORES } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import { HEROES, type Lang, type Text } from '../core/lines.ts'
import { at } from '../core/mine.ts'
import { pair, textFor } from '../ui/copy.ts'
import type { Settings } from '../ui/settings.ts'
import { icon, key, type Mark } from '../ui/symbols.ts'
import { available, explicitSale, parse, respond, summary, type EchoAction, type Signal } from './tools.ts'
import { VoiceLink } from './voice.ts'

type Options={
  game:()=>DigGame; prefs:Settings; audio:Sound; online:boolean
  active:()=>void; refresh:()=>void
  project:(x:number,y:number)=>{x:number;y:number}
}
const quick:Record<EchoAction,[Mark,Text]>={
  ping:['ping',pair('ส่งเสียง','Ping')], mark:['clamp',pair('ชี้แร่หายาก','Find rare ore')],
  air:['tank',pair('ลมพอไหม','Air check')], memory:['recall',pair('รอบก่อน','Last dive')],
  alloy:['wave',pair('ฟังคอร์ด','Alloy')], sell:['coin',pair('ขายส่วนเกิน','Sell surplus')]
}
export class Radio {
  private el=document.getElementById('radio')!
  private pin=document.getElementById('signal')!
  private target?:Signal
  private message?:Text
  private scene=''
  private lang:Lang='th'
  private live:VoiceLink
  private connection=0
  private lastState=''
  private enabled=0
  private user=''
  private agent=''
  constructor(private opt:Options){
    this.live=new VoiceLink({
      state:()=>this.open && available(opt.game()) && !document.hidden && opt.online?summary(opt.game()):undefined,
      phase:()=>opt.game().phase,
      connect:async o=>{
        if(publicBuild)throw new Error('Live conversation unavailable')
        const {openWire}=await import('./wire.ts')
        return openWire(o,opt.audio.voiceIn,on=>{
          if(!o.signal.aborted){
            if(on && !opt.audio.companionSpeaking)opt.audio.stopVoice()
            opt.audio.companionSpeaking=on
          }
        })
      },
      speak:(msg,role)=>{
        if(role==='agent')this.agent=msg
        else {this.user=msg;this.agent='';this.message=undefined}
        this.show()
      },
      tool:(id,req,allow)=>this.run(id,req,allow)[this.lang],
      status:()=>this.status()
    })
    this.el.addEventListener('click',e=>{
      const b=(e.target as HTMLElement).closest('button')
      if(!b)return
      if(e.detail)b.blur()
      opt.active()
      opt.audio.ui(b.dataset.close!==undefined?'back':b.dataset.ask?'ask-'+b.dataset.ask:'radio-call')
      if(b.dataset.close!==undefined){this.close();return}
      if(b.dataset.connect!==undefined){
        if(this.live.started)this.live.stop()
        else if(this.enabled)void this.live.start(this.lang)
        return
      }
      if(b.dataset.ask){
        const id=b.dataset.ask as EchoAction
        this.run(id,'',id==='sell')
      }
    })
    this.el.addEventListener('submit',e=>{
      e.preventDefault()
      opt.active()
      const field=this.el.querySelector('input')!
      const v=field.value.trim().slice(0,180)
      if(!v)return
      field.value=''
      field.blur()
      this.run(parse(v),v,explicitSale(v))
    })
    this.el.addEventListener('pointerdown',e=>{
      opt.active()
      const b=(e.target as HTMLElement).closest('button[data-ptt]')
      if(!b||e.button!==0)return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      this.hold(true)
    })
    for(const id of ['pointerup','pointercancel','lostpointercapture'])
      this.el.addEventListener(id,()=>this.hold(false))
  }
  get open(){return !this.el.hidden}
  private run(cmd:EchoAction|undefined,input:string,allow:boolean){
    const result=respond(this.opt.game(),cmd,input,allow)
    if(result.chord)this.opt.audio.chord(result.chord)
    if(cmd==='mark')this.target=result.signal
    this.user=this.agent=''
    this.message=result.message
    this.show()
    this.opt.refresh()
    return result.message
  }
  toggle(){
    if(this.open){this.close();return}
    if(!available(this.opt.game()))return
    this.el.hidden=false
    this.render()
    if(this.opt.prefs.motion)this.el.animate?.([
      {opacity:0,translate:'21vw -16vh',scale:.48},
      {opacity:.98,translate:'-1.1vw .7vh',scale:1.027,offset:.46},
      {opacity:1,translate:'0 0',scale:1}],{duration:159})
    const visit=++this.connection
    if(!publicBuild && this.opt.online && typeof navigator.mediaDevices?.getUserMedia==='function'){
      void fetch('/api/agent/status',{cache:'no-store',signal:requestLimit(3000)})
        .then(r=>r.ok?r.json():null).then(result=>{
          if(visit!==this.connection || !result?.enabled)return
          if(Number.isInteger(result.seconds)&&result.seconds>=60&&result.seconds<=300){
            this.enabled=result.seconds
            this.status()
          }
        }).catch(()=>{})
    }
  }
  close(clear=false){
    if(clear){this.target=undefined;this.pin.hidden=true}
    if(!this.open)return
    this.connection++
    this.el.hidden=true
    this.live.stop()
    this.live.error=false
    this.opt.audio.companionSpeaking=false
    this.enabled=0
    this.user=this.agent=this.lastState=''
    this.message=undefined
    this.el.replaceChildren()
  }
  hold(active:boolean){
    if(this.open&&this.live.connected)this.live.hold(active)
  }
  private render(){
    const g=this.opt.game(),l=this.opt.prefs.lang,t=textFor(l)
    this.lang=l
    this.scene=g.phase
    this.lastState=''
    const list:EchoAction[]=g.phase==='mine'?['ping','mark','air','memory','alloy']:
      g.phase==='shop'?['memory','alloy','sell']:['memory','air','alloy']
    this.el.setAttribute('aria-label',t('คุยกับเอคโค','Talk to Echo'))
    const field=this.el.querySelector('input')
    const focus=!!field&&document.activeElement===field
    const draft=field?.value
    this.el.innerHTML='<header>'+icon('echo')+'<b>'+HEROES.echo+'</b><span id="channel"></span><button data-close aria-label="'+t('ปิด','Close')+'">'+icon('close')+'</button></header>'+
      '<div id="response" aria-live="polite"></div><div class="asks">'+list.map(k=>'<button data-ask="'+k+'">'+icon(quick[k][0])+quick[k][1][l]+'</button>').join('')+'</div>'+
      '<form autocomplete="off"><input maxlength="180" spellcheck="false" aria-label="'+t('ถามเอคโค','Ask Echo')+'" placeholder="'+t('พิมพ์ถามเอคโค…','Ask Echo here…')+'"><button type="submit" aria-label="'+t('ส่ง','Send')+'">'+icon('right')+'</button></form>'+
      '<div id="voice-link" hidden><button data-connect></button><button data-ptt hidden>'+key('V')+' <span></span></button></div><footer></footer>'
    if(draft||focus){
      const current=this.el.querySelector('input')!
      current.value=draft??''
      if(focus)current.focus({preventScroll:true})
    }
    this.status()
    this.show()
  }
  private status(){
    if(!this.open)return
    const a=this.live,t=textFor(this.lang)
    if(!a.started)this.opt.audio.companionSpeaking=false
    const state=[a.started,a.held,a.connected,a.seconds,this.enabled,a.error].join('.')
    if(this.lastState===state)return
    this.lastState=state
    const el=this.el
    el.querySelector<HTMLElement>('#voice-link')!.hidden=!this.enabled
    el.querySelector('#channel')!.textContent=a.connected?t('คุยกับ AI อีก ','AI time left ')+a.seconds+'s':t('ข้อความ','Text')
    el.querySelector('[data-connect]')!.textContent=a.connected?t('วางสาย','End call'):a.started?t('ยกเลิก','Cancel'):
      t('คุยกับ AI ได้ ','Talk to AI for ')+this.enabled+'s'
    const b=el.querySelector<HTMLElement>('[data-ptt]')!
    b.hidden=!a.connected
    b.classList.toggle('active',a.held)
    b.querySelector('span')!.textContent=a.held?t('ฟังอยู่…','Listening…'):t('กดค้างพูด','Hold to talk')
    el.querySelector('footer')!.textContent=a.error?t('เสียงขาดไป พิมพ์คุยได้ครับ','Voice link lost. Text still works.'):
      this.enabled?a.started?a.connected?t('ปล่อยเพื่อปิดไมค์ที่เชื่อมกับ ElevenLabs','Release to mute your mic on ElevenLabs'):t('กำลังเชื่อมต่อ…','Connecting…'):
        t('ส่งเสียงและสถานะเกมไปที่ ElevenLabs','Shares voice and game state with ElevenLabs'):
      this.scene==='mine'?t('ลมยังลดอยู่ระหว่างคุย','Your tank keeps draining while we talk.'):
      t('ใช้ข้อมูลในเครื่องเท่านั้น','On this device only')
  }
  private show(){
    if(!this.open)return
    const l=this.lang,t=textFor(l)
    const n=this.el.querySelector('#response')!
    n.replaceChildren()
    const add=(v:string,tag='p')=>{const p=document.createElement(tag);p.textContent=v;n.appendChild(p)}
    if(this.user)add(this.user,'small')
    if(this.agent)add(this.agent)
    if(this.message){
      add(this.message[l])
      if(this.opt.prefs.stage)add(this.message[l==='th'?'en':'th'],'small')
    } else if(!this.user&&!this.agent)
      add(this.scene==='mine'?t('ได้ยินผมไหมครับ ให้ช่วยหาแร่หรือเช็กลมดี','I hear you. Need a vein or an air check?'):
        t('มีอะไรให้ช่วยไหมครับ','What can I do for you?'))
    n.scrollTop=0
  }
  draw(){
    const g=this.opt.game()
    if(this.open){
      if(!available(g)){this.close(true);return}
      if(this.scene!==g.phase || this.lang!==this.opt.prefs.lang){
        this.live.stop()
        this.user=this.agent=''
        if(this.scene!==g.phase)this.message=undefined
        this.render()
      }
      if(this.live.started){this.live.tick();this.status()}
    }
    const m=this.target
    if(!m)return
    if(g.phase!=='mine'||g.paused||g.time>m.until||g.get(m.x,m.y)!==m.i){
      this.target=undefined
      this.pin.hidden=true
      return
    }
    const {x,y}=this.opt.project(m.x,-m.y)
    const visible=g.flash[at(m.x,m.y)]>=m.at-1e-5 && g.time>=m.at && x>=35 && x<=innerWidth-35 && y>45 && y<innerHeight
    this.pin.hidden=!visible
    if(visible){
      const text='✦ '+ORES[m.i].note
      if(this.pin.textContent!==text)this.pin.textContent=text
      this.pin.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-112%)'
    }
  }
}
