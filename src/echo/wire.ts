import { Conversation } from '@elevenlabs/client'
import { createConnection, setSetupStrategy, setupWebRTCSession, setWebRTCAudioAdapterFactory, type WebRTCAudioAdapter } from '@elevenlabs/client/internal'
import type { OpenOptions, Port } from './voice.ts'

/** Only the agent's track goes to the game. There is no local mic monitor,
 * audio element or separate output path around the volume and air controls. */
export function playback(bus:GainNode,signal:AbortSignal,level:(active:boolean)=>void):WebRTCAudioAdapter{
  const ctx=bus.context as AudioContext
  const meter=ctx.createAnalyser(), volume=ctx.createGain()
  let source:MediaStreamAudioSourceNode|undefined, timer:number|undefined
  meter.fftSize=512
  const samples=new Float32Array(meter.fftSize)
  let envelope=0
  const analysis={analyser:meter,volumeProvider:{
    getVolume:()=>envelope,
    getByteFrequencyData:(buffer:Uint8Array<ArrayBuffer>)=>meter.getByteFrequencyData(buffer)
  }}
  const cleanup=()=>{
    window.clearInterval(timer)
    source?.disconnect()
    volume.disconnect()
    meter.disconnect()
    level(false)
  }
  signal.addEventListener('abort',cleanup,{once:true})
  return {
    async attachRemoteTrack(track){
      if(signal.aborted)return
      cleanup()
      source=ctx.createMediaStreamSource(new MediaStream([track.mediaStreamTrack]))
      source.connect(meter).connect(volume).connect(bus)
      timer=window.setInterval(()=>{
        meter.getFloatTimeDomainData(samples)
        let power=0
        for(const x of samples)power+=x*x
        envelope=Math.max(Math.sqrt(power/samples.length),envelope*.6)
        level(envelope>.004)
      },35)
    },
    setupInputAnalysis(){return {volumeProvider:{getVolume:()=>0,getByteFrequencyData:b=>b.fill(0)}}},
    async setupOutputAnalysis(){return analysis},
    setVolume:v=>{volume.gain.value=Math.max(0,Math.min(v,1))},
    async setOutputDevice(){/* The existing AudioContext owns the device. */},
    cleanup,
  }
}

/** 1.42.0 normally starts the microphone before onConversationCreated.
 * Suppress that one eager track in the connection factory. The wire's
 * conversation_config_override does not request text_only. Publish our
 * gated track instead. A late permission grant must not start a session. */
export async function openWire(o:OpenOptions,bus:GainNode,level:(active:boolean)=>void):Promise<Port>{
  const ctx=bus.context as AudioContext
  o.signal.throwIfAborted()
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
  const mic=stream.getAudioTracks()[0]
  mic.enabled=false
  const gate=ctx.createGain(), outbound=ctx.createMediaStreamDestination(), local=ctx.createMediaStreamSource(stream)
  gate.gain.value=0
  local.connect(gate).connect(outbound)
  const track=outbound.stream.getAudioTracks()[0]
  function hold(active:boolean){
    active=active && !o.signal.aborted && !document.hidden
    mic.enabled=active
    gate.gain.value=active?1:0
  }
  const release=()=>{
    hold(false)
    local.disconnect()
    gate.disconnect()
    for(const t of [...stream.getTracks(),track])t.stop()
  }
  o.signal.addEventListener('abort',release,{once:true})
  mic.addEventListener('ended',o.fail,{once:true})
  try{
    o.signal.throwIfAborted()
    const r=await fetch('/api/agent/session',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({lang:o.lang}),signal:o.signal,cache:'no-store',redirect:'error'})
    if(r.status!==200)throw Error('Radio unavailable')
    const {token,seconds}=await r.json()
    if(typeof token!=='string'||!token)throw Error('Missing conversation token')
    o.reserve(seconds)
    setWebRTCAudioAdapterFactory(()=>playback(bus,o.signal,level))
    setSetupStrategy(async options=>{
      // SDK 1.42.0 uses config.textOnly here only to skip the auto-mic.
      // The actual voice conversation and transport remain explicitly WebRTC.
      const connection=await createConnection({...options,conversationToken:token,connectionType:'webrtc',
        signedUrl:undefined,agentId:undefined,orchestrator:undefined,textOnly:true})
      try{
        o.signal.throwIfAborted()
        type RTC=typeof connection & {getRoom():{localParticipant:{publishTrack(t:MediaStreamTrack,opts:{source:'microphone'}):Promise<unknown>}}}
        await (connection as RTC).getRoom().localParticipant.publishTrack(track,{source:'microphone'})
        o.signal.throwIfAborted()
        return setupWebRTCSession(connection)
      }catch(err){connection.close();throw err}
    })
    const session=await Conversation.startSession({
      conversationToken:token,connectionType:'webrtc',textOnly:false,
      dynamicVariables:{language:o.lang,mine_summary:o.state},overrides:{agent:{language:o.lang}},
      clientTools:o.tools,stripAudioTags:true,onMessage:e=>o.heard(e.role,e.message,e.event_id),
      onDisconnect:o.fail,onError:o.fail
    })
    return {hold,update:s=>session.sendContextualUpdate(s),end:async()=>{release();await session.endSession()}}
  }catch(err){release();throw err}
}
