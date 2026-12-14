import { roomBank } from './room-bank.ts'
import type { Impulses } from './impulse.ts'
import { clamp } from '../core/dna.ts'
import { acoustics, chamberAt, type Bus, type Shape, type SoundFrame } from './score.ts'

export type Playing = {
  bus: Bus
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  duration: number
  stop: (fade?: number) => void
}

function chamber(ctx:AudioContext,channels:Impulses[number]){
  const impulse=ctx.createBuffer(2,channels[0].length,ctx.sampleRate)
  impulse.getChannelData(0).set(channels[0])
  impulse.getChannelData(1).set(channels[1])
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

// Keep the filter history stable when a mono line and a stereo bed overlap.
// Shape a single buffer in its original layout before any spatial panning.
function eq(ctx: AudioContext, channels = 2) {
  const filter = ctx.createBiquadFilter()
  filter.channelCount = channels
  filter.channelCountMode = 'explicit'
  return filter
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
  private readonly effectDuck: GainNode
  private readonly speechSpace: BiquadFilterNode
  private readonly world: GainNode
  private readonly width: GainNode
  private readonly mono: GainNode
  private readonly link: BiquadFilterNode
  private readonly crackle: GainNode
  private readonly hall: GainNode
  private readonly cave: GainNode
  private readonly brass: GainNode
  private readonly lowPass: BiquadFilterNode
  private readonly rumble: BiquadFilterNode
  private readonly presence: BiquadFilterNode
  private readonly hush: GainNode
  private readonly sceneGate: GainNode
  private readonly gate: GainNode
  private readonly acoustics = acoustics({ scene:'cold',time:0,air:1 }, false)
  private readonly goals = new WeakMap<AudioParam, number>()
  private readonly active = new Set<Playing>()
  get playing(){return this.active.size}
  private recording?: MediaStreamAudioDestinationNode
  private unmute = true

  constructor(ctx: AudioContext,prepared?:Promise<Impulses>) {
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
    this.presence = eq(ctx)
    this.presence.type = 'peaking'
    this.presence.frequency.value = 1880
    this.presence.Q.value = .83
    this.presence.connect(this.hush)
    this.rumble = eq(ctx)
    this.rumble.type = 'highpass'
    this.rumble.frequency.value = 43
    this.rumble.Q.value = .61
    this.rumble.connect(this.presence)
    this.lowPass = eq(ctx)
    this.lowPass.type = 'lowpass'
    this.lowPass.frequency.value = 19000
    this.lowPass.Q.value = -.86
    this.lowPass.connect(this.rumble)

    // Exact mid/side width interpolation. Centre information survives mono PA.
    const stereo = gain(ctx)
    this.width = gain(ctx, 1, this.lowPass)
    this.mono = gain(ctx, 0, this.lowPass)
    this.mono.channelCount = 1
    this.mono.channelCountMode = 'explicit'
    stereo.connect(this.width)
    stereo.connect(this.mono)
    // The settings detents bypass only the paused scene, never the master,
    // pressure gate, quench, capture, PA EQ or limiter.
    const mix = this.sceneGate = gain(ctx, 1, stereo)
    this.world = gain(ctx, 1, mix)
    this.duck = gain(ctx, 1, this.world)
    this.link = eq(ctx)
    this.link.type = 'lowpass'
    this.link.frequency.value = 13000
    this.link.Q.value = -.6
    this.crackle = gain(ctx, 1, this.voice.node)
    this.link.connect(this.crackle)
    this.voice.node.connect(mix)
    this.speechSpace = eq(ctx)
    this.speechSpace.type = 'peaking'
    this.speechSpace.frequency.value = 1730
    this.speechSpace.Q.value = .78
    this.speechSpace.connect(mix)
    this.effectDuck = gain(ctx, 1, this.speechSpace)
    this.buses = {
      music: gain(ctx, 1, this.duck),
      ambience: gain(ctx, 1, this.world),
      effects: gain(ctx, 1, this.effectDuck),
      voice: gain(ctx, 1, this.link),
      interface: gain(ctx, 1, stereo),
    }

    // Ducking and the monster's hole in the mix apply to the reflected score.
    // Hush closes all three returns, leaving only the dry sources.
    const send = gain(ctx)
    this.world.connect(gain(ctx, .6, send))
    this.voice.node.connect(gain(ctx, .54, send))
    this.speechSpace.connect(send)
    this.hall = gain(ctx, .22, mix)
    this.cave = gain(ctx, 0, mix)
    this.brass = gain(ctx, 0, mix)
    const bank=ctx.sampleRate===48000&&prepared?prepared:roomBank(ctx.sampleRate)
    void bank.then(([hall,cave,brass])=>{
      if(ctx.state==='closed')return
      send.connect(chamber(ctx,hall)).connect(this.hall)
      send.connect(chamber(ctx,cave)).connect(this.cave)
      send.connect(chamber(ctx,brass)).connect(this.brass)
      if(typeof performance!=='undefined')performance.mark('rooms-audible')
    })
  }

  target(param: AudioParam, value: number, seconds = .06) {
    if (value === this.goals.get(param)) return
    this.goals.set(param, value)
    param.setTargetAtTime(value, this.ctx.currentTime, seconds)
  }

  mute(muted: boolean) {
    this.unmute = !muted
    // Open a new graph at its saved level. Ramping down from unity on the
    // first gesture would leak the leading edge of a muted hammer.
    if(!this.goals.has(this.gate.gain)||this.ctx.currentTime===0)this.gate.gain.value=muted?0:1
  }
  targetVoiceDuck(stage: boolean) { this.target(this.duck.gain, stage ? .29 : .39, .016) }
  volume(name: Bus | 'master', value: number) {
    const node = name === 'master' ? this.master : this.buses[name]
    const level=clamp(value)*(name==='master'?.56:1)
    if(!this.goals.has(node.gain))node.gain.value=level
    this.target(node.gain,level,.013)
  }

  mix(frame: SoundFrame, stage: boolean, talking: boolean, focus: number) {
    const ac = acoustics(frame, stage, this.acoustics)
    const voice = talking ? stage ? .29 : .39 : 1
    this.target(this.duck.gain, voice * focus * (1 - .46 * ac.weight), talking || focus < 1 ? .022 : .22)
    // Preserve the low ore fundamentals without opening a hole in the radio
    // when the player pings in the middle of a warning.
    const listen = !!frame.listening && talking
    this.target(this.effectDuck.gain, talking ? listen ? .83 : .74 : 1, talking ? .013 : .13)
    this.target(this.speechSpace.gain, talking ? listen ? -4.8 : -3.4 : 0, talking ? .016 : .15)
    this.target(this.world.gain, ac.world, .071)
    const hall = frame.scene === 'cold' ? .69 : frame.scene === 'vista' ? .41 : ac.wet
    const fade = ac.room === 'dry' ? .045 : .14
    this.target(this.hall.gain, ac.room === 'hall' ? hall : 0, fade)
    this.target(this.cave.gain, ac.room === 'cave' ? ac.wet : 0, fade)
    this.target(this.brass.gain, ac.room === 'brass' ? ac.wet : 0, fade)
    this.target(this.width.gain, ac.width)
    this.target(this.mono.gain, 1 - ac.width)
    const words = talking && frame.air > .07
    this.target(this.lowPass.frequency, Math.max(words ? 2400 : 230, ac.cutoff), .043)
    this.target(this.link.frequency, Math.max(words ? 1750 : 0, ac.voiceCutoff))
    this.target(this.rumble.frequency, stage ? 73 : 43, .07)
    this.target(this.presence.gain, stage ? 1.4 : .4, .07)
    const breakUp = Math.sin(frame.time * 33.7) * Math.sin(frame.time * 10.89)
    const drop = breakUp > .62 - .49 * ac.weakness ? ac.weakness * (words ? .51 : .9) : 0
    this.target(this.crackle.gain, 1 - drop, drop ? .008 : .029)
    this.target(this.sceneGate.gain, frame.paused ? 0 : 1, frame.paused ? .005 : .019)
    const value = this.unmute ? ac.pressure : 0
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

  /** Fragments fly past, then pressure falls just before the reveal. */
  fracture(depth?: number) {
    const now = this.ctx.currentTime
    const zone = chamberAt(depth)
    const drop = [.14,.053,.002][zone]
    const p = this.hush.gain
    p.cancelScheduledValues(now)
    p.setValueAtTime(1, now)
    p.setValueAtTime(1, now + [.31,.24,.154][zone])
    p.exponentialRampToValueAtTime(drop, now + [.61,.56,.4][zone])
    p.setValueAtTime(drop, now + .77)
    p.exponentialRampToValueAtTime(1, now + .96)
  }

  wake() {
    const now = this.ctx.currentTime
    const p = this.hush.gain
    p.cancelScheduledValues(now)
    p.setTargetAtTime(1, now, .003)
  }

  play(buffer: AudioBuffer, bus: Bus, amount: number, rate = 1, pan = 0, delay = 0, loop = false, offset = 0, shape?: Shape): Playing {
    const ctx = this.ctx
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = clamp(rate, .25, 4)
    const level = gain(ctx, amount)
    let spatial: StereoPannerNode | undefined
    const filters: BiquadFilterNode[] = []
    let tail: AudioNode = source
    if (shape) {
      for (const kind of ['highpass', 'lowpass'] as const) {
        const frequency = shape[kind]
        if (!frequency) continue
        const filter = eq(ctx, buffer.numberOfChannels)
        filter.type = kind
        filter.frequency.value = frequency
        filter.Q.value = -1.6
        tail = tail.connect(filter)
        filters.push(filter)
      }
    }
    tail.connect(level)
    if (Math.abs(pan) > .001) {
      spatial = ctx.createStereoPanner()
      spatial.pan.value = clamp(pan, -1, 1)
      level.connect(spatial).connect(this.buses[bus])
    } else level.connect(this.buses[bus])
    const start = ctx.currentTime + Math.max(0, delay)
    // A cut into the middle of a sample can start at a nonzero crossing.
    const attack = shape?.attack ?? (shape?.offset ? .004 : 0)
    if (attack > 0) {
      level.gain.setValueAtTime(0, start)
      level.gain.linearRampToValueAtTime(amount, start + attack)
    }
    if (shape?.bend) {
      source.detune.setValueAtTime(shape.bend, start)
      source.detune.setTargetAtTime(0, start, shape.slide ?? .042)
    }
    const playing: Playing = {
      bus, source, gain: level, start, duration: buffer.duration / source.playbackRate.value,
      stop: (fade = .016) => {
        const now = ctx.currentTime
        if(level.gain.cancelAndHoldAtTime) level.gain.cancelAndHoldAtTime(now)
        else level.gain.cancelScheduledValues(now)
        level.gain.setTargetAtTime(0, now, Math.max(.001, fade / 4))
        source.stop(now + fade + .003)
      },
    }
    this.active.add(playing)
    source.onended = () => {
      this.active.delete(playing)
      source.disconnect()
      level.disconnect()
      for (const filter of filters) filter.disconnect()
      spatial?.disconnect()
    }
    source.start(start, offset + (shape?.offset ?? 0))
    if (shape?.release) {
      const hold = start + attack + (shape.hold ?? .02)
      level.gain.setValueAtTime(amount, hold)
      level.gain.setTargetAtTime(0, hold, shape.release / 5)
      source.stop(hold + shape.release)
    }
    return playing
  }

  /** A new count-in replaces queued clicks. Boarding also retires the
   * next heartbeat and delayed cave replies before the return begins. */
  cancelUpcomingMusic(boarding=false) {
    for (const sound of this.active) {
      if ((sound.bus==='music'||boarding&&sound.bus==='effects')&&!sound.source.loop&&sound.start>this.ctx.currentTime)
        sound.stop(0)
    }
  }
  /** The bell at the mouth of the Hush damps every preceding resonant tail. */
  dampRinging() {
    for (const sound of this.active) {
      if (!sound.source.loop && sound.bus !== 'voice') sound.stop(.047)
    }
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
    // Firefox can start tearing down the document before pagehide closes Web Audio.
    if (this.ctx.state !== 'closed') void this.ctx.close().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'InvalidStateError')) throw error
    })
  }
}
