// Keep the original total for saves and haul accounting. The two deeper
// regions are subsets. Anything earned before the split remains a shade core.
export type DeepCores = [number, number]
export const emptyDeep = (): DeepCores => [0, 0]
export function validDeep(v: Readonly<DeepCores>, total: number) {
  return Array.isArray(v) && v.length === 2 &&
    [v[0], v[1]].every(n => Number.isSafeInteger(n) && n >= 0) && v[0] + v[1] <= total
}
export function coreCounts(total: number, [brass, hush]: DeepCores) {
  return [total - brass - hush, brass, hush] as const
}
function recipe(coins: number, ...types: [number, number, number]) {
  return {coins, types, cores: types.reduce((a,b) => a+b)}
}
export const SKILL_COSTS = [recipe(95,1,0,0), recipe(380,1,2,0), recipe(1240,1,2,3)]

export const PING_RANKS=2
const pingCosts=SKILL_COSTS.slice(0,PING_RANKS)
export const skillCosts=(i:number)=>i===3?pingCosts:SKILL_COSTS

// Keep every outstanding recipe. Otherwise the automatic sale can strand
// a deep miner without the earlier cores needed for the final rank.
export function coreReserve(skills: number[], type: number) {
  return skills.reduce((n,rank,i) => n + skillCosts(i).slice(rank).reduce((m,r) => m+r.types[type],0), 0)
}
