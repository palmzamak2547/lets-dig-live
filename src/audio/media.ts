import { requestLimit } from '../network.ts'
import { asset } from '../assets.ts'
import { forDecoder } from './paths.ts'
import { clamp } from '../core/dna.ts'
import type { Speaker } from '../core/lines.ts'
import { firstWave } from './onset.ts'
import { chamberAt,HALF,musicTime,rooms,type Bus,type Note,type SoundFrame } from './score.ts'
import { melody,musicGain } from './theme.ts'
import type { Library } from './library.ts'

type Channel=Bus|'notes'|'heel'|'pulse'
type Slot={el:HTMLAudioElement;tag:number;bus:Bus;gain:number;id:string}
const types:Channel[]=['music','ambience','voice','interface','effects','notes','heel','pulse']

/** A WebView can expose HTMLMediaElement but neither Web Audio class.
 * Keep the real recordings, subtitles, the first press and mute. Limit
 * simultaneous sources and give directions through the visual dial. */
export class MediaMix {
  private slots=new Map<Channel,Slot>()
  private clips=new Map<string,Promise<string|undefined>>()
  private objects=new Set<string>()
  private indexes?:Promise<Record<string,string>>
  private first=''
  private done=false
  private unsupported=0
  private worked=false
  get silentOnly(){return !this.worked&&this.unsupported===3}
  private held=false
  private silent=false
  private voice?:Speaker
  private until=0
  private last=''
  private lastIntensity=-1
  private lastLayers?:number
  private home?:{notes:Note[],start:number}
  private pulse=-1
  private forgeStart?:number
  private tick=0
  private replyTimers:ReturnType<typeof setTimeout>[]=[]
  constructor(private lib:Library,private levels:Record<Bus|'master',number>){
    const wave=firstWave()
    if(wave)this.first=this.url(wave)
    for(const name of types){
      const el=new Audio()
      el.preload='auto'
      el.addEventListener('playing',()=>{this.worked=true})
      el.addEventListener('error',()=>{
        if(el.error?.code===4&&el.src)this.unsupported|=el.src===this.first?1:2
      })
      if('preservesPitch' in el)el.preservesPitch=name==='voice'
      const slot:Slot={el,bus:name==='pulse'?'music':name==='notes'||name==='heel'?'effects':name,gain:1,tag:0,id:''}
      if(name==='effects'||name==='heel')el.src=this.first
      this.slots.set(name,slot)
    }
  }
  private url(blob:Blob){
    const url=URL.createObjectURL(blob)
    this.objects.add(url)
    return url
  }
  get speaking(){return this.remaining?this.voice??null:null}
  get remaining(){return Math.max(0,(this.until-performance.now())/1000)}
  get active(){let n=0;for(const slot of this.slots.values())if(!slot.el.paused)n++;return n}
  async load(){
    await this.lib.catalog()
    // The alternate index is deliberately absent in a local primary build.
    if(!this.done)for(const k of ['anvil','hammer','ui','ping','rock'])void this.get(k)
  }
  private async file(id:string){
    if(!this.lib.assets.size)await this.lib.catalog()
    const entry=this.lib.assets.get(id)
    if(!entry||this.done)return
    let url=entry.url
    if(!/^\/audio\/[\w.]+\.(ogg|flac)$/.test(url))return
    const voice=this.slots.get('voice')!.el
    const mime=url.endsWith('ogg')?'audio/ogg; codecs="vorbis"':'audio/flac'
    const nativeCDN=forDecoder(url).startsWith('/bank/')&&!voice.canPlayType('audio/ogg; codecs="vorbis"')
    if((nativeCDN||!voice.canPlayType(mime))&&voice.canPlayType('audio/mp4')&&asset('/audio/aac.json')!=='/audio/aac.json'){
      const index=await (this.indexes??=fetch(asset('/audio/aac.json'),{signal:requestLimit(4000),redirect:'error'})
        .then(r=>r.json()).then(i=>i.files??{}).catch(()=>({})))
      if(/^\/audio\/[\w.]+\.m4a$/.test(index[url]||''))url=index[url]
    }
    const source=forDecoder(url)
    const res=await fetch(source,{signal:requestLimit(14000),redirect:'error'})
    if(!res.ok)return
    const blob=await res.blob()
    if(this.done||!blob.size||blob.size>12*1024*1024)return
    // Some native media ports accept the CDN bytes but reject every blob URL,
    // even the opening PCM sample. Reuse the immutable, same-origin response.
    if(source.startsWith('/bank/')&&(nativeCDN||(this.unsupported&1)!==0))
      return new URL(source,location.origin).href
    return this.url(blob)
  }
  private get(id:string){
    const old=this.clips.get(id)
    if(old)return old
    const clip=this.file(id).catch(()=>undefined)
    this.clips.set(id,clip)
    void clip.then(url=>{if(!url)this.clips.delete(id)})
    return clip
  }
  private gain(slot:Slot){
    const weight=slot.bus==='voice'?1:slot.bus==='music'||slot.bus==='ambience'?.32:.62
    const level=clamp(this.levels.master*this.levels[slot.bus]*weight*slot.gain)
    slot.el.volume=level
    // Some mobile media players ignore volume changes but honour mute.
    slot.el.muted=this.silent||level===0
  }
  volume(mute:boolean){
    this.silent=mute
    for(const slot of this.slots.values())this.gain(slot)
  }
  private stop(slot:Slot){
    slot.tag++
    slot.el.pause()
    slot.id=''
  }
  private fire(slot:Slot,url:string,rate:number,loop:boolean){
    const el=slot.el
    if(el.src!==url)el.src=url
    else el.currentTime=0
    el.loop=loop
    el.playbackRate=clamp(rate,.55,1.85)
    this.gain(slot)
    const rejected=(e:unknown)=>{
      if(e&&typeof e==='object'&&'name' in e&&e.name==='NotSupportedError')this.unsupported|=url===this.first?1:2
    }
    try {void el.play()?.catch(rejected)} catch(e){rejected(e)}
  }
  play(name:Channel,id:string,gain=1,rate=1){
    if(this.held||this.done||this.silentOnly)return
    const slot=this.slots.get(name)!
    const loop=name==='music'||name==='ambience'
    slot.gain=gain
    if(loop&&slot.id===id){this.gain(slot);return}
    if(!id){this.stop(slot);return}
    slot.id=id
    const tag=++slot.tag
    const born=performance.now()
    void this.get(id).then(url=>{
      if(!url||tag!==slot.tag||this.held||this.done)return
      if(!loop&&performance.now()-born>(name==='voice'?1250:name==='pulse'?60:180))return
      this.fire(slot,url,rate,loop)
    })
  }
  /** Reuse the idle opening channel for overlapping releases. Resolve files
   * during the lead-in and schedule from the strike, never the previous note. */
  replies(tones:Note[],started:number,hammer=true){
    if(this.held||this.done||this.silentOnly)return
    if(hammer)this.play('effects','hammer',.6)
    tones.forEach((tone,i)=>{
      const channel=i%2?'heel':'notes'
      const slot=this.slots.get(channel)!
      const at=started+tone.delay*1000
      const duration=(tone.shape?.attack??0)+(tone.shape?.hold??0)+(tone.shape?.release??.42)
      void this.get(tone.id)
      let tag=-1
      this.replyTimers.push(setTimeout(()=>{
        if(performance.now()-at>180)return
        this.play(channel,tone.id,tone.gain,tone.rate)
        tag=slot.tag
      },Math.max(0,Math.round(at-performance.now()))))
      this.replyTimers.push(setTimeout(()=>{
        if(tag===slot.tag)this.stop(slot)
      },Math.max(0,Math.round(at+duration*1000-performance.now()))))
    })
  }
  stopReplies(){
    if(!this.replyTimers.length)return
    for(const timer of this.replyTimers)clearTimeout(timer)
    this.replyTimers.length=0
    for(const channel of ['effects','notes','heel'] as const)this.stop(this.slots.get(channel)!)
  }
  hit(n:number){
    if(this.silentOnly)return
    if(!this.first||(this.unsupported&1)!==0){this.play('effects','anvil');return}
    const slot=this.slots.get(this.tick++%2?'heel':'effects')!
    slot.tag++
    slot.gain=1
    this.fire(slot,this.first,[.72,.89,1.05,1.34][Math.min(n,3)],false)
  }
  say(id:string,who:Speaker,seconds:number){
    this.voice=who
    this.until=performance.now()+1000*seconds
    this.play('voice',id)
    return seconds
  }
  stopVoice(){
    this.until=0
    this.voice=undefined
    this.stop(this.slots.get('voice')!)
  }
  // The native mixer shares one melodic voice with the forge click.
  // The game clock drops late notes and never queues a burst on resume.
  homeward(notes:Note[],start:number){
    if(this.held||this.done||this.silentOnly)return
    this.home={notes,start}
    for(const n of notes)void this.get(n.id)
  }
  private tone(n:Note,gain=1){
    // Keep the pitch class within the narrower media playback range.
    let rate=clamp(n.rate,.5,4)
    while(rate>1.85)rate/=2
    while(rate<.55)rate*=2
    this.play('pulse',n.id,n.gain*gain,rate)
  }
  update(frame:SoundFrame){
    if(this.held)return
    const key=frame.paused||frame.air<=0?'pause':frame.ascending?'lift':frame.scene+chamberAt(frame.depth)
    const changed=this.last!==key
    if(key==='pause'||frame.scene==='cold'){
      if(changed){this.stopAll();this.last=key}
      return
    }
    if(changed||frame.forgeStart!==this.forgeStart){
      this.pulse=-1
      this.forgeStart=frame.forgeStart
      this.stop(this.slots.get('pulse')!)
      if(!frame.ascending)this.home=undefined
    }
    const intensity=musicGain(frame)
    if(frame.forgeBeat){
      const beat=musicTime(frame)/frame.forgeBeat
      const at=Math.floor(beat+1e-8)
      if(at!==this.pulse){
        this.pulse=at
        if((beat-at)*frame.forgeBeat<.1)this.play('pulse','beat',frame.working?.72:.37)
      }
    }else if(frame.ascending&&this.home){
      const {notes,start}=this.home
      const age=frame.time-start
      while(notes.length&&age>=notes[0].delay){
        const n=notes.shift()!
        if(age-n.delay<.1)this.tone(n)
      }
    }else if(frame.listening){
      const slot=this.slots.get('pulse')!
      if(slot.id)this.stop(slot)
    }else{
      const step=Math.floor(frame.time/HALF+1e-8)
      if(step!==this.pulse){
        this.pulse=step
        const n=melody(frame,step)[0]
        if(n&&frame.time-step*HALF<.1)this.tone(n,intensity)
      }
    }
    if(!changed&&frame.layers===this.lastLayers&&Math.abs(this.lastIntensity-intensity)<.01)return
    this.last=key
    this.lastIntensity=intensity
    this.lastLayers=frame.layers
    if(frame.scene==='forge')void this.get('beat')
    const r=rooms(frame)
    this.play('music',r.music,r.amount*intensity)
    this.play('ambience',r.ambience,r.airLevel)
  }
  hold(yes:boolean){
    this.held=yes
    if(yes)this.stopAll()
  }
  stopAll(){
    this.stopReplies()
    this.until=0
    this.last=''
    this.home=undefined
    for(const slot of this.slots.values())this.stop(slot)
  }
  dispose(){
    this.done=true
    this.stopAll()
    for(const {el} of this.slots.values()){el.removeAttribute('src');el.load()}
    for(const url of this.objects)URL.revokeObjectURL(url)
    this.objects.clear()
    this.clips.clear()
  }
}
