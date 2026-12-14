/**
 * Retain the recorded contact and tune its ringing body independently.
 * The loudest mode can be several octaves above the requested fundamental.
 * Fold a short run of measured cycles from that recording into a single
 * repeatable sample, then play it at the mineral's note and upper partials.
 * No external instrument or synthesized replacement is added.
 */
import { AudioIssue } from '../../server/audio/files.ts'

// onset in ms, body decay in seconds, upper mode, its level, contact level
const voicing = [
  [3,.48,4.01,.23,.30], [3,.38,3.02,.29,.32], [27,.82,2.002,.12,.15], [38,.74,1.998,.29,.18],
  [4,.53,2.995,.36,.27], [2,.35,2.02,.28,.33], [14,.64,2,.21,.22], [6,.58,3.005,.32,.26],
  [2,.29,3.99,.14,.22], [5,.34,2.006,.23,.29], [43,.8,2.004,.16,.24], [24,.94,3.005,.24,.19]
]

export function mineral(input:Float32Array,rate:number,hz:number,seconds:number,index:number,peak:number) {
  const [attack,decay,partial,bright,contact] = voicing[index]
  const n = input.length/2
  const cycle = rate/Math.max(60,Math.min(peak,10500))
  const wave = new Float32Array(128)
  const count = Math.max(3,Math.min(24,Math.floor(n/cycle)-2))
  const end = Math.min(n-(count+1)*cycle,.51*rate)
  let loudest = 0
  const mono = (i:number) => {
    const j = Math.floor(i)*2, f = i-j/2
    return .5*((1-f)*(input[j]+input[j+1])+f*(input[j+2]+input[j+3]))
  }
  // Coherent cycles reinforce the resonant mode. Test several windows so
  // hammer noise or the breath before a flute note cannot set the pitch.
  for(let offset=0;offset<end;offset+=Math.round(rate*.013)) {
    const take = new Float32Array(wave.length)
    for(let i=0;i<count;i++)for(let k=0;k<take.length;k++)
      take[k]+=mono(offset+cycle*(i+k/take.length))
    const mean=take.reduce((a,b)=>a+b)/take.length
    let energy=0
    for(let k=0;k<take.length;k++){
      take[k]-=mean
      energy+=take[k]*take[k]
    }
    if(energy>loudest){wave.set(take);loudest=energy}
  }
  if(loudest<1e-9)throw new AudioIssue('tone-out-of-range')
  // Smooth the join and reject high harmonics before transposition.
  for(let step=0;step<4;step++){
    const src=wave.slice()
    for(let i=0;i<wave.length;i++){
      let sum=0
      for(let j=-7;j<=7;j++)sum+=src[(i+j+wave.length)%wave.length]
      wave[i]=sum/15
    }
  }
  const max=wave.reduce((v,x)=>Math.max(v,Math.abs(x)),0)
  const originalPeak=input.reduce((v,x)=>Math.max(v,Math.abs(x)),0)
  if(max<1e-6||originalPeak<1e-5)throw new AudioIssue('silence')
  const read = (time:number) => {
    const position=(time%1)*wave.length, a=Math.floor(position), t=position-a
    return (wave[a]*(1-t)+wave[(a+1)%wave.length]*t)/max
  }
  const length=Math.round(seconds*rate)
  // Keep the entire natural shimmer as a separate layer: bring the
  // recording's main mode close to a musical partial, without removing
  // its fine vibrations or the settling movement of the metal.
  const harmonic=Math.max(1,Math.min(8,Math.round(peak/hz)))
  const speed=Math.max(.34,Math.min(1.75,hz*harmonic/peak))
  const out=new Float32Array(length*2)
  for(let i=0;i<length;i++){
    const t=i/rate
    const root=read(hz*t)
    const glint=read(hz*t*partial)
    const swell=(1-Math.exp(-1000*t/attack))*Math.exp(-t/decay)*Math.min(1,(length-i)/(.09*rate))
    const ring=.52*swell*(root+bright*glint*Math.exp(-4*t))
    const action=contact*Math.exp(-t/.06)*Math.min(1,(n-i)/(.012*rate))
    const j=i*speed, k=Math.floor(j), f=j-k
    const body=contact*1.8*Math.min(1,t/.005,(n-j)/(.033*rate),(length-i)/(.09*rate))*Math.exp(-t/(decay*1.32))
    for(let ch=0;ch<2;ch++){
      const shimmer=k+1<n ? input[2*k+ch]*(1-f)+input[2*k+2+ch]*f : 0
      out[i*2+ch]=ring+((i<n?action*input[i*2+ch]:0)+body*shimmer)/originalPeak
    }
  }
  return out
}
