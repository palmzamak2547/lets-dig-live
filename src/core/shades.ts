import { BEAT } from './beat.ts'
import { BRASS_END, CHIME_END } from './mine.ts'

export const SHADES = [
  { en:'Wisp', th:'เงาจิ๋ว', hp:3, speed:1, air:6.7, loot:1, radius:1.12, freeze:2.7, size:1 },
  { en:'Hollow moth', th:'ผีเสื้อกลวง', hp:5, speed:1.11, air:7.5, loot:1, radius:1.23, freeze:2.42, size:1.05 },
  { en:'Furnace ray', th:'กระเบนเตาไฟ', hp:4, speed:1.02, air:8.5, loot:2, radius:1.36, freeze:2.25, size:1.13 },
  { en:'Bell shell', th:'หอยระฆัง', hp:5, speed:.79, air:10, loot:2, radius:1.5, freeze:2.41, size:1.25 },
  { en:'Veilfin', th:'ครีบหมอก', hp:6, speed:.91, air:10.3, loot:3, radius:1.61, freeze:2.01, size:1.34 },
  { en:'Silent choir', th:'ประสานเงา', hp:7, speed:.94, air:12, loot:4, radius:1.73, freeze:2.24, size:1.41 },
] as const

export type ShadeId = 0|1|2|3|4|5
export type Monster = { kind:ShadeId; x:number; y:number; hp:number; stun:number; born:number; touch:number }

export function species(row:number):ShadeId {
  if(row<CHIME_END)return row<16?0:1
  if(row<BRASS_END)return row<75||row>=99&&row<111?2:3
  return row<153||row>=179&&row<193?4:5
}

export function shadowed(m:Monster|null,x:number,y:number){
  return m!==null && Math.hypot(m.x-x,m.y-y)<SHADES[m.kind].radius
}
export const lockedOn=(m:Monster,x:number,y:number,t:number)=>
  Math.hypot(m.x-x,m.y-y)<(m.stun>t?3.96:1.62+(SHADES[m.kind].size-1)*.77)

/** Normalized through a two-beat breath, used by silhouettes and movement.
 * The bright edge swells while a ray or choir draws in, then they dart. */
export function breath(m:Monster,time:number){
  return (time-m.born)/(2*BEAT)%1
}
export function pursue(m:Monster,x:number,y:number,time:number,dt:number,floor:number) {
  const dx=x-m.x,dy=y-m.y,dist=Math.hypot(dx,dy)
  if(dist<.001)return 0
  const kind=m.kind,definition=SHADES[kind]
  const age=time-m.born,b=breath(m,time)
  const base=(1.16+.085*floor)*definition.speed*dt
  const closing=kind===1 ? (b<.56?.68:2.34) :
    kind===2 ? (b<.57?.28:1.87) :
    kind===5 ? (b<.63?.21:2.13) : kind===4?.91:1
  const slant=kind===1?Math.sin(age*6.13)*1.15:
    kind===4?Math.cos(age*4.73)*1.36:kind===5?.61*Math.sin(age*5.236):0
  const forward=Math.min(1,base*closing/dist)
  const side=Math.min(.32,base*slant/dist)*Math.min(1,dist*.92)
  m.x+=dx*forward+dy*side
  m.y+=dy*forward-dx*side
  return dist
}
