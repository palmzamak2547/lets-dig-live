import { BEAT } from '../core/beat.ts'
import { clamp, hash, imprint, isDNA, sum, type DNA } from '../core/dna.ts'
import type { Lang } from '../core/lines.ts'

export type Bus = 'music' | 'effects' | 'voice' | 'interface' | 'ambience'
export type Scene = 'cold' | 'surface' | 'mine' | 'shop' | 'forge' | 'birth' | 'boss' | 'vista' | 'hall'
export type SoundFrame = {
  time: number
  scene: Scene
  air: number
  depth?: number
  threat?: number
  layers?: number
  bag?: readonly number[]
  paused?: boolean
  link?: number
  live?: boolean
  stage?: boolean
  lang?: Lang
}

/** Sample-only articulation. Release times and attack are in seconds, bend in cents. */
export type Shape = {
  highpass?: number, lowpass?: number, attack?: number, hold?: number, release?: number
  bend?: number, slide?: number, offset?: number, steel?: boolean
}
export type Note = { id: string, gain: number, rate: number, pan: number, delay: number, bus?: Bus, shape?: Shape }
export type Fx = 'anvil' | 'title' | 'dive' | 'step' | 'ping' | 'hit' | 'rock' | 'resonant' | 'flawless' |
  'monster' | 'hurt' | 'kill' | 'low' | 'collapse' | 'return' | 'trade' | 'upgrade' | 'bellows' | 'hammer' |
  'miss' | 'quench' | 'birth' | 'boss' | 'break' | 'vista' | 'etch' | 'ui' | 'error'

export const HALF = BEAT / 2
export const pitch = (semitones: number) => 2 ** (semitones / 12)
export const note = (id: string, gain: number, rate = 1, pan = 0, delay = 0, bus?: Bus): Note =>
  ({ id, gain, rate, pan, delay, bus })

function layer(id: string, gain: number, rate: number, pan: number, delay: number, shape: Shape): Note {
  return { id, gain, rate, pan, delay, shape, bus:'effects' }
}

/** Chord voicing preserves every ore’s fundamental, even at small proportions. */
export function alloyChord(weights: readonly number[]): Note[] {
  const valid = weights.slice(0, 4).map(n => Math.max(0, n))
  const total = sum(valid)
  if (!total) return []
  const notes: Note[] = []
  valid.forEach((n, i) => {
    if (n) notes.push(note('ore' + i, .76 * Math.sqrt(n / total), 1, (i - 1.5) * .18))
  })
  return notes
}

/** Every Hall entry is audible from its on-chain bits alone, on any machine. */
export function strikeRecipe(dna: DNA): Note[] {
  if (!isDNA(dna)) return []
  const seed = imprint(dna)
  const { grade, alloy } = dna
  const dominant = alloy.indexOf(Math.max(...alloy))
  const strikes = [
    note('hammer', .31 + grade * .027, pitch((seed % 9) - 4)),
    note('beat', .27, pitch([0, 4, 7, 6][dominant] - 3)),
  ]
  for (const partial of alloyChord(alloy)) {
    const index = Number(partial.id.slice(-1))
    const bits = hash(seed ^ (index + 1))
    const onset = .004 + .003 * (bits % 13)
    strikes.push({ ...partial, delay: onset, gain: partial.gain * .82 })
    const octave = (bits & 32) ? 2 : .5
    strikes.push(note(partial.id, partial.gain * (.12 + .037 * grade), octave,
      -partial.pan * 1.7, onset + .042 + .004 * (bits % 17)))
  }
  if (grade > 2) strikes.push(note('shimmer', grade * .031, pitch(((seed >>> 9) % 9) - 4), 0, .057))
  return strikes
}

/** Air and proximity shape the entire stereo field, not just the music bed. */
export function acoustics(frame: SoundFrame, stage: boolean) {
  const air = clamp(frame.air)
  const space = clamp(air / .63)
  const scarce = clamp((.37 - air) / .37)
  const proximity = clamp(frame.threat ?? 0)
  const depth = clamp(((frame.depth ?? 0) - 1) / 8)
  const inMine = frame.scene === 'mine' || frame.scene === 'boss'
  const link = clamp(frame.link ?? 1)
  const full = 1 - .64 * proximity
  return {
    width: (.085 + .915 * space) * (stage ? .46 : 1) * (1 - .44 * proximity),
    cutoff: (475 + 18_500 * space ** 1.85) * (1 - .74 * proximity) ** 1.42,
    wet: (.026 + .22 * space ** 1.65) * (1 - depth * .76) * full * (stage ? .69 : 1),
    world: (1 - .88 * proximity) * (1 - .38 * scarce),
    voiceCutoff: Math.max(820, 13_000 * (1 - .75 * scarce) * (inMine ? .18 + .82 * link : 1)),
    weakness: inMine ? clamp(scarce + (1 - link) * .74) : 0,
    pressure: air === 0 ? 0 : .22 + .78 * clamp(air / .15),
    weight: clamp((.35 - air) / .31),
    inMine,
  }
}

export function rooms(frame: SoundFrame): { music: string, amount: number, ambience: string } {
  const layers = clamp((frame.layers ?? 0) / 6)
  switch (frame.scene) {
    case 'cold': case 'birth': return { music: '', amount: 0, ambience: '' }
    case 'mine': return { music:'mineBed', amount:.83, ambience:'cave' }
    case 'boss': return { music:'bossBed', amount:.37 + .59 * layers, ambience:'cave' }
    case 'forge': return { music:'forgeBed', amount:.06 + .71 * layers, ambience:'foundry' }
    case 'vista': return { music:'surfaceBed', amount:.31, ambience:'foundry' }
    default: return { music:'surfaceBed', amount:frame.scene === 'shop' ? .43 : .58, ambience:'foundry' }
  }
}

/**
 * Called ahead of the clock on the Web Audio timeline. Beds never dictate
 * input timing. Even an inaccurate generated tempo cannot move a strike.
 */
export function sequence(frame: SoundFrame, step: number): Note[] {
  const { scene, bag = [] } = frame
  const notes: Note[] = []
  if (frame.paused || frame.air <= 0 || ['birth','cold','vista'].includes(scene)) return notes
  const beat = Math.floor(step / 2)
  const on = step % 2 === 0
  const layers = clamp(frame.layers ?? 0, 0, 8)
  const red = clamp((.35 - frame.air) / .31)
  const inCave = scene === 'mine' || scene === 'boss'
  const isForge = scene === 'forge'
  const isBoss = scene === 'boss'
  const add = (id: string, gain: number, semis = 0, pan = 0, delay = 0, bus: Bus = 'music') =>
    notes.push(note(id, gain, pitch(semis), pan, delay, bus))

  if (on && (inCave || isForge)) {
    // A weakening tank replaces the drum with the heart on the same clock.
    const energy = (isForge ? .58 : isBoss ? .56 : .31) * (1 - .82 * red)
    add('beat', energy * (beat % 4 === 0 ? 1.13 : .88), beat % 4 === 0 ? -1 : 1)
    add('tick', isForge ? .48 : .25, beat % 4 === 0 ? 3 : 0)
  }
  if (inCave && red > 0 && on) {
    const pulse = Math.sqrt(red)
    add('low', pulse * 1.06, -1 + 5 * red, 0, 0, 'effects')
    // The upper pressure click survives the high-pass on venue systems.
    add('beat', pulse * .24, 7 + 3 * red, .03, .012, 'effects')
    if (beat % 3 === 1) add('breath', pulse * .66, red * 3, .13, .041, 'effects')
    if (beat % 3 === 2) add('static', red * .18, 2, -.11, .073, 'effects')
  }
  if (inCave) {
    // Each occupied pocket contributes a distinct, spatially separated note
    // in every bar. A lighter octave echo signals rarer finds.
    const index = [0, -1, 2, -1, -1, 1, -1, 3][step % 8]
    if (index >= 0 && bag[index] > 0) {
      const gain = .103 + .041 * clamp(bag[index] / 4)
      add('ore' + index, gain, 0, (index - 1.5) * .26)
      if (index >= 2 && step % 16 > 7) add('ore' + index, gain * .61, 12, -.46, HALF / 2)
    }
    if (!isBoss && (frame.depth ?? 0) >= 2 && step % 8 === 0) {
      // Two bars per root in the C–A–F–G cave phrase.
      add('bass', .31, [0, -3, -7, -5][Math.floor(step / 16) % 4])
    }
  }
  if (isForge || isBoss) {
    // Lasting changes in orchestration, not just a gain ramp. Each perfect
    // response adds a new contrapuntal voice, all on the same transport.
    if (layers >= 1 && step % 4 === 0) {
      const root = isBoss ? [0, 0, -7, -5][Math.floor(step / 16) % 4] : 0
      add('bass', .4, root + (step % 16 === 12 ? 7 : 0))
    }
    if (layers >= 2 && step % 4 === 2) add('ore0', .17, 12, -.48)
    if (layers >= 3 && step % 4 === 3) add('tick', .25, 5, .37)
    if (layers >= 4 && step % 8 === 1) add('ore2', .21, 0, .51)
    if (layers >= 5 && step % 8 === 6) add('shimmer', .15, -3, -.26)
    if (layers >= 6 && step % 8 === 5) add('ore1', .16, 12, -.42)
    if (layers >= 7 && step % 8 === 0) add('anvil', .16, -12, .16)
  }
  return notes
}

/** The Motherlode fractures from below. Its cracks rise through six registers. */
export function fractureNotes(layers: number): Note[] {
  const i = clamp(Math.floor(layers) - 1, 0, 5)
  const side = i % 2 ? .58 : -.58
  const rate = [.54,.66,.78,1.04,1.28,1.51][i]
  return [
    layer('crackle',.81,rate*.83,side * .36,0,{hold:.028,release:.32,bend:570,slide:.017}),
    layer('rock',.56,.51,0,.014,{lowpass:1480,release:.47}),
    layer('break',.59,.51 + .055*i,0,.011,{release:.61,lowpass:735}),
    layer('break',.38,.86 + .07*i,side,.036,{offset:.17,highpass:1210,release:.43,bend:-223}),
    layer('ore3',.35,rate*.74,side,.023,{attack:.054,bend:-127,slide:.073,release:.83}),
    layer('shimmer',.24,.52+rate*.34,-side,.053,{attack:.021,release:.74}),
    layer('crackle',.31,.55+rate*.64,-side,.127,{highpass:2070,release:.29}),
    layer('vista',.15+.022*i,.64+.083*i,-side*.67,.055,{offset:.76,attack:.09,hold:.11,release:1.13,lowpass:1420}),
  ]
}

/** Clear centres of pitch with individual attacks for glass, brass, pearl and opal. */
export function veinNotes(index: number, gain: number, pan: number): Note[] {
  const id = 'ore' + index
  const centre = note(id, gain, 1, pan)
  switch (index) {
    case 0: return [
      { ...centre, shape:{attack:.016,hold:.09,release:1.62} },
      layer(id,gain*.49,3.99,pan,.002,{highpass:900,release:.47}),
      layer(id,gain*.23,2.007,pan,.091,{attack:.015,release:.71}),
      layer('crackle',gain*.16,1.75,pan,0,{highpass:1720,release:.16}),
    ]
    case 1: return [
      { ...centre, shape:{attack:.016,hold:.082,release:1.36} },
      layer(id,gain*.37,2,pan,.009,{bend:-144,slide:.034,release:.76}),
      layer('anvil',gain*.41,.83,pan,0,{steel:true,highpass:880,release:.82}),
    ]
    case 2: return [
      { ...centre, shape:{attack:.032,release:2.36} },
      layer(id,gain*.42,2,pan,.031,{attack:.012,bend:-620,slide:.048,release:.77}),
      layer('breath',gain*.13,1.62,pan,.018,{highpass:1230,release:.59}),
    ]
    default: return [
      { ...centre, shape:{attack:.039,release:2.58} },
      layer(id,gain*.43,.5,pan,.006,{attack:.026,release:1.58}),
      layer(id,gain*.23,2.009,pan,.114,{attack:.018,release:1.61}),
      layer('shimmer',gain*.21,.76,pan,.02,{release:.69}),
    ]
  }
}

export function effectNotes(id: Fx, take = 0): Note[] {
  const n = note
  const colour = pitch([0, 2, -2, 1, -1, 3][Math.abs(take) % 6])
  switch (id) {
    case 'anvil': {
      // A close iron face, a heavy base, a receding answer from both walls.
      // Only the ringing face rises. The mass of the anvil stays fixed.
      const strike = clamp(Math.floor(take), 0, 3)
      const rate = pitch([-11, -6, -1, 5][strike])
      const hits = [
        layer('anvil', .79, rate, 0, 0, { steel:true, highpass:640, release:2.1, hold:.17 }),
        layer('hammer', .58, rate * 1.47, .05, .003, { highpass:1680, release:.32, bend:88 }),
        layer('crackle', .54, .67 + strike * .09, -.09, 0, { highpass:1090, release:.22 }),
        layer('anvil', .72, .51, 0, .006, { lowpass:305, release:.68, bend:320, slide:.023 }),
        layer('rock', .42, .49, .11, .012, { lowpass:1100, release:.42 }),
        n('beat', .77, .67, 0, .018),
        layer('anvil', .24, rate * .997, -.85, .127, { steel:true, lowpass:2860, attack:.019, release:1.86 }),
        layer('anvil', .16, rate * 1.007, .79, .243, { steel:true, lowpass:2010, attack:.043, release:2 }),
      ]
      if (strike === 1) hits.push(layer('shimmer', .19, .62, -.5, .083, { release:.8 }))
      if (strike === 2) hits.push(layer('whoosh', .28, 1.33, .16, .036, { lowpass:1300, release:.75 }))
      if (strike === 3) {
        hits.push(layer('break', .38, .77, 0, .021, { lowpass:2440, release:.96 }))
        hits.push(layer('anvil', .34, .765, -.34, .062, { steel:true, attack:.02, release:2.72 }))
      }
      return hits
    }
    case 'title': return [
      layer('birth',.59,1,0,.105,{offset:.17,attack:.078}),
      layer('shimmer',.31,.8,-.28,.21,{attack:.06}),
      layer('vista',.26,1,.06,.03,{offset:.29,attack:.15,release:3.4,hold:.48}),
    ]
    case 'dive': return [n('whoosh',.87,.88), n('bass',.55,.73,0,.19)]
    case 'step': return [n('tick',.28,.55 * colour), n('rock',.12,1.66 * colour)]
    case 'ping': return [
      layer('ping',.87,1,0,0,{hold:.12,release:1.41}),
      layer('ping',.29,.49,-.69,.044,{lowpass:1240,hold:.24,release:1.58}),
      layer('ping',.15,1.5,.74,.115,{highpass:930,release:1.11}),
      layer('whoosh',.31,.84,0,0,{offset:.074,lowpass:820,release:1.64}),
      n('shimmer',.21,.91,.31,.117),
    ]
    case 'hit': return [n('hammer',.59,.93*colour), n('beat',.41,1.39*colour)]
    case 'rock': return [n('rock',.78,colour)]
    case 'resonant': return [
      layer('hammer',.55,1.13,0,0,{highpass:800,release:.32}),
      layer('crackle',.34,1.13,.06,.015,{release:.28}),n('shimmer',.27,1.26,0,.046),
    ]
    case 'flawless': return [n('ore2',.56,2), n('ore0',.5,4,.18,.09), n('shimmer',.55,1,.11,.16)]
    case 'monster': return [n('hurt',.39,.71)]
    case 'hurt': return [n('hurt',.89), n('static',.29,.87)]
    case 'kill': return [n('hurt',.54,1.48), n('crackle',.68,.83,.08,.08), n('coin',.74,.84,0,.24)]
    case 'low': return [
      n('low',1.11,.94), n('breath',.78,.91,0,.024),
      layer('low',.34,1.66,0,.038,{highpass:145,release:.31}),
      layer('static',.2,1.16,-.18,.029,{highpass:1780,release:.36}),
      layer('hurt',.38,.68,.18,0,{lowpass:505,release:.73}),
    ]
    case 'collapse': return [n('rock',.68,.56), n('hurt',.61,.67), n('bass',.38,.55)]
    case 'return': return [n('whoosh',.66,1.24), n('ore0',.37,2,0,.22), n('ore2',.36,2,0,.37)]
    case 'trade': return [n('coin',.83,colour), n('tick',.57,.68,-.14,.25)]
    case 'upgrade': return [n('coin',.82), n('ore1',.51,2,0,.155), n('ore2',.42,2,.15,.28)]
    case 'bellows': return [n('breath',.47,1.83), n('beat',.56,.79)]
    case 'hammer': return [
      layer('hammer',.76,colour,0,0,{highpass:810,release:.46}),
      layer('anvil',.22,colour * 1.09,-.11,.014,{steel:true,highpass:1540,release:.65}),
      n('beat',.47,.82),
    ]
    case 'miss': return [n('tick',.63,.56), n('rock',.31,.74)]
    case 'quench': return [n('quench',.97)]
    case 'birth': return [n('birth',.86)]
    case 'boss': return [
      layer('hurt',.54,.56,0,0,{lowpass:660,release:1.23}),
      layer('crackle',.52,.59,.26,.06,{release:.62}),
      layer('ore3',.52,.5,-.11,.055,{attack:.19,bend:-270,slide:.13,release:2.4}),
      layer('vista',.42,.62,0,.096,{offset:.27,attack:.12,release:3.8,lowpass:940}),
    ]
    case 'break': return [
      n('break',1.03), layer('rock',.74,.34,0,.107,{lowpass:960,release:1.44}),
      layer('crackle',.34,.74,-.79,.17,{release:.63}),
      layer('crackle',.38,1.19,.78,.291,{release:.51}),
      layer('whoosh',.61,.68,0,.36,{lowpass:2050,release:2,hold:.23}),
      n('shimmer',.37,.82,.31,.435),
    ]
    case 'vista': return [
      n('vista',.99), layer('birth',.32,.5,-.39,.097,{offset:.24,attack:.17,release:4.1,hold:.51}),
      layer('shimmer',.23,1.16,.61,.625,{attack:.08}),
      layer('anvil',.21,.76,.24,1.16,{steel:true,highpass:1020,attack:.014,release:2.31}),
    ]
    case 'etch': return [n('hammer',.39,1.27), n('ui',.59,1.08,0,.11)]
    case 'ui': return [n('ui',.58,colour)]
    case 'error': return [n('tick',.71,.82), n('tick',.57,.6,0,.079)]
  }
}
