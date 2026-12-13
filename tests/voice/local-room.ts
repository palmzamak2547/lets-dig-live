/** Test-only LiveKit stand-in. The real Eleven client runs in Chrome. */
export const RoomEvent=new Proxy({} as Record<string,string>,{get:(_,key)=>String(key)})
export const ConnectionState={Connected:1,Disconnected:2},DisconnectReason={CLIENT_INITIATED:0}
export const Track={Kind:{Audio:'audio'},Source:{Microphone:'microphone'}}
export const createLocalAudioTrack=()=>{throw Error('SDK requested an ungated microphone')}
export const local:{room?:Room}={}
export class Room {
  private handlers=new Map<string,(...args:unknown[])=>void>()
  state=1
  sent:{type:string;result?:string;dynamic_variables?:Record<string,string>;conversation_config_override?:{conversation?:{text_only?:boolean}}}[]=[]
  outbound!:MediaStreamTrack
  remoteParticipants=new Map([['agent',{identity:'agent_local'}]])
  localParticipant={
    publishTrack:async(t:MediaStreamTrack)=>{this.outbound=t},
    publishData:async(bytes:Uint8Array)=>{this.sent.push(JSON.parse(new TextDecoder().decode(bytes)))},
    getTrackPublication:()=>undefined,
    audioTrackPublications:new Map(),
  }
  on(event:string,handler:(...args:unknown[])=>void){this.handlers.set(event,handler);return this}
  emit(event:string,...values:unknown[]){this.handlers.get(event)?.(...values)}
  feed(data:unknown){this.emit('DataReceived',new TextEncoder().encode(JSON.stringify(data)))}
  async connect(){local.room=this;this.emit('Connected')}
  async disconnect(){this.state=2;this.emit('Disconnected',0)}
}
