import { clamp, firstWords, isDNA, ORES, type DNA } from '../core/dna.ts'
import { LINES, type Lang, type LineId, type Speaker, type Text } from '../core/lines.ts'
import { echoWords, type EchoFacts } from './facts.ts'
import { Graph, type Playing } from './graph.ts'
import { Library, type Clip } from './library.ts'
import { alloyChord, bearingNotes, chamberAt, effectNotes, fractureNotes, HALF, hallReplies, note, rooms, sequence, strikeRecipe, strikesAt, veinNotes,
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
const localRate = (who: Speaker, lang: Lang) => who === 'kubit' ? (lang === 'th' ? 1.24 : 1.12) : who === 'spirit' ? .86 : 1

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
  private nextImpact = 0
  private voice?: Voice
  private phrase?: Phrase
  private waitingUntil = 0
  private speechId = 0
  private pending = 0
  private quenching = false
  private focusUntil = 0
  private sprayTime = -1
  private spray = 0
  private struck?: DNA
  private returns:{ore:number;voice:Playing}[]=[]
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
  // The photo shutter stops the actual Web Audio clock too. Resume after any
  // pending suspend, even when the player immediately dismisses the preview.
  private held=false
  hold() {
    this.held=true
    const ctx=this.graph?.ctx
    if(ctx?.state==='running')void ctx.suspend().then(()=>{
      if(!this.held&&!this.destroyed)this.unlock()
    }).catch(()=>undefined)
  }
  release() { this.held=false;this.unlock() }
  get starting() {
    return this.unlocked&&!this.muted&&this.volumes.master>0&&this.volumes.effects>0&&this.graph?.ctx.currentTime===0
  }
  get inputContext() { return this.engine().ctx }
  /** The companion's remote voice uses the same air filter, meter, mix and limiter. */
  get voiceIn() { return this.engine().buses.voice }
  companionSpeaking = false
  mute(muted = true) {
    this.muted = muted
    this.graph?.mute(muted)
    this.graph?.mix(this.frame, this.stage, !!this.speaking && this.volumes.voice > 0, 1)
  }

  volume(bus: Volume, value: number) {
    this.volumes[bus] = clamp(value)
    this.graph?.volume(bus, value)
  }

  /** Values for the real-signal visor and disc animation, captions and tests. */
  get status() {
    return {
      state: this.graph?.ctx.state ?? 'locked',
      loaded: this.lib.samples.size, expected: this.lib.assets.size, localVoices: this.lib.localCount,
      provider: this.lib.enabled, issues: [...this.lib.issues],
      loops: [...this.lib.assets.values()].filter(a => a.loop).map(a =>
        ({ id: a.id, expected: a.seconds, actual: this.lib.samples.get(a.id)?.buffer.duration })),
    }
  }
  get speaking(): Speaker | null {
    if (this.companionSpeaking) return 'echo'
    const time = this.graph?.ctx.currentTime
    if (time === undefined || !this.voice) return null
    const { start, duration } = this.voice.sound
    return time >= start && time < start + duration ? this.voice.who : null
  }
  /** Time remaining on the voice channel. Async lines reserve it for at most one second. */
  get voiceRemaining(): number {
    if (this.companionSpeaking) return .2
    if (this.voice && this.graph) {
      const { start, duration } = this.voice.sound
      return Math.max(0, start + duration - this.graph.ctx.currentTime)
    }
    return Math.max(0, this.waitingUntil - performance.now() / 1000)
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
      const at = (this.graph.ctx.currentTime - this.voice.sound.start) * this.voice.sound.source.playbackRate.value
      const index = starts.findIndex(t => t > at)
      return index < 0 ? starts.length : index
    }
    return Math.floor(this.voiceProgress * [...this.voice.text].length)
  }
  duration(id: LineId) {
    const rate = this.lib.line(id, this.lang)?.origin === 'local' ? localRate(LINES[id].speaker, this.lang) : 1
    return this.lib.duration(id, this.lang) / rate
  }

  private play(n: Note, delay = 0, gain = 1, pan = 0) {
    if (!this.graph || !this.unlocked || this.destroyed) return
    const clip = this.lib.samples.get(n.id)
    if (!clip) return
    const bus = n.bus ?? this.lib.assets.get(n.id)?.bus ?? 'effects'
    const buffer = n.shape?.steel && this.lib.steel ? this.lib.steel : clip.buffer
    return this.graph.play(buffer, bus, clamp(n.gain * gain, 0, 1.45), n.rate, n.pan + pan, n.delay + delay, false, 0, n.shape)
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
    this.struck = undefined
    this.live = frame.live ?? this.live
    this.stage = frame.stage ?? this.stage
    this.lang = frame.lang ?? this.lang
    this.check()
    const g = this.graph
    if (!this.unlocked || !g || this.destroyed) return
    if (frame.scene === 'cold' && previous.scene !== 'cold') this.reset()
    if(this.returns.length && (frame.scene!=='hall'||frame.paused))this.stopReplies()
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
    g.mix(frame, this.stage, !!this.speaking && this.volumes.voice > 0, now < this.focusUntil ? .28 : 1)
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
    this.bed('ambience', room.ambience, room.airLevel, moved)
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
    if (id === 'break') this.graph.fracture(this.frame.depth)
    if (id === 'vista' && this.frame.scene === 'vista' && chamberAt(this.frame.depth) === 1) this.graph.dampRinging()
    const emphasis = focus[id]
    if (emphasis) this.focusUntil = this.graph.ctx.currentTime + emphasis
    const bossHit = id === 'resonant' && this.frame.scene === 'boss' && (this.frame.layers ?? 0) > 0
    if (bossHit) {
      const final = strikesAt(this.frame.depth)
      intensity = Math.min(1.65, intensity) * ((this.frame.layers ?? 0) >= final ? .55 : 1)
    }
    const notes = bossHit
      ? fractureNotes(this.frame.layers ?? 1, this.frame.depth)
      : effectNotes(id, id === 'anvil' ? this.coldHits++ : this.take++, this.frame)
    // Several taps can arrive before the driver delivers its first audio
    // quantum. Keep their attacks distinct once the output begins to run.
    let stagger=0
    if(id==='anvil'){
      const now=this.graph.ctx.currentTime
      stagger=Math.max(0,this.nextImpact-now)
      this.nextImpact=now+stagger+.114
    }
    if (id === 'anvil' && !this.lib.samples.has('anvil')) {
      // A press during the first HTTP round trip is retained, not eaten.
      const pending = this.pending
      void this.lib.first.then(() => {
        if (pending === this.pending) for (const n of notes) this.play(n, stagger, intensity, pan)
      })
      return
    }
    for (const n of notes) this.play(n, stagger, intensity, pan)
  }

  ore(index: number, pan = 0, distance = 0, delaySeconds = 0) {
    if (!this.graph || !Number.isInteger(index) || index < 0 || index >= ORES.length) return
    const at = this.graph.ctx.currentTime + delaySeconds
    this.spray = Math.abs(at - this.sprayTime) < .061 ? this.spray + 1 : 0
    this.sprayTime = at
    const distanceGain = (1 - .61 * clamp(distance)) * (1 - index % 4 * .058 - Math.floor(index / 4) * .04)
    const gain = .79 * distanceGain / (1 + .27 * this.spray)
    const position = clamp(pan, -1, 1) * .95
    if (this.frame.scene === 'boss') {
      this.play({ ...note('ore'+index,gain*.24,1,position), shape:{attack:.027,release:.51} }, delaySeconds)
    } else {
      const reply = veinNotes(index, gain * .89, position)
      // Closely spaced veins keep their fundamental and location. Limiting
      // overlapping ornamentation also keeps a dense pulse clear on mono PAs.
      const count = this.spray < 2 || index % 4 === 3 ? reply.length : 1
      for (let i = 0; i < count; i++) this.play(reply[i], delaySeconds)
    }
  }

  bearing(index:number,dx:number,distance:number) {
    if(!this.graph || !this.unlocked || this.frame.scene!=='mine')return
    this.focusUntil=this.graph.ctx.currentTime+.77
    for(const item of bearingNotes(index,dx,distance))this.play(item)
  }

  chord(weights: readonly number[]) {
    if (this.graph) this.focusUntil = this.graph.ctx.currentTime + 1.07
    for (const item of alloyChord(weights)) {
      const layers = veinNotes(Number(item.id.slice(3)), item.gain, item.pan)
      this.play(item)
      for (const detail of layers.slice(1)) this.play(detail, 0, .63)
    }
  }

  /** Always playable immediately. Replay is a local cache-only route, even in the Hall. */
  signature(dna: DNA, liveAllowed = false) {
    if (!this.unlocked || !this.graph || !isDNA(dna)) return
    // One drill or hammer action can hit several tiles. Every vein answers,
    // while the implement itself only sounds once on that frame.
    if (this.frame.scene === 'mine' || this.frame.scene === 'boss') {
      if (dna === this.struck) return
      this.struck = dna
    }
    const clip = this.lib.signature(dna)
    if (!clip && (liveAllowed || this.frame.scene === 'hall')) this.lib.prepare(dna, this.lang, 'replay', false)
    const mix = this.frame.scene === 'boss' ? .39 : 1
    if (clip) this.graph.play(clip.buffer, 'effects', .77 * mix)
    for (const item of strikeRecipe(dna)) this.play(item, 0, mix * (clip ? .45 : 1))
  }

  listen(dna:DNA) {
    if(!this.unlocked || !this.graph || this.frame.scene!=='hall')return
    this.stopReplies()
    this.signature(dna)
    for(const tone of hallReplies(dna)){
      const voice=this.play(tone)
      if(voice)this.returns.push({ore:Number(tone.id.slice(3)),voice})
    }
  }

  get reply(){
    if(!this.graph || !this.returns.length)return -1
    const now=this.graph.ctx.currentTime
    for(let k=this.returns.length-1;k>=0;k--){
      const {voice,ore}=this.returns[k]
      if(now>=voice.start)return now-voice.start<.42?ore:-1
    }
    return -1
  }

  stopReplies(){
    for(const item of this.returns)item.voice.stop(.025)
    this.returns.length=0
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
    this.waitingUntil = performance.now() / 1000 + .525
    const id = this.speechId
    this.lib.prepare(dna, this.lang, 'local', true)
    setTimeout(() => {
      if (this.speechId !== id || this.destroyed) return
      const clip = this.lib.spirit(dna, this.lang) ?? this.lib.line('awaken', this.lang, false)
      this.speak(clip, 'spirit', firstWords(dna)[this.lang])
    }, 475)
  }

  private speak(clip: Clip | undefined, speaker: Speaker, text: string) {
    this.waitingUntil = 0
    if (!this.graph || !this.unlocked || !clip || this.destroyed) return
    const g = this.graph
    const amount = clip.origin === 'fallback' ? .59 : this.stage ? 1.13 : 1.02
    const local = clip.origin === 'local'
    const rate = local ? localRate(speaker, this.lang) : 1
    const shape = speaker === 'kubit' && local ? { highpass:345, lowpass:5200 }
      : speaker === 'spirit' && local ? { highpass:72, lowpass:5060 } : undefined
    const sound = g.play(clip.buffer, 'voice', amount, rate, 0, 0, false, 0, shape)
    const doubles: Playing[] = []
    if (speaker === 'spirit') {
      // Two faint reflections disagree about the pitch of a newborn tool.
      doubles.push(g.play(clip.buffer, 'voice', amount * .13, rate * .994, -.64, .047))
      doubles.push(g.play(clip.buffer, 'voice', amount * .10, rate * 1.007, .69, .098))
      doubles.push(g.play(clip.buffer, 'voice', amount * .065, rate, -.21, .186, false, 0, {lowpass:1490}))
    } else if (speaker === 'kubit') {
      doubles.push(g.play(clip.buffer, 'voice', amount * .13, rate, .31, .012))
      for (const [offset, speed] of [[0,1.8],[.055,2.63]]) {
        const bleep = this.play({ ...note('ui',.08,speed,-.12,offset,'voice'), shape:{release:.13} })
        if (bleep) doubles.push(bleep)
      }
    }
    this.voice = { sound, who: speaker, text, clip, doubles }
    if (this.volumes.voice > 0) g.targetVoiceDuck(this.stage)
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
    else {
      this.waitingUntil = performance.now() / 1000 + 1
      void this.lib.preload().then(speak)
    }
    return this.duration(id)
  }

  async remark(facts: EchoFacts, fallbackLineId: LineId, request = true): Promise<Text | null> {
    if (!this.unlocked || this.frame.scene === 'hall') return null
    this.stopVoice()
    this.phrase = { kind:'remark', facts, fallback:fallbackLineId }
    this.waitingUntil = performance.now() / 1000 + 1
    const id = this.speechId
    const words = echoWords(facts)
    const clip = await this.lib.remark(facts, this.lang, this.live && request, fallbackLineId)
    if (this.speechId !== id || this.destroyed) return null
    const actual = clip ? words : LINES[fallbackLineId]
    this.speak(clip ?? this.lib.line(fallbackLineId, this.lang, false), 'echo', actual[this.lang])
    return actual
  }

  stopVoice(fade = .032) {
    this.speechId++
    this.waitingUntil = 0
    this.phrase = undefined
    this.voice?.sound.stop(fade)
    this.voice?.doubles.forEach(layer => layer.stop(fade))
    this.voice = undefined
    this.voiceLevel = 0
  }

  reset() {
    this.companionSpeaking = false
    this.pending++
    this.stopVoice()
    this.returns.length=0
    this.graph?.stopAll()
    this.graph?.wake()
    this.room = {}
    this.next = -1
    this.quenching = false
    this.coldHits = 0
    this.nextImpact = 0
    this.struck = undefined
    this.focusUntil = 0
  }

  dispose() {
    this.destroyed = true
    this.reset()
    this.graph?.dispose()
    this.graph = undefined
  }
}
