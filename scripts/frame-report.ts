import type { Page } from 'playwright-core'

type Span={at:number;ms:number}
type Activity = Span&{blocking:number;render:number;layout:number;scripts:{ms:number;fn:string;by:string;forced:number}[]}
type Key = {at:number;key:string;delay:number;callback:number}
type Timings={
  since:number; elapsed:number; heap:number; linked:number; primitive:number
  gaps:[number,number][]; inputs:Key[]; paint:(Span&{name:string;handler:number})[]
  animation:Activity[]; tasks:(Span&{kind:string})[]; compiles:(Span&{name:string})[]
}
declare global {
  interface Window {
    __timing:{start():void;read():Timings}
  }
}

export const observe=(page:Page)=>page.addInitScript({path:'scripts/observer.js'})
export const begin=(page:Page)=>page.evaluate(()=>{
  window.__dig.readFrames()
  window.__timing.start()
})
export const sample=(page:Page)=>page.evaluate(()=>({
  result:window.__dig.readFrames(),snap:window.__dig.view(),visibility:document.visibilityState,
  current:window.__timing.read(),
}))
export type Sample=Awaited<ReturnType<typeof sample>>

export const round=(v:number)=>Math.round(v*100)/100
export function latency(values:number[]){
  const a=values.slice().sort((x,y)=>x-y)
  const q=(n:number)=>round(a[Math.min(a.length-1,Math.floor(n*a.length))]||0)
  return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over8:a.filter(n=>n>8).length,over33:a.filter(n=>n>33).length,over50:a.filter(n=>n>50).length}
}

type Evidence={at:number;ms:number;scene:string;from:string;js:number;game:number;draw:number;ui:number;free:number;queue:number}
export class Recordings {
  intervals:number[]=[]
  cpu:number[]=[]
  over:Evidence[]=[]
  changes:{at:number;scene:string}[]=[]
  compiles:Timings['compiles']=[]
  inputs:Timings['inputs']=[]
  paint:Timings['paint']=[]
  tasks:Timings['tasks']=[]
  animation:Timings['animation']=[]
  gaps:Timings['gaps']=[]
  heap:number[]=[]
  private since=0
  private scene=''
  private game=0
  private draw=0
  private ui=0
  private prev=0
  private responses:number[]=[]
  private handled=0
  add({result:r,current:m}:Sample){
    if(r.times.length!==r.frames.length*5)throw new Error('Use ?qa=1&timing in the local test build')
    this.since=m.since
    this.inputs.push(...m.inputs)
    this.paint.push(...m.paint)
    this.compiles.push(...m.compiles)
    this.tasks.push(...m.tasks)
    this.animation.push(...m.animation)
    this.gaps.push(...m.gaps)
    this.heap.push(round(m.heap/1048576))
    for(let i=0,j=0;i<r.frames.length;i++,j+=5){
      const ms=r.frames[i],now=r.times[j],scene=r.scenes[i]
      if(now<this.since)continue
      this.intervals.push(ms)
      const sum=this.game+this.draw+this.ui
      if(ms>33)this.over.push({at:now-ms,ms:round(ms),from:this.scene,scene,js:round(sum),
        game:round(this.game),draw:round(this.draw),ui:round(this.ui),free:round(ms-sum),queue:round(now-r.times[j+1])})
      if(scene!==this.scene)this.changes.push({at:now,scene})
      this.game=r.times[j+2]
      this.draw=r.times[j+3]
      this.ui=r.times[j+4]
      const cpu=this.game+this.draw+this.ui
      this.cpu.push(cpu)
      while(this.handled<this.inputs.length&&this.inputs[this.handled].at<=now){
        const hit=this.inputs[this.handled++]
        if(hit.at>=this.prev)this.responses.push(now-hit.at+cpu)
      }
      this.prev=now
      this.scene=scene
    }
  }
  report(){
    const offsets=(t:Span)=>({...t,at:round(t.at-this.since),ms:round(t.ms)})
    const scene=(t:number)=>this.changes.findLast(x=>x.at<=t)?.scene??'start'
    const outliers=this.over.map(x=>{
      const from=x.at,until=from+x.ms
      const overlap=(t:Span)=>t.at<until&&t.at+t.ms>from
      const task=this.tasks.find(overlap)
      const long=this.animation.find(overlap)
      const compile=this.compiles.find(overlap)
      const key=this.inputs.find(e=>e.at<=until&&e.at>=from-2)?.key
      const last=x.game>=x.draw&&x.game>=x.ui?'simulation and sound':x.draw>x.ui?'render submission':'HUD'
      const cause=compile?'shader compilation':task?'long task':x.js>8?'slow '+last:
        long?.scripts.some(s=>s.forced>4)?'forced layout':
        long?.layout&&until-long.layout>15?'layout and paint window':
        key?'input between frames':x.queue>10?'late animation callback':'between callbacks'
      return {...x,at:round(x.at-this.since),key,cause}
    })
    const tasks=this.tasks.map(t=>{
      const entry=this.animation.find(l=>l.at<=t.at+t.ms&&l.at+l.ms>=t.at)
      return {...offsets(t),scene:scene(t.at),scripts:entry?.scripts??[],kind:t.kind}
    })
    const input=this.inputs.map(hit=>({at:round(hit.at-this.since),key:hit.key,scene:scene(hit.at),delay:round(hit.delay),callback:round(hit.callback)}))
    return {
      intervals:latency(this.intervals),js:latency(this.cpu),dispatch:latency(this.inputs.map(i=>i.delay)),
      nextCallback:latency(this.inputs.map(i=>i.callback)),submitted:latency(this.responses),
      eventTiming16msAndUp:latency(this.paint.map(p=>p.ms)),slowInputHandling:latency(this.paint.map(p=>p.handler)),
      peakHeapMiB:Math.max(...this.heap),sampledHeapMiB:this.heap,
      timingOrigin:this.since, input,paint:this.paint.map(e=>({...e,at:round(e.at-this.since)})),
      compiles:this.compiles.map(c=>({...offsets(c),name:c.name,scene:scene(c.at)})),tasks,
      longAnimationFrames:this.animation.map(e=>({...e,at:round(e.at-this.since),render:round(e.render-this.since),layout:round(e.layout-this.since)})),
      callbackGaps:this.gaps.map(([at,ms])=>({at:round(at-this.since),ms:round(ms),scene:scene(at)})),outliers,
    }
  }
}
