import type { Pick } from '../../core/profile.ts'
import type { HeroFrame } from './perform.ts'
import { actions, mining, type State } from './actions.ts'

type Pair = [string,string]
export const labels:Record<State,Pair> = {
  idle:['พัก','Idle'],look:['มองรอบตัว','Look around'],
  walk:['เดิน','Walk'],run:['วิ่ง','Run'],turnLeft:['หันซ้าย','Turn left'],turnRight:['หันขวา','Turn right'],
  start:['ออกตัว','Start'],stop:['เบรก','Stop'],
  swingPick:['เหวี่ยงอีเต้อ','Pick swing'],strikePick:['สับลงพื้น','Pick strike'],
  swingDrill:['ยกสว่าน','Drill swing'],strikeDrill:['เจาะพื้น','Drill strike'],
  swingHammer:['เหวี่ยงค้อน','Hammer swing'],strikeHammer:['ทุบลงพื้น','Hammer strike'],
  hit:['โดนชน','Flinch'],climb:['ปีน','Climb'],fall:['ร่วง','Fall'],land:['ลงพื้น','Land'],
  carry:['แบกแร่','Heavy haul'],tired:['หอบ','Low air'],cheer:['ดีใจ','Cheer'],
  dizzy:['มึน','Dizzy'],knockout:['หมดแรง','Knockout'],dig:['ขุดแร่','Dig'],
  hop:['กระโดด','Hop'],wave:['โบกมือ','Wave'],shop:['ยื่นของให้','Offer an item']
}

export const samples:Pick[] = [0,1,2].map(form => ({
  dna:{version:2,grade:3,form,alloy:[7,5,4,0,0,0,0,0,0,0,0,0],seed:328747},reroll:0
}))

export function poseFrame(state:State,p:number):HeroFrame {
  const t=p*actions[state][0]
  const down=state.startsWith('strike')
  return {
    t,age:t,dt:0,preview:state,progress:p,
    air:state==='tired'?.127:state==='knockout'?Math.max(0,1-1.53*p):1,
    cheer:state==='cheer',hurt:state==='hit'?1-.49*p:state==='dizzy'?.36:0,
    voice:state==='shop'?.61*(1-Math.cos(6.4*t)**2):0,energy:.138,
    ping:state==='hop'?Math.sin(p*Math.PI)**2:0,walk:0,
    facing:1,lost:state==='knockout'?p:0,
    swing:mining(state)?p:0,forge:false,billet:false,aimDown:down,twoHands:down
  }
}
