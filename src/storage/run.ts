import { BEAT, BPM, forgeReward, scoreFor, type ForgeScore } from '../core/beat.ts'
import { FORMS, ORES } from '../core/dna.ts'
import { DigGame, MAX_MIX, MIN_MIX, type Monster, type Phase, type Vec } from '../core/game.ts'
import { contents, isGeode, type Opened } from '../core/geode.ts'
import { LINES } from '../core/lines.ts'
import { emptyDeep, validDeep } from '../core/cores.ts'
import { at, BOTTOM, EMPTY, ledge, LODE_HITS, newShaft, validOreBlock, RIDGE, ROWS, RUBBLE, SEAL, SEALS, SIDE, tile, WIDTH } from '../core/mine.ts'
import { validCounts } from '../core/profile.ts'
import { SHADES } from '../core/shades.ts'

type Reply = Vec & { at: number; i: number; distance: number }

// DigGame's private counters participate in the simulation too. Keep the adapter
// explicit so storage can never install a callback, event queue or Stage control.
type Internals = {
  nextEncounter: number; nextHelp: number; inAt: number; strikeCount: number; lastMove: number
  lastGravity: number; lastBossBeat: number; lowAt: number
  firedReply: boolean; taught: Set<string>; wave: Reply[]; rareReplies: Reply[]
  finalNote: number; source?: Reply
}
const inner = (g: DigGame) => g as unknown as Internals
const clocks = [
  'entered', 'crossing', 'lastPing', 'lastStrike', 'lastDamage', 'lastPerfect', 'lastStep', 'lastBreak',
  'firstForgeAt', 'firstClearAt', 'rattledAt', 'openedAt',
] as const
const values = [
  ...clocks, 'time', 'strikes', 'latency', 'cinematic', 'x', 'y', 'deepest', 'facing', 'air', 'shadow',
  'bossHits', 'orePage', 'form', 'stoneIndex', 'guess', 'helped', 'forgeNonce', 'sampled',
] as const
const counters = [
  'nextEncounter', 'nextHelp', 'inAt', 'strikeCount', 'lastMove', 'lastGravity', 'lastBossBeat', 'lowAt',
] as const
const flags = ['bossKnown', 'low', 'hard', 'archive'] as const
const phases: Phase[] = ['cold', 'mine', 'return', 'collapse', 'shop', 'forge', 'fire', 'quench', 'birth', 'hall', 'vista', 'geode']
const noTime = -1e4
const end = BOTTOM * WIDTH

export function ensure(value: unknown): asserts value {
  if (!value) throw new Error('Unreadable progress')
}
const within = (n: number, low: number, high: number) => Number.isFinite(n) && n >= low && n <= high
const whole = (n: number, low: number, high: number) => Number.isSafeInteger(n) && n >= low && n <= high
const coordinate = (x: number, y: number) => whole(x, -SIDE, SIDE) && whole(y, 0, BOTTOM - 1)
function select<T, K extends keyof T>(o: T, keys: readonly K[]) {
  const data = {} as Pick<T, K>
  for (const key of keys) data[key] = o[key]
  return data
}
function sparse(a: Float32Array | Float64Array, initial: number) {
  const values: number[] = []
  for (let i = 0; i < a.length; i++) if (a[i] !== initial) values.push(i, a[i])
  return values
}
function unpack(a: Float32Array | Float64Array, values: number[], max: number) {
  ensure(Array.isArray(values) && values.length <= a.length * 2 && !(values.length % 2))
  for (let i = 0; i < values.length; i += 2) {
    const index = values[i]
    ensure(whole(index, 0, a.length - 1) && (!i || values[i - 2] < index) && within(values[i + 1], 0, max))
    a[index] = values[i + 1]
  }
}
const vector = (v: Vec) => ({ x: v.x, y: v.y })
const reply = (r: Reply) => ({ ...vector(r), at: r.at, i: r.i, distance: r.distance })
const monster = (m: Monster) => ({ ...vector(m), kind: m.kind, hp: m.hp, stun: m.stun, born: m.born, touch: m.touch })
const heat = (s: ForgeScore) => ({ bpm: s.bpm ?? BPM, start: s.start, played: s.played, pattern: [...s.pattern], pitches: [...s.pitches], results: [...s.results] })

export function interruptible(g: DigGame) {
  return !g.stage && !g.attract && g.phase !== 'camp' && (g.phase !== 'cold' || g.strikes > 0)
}

export function capture(g: DigGame) {
  const r = inner(g)
  return {
    values: select(g, values), flags: select(g, flags), counters: select(r, counters), combo:g.combo,
    forgeCoins:g.phase==='quench'?g.forgeCoins:0,
    phase: g.phase, from: g.from, dir: vector(g.dir), lastSwing: vector(g.lastSwing), pingOrigin: vector(g.pingOrigin),
    earnedBlock:g.earnedBlock,
    divePingBonus:g.divePingBonus, nextPingBonus:g.nextPingBonus,
    pingsUsed:g.pingsUsed, deepCores: [...g.deepCores] as const, bossWave:g.bossWave&&{...g.bossWave},
    bag: [...g.bag], gems: [...g.gems], mix: [...g.mix], heat: heat(g.heat), firedReply: r.firedReply, forgePreview:g.forgePreview,
    stones: [...g.stones], prize: g.prize && { cell: g.prize.cell, bonus: g.prize.bonus },
    mob: g.mob && monster(g.mob), taught: [...r.taught],
    wave: r.wave.map(reply), rare: r.rareReplies.map(reply), source: r.source ? reply(r.source) : null,
    finalNote: r.finalNote === Infinity ? null : r.finalNote,
    // Store only the loose rocks still blocking old cuts. A resumed dive
    // must never settle fresh rubble under the player.
    shaft:g.shaft&&{...g.shaft,cuts:g.p.cleared.filter(id=>g.grid[id]===EMPTY)},
    spoils:g.spoils,
    rubble:g.p.cleared.filter(index=>g.grid[index]===RUBBLE),
    shallows: Array.from(g.grid.subarray(WIDTH, ROWS * WIDTH)),
    seals: SEALS.map(y => g.grid[at(0, y)]),
    damage: sparse(g.damage, 0), flash: sparse(g.flash, noTime),
  }
}
export type Frame = ReturnType<typeof capture>

function restoreHeat(g: DigGame, s: ForgeScore) {
  // Older interrupted forges used the original 100 BPM clock.
  ensure(s.bpm === undefined || s.bpm === BPM || s.bpm === 125)
  ensure(within(s.start, 0, g.time + 2) && whole(s.played, 0, 3))
  ensure(Array.isArray(s.pattern) && s.pattern.length === 3 && s.pattern[0] === 0 &&
    (s.pattern[1] === 1 || s.pattern[1] === 2) && s.pattern[2] === 3)
  ensure(Array.isArray(s.pitches) && s.pitches.length === 3 && s.pitches.every(id => whole(id, 0, ORES.length - 1)))
  ensure(Array.isArray(s.results) && s.results.length === 7 && s.results.every(n => whole(n, -1, 2)))
  if (g.phase === 'fire') {
    ensure(g.mixTotal >= MIN_MIX && g.mix.every((n, i) => n <= g.p.stock[i]))
    const expected = scoreFor(g.mix, g.entered, s.bpm)
    ensure(s.start === expected.start && s.pattern.every((n, i) => n === expected.pattern[i]) &&
      s.pitches.every((n, i) => n === expected.pitches[i]))
  }
  return heat(s)
}

function restorePit(g: DigGame, frame: Frame) {
  const { shallows, seals, damage, flash, stones, prize, mob } = frame
  g.spoils=frame.spoils??-1
  ensure(g.spoils===-1 || (g.phase==='vista'||g.phase==='return') &&
    (g.spoils===4*g.zone+3 || g.zone===2&&g.spoils===10))
  if(frame.shaft!==undefined){
    const {turn,landing,cuts,source}=frame.shaft
    ensure(source===undefined||validOreBlock(source))
    ensure(turn===(g.inPit?g.p.dives:g.p.dives-1) && whole(turn,0,Number.MAX_SAFE_INTEGER))
    ensure(whole(landing,0,Math.min(g.deepest,(SEALS[g.p.seals]??BOTTOM)-2*ROWS))&&landing%ROWS===0)
    ensure(Array.isArray(cuts)&&cuts.length<=g.p.cleared.length&&new Set(cuts).size===cuts.length)
    g.shaft={turn,landing,...(source?{source:{block:source.block,hash:source.hash}}:{})}
    g.grid=newShaft(g.p,turn,landing,source)
    const visited=new Set(g.p.cleared)
    for(const id of cuts){
      ensure(whole(id,ROWS*WIDTH,end-1)&&visited.has(id)&&g.grid[id]!==RIDGE)
      g.grid[id]=EMPTY
    }
  }
  // Banking advances p.dives before the next dive regenerates these rows.
  ensure(Array.isArray(shallows) && shallows.length === (ROWS - 1) * WIDTH &&
    shallows.every((v, i) => v === EMPTY || v === g.grid[i + WIDTH] || (!g.inPit && g.p.dives > 0 &&
      v === tile(g.p.seed, i % WIDTH - SIDE, 1 + Math.floor(i / WIDTH), g.p.dives - 1))))
  g.grid.set(shallows, WIDTH)
  const rubble=frame.rubble===undefined?[]:frame.rubble
  ensure(Array.isArray(rubble) && (!g.shaft||!rubble.length) && rubble.length<=g.p.cleared.length &&
    rubble.every(id=>whole(id,WIDTH*ROWS,end-1) && ledge(Math.floor(id/WIDTH)) && g.p.cleared.includes(id)))
  for(const id of rubble)g.grid[id]=RUBBLE
  ensure(Array.isArray(seals) && seals.length === SEALS.length)
  for (const [i, y] of SEALS.entries()) {
    ensure(seals[i] === SEAL || (seals[i] === EMPTY && i < g.p.seals && y !== BOTTOM))
    g.grid.fill(seals[i], y * WIDTH, (y + 1) * WIDTH)
  }
  unpack(g.damage, damage, 256)
  unpack(g.flash, flash, g.time)
  if (g.inPit) ensure(g.get(g.x, g.y) === EMPTY)
  const buried = (id: number) => whole(id, WIDTH, end - 1) && g.p.cleared.includes(id) &&
    !g.p.geodes.includes(id) && isGeode(g.p.seed, id % WIDTH - SIDE, Math.floor(id / WIDTH))
  ensure(Array.isArray(stones) && stones.length <= end && new Set(stones).size === stones.length && stones.every(buried))
  g.stones = [...stones]
  if (prize !== null) {
    ensure(buried(prize.cell) && typeof prize.bonus === 'boolean')
    const opened: Opened = { ...contents(g.p.seed, prize.cell), bonus: prize.bonus }
    g.prize = opened
  }
  if (g.phase === 'geode') ensure(g.stone)
  if (mob !== null) {
    ensure(g.phase === 'mine' && whole(mob.kind, 0, SHADES.length - 1) && whole(mob.hp, 1, SHADES[mob.kind].hp))
    ensure(within(mob.x, -SIDE - 10, SIDE + 10) && within(mob.y, -10, BOTTOM + 10))
    ensure(within(mob.born, 0, g.time) && within(mob.stun, 0, g.time + 4) && within(mob.touch, 0, g.time + 4))
    g.mob = monster(mob)
  }
}

export function resume(g: DigGame, frame: Frame) {
  const r = inner(g), v = frame.values, c = frame.counters
  ensure(!g.stage && phases.includes(frame.phase) && ['camp', 'shop', 'birth'].includes(frame.from))
  ensure(within(v.time, 0, 1e9) && clocks.every(key => within(v[key], noTime, v.time)))
  ensure(v.entered >= 0 && within(v.cinematic, 0, 6) && within(v.latency, -.22, .22) && whole(v.strikes, 0, 4))
  ensure(frame.phase !== 'cold' || whole(v.strikes, 1, 3))
  ensure(coordinate(v.x, v.y) && whole(v.deepest, v.y, BOTTOM - 1) && (v.facing === -1 || v.facing === 1))
  ensure(within(v.air, 0, g.cap) && whole(v.shadow, 0, end) && whole(v.bossHits, 0, LODE_HITS[2]))
  const deep=frame.deepCores===undefined?emptyDeep():frame.deepCores
  ensure(validDeep(deep,v.shadow))
  g.deepCores=[...deep]
  // A legacy dive records the last pulse, but has no usage counter.
  if(frame.earnedBlock!==undefined){
    ensure(validOreBlock(frame.earnedBlock)&&frame.nextPingBonus>0)
    const {block,hash}=frame.earnedBlock
    g.earnedBlock={block,hash}
  }
  g.divePingBonus=frame.divePingBonus===undefined?0:frame.divePingBonus
  g.nextPingBonus=frame.nextPingBonus===undefined?0:frame.nextPingBonus
  ensure(whole(g.divePingBonus,0,4) && whole(g.nextPingBonus,0,4))
  g.pingsUsed=frame.pingsUsed===undefined?Number(v.lastPing>=0):frame.pingsUsed
  ensure(whole(g.pingsUsed,0,g.pingLimit) && (g.pingsUsed>0)===(v.lastPing>=0))
  ensure(whole(v.orePage, 0, g.unlocked) && whole(v.form, 0, FORMS.length - 1))
  ensure(whole(v.stoneIndex, 0, end) && whole(v.guess, -1, ORES.length - 1) && whole(v.sampled, -1, ORES.length - 1))
  ensure(whole(v.helped, 0, end) && whole(v.forgeNonce, 0, Number.MAX_SAFE_INTEGER))
  ensure(whole(c.nextEncounter, 0, BOTTOM + 20) && within(c.nextHelp, 0, v.time + 10))
  ensure(within(c.inAt, 0, v.time) && whole(c.strikeCount, 0, 100_000) && within(c.lastGravity, 0, v.time + 1e-6))
  ensure(within(c.lastMove, noTime, v.time) && within(c.lowAt, noTime, v.time) &&
    whole(c.lastBossBeat, noTime, Math.ceil(v.time / BEAT) + 1))
  // Older saves contain a pending lift cost. Never charge it after a reload.
  g.combo = frame.combo === undefined ? 0 : frame.combo
  ensure(whole(g.combo, 0, c.strikeCount))
  ensure(flags.every(key => typeof frame.flags[key] === 'boolean') && typeof frame.firedReply === 'boolean')
  for (const key of values) g[key] = v[key]
  for (const key of counters) r[key] = c[key]
  for (const key of flags) g[key] = frame.flags[key]
  g.phase = frame.phase
  g.from = frame.from
  r.firedReply = frame.firedReply
  for (const d of [frame.dir, frame.lastSwing]) {
    ensure(whole(d.x, -1, 1) && whole(d.y, -1, 1) && Math.abs(d.x) + Math.abs(d.y) <= 1)
  }
  ensure(coordinate(frame.pingOrigin.x, frame.pingOrigin.y))
  g.dir = vector(frame.dir)
  g.lastSwing = vector(frame.lastSwing)
  g.pingOrigin = vector(frame.pingOrigin)

  ensure(validCounts(frame.bag) && validCounts(frame.gems) && validCounts(frame.mix))
  ensure(frame.bag.every((n, i) => n <= end * 5 && frame.gems[i] <= n))
  g.bag = [...frame.bag]
  g.gems = [...frame.gems]
  g.mix = [...frame.mix]
  ensure(g.mixTotal <= MAX_MIX && (g.phase !== 'forge' || g.mix.every((n, i) => n <= g.p.stock[i])))
  ensure(!['birth', 'quench'].includes(g.phase) && g.from !== 'birth' || g.pick)
  g.heat = restoreHeat(g, frame.heat)
  g.forgeCoins=frame.forgeCoins??0
  ensure(whole(g.forgeCoins,0,7)&&(g.forgeCoins===0||g.phase==='quench'&&g.forgeCoins===forgeReward(g.heat).coins))
  ensure(frame.forgePreview===undefined||typeof frame.forgePreview==='boolean')
  g.forgePreview=frame.forgePreview===true
  if(g.forgePreview)ensure(g.phase==='fire'&&!g.p.tuned&&!g.heat.played&&!r.firedReply&&g.heat.results.every(n=>n===-1))
  restorePit(g, frame)
  const wave=frame.bossWave
  if(wave!=null){
    ensure(g.phase==='mine' && g.bossKnown && whole(wave.x,-SIDE,SIDE) &&
      within(wave.start,0,g.time) && g.time-wave.start<=g.waveDuration &&
      whole(wave.hits,1,g.needed-2) && wave.hits%3===1 &&
      whole(g.bossHits,wave.hits,wave.hits+(g.zone?1:0)))
    g.bossWave={x:wave.x,start:wave.start,hits:wave.hits}
  }
  if(g.atBoss)g.dir={x:0,y:1}

  ensure(Array.isArray(frame.taught) && frame.taught.length <= 256 &&
    frame.taught.every(id => typeof id === 'string' && Object.hasOwn(LINES, id)))
  r.taught = new Set(frame.taught)
  const validReply = (s: Reply) => coordinate(s.x, s.y) && within(s.distance, 0, 19 + g.divePingBonus) &&
    whole(s.i, 0, ORES.length - 1) && within(s.at, 0, g.time + 5)
  for (const list of [frame.wave, frame.rare]) ensure(Array.isArray(list) && list.length <= 280 && list.every(validReply))
  ensure(frame.source === null || validReply(frame.source))
  ensure(frame.finalNote === null || within(frame.finalNote, 0, g.time + 5))
  r.wave = frame.wave.map(reply)
  r.rareReplies = frame.rare.map(reply)
  r.source = frame.source ? reply(frame.source) : undefined
  r.finalNote = frame.finalNote ?? Infinity
  // Events already belonged to the old page. Replaying them could re-dispatch
  // a claim, announcement, sound request or chain job after a reload.
  return g
}
