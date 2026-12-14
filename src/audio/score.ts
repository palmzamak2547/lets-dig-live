import { BEAT } from '../core/beat.ts'
import { clamp, hash, imprint, isDNA, ORES, sum, type DNA } from '../core/dna.ts'
import type { Lang } from '../core/lines.ts'
import { BRASS_FLOORS, CHIME_FLOORS, FLOORS, LODE_HITS, type Stratum } from '../core/mine.ts'

export type Bus = 'music' | 'effects' | 'voice' | 'interface' | 'ambience'
export type Scene = 'cold' | 'surface' | 'mine' | 'shop' | 'forge' | 'birth' | 'boss' | 'vista' | 'hall'
export type SoundFrame = {
  time: number
  scene: Scene
  air: number
  ascending?: boolean
  homeSong?: boolean
  combo?: number
  depth?: number
  listening?: boolean
  threat?: number
  shade?: number
  layers?: number
  working?: boolean
  forgeStart?: number
  forgeBeat?: number
  bag?: readonly number[]
  paused?: boolean | 'journal'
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
// Give the count-in four beats of runway so a first pump always
// falls on the downbeat, even after a restored or repeated preview.
export function musicTime(frame: SoundFrame) {
  if(frame.forgeStart===undefined||frame.forgeBeat===undefined)return frame.time
  return frame.time-frame.forgeStart+4*frame.forgeBeat
}
/** SoundFrame receives one-based floors. The sealing row belongs to the room above. */
export const chamberAt = (floor = 0): Stratum => floor <= CHIME_FLOORS ? 0 : floor <= BRASS_FLOORS ? 1 : 2
export const strikesAt = (floor?: number) => LODE_HITS[chamberAt(floor)]
export const pitch = (semitones: number) => 2 ** (semitones / 12)
export const note = (id: string, gain: number, rate = 1, pan = 0, delay = 0, bus?: Bus): Note =>
  ({ id, gain, rate, pan, delay, bus })

function layer(id: string, gain: number, rate: number, pan: number, delay: number, shape: Shape): Note {
  return { id, gain, rate, pan, delay, shape, bus:'effects' }
}

/** Chord voicing preserves every ore’s fundamental, even at small proportions. */
export function alloyChord(weights: readonly number[]): Note[] {
  const valid = weights.slice(0, ORES.length).map(n => Math.max(0, n))
  const total = sum(valid)
  if (!total) return []
  const notes: Note[] = []
  valid.forEach((n, i) => {
    const pan = (i % 4 - 1.5) * .18 + [0,-.19,.19][Math.floor(i / 4)]
    if (n) notes.push(note('ore' + i, .76 * Math.sqrt(n / total), 1, pan))
  })
  return notes
}

/** The material sets pitch. The implement sets how that material is excited. */
function toolAttack(dna: DNA, seed: number, dominant: number) {
  const weight = .31 + dna.grade * .027
  const colour = pitch(seed % 9 - 4)
  const root = pitch(ORES[dominant].pitch - 3)
  if (dna.form === 1) {
    // A spinning clutch accelerates into the singing metal. Each successive
    // tooth is closer to its neighbour than the last.
    const rotor = [
      layer('ore'+dominant, .4, 2, 0, 0, {attack:.026,bend:-1740,slide:.097,hold:.178,release:.57}),
      layer('anvil', .39, colour*1.35, 0, 0, {steel:true,attack:.03,bend:-1700,slide:.114,hold:.145,release:.37}),
      layer('static', .34, 1.34, 0, 0, {highpass:1040,hold:.177,release:.33}),
    ]
    for (const [i, delay] of [0,.089,.154,.202,.234].entries()) {
      rotor.push(layer('hammer', weight * (1.2 - i*.11), colour * (.72 + i*.22), (i-2)*.09, delay,
        {highpass:540,hold:.006,release:.088}))
      rotor.push(layer('beat', .33, root * (1.12 + i*.32), 0, delay, {hold:.006,release:.12}))
    }
    return rotor
  }
  if (dna.form === 2) {
    // A broad hammer lands flat, followed by the two edges bouncing back.
    return [
      layer('anvil', weight * 1.13, colour * .74, 0, 0, {steel:true,lowpass:2950,release:1.7}),
      layer('beat', .57, .75, 0, .004, {bend:319,slide:.013,release:.65}),
      layer('ore'+dominant, .33, .5, 0, .013, {attack:.012,bend:184,slide:.039,release:1.38}),
      layer('rock', .4, root * .79, -.67, .034, {lowpass:1770,release:.39}),
      layer('rock', .26, root * .93, .69, .092, {lowpass:2360,release:.29}),
    ]
  }
  return [note('hammer', weight, colour), note('beat', .27, root)]
}

/** Every Hall entry is audible from its on-chain bits alone, on any machine. */
export function strikeRecipe(dna: DNA): Note[] {
  if (!isDNA(dna)) return []
  const seed = imprint(dna)
  const { grade, alloy } = dna
  const dominant = alloy.indexOf(Math.max(...alloy))
  const strikes = toolAttack(dna, seed, dominant)
  for (const partial of alloyChord(alloy)) {
    const index = Number(partial.id.slice(3))
    const bits = hash(seed ^ (index + 1))
    const onset = .004 + .003 * (bits % 13) + (dna.form === 1 ? .134 : 0)
    strikes.push({ ...partial, delay: onset, gain: partial.gain * .82 })
    const octave = (bits & 32) ? 2 : .5
    strikes.push(note(partial.id, partial.gain * (.12 + .037 * grade), octave,
      -partial.pan * 1.7, onset + .042 + .004 * (bits % 17)))
  }
  if (grade > 2) strikes.push(note('shimmer', grade * .031, pitch(((seed >>> 9) % 9) - 4), 0, .057))
  return strikes
}

/** After the unmodified strike, the Hall returns its separate ore notes.
 * A small recipe leaves a beat between tones. A large recipe uses half beats. */
export function hallReplies(dna:DNA):Note[] {
  if(!isDNA(dna))return []
  const notes=alloyChord(dna.alloy)
  const step=notes.length>4?1:2
  return notes.map((n,i)=>({
    ...n,delay:HALF*(3+i*step),gain:.253+n.gain*.431,
    shape:{attack:.013,hold:.054,release:HALF*step*1.453},
  }))
}

const landingRooms=['brass','dry','hall'] as const
const mineRooms=['cave','brass','dry'] as const
type Space={
  room:'cave'|'brass'|'hall'|'dry'; width:number; cutoff:number; wet:number; world:number
  voiceCutoff:number; weakness:number; pressure:number; weight:number; inMine:boolean
}

/** Air and proximity shape the entire stereo field, not just the music bed. */
export function acoustics(frame: SoundFrame, stage: boolean, output:Space={
  room:'hall',width:0,cutoff:0,wet:0,world:0,voiceCutoff:0,weakness:0,pressure:0,weight:0,inMine:false,
}) {
  const air = clamp(frame.air)
  const space = clamp(air / .63)
  const scarce = clamp((.37 - air) / .37)
  const proximity = clamp(frame.threat ?? 0)
  const inMine = frame.scene === 'mine' || frame.scene === 'boss'
  const zone = chamberAt(frame.depth)
  const depth = inMine ? clamp(((frame.depth ?? 1) - 1) / (FLOORS - 1)) : 0
  // The first seal opens into the bell foundry, the second into an anechoic
  // chamber, and the final seal releases sound all the way to the surface.
  const room = frame.scene === 'vista' ? landingRooms[zone]
    : !inMine ? 'hall' : mineRooms[zone]
  const reflection = room === 'dry' ? 0 : room === 'brass' ? .48 - .52 * depth
    : room === 'cave' ? 1 - 3.32 * depth : 1
  const link = clamp(frame.link ?? 1)
  const full = 1 - .64 * proximity
  output.room=room
  output.width=(.085 + .915 * space) * (stage ? .46 : 1) * (1 - .44 * proximity) * (1 - .28 * depth)
  output.cutoff=(475 + 18_500 * space ** 1.85 * (1 - .69 * depth)) * (1 - .74 * proximity) ** 1.42
  output.wet=(.026 + .22 * space ** 1.65) * reflection * full * (stage ? .69 : 1)
  output.world=(1 - .88 * proximity) * (1 - .38 * scarce)
  output.voiceCutoff=Math.max(820, 13_000 * (1 - .75 * scarce) * (inMine ? .18 + .82 * link : 1))
  output.weakness=inMine ? clamp(scarce + (1 - link) * .74) : 0
  output.pressure=air === 0 ? 0 : .22 + .78 * clamp(air / .15)
  output.weight=clamp((.35 - air) / .31)
  output.inMine=inMine
  return output
}

const strata = [
  { music:'mineBed', amount:.83, ambience:'cave', airLevel:.225, boss:'bossBed' },
  { music:'brassBed', amount:.73, ambience:'brassCave', airLevel:.28, boss:'brassBossBed' },
  { music:'hushBed', amount:.39, ambience:'hushCave', airLevel:.107, boss:'hushBossBed' },
] as const

export function rooms(frame: SoundFrame) {
  const zone = chamberAt(frame.depth)
  const section = strata[zone]
  const home = { ambience:'foundry', airLevel:.205 }
  const silent = { music:'', amount:0, ambience:'', airLevel:0 }
  switch (frame.scene) {
    case 'cold': return silent
    // The quench gate owns the breath before the name. The same birth
    // screen can stay open much longer to inspect, rename or etch a tool.
    // Keep the room alive under it, without adding beats to the signature.
    case 'birth': return { ...home, airLevel:.15, music:'surfaceBed', amount:.29 }
    case 'mine': return section
    case 'boss': {
      const progress = clamp((frame.layers ?? 0) / LODE_HITS[zone])
      return { ...section, music:section.boss, amount:(.37 + .59 * progress) * [1,.94,.67][zone] }
    }
    case 'forge': return { ...home, music:'forgeBed', amount:.06 + .71 * clamp((frame.layers ?? 0) / 6) }
    case 'vista':
      if (zone === 0) return { ...strata[1], amount:.24 }
      if (zone === 1) return silent
      return { ...home, music:'surfaceBed', amount:.31 }
    default: return { ...home, music:'surfaceBed', amount:frame.scene === 'shop' ? .43 : .58 }
  }
}

// Three interlocking lines. The extra four notes in a full twelve-pocket
// bar land as a fifth and three thirds, never more than two tones together.
const pockets = [
  [0,-1,2,-1,-1,1,-1,3],
  [-1,5,-1,4,7,-1,6,-1],
  [8,-1,-1,10,-1,-1,9,11],
]

/**
 * Called ahead of the clock on the Web Audio timeline. Beds never dictate
 * input timing. Even an inaccurate generated tempo cannot move a strike.
 */
export function sequence(frame: SoundFrame, step: number): Note[] {
  const { scene, bag = [] } = frame
  const notes: Note[] = []
  if (frame.paused || frame.ascending || frame.air <= 0 || ['birth','cold','vista'].includes(scene)) return notes
  const beat = Math.floor(step / 2)
  const on = step % 2 === 0
  const zone = chamberAt(frame.depth)
  const layers = clamp(frame.layers ?? 0, 0, LODE_HITS[2])
  const slot = step % 8
  const phrase = Math.floor(step / 16) % 4
  const red = clamp((.35 - frame.air) / .31)
  const inCave = scene === 'mine' || scene === 'boss'
  const isForge = scene === 'forge'
  const isBoss = scene === 'boss'
  const add = (id: string, gain: number, semis = 0, pan = 0, delay = 0, bus: Bus = 'music') =>
    notes.push(note(id, gain, pitch(semis), pan, delay, bus))

  if(isForge && frame.working===false) {
    if(frame.forgeStart!==undefined){
      if(on)add('beat',slot===0?.35:.25,slot===0?-1:1)
      return notes
    }
    // Leave the recipe chord unobstructed. The full count-in starts on fire.
    if(slot===0)add('beat',.135,6)
    if(slot===4)add('tick',.106,-4)
    return notes
  }
  if (on && (inCave || isForge)) {
    // A weakening tank replaces the drum with the heart on the same clock.
    const energy = (isForge ? .58 : isBoss ? .56 : .31) * (1 - .82 * red)
    const drum = (beat % 4 === 0 ? -1 : 1) + [0,-2,-5][zone]
    add('beat', energy * (beat % 4 === 0 ? 1.13 : .88) * [1,1,.83][zone], drum)
    add('tick', isForge ? .48 : [ .25,.28,.16 ][zone], (beat % 4 === 0 ? 3 : 0) - 3 * zone)
  }
  if (inCave && red > 0 && on) {
    const pulse = Math.sqrt(red)
    // The second contraction comes closer as pressure falls. Its pitch
    // and a muted gauge tap still carry on a speaker without a bass driver.
    const second=.205-.073*red
    add('low',pulse*.91,-1+4*red,0,0,'effects')
    notes.push(layer('low',pulse*.48,1.61+.28*red,0,second,{hold:.037,release:.19}))
    notes.push(layer('tick',pulse*.26,1.23,.03,.007,{lowpass:770,release:.09}))
    if(beat%3===1)notes.push(layer('breath',pulse*.49,.72+.11*phrase,.13,.046,
      {offset:.29,lowpass:3100-900*red,attack:.072,hold:.18,release:.65}))
    if(beat%3===2)notes.push(layer('static',red*.11,.8,-.09,.082,{lowpass:2710,release:.27}))
  }
  if (inCave) {
    const fullness = Math.sqrt(Math.max(1, bag.filter(n => n > 0).length / 5))
    for (const line of pockets) {
      const index = line[slot]
      if (!(bag[index] > 0)) continue
      const gain = (.103 + .041 * clamp(bag[index] / 4)) / fullness
      const pan = (index % 4 - 1.5) * .26 + [0,-.28,.28][Math.floor(index / 4)]
      add('ore' + index, gain, 0, pan)
      if (index % 4 >= 2 && step % 16 > 7) add('ore' + index, gain * .61, 12, -pan, HALF / 2)
    }
    if (!isBoss && (frame.depth ?? 0) >= 2 && slot === 0) {
      const roots = [[0,-3,-7,-5],[2,-1,-5,-3],[5,8,10,3]]
      add('bass', [.31,.38,.21][zone], roots[zone][phrase])
    }
    if (zone === 1) {
      // Against the four steady beats, a second flywheel turns in 3+3+2.
      if (slot === 0 || slot === 3 || slot === 6) {
        add('tick', .21, slot === 3 ? -7 : 4, slot === 3 ? -.46 : .46)
        add('tick', .094, 9, -.16, .084)
      }
      if (step % 16 === 9) add('ore4', .12, -12, -.54)
    } else if (zone === 2 && !isBoss && step % 16 === 11) {
      add('ore10', .083, -12, .23)
    }
  }
  if (isBoss && zone === 1) {
    if (layers >= 1 && step % 4 === 0) add('bass', .4, -1)
    if (layers >= 2 && slot === 3) add('ore4', .19, 0, -.52)
    if (layers >= 3 && slot === 1) add('hammer', .14, -5, .51)
    if (layers >= 4 && slot === 6) add('ore6', .21, 12, .33)
    if (layers >= 5 && slot === 2) add('ore7', .21, 0, -.44)
    if (layers >= 6 && slot === 5) add('ore5', .2, 12, .17)
    if (layers >= 7 && slot === 0) add('anvil', .19, -1, -.28)
    if (layers >= 8 && slot === 7) add('ore4', .23, 12, .54)
  } else if (isBoss && zone === 2) {
    if (layers >= 1 && slot === 0) add('bass', .36, phrase % 2 ? 3 : 5)
    if (layers >= 2 && slot === 4) add('ore8', .23, 0, -.23)
    if (layers >= 3 && slot === 7) add('crackle', .14, -9, .64)
    if (layers >= 4 && slot === 1) add('ore9', .17, 0, -.48)
    if (layers >= 5 && slot === 2) add('ore10', .2, 0, .21)
    if (layers >= 6 && slot === 6) add('ore11', .2, 12, -.31)
    if (layers >= 7 && slot === 3) add('ore8', .18, 12, .28)
    if (layers >= 8 && slot === 5) add('ore10', .19, 12, -.12)
    if (layers >= 9 && on) add('tick', .15, 3, .52, .15)
    if (layers >= 10 && slot === 0) add('ore11', .27, 0, -.56)
  } else if (isForge || isBoss) {
    // Lasting changes in orchestration, not just a gain ramp. Each perfect
    // response adds a new contrapuntal voice, all on the same transport.
    if (layers >= 1 && step % 4 === 0) {
      const root = isBoss ? [0, 0, -7, -5][phrase] : 0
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

/** Each seal climbs through its own registers. The attack still lands immediately. */
export function fractureNotes(layers: number, depth?: number): Note[] {
  const zone = chamberAt(depth)
  const i = clamp(Math.floor(layers) - 1, 0, LODE_HITS[zone] - 1)
  const side = i % 2 ? .58 : -.58
  if (zone === 1) {
    // The copper shell buckles outwards, steam escaping between strikes.
    const ring = pitch([-12,-8,-5,-3,0,4,7,12][i])
    return [
      layer('anvil',.59,.54 + .084*i,0,0,{steel:true,highpass:810,release:.76}),
      layer('brassBreak',.62,.64 + .047*i,.08,0,{lowpass:1740,release:.52}),
      layer('beat',.46,.77,0,.014,{release:.46}),
      layer('ore4',.46,ring,side,.019,{bend:153,slide:.044,hold:.07,release:.93}),
      layer('ore7',.28,ring * pitch(1),-side,.086,{attack:.033,release:.65}),
      layer('quench',.37,.8 + .048*i,-side,.096,{offset:.17,attack:.02,highpass:890,release:.42}),
      layer('hammer',.26,1.16 + .087*i,side,.143,{highpass:1350,release:.25}),
    ]
  }
  if (zone === 2) {
    // Each close, almost dry contact releases a little more of the high voice.
    const ring = pitch([-12,-9,-7,-5,-2,0,3,5,7,12][i])
    return [
      layer('hushBreak',.54,.74 + .033*i,0,0,{lowpass:1980,release:.39}),
      layer('crackle',.46,.58 + .059*i,side,0,{highpass:1700,release:.19}),
      layer('ore8',.51,ring,.04,.008,{bend:340,slide:.021,release:.59}),
      layer('ore10',.32,ring,-side*.61,.033,{attack:.06,hold:.17,release:.56}),
      layer('ore11',.1 + i*.023,ring * pitch(2),side,.108,{attack:.036,release:.94}),
      layer('static',.17,1.34,-side,.12,{offset:.147,release:.14}),
    ]
  }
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

/** One sustained note straight ahead, two taps left, three right.
 * Keep the ore's pitch intact. The rhythm remains directional on a mono PA. */
export function bearingNotes(index:number,dx:number,distance:number):Note[]{
  const n=dx===0?1:dx<0?2:3
  const pan=Math.sign(dx)*Math.min(.95,.48+.11*Math.abs(dx))
  const gain=1.08-.25*clamp(distance)
  const pattern:Note[]=[]
  for(let i=0;i<n;i++){
    const delay=i*.18,last=i===n-1
    const shape={attack:.004,hold:last?.093:.031,release:last?.93:.124}
    pattern.push(layer('ore'+index,gain,1,pan,delay,shape))
    pattern.push(layer('ore'+index,gain*.47,2,pan,delay,{...shape,release:last?.49:.115}))
    pattern.push(layer('tick',.31,1.61,pan,delay,{highpass:1200,release:.085}))
  }
  return pattern
}

/** Every location has a centred, unshifted fundamental plus its own attack. */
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
    case 3: return [
      { ...centre, shape:{attack:.039,release:2.58} },
      layer(id,gain*.43,.5,pan,.006,{attack:.026,release:1.58}),
      layer(id,gain*.23,2.009,pan,.114,{attack:.018,release:1.61}),
      layer('shimmer',gain*.21,.76,pan,.02,{release:.69}),
    ]
    case 4: return [
      { ...centre, shape:{attack:.006,hold:.14,release:1.94} },
      layer('brassBreak',gain*.29,1.49,pan,.004,{highpass:1540,release:.4}),
      layer(id,gain*.31,1.995,pan,.077,{attack:.014,release:.81}),
    ]
    case 5: return [
      { ...centre, shape:{attack:.003,hold:.064,release:.96} },
      layer('tick',gain*.34,.69,pan,0,{release:.21}),
      layer(id,gain*.4,2,pan,.113,{bend:392,slide:.029,release:.43}),
    ]
    case 6: return [
      { ...centre, shape:{attack:.02,hold:.184,release:1.63} },
      layer('quench',gain*.24,1.38,pan,0,{offset:.27,highpass:1230,release:.43}),
      layer(id,gain*.42,2,pan,.064,{attack:.068,bend:-821,slide:.049,release:1.03}),
    ]
    case 7: return [
      { ...centre, shape:{attack:.012,hold:.22,release:1.96} },
      layer(id,gain*.46,.5,pan,0,{attack:.01,release:.88}),
      layer(id,gain*.34,2,pan,.151,{attack:.04,bend:-317,slide:.037,release:.89}),
      layer('crackle',gain*.17,1.31,pan,.051,{highpass:1660,release:.28}),
    ]
    case 8: return [
      { ...centre, shape:{attack:.004,hold:.11,release:.71} },
      layer('hushBreak',gain*.24,1.72,pan,0,{lowpass:1300,release:.24}),
      layer(id,gain*.28,2,pan,.027,{release:.51}),
    ]
    case 9: return [
      { ...centre, shape:{attack:.007,hold:.1,release:1.14} },
      layer('static',gain*.27,1.67,pan,0,{highpass:1600,release:.41}),
      layer(id,gain*.23,.5,pan,.07,{bend:631,slide:.044,release:.74}),
    ]
    case 10: return [
      { ...centre, shape:{attack:.058,hold:.38,release:1.78} },
      layer(id,gain*.37,2.01,pan,.006,{attack:.19,release:.78}),
      layer(id,gain*.26,.5,pan,.16,{attack:.11,release:1.24}),
    ]
    case 11: return [
      { ...centre, shape:{attack:.02,hold:.31,release:2.64} },
      layer(id,gain*.36,2,pan,.029,{attack:.08,hold:.19,release:1.38}),
      layer(id,gain*.24,3.99,pan,.21,{attack:.047,release:.92}),
      layer(id,gain*.29,.5,pan,.076,{attack:.091,release:2}),
    ]
    default: return []
  }
}

/** The 66 Hz source is nearly lost after Stage EQ. Two shorter stretches
 * put weight around 120 to 190 Hz, in front of the fracture pressure drop. */
function fallingMass(zone:0|1|2):Note[] {
  return [
    layer('beat',.72,[1.88,1.69,2.16][zone],0,.006,{bend:487,slide:.022,hold:.055,release:.39}),
    layer('bass',.46,[.63,.54,.72][zone],0,.022,{bend:316,slide:.061,lowpass:620,release:.37}),
    layer('whoosh',.56,[1.71,1.56,1.92][zone],0,.034,{offset:.092,lowpass:870,hold:.081,release:.46}),
  ]
}

// Land on a C chord at the foundry. With a singing haul the first three
// minerals supply the instruments, tuned to the notes of the return.
function homeward(frame?:SoundFrame) {
  const zone=chamberAt(frame?.depth)
  const ore=frame?.bag?.flatMap((n,i)=>n>0&&i<ORES.length?[i]:[]).slice(0,3)
  const secret=frame?.homeSong&&ore?.length===3
  // Give the high G to the highest sample. Even the three lowest
  // minerals can now reach the top note within the two-octave limit.
  const voices=secret?ore.sort((a,b)=>ORES[a].pitch-ORES[b].pitch):[[0,1,2],[5,4,6],[8,9,10]][zone]
  const line=secret?[0,4,7,12,16,19,12]:[[0,7,12],[-3,4,12],[-7,3,12]][zone]
  const times=secret?[.06,.21,.36,.51,.66,.96,1.11]:[.12,.42,.72]
  return line.map((key,i)=>{
    const id=voices[i%3]
    const n=note('ore'+id,i===line.length-1?.37:.29,pitch(key-ORES[id].pitch),[-.28,.25,0][i%3],times[i],'music')
    n.shape={attack:.008,hold:.087,release:i===line.length-1?1.24:.44}
    return n
  })
}

export function effectNotes(id: Fx, take = 0, frame?: SoundFrame): Note[] {
  const n = note
  const colour = pitch([0, 2, -2, 1, -1, 3][Math.abs(take) % 6])
  const zone = chamberAt(frame?.depth)
  // On a later dive the entrance shot arrives from the floor below the seal.
  const opening = frame?.scene === 'mine' ? Math.max(0, zone - 1) : zone
  if (id === 'boss' && zone === 1) return [
    layer('brassBreak',.42,.56,0,0,{lowpass:760,release:1.46}),
    layer('ore4',.57,.5,-.29,.031,{bend:-289,slide:.14,hold:.21,release:2.74}),
    layer('ore6',.41,.5,.31,.146,{attack:.12,release:2.05}),
    layer('quench',.34,.73,.51,.21,{offset:.32,highpass:750,release:.97}),
  ]
  if (id === 'boss' && zone === 2) return [
    layer('hushBreak',.48,.6,0,0,{lowpass:1170,release:.87}),
    layer('ore8',.64,.5,0,.029,{bend:431,slide:.11,release:1.56}),
    layer('ore10',.48,.5,.12,.23,{attack:.17,release:2.36}),
    layer('ore11',.27,2,-.22,.44,{attack:.088,release:1.06}),
  ]
  if (id === 'break' && zone === 1) return [
    n('brassBreak',1.01),
    ...fallingMass(zone),
    layer('beat',.32,2.49,.11,.098,{release:.32}),
    layer('anvil',.53,.43,0,.011,{lowpass:780,release:1.48}),
    layer('quench',.64,.76,-.57,.086,{offset:.12,release:1.54}),
    layer('brassBreak',.43,1.43,.67,.22,{highpass:1190,release:.73}),
  ]
  if (id === 'break' && zone === 2) return [
    n('hushBreak',1.09),
    ...fallingMass(zone),
    layer('hushBreak',.89,.55,-.21,.018,{offset:.047,lowpass:2650,release:.17}),
    layer('hurt',.67,.86,0,.002,{lowpass:1060,release:.71}),
    layer('ore8',.49,.5,0,.022,{bend:1170,slide:.068,release:.79}),
    layer('crackle',.38,1.38,-.57,.083,{release:.29}),
  ]
  if (id === 'vista' && opening === 1) return [
    n('brassVista',.91),
    layer('ore4',.29,.5,0,0,{attack:.051,release:.31}),
  ]
  if (id === 'vista' && opening === 2) return [
    n('hushVista',1.02),
    layer('ore11',.4,1,-.41,0,{attack:.021,hold:.21,release:2.16}),
    layer('ore4',.29,2,.41,.3,{attack:.064,release:1.99}),
    layer('ore0',.32,2,0,.6,{attack:.04,release:2.57}),
  ]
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
        layer('beat', .59, 1.94, 0, .008, {hold:.046,release:.34,bend:340,slide:.025}),
        layer('bass', .37, .66, 0, .019, {lowpass:650,release:.35,bend:235,slide:.031}),
        layer('rock', .42, .49, .11, .012, {offset:.081,lowpass:1240,release:.42}),
        layer('whoosh',.27,1.56,0,.032,{offset:.091,lowpass:870,hold:.061,release:.41}),
        layer('anvil', .24, rate * .997, -.85, .127, { steel:true, lowpass:2860, attack:.019, release:1.86 }),
        layer('anvil', .16, rate * 1.007, .79, .243, { steel:true, lowpass:2010, attack:.043, release:2 }),
      ]
      if (strike === 0) hits.push(layer('hammer',.25,1.16,.07,.026,{highpass:1080,hold:.027,release:.18}))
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
    case 'hit': return [
      n('hammer',.59,.93*colour),
      layer('beat',.39,1.92*colour,0,.01,{bend:275,slide:.016,release:.26}),
    ]
    case 'rock': return [
      layer('beat',.43,1.93,0,.004,{bend:339,slide:.029,release:.3}),
      layer('hammer',.29,.71*colour,0,0,{lowpass:1810,release:.19}),
      layer('rock',.75,.85*colour,.04,.011,{offset:.079,lowpass:5940,release:.52,hold:.133}),
      layer('rock',.29,1.28*colour,take%2?.43:-.43,.123,{offset:.083,lowpass:3300,release:.3}),
    ]
    case 'resonant': return [
      layer('hammer',.55,1.13,0,0,{highpass:800,release:.32}),
      layer('beat',.39,2.12,0,.006,{bend:198,slide:.017,release:.31}),
      layer('crackle',.34,1.13,.06,.015,{release:.28}),n('shimmer',.27,1.26,0,.046),
    ]
    case 'flawless': return [n('ore2',.56,2), n('ore0',.5,4,.18,.09), n('shimmer',.55,1,.11,.16)]
    case 'monster': {
      // A distinct intake of air precedes the silhouette. Short pairs carry in mono.
      switch(frame?.shade){
        case 1:return [n('static',.23,1.61),n('static',.21,1.38,0,.123),n('hurt',.27,1.2)]
        case 2:return [layer('whoosh',.42,1.51,0,0,{bend:-610,slide:.31,release:.52}),n('hurt',.31,.69,0,.161)]
        case 3:return [n('rock',.39,.64),layer('hammer',.28,.59,0,.13,{lowpass:1100,release:.28})]
        case 4:return [layer('static',.29,.71,0,0,{bend:760,slide:.39,release:.48}),n('hurt',.41,.78,0,.05)]
        case 5:return [0,1,2].map(i=>layer('hurt',.28,.67+i*.16,0,.14*i,{lowpass:1350,release:.4}))
        default:return [n('hurt',.39,.71)]
      }
    }
    case 'hurt': return [n('hurt',.89), n('static',.29,.87)]
    case 'kill': return [n('hurt',.54,1.48), n('crackle',.68,.83,.08,.08), n('coin',.74,.84,0,.24)]
    case 'low': return [
      n('low',.98,1.03),
      layer('breath',.52,.82,0,.024,{offset:.36,lowpass:3310,attack:.033,hold:.31,release:.71}),
      layer('low',.54,1.69,0,.174,{highpass:112,hold:.04,release:.29}),
      layer('static',.16,1.02,-.18,.029,{lowpass:2590,release:.36}),
      layer('hurt',.38,.68,.18,0,{lowpass:505,release:.73}),
    ]
    case 'collapse': return [n('rock',.68,.56), n('hurt',.61,.67), n('bass',.38,.55)]
    case 'return': return [n('whoosh',.49,1.24),...homeward(frame)]
    case 'trade': return [n('coin',.83,colour), n('tick',.57,.68,-.14,.25)]
    case 'upgrade': return [n('coin',.82), n('ore1',.51,2,0,.155), n('ore2',.42,2,.15,.28)]
    case 'bellows': return [n('breath',.47,1.83), n('beat',.56,.79)]
    case 'hammer': return [
      layer('hammer',.76,colour,0,0,{highpass:810,release:.46}),
      layer('anvil',.22,colour * 1.09,-.11,.014,{steel:true,highpass:1540,release:.65}),
      n('beat',.47,.82),
    ]
    case 'miss': return [n('tick',.63,.56), n('rock',.31,.74)]
    case 'quench': return [
      n('quench',.97),
      layer('brassBreak',.39,.76,.27,.086,{offset:.129,attack:.073,highpass:1490,lowpass:6710,hold:.153,release:.83}),
      layer('breath',.32,.72,-.21,.133,{offset:.3,attack:.22,lowpass:3900,hold:.157,release:.62}),
    ]
    case 'birth': return [n('birth',.86)]
    case 'boss': return [
      layer('hurt',.54,.56,0,0,{lowpass:660,release:1.23}),
      layer('crackle',.52,.59,.26,.06,{release:.62}),
      layer('ore3',.52,.5,-.11,.055,{attack:.19,bend:-270,slide:.13,release:2.4}),
      layer('vista',.42,.62,0,.096,{offset:.27,attack:.12,release:3.8,lowpass:940}),
    ]
    case 'break': return [
      n('break',1.03), ...fallingMass(zone),
      layer('brassBreak',.5,.52,0,.018,{offset:.026,lowpass:2560,hold:.13,release:.67}),
      layer('rock',.71,.48,0,.077,{offset:.083,lowpass:1580,release:.78}),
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
