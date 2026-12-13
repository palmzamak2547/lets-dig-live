import { isDNA, type DNA } from './dna.ts'
import { BOTTOM, SIDE, WIDTH } from './mine.ts'

export type Pick = { dna: DNA; reroll: number }
export type Marker = { x: number; y: number; dive: number }
export type History = { floor: number; lost: boolean; count: number; bonus: number; seconds: number; assisted: boolean }
export type Profile = {
  version: 1; seed: number; dives: number; opened: boolean; best: number; record: number
  cleared: number[]; marks: Marker[]; history: History[]; coins: number; shadows: number
  stock: number[]; flawless: number[]; tank: number; helper: number; met: boolean
  picks: Pick[]; equipped: number; nonce: number; tuned: boolean
}
export const blank = () => [0, 0, 0, 0]
export function fresh(seed: number): Profile {
  return { version: 1, seed: seed >>> 0, dives: 0, opened: false, best: 0, record: 0, cleared: [], marks: [],
    history: [], coins: 0, shadows: 0, stock: blank(), flawless: blank(), tank: 0, helper: 0, met: false,
    picks: [], equipped: -1, nonce: 0, tuned: false }
}
const uint = (n: number) => Number.isSafeInteger(n) && n >= 0
export const validCounts = (a: number[]) => Array.isArray(a) && a.length === 4 && a.every(uint)
export function validProfile(p: Profile) {
  return p && p.version === 1 && [p.seed, p.dives, p.best, p.record, p.coins, p.shadows, p.nonce].every(uint)
    && [p.tank, p.helper].every(v => v === 0 || v === 1)
    && [p.opened, p.met, p.tuned].every(v => typeof v === 'boolean')
    && validCounts(p.stock) && validCounts(p.flawless) && p.flawless.every((n, i) => n <= p.stock[i])
    && Array.isArray(p.picks) && p.picks.every(q => q && isDNA(q.dna) && uint(q.reroll))
    && Number.isInteger(p.equipped) && p.equipped >= -1 && p.equipped < p.picks.length
    && Array.isArray(p.cleared) && p.cleared.every(i => uint(i) && i >= WIDTH && i < BOTTOM * WIDTH)
    && Array.isArray(p.marks) && p.marks.every(m => m && Number.isInteger(m.x) && Math.abs(m.x) <= SIDE && uint(m.y) && m.y < BOTTOM && uint(m.dive))
    && Array.isArray(p.history) && p.history.every(h => h && uint(h.floor) && uint(h.count) && uint(h.bonus)
      && typeof h.lost === 'boolean' && typeof h.assisted === 'boolean' && uint(h.seconds))
}

export function restore(json: string | null, seed: number) {
  if (json) try {
    const p = JSON.parse(json)
    if (validProfile(p)) return p as Profile
  } catch { /* A partial write never stops boot. */ }
  return fresh(seed)
}
