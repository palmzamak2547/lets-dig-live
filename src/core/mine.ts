import { hash } from './dna.ts'

export const WIDTH = 17
export const SIDE = (WIDTH - 1) / 2
export const ROWS = 6
export const FLOORS = 6
export const BOTTOM = FLOORS * ROWS
export const BOSS_HITS = 6
export const ROCK = -1
export const EMPTY = -2
export const SEAL = -3
export const EDGE = -4
export const floorAt = (row: number) => Math.min(FLOORS, Math.floor(Math.max(row, 0) / ROWS) + 1)
export const at = (x: number, y: number) => y * WIDTH + x + SIDE
export const capacity = (level: number) => level ? 80 : 52
export const tankRate = (level: number) => level ? .85 : 1
export const climbCost = (row: number, tank: number) => Math.ceil((2 + Math.max(0, row) * .55) * tankRate(tank))
export const drainRate = (row: number, tank: number) => (.88 + floorAt(row) * .12) * tankRate(tank)
export const hardness = (row: number) => row <= ROWS ? 1 : row <= 10 ? 1.48 : 1.65 + row * .043
export const pingReach = (helper: number) => helper ? 10 : 6
export function tile(seed: number, x: number, y: number, dives: number) {
  if (Math.abs(x) > SIDE || y < 0 || y > BOTTOM) return EDGE
  if (!y) return EMPTY
  if (y === BOTTOM) return SEAL
  if (y === BOTTOM - 1) return EMPTY
  const f = floorAt(y)
  // This seam guarantees a first tool, a second sound and an escape from a poor haul.
  if (x === 0 && y < 7) return [EMPTY, 0, 1, ROCK, 0, 1, 0][y]
  if (y <= 3 && Math.abs(x) === 1) return (x + y + 1) % 2
  if (y === BOTTOM - 2 && Math.abs(x) < 3) return 3
  if (x === 0 && [15, 25, 31].includes(y)) return y === 31 ? 3 : 2
  const r = hash(seed ^ (at(x, y) * 91771) ^ (y < ROWS ? 13 * dives : 0))
  if ((y === 8 || y === 17 || y === 26) && Math.abs(x) < 5) return EMPTY
  if (y > 6 && r % 11 === 0) return EMPTY
  if ((r >>> 7) % 100 >= 44) return ROCK
  const n = (r >>> 15) % 100
  return f >= 5 && n > 63 ? 3 : f >= 3 && n > 52 ? 2 : n > 33 ? 1 : 0
}

export type Pit = { seed: number; cleared: number[]; dives: number; opened: boolean }
export function grid(pit: Pit) {
  const a = new Int8Array((BOTTOM + 1) * WIDTH)
  for (let y = 0; y <= BOTTOM; y++) for (let x = -SIDE; x <= SIDE; x++) {
    a[at(x, y)] = tile(pit.seed, x, y, pit.dives)
  }
  for (const index of pit.cleared) a[index] = EMPTY
  return a
}
