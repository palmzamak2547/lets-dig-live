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

export type Note = { id: string, gain: number, rate: number, pan: number, delay: number, bus?: Bus }
export type Fx = 'anvil' | 'title' | 'dive' | 'step' | 'ping' | 'hit' | 'rock' | 'resonant' | 'flawless' |
  'monster' | 'hurt' | 'kill' | 'low' | 'collapse' | 'return' | 'trade' | 'upgrade' | 'bellows' | 'hammer' |
  'miss' | 'quench' | 'birth' | 'boss' | 'break' | 'vista' | 'etch' | 'ui' | 'error'

export const HALF = BEAT / 2
export const pitch = (semitones: number) => 2 ** (semitones / 12)
export const note = (id: string, gain: number, rate = 1, pan = 0, delay = 0, bus?: Bus): Note =>
  ({ id, gain, rate, pan, delay, bus })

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
    const energy = isForge ? .58 : isBoss ? .56 : .31
    add('beat', energy * (beat % 4 === 0 ? 1.13 : .88), beat % 4 === 0 ? -1 : 1)
    add('tick', isForge ? .48 : .25, beat % 4 === 0 ? 3 : 0)
  }
  if (inCave && red > 0 && on) {
    add('low', red * .92, -2 + 5 * red, 0, 0, 'effects')
    if (beat % 4 === 1) add('breath', red * .54, red * 2, .13, .041, 'effects')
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

export function effectNotes(id: Fx, take = 0): Note[] {
  const n = note
  const colour = pitch([0, 2, -2, 1, -1, 3][Math.abs(take) % 6])
  switch (id) {
    case 'anvil': {
      const shift = [-5,0,4,7,12][Math.min(4, Math.abs(take))]
      return [n('anvil',1.05,pitch(shift)), n('hammer',.57,pitch(shift - 3)), n('beat',.67,.68)]
    }
    case 'title': return [n('birth',.65,1,0,.12), n('shimmer',.39,.8,-.28,.28)]
    case 'dive': return [n('whoosh',.87,.88), n('bass',.55,.73,0,.19)]
    case 'step': return [n('tick',.28,.55 * colour), n('rock',.12,1.66 * colour)]
    case 'ping': return [n('ping',.87), n('shimmer',.22,.91,.31,.117)]
    case 'hit': return [n('hammer',.59,.93*colour), n('beat',.41,1.39*colour)]
    case 'rock': return [n('rock',.78,colour)]
    case 'resonant': return [n('hammer',.57,1.13), n('ore0',.35,2), n('shimmer',.24,1.26,0,.046)]
    case 'flawless': return [n('ore2',.56,2), n('ore0',.5,4,.18,.09), n('shimmer',.55,1,.11,.16)]
    case 'monster': return [n('hurt',.39,.71)]
    case 'hurt': return [n('hurt',.89), n('static',.29,.87)]
    case 'kill': return [n('hurt',.54,1.48), n('crackle',.68,.83,.08,.08), n('coin',.74,.84,0,.24)]
    case 'low': return [n('low',.83,.96), n('breath',.52,1.09,0,.088)]
    case 'collapse': return [n('rock',.68,.56), n('hurt',.61,.67), n('bass',.38,.55)]
    case 'return': return [n('whoosh',.66,1.24), n('ore0',.37,2,0,.22), n('ore2',.36,2,0,.37)]
    case 'trade': return [n('coin',.83,colour), n('tick',.57,.68,-.14,.25)]
    case 'upgrade': return [n('coin',.82), n('ore1',.51,2,0,.155), n('ore2',.42,2,.15,.28)]
    case 'bellows': return [n('breath',.47,1.83), n('beat',.56,.79)]
    case 'hammer': return [n('hammer',.82,colour), n('beat',.47,.82)]
    case 'miss': return [n('tick',.63,.56), n('rock',.31,.74)]
    case 'quench': return [n('quench',.97)]
    case 'birth': return [n('birth',.86)]
    case 'boss': return [n('anvil',.77,.65), n('crackle',.61,.91), n('ore2',.57,1,0,.052)]
    case 'break': return [n('break',1.01), n('anvil',.67,.64), n('shimmer',.39,1.06,.31,.48)]
    case 'vista': return [n('vista',.94)]
    case 'etch': return [n('hammer',.39,1.27), n('ui',.59,1.08,0,.11)]
    case 'ui': return [n('ui',.58,colour)]
    case 'error': return [n('tick',.71,.82), n('tick',.57,.6,0,.079)]
  }
}
