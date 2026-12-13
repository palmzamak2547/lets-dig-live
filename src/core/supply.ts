import type { Profile } from './profile.ts'

export const LAST_LIGHT=11, QUARTZ=10
export type LandingClaim = {
  hall:string, guest:string, id:string, x:number, y:number, floor:number, lost:boolean,
  rare:number, flawless:number,
}
type Stash={hall:string,ore:number,flawless:number}
export type LightSupply={
  hall:string, pending:LandingClaim[], stashes:Stash[],
  last?:{asked:number,granted:number}
}

export function practice():LightSupply {return {hall:'',pending:[],stashes:[]}}
const address=(s:string)=>typeof s==='string'&&/^0x[\da-f]{40}$/.test(s)&&!/^0x0+$/.test(s)
const count=(n:number,cap=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=cap
export function validSupply(s:LightSupply){
  return s && (s.hall===''||address(s.hall))
    && Array.isArray(s.pending) && s.pending.every(p=>p && address(p.hall)&&address(p.guest)
      && typeof p.id==='string' && /^[a-f0-9]{32}$/.test(p.id) && !/^0+$/.test(p.id) && typeof p.lost==='boolean'
      && Number.isInteger(p.x) && Math.abs(p.x)<=5 && count(p.y,215) && count(p.floor,36)
      && p.floor>=32 && p.y<6*p.floor && count(p.rare,65535) && p.rare>0 && count(p.flawless,p.rare))
    && new Set(s.pending.map(r=>r.id)).size===s.pending.length
    && Array.isArray(s.stashes) && s.stashes.every(e=>e && (e.hall===''||address(e.hall)) &&
      e.hall!==s.hall && count(e.ore)&&count(e.flawless,e.ore))
    && new Set(s.stashes.map(e=>e.hall)).size===s.stashes.length
    && (s.last===undefined || (s.last&&count(s.last.asked,65535)&&count(s.last.granted,s.last.asked)))
}

/** The unconfigured game uses its own local ore. Once connected we never
 * switch back to that balance just because the RPC is temporarily offline. */
export function bindHall(p:Profile,contract?:string){
  const hall=contract?.toLowerCase(),s=p.light
  if(!hall||!address(hall)||s.hall===hall)return false
  const ore=p.stock[LAST_LIGHT],flawless=p.flawless[LAST_LIGHT]
  if(ore)s.stashes.push({hall:s.hall,ore,flawless})
  const index=s.stashes.findIndex(h=>h.hall===hall)
  const saved=index>=0?s.stashes.splice(index,1)[0]:undefined
  p.stock[LAST_LIGHT]=saved?.ore??0
  p.flawless[LAST_LIGHT]=saved?.flawless??0
  s.hall=hall
  delete s.last
  return true
}

export function holdLight(p:Profile,claim:LandingClaim){
  if(!claim.rare || !p.light.hall || p.light.hall!==claim.hall ||
    p.light.pending.some(h=>h.id===claim.id) || !validSupply({...p.light,pending:[claim]}))return false
  if(p.stock[LAST_LIGHT]<claim.rare || p.flawless[LAST_LIGHT]<claim.flawless)return false
  p.stock[LAST_LIGHT]-=claim.rare
  p.flawless[LAST_LIGHT]-=claim.flawless
  p.light.pending.push(claim)
  return true
}

/** One saved operation covers removing the hold and paying the result.
 * A sold-out day still banks the same number of minerals as Sleep Quartz. */
export function deliver(p:Profile,id:string,grant:number,guest:string){
  const s=p.light,i=s.pending.findIndex(e=>e.id===id && e.hall===s.hall && e.guest===guest.toLowerCase())
  if(i<0 || !count(grant,s.pending[i].rare))return false
  const [claim]=s.pending.splice(i,1)
  const fine=Math.min(claim.flawless,grant)
  p.stock[LAST_LIGHT]+=grant
  p.flawless[LAST_LIGHT]+=fine
  p.stock[QUARTZ]+=claim.rare-grant
  p.flawless[QUARTZ]+=claim.flawless-fine
  s.last={asked:claim.rare,granted:grant}
  return true
}
