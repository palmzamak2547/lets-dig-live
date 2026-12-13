import { clamp } from '../core/dna.ts'
import { acoustics, type Bus, type SoundFrame } from './score.ts'

export type Playing = {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  duration: number
  stop: (fade?: number) => void
}

/** A room response is a filter. There are no free-running oscillators in the game. */
function chamber(ctx: AudioContext, seconds: number, dryDelay: number, colour: number) {
  const length = Math.round(seconds * ctx.sampleRate)
  const delay = Math.round(dryDelay * ctx.sampleRate)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  let seed = 94537
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c)
    let low = 0
    for (let i = delay; i < length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const noise = seed / 2147483648 - 1
      low += (noise - low) * colour
      const u = (i - delay) / (length - delay)
      data[i] = low * Math.min(1, u * 90) * (1 - u) ** 3.8
    }
  }
  const node = ctx.createConvolver()
  node.buffer = impulse
  return node
}

function gain(ctx: AudioContext, value = 1, to?: AudioNode) {
  const node = ctx.createGain()
  node.gain.value = value
  if (to) node.connect(to)
  return node
}

function meter(ctx: AudioContext) {
  const node = ctx.createAnalyser()
  node.fftSize = 512
  const data = new Float32Array(node.fftSize)
  let prior = 0
  return {
    node,
    get level() {
      node.getFloatTimeDomainData(data)
      let power = 0
      for (let i = 0; i < data.length; i++) power += data[i] * data[i]
      prior = Math.max(prior * .81, clamp(Math.sqrt(power / data.length) * 3.8))
      return prior
    },
  }
}

export class Graph {
  readonly ctx: AudioContext
  readonly buses: Record<Bus, GainNode>
  readonly master: GainNode
  readonly output
  readonly voice
  private readonly duck: GainNode
  private readonly world: GainNode
  private readonly width: GainNode
  private readonly mono: GainNode
  private readonly link: BiquadFilterNode
  private readonly crackle: GainNode
  private readonly hall: GainNode
  private readonly cave: GainNode
  private readonly lowPass: BiquadFilterNode
  private readonly rumble: BiquadFilterNode
  private readonly presence: BiquadFilterNode
  private readonly hush: GainNode
  private readonly gate: GainNode
  private readonly goals = new WeakMap<AudioParam, number>()
  private readonly active = new Set<Playing>()
  private recording?: MediaStreamAudioDestinationNode
  private unmute = true

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    this.output = meter(ctx)
    this.voice = meter(ctx)
    this.output.node.connect(ctx.destination)
    this.gate = gain(ctx, 1, this.output.node)

    // Preserve transients, then bound the very occasional overlapping impact.
    const soft = ctx.createWaveShaper()
    const curve = new Float32Array(4097)
    for (let i = 0; i < curve.length; i++) {
      const x = i / 2048 - 1
      const a = Math.abs(x)
      curve[i] = Math.sign(x) * (a < .57 ? a : .57 + .34 * Math.tanh((a - .57) / .34))
    }
    soft.curve = curve
    soft.oversample = '2x'
    soft.connect(this.gate)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -8
    limiter.ratio.value = 14
    limiter.knee.value = 5
    limiter.attack.value = .002
    limiter.release.value = .115
    limiter.connect(soft)
    this.master = gain(ctx, .56, limiter)
    this.hush = gain(ctx, 1, this.master)
    this.presence = ctx.createBiquadFilter()
    this.presence.type = 'peaking'
    this.presence.frequency.value = 1880
    this.presence.Q.value = .83
    this.presence.connect(this.hush)
    this.rumble = ctx.createBiquadFilter()
    this.rumble.type = 'highpass'
    this.rumble.frequency.value = 43
    this.rumble.Q.value = .61
    this.rumble.connect(this.presence)
    this.lowPass = ctx.createBiquadFilter()
    this.lowPass.type = 'lowpass'
    this.lowPass.frequency.value = 19000
    this.lowPass.Q.value = -.86
    this.lowPass.connect(this.rumble)

    // Exact mid/side width interpolation. Centre information survives mono PA.
    const mix = gain(ctx)
    this.width = gain(ctx, 1, this.lowPass)
    this.mono = gain(ctx, 0, this.lowPass)
    this.mono.channelCount = 1
    this.mono.channelCountMode = 'explicit'
    mix.connect(this.width)
    mix.connect(this.mono)
    this.world = gain(ctx, 1, mix)
    this.duck = gain(ctx, 1, this.world)
    this.link = ctx.createBiquadFilter()
    this.link.type = 'lowpass'
    this.link.frequency.value = 13000
    this.link.Q.value = -.6
    this.crackle = gain(ctx, 1, this.voice.node)
    this.link.connect(this.crackle)
    this.voice.node.connect(mix)
    this.buses = {
      music: gain(ctx, 1, this.duck),
      ambience: gain(ctx, 1, this.world),
      effects: gain(ctx, 1, mix),
      voice: gain(ctx, 1, this.link),
      interface: gain(ctx, 1, mix),
    }

    // The two rooms share a predelay-independent return. Ducking and the
    // monster's hole in the mix apply to the reflected score as well.
    const send = gain(ctx)
    this.world.connect(gain(ctx, .6, send))
    this.voice.node.connect(gain(ctx, .54, send))
    this.buses.effects.connect(send)
    this.hall = gain(ctx, .22, mix)
    this.cave = gain(ctx, 0, mix)
    send.connect(chamber(ctx, 2.38, .039, .48)).connect(this.hall)
    send.connect(chamber(ctx, 1.32, .061, .34)).connect(this.cave)
  }

  target(param: AudioParam, value: number, seconds = .06) {
    if (value === this.goals.get(param)) return
    this.goals.set(param, value)
    param.setTargetAtTime(value, this.ctx.currentTime, seconds)
  }

  mute(muted: boolean) { this.unmute = !muted }
  targetVoiceDuck(stage: boolean) { this.target(this.duck.gain, stage ? .29 : .39, .016) }
  volume(name: Bus | 'master', value: number) {
    const node = name === 'master' ? this.master : this.buses[name]
    this.target(node.gain, clamp(value) * (name === 'master' ? .56 : 1), .013)
  }

  mix(frame: SoundFrame, stage: boolean, talking: boolean, focus: number) {
    const ac = acoustics(frame, stage)
    const voice = talking ? stage ? .29 : .39 : 1
    this.target(this.duck.gain, voice * focus, talking || focus < 1 ? .022 : .22)
    this.target(this.world.gain, ac.world, .071)
    this.target(this.hall.gain, ac.inMine ? 0 : ac.wet, .14)
    this.target(this.cave.gain, ac.inMine ? ac.wet : 0, .14)
    this.target(this.width.gain, ac.width)
    this.target(this.mono.gain, 1 - ac.width)
    this.target(this.lowPass.frequency, Math.max(230, ac.cutoff), .043)
    this.target(this.link.frequency, ac.voiceCutoff)
    this.target(this.rumble.frequency, stage ? 73 : 43, .07)
    this.target(this.presence.gain, stage ? 1.4 : .4, .07)
    const breakUp = Math.sin(frame.time * 33.7) * Math.sin(frame.time * 10.89)
    const drop = breakUp > .62 - .49 * ac.weakness ? ac.weakness * .9 : 0
    this.target(this.crackle.gain, 1 - drop, .008)
    const value = this.unmute && !frame.paused ? ac.pressure : 0
    this.target(this.gate.gain, value, value ? .021 : .003)
  }

  /** A short steam exhale, then the audible intake of breath before the name. */
  quench() {
    const now = this.ctx.currentTime
    const p = this.hush.gain
    p.cancelScheduledValues(now)
    p.setValueAtTime(1, now)
    p.setValueAtTime(1, now + .95)
    p.exponentialRampToValueAtTime(.002, now + 1.46)
  }

  wake() {
    const now = this.ctx.currentTime
    const p = this.hush.gain
    p.cancelScheduledValues(now)
    p.setTargetAtTime(1, now, .003)
  }

  play(buffer: AudioBuffer, bus: Bus, amount: number, rate = 1, pan = 0, delay = 0, loop = false, offset = 0): Playing {
    const ctx = this.ctx
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = clamp(rate, .25, 4)
    const level = gain(ctx, amount)
    let spatial: StereoPannerNode | undefined
    source.connect(level)
    if (Math.abs(pan) > .001) {
      spatial = ctx.createStereoPanner()
      spatial.pan.value = clamp(pan, -1, 1)
      level.connect(spatial).connect(this.buses[bus])
    } else level.connect(this.buses[bus])
    const start = ctx.currentTime + Math.max(0, delay)
    const playing: Playing = {
      source, gain: level, start, duration: buffer.duration / source.playbackRate.value,
      stop: (fade = .016) => {
        const now = ctx.currentTime
        level.gain.cancelScheduledValues(now)
        level.gain.setTargetAtTime(0, now, Math.max(.001, fade / 4))
        source.stop(now + fade + .003)
      },
    }
    this.active.add(playing)
    source.onended = () => {
      this.active.delete(playing)
      source.disconnect()
      level.disconnect()
      spatial?.disconnect()
    }
    source.start(start, offset)
    return playing
  }

  stopAll() {
    for (const sound of this.active) sound.stop(.01)
    this.active.clear()
  }

  capture() {
    if (!this.recording || !this.recording.stream.active) {
      this.recording = this.ctx.createMediaStreamDestination()
      this.output.node.connect(this.recording)
    }
    return this.recording.stream
  }

  dispose() {
    this.stopAll()
    this.recording?.stream.getTracks().forEach(track => track.stop())
    if (this.ctx.state !== 'closed') void this.ctx.close()
  }
}
