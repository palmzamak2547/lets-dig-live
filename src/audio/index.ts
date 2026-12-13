import { clamp, firstWords, isDNA, type DNA } from '../core/dna.ts'
import { LINES, type Lang, type LineId, type Speaker, type Text } from '../core/lines.ts'
import { echoWords, type EchoFacts } from './facts.ts'
import { Graph, type Playing } from './graph.ts'
import { Library, type Clip } from './library.ts'
import { alloyChord, effectNotes, HALF, note, rooms, sequence, strikeRecipe,
  type Bus, type Fx, type Note, type SoundFrame } from './score.ts'

export type { Bus, Fx, SoundFrame, Scene } from './score.ts'
export type { EchoFacts } from './facts.ts'
export { echoWords } from './facts.ts'

type Volume = Bus | 'master'
type Phrase =
  | { kind:'line', id:LineId }
  | { kind:'spirit', dna:DNA }
  | { kind:'remark', facts:EchoFacts, fallback:LineId }
type Voice = { sound: Playing, doubles: Playing[], who: Speaker, clip: Clip, text: string }
type Room = { id: string, playing: Playing }
type Options = { stage?: boolean, live?: boolean, lang?: Lang }
const focus: Partial<Record<Fx, number>> = { ping:1.9, break:2.5, vista:2.3, birth:2.2, quench:2, low:.74 }

export class Sound {
  private readonly lib = new Library()
  private graph?: Graph
  private lang: Lang
  private stage: boolean
  private live: boolean
  private providerChecked = false
  private readonly volumes: Record<Volume, number> = {
    master: 1, effects: 1, ambience: 1, interface: 1, music: 1, voice: 1,
  }
  private muted = false
  private unlocked = false
  private frame: SoundFrame = { time: 0, air: 1, scene: 'cold' }
  private room: Partial<Record<'music' | 'ambience', Room>> = {}
  private next = -1
  private origin = Number.NaN
  private take = 0
  private coldHits = 0
  private voice?: Voice
  private phrase?: Phrase
  private speechId = 0
  private pending = 0
  private quenching = false
  private focusUntil = 0
  private sprayTime = -1
  private spray = 0
  private destroyed = false
  level = 0
  voiceLevel = 0

  constructor({ stage = false, live = false, lang = 'th' }: Options = {}) {
    this.stage = stage
    this.live = live
    this.lang = lang
  }

  preload() {
    // Let the OS open its output device while the prompt is on screen.
    // No source starts, and the context is resumed only by an input event.
    if (!this.destroyed) this.engine()
    this.check()
    return this.lib.preload()
  }

  private check() {
    if (this.live && !this.providerChecked) {
      this.providerChecked = true
      void this.lib.checkProvider()
    }
  }

  private engine() {
    if (!this.graph) {
      this.graph = new Graph(new AudioContext({ latencyHint: 'interactive', sampleRate: 48_000 }))
      for (const name of Object.keys(this.volumes) as Volume[]) this.graph.volume(name, this.volumes[name])
      this.graph.mute(this.muted)
      this.graph.mix(this.frame, this.stage, false, 1)
    }
    return this.graph
  }

  /** Call in the gesture itself, before dispatching the first strike. */
  unlock() {
    if (this.destroyed) return
    const graph = this.engine()
    this.unlocked = true
    if (graph.ctx.state === 'suspended') void graph.ctx.resume().catch(() => undefined)
    void this.preload()
  }

  capture() { return this.engine().capture() }
  mute(muted = true) {
    this.muted = muted
    this.graph?.mute(muted)
    this.graph?.mix(this.frame, this.stage, !!this.speaking, 1)
  }

  volume(bus: Volume, value: number) {
    this.volumes[bus] = clamp(value)
    this.graph?.volume(bus, value)
  }

  /** Values for the real-signal visor and disc animation, captions and tests. */
  get status() {
    return {
      state: this.graph?.ctx.state ?? 'locked',
      loaded: this.lib.samples.size, localVoices: this.lib.localCount,
      provider: this.lib.enabled, issues: [...this.lib.issues],
      loops: [...this.lib.assets.values()].filter(a => a.loop).map(a =>
        ({ id: a.id, expected: a.seconds, actual: this.lib.samples.get(a.id)?.buffer.duration })),
    }
  }
  get speaking(): Speaker | null {
    const time = this.graph?.ctx.currentTime
    if (time === undefined || !this.voice) return null
    const { start, duration } = this.voice.sound
    return time >= start && time < start + duration ? this.voice.who : null
  }
  get voiceProgress() {
    if (!this.graph || !this.voice) return 0
    const { start, duration } = this.voice.sound
    return clamp((this.graph.ctx.currentTime - start) / duration)
  }
  get voiceCharacter() {
    if (!this.graph || !this.voice) return 0
    const starts = this.voice.clip.alignment?.character_start_times_seconds
    if (starts?.length) {
      const at = this.graph.ctx.currentTime - this.voice.sound.start
      const index = starts.findIndex(t => t > at)
      return index < 0 ? starts.length : index
    }
    return Math.floor(this.voiceProgress * [...this.voice.text].length)
  }
  duration(id: LineId) { return this.lib.duration(id, this.lang) }

  private play(n: Note, delay = 0, gain = 1, pan = 0) {
    if (!this.graph || !this.unlocked || this.destroyed) return
    const clip = this.lib.samples.get(n.id)
    if (!clip) return
    const bus = n.bus ?? this.lib.assets.get(n.id)?.bus ?? 'effects'
    return this.graph.play(clip.buffer, bus, clamp(n.gain * gain, 0, 1.45), n.rate, n.pan + pan, n.delay + delay)
  }

  private bed(bus: 'ambience' | 'music', id: string, amount: number, reset: boolean) {
    const g = this.graph
    if (!g) return
    const old = this.room[bus]
    if (old && !reset && old.id === id) {
      g.target(old.playing.gain.gain, amount, .22)
      return
    }
    if (old) old.playing.stop(.28)
    delete this.room[bus]
    const clip = this.lib.samples.get(id)
    const spec = this.lib.assets.get(id)
    if (!clip || !spec) return
    // An encoder's padding must not accumulate drift at each wrap.
    const rate = clip.buffer.duration / spec.seconds
    const delay = .008
    const offset = (((this.frame.time + delay) % spec.seconds) + spec.seconds) % spec.seconds
    const playing = g.play(clip.buffer, bus, 0, rate, 0, delay, true, offset * rate)
    g.target(playing.gain.gain, amount, .21)
    this.room[bus] = { id, playing }
  }

  update(frame: SoundFrame) {
    const previous = this.frame
    const lang = this.lang
    this.frame = frame
    this.live = frame.live ?? this.live
    this.stage = frame.stage ?? this.stage
    this.lang = frame.lang ?? this.lang
    this.check()
    const g = this.graph
    if (!this.unlocked || !g || this.destroyed) return
    if (frame.scene === 'cold' && previous.scene !== 'cold') this.reset()
    if (previous.air > 0 && frame.air <= 0) this.stopVoice()
    if (lang !== this.lang && this.phrase && (this.speaking || !this.voice)) {
      const p = this.phrase
      if (p.kind === 'line') this.say(p.id)
      else if (p.kind === 'spirit') this.speakSpirit(p.dna)
      else void this.remark(p.facts, p.fallback, false)
    }
    if (this.quenching && !['birth','forge'].includes(frame.scene)) {
      this.quenching = false
      g.wake()
    }
    const now = g.ctx.currentTime
    g.mix(frame, this.stage, !!this.speaking, now < this.focusUntil ? .28 : 1)
    this.level = g.output.level
    this.voiceLevel = this.speaking && frame.air > 0 && !this.muted ? g.voice.level : 0
    if (frame.paused) {
      this.next = -1
      return
    }
    const moved = this.next < 0 || Math.abs((now - frame.time) - this.origin) > .094 ||
      frame.time < previous.time || frame.time - previous.time > .35
    if (moved) {
      this.origin = now - frame.time
      this.next = Math.max(0, Math.ceil((frame.time - .04) / HALF))
    }
    const room = rooms(frame)
    this.bed('music', room.music, room.amount, moved)
    this.bed('ambience', room.ambience, room.ambience === 'cave' ? .225 : .205, moved)
    while (this.next * HALF <= frame.time + .11) {
      const delay = Math.max(0, this.origin + this.next * HALF - now)
      for (const item of sequence(frame, this.next)) this.play(item, delay)
      this.next++
    }
  }

  fx(id: Fx, intensity = 1, pan = 0) {
    if (!this.unlocked || !this.graph) return
    if (id === 'quench') {
      this.stopVoice()
      this.quenching = true
      this.graph.quench()
    }
    if (id === 'birth') {
      this.quenching = false
      this.graph.wake()
    }
    const emphasis = focus[id]
    if (emphasis) this.focusUntil = this.graph.ctx.currentTime + emphasis
    const notes = effectNotes(id, id === 'anvil' ? this.coldHits++ : this.take++)
    if (id === 'anvil' && !this.lib.samples.has('anvil')) {
      // A press during the first HTTP round trip is retained, not eaten.
      const pending = this.pending
      void this.lib.first.then(() => {
        if (pending === this.pending) for (const n of notes) this.play(n, 0, intensity, pan)
      })
      return
    }
    for (const n of notes) this.play(n, 0, intensity, pan)
  }

  ore(index: number, pan = 0, distance = 0, delaySeconds = 0) {
    if (!this.graph || !Number.isInteger(index) || index < 0 || index > 3) return
    const at = this.graph.ctx.currentTime + delaySeconds
    this.spray = Math.abs(at - this.sprayTime) < .061 ? this.spray + 1 : 0
    this.sprayTime = at
    const distanceGain = (1 - .61 * clamp(distance)) * (1 - index * .058)
    const gain = .79 * distanceGain / Math.sqrt(1 + .59 * this.spray)
    this.play(note('ore' + index, gain, 1, clamp(pan, -1, 1) * .95), delaySeconds)
  }

  chord(weights: readonly number[]) {
    if (this.graph) this.focusUntil = this.graph.ctx.currentTime + 1.07
    for (const item of alloyChord(weights)) this.play(item)
  }

  /** Always playable immediately. Replay is a local cache-only route, even in the Hall. */
  signature(dna: DNA, liveAllowed = false) {
    if (!this.unlocked || !this.graph || !isDNA(dna)) return
    const clip = this.lib.signature(dna)
    if (!clip && (liveAllowed || this.frame.scene === 'hall')) this.lib.prepare(dna, this.lang, 'replay', false)
    if (clip) this.graph.play(clip.buffer, 'effects', .77)
    for (const item of strikeRecipe(dna)) this.play(item, 0, clip ? .45 : 1)
  }

  quench(dna: DNA) {
    if (!this.unlocked || !isDNA(dna)) return
    this.fx('quench')
    this.lib.prepare(dna, this.lang, this.live && this.frame.scene !== 'hall' ? 'birth' : 'local', true)
  }

  birth(dna: DNA) {
    if (!this.unlocked || !isDNA(dna)) return
    this.fx('birth')
    this.signature(dna)
    this.speakSpirit(dna)
  }

  private speakSpirit(dna: DNA) {
    this.stopVoice()
    this.phrase = { kind:'spirit', dna }
    const id = this.speechId
    this.lib.prepare(dna, this.lang, 'local', true)
    setTimeout(() => {
      if (this.speechId !== id || this.destroyed) return
      const clip = this.lib.spirit(dna, this.lang) ?? this.lib.line('awaken', this.lang, false)
      this.speak(clip, 'spirit', firstWords(dna)[this.lang])
    }, 475)
  }

  private speak(clip: Clip | undefined, speaker: Speaker, text: string) {
    if (!this.graph || !this.unlocked || !clip || this.destroyed) return
    const g = this.graph
    const amount = clip.origin === 'fallback' ? .59 : this.stage ? 1.13 : 1.02
    const sound = g.play(clip.buffer, 'voice', amount)
    const doubles: Playing[] = []
    if (speaker === 'spirit') {
      // Two faint reflections disagree about the pitch of a newborn tool.
      doubles.push(g.play(clip.buffer, 'voice', amount * .21, .981, -.64, .042))
      doubles.push(g.play(clip.buffer, 'voice', amount * .16, 1.022, .69, .079))
    } else if (speaker === 'kubit') {
      doubles.push(g.play(clip.buffer, 'voice', amount * .17, 1, .17, .018))
    }
    this.voice = { sound, who: speaker, text, clip, doubles }
    g.targetVoiceDuck(this.stage)
  }

  say(id: LineId) {
    this.stopVoice()
    if (!this.unlocked || !Object.hasOwn(LINES, id)) return 0
    this.phrase = { kind:'line', id }
    const token = this.speechId
    const speak = () => {
      if (this.speechId !== token || this.destroyed) return
      const line = LINES[id]
      this.speak(this.lib.line(id, this.lang), line.speaker, line[this.lang])
    }
    if (this.lib.line(id, this.lang)) speak()
    else void this.lib.preload().then(speak)
    return this.duration(id)
  }

  async remark(facts: EchoFacts, fallbackLineId: LineId, request = true): Promise<Text | null> {
    if (!this.unlocked || this.frame.scene === 'hall') return null
    this.stopVoice()
    this.phrase = { kind:'remark', facts, fallback:fallbackLineId }
    const id = this.speechId
    const words = echoWords(facts)
    const clip = await this.lib.remark(facts, this.lang, this.live && request)
    if (this.speechId !== id || this.destroyed) return null
    this.speak(clip ?? this.lib.line(fallbackLineId, this.lang, false), 'echo', words[this.lang])
    return clip ? words : null
  }

  stopVoice() {
    this.speechId++
    this.phrase = undefined
    this.voice?.sound.stop(.032)
    this.voice?.doubles.forEach(layer => layer.stop(.032))
    this.voice = undefined
    this.voiceLevel = 0
  }

  reset() {
    this.pending++
    this.stopVoice()
    this.graph?.stopAll()
    this.graph?.wake()
    this.room = {}
    this.next = -1
    this.quenching = false
    this.coldHits = 0
    this.focusUntil = 0
  }

  dispose() {
    this.destroyed = true
    this.reset()
    this.graph?.dispose()
    this.graph = undefined
  }
}
