import { requestLimit } from '../network.ts'
import { asset,publicBuild } from '../assets.ts'
type Source={url:string,duration:number,loop:boolean,loopFrames?:number}
type Alternate={version:number,guard:number,gain:number,files:Record<string,string>}
type Audio={buffer:AudioBuffer}
const sampleRate=48_000
const block=1024
const loopGuard=2048
const gain=.6875
const ext=(url:string)=>url.slice(url.lastIndexOf('.')+1)

/** AAC in an MP4 edit list can be decoded with just end padding, or with
 * the leading encoder frame as well. The loops have real wraparound audio
 * on both sides, so keep exactly the centre 16 or 32 beats. */
export function trimAAC(ctx:BaseAudioContext,buffer:AudioBuffer,source:Source,level=1) {
  const ratio=buffer.sampleRate/sampleRate
  const guard=source.loop?Math.round(loopGuard*ratio):0
  const frames=source.loop?Math.round(source.loopFrames!*ratio):Math.round(source.duration*buffer.sampleRate)
  const unit=Math.round(block*ratio)
  const extra=buffer.length-frames-2*guard
  if(!Number.isSafeInteger(frames)||frames<=0||extra<0||extra>2*unit)throw Error('Unexpected AAC duration')
  const from=guard+(extra>=unit?unit:0)
  const trimmed=guard||extra?ctx.createBuffer(buffer.numberOfChannels,frames,buffer.sampleRate):buffer
  for(let i=0;i<buffer.numberOfChannels;i++){
    const data=trimmed.getChannelData(i)
    if(trimmed!==buffer)data.set(buffer.getChannelData(i).subarray(from,from+frames))
    if(level!==1){
      // Restore the headroom reserved during encoding. Round only the rare
      // overshoot at the top of a transient, well before the shared limiter.
      for(let n=0;n<data.length;n++){
        const v=data[n]/level, peak=Math.abs(v)
        data[n]=peak<=.85?v:Math.sign(v)*(.85+.135*Math.tanh((peak-.85)/.135))
      }
    }
  }
  return trimmed
}

function capability() {
  if(typeof document==='undefined')return
  const audio=document.createElement('audio')
  if(!audio.canPlayType)return
  return (format:string)=>audio.canPlayType(format)
}

/** The primary bank always works on its own. The optional AAC index is
 * fetched once, and only by clients which need another decoder. */
export class Codecs {
  private preferAAC=new Set<string>()
  private index?:Promise<Record<string,string>|undefined>

  constructor(probe=capability()){
    if(!probe || !probe('audio/mp4; codecs="mp4a.40.2"'))return
    if(!probe('audio/ogg; codecs="vorbis"'))this.preferAAC.add('ogg')
    if(!probe('audio/flac'))this.preferAAC.add('flac')
  }

  private async alternatives(){
    try {
      const res=await fetch(asset('/audio/aac.json'),{cache:publicBuild?'default':'no-cache',redirect:'error',signal:requestLimit(3500)})
      if(!res.ok)return
      const data=await res.json() as Alternate
      if(data.version===1 && data.guard===loopGuard && data.gain===gain && typeof data.files==='object')return data.files
    } catch { /* Local development and primary-only distributions omit this file. */ }
  }

  async read<T extends Audio>(source:Source,ctx:BaseAudioContext,decode:(url:string)=>Promise<T|undefined>) {
    const codec=ext(source.url)
    const first=this.preferAAC.has(codec)
    const alternate=async()=>{
      const entries=await (this.index??=this.alternatives())
      const url=entries?.[source.url]
      if(typeof url!=='string'||!/^\/audio\/[a-zA-Z0-9.]+\.[a-f0-9]{16}\.m4a$/.test(url))return
      try {
        const result=await decode(url)
        if(result)result.buffer=trimAAC(ctx,result.buffer,source,source.loop?1:gain)
        return result
      } catch { /* If a capability hint was wrong, still try the primary file. */ }
    }
    if(first) {
      const clip=await alternate()
      if(clip)return clip
    }
    try {
      const clip=await decode(source.url)
      if(clip)return clip
    } catch(error) {
      if(error instanceof DOMException && (error.name==='EncodingError'||error.name==='NotSupportedError')){
        this.preferAAC.add(codec)
      }
    }
    if(!first)return alternate()
  }
}
