import { hash, type DNA } from './dna.ts'

// One cosmetic draw per forge seed. The immutable seed also travels with
// an etched tool. Renaming, reloading and inspecting it never roll again.
export const AURAS = [
  {level:1, th:'น้อย', en:'Faint', hue:'#68fff2', odds:8},
  {level:2, th:'กลาง', en:'Bright', hue:'#d8a2ff', odds:2},
  {level:3, th:'มาก', en:'Radiant', hue:'#ffd15b', odds:.5},
] as const

export function auraOf(dna:DNA) {
  if (dna.grade < 3) return
  let ticket = hash(dna.seed ^ 0xa76c91e3) * (100 / 4294967296)
  for (const aura of AURAS) {
    if (ticket < aura.odds) return aura
    ticket -= aura.odds
  }
}
