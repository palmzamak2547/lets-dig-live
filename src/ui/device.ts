import { pictureOf, pictures, type Settings,type Picture, type Visual } from './settings.ts'
export const tierNames=['low','medium','high','ultra'] as const
export const dimensions=[.575,.72,1,1] as const
const touchScales=[.75,.875,1,1] as const
const touchEdges=[1600,1800,1920,1920] as const
const saverEdge=1280

// Phones and tablets rotate. Budget the longer edge and total pixels,
// so the same scene gets the same number of samples in either orientation.
export function canvasExtent(width:number,height:number,dpr:number,touchEdge:number){
  width=Math.max(1,width)
  height=Math.max(1,height)
  const scale=touchEdge
    ? Math.min(dpr,touchEdge/Math.max(width,height),Math.sqrt(1920*1080/(width*height)))
    : Math.min(dpr,1920/width,1080/height)
  return {width:Math.max(4,Math.round(width*scale)),height:Math.max(4,Math.round(height*scale))}
}

export type Device={
  hover:boolean; touch:boolean; pointers:number; narrow:boolean; portrait:boolean; dpr:number
  ram:number; cores:number; reduced:boolean; contrast:boolean; dark:boolean; gamepad:boolean
  lowPower:boolean; lowData:boolean; bandwidth:number; connection:string; online:boolean; refresh:number
  renderer:string; calibrated:number
}
type Link=EventTarget&{saveData?:boolean;effectiveType?:string;downlink?:number}
type Battery=EventTarget&{level:number;charging:boolean}
type Features=Navigator&{deviceMemory?:number;getBattery?:()=>Promise<Battery>;connection?:Link}
function current(d:Device){
  const n=navigator as Features,link=n.connection
  d.hover=matchMedia('(any-hover:hover)').matches
  d.pointers=n.maxTouchPoints||0
  d.touch=matchMedia('(pointer:coarse)').matches||d.pointers>0&&!d.hover
  d.narrow=Math.min(innerWidth,innerHeight)<610
  d.portrait=innerWidth<innerHeight
  d.dpr=devicePixelRatio||1
  d.ram=n.deviceMemory||0
  d.cores=n.hardwareConcurrency||0
  d.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  d.contrast=matchMedia('(prefers-contrast: more)').matches||matchMedia('(forced-colors: active)').matches
  d.dark=matchMedia('(prefers-color-scheme:dark)').matches
  try{d.gamepad=!!n.getGamepads?.().some(x=>x?.connected)}catch{d.gamepad=false}
  d.lowData=!!link?.saveData||/2g/.test(link?.effectiveType||'')
  d.bandwidth=link?.downlink||0
  d.connection=link?.effectiveType||''
  d.online=n.onLine!==false
  return d
}
export function probe(changed:()=>void){
  const d=current({refresh:0,lowPower:false,renderer:'',calibrated:0} as Device)
  let attached=true
  const n=navigator as Features
  const update=()=>{if(attached){current(d);changed()}}
  const abort=new AbortController(),opts={signal:abort.signal}
  for(const k of ['resize','gamepadconnected','gamepaddisconnected','offline','online','languagechange'])window.addEventListener(k,update,opts)
  for(const q of ['(pointer:coarse)','(any-hover:hover)','(prefers-reduced-motion: reduce)','(prefers-contrast: more)','(forced-colors: active)'])
    matchMedia(q).addEventListener?.('change',update,opts)
  n.connection?.addEventListener('change',update,opts)
  if(n.getBattery){
    let timer=0
    void Promise.race([Promise.resolve().then(()=>n.getBattery!()),new Promise<never>((_,fail)=>{timer=window.setTimeout(fail,2400)})])
      .then(b=>{
        if(!attached)return
        const power=()=>{d.lowPower=!b.charging&&b.level<=.2;update()}
        b.addEventListener('levelchange',power,opts)
        b.addEventListener('chargingchange',power,opts)
        power()
      }).catch(()=>{}).finally(()=>clearTimeout(timer))
  }
  window.addEventListener('pagehide',e=>{if(!e.persisted){attached=false;abort.abort()}},opts)
  return d
}

export const compact=(d:Device)=>d.touch&&d.narrow
export function ceiling(d:Device){
  if(d.lowPower||d.ram>0&&d.ram<=2||d.cores>0&&d.cores<=2||/swiftshader|llvmpipe|software rasterizer/i.test(d.renderer))return 0
  if(compact(d)||d.cores>0&&d.cores<=4||d.ram>0&&d.ram<=4)return 1
  return /nvidia|radeon rx|apple m/i.test(d.renderer)?3:2
}
export function nextTarget(refresh:number,actual:number){
  const r=Math.max(30,refresh||60)
  if(actual>=r*.925)return r
  const divisor=Math.min(Math.max(1,Math.floor(r/30)),Math.max(2,Math.ceil(r/(actual*1.06))))
  return Math.max(30,Math.round(r/divisor))
}

export class FramePolicy {
  ceiling=1
  tier=1
  scale=.72
  touchEdge=0
  shadow=false
  effects=1
  limit=0
  changes=0
  fps=0
  resting=false
  private playingFps=0
  baseline=0
  samples=new Float64Array(4)
  private lastAt=0
  private deadline=0
  private used=0
  private elapsed=0
  private bad=0
  private good=0
  private lock=0
  private trial?:Picture
  private since=0
  private slow=0
  private previous=0
  private previousRefresh=0
  private adaptive=1
  private automaticHz=0
  private behind=0
  private probeAfter=0
  private initialized=false
  private autoShade=true
  private autoDetail=true
  private resolution=0
  constructor(public device:Device,private controls:Settings,private onUndo:()=>void){
    this.ceiling=ceiling(device)
    this.tier=compact(device)?0:Math.min(1,this.ceiling)
    this.configure()
  }
  configure(){
    const s=this.controls,d=this.device
    this.ceiling=ceiling(d)
    if(s.quality==='auto'){
      this.tier=Math.min(this.tier,this.ceiling)
    }else this.tier=tierNames.indexOf(s.quality)
    this.resolution=s.resolution==='auto'?0:Number(s.resolution)/100
    const limited=s.preset==='saver'||s.quality==='auto'&&this.ceiling===0
    // A tablet with a trackpad can advertise a fine pointer and hover.
    // Keep its drawing budget without forcing touch controls.
    const touchPanel=d.touch||(d.pointers>1&&d.dpr>=2)
    this.touchEdge=touchPanel?(limited?saverEdge:touchEdges[this.tier]):0
    const scales=touchPanel?touchScales:dimensions
    this.scale=this.resolution||Math.round(scales[this.tier]*this.adaptive*1000)/1000
    this.shadow=s.shade==='soft'||s.shade==='auto'&&this.tier>=2&&this.autoShade
    this.effects=s.detail==='light'?0:s.detail==='full'?1:Number(this.tier>=1&&this.autoDetail)
    this.limit=s.fps==='auto'?this.autoLimit:Math.min(d.refresh||165,Number(s.fps))
    this.initialized=true
  }
  get autoLimit(){
    const display=this.device.refresh||60
    if(this.device.lowPower)return 30
    return Math.min(this.automaticHz||display,this.touchEdge?60:display)
  }
  get smoothEdges(){return this.touchEdge>saverEdge && this.scale>=.7}
  tick(now:number,force=false,paused=false){
    const native=this.device.refresh||0
    if(!this.initialized||native!==this.previousRefresh){
      this.automaticHz=this.behind=this.probeAfter=0
      this.previousRefresh=native
      this.configure()
    }
    // Preview graphics changes at the chosen pace, then let the paused
    // scene rest. Keep menu samples separate from the cost of playing.
    const resting=paused&&this.touchEdge>0&&!this.trial
    if(this.resting!==resting){
      this.resting=resting
      this.lastAt=this.deadline=this.used=this.elapsed=0
      this.fps=resting?0:this.playingFps
    }
    // Mobile browsers can deliver 120 callbacks after a 60 Hz startup
    // estimate. Enforce deadlines on touch panels even before that scan.
    if(!this.touchEdge&&(!native||this.limit>=native-1))return true
    if(!force&&now+1.6<this.deadline)return false
    const duration=1000/(resting?Math.min(30,this.limit):this.limit)
    this.deadline=this.deadline<=0||now>this.deadline+duration?now+duration:this.deadline+duration
    if(force)this.deadline=Math.min(now+duration,this.deadline)
    return true
  }
  clear(){
    this.lastAt=this.deadline=this.used=this.elapsed=this.bad=this.good=this.behind=0
  }
  private adjust(up:boolean){
    const s=this.controls
    let changed=false
    if(!up){
      // Allow a struggling phone to shed more pixels only after reaching
      // the lightest tier. A manual resolution always wins.
      const floor=this.touchEdge>0 && this.tier===0 ? .68 : .87
      if(s.resolution==='auto'&&this.adaptive>floor){this.adaptive-=.048;changed=true}
      else if(this.shadow&&s.shade==='auto'){this.autoShade=false;changed=true}
      else if(this.effects&&s.detail==='auto'){this.autoDetail=false;changed=true}
      else if(s.quality==='auto'&&this.tier>0){this.tier--;this.adaptive=1;changed=true}
    }else{
      if(s.resolution==='auto'&&this.adaptive<.99){this.adaptive=Math.min(1,this.adaptive+.048);changed=true}
      else if(!this.autoDetail&&s.detail==='auto'){this.autoDetail=true;changed=true}
      else if(s.quality==='auto'&&this.tier<this.ceiling){this.tier++;this.adaptive=.864;changed=true}
      else if(!this.autoShade&&s.shade==='auto'){this.autoShade=true;changed=true}
    }
    if(changed){this.configure();this.changes++}
    return changed
  }
  warn(k:Visual|'preset',v:string){
    return (k==='quality'&&tierNames.indexOf(v as typeof tierNames[number])>this.ceiling||
      k==='preset'&&v==='beautiful'&&this.ceiling<3||
      k==='quality'&&this.samples[tierNames.indexOf(v as typeof tierNames[number])]<29.5&&this.samples[tierNames.indexOf(v as typeof tierNames[number])]>0||
      (k==='shade'&&v==='soft'||k==='resolution'&&v==='100'||k==='detail'&&v==='full')&&(this.ceiling<=1||this.playingFps>0&&this.playingFps<42))
  }
  set(k:Visual|'preset',v:string){
    const s=this.controls
    this.trial??=pictureOf(s)
    if(k==='preset')Object.assign(s,pictures[v as keyof typeof pictures])
    else Object.assign(s,{[k]:v,preset:'auto'})
    this.since=this.slow=this.bad=this.good=0
    this.baseline=this.playingFps
    this.previous=this.limit
    this.used=this.elapsed=0
    this.adaptive=1
    this.autoDetail=this.autoShade=true
    this.automaticHz=this.behind=this.probeAfter=0
    this.deadline=0
    this.configure()
  }
  reset(){
    this.trial=undefined
    this.clear()
    this.autoDetail=this.autoShade=true
    this.automaticHz=0
    this.tier=compact(this.device)?0:Math.min(this.ceiling,1)
    this.adaptive=1
    this.baseline=this.since=this.slow=this.lock=0
    this.configure()
  }
  get seconds(){return !this.trial?0:Math.max(1,Math.ceil(10-this.since/1000))}
  get delta(){return this.baseline?Math.round(this.fps-this.baseline):0}
  sample(now:number,eligible:boolean){
    const dt=now-this.lastAt
    const empty=this.lastAt===0
    this.lastAt=now
    if(empty||dt<=0||dt>1200||!eligible)return
    this.used++; this.elapsed+=dt
    if(this.elapsed<990)return
    const measured=1000*this.used/this.elapsed
    this.fps=Math.round(measured*10)/10
    if(this.resting){this.used=this.elapsed=0;return}
    this.playingFps=this.fps
    this.samples[this.tier]=this.fps
    const display=this.device.refresh||60
    if(this.trial){
      this.since+=this.elapsed
      // A deliberate 30 Hz frame cap can alternate around the boundary.
      if(measured<(this.limit===30?28.95:29.85)){this.slow+=this.elapsed}
      else this.slow=0
      if(this.slow>=9990){
        Object.assign(this.controls,this.trial)
        this.reset()
        this.onUndo()
      }else if(this.since>=9990&&!this.slow){
        this.trial=undefined
        this.baseline=this.previous&&this.previous===this.limit?this.baseline:0
      }
    }
    // A fast display can accept submissions much faster than it can paint
    // a 3D frame and its controls. A sustainable divisor keeps the command
    // queue short. Never change a manual frame limit or a manual resolution.
    const autoPace=this.controls.fps==='auto'&&!this.device.lowPower
    if(autoPace&&!this.touchEdge&&display>=90){
      this.behind=measured>=57&&measured<this.limit*.915?this.behind+1:0
      if(this.behind>=2){
        const rate=nextTarget(display,measured*.954)
        // For 165 Hz an alternating pair of two and three refreshes
        // produces 66 Hz when a full half-rate is just out of reach.
        const halfStep=display/2.5
        const limit=Math.max(60,rate,measured>=halfStep*.87?Math.round(halfStep):0)
        if(limit<this.limit){
          this.automaticHz=limit
          this.probeAfter=now+32_000
          this.deadline=0
          this.good=0
          this.changes++
          this.configure()
        }
        this.behind=0
      }
    }
    if(autoPace&&this.automaticHz&&now>=this.probeAfter&&measured>=this.limit*.976){
      this.probeAfter=now+32_000
      this.automaticHz=0
      this.configure()
    }
    if(now>=this.lock&&this.controls.quality==='auto'){
      const bad=measured<Math.min(58,this.limit*.875)
      const better=measured>Math.min(115,this.limit*.961)
      this.bad=bad?this.bad+1:0
      this.good=better?this.good+1:0
      if(this.bad>=2){
        const reduced=this.adjust(false)
        if(!reduced&&autoPace&&display>=60){
          this.automaticHz=nextTarget(display,measured)
          this.probeAfter=now+32_000
        }
        this.lock=now+1267;this.bad=0
        this.configure()
      }else if(this.good>=6&&!this.device.lowPower){
        if(!this.automaticHz||this.automaticHz>=display||this.adaptive<.99||!this.autoShade||!this.autoDetail)this.adjust(true)
        this.good=0;this.lock=now+3520
      }
    }
    this.used=this.elapsed=0
  }
}
