import { cues,render } from './cut.ts'

// Use the real performance clock. Give the last words of each line room to decay.
export function assemble(){
  const e=cues('entry'),r=cues('run'),b=cues('brass'),h=cues('hush')
  render([
    {source:'entry',start:e.hit1-.86,end:e.end-.46},
    {source:'run',start:r.forge+.05,end:r.vista+5.32},
    {source:'brass',start:b.fight+1.21,end:b.vista+5.18},
    {source:'hush',start:h.vista-3.55,end:h.vista+5.46,black:true},
  ])
}
