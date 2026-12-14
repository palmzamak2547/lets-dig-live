import { mkdirSync,writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { fresh, validProfile, type Profile } from '../src/core/profile.ts'
import { BEAT, slots } from '../src/core/beat.ts'
import { hash, stats, sum } from '../src/core/dna.ts'
import { DigGame, MIN_MIX } from '../src/core/game.ts'
import { EMPTY, requiredPower } from '../src/core/mine.ts'

export type DiveLog={n:number; y:number; air:number; coins:number; cap:number; helper:number; power:number; seals:number; lost:boolean; duration:number; why:string}
export function journey(seed:number,accuracy:number,form:number,snapshot?:(g:DigGame,tag:string)=>void){
  const rand=()=> (r=hash(r+7))/4294967296
  let r=seed,birth=0,first=0,second=0,attempts=0,losses=0,exits=0,max=0
  const g=new DigGame(fresh(hash(seed)))
  const log:DiveLog[]=[]
  const advance=(dt:number)=>{
    const end=g.time+dt
    while(g.time<end-1e-6){
      g.tick(Math.min(.063,end-g.time))
      g.events.length=0
    }
  }
  const nextBeat=()=>{
    const time=Math.ceil((g.time+(rand()<accuracy?.29:.762))/BEAT)*BEAT
    advance(time-g.time+(rand()<accuracy?(rand()-.5)*.139:.21))
  }
  function surface(){
    advance(g.p.opened?3.73:2.24)
    g.shop()
    advance(g.p.opened?4.17:2.48)
    g.sell()
    advance(g.p.opened?3.14:2.28)
    if(g.nextTank&&g.p.coins>=g.nextTank){g.upgrade('tank');advance(2.32)}
    for(let k=0;k<2;k++){
      const price=g.nextLink
      if(price&&g.p.stock[price[0]]>=price[1]){g.upgrade('helper');advance(2.4)}
    }
    const stock=g.p.stock,idx=stock.findLastIndex(n=>n>0)
    if(sum(stock)>=MIN_MIX && (!g.pick || g.hard || idx>=4 && g.y>=36)){
      g.forge()
      g.selectForm(!g.pick?0:form)
      if(idx>=4 && g.pick){
        for(let k=0;k<g.mix.length;k++)while(g.mix[k])g.adjust(k,-1)
        for(let k=stock.length-1;k>=0 && g.mixTotal<MIN_MIX;k--){
          while(g.mixTotal<MIN_MIX && g.mix[k]<stock[k])g.adjust(k,1)
        }
      }
      const improvement=stats(g.dna(3)).power-g.tool.power
      if(!g.pick || improvement>(g.hard?.08:.697)){
        advance(4.3+rand()*2.67)
        g.startFire()
        for(const b of slots(g.heat)){
          advance(g.heat.start+b*BEAT+(rand()<accuracy?.177:.58)*(rand()-.5)-g.time)
          g.hammer()
        }
        advance(4.13)
        if(!birth)birth=g.firstForgeAt
        advance(5.4)
      }else advance(1.22)
    }
    g.back()
    advance(g.p.opened?2.84:1.63)
  }
  for(let i=0;i<4;i++){g.coldStrike();advance(BEAT)}
  advance(2.1)
  const start=g.time
  while(g.p.seals<3 && attempts++<64){
    const from=g.time
    snapshot?.(g,'start')
    g.dive()
    advance(attempts===1?5.15:1.74)
    g.ping()
    advance(1.81)
    let farmed=false
    let inputs=0,why='seal'
    while(g.phase==='mine' && inputs++<500){
      if(!!g.mob&&!g.cooldown&&g.mob.stun<=g.time&&rand()<.87)g.ping()
      const threshold=g.atBoss?2.91:4.9+g.floor*.123
      const low=g.air-g.reserve<threshold
      if(low || g.hard || !g.pick&&g.y>=6&&sum(g.bag)>=MIN_MIX){
        why=low?'air':g.hard?'power '+requiredPower(g.y+1):'starter'
        if(low && rand()<.041)advance(g.reserve+2)
        g.climb()
        break
      }
      if(g.get(g.x,g.y+1)===EMPTY){
        advance(.072)
        continue
      }
      if(!g.bend && !farmed && g.y>46 && g.y<212 && g.nextTank && g.air-g.reserve>32 && rand()<.237){
        // Inspect both walls, chip the more valuable side vein and realign
        // with the shaft. At most one branch excursion on any given dive.
        const x=g.x
        const dx=g.get(x+1,g.y)>g.get(x-1,g.y)?1:-1
        if(g.get(x+dx,g.y)>=0 && g.get(x+dx,g.y+1)!==EMPTY){
          farmed=true
          if(!g.cooldown)g.ping()
          advance(1.32)
          for(let j=0;j<3 && g.x===x && !g.hard;j++){nextBeat();g.dig(dx,0)}
          if(g.x!==x){advance(.39);g.dig(-dx,0);advance(.35)}
          continue
        }
      }
      if(!g.atBoss&&rand()<.109){g.ping();advance(1.31+rand())}
      nextBeat()
      const dx=g.bend
      g.dig(dx,dx?0:1)
    }
    if(inputs>500)throw Error('Unbounded dive')
    if(g.phase==='vista'){
      if(!first)first=g.time-start
      if(g.p.seals===2)second=g.time-start
      advance(7.3)
    }
    const air=g.air-g.reserve
    if(g.inPit)advance(4.43)
    if(!validProfile(g.p))throw Error('Bad profile '+seed)
    const lost=g.p.history[0].lost
    if(lost)losses++
    exits++
    max=Math.max(max,g.y)
    if(g.p.seals<3)surface()
    log.push({n:attempts,y:g.y,air:Math.round(air),coins:g.p.coins,cap:g.cap,helper:g.p.helper,
      power:+g.tool.power.toFixed(2),seals:g.p.seals,lost,duration:Math.round(g.time-from),why})
  }
  snapshot?.(g,'end')
  return {seed,accuracy,form,success:g.p.seals===3,elapsed:g.time-start,first,second,
    birth:birth-start,dives:exits,losses,max,coins:g.p.coins,helper:g.p.helper,tank:g.p.tank,log}
}
export function checkpoints(seed:number,accuracy:number,form:number){
  const out:Profile[]=[]
  const result=journey(seed,accuracy,form,(g)=>{out.push(structuredClone(g.p))})
  return {result,out}
}
export function paths(n:number){
  const start=Date.now()
  const data=Array.from({length:n},(_,i)=>{
    const trial=journey(i+1,[.51,.69,.86][Math.floor(i/3)%3],i%3)
    const fail=trial.success?[]:trial.log.slice(-2)
    return {...trial,log:fail}
  })
  const pct=(k:'elapsed'|'dives'|'birth'|'first'|'second'|'losses'|'coins')=>{
    const nums=data.map(d=>d[k]).sort((a,b)=>a-b)
    return [.05,.5,.95,1].map(q=>+nums[Math.floor((n-1)*q)].toFixed(2))
  }
  const fail=data.filter(d=>!d.success)
  const summary={players:n,dives:sum(data.map(d=>d.dives)),collapses:sum(data.map(d=>d.losses)),
    complete:n-fail.length,fullyUpgraded:data.filter(d=>d.helper===4&&d.tank===4).length,
    percentiles:'5th, median, 95th, max',birth:pct('birth'),first:pct('first'),second:pct('second'),
    descent:pct('elapsed'),perPlayer:pct('dives'),left:pct('coins'),fail:fail.slice(0,2).map(d=>[d.seed,d.max,d.coins,d.helper,d.tank,d.log[1].why]),wall:(Date.now()-start)/1000}
  mkdirSync('work',{recursive:true})
  writeFileSync('work/descent-'+n+'.json',JSON.stringify({summary,data}))
  console.log(summary)
  return summary
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv[2]==='--show'){
    const j=journey(Number(process.argv[3]||1),Number(process.argv[4]||.68),Number(process.argv[5]||0))
    console.table(j.log.slice(0,26))
    console.log(j.elapsed,j.success)
  }else{
    const s=paths(Number(process.argv[2]||300))
    if(s.complete!==s.players)process.exitCode=1
  }
}
