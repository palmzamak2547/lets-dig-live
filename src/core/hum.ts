import { forgeBeat, PUMPS, type ForgeScore } from './beat.ts'

/** Detect one sustained voice. Average down to roughly 12 kHz, remove DC,
 * then find the first strong maximum of the normalised square difference
 * function. Later maxima also line up at every multiple of the period.
 * Keep the detector on-device with reusable buffers, no input history. */
export class PitchMeter {
  private signal = new Float32Array(2048)
  private correlation = new Float32Array(280)

  read(samples:Float32Array, rate:number) {
    if (!Number.isFinite(rate) || rate<8_000) return 0
    const step = Math.max(1,Math.round(rate/12_000))
    const hz = rate/step
    const n = Math.min(this.signal.length,Math.floor(samples.length/step))
    const lo = Math.floor(hz/660)
    const hi = Math.min(this.correlation.length-2,Math.ceil(hz/65))
    if (n<hi*2) return 0
    const s=this.signal, c=this.correlation
    let dc=0, power=0
    for (let i=0;i<n;i++) {
      let sum=0
      for (let j=0;j<step;j++) sum+=samples[i*step+j]
      s[i]=sum/step
      dc+=s[i]
    }
    dc/=n
    for (let i=0;i<n;i++) {
      s[i]-=dc
      power+=s[i]*s[i]
    }
    if (!(power/n>.009**2)) return 0
    let best=0
    for(let lag=lo-1;lag<=hi+1;lag++) {
      let same=0, total=0
      for(let i=lag;i<n;i++){
        const a=s[i], b=s[i-lag]
        same+=a*b
        total+=a*a+b*b
      }
      c[lag]=2*same/total
      if(lag>=lo&&lag<=hi&&c[lag]>best)best=c[lag]
    }
    const threshold=Math.max(.84,best*.92)
    for(let t=lo;t<=hi;t++){
      if(c[t]<threshold||c[t]<=c[t-1]||c[t]<c[t+1])continue
      const offset=.5*(c[t-1]-c[t+1])/(c[t-1]-2*c[t]+c[t+1])
      const f=hz/(t+offset)
      return f>=65&&f<=660?f:0
    }
    return 0
  }
}

export function pitchError(frequency:number,target:number) {
  const octaves=Math.log2(frequency/target)
  return (octaves-Math.round(octaves))*1200
}

export const IN_TUNE = 43
/** A sustained note works one bellows stroke per beat. Never cover the
 * three hammer replies or replace a result earned with another input. */
export function canPump(heat:ForgeScore,time:number,latency:number,held:number){
  if(held<.10)return false
  const t=time-latency-heat.start
  const beat=forgeBeat(heat),i=Math.round(t/beat)
  return i>=0 && i<PUMPS.length && heat.results[i]<0 && Math.abs(t-i*beat)<.06
}
