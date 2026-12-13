import type { Lang } from '../core/lines.ts'
import { actions, explicitSale, type EchoAction } from './tools.ts'

export type Port = {
  hold(down:boolean): void
  update(state:string): void
  end():Promise<void>
}
export type OpenOptions = {
  signal:AbortSignal; lang:Lang; state:string
  reserve(seconds:number):void
  tools:Record<string,(params?:{ore?:unknown})=>string>
  heard(role:'user'|'agent',message:string,event:number):void
  fail():void
}
type Hooks = {
  state:()=>string | undefined
  connect:(o:OpenOptions)=>Promise<Port>
  speak:(s:string,who:'user'|'agent')=>void
  tool:(action:EchoAction,req:string,consent:boolean)=>string
  phase:()=>string
  status:()=>void
  clock?:()=>number
}

/** One reservation, one explicit opt-in, one bounded session. Disconnected
 * callbacks, attract mode and a closed panel can never act on a later save. */
export class VoiceLink {
  private port?:Port
  private pending?:AbortController
  private timer?:ReturnType<typeof setTimeout>
  private ends=0
  private last=0
  private prior=''
  private arm=0
  private consentUntil=0
  private current=''
  private now:()=>number
  held=false
  error=false
  constructor(private hooks:Hooks){this.now=hooks.clock??(()=>performance.now())}
  get started(){return !!this.pending}
  get connected(){return !!this.port}
  get seconds(){return Math.max(0,Math.ceil((this.ends-this.now())/1000))}
  async start(lang:Lang){
    const state=this.hooks.state()
    if(this.pending||!state)return
    const controller=new AbortController()
    this.pending=controller
    this.error=false
    this.prior=state
    this.last=this.now()
    this.current=this.hooks.phase()
    this.timer=setTimeout(()=>this.stop(true),30_000)
    const ok=()=>!controller.signal.aborted && this.pending===controller && !!this.hooks.state()
    const seen=new Set<number>()
    const options:OpenOptions={
      signal:controller.signal,lang,state,
      reserve:seconds=>{
        if(!ok()||!Number.isInteger(seconds)||seconds<1||seconds>300)throw Error('Session not available')
        this.ends=this.now()+seconds*1000
        clearTimeout(this.timer)
        this.timer=setTimeout(()=>this.stop(),seconds*1000)
      },
      tools:Object.fromEntries(actions.map(id=>['echo_'+id,(params?:{ore?:unknown})=>{
        if(!ok()||!this.port||!this.seconds)return 'Session closed.'
        const allow=id==='sell' && this.consentUntil>this.now() && this.hooks.phase()==='shop' && this.current==='shop'
        this.consentUntil=0
        return this.hooks.tool(id,typeof params?.ore==='string'?params.ore.slice(0,60):'',allow)
      }])),
      heard:(who,msg,n)=>{
        if(!ok()||!this.port||!this.seconds||typeof msg!=='string')return
        if(who==='user'){
          if(seen.has(n))return
          seen.add(n)
          this.consentUntil=this.now()<this.arm && this.hooks.phase()==='shop' && this.current==='shop' &&
            msg.length<=180 && explicitSale(msg)?this.now()+6500:0
          this.arm=0
        }
        this.hooks.speak(msg.slice(0,340),who)
      },
      fail:()=>{if(!controller.signal.aborted)this.stop(true)},
    }
    this.hooks.status()
    try{
      const session=await this.hooks.connect(options)
      if(!ok()||!this.seconds){
        void session.end().catch(()=>{})
        if(!controller.signal.aborted)this.stop(true)
        return
      }
      this.port=session
      this.port.hold(false)
      this.hooks.status()
    }catch{if(!controller.signal.aborted)this.stop(true)}
  }
  hold(down:boolean){
    if(!this.port||this.held===down)return
    if(down && (!this.seconds||!this.hooks.state())){this.stop();return}
    this.held=down
    if(down){this.arm=this.now()+30_000;this.consentUntil=0}
    else if(this.arm)this.arm=this.now()+4500
    try{this.port.hold(down);this.hooks.status()}catch{this.stop(true)}
  }
  tick(){
    if(!this.pending)return
    const scene=this.hooks.phase()
    if(scene!==this.current){this.current=scene;this.arm=this.consentUntil=0}
    if(!this.port)return
    if(!this.seconds){this.stop();return}
    if(this.now()-this.last<1250)return
    this.last=this.now()
    const latest=this.hooks.state()
    if(!latest){this.stop();return}
    if(latest!==this.prior){
      this.prior=latest
      try{this.port.update(latest)}catch{this.stop(true)}
    }
  }
  stop(error=false){
    if(!this.pending)return
    this.pending.abort()
    this.pending=undefined
    this.held=false
    this.arm=this.consentUntil=this.ends=0
    clearTimeout(this.timer)
    const previous=this.port
    this.port=undefined
    this.error=error
    if(previous)void previous.end().catch(()=>{})
    this.hooks.status()
  }
}
