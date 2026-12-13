import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir,writeFile } from 'node:fs/promises'
import type { Page } from 'playwright-core'

export const here='work/reel'
const rate=30
const frameTime=(p:Page)=>p.evaluate(()=>(performance.timeOrigin+performance.now())/1000)

// No access to the desktop or computer audio. The page's video and the game's
// post-limiter bus are the only two sources. Stream straight into a local codec.
export async function camera(p:Page,id:string){
  await mkdir(here,{recursive:true})
  const path=here+'/'+id
  const cdp=await p.context().newCDPSession(p)
  const enc=spawn('ffmpeg',[
    '-v','error','-y','-f','image2pipe','-framerate',String(rate),'-threads','2','-c:v','mjpeg',
    '-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p',
    '-c:v','libx264','-threads','4','-preset','ultrafast','-crf','16','-color_primaries','bt709','-color_trc','bt709',
    '-colorspace','bt709','-g','30',path+'.mp4',
  ],{stdio:['pipe','ignore','pipe'],windowsHide:true})
  const ended=once(enc,'exit')
  let errors=''
  enc.stderr.on('data',s=>{if(errors.length<1024)errors+=String(s).slice(0,512)})
  enc.stdin.on('error',()=>{errors+=' encoder pipe closed'})
  const samples:number[][]=[]
  const times:number[]=[],marks:Record<string,number>={}
  let start=Infinity,sent=0,last:Buffer|undefined,lastTime=-1,stats=0,stopped=false
  const push=(b:Buffer)=>{
    if(enc.stdin.writableLength>160_000_000)errors='Encoder backlog exceeded limit'
    if(errors)return
    enc.stdin.write(b)
    stats=Math.max(stats,enc.stdin.writableLength)
  }
  function sample(until:number,b:Buffer){
    while(sent/rate<until){
      push(b)
      sent++
    }
  }
  cdp.on('Page.screencastFrame',f=>{
    void cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>undefined)
    if(!Number.isFinite(start)||stopped)return
    const t=(f.metadata.timestamp??0)-start
    if(!Number.isFinite(t)||t<-.15||t>360||t<lastTime)return
    times.push(t)
    const data=Buffer.from(f.data,'base64')
    if(last)sample((lastTime+t)*.5,last)
    last=data
    lastTime=t
  })
  let timer:NodeJS.Timeout|undefined
  function tickClock(){
    void p.evaluate(()=>[(performance.timeOrigin+performance.now())/1000,window.__dig.clock()]).then(([t,a])=>samples.push([t-start,a])).catch(()=>undefined)
  }
  const stop=async(success:boolean)=>{
    clearInterval(timer)
    if(stopped)return
    const end=await frameTime(p).catch(()=>start+Math.max(0,lastTime))
    stopped=true
    const duration=Math.max(0,end-start)
    const captured=p.evaluate(()=>window.__dig.stop()).catch(()=>null)
    await cdp.send('Page.stopScreencast').catch(()=>undefined)
    await cdp.detach().catch(()=>undefined)
    if(last)sample(duration,last)
    enc.stdin.end()
    const audio=await captured
    if(audio)await writeFile(path+'.webm',Buffer.from(audio,'base64'))
    const [code]=await ended
    if(!success)return
    if(code!==0||errors||!audio||!last)throw new Error('Capture failed '+id+' '+code+' '+errors)
    const world=await p.evaluate(()=>window.__dig.view().world)
    const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
    const report={id,world,duration,marks,source:times.length,sent,buffer:stats,firstTime:times[0],
      p95:gaps[Math.floor(gaps.length*.95)],max:gaps.at(-1)}
    await writeFile(path+'.json',JSON.stringify({...report,times,samples},null,2))
    console.log(JSON.stringify(report))
  }
  try{
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:96,maxWidth:1920,maxHeight:1080,everyNthFrame:1})
    start=await p.evaluate(()=>{
      const t=performance.timeOrigin+performance.now()
      window.__dig.capture()
      return t/1000
    })
    tickClock()
    timer=setInterval(tickClock,155)
    const mark=async(name:string)=>{
      const t=await frameTime(p)-start
      marks[name]=t
      return t
    }
    return {mark,stop}
  }catch(e){await stop(false);throw e}
}
