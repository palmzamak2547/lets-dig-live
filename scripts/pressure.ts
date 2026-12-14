// Wall-clock endurance for pure game rules. No browser, disk saves, signer or network.
import { performance } from 'node:perf_hooks'
import { setTimeout as pause } from 'node:timers/promises'
import { DigGame, MAX_MIX, type Phase } from '../src/core/game.ts'
import { BOTTOM, SIDE } from '../src/core/mine.ts'
import { fresh, validCounts, validProfile } from '../src/core/profile.ts'
const seconds=Number(process.argv[2]??1800)
if(!(seconds>0 && seconds<=7200))throw Error('Choose 1 to 7200 seconds')
const begin=performance.now()
const totals={steps:0,actions:0,pauses:0,pairs:0,games:0,banks:0,tools:0,failures:0}
const seen:Partial<Record<Phase,number>>={}
const errors=new Map<string,number>()
function session(seed:number){
  let state=seed
  function roll(n:number){state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state*n/4294967296)}
  const game=new DigGame(fresh(seed),seed%7===0)
  const p=game.p
  if(seed%3===0){p.met=true;p.stock.fill(7);p.coins=440;p.flawless[0]=2}
  let banked=0,forged=0
  const timers:Partial<Record<Phase,number>>={collapse:2.1,return:1.39,quench:2.21,fire:16,vista:7.2,mine:320}
  function action(){
    totals.actions++
    const n=roll(100)
    if(n<2){game.back();return}
    if(n===2){game.dive();game.ping();return}
    if(n===3){game.shop();game.sell();return}
    switch(game.phase){
      case 'cold':game.coldStrike();break
      case 'camp':
        if(n<15)game.shop()
        else if(n<32)game.forge()
        else if(n<39)game.hall()
        else if(n<41)game.geodes()
        else game.dive()
        break
      case 'mine':
        if(n<8)game.ping()
        else if(n<10 || game.low&&n<19)game.climb()
        else if(n<38)game.dig(n%2?-1:1,0)
        else if(n<43)game.dig(0,-1)
        else game.dig(0,1)
        break
      case 'geode':
        if(n<20)game.shakeStone()
        else if(n<63)game.guessNote(roll(12))
        else if(n<80)game.crack()
        else game.back()
        break
      case 'shop':
        if(n<42)game.sell(roll(14)-1)
        else if(n<55)game.sell()
        else if(n<72)game.upgrade(n%2?'tank':'helper')
        else if(n<85)game.forge()
        else game.back()
        break
      case 'forge':
        if(n<24)game.adjust(roll(15)-1,n%2?1:-1)
        else if(n<38)game.selectForm(roll(5)-1)
        else if(n<50)game.rerollTool()
        else if(n<79)game.startFire(n%2===0)
        else game.back()
        break
      case 'fire':game.hammer();break
      case 'birth':
        if(n<30)game.rename()
        else if(n<52)game.showPick(n%2?1:-1)
        else if(n<83)game.dive()
        else game.back()
        break
      case 'hall':game.back();break
      case 'vista':if(n<10)game.climb();break
      case 'quench':case 'return':case 'collapse':game.back();break
    }
  }
  let step=0
  try {
    for(;step<640;step++){
      totals.steps++
      const dt=[0,.006,.016,.032,.082,.12,.25,.25,.25,.25][roll(10)]
      if(roll(16)===0){
        const t=game.time
        game.paused=true;game.tick(dt);game.paused=false;totals.pauses++
        if(t!==game.time)throw Error('Pause advanced clock')
      }
      game.tick(dt)
      action()
      if(roll(4)===0){action();totals.pairs++}
      seen[game.phase]=(seen[game.phase]??0)+1
      for(const e of game.events){
        if(e.type==='bank'){banked++;totals.banks++}
        if(e.type==='quench'){forged++;totals.tools++}
      }
      game.events.length=0
      if(p.dives!==banked||p.picks.length!==forged)throw Error('Duplicate or missing reward')
      if(!validCounts(game.bag)||!validCounts(game.gems)||!validCounts(game.mix)||game.mixTotal>MAX_MIX)throw Error('Bad inventory')
      if(!validProfile(p))throw Error('Invalid durable profile')
      if(!(game.air>=0 && game.air<=game.cap && Math.abs(game.x)<=SIDE && game.y>=0 && game.y<BOTTOM && Number.isFinite(game.time)))throw Error('Invalid air, coordinate or time')
      if(game.age>(timers[game.phase]??Infinity))throw Error('Stuck '+game.phase)
    }
  }catch(e){
    totals.failures++
    const key=String(e)
    errors.set(key,1+(errors.get(key)??0))
    if(errors.get(key)===1)console.log(JSON.stringify({key,seed,step,phase:game.phase,age:game.age}))
  }
}
let checkpoint=0
while(performance.now()-begin<seconds*1000){
  const t=performance.now()
  do{session(++totals.games)}while(performance.now()-t<19)
  if(t>=checkpoint){
    console.log(JSON.stringify({seconds:(t-begin)/1000,...totals,heap:process.memoryUsage().heapUsed}))
    checkpoint=t+60_000
  }
  await pause(65) // Keep a single CPU core free most of the time.
}
console.log(JSON.stringify({elapsed:(performance.now()-begin)/1000,...totals,seen,errors:Object.fromEntries(errors)}))
if(totals.failures)process.exitCode=1
