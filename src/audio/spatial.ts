import { clamp } from '../core/dna.ts'
import { EMPTY } from '../core/mine.ts'
import { veinNotes } from './score.ts'

type Listener = { x:number, y:number, get(x:number,y:number):number }

/** Cast a short line from the listener's current cell to the glowing vein.
 * Only intervening cells absorb the reply. Corner touches are not walls. */
export function occlusion(listener:Listener,x:number,y:number) {
  const dx=x-listener.x, dy=y-listener.y
  const length=Math.max(Math.abs(dx),Math.abs(dy))
  let clear=1
  for(let k=1;k<length;k++){
    const px=Math.round(listener.x+dx*k/length)
    const py=Math.round(listener.y+dy*k/length)
    if(listener.get(px,py)!==EMPTY)clear*=.59
    if(clear<.06)break
  }
  return 1-clear
}

/** Distance takes off level and air. Buried veins keep their exact note,
 * but lose the edge of the attack first, then their bright overtones.
 * The separate one/two/three-tap bearing is deliberately never occluded. */
export function replyNotes(index:number,pan:number,distance:number,cover:number,spray:number) {
  const d=clamp(distance), wall=clamp(cover)
  const scale=(1-.61*d)*(1-index%4*.058-Math.floor(index/4)*.04)
  const gain=.79*.89*scale*(1-.27*wall)/(1+.27*spray)
  const voices=veinNotes(index,gain,pan)
  if(spray>=2 && index%4!==3)voices.length=1
  if(!d&&!wall)return voices
  const cutoff=16800*2**(-.91*d-3.03*wall)
  for(const [i,n] of voices.entries()) {
    n.shape={...n.shape,lowpass:Math.min(n.shape?.lowpass??20000,cutoff)}
    if(i===0)n.shape.attack=(n.shape.attack??0)+.026*wall
    else n.gain*=1-.59*wall
  }
  return voices
}
