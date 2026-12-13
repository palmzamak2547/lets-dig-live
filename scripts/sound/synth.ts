/**
 * Original, deterministic offline rescue bank. No instruments, samples or TTS
 * assets are bundled. Paid bakes replace the matching IDs one at a time.
 */
import { writeFile } from 'node:fs/promises'
import { catalog, type SoundSpec } from './catalog.ts'

const SR = 48_000
const tau = Math.PI * 2
const note = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const cap = (n: number) => Math.max(0, Math.min(1, n))
const ease = (n: number) => cap(n) ** 2 * (3 - 2 * cap(n))
const round = Math.round
const { sin, cos, exp } = Math
type Voice = { speaker: 'echo' | 'kubit' | 'spirit', text: string, lang: 'th' | 'en' }

type Tone = {
  attack?: number
  pan?: number
  decay?: number
  bend?: number
  bendTime?: number
  vibrato?: number
  phase?: number
  tail?: number
}

class Studio {
  private seed = 2166136261
  readonly left: Float32Array
  readonly right: Float32Array
  readonly loop: boolean
  constructor(name: string, seconds: number, loop = false) {
    for (const ch of name) this.seed = Math.imul(this.seed ^ ch.charCodeAt(0), 16777619)
    this.left = new Float32Array(round(SR * seconds))
    this.right = new Float32Array(this.left.length)
    this.loop = loop
  }

  dice = () => {
    let n = this.seed += 0x6d2b79f5
    n = Math.imul(n ^ n >>> 15, n | 1)
    n ^= n + Math.imul(n ^ n >>> 7, n | 61)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }

  /** Circular overlap-add carries the previous phrase's tail over a loop joint. */
  add(at: number, length: number, pan: number, sample: (seconds: number) => number) {
    const left = cos((pan + 1) * Math.PI / 4)
    const right = sin((pan + 1) * Math.PI / 4)
    const end = this.left.length
    let out = round(SR * at)
    if (this.loop) out = ((out % end) + end) % end
    const n = round(SR * length)
    for (let i = 0; i < n; i++, out++) {
      if (out >= end) {
        if (!this.loop) break
        out = 0
      }
      const value = sample(i / SR)
      if (out >= 0) {
        this.left[out] += value * left
        this.right[out] += value * right
      }
    }
  }

  /** Decaying modes can bend continuously from an initial offset in hertz. */
  tone(at: number, hz: number, length: number, level: number, opt: Tone = {}) {
    const {
      pan = 0, attack = .002, decay = length / 5, bend = 0, bendTime = .025,
      vibrato = 0, phase = 0, tail = Math.min(.12, length * .23),
    } = opt
    const d = 1 / decay
    this.add(at, length, pan, t => {
      const sweep = bend ? bend * bendTime * (1 - exp(-t / bendTime)) : 0
      const drift = vibrato ? vibrato * sin(29 * t) : 0
      const e = ease(t / attack) * exp(-t * d) * ease((length - t) / tail)
      return level * e * sin(tau * (hz * t + sweep) + phase + drift)
    })
  }

  /** Constant-skirt band-pass noise, with slow breath or sharp grain envelopes. */
  noise(at: number, hz: number, q: number, length: number, level: number,
    attack = .002, decay = length / 5, pan = 0) {
    const angle = tau * hz / SR
    const alpha = sin(angle) / (2 * q)
    const b = alpha / (1 + alpha)
    const a = 2 * cos(angle) / (1 + alpha)
    const c = (1 - alpha) / (1 + alpha)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    const scale = level / Math.sqrt(b / 3)
    this.add(at, length, pan, t => {
      const x = this.dice() * 2 - 1
      const y = b * (x - x2) + a * y1 - c * y2
      x2 = x1; x1 = x; y2 = y1; y1 = y
      const e = ease(t / attack) * exp(-t / decay) * ease((length - t) / (length * .25))
      return y * e * scale
    })
  }

  strike(at: number, hz: number, level: number, pan = 0, duration = 1) {
    this.tone(at, hz, duration, level, { pan, bend: hz * .045, bendTime: .008 })
    this.tone(at, hz * 2.004, duration * .73, level * .32, { pan })
    this.tone(at, hz * 3.764, duration * .37, level * .17, { pan })
    this.noise(at, 2050, .85, .026, .12 * level, .0008, .005, pan)
  }

  drum(at: number, hz: number, level: number, length: number, pan = 0) {
    this.tone(at, hz, length, level, { pan, bend: hz * 2.2, bendTime: .013 })
    this.tone(at, hz * 1.93, length * .65, level * .57, { pan, bend: 80, bendTime: .018 })
    this.noise(at, hz * 8, 1.2, .066, level * .27, .0008, .015, pan)
  }

  mist(at: number, freq: number, duration: number, level: number, pan: number, bright = false) {
    const attack = Math.min(.51, duration * .31)
    for (const [ratio, power] of [[1, 1], [2, .31], [3, bright ? .27 : .11], [4, bright ? .16 : .054]]) {
      for (const side of [-1, 1]) {
        const drift = (15 + this.dice() * 13) / 10000
        const p = pan * .55 + side * .41
        const phase = this.dice() * tau
        const hz = freq * ratio * (1 + side * drift)
        this.tone(at, hz, duration, level * power * .67, {
          attack, decay: duration * .88, tail: duration * .47, phase, pan: p, vibrato: .05 + .11 * this.dice(),
        })
      }
    }
  }

  /** A low horn whose upper harmonics open as the player leans into the note. */
  horn(at: number, midi: number, length: number, level: number, pan: number, stopped = false) {
    const hz = note(midi)
    const attack = stopped ? .135 : .32
    const voice = stopped ? [1,.48,.67,.51,.39,.21,.08] : [1,.67,.46,.22,.16,.07,.045]
    const slide = this.dice() * .02 + .016
    for (const [i, amp] of voice.entries()) {
      const f = hz * (i + 1)
      this.tone(at, f, length, level * amp, {
        attack: attack * (1 + i * .44), bend:-slide*f, bendTime:.097, decay:length * 1.3,
        pan, phase:i * .19, tail:length * (.33 + i * .032), vibrato:.043 * (i + 1),
      })
    }
    this.noise(at, hz * 3, 3.4, length, level * .088, attack * .5, length * .8, pan)
  }

  glitter(at: number, length: number, count: number, level: number) {
    for (let i = 0; i < count; i++) {
      const t = length * (i + .45 * this.dice()) / count
      const offset = [0, 2, 4, 7, 9][Math.floor(this.dice() * 5)]
      const hz = note(72 + offset + round(2 * i / count) * 12)
      this.tone(at + t, hz, .18 + this.dice() * .96, level * (.25 + this.dice()) * (1 - .84 * t / length), {
        pan: this.dice() * 1.84 - .92, attack: .003, bend: hz * -.025, bendTime: .031,
      })
    }
  }

  /** Soft clipping leaves headroom for the bake's measured bus loudness pass. */
  wav() {
    const n = this.left.length
    const out = Buffer.allocUnsafe(44 + 4 * n)
    out.write('RIFF'); out.writeUInt32LE(out.length - 8, 4); out.write('WAVEfmt ', 8)
    out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22)
    out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34)
    out.write('data', 36); out.writeUInt32LE(4 * n, 40)
    let peak = 1e-8
    for (let i = 0; i < n; i++) {
      const fade = this.loop ? 1 : ease((n - 1 - i) / Math.min(n * .1, SR * .075))
      this.left[i] *= fade; this.right[i] *= fade
      peak = Math.max(peak, Math.abs(this.left[i]), Math.abs(this.right[i]))
    }
    for (const [ch, data] of [this.left, this.right].entries()) {
      let mean = 0
      for (let i = 0; i < n; i++) {
        data[i] = Math.tanh(data[i] * 1.1 / peak)
        mean += data[i]
      }
      mean /= n
      for (let i = 0; i < n; i++) out.writeInt16LE(round((data[i] - mean) * 32767), 44 + 4 * i + ch * 2)
    }
    return out
  }
}

function ore(s: Studio, i: number, hz: number, length: number) {
  const attack = [.0017, .0028, .011, .018, .002, .004, .037, .016, .005, .019, .119, .033][i]
  // Each mode specifies a frequency ratio, amplitude and relative lifetime.
  // No pitch bend on the fundamental. The tuner sees the same note we play.
  const partials = [
    [[1,1,1],[2.011,.29,.58],[3.97,.18,.74],[6.54,.22,.25],[9.12,.1,.19],[12.81,.045,.14]],
    [[1,1,1],[2,.48,.66],[3.005,.31,.48],[4.03,.24,.45],[5.44,.19,.24],[8.9,.14,.17],[11.23,.06,.22]],
    [[1,1,1],[1.996,.23,.85],[3,.11,.55],[4.01,.09,.8],[7.08,.067,.44]],
    [[1,1,1],[1.009,.22,.62],[2.003,.16,.81],[3.017,.14,.76],[4.17,.19,.5],[6.303,.21,.3],[8.999,.08,.72]],
    [[1,1,1],[2.006,.37,.83],[2.385,.34,.68],[3.016,.36,.55],[4.21,.25,.47],[5.61,.35,.28],[8.83,.25,.17]],
    [[1,1,1],[1.998,.14,.36],[2.994,.49,.66],[5.04,.27,.48],[7.1,.21,.23]],
    [[1,1,1],[2.002,.38,.79],[3,.105,.63],[6,.042,.45]],
    [[1,1,1],[2,.54,.86],[3,.34,.81],[4,.34,.68],[5,.31,.7],[6,.17,.51],[7,.1,.45],[9,.09,.49]],
    [[1,1,1],[2.73,.17,.33],[4.08,.32,.55],[7.657,.13,.21],[11.8,.16,.19]],
    [[1,1,1],[2,.15,.68],[3.014,.42,.55],[5.03,.11,.37],[8.5,.07,.2]],
    [[1,1,1],[1.995,.19,.84],[2.009,.19,.84],[4,.076,.8],[6.012,.085,.75]],
    [[1,1,1],[2.001,.24,.92],[3,.21,.88],[4.006,.07,.71],[7,.073,.67],[10.005,.055,.55]],
  ][i]
  for (const [ratio, level, sustain] of partials) {
    const partial = ratio > 1
    const pan = partial ? s.dice() * .64 - .32 : 0
    const duration = length * sustain
    s.tone(0, hz * ratio, duration, level, {
      attack: partial ? attack * .78 : attack, decay: duration / 4.1, pan,
      bend: partial ? hz * .027 : 0, phase: partial ? s.dice() * tau : 0,
    })
  }
  s.noise(0, [4200,1800,1150,840,2400,740,1310,955,403,3290,630,2200][i], 2.1, .12,
    i < 8 ? .078 : .022, .001, .017)
  if (i === 2) {
    s.noise(.008, hz * 2, 8, 1.68, .035, .052, .29)
    s.tone(.055, hz * 4, .47, .073, { attack:.045, bend: -hz * 1.9, bendTime: .032 })
  }
  if (i === 3) {
    s.noise(.028, hz * 3, 11, 2.08, .037, .09, .42)
    s.glitter(.1, 1.48, 13, .039)
  }
  if (i === 4) {
    s.strike(.008, hz * 3.92, .32, .21, .58)
    s.tone(.069, hz * 2.019, 2.87, .29, { attack:.061, decay:.81, pan:-.31 })
    s.noise(0, 3640, .81, .112, .19, .0006, .008)
  }
  if (i === 5) {
    s.drum(0, hz * .55, .31, .137)
    s.tone(.004, hz * 2, .46, .55, { bend:hz * .86, bendTime:.034, decay:.091 })
    s.strike(.12, hz * 3, .18, -.22, .41)
  }
  if (i === 6) {
    s.noise(0, hz * 4, 2.6, .55, .15, .015, .12)
    s.noise(.062, hz * 2, 13, 1.67, .082, .17, .6)
    s.tone(.05, hz * 2, 1.72, .41, { attack:.046, bend:-hz*.91, bendTime:.061, vibrato:.21 })
  }
  if (i === 7) {
    for (const t of [.061,.32]) {
      s.noise(t, 1760, 3.8, .38, .1, .022, .09)
      for (let k = 2; k <= 9; k++) s.tone(t, hz * k, .52, .56 / k,
        { bend:hz * -.086 * k, bendTime:.046, attack:.043, decay:.145, phase:k * .57 })
    }
  }
  if (i === 8) {
    s.drum(0, hz / 2, .45, .23)
    s.tone(0, hz * 2, .6, .29, { bend:248, bendTime:.022, attack:.002 })
    s.noise(.255, 326, 2.8, .17, .056, .008, .05)
  }
  if (i === 9) {
    for (let n = 0; n < 45; n++) {
      const t = s.dice() ** 2 * .38
      s.noise(t, 1400 + s.dice() * 3450, 7, .034, .09 / (1 + t * 7), .001, .009, s.dice() - .5)
    }
    s.tone(.121, hz * 2, .84, .31, { attack:.23, decay:.62, tail:.55, bend:-101, bendTime:.12 })
  }
  if (i === 10) {
    s.tone(0, hz * 3, .78, .39, { attack:.49, decay:1.8, tail:.24, bend:-113, bendTime:.23 })
    s.strike(.506, hz * 4, .15, .11, 1.72)
    s.noise(.062, hz * 4, 6.4, .52, .047, .41, .95)
  }
  if (i === 11) {
    for (const [k, ratio] of [2,3,4,6,8].entries()) {
      const amp = .39 / (1 + k * .37)
      s.tone(.094 * k, hz * ratio, 2 - k * .17, amp,
        { attack:.035, bend:hz * -.17, bendTime:.021, vibrato:.044, pan:(k%2 ? .25 : -.25) })
      s.tone(.58 + k * .072, hz * ratio, 1.98, amp * .27, { attack:.09, decay:.69, pan:.22 })
    }
  }
}

/** Eight-bar circular orchestration. Percussion and bag tones use the game's clock. */
function score(s: Studio, id: string) {
  const chords: Record<string, number[][]> = {
    surfaceBed: [[36,48,55,64,71],[33,48,55,64,72],[29,48,57,64,67],[31,50,55,60,69]],
    mineBed: [[36,43,55,62,72],[33,48,55,64,71],[29,48,55,60,69],[31,43,55,62,65]],
    forgeBed: [[36,43,55,62],[36,45,55,64],[36,41,55,65],[36,43,50,59]],
    bossBed: [[24,36,43,51,62],[24,36,44,55,63],[29,36,41,51,65],[31,38,43,50,59]],
  }
  const orchestration = chords[id]
  const brass = id === 'bossBed' || id === 'forgeBed'
  for (let i = 0; i < 4; i++) {
    const voices = orchestration[i]
    for (let v = 0; v < voices.length; v++) {
      const t = i * 4.8 + .1 * v
      const level = [.44,.26,.21,.12,.07][v]
      const hz = note(voices[v])
      s.mist(t, hz, 7.43, level, v % 2 ? .6 : -.25, brass)
      if (v === 0) s.tone(t, hz, 6.25, .29, { attack: .75, decay: 7.1, tail: 1.89 })
    }
    // A slow, asymmetric breath under each chord resists the mechanical grid.
    s.noise(i * 4.8, brass ? 295 : 510, 4, 6.57, .055, 1.72, 4.86, .44 * (-1) ** i)
    if (id === 'surfaceBed' || id === 'mineBed') {
      const phrase = id === 'surfaceBed' ? [72,79,76,74,71,67,69,74] : [79,74,71,76,72,69,67,62]
      for (let j = 0; j < 2; j++) {
        const start = i * 4.8 + (j === 0 ? 1.2 : i % 2 ? 3.3 : 3.6)
        const hz = note(phrase[i * 2 + j])
        s.tone(start, hz, 3.87, .102, { attack: .043, decay: .93, pan: j ? .46 : -.59 })
        s.tone(start, hz * 2.005, 1.95, .03, { attack: .014, decay: .32, pan: j ? -.66 : .51 })
      }
    }
    if (id === 'bossBed') {
      for (let j = 0; j < 8; j++) {
        const hz = note(voices[j % 2] + 12)
        s.tone(i * 4.8 + j * .6, hz, 1.8, j % 2 ? .19 : .32,
          { attack:.17, decay:.48, tail:1.1, pan: (j % 2 ? -.1 : .1), vibrato:.17 })
      }
    }
  }
}

function atmosphere(s: Studio, cave: boolean) {
  for (let i = 0; i < 4; i++) {
    const pan = (i % 2 ? -.63 : .63)
    const at = i * 2.4
    s.noise(at, cave ? 124 : 76, 1.24, 7.4, cave ? .34 : .4, 2, 6.8, pan)
    s.noise(at, cave ? 692 : 364, 2.1, 6.5, .12, 2.17, 7.8, -pan)
    s.noise(at + .78, cave ? 1742 : 2050, 1.54, 6, .043, 1.82, 3.7, pan)
    const f = note([36,43,48,55][i])
    s.noise(at, f, 21, 8.3, .26 - i * .05, 2, 6.3, -pan)
    if (cave) {
      const atDrop = at + s.dice() * 2
      for (let echo = 0; echo < 4; echo++) {
        s.tone(atDrop + echo * .19, f * 5.2, .36, .17 * .57 ** echo,
          { attack:.007, decay:.039, bend: -f * 2.5, bendTime:.022, pan:pan * (-1) ** echo })
      }
    } else {
      for (let n = 0; n < 22; n++) {
        const atPop = at + s.dice() * 2.4
        s.noise(atPop, 1000 + 2400 * s.dice(), 1.7, .03, .06 + s.dice() * .15, .0005, .004, s.dice() * 2 - 1)
      }
    }
  }
}

/** Brass Deeps. A pump organ keeps blowing through the turning of the gears.
 * The horns on opposite banks answer in 3+3+2, then in octaves at the seal.
 */
function brassScore(s: Studio, boss: boolean) {
  const voices = boss
    ? [[35,42,54,59,61],[35,43,52,55,59],[35,40,52,54,55],[35,42,54,58,61]]
    : [[38,45,54,57,64],[35,42,50,54,61],[31,38,47,57,62],[33,40,50,57,59]]
  for (const [bar, [bass, fifth, middle, call, answer]] of voices.entries()) {
    const t = 4.8 * bar
    const side = bar % 2 ? -.54 : .54
    for (const [v, midi] of [bass, fifth, middle].entries()) {
      const hz = note(midi)
      const power = [.44,.26,.21][v]
      for (const odd of [1,3,5]) {
        s.tone(t + v * .066, hz * odd, 5.79, power / odd, {
          attack:.68, decay:6.47, tail:1.62, pan:(v - 1) * .29, phase:bar * .48, vibrato:.17,
        })
      }
      s.noise(t, hz * 2, 11, 5.62, power * .067, .57, 5.1, side)
    }
    if (boss) {
      s.horn(t, bass + 12, 3.72, .4, side, true)
      s.horn(t + .36, fifth + 12, 2.83, .28, -side, true)
      s.horn(t + 1.8, call, 2.84, .17, side)
      s.horn(t + 2.4, answer, 2.81, .22, -side)
      s.horn(t + 3.6, bass, 2.73, .55, .02, true)
    } else {
      s.horn(t + .06, call - 12, 2.65, .32, -side)
      s.horn(t + 1.8, call, 1.96, .19, side)
      s.horn(t + 3.6, answer, 1.87, .18, -side)
    }
  }
}

/** Hush. Dry bow hair, slow-beating strings and one breath inside the helmet.
 * The two strings diverge in the boss variation and reunite before the wrap.
 */
function hushScore(s: Studio, boss: boolean) {
  const roots = boss ? [41,39,41,39] : [41,44,46,39]
  const air = boss ? [48,47,48,55] : [60,63,58,53]
  for (const [i, midi] of roots.entries()) {
    const at = i * 4.8
    const hz = note(midi)
    const side = i % 2 ? -.21 : .21
    const length = boss ? 5.04 : 3.92
    const tension = boss ? [1,3,5,.42][i] : .36
    for (const part of [1,2,3,5]) {
      const amp = (part === 1 ? 1 : (boss ? .8 : .51) / part)
      const f = hz * part
      s.tone(at, f, length, amp * .63, {
        attack:.39, decay:3.7, tail:1.76, phase:part * .4, pan:-side,
      })
      s.tone(at + .17, f + tension * part, length, amp * .39, {
        attack:.61, decay:2.42, tail:1.56, pan:side, bend:-tension*part, bendTime:.4,
      })
      s.noise(at, f, 8, 3.91, amp * .049, .27, 2.1, side)
    }
    const vessel = note(air[i])
    const start = at + (i % 2 ? 2.1 : 2.7)
    s.noise(start, vessel * 2, 5.6, 1.51, .058, .44, 1.14, -side)
    s.tone(start, vessel, 2.26, .26, { attack:.51, decay:1.1, tail:1.09, pan:-side, vibrato:.13 })
    if (boss) {
      s.tone(at, hz * .5, 4.98, .41, { attack:.22, decay:3.9, tail:1.4 })
      s.tone(at + .6, vessel * 2, 3.69, .13,
        { attack:1.97, decay:5.2, tail:1.41, bend:-hz*.57, bendTime:.78, pan:side })
    }
  }
}

function brassCave(s: Studio) {
  for (let i = 0; i < 4; i++) {
    const t = 2.4 * i
    const side = i % 2 ? -.72 : .72
    // The slow flow of the waterfall and the irregular hiss of the valves.
    s.noise(t, 106, .95, 6.77, .43, 2.12, 7.3, side)
    s.noise(t, 338, .64, 5.6, .26, 1.39, 4.85, -side)
    s.noise(t, note(38 + (i % 2) * 7), 26, 7.1, .26, 2.1, 6.84, -side)
    s.noise(t + s.dice() * 2.16, 1640, .84, 1.6, .116, .089, .5, side)
    s.noise(t + .74, 817, 3.2, 2.37, .061, .61, 1.5, -side)
    for (let j = 0; j < 7; j++) {
      const tooth = t + .61 + j * .088
      const level = .17 / (1 + .39 * j)
      s.tone(tooth, 127 + s.dice() * 10, .23, level, { attack:.002, bend:121, bendTime:.014, pan:side })
      s.noise(tooth, 1800, 1.8, .082, level * .59, .001, .015, side)
    }
  }
}

function hushCave(s: Studio) {
  for (let i = 0; i < 4; i++) {
    const t = 2.4 * i
    const side = i % 2 ? -.32 : .32
    s.noise(t, 101, 2.7, 6.42, .31, 1.92, 5.13, side)
    s.noise(t, 278, 3.4, 5.26, .114, 1.8, 4.82, -side)
    const rustle = t + .36 + .89 * s.dice()
    s.noise(rustle, 698, 1.8, .88, .13, .14, .41, side)
    for (let n = 0; n < 16; n++) {
      const time = s.dice() * .5
      s.noise(rustle + time, 460 + s.dice() * 1920, 2.1, .065, .063, .004, .019, side)
    }
  }
}

function brassBreak(s: Studio) {
  s.drum(0, 73, 1.42, 1.42)
  s.noise(.002, 701, .84, .72, .48, .002, .11)
  for (const side of [1,-1]) {
    // A fractured bell drifts into two pitches, each half falling away.
    const at = side > 0 ? 0 : .071
    for (const [i, ratio] of [1,2.03,2.39,3.01,4.11,5.78,7.2,10.41].entries()) {
      const hz = note(50) * ratio * (1 + side * .042)
      s.tone(at, hz, 2.6, .64 / (1 + i * .33),
        { decay:.64, bend:hz * .18, bendTime:.12, pan:side * .43, phase:s.dice() * tau })
    }
    s.noise(.091, 1690, .77, 2.31, .23, .13, .62, side * .71)
    for (let i = 0; i < 28; i++) {
      const t = s.dice() ** 2 * 1.79
      s.strike(t, 520 + s.dice() * 2320, .14 / (1 + t), side * s.dice(), .32)
    }
  }
}

function hushBreak(s: Studio) {
  s.drum(.002, 83, 1.15, .47)
  s.noise(0, 235, .68, .41, .57, .019, .079)
  s.noise(.024, 3150, .88, .151, .26, .002, .024)
  for (const hz of [67,131,262,322,531,744]) {
    s.tone(0, hz, .69, .62, { bend:hz * 4, bendTime:.058, decay:.11, phase:s.dice() * tau })
  }
  for (let i = 0; i < 40; i++) {
    const t = .11 + s.dice() ** 2 * .54
    s.noise(t, 510 + s.dice() * 3940, 4.3, .043, .12 / (1 + t), .001, .006, s.dice() * 2 - 1)
  }
  s.tone(.154, note(41), 2.13, .29, { attack:.034, decay:.36, bend:83, bendTime:.099 })
}

function hushVista(s: Studio) {
  // The first stratum's glass fifth, a brass answer, then the high light.
  s.tone(0, note(79), 4.37, .42, { attack:.16, decay:1.27, vibrato:.042 })
  for (const [i, midi] of [36,43,52,55,60,64,67,74].entries()) {
    const t = .24 + i * .095
    const side = i % 2 ? -.54 : .54
    const amp = .49 / (1 + i * .32)
    s.mist(t, note(midi), 5.53 - t, amp, side)
    if (i < 4) s.horn(t, midi, 5.47 - t, amp * .82, -side)
  }
  for (const [i, midi] of [72,76,79,84,91].entries()) {
    s.strike(.87 + i * .162, note(midi), .29 - .03 * i, .26 * (-1) ** i, 3.27)
  }
  s.glitter(1.48, 2.9, 42, .108)
}

function effect(s: Studio, item: SoundSpec) {
  const { id, seconds } = item
  if (item.hz) return ore(s, Number(id.slice(3)), item.hz, seconds)
  if (item.loop) {
    if (id === 'brassBed' || id === 'brassBossBed') return brassScore(s, id === 'brassBossBed')
    if (id === 'hushBed' || id === 'hushBossBed') return hushScore(s, id === 'hushBossBed')
    if (id === 'brassCave') return brassCave(s)
    if (id === 'hushCave') return hushCave(s)
    if (item.bus === 'music') return score(s, id)
    return atmosphere(s, id === 'cave')
  }
  switch (id) {
    case 'brassBreak': return brassBreak(s)
    case 'hushBreak': return hushBreak(s)
    case 'brassVista':
      for (const [i, ratio] of [1,2.04,2.37,3.04,4.13,5.76].entries()) {
        const f = note(38) * ratio
        s.tone(0, f, .78, .74 / (1 + i * .33),
          { bend:f * .29, bendTime:.14, attack:.014, decay:.53, tail:.13 })
      }
      s.noise(.04, 707, 1.24, 1.41, .16, .47, .38)
      break
    case 'hushVista': return hushVista(s)
    case 'anvil': {
      s.drum(0, 65.4, 1.15, 1.4)
      s.noise(0, 1650, .74, .195, .42, .0011, .024)
      s.noise(.006, 255, 1.48, 1.82, .21, .027, .34)
      s.noise(.017, 4450, 1.2, .38, .127, .002, .046)
      for (const [frequency, level, decay] of [
        [130.8,.69,.48],[261.63,.57,.9],[393.2,.29,.51],[523.6,.42,1.04],
        [706.7,.21,.66],[930,.19,.58],[1164,.14,.34],[1570,.23,1.24],
        [1987,.132,.32],[2416,.16,.28],[3143,.111,.39],[3985,.072,.21],[5148,.069,.15],
      ]) {
        const p = (s.dice() - .5) * .51
        s.tone(.001, frequency, 3.79, level, {
          attack: .0018, decay, pan: p, bend: frequency * .013, bendTime: .031, phase: s.dice() * tau,
        })
        s.tone(.032, frequency * 1.0026, 3.7, level * .3, { pan: -p * 3, attack: .083, decay: decay * 1.3 })
      }
      for (let i = 0; i < 4; i++) {
        const t = .092 + .123 * i
        s.strike(t, 523, .079 * .59 ** i, i % 2 ? .69 : -.73, 1.27)
        s.noise(t, 591, 1, .61, .067 * .7 ** i, .03, .104, i % 2 ? -.74 : .77)
      }
      break
    }
    case 'ping': {
      s.drum(.025, 98, .36, 1.96)
      s.noise(0, 950, .64, 1.72, .13, .058, .35)
      for (let i = 0; i < 6; i++) {
        const t = i * .235
        const pan = i % 2 ? -.42 : .42
        const amp = .59 ** i
        s.tone(t, 784, 1.38, .47 * amp, { attack: .008, bend: -420, bendTime: .017, pan })
        s.tone(t + .067, 1046.5, 1.89, .36 * amp, { attack: .018, bend: 280, bendTime: .025, pan: -pan })
        s.tone(t + .11, 392, 1.76, .4 * amp, { attack: .056, bend: 196, bendTime: .037, pan: pan * .25 })
      }
      s.tone(.064, 130.8, 2.72, .42, { bend: 784, bendTime: .097, attack:.017, decay:.47 })
      s.glitter(.126, 1.5, 18, .039)
      break
    }
    case 'low':
      s.drum(0, 81, .8, .41); s.drum(.189, 98, .61, .36)
      s.noise(.04, 146, 4, .48, .16, .048, .123)
      break
    case 'quench':
      s.drum(0, 78, .84, .94)
      s.strike(0, 587.33, .35, 0, .86)
      for (let i = 0; i < 7; i++) {
        s.noise(i * .035, 650 + i * 580, 1.46, 1.42 - i * .04,
          .24 / (1 + i * .29), .026 + i * .047, .51, (.33 * i - .99))
      }
      for (let i = 0; i < 89; i++) {
        const t = .048 + s.dice() * 1.26
        const hz = 88 + s.dice() * 1345
        s.tone(t, hz, .12, .14 / (1 + t), { pan: s.dice() * 2 - 1, bend: -hz * .58, bendTime: .029 })
      }
      break
    case 'birth':
      s.tone(0, 1046.5, 2.16, .51, { attack: .032, bend: -898, bendTime: .048 })
      for (const [i, midi] of [48,55,60,64,67,74,79,84].entries()) {
        s.mist(i * .037, note(midi), 3.3, .38 / (1 + i * .42), (i % 2 ? -.79 : .79))
        s.strike(.054 + i * .068, note(midi + 12), .26 / (1 + i * .24), i * .21 - .7, 2.25)
      }
      s.noise(.03, 1380, 1, 2.67, .1, .16, .61)
      s.glitter(.265, 1.93, 35, .097)
      break
    case 'break':
      s.drum(0, 53, 1.67, 2.86)
      s.drum(.11, 77, .66, 1.9)
      s.noise(0, 85, 1.32, 3.2, .62, .046, .82)
      s.noise(0, 795, .9, 1.13, .51, .004, .15)
      s.noise(.005, 3490, 1, 1.86, .33, .007, .31)
      for (let i = 0; i < 138; i++) {
        const t = s.dice() ** 2 * 2.82
        const p = s.dice() * 2 - 1
        s.strike(t, note(44 + s.dice() * 57), .139 * (1.1 - t / 3.1), p, .1 + s.dice() * .51)
        s.noise(t, 401 + s.dice() * 2930, .85, .08, .18 / (1 + t), .0009, .011, p)
      }
      s.glitter(.57, 2.17, 57, .14)
      break
    case 'vista':
      for (const [i, midi] of [36,43,48,55,60,64,67,74,79].entries()) {
        const t = i * .094
        const hz = note(midi)
        s.mist(t, hz, 5.14 - t, .52 / (1 + i * .32), i % 2 ? -.53 : .68, true)
        if (i < 4) {
          for (let k = 1; k < 9; k++) {
            s.tone(t + .62, hz * k, 3.87, .29 / (k * (1 + i * .2)), {
              attack: .57, tail: 1.76, decay: 3.43, bend: -hz * .064 * k, bendTime: .33, vibrato: .064,
            })
          }
        }
      }
      s.strike(.94, 1046.5, .36, .26, 4.13)
      s.glitter(1.08, 2.6, 31, .094)
      break
    case 'rock':
      s.drum(0, 134, .75, .33)
      for (let i = 0; i < 27; i++) {
        const t = s.dice() ** 2 * .56
        const p = s.dice() * .96 - .48
        s.noise(t, 920 + s.dice() * 3100, .69, .087, .19 / (1 + t * 9), .001, .014, p)
        s.tone(t, 190 + s.dice() * 540, .136, .26 / (1 + t * 9), { pan:p, bend:93, bendTime:.003 })
      }
      break
    case 'hammer':
      s.drum(0, 128, .78, .386)
      s.noise(0, 2460, 1.12, .121, .33, .0006, .01)
      for (const [i, hz] of [523.25,1045,1479,2141,3330].entries()) {
        s.tone(0, hz, .93 - .11 * i, .42 / (1 + i * .49), { pan: (i % 2 ? -.21 : .21) })
      }
      break
    case 'beat':
      s.drum(0, 98, .97, .48); s.strike(.001, 392, .21, 0, .16)
      break
    case 'bass':
      for (let i = 1; i <= 8; i++) {
        s.tone(0, 65.406 * i, 1.45, .56 / (i ** .78), {
          attack: .006, bend: 2.3 * i, bendTime: .027, decay: .49 / (1 + i * .17),
        })
      }
      s.noise(.003, 750, 1.7, .13, .03, .002, .019)
      break
    case 'shimmer':
      s.glitter(0, 1.33, 35, .24)
      s.noise(0, 4450, 1.2, 1.62, .067, .17, .34)
      break
    case 'whoosh':
      for (let i = 0; i < 10; i++) {
        s.noise(.049 * i, 2150 * .71 ** i, 1.36, .55, .091 + .033 * i, .16, .15, (i % 2 ? -.58 : .58))
      }
      s.drum(.43, 79, .58, .6)
      break
    case 'hurt':
      s.noise(0, 610, .93, .44, .44, .095, .149)
      s.drum(.12, 72, .82, .49)
      for (let i = 1; i < 7; i++) {
        s.tone(.07, 63 * i, .62, .52 / i, { attack: .005, bend: 247 * i, bendTime: .11, vibrato: .53 })
      }
      break
    case 'breath':
      s.noise(0, 480, 1.34, .81, .27, .21, .48, -.19)
      s.noise(.058, 2040, 1.4, .74, .11, .25, .38, .24)
      s.noise(.648, 745, 1.51, .84, .18, .11, .29, .12)
      s.strike(.63, 772, .127, .08, .06)
      break
    case 'static':
      for (let i = 0; i < 63; i++) {
        s.noise(s.dice() * .8, 680 + s.dice() * 2350, .62, .012 + s.dice() * .068, .11 + s.dice() * .09, .0007, .009)
      }
      break
    case 'crackle':
      for (let i = 0; i < 17; i++) {
        const t = s.dice() ** 3 * .48
        s.noise(t, 1200 + s.dice() * 3810, .95, .051, .14 / (1 + t * 8), .0004, .006, .28 * sin(i))
      }
      s.strike(.003, 2430, .29, 0, .22)
      break
    case 'coin':
      s.strike(0, 1318.51, .54, -.24, .52)
      s.strike(.114, 1567.98, .56, .19, .71)
      s.drum(.232, 242, .26, .17)
      break
    case 'tick':
      s.drum(0, 490, .41, .107)
      s.strike(.002, 1072, .21, .08, .114)
      break
    case 'ui':
      s.strike(0, 783.99, .48, -.08, .34)
      s.tone(.029, 1174.66, .45, .29, { bend: -241, bendTime: .009 })
      break
    default: throw new RangeError('Unscored sound: ' + id)
  }
}

/**
 * An original, wordless register for machines lacking either speech service.
 * Formants convey the character and punctuation. Captions carry the real words.
 */
function vocalise(id: string, voice: Voice) {
  const syl = Math.max(3, Math.min(13, Math.ceil([...voice.text].length / (voice.lang === 'th' ? 3.6 : 4.1))))
  const period = voice.speaker === 'spirit' ? .22 : .156
  const hz = { echo: 262, kubit: 195.998, spirit: 146.83 }[voice.speaker]
  const s = new Studio(id + voice.text, syl * period + .23)
  const contour = [0, 4, 7, 9, 7, 4, 2, 0, 4, 7, 12, 9, 7]
  for (let i = 0; i < syl; i++) {
    const at = i * period + .013 * s.dice()
    const f = hz * 2 ** ((i === syl - 1 ? (voice.text.includes('?') ? 9 : 0) : contour[i]) / 12)
    const [f1, f2] = [[410,1120],[640,1420],[325,2230],[510,1730]][Math.floor(s.dice() * 4)]
    const duration = period * (i === syl - 1 ? 2 : .96 + s.dice() * .22)
    for (let n = 1; n <= 13; n++) {
      const p = (x: number, w: number) => exp(-.5 * ((f * n - x) / w) ** 2)
      const power = .15 / n + .28 * p(f1, 145) + .084 * p(f2, 248)
      s.tone(at, f * n, duration, power, {
        attack: .017, decay: duration * .92, tail: duration * .57, bend: f * n * -.135, bendTime: .023, vibrato: .035,
      })
    }
    if (voice.speaker === 'kubit') s.strike(at, f * 4, .128, 0, .076)
    else s.noise(at, f2, 3, duration, .018, .008, .076)
  }
  return s.wav()
}

export async function synth(id: string, outputWavPath: string, voice?: Voice): Promise<void> {
  if (voice) return writeFile(outputWavPath, vocalise(id, voice))
  const spec = catalog.find(item => item.id === id)
  if (!spec) throw new RangeError('Unknown sample: ' + id)
  const s = new Studio(spec.id, spec.seconds, spec.loop)
  effect(s, spec)
  await writeFile(outputWavPath, s.wav())
}
