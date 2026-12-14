import { isDNA, ORES, type DNA } from './dna.ts'
import { PING_RANKS, emptyDeep, validDeep, type DeepCores } from './cores.ts'
import { practice, validSupply, type LightSupply } from './supply.ts'
import { BOTTOM, MAX_LEVEL, SIDE, WIDTH } from './mine.ts'

export type Pick = { dna: DNA; reroll: number }
export type Marker = { x: number; y: number; dive: number }
export type History = { floor: number; lost: boolean; count: number; bonus: number; seconds: number; assisted: boolean }
export type Profile = {
  version: 1; seed: number; dives: number; opened: boolean; seals:number; best: number; record: number
  light:LightSupply; geodes:number[]; cleared: number[]; marks: Marker[]; history: History[]; coins: number; shadows: number
  stock: number[]; flawless: number[]; tank: number; helper: number; met: boolean
  skills: [number,number,number]
  pingRank: number
  deepCores: DeepCores
  picks: Pick[]; equipped: number; nonce: number; tuned: boolean
}
export const blank = () => ORES.map(()=>0 as number)
export const counts=(first:number[])=>ORES.map((_,i)=>first[i]??0)
export function fresh(seed: number): Profile {
  return { version: 1, seed: seed >>> 0, dives: 0, opened: false, seals:0, best: 0, record: 0, light:practice(), geodes:[], cleared: [], marks: [],
    history: [], coins: 0, shadows: 0, stock: blank(), flawless: blank(), tank: 0, helper: 0, met: false,
    skills:[0,0,0], pingRank:0, deepCores:emptyDeep(), picks: [], equipped: -1, nonce: 0, tuned: false }
}
const uint = (n: number) => Number.isSafeInteger(n) && n >= 0
export const validCounts = (a: number[]) => Array.isArray(a) && a.length === ORES.length && a.every(uint)
export function validProfile(p: Profile) {
  return p && p.version === 1 && [p.seed, p.dives, p.best, p.record, p.coins, p.shadows, p.nonce].every(uint)
    && validDeep(p.deepCores,p.shadows)
    && [p.tank, p.helper].every(v => uint(v) && v<=MAX_LEVEL)
    && uint(p.pingRank) && p.pingRank<=PING_RANKS
    && Array.isArray(p.skills) && p.skills.length===3 && p.skills.every(n=>uint(n)&&n<=3)
    && uint(p.seals) && p.seals<=3 && p.opened===(p.seals>0)
    && [p.opened, p.met, p.tuned].every(v => typeof v === 'boolean')
    && validCounts(p.stock) && validCounts(p.flawless) && p.flawless.every((n, i) => n <= p.stock[i])
    && Array.isArray(p.picks) && p.picks.every(q => q && isDNA(q.dna) && uint(q.reroll))
    && Number.isInteger(p.equipped) && p.equipped >= -1 && p.equipped < p.picks.length
    && Array.isArray(p.cleared) && p.cleared.every(i => uint(i) && i >= WIDTH && i < BOTTOM * WIDTH)
    && validSupply(p.light)
    && Array.isArray(p.geodes) && new Set(p.geodes).size===p.geodes.length && p.geodes.every(i=>uint(i)&&p.cleared.includes(i))
    && Array.isArray(p.marks) && p.marks.every(m => m && Number.isInteger(m.x) && Math.abs(m.x) <= SIDE && uint(m.y) && m.y < BOTTOM && uint(m.dive))
    && Array.isArray(p.history) && p.history.every(h => h && uint(h.floor) && uint(h.count) && uint(h.bonus)
      && typeof h.lost === 'boolean' && typeof h.assisted === 'boolean' && uint(h.seconds))
}

export function restore(json: string | null, seed: number) {
  if (json) try {
    const p = JSON.parse(json)
    // Keep original local guest, shaft and v1 picks when extending the mine.
    if(p?.version===1 && p.seals===undefined && Array.isArray(p.stock) && p.stock.length===4
        && Array.isArray(p.flawless) && p.flawless.length===4){
      p.seals=Number(p.opened)
      p.stock=counts(p.stock);p.flawless=counts(p.flawless)
    }
    if(p?.version===1 && p.geodes===undefined)p.geodes=[]
    if(p?.version===1 && p.light===undefined)p.light=practice()
    if(p?.version===1 && p.pingRank===undefined)p.pingRank=0
    if(p?.version===1 && p.skills===undefined)p.skills=[0,0,0]
    if(p?.version===1 && p.deepCores===undefined)p.deepCores=emptyDeep()
    if (validProfile(p)) return p as Profile
  } catch { /* A partial write never stops boot. */ }
  return fresh(seed)
}
