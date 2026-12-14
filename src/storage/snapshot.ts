import { dailySeed } from '../core/day.ts'
import { DigGame } from '../core/game.ts'
import { BOTTOM, FLOORS, WIDTH } from '../core/mine.ts'
import { fresh, restore, validProfile, type Profile } from '../core/profile.ts'
import { practice } from '../core/supply.ts'
import { capture, ensure, interruptible, resume, type Frame } from './run.ts'

export const maxSave = 1024 * 1024
export type Slot = { key: string; stage: boolean; day: string }
type Note = 'reset' | 'repaired'
type Loaded = { game: DigGame; resumed: boolean; note?: Note }
type Details = [version: 1, slot: string, assisted: boolean, frame: Frame | null]
type Saved = Profile & { resume?: [string, Details] }

// Detect accidental truncation or mixed checkpoints. No account or credential
// is needed to make a copy, so a portable copy never qualifies for records.
const crc = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n
})
export function checksum(text: string) {
  let n = -1
  for (let i = 0; i < text.length; i++) n = (n >>> 8) ^ crc[(n ^ text.charCodeAt(i)) & 255]
  return ((~n) >>> 0).toString(16).padStart(8, '0')
}

function portable(p: Profile): Profile {
  return {
    version: 1, seed: p.seed, dives: p.dives, opened: p.opened, seals: p.seals,
    best: 0, record: 0, light: practice(), geodes: [...p.geodes], cleared: [...p.cleared],
    marks: p.marks.map(({ x, y, dive }) => ({ x, y, dive })),
    history: p.history.map(({ floor, lost, count, bonus, seconds }) => ({ floor, lost, count, bonus, seconds, assisted: true })),
    coins: p.coins, shadows: p.shadows, deepCores:[...p.deepCores], stock: [...p.stock], flawless: [...p.flawless],
    tank: p.tank, helper: p.helper, met: p.met, skills:[...p.skills], pingRank:p.pingRank,
    picks: p.picks.map(({ reroll, dna: { version, form, grade, seed, alloy } }) =>
      ({ reroll, dna: { version, form, grade, seed, alloy: [...alloy] } })),
    equipped: p.equipped, nonce: p.nonce, tuned: p.tuned,
  }
}

function profile(raw: Profile, body: string, slot: Slot) {
  ensure(Number.isInteger(raw.seed) && raw.seed >= 0 && raw.seed <= 0xffffffff)
  ensure(!slot.day || raw.seed === dailySeed(slot.day))
  // Retain the original four-ore migration. A distinct fallback seed makes
  // the old silent-reset branch observable without changing the core reader.
  const p = restore(body, (raw.seed + 1) >>> 0)
  ensure(p.seed === raw.seed && p.best <= FLOORS && p.record <= FLOORS &&
    p.history.length <= 32 && p.history.every(h => h.floor <= FLOORS) && p.marks.length <= 20)
  ensure(p.cleared.length <= BOTTOM * WIDTH && p.geodes.length <= BOTTOM * WIDTH)
  ensure([p.coins, p.shadows, p.dives, p.nonce, ...p.stock].every(n => n < 2 ** 48))
  ensure(p.picks.every(t => t.reroll < 2 ** 48))
  // Ignore unrelated fields a previous client might have added to its save.
  const clean = fresh(p.seed)
  for (const k of Object.keys(clean) as (keyof Profile)[]) Reflect.set(clean, k, p[k])
  return clean
}

export function snapshot(g: DigGame, slot: Slot, transfer = false) {
  ensure(g.stage === slot.stage && !g.attract && !(transfer && slot.stage))
  ensure(validProfile(g.p) && (!slot.day || g.p.seed === dailySeed(slot.day)))
  const body = JSON.stringify(transfer ? portable(g.p) : g.p)
  const active = interruptible(g)
  if (!active && !transfer && (!g.assist || slot.stage)) return body
  const details: Details = [1, slot.key, transfer || g.assist, active ? capture(g) : null]
  const suffix = JSON.stringify(details)
  // One atomic v1 write owns both the inventory and the interrupted action.
  // A bank or quench cannot leave an older, payable action in a second key.
  return body.slice(0, -1) + ',"resume":["' + checksum(body + suffix) + '",' + suffix + ']}'
}

export class SlotMismatch extends Error {}

export function readSnapshot(raw: string, slot: Slot, transfer = false): Loaded {
  ensure(raw.length <= maxSave)
  const { resume: extra, ...data } = JSON.parse(raw) as Saved
  if (transfer) {
    ensure(!slot.stage && Array.isArray(extra) && Array.isArray(extra[1]))
    if (extra[1][1] !== slot.key) throw new SlotMismatch()
  }
  const body = JSON.stringify(data)
  const base = profile(data, body, slot)
  const p = transfer ? portable(base) : base
  const game = new DigGame(p, slot.stage)
  if (extra === undefined || slot.stage) return { game, resumed: false }
  try {
    ensure(Array.isArray(extra) && extra.length === 2)
    const [digest, details] = extra
    ensure(Array.isArray(details) && details.length === 4 && details[0] === 1 &&
      details[1] === slot.key && typeof details[2] === 'boolean')
    ensure(checksum(body + JSON.stringify(details)) === digest)
    game.assist = transfer || details[2]
    if (details[3] !== null) resume(game, details[3])
    return { game, resumed: details[3] !== null }
  } catch {
    if (transfer) throw new Error('Invalid progress')
    const recovered = new DigGame(p)
    recovered.assist = extra?.[1]?.[2] === true
    return { game: recovered, resumed: false, note: 'repaired' }
  }
}
