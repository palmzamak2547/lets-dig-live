import { local } from './local-room.ts'
import { openWire } from '../../src/echo/wire.ts'
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
export async function exercise(){
  const ctx=new AudioContext({sampleRate:48000})
  await ctx.resume()
  // Known signals supply both ends. Do not access the machine's microphone.
  const signal=()=>{
    const src=ctx.createOscillator(),dest=ctx.createMediaStreamDestination()
    src.connect(dest);src.start()
    return dest.stream
  }
  const mic=signal(),input=mic.getAudioTracks()[0],remote=signal()
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>mic})
  const bus=ctx.createGain()
  const drain=ctx.createMediaStreamDestination()
  bus.connect(drain)
  const c=new AbortController()
  const spoken:string[]=[],issues:string[]=[]
  let seconds=0,active=false
  const link=await openWire({
    lang:'th',signal:c.signal,state:'{"ore":7}',tools:{echo_air:()=> 'O2: 41'},
    heard:(_role,text)=>spoken.push(text),fail:()=>{if(!c.signal.aborted)issues.push('disconnected')},
    reserve:n=>{seconds=n}
  },bus,on=>{active=on})
  const room=local.room!
  const read=(stream:MediaStream)=>{
    const m=ctx.createAnalyser()
    m.fftSize=2048
    ctx.createMediaStreamSource(stream).connect(m)
    const buffer=new Float32Array(m.fftSize)
    return ()=>{m.getFloatTimeDomainData(buffer);return Math.max(...buffer)}
  }
  const level=read(new MediaStream([room.outbound])), received=read(drain.stream)
  const init=room.sent[0]
  const textOnly=!!init.conversation_config_override?.conversation?.text_only
  await wait(160)
  const closed=!input.enabled && level()===0
  link.hold(true)
  await wait(230)
  for(let tries=0;tries<24 && level()<=.12;tries++)await wait(35)
  const audible=input.enabled && level()>.12
  link.hold(false)
  link.update('{"ore":9}')
  room.feed({type:'user_transcript',user_transcription_event:{user_transcript:'อากาศ',event_id:1}})
  room.feed({type:'client_tool_call',client_tool_call:{tool_name:'echo_air',tool_call_id:'local_test',parameters:{}}})
  room.emit('TrackSubscribed',{kind:'audio',mediaStreamTrack:remote.getAudioTracks()[0]},{},{identity:'agent_local'})
  await wait(240)
  for(let tries=0;tries<24 && level()!==0;tries++)await wait(35)
  const muted=!input.enabled && level()===0
  const reply=received()>.12 && active
  c.abort()
  await link.end()
  const released=input.readyState==='ended' && room.outbound.readyState==='ended'
  await ctx.close()
  return {closed,audible,muted,reply,released,textOnly,seconds,spoken,issues,
    lang:init.dynamic_variables?.language,context:room.sent.some(s=>s.type==='contextual_update'),
    clientTool:room.sent.some(s=>s.type==='client_tool_result' && s.result==='O2: 41')}
}
