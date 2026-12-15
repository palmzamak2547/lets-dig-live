import { clamp, firstWordId, firstWords, isDNA, ORES, type DNA } from '../core/dna.ts'
import { publicBuild } from '../assets.ts'
import { LINES, type Lang, type LineId, type Speaker, type Text } from '../core/lines.ts'
import { echoWords, type EchoFacts } from './facts.ts'
import { roomBank } from './room-bank.ts'
import { Graph, type Playing } from './graph.ts'
import { controls, deposit, transaction, type Haul } from './interface.ts'
import { MediaMix } from './media.ts'
import { openingBuffers } from './onset.ts'
import { Library, type Clip } from './library.ts'
import { voiceId } from './loading.ts'
import { replyNotes } from './spatial.ts'
import { melody, musicGain } from './theme.ts'
import { alloyChord, bearingNotes, chamberAt, effectNotes, fractureNotes, HALF, hallReplies, musicTime, note, rooms, sequence, strikeRecipe, strikesAt, veinNotes,
  type Bus, type Fx, type Note, type SoundFrame } from './score.ts'

export type { Bus, Fx, SoundFrame, Scene } from './score.ts'
export type { EchoFacts } from './facts.ts'
export { echoWords } from './facts.ts'
export { occlusion } from './spatial.ts'

type Volume = Bus | 'master'
type Voice = { sound: Playing, doubles: Playing[], who: Speaker, clip: Clip, text: string }
type Room = { id: string, playing: Playing }
type Listening = { started:number, clock?:number, tones:Note[], voices:Playing[] }
type Options = { stage?: boolean, live?: boolean, lang?: Lang }
const focus: Partial<Record<Fx, number>> = { ping:1.9, break:2.5, vista:2.3, birth:2.2, quench:2, low:.74 }
const localRate = (who: Speaker, lang: Lang) => who === 'kubit' ? (lang === 'th' ? 1.24 : 1.12) : who === 'spirit' ? .86 : 1

export class Sound {
  private readonly lib = new Library()
  private graph?: Graph
  private media?: MediaMix
  private nativeReady?:Promise<void>
  private lang: Lang
  private stage: boolean
  private live: boolean
  private providerChecked = false
  private readonly volumes: Record<Volume, number> = {
    master: 1, effects: 1, ambience: 1, interface: 1, music: 1, voice: 1,
  }
  private muted = false
  private unlocked = false
  private booted = false
  private frame: SoundFrame = { time: 0, air: 1, scene: 'cold' }
  private mixRoom?: ReturnType<typeof rooms>
  private roomKey = ''
  private roomDepth = -1
  private roomLayers = -1
  private room: Partial<Record<'music' | 'ambience', Room>> = {}
  private next = -1
  private origin = Number.NaN
  private take = 0
  private ambience?:ReturnType<typeof roomBank>
  private firstMetal?: ReturnType<typeof openingBuffers>
  private coldHits = 0
  private nextImpact = 0
  private voice?: Voice
  private voiceLang:Lang='th'
  private line?: LineId
  private action = ''
  private actionUntil = 0
  private detentAt = 0
  private waitingUntil = 0
  private speechId = 0
  private pending = 0
  private quenching = false
  private focusUntil = 0
  private sprayTime = -1
  private spray = 0
  private struck?: DNA
  private listening?:Listening
  private unavailable = false
  private destroyed = false
  level = 0
  voiceLevel = 0

  constructor({ stage = false, live = false, lang = 'th' }: Options = {}) {
    this.stage = stage
    this.live = live
    this.lang = lang
    if(typeof AudioContext==='undefined'||typeof OfflineAudioContext==='undefined'){
      if(typeof Audio!=='undefined')this.media=new MediaMix(this.lib,this.volumes)
      else { this.unavailable=true; this.nativeReady=Promise.resolve() }
    }
  }

  get noOutput(){return this.unavailable||!!this.media?.silentOnly}
  get audioInput(){return !this.unavailable&&!this.media}
  get first() { return this.nativeReady??this.lib.first }

  preload(full = this.stage || !this.live) {
    if(this.unavailable)return this.nativeReady!
    if(this.media){
      this.booted=true
      return this.nativeReady??=this.media.load()
    }
    if(!this.graph)this.ambience??=roomBank()
    // Build the silent routing up front unless this host explicitly
    // requires a gesture to open an audio context. Never start a source
    // or resume a suspended context here. Opening the driver in the press
    // handler can cost hundreds of milliseconds on a slow web view.
    const host=typeof navigator==='undefined'?undefined:navigator as Navigator&{getAutoplayPolicy?:(kind:'audiocontext')=>string}
    let wait:boolean
    try{wait=!!host&&!host.userActivation?.hasBeenActive&&host.getAutoplayPolicy?.('audiocontext')==='disallowed'}
    catch{wait=true}
    if(!this.destroyed&&!wait){
      let graph:Graph
      try{graph=this.engine()}catch(err){
        if(this.native())return this.nativeReady!
        throw err
      }
      if(!this.booted&&!this.lib.samples.has('anvil'))this.firstMetal=openingBuffers(graph.ctx)
    }
    // Public preload runs before the WebGL probe. Only the playable game
    // reaches update(), so the recorded fallback never needs an API call.
    if(!publicBuild||this.stage)this.check()
    this.booted = true
    return this.lib.preload(full,this.lang)
  }

  private check() {
    if (this.live && !this.providerChecked) {
      this.providerChecked = true
      void this.lib.checkProvider()
    }
  }

  // Some in-app views expose the constructors but refuse an audio device.
  // Try the device rate next. Leave the mine playable via HTML media if
  // both attempts fail, including the first gesture on a resumed save.
  private output(){
    try{return new AudioContext({latencyHint:'interactive',sampleRate:48_000})}
    catch{return new AudioContext({latencyHint:'interactive'})}
  }
  private native(){
    if(typeof Audio==='undefined')return false
    this.media??=new MediaMix(this.lib,this.volumes)
    this.media.volume(this.muted)
    this.nativeReady??=this.media.load()
    this.ambience=undefined
    this.booted=true
    return true
  }
  private engine() {
    if (!this.graph) {
      this.graph = new Graph(this.output(),this.ambience)
      this.ambience=undefined
      for (const name of Object.keys(this.volumes) as Volume[]) this.graph.volume(name, this.volumes[name])
      this.graph.mute(this.muted)
      this.graph.mix(this.frame, this.stage, false, 1)
    }
    return this.graph
  }

  /** Call in the gesture itself, before dispatching the first strike. */
  unlock() {
    if (this.destroyed||this.unavailable) return
    this.unlocked=true
    if(this.media){this.media.hold(false);return}
    let graph:Graph
    try{graph=this.engine()}catch(err){
      if(this.native())return
      throw err
    }
    if(!this.firstMetal&&!this.coldHits&&!this.lib.samples.has('anvil'))this.firstMetal=openingBuffers(graph.ctx)
    if (graph.ctx.state === 'suspended') void graph.ctx.resume().catch(() => undefined)
    if(!this.booted)void this.preload()
  }

  capture() { return this.engine().capture() }
  // The photo shutter stops the actual Web Audio clock too. Resume after any
  // pending suspend, even when the player immediately dismisses the preview.
  private held=false
  hold() {
    this.stopReplies()
    this.media?.hold(true)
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
    this.media?.volume(muted)
    this.graph?.mute(muted)
    this.graph?.mix(this.frame, this.stage, !!this.speaking && this.volumes.voice > 0, 1)
  }

  volume(bus: Volume, value: number) {
    this.volumes[bus] = clamp(value)
    this.media?.volume(this.muted)
    this.graph?.volume(bus, value)
  }

  /** Values for the real-signal visor and disc animation, captions and tests. */
  get status() {
    return {
      muted: this.muted, state: this.graph?.ctx.state ?? (this.media&&this.unlocked?'media':'locked'), playing:this.graph?.playing??this.media?.active??0,
      spoken:this.speaking&&this.voice?{language:this.voiceLang,start:this.voice.sound.start,speaker:this.voice.who}:null,
      loaded: this.lib.samples.size, expected: this.lib.assets.size, localVoices: this.lib.localCount,
      provider: this.lib.enabled, issues: [...this.lib.issues],
      loops: [...this.lib.assets.values()].filter(a => a.loop).map(a =>
        ({ id: a.id, expected: a.seconds, actual: this.lib.samples.get(a.id)?.buffer.duration })),
    }
  }
  get speaking(): Speaker | null {
    if(this.media)return this.media.speaking
    if (this.companionSpeaking) return 'echo'
    const time = this.graph?.ctx.currentTime
    if (time === undefined || !this.voice) return null
    const { start, duration } = this.voice.sound
    return time >= start && time < start + duration ? this.voice.who : null
  }
  /** Time remaining on the voice channel. Async lines reserve it for at most one second. */
  get voiceRemaining(): number {
    if(this.media)return this.media.remaining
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

  private play(n: Note, delay = 0, gain = 1, pan = 0, promote = true, hall?:Listening):Playing|undefined {
    if(this.media&&this.unlocked&&!this.destroyed){
      if(n.delay+delay<.12)this.media.play('notes',n.id,gain*n.gain,n.rate)
      return
    }
    if (!this.graph || !this.unlocked || this.destroyed) return
    const clip = this.lib.samples.get(n.id)
    if (!clip) {
      if(promote) {
        const pending=this.pending
        const forgeStart=this.frame.forgeStart
        const when=this.graph.ctx.currentTime+delay+n.delay
        void this.lib.ensure(n.id).then(()=>{
          if(!this.graph||pending!==this.pending||this.destroyed)return
          if(n.bus==='music'&&this.frame.forgeStart!==forgeStart)return
          if(hall&&(this.listening!==hall||hall.clock===undefined))return
          const left=when-this.graph.ctx.currentTime
          // A slow request can prime the next tap, never play an old beat.
          if(left>=-.055)this.play(n,Math.max(0,left)-n.delay,gain,pan,false,hall)
        })
      }
      return
    }
    const bus = n.bus ?? this.lib.assets.get(n.id)?.bus ?? 'effects'
    const buffer = n.shape?.steel && this.lib.steel ? this.lib.steel : clip.buffer
    const voice=this.graph.play(buffer, bus, clamp(n.gain * gain, 0, 1.45), n.rate, n.pan + pan, n.delay + delay, false, 0, n.shape)
    hall?.voices.push(voice)
    return voice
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
    // Retire pending bank sounds and speech once. Restart the camp loops
    // from the frozen game clock when reading ends, preserving the mix.
    if(frame.paused==='journal'&&previous.paused!=='journal')this.reset()
    const lang = this.lang
    this.frame = frame
    this.struck = undefined
    this.live = frame.live ?? this.live
    if(this.listening && (frame.scene!=='hall'||frame.paused))this.stopReplies()
    if(this.media||this.unavailable){
      this.lang=frame.lang??lang
      if(this.unlocked&&!this.destroyed)this.media?.update(frame)
      return
    }
    if(!this.stage&&frame.stage&&this.booted)void this.lib.preload(true,this.lang)
    this.stage = frame.stage ?? this.stage
    this.lang = frame.lang ?? this.lang
    if(this.booted && !this.destroyed && (lang!==this.lang || previous.scene!==frame.scene || previous.depth!==frame.depth)){
      this.lib.stream(frame.scene,frame.depth??0,this.lang)
    }
    this.check()
    const g = this.graph
    if (!this.unlocked || !g || this.destroyed) return
    if (frame.scene === 'cold' && previous.scene !== 'cold') this.reset()
    if (previous.air > 0 && frame.air <= 0) this.stopVoice()
    if (this.quenching && frame.scene!=='birth' && frame.scene!=='forge') {
      this.quenching = false
      g.wake()
    }
    const now = g.ctx.currentTime
    g.mix(frame, this.stage, !!this.speaking && this.volumes.voice > 0, now < this.focusUntil ? .28 : 1)
    this.level = g.output.level
    this.voiceLevel = this.speaking && frame.air > 0 && !this.muted ? g.voice.level : 0
    const changed=frame.forgeStart!==previous.forgeStart||frame.forgeBeat!==previous.forgeBeat
    const boarding=!!frame.ascending&&!previous.ascending
    if(boarding){this.pending++;this.focusUntil=0}
    if(changed||boarding||frame.paused&&this.next>=0)g.cancelUpcomingMusic(boarding)
    if (frame.paused) {
      this.next = -1
      return
    }
    const moved = this.next < 0 || Math.abs((now - frame.time) - this.origin) > .094 ||
      frame.time < previous.time || frame.time - previous.time > .35
    const half=frame.forgeBeat===undefined?HALF:frame.forgeBeat/2
    const at=musicTime(frame)
    if (moved||changed) {
      this.origin = now - frame.time
      this.next = Math.max(0, Math.ceil((at - .04) / half))
    }
    const depth=frame.depth??0,layers=frame.layers??0
    if(!this.mixRoom||this.roomKey!==frame.scene||this.roomDepth!==depth||this.roomLayers!==layers){
      this.mixRoom=rooms(frame)
      this.roomKey=frame.scene
      this.roomDepth=depth
      this.roomLayers=layers
    }
    const room = this.mixRoom
    const intensity=musicGain(frame)
    this.bed('music', room.music, room.amount*intensity, moved)
    this.bed('ambience', room.ambience, room.airLevel, moved)
    while (this.next * half <= at + .11) {
      const delay = Math.max(0, this.origin + (frame.time-at) + this.next * half - now)
      for (const item of sequence(frame, this.next)) this.play(item, delay)
      for (const item of melody(frame, this.next)) this.play(item, delay, intensity)
      this.next++
    }
  }

  /** Called once per physical command, before dispatch to the game. */
  ui(action:string) {
    if(this.media&&this.unlocked&&action){
      const n=controls(action)[0]
      if(n)this.media.play('interface',n.id,n.gain,n.rate)
      return
    }
    if(!this.unlocked||!this.graph||this.destroyed||!action)return
    const now=performance.now()
    if(action.startsWith('slider-')){
      if(now<this.detentAt || (this.action===action&&now<this.actionUntil))return
      this.detentAt=now+42
    }
    this.action=action
    this.actionUntil=now+78
    for(const n of controls(action))this.play(n)
  }

  bank(result:Haul) {
    if(this.media&&this.unlocked){this.media.play('effects','coin',.7);return}
    if(this.line && ['low','monster','hurt','hard','boss','forgeReady'].includes(this.line))this.stopVoice(.084)
    if(!this.unlocked||!this.graph)return
    this.focusUntil=this.graph.ctx.currentTime+.49
    for(const n of deposit(result))this.play(n)
  }

  practice(streak:number) {
    if(!this.unlocked)return
    const tone=streak?(streak-1)%4:0
    if(this.media){this.media.hit(tone);return}
    if(!this.graph)return
    const rate=[.84,1,1.12,1.26][tone]
    const face=this.lib.samples.get('anvil')?.buffer??this.firstMetal?.face
    const heel=this.lib.samples.get('hammer')?.buffer??this.firstMetal?.foot
    if(heel)this.graph.play(heel,'effects',streak?.47:.32,.95,0,0,false,0,{lowpass:4700,release:.21})
    if(streak&&face)this.graph.play(face,'effects',.39,rate,0,.003,false,0,{highpass:760,hold:.06,release:.36})
  }

  fx(id: Fx, intensity = 1, pan = 0) {
    if(this.media&&this.unlocked){
      if(id==='anvil')this.media.hit(this.coldHits++)
      else {
        const [n,...rest]=effectNotes(id,this.take++,this.frame)
        if(n)this.media.play('effects',n.id,n.gain*intensity,n.rate)
        if(id==='return')this.media.homeward(rest,this.frame.time)
      }
      return
    }
    if (!this.unlocked || !this.graph) return
    if(id==='ui' && performance.now()<this.actionUntil)return
    if(id==='ping'&&this.speaking&&this.volumes.voice>0)intensity*=.72
    if(id==='trade'||id==='upgrade') {
      const recent=performance.now()<this.actionUntil ? this.action : ''
      const action=id==='upgrade' ? recent==='helper'?'helper':'tank' : recent.startsWith('sell-')?recent:'sell'
      for(const n of transaction(action,this.take++))this.play(n,0,intensity,pan)
      return
    }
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
    // The first strike has no preceding hall tail and its ring lies an octave
    // below the third. Preserve the pitch climb without burying that first tap.
    if(id==='anvil')intensity*=[1.54,.90,.86,.82][Math.min(3,this.coldHits)]
    const notes = bossHit
      ? fractureNotes(this.frame.layers ?? 1, this.frame.depth)
      : effectNotes(id, id === 'anvil' ? this.coldHits++ : this.take++, this.frame)
    if (id === 'anvil' && !this.lib.samples.has('anvil')) {
      // An early thumb must not wait for HTTP or unlock a backlog of
      // strikes. Play the same anvil's close mic and body once. Longer
      // real tails take over from the next gesture after decoding.
      if(this.firstMetal){
        // The real gesture already enforces a 105 ms minimum. Only
        // separate simultaneous presses while the output clock is stopped.
        const offset=this.graph.ctx.currentTime===0?this.attackDelay():0
        const {face,foot}=this.firstMetal
        for(const n of notes){
          if(n.id==='anvil')this.graph.play(face,'effects',n.gain*intensity,n.rate,n.pan,n.delay+offset,false,0,n.shape)
        }
        this.graph.play(foot,'effects',.81*intensity,1.23,.034,offset+.003,false,0,{lowpass:6640})
        return
      }
      const pending = this.pending
      void this.lib.first.then(() => {
        if (pending !== this.pending || !this.graph) return
        const stagger=this.attackDelay()
        for (const n of notes) this.play(n, stagger, intensity, pan, false)
      })
      return
    }
    if(id==='anvil')this.firstMetal=undefined
    const stagger=id==='anvil'?this.attackDelay():0
    for (const n of notes) this.play(n, stagger, intensity, pan)
  }

  // The device clock can advance while the first HTTP request is pending.
  // Reserve each onset at playback time so buffered taps never pile up.
  private attackDelay() {
    const now=this.graph!.ctx.currentTime
    const stagger=Math.max(0,this.nextImpact-now)
    this.nextImpact=now+stagger+.114
    return stagger
  }

  ore(index: number, pan = 0, distance = 0, delaySeconds = 0, cover = 0) {
    if(this.media&&this.unlocked){this.media.play('notes','ore'+index,.67);return}
    if (!this.graph || !Number.isInteger(index) || index < 0 || index >= ORES.length) return
    const at = this.graph.ctx.currentTime + delaySeconds
    this.spray = Math.abs(at - this.sprayTime) < .061 ? this.spray + 1 : 0
    this.sprayTime = at
    const position = clamp(pan, -1, 1) * .95
    if (this.frame.scene === 'boss') {
      const gain=.79*(1-.61*clamp(distance))*(1-index%4*.058-Math.floor(index/4)*.04)/(1+.27*this.spray)
      this.play({ ...note('ore'+index,gain*.24,1,position), shape:{attack:.027,release:.51} }, delaySeconds)
    } else {
      for(const n of replyNotes(index,position,distance,cover,this.spray))this.play(n,delaySeconds)
    }
  }

  bearing(index:number,dx:number,distance:number) {
    if(this.media&&this.unlocked){this.media.play('notes','ore'+index,.78);return}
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
    if(this.media&&this.unlocked&&isDNA(dna)){this.media.play('effects','hammer',.6);return}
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
    const hall=this.listening
    if (clip) {
      const voice=this.graph.play(clip.buffer, 'effects', .77 * mix)
      hall?.voices.push(voice)
    }
    for (const item of strikeRecipe(dna)) this.play(item, 0, mix * (clip ? .45 : 1),0,true,hall)
  }

  listen(dna:DNA) {
    this.stopReplies()
    if(this.destroyed||this.held||this.frame.paused||this.frame.scene!=='hall'||!isDNA(dna))return
    this.listenTo(hallReplies(dna),dna)
  }

  // A verified invitation unlocks the other miner's harmony for guests too.
  duetReply(ores:number[]) {
    this.stopReplies()
    if(this.destroyed||this.held||this.frame.paused||this.frame.scene!=='hall')return
    this.listenTo(ores.flatMap((ore,i)=>[
      note('ore'+ore,.71,1,-.3,.23+i*.31),
      note('ore'+ore,.37,1.5,.32,.32+i*.31),
    ]))
  }

  playGems(ores:number[]) {
    this.stopReplies()
    if(this.destroyed||this.held||this.frame.paused||this.frame.scene!=='hall')return
    this.listenTo(ores.map((ore,i)=>note('ore'+ore,.86,1,0,ores.length>1 ? .17+i*.63 : 0)))
  }

  private listenTo(tones:Note[],dna?:DNA) {
    // Captions belong to the score, including when a sample is still loading
    // or a browser has denied playback. Keep the same origin for every note.
    const hall:Listening={started:performance.now(),tones,voices:[]}
    this.listening=hall
    if(!this.unlocked)return
    if(this.media){this.media.replies(hall.tones,hall.started,!!dna);return}
    const ctx=this.graph?.ctx
    // A gesture can resume Web Audio just after this call. Schedule now and
    // let the clock check retire the voices if the device stays blocked.
    if(!ctx||ctx.state==='closed')return
    hall.clock=ctx.currentTime
    if(dna)this.signature(dna)
    for(const tone of hall.tones)this.play(tone,0,1,0,true,hall)
  }

  get replyStep(){
    const hall=this.listening
    if(!hall)return -2
    let elapsed=(performance.now()-hall.started)/1000
    if(hall.clock!==undefined&&this.graph){
      const played=this.graph.ctx.currentTime-hall.clock
      // Some browsers report a running device whose clock never starts.
      // Retire its queued audio so it cannot replay after the captions.
      if(elapsed-played>.2)this.stopHallAudio(hall)
      else elapsed=played
    }
    for(let k=hall.tones.length-1;k>=0;k--){
      const {delay}=hall.tones[k]
      if(elapsed>=delay)return elapsed-delay<.42?k:k===hall.tones.length-1?-2:-1
    }
    return -1
  }

  get reply(){
    const step=this.replyStep
    return step>=0 ? Number(this.listening!.tones[step].id.slice(3)) : -1
  }

  private stopHallAudio(hall:Listening){
    hall.clock=undefined
    for(const voice of hall.voices)voice.stop(.025)
    hall.voices.length=0
  }

  stopReplies(){
    if(this.listening)this.stopHallAudio(this.listening)
    this.listening=undefined
    this.media?.stopReplies()
  }

  quench(dna: DNA) {
    if (!this.unlocked || !isDNA(dna)) return
    this.fx('quench')
    if(this.media)return
    this.lib.prepare(dna, this.lang, this.live && this.frame.scene !== 'hall' ? 'birth' : 'local', true)
  }

  birth(dna: DNA) {
    if (!this.unlocked || !isDNA(dna)) return
    this.fx('birth')
    if(this.media){this.say(firstWordId(dna));return}
    this.signature(dna)
    this.speakSpirit(dna)
  }

  private speakSpirit(dna: DNA) {
    this.stopVoice()
    const lang=this.lang
    this.waitingUntil = performance.now() / 1000 + .525
    const id = this.speechId
    this.lib.prepare(dna, lang, 'local', true)
    setTimeout(async () => {
      if (this.speechId !== id || this.destroyed) return
      if(!this.lib.spirit(dna,lang))await this.lib.ensure(voiceId(firstWordId(dna),lang))
      if (this.speechId !== id || this.destroyed) return
      const clip = this.lib.spirit(dna, lang) ?? this.lib.line('awaken', lang, false)
      this.speak(clip, 'spirit', firstWords(dna)[lang],lang)
    }, 475)
  }

  private speak(clip: Clip | undefined, speaker: Speaker, text: string,lang:Lang) {
    this.waitingUntil = 0
    if (!this.graph || !this.unlocked || !clip || this.destroyed) return
    const g = this.graph
    const amount = clip.origin === 'fallback' ? .59 : this.stage ? 1.13 : 1.02
    const local = clip.origin === 'local'
    const rate = local ? localRate(speaker, lang) : 1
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
    this.voiceLang=lang
    this.voice = { sound, who: speaker, text, clip, doubles }
    if (this.volumes.voice > 0) g.targetVoiceDuck(this.stage)
  }

  say(id: LineId) {
    this.stopVoice()
    if (!this.unlocked || !Object.hasOwn(LINES, id)) return 0
    // Latch the language at dispatch, including while a clip is in flight.
    this.line=id
    if(this.media)return this.media.say(voiceId(id,this.lang),LINES[id].speaker,this.duration(id))
    const lang=this.lang
    const token = this.speechId
    const speak = () => {
      if (this.speechId !== token || this.destroyed) return
      const line = LINES[id]
      this.speak(this.lib.line(id, lang), line.speaker, line[lang],lang)
    }
    if (this.lib.line(id, lang)) speak()
    else {
      this.waitingUntil = performance.now() / 1000 + 1
      void this.lib.ensure(voiceId(id,lang)).then(speak)
    }
    return this.duration(id)
  }

  async remark(facts: EchoFacts, fallbackLineId: LineId, request = true): Promise<Text | null> {
    if (!this.unlocked || this.frame.scene === 'hall') return null
    if(this.media){this.say(fallbackLineId);return LINES[fallbackLineId]}
    this.stopVoice()
    const lang=this.lang
    this.waitingUntil = performance.now() / 1000 + 1
    const id = this.speechId
    const words = echoWords(facts)
    const clip = await this.lib.remark(facts, lang, this.live && request, fallbackLineId)
    if (this.speechId !== id || this.destroyed) return null
    const actual = clip ? words : LINES[fallbackLineId]
    this.speak(clip ?? this.lib.line(fallbackLineId, lang, false), 'echo', actual[lang],lang)
    return actual
  }

  stopVoice(fade = .032) {
    this.media?.stopVoice()
    this.speechId++
    this.waitingUntil = 0
    this.line=undefined
    this.voice?.sound.stop(fade)
    this.voice?.doubles.forEach(layer => layer.stop(fade))
    this.voice = undefined
    this.voiceLevel = 0
  }

  reset() {
    this.companionSpeaking = false
    this.pending++
    this.stopVoice()
    this.listening=undefined
    this.media?.stopAll()
    this.graph?.stopAll()
    this.graph?.wake()
    this.room = {}
    this.next = -1
    this.quenching = false
    this.coldHits = 0
    this.nextImpact = 0
    this.action=''
    this.actionUntil=0
    this.detentAt=0
    this.struck = undefined
    this.focusUntil = 0
  }

  dispose() {
    this.destroyed = true
    this.reset()
    this.media?.dispose()
    this.graph?.dispose()
    this.graph = undefined
  }
}
