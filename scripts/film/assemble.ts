import { cues,render,type Edit,type Take } from './cut.ts'

// Use the real performance clock. Give the last words of each line room to decay.
export function selectShots(delay:Partial<Record<Take,number>>={},read=cues){
  const e=read('entry'),r=read('run'),b=read('brass'),h=read('hush')
  const shots:Edit[]=[
    {source:'entry',start:e.hit1-.86,end:e.end-.46},
    {source:'run',start:r.forge-.42,end:r.vista+5.32},
    {source:'brass',start:b.fight+2.24,end:b.vista+5.48},
    {source:'hush',start:h.vista-3.55,end:h.vista+5.46,black:true},
  ]
  for(const shot of shots)shot.audioDelayMs=delay[shot.source]??0
  return shots
}

export function assemble(delay:Partial<Record<Take,number>>={}){
  render(selectShots(delay))
}
