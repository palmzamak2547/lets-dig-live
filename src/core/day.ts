import { hash } from './dna.ts'
import { fresh, restore } from './profile.ts'

export const utcDay=(ms=Date.now())=>new Date(ms).toISOString().slice(0,10)
export function dailySeed(day:string){
  const at=Date.parse(day+'T00:00:00Z')
  if(!Number.isFinite(at)||utcDay(at)!==day)throw new RangeError('Invalid mine date')
  // One map per UTC day, stable across languages and time zones.
  return hash((at/86_400_000)^0x1e75d19)
}
export const profileSlot=(stage:boolean,day:string)=>stage?'letsdig.stage.v1':
  day?'letsdig.daily.'+day+'.v1':'letsdig.story.v1'

export function profileFor(raw:string|null,day:string,random:number){
  if(!day)return restore(raw,random)
  const seed=dailySeed(day)
  const saved=restore(raw,seed^1)
  if(saved.seed===seed)return saved
  const profile=fresh(seed)
  // Everyone finds the same minerals. The first tool still has a personal
  // roll, so two visitors following the same route can both etch a pick.
  profile.nonce=random>>>0
  return profile
}
