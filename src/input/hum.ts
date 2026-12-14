import { scoreBeats } from '../core/beat.ts'
import { clamp, ORES, stats } from '../core/dna.ts'
import { PitchMeter, IN_TUNE, canPump, pitchError } from '../core/hum.ts'
import { textFor } from '../ui/copy.ts'
import type { DigGame } from '../core/game.ts'
import type { Sound } from '../audio/index.ts'
import type { Settings } from '../ui/settings.ts'

/** Explicit opt-in at the anvil. The microphone is connected only to an
 * analyser, never to playback, the recording tap or Echo's online session. */
export class Hum {
  private request=0
  private pending=false
  private stream?:MediaStream
  private input?:MediaStreamAudioSourceNode
  private analyser?:AnalyserNode
  private samples=new Float32Array(4096)
  private meter=new PitchMeter()
  private target=-1
  private next=0
  private since=Infinity
  private cents=NaN
  private display=''
  private last?:HTMLElement
  constructor(private audio:Sound,private prefs:Settings,private unavailable:()=>void){}

  get active(){return !!this.stream || this.pending}
  close(){
    if(!this.active)return
    ++this.request
    this.pending=false
    this.input?.disconnect()
    this.stream?.getTracks().forEach(t=>t.stop())
    this.input=undefined
    this.stream=undefined
    this.analyser=undefined
    this.samples.fill(0)
    this.meter=new PitchMeter()
    this.target=-1
    this.cents=NaN
    this.since=Infinity
    this.display=''
    this.last=undefined
    delete document.documentElement.dataset.hum
    document.getElementById('hum')?.setAttribute('aria-pressed','false')
    const title=document.querySelector<HTMLElement>('#hum span')
    if(title)title.textContent=title.dataset.off!
  }
  async toggle(g:DigGame){
    if(this.active){this.close();return}
    if(g.phase!=='forge'||g.paused||g.attract||!g.mixTotal||document.hidden)return
    if(!this.audio.audioInput){this.unavailable();return}
    const ticket=++this.request
    this.pending=true
    document.documentElement.dataset.hum='pending'
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:false,
      },video:false})
      if(ticket!==this.request){
        stream.getTracks().forEach(t=>t.stop())
        return
      }
      this.stream=stream
      this.pending=false
      const track=stream.getAudioTracks()[0]
      if(!track||track.readyState==='ended')throw new Error('No microphone')
      track.addEventListener('ended',()=>{
        if(ticket===this.request){this.close();this.unavailable()}
      },{once:true})
      const ctx=this.audio.inputContext
      this.input=ctx.createMediaStreamSource(stream)
      this.analyser=ctx.createAnalyser()
      this.analyser.fftSize=this.samples.length
      this.input.connect(this.analyser)
      document.documentElement.dataset.hum='listening'
      this.step(g)
    }catch{
      if(ticket===this.request){this.close();this.unavailable()}
    }
  }

  step(g:DigGame){
    if(!this.active)return
    if(g.paused||g.attract||!g.mixTotal||document.hidden||
      (g.phase!=='forge'&&(g.phase!=='fire'||this.pending||scoreBeats(g.heat,g.time-g.latency)>3.33))){
      this.close()
      return
    }
    const a=this.analyser
    if(!a||g.time<this.next)return
    const id=stats(g.dna(1)).dominant
    if(id!==this.target){
      this.target=id
      this.next=g.time+.3
      this.cents=NaN
      this.since=Infinity
      this.audio.ore(id,0,.11)
      return
    }
    this.next=g.time+.029
    a.getFloatTimeDomainData(this.samples)
    const f=this.meter.read(this.samples,a.context.sampleRate)
    this.cents=f?pitchError(f,ORES[id].frequency):NaN
    if(Math.abs(this.cents)<=IN_TUNE){
      this.since=Math.min(this.since,g.time)
      if(g.phase==='fire'&&canPump(g.heat,g.time,g.latency,g.time-this.since))g.hammer()
    }else this.since=Infinity
  }

  draw(){
    if(!this.active)return
    const el=document.getElementById('hum')
    if(!el)return
    const t=textFor(this.prefs.lang)
    const settled=Number.isFinite(this.since)
    const direction=!Number.isFinite(this.cents)?'…':settled?'✓':this.cents<0?'↑':'↓'
    const note=ORES[this.target]?.note??''
    const title=this.pending?t('รอไมค์','Mic…'):note+' '+direction
    const caption=(!Number.isFinite(this.cents)?t('ฮัมเสียง '+note,'Hold '+note):settled?t('ตรงเสียง '+note,note+' in tune'):
      this.cents<0?t('สูงขึ้นถึง '+note,'Higher to '+note):t('ต่ำลงถึง '+note,'Lower to '+note))
    const stamp=title+caption
    const label=el.querySelector<HTMLElement>('span')!
    if(this.last!==el || this.display!==stamp){
      this.last=el;this.display=stamp
      el.setAttribute('aria-pressed','true')
      el.dataset.match=String(settled)
      label.textContent=el.classList.contains('meter')?caption:title
    }
    const n=Number.isFinite(this.cents)?Math.round(clamp(this.cents/4,-48,48)):0
    el.style.setProperty('--needle',(50+n)+'%')
  }
}
