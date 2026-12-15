import { BEAT, BPM, END_AT, LISTEN_AT, REPLY_AT, TAP_WINDOW, forgeBeat, forgeReward, grade, onBeat, scoreBeats, scoreFor, slots, tapScore, type ForgeBpm, type ForgeScore } from './beat.ts'
import { FORMS, ORES, clamp, hash, quantize, stats, sum, type DNA } from './dna.ts'
import { contents, isGeode, type Opened } from './geode.ts'
import { SHADES, shadowed, lockedOn, pursue, species, type Monster } from './shades.ts'
import { SKILL_COSTS, skillCosts, coreCounts, coreReserve, emptyDeep } from './cores.ts'
import type { LineId } from './lines.ts'
import { CHIME_END, LODE_HITS, SEALS, MAX_LEVEL, stratumAt, requiredPower, coreSample, echoPeriod, voiceFloor, BOTTOM, EDGE, EMPTY, FLOORS, ROCK, ROWS, RUBBLE, SEAL, SIDE, WIDTH, at, capacity, returnMargin, drainRate, floorAt, grid, seamStrength, pingReach, tankRate, RIDGE, bendAt, newShaft, type OreBlock } from './mine.ts'
import { blank, counts, fresh, type History, type Profile } from './profile.ts'

export type Phase = 'cold' | 'camp' | 'mine' | 'return' | 'collapse' | 'shop' | 'forge' | 'fire' | 'quench' | 'birth' | 'hall' | 'vista' | 'geode'
export type Cue =
  | 'jumpBlocked' | 'vent'
  | 'depth' | 'miss' | 'full' | 'reserve' | 'short' | 'gained' | 'ready' | 'rerolled' | 'blocked' | 'stunned'
  | 'cooldown' | 'bag' | 'low' | 'monster' | 'hurt' | 'kill' | 'hard' | 'upgrade' | 'boss' | 'fire'
  | 'saved' | 'trade' | 'flawless' | 'listen' | 'reply' | 'perfect' | 'discharge' | 'pulse' | 'pick' | 'noOre'
  | 'echoOre' | 'tankCost' | 'noShop' | 'sample' | 'tooSoon' | 'paid' | 'return' | 'lost' | 'max' | 'needPick'
export type Fx =
  | 'anvil' | 'title' | 'dive' | 'step' | 'ping' | 'hit' | 'rock' | 'resonant' | 'flawless'
  | 'monster' | 'hurt' | 'kill' | 'low' | 'collapse' | 'return' | 'trade' | 'upgrade' | 'bellows' | 'hammer'
  | 'miss' | 'boss' | 'break' | 'vista' | 'etch' | 'ui' | 'error'
export type GameEvent =
  | { type:'bounty';air:number;ore:number;loot:number;core:number }
  | { type: 'fx'; id: Fx; power: number; pan: number }
  | { type: 'line'; id: LineId; after: number }
  | { type: 'cue'; id: Cue; n: number }
  | { type: 'phase'; phase: Phase }
  | { type: 'impact'; x: number; y: number; ore: number; resonance: boolean; broke: boolean; amount: number }
  | { type:'geode'; action:'found'|'shake'|'note'|'crack'; i:number }
  | { type: 'ore'; i: number; x: number; y: number; distance: number }
  | { type: 'bearing'; i:number; dx:number; distance:number }
  | { type: 'bank'; result: History; record: boolean; x:number; y:number; rare:number; flawless:number }
  | { type: 'remark'; kind: 'haul' | 'memory'; coins: number; floor: number; collapsed: boolean }
  | { type: 'chord' | 'save' | 'reroll' | 'mineChanged' | 'quench' | 'birth' | 'cut' }
export type { Monster } from './shades.ts'
export type Vec = { x: number; y: number }
type EchoReply = { at: number; i: number; x: number; y: number; distance: number }
export const MIN_MIX = 3
export const MAX_MIX = 8
export const TANK_COST = 42
export const ECHO_COST = 2
export const TANK_PRICES = [TANK_COST,458,1690,3170] as const
export const LINK_COSTS = [[3,ECHO_COST],[6,5],[7,7],[10,8]] as const
export const SHADE_PRICE = 19
export { SKILL_COSTS }
export const SKILL_GAIN=[12,15,2] as const
export const SHADE_ID = ORES.length
export const PING_DELAY = 3.6
export const QUENCH = 2.15
export const CLIMB = 1.3
export const COMBO_STEP = 4
export const QUICK_MAX = 2
export const DROP = .106
// One tile above ground on both crossings of the same parabola.
const RISE = .36, CREST = .53, LAND = RISE+CREST, RECOVER = 1.15
export const DOWN = {x: 0, y: 1}
const START = { power: 1, window: .122, strikeAir: .8, bonus: 0, gift: '', trait: 'starter', roll: 0, dominant: 0, tint: '#ffd15e' }
const NO_TIME = -1e4

export class DigGame {
  archive=false
  landmarks:readonly {x:number;y:number;lost:boolean}[]=[]
  phase: Phase = 'cold'
  from: Phase = 'camp'
  events: GameEvent[] = []
  time = 0
  entered = 0
  strikes = 0
  latency = 0
  cinematic = 0
  assist = false
  stage = false
  attract = false
  paused = false
  x = 0
  y = 0
  deepest = 0
  dir: Vec = DOWN
  facing = 1
  air = 52
  bag = blank()
  gems = blank()
  shadow = 0
  deepCores = emptyDeep()
  get carriedCores(){return coreCounts(this.shadow,this.deepCores)}
  get homeSong(){return this.phase==='return'&&this.shadow>0&&this.bag.filter(n=>n>0).length>=3}
  get storedCores(){return coreCounts(this.p.shadows,this.p.deepCores)}
  nextBlock?:OreBlock
  earnedBlock?:OreBlock
  shaft?:{turn:number;landing:number;source?:OreBlock}
  get targetHealth(){
    if(this.phase!=='mine'||this.targeting||this.outOfReach)return
    const x=this.x+this.dir.x,y=this.y+this.dir.y,tile=this.get(x,y)
    if(tile<ROCK&&tile!==RUBBLE)return
    const max=seamStrength(y,tile),remaining=Math.max(0,max-this.damage[at(x,y)])
    return {max,remaining,locked:tile!==RUBBLE&&!this.canBreak(y)}
  }
  fromSurface=false
  private selectedStop=-1
  skillPage=false
  spoils=-1
  get lift(){
    return this.liftStops.at(-1)!
  }
  get bend(){return bendAt(this.grid,this.x,this.y)}
  get liftStops(){
    // New trips stop only at the entrances to unlocked biomes.
    const stops=[0]
    if(this.pick){
      for(const row of SEALS.slice(0,Math.min(this.p.seals,2))){
        if(this.canBreak(row+1))stops.push(row)
      }
    }
    return stops
  }
  chooseStop(row:number){
    if(this.phase!=='camp'||this.paused||!this.liftStops.includes(row))return false
    this.fromSurface=row===0
    this.selectedStop=row
    return true
  }
  get destination(){
    return this.fromSurface?0:this.selectedStop>0&&this.liftStops.includes(this.selectedStop)?this.selectedStop:this.lift
  }
  get bossOre(){return this.zone===2&&this.p.seals===3?10:4*this.zone+3}
  grid: Int8Array
  damage: Float32Array
  flash: Float64Array
  bossHits = 0
  bossWave: { x:number; start:number; hits:number } | null = null
  bossReply: { at:number; result:'evade'|'counter'|'hurt'; cost:number } | null = null
  get waveDuration(){return (4-this.zone*.5)*BEAT}
  get countersLeft(){return this.bossWave?this.bossWave.hits+(this.zone?2:1)-this.bossHits:0}
  bossKnown = false
  crossing = NO_TIME
  orePage = 0
  form = 0
  stones:number[]=[]
  prize:Opened|null=null
  stoneIndex=0
  guess=-1
  rattledAt=NO_TIME
  openedAt=NO_TIME
  mob: Monster | null = null
  private nextEncounter = 3
  helped = 0
  private nextHelp = 0
  private inAt = 0
  private strikeCount = 0
  private lastMove = NO_TIME
  private sealStep = false
  private reachUntil = NO_TIME
  get outOfReach(){return this.phase==='mine' && this.time<this.reachUntil && !this.targeting}
  private lastGravity = 0
  private takeoff = NO_TIME
  private jumpSide = 0
  jumping = false
  private lastBossBeat = NO_TIME
  private taught = new Set<string>()
  private wave: EchoReply[] = []
  private rareReplies: EchoReply[] = []
  private finalNote = Infinity
  private source?: EchoReply
  combo = 0
  private firedReply = false
  forgePreview = false
  pingsUsed = 0
  nextPingBonus = 0
  divePingBonus = 0
  lastPing = NO_TIME
  lastStrike = NO_TIME
  lastDamage = NO_TIME
  lastPerfect = NO_TIME
  lastStep = NO_TIME
  lastBreak = NO_TIME
  lastSwing: Vec = DOWN
  pingOrigin = { x: 0, y: 0 }
  mix = blank()
  heat: ForgeScore = scoreFor([1,1,1,0], 0)
  forgeCoins=0
  forgeNonce = 0
  low = false
  private lowAt = NO_TIME
  hard = false
  sampled=-1
  firstForgeAt = -1
  firstClearAt = -1
  constructor(public p: Profile, stage = false) {
    this.stage = stage
    this.grid = grid(p)
    this.damage = new Float32Array(this.grid.length)
    this.flash = new Float64Array(this.grid.length).fill(NO_TIME)
    this.air = this.cap
  }
  get age() { return this.time - this.entered }
  get pick() { return this.p.picks[this.p.equipped] }
  // Forging and a reroll replace the DNA object. Keep the derived readout
  // private so checkpoints never depend on a cache or a client's numbers.
  #equipped?:DNA
  #readout?:ReturnType<typeof stats>
  get tool() {
    const dna=this.pick?.dna
    if(!dna)return START
    if(!this.#readout||dna!==this.#equipped){
      this.#readout=stats(dna)
      this.#equipped=dna
    }
    return this.#readout
  }
  get floor() { return floorAt(this.y) }
  get cap() { return capacity(this.p.tank) }
  get reserve() { return returnMargin(this.y, this.p.tank) }
  get hitWindow() { return this.tool.window + (this.stage ? .032 : 0) }
  get onPulse() { return onBeat(this.time, this.hitWindow, this.latency) }
  get alarmAt() { return Math.max(this.cap * .29, this.reserve + 8) }
  get echoSwing() {
    const beat=this.p.helper?2.75:3
    const offset=(this.nextHelp-this.time)%beat
    return ((.455-offset+beat)%beat)
  }
  // Keep the first wave's radius stable while its replies are still travelling.
  get range() { return pingReach(this.p.helper) + (this.pingsUsed <= 1 ? this.divePingBonus : 0) }
  /** Travel from Echo's discs to the point where Kubit requested the pulse. */
  get carrierTime() { return .334 + Math.min(.292, this.pingOrigin.y * .013) }
  // Even a fully upgraded sweep and its directional tail finish before
  // the player can send another. The opening six rows keep their tempo.
  get waveStep() { return Math.min(.17,(PING_DELAY-.71-this.carrierTime)/this.range) }
  get bearing(){
    const r=this.source
    if(!r || this.time-this.finalNote>2.5 || this.phase!=='mine' || this.atBoss || this.mob || this.low ||
      this.get(r.x,r.y)!==r.i)return
    return r
  }
  /** Give the first return trip to the ore. Late distant answers may
   * continue under the guide. Hazards and the seal still have priority. */
  get listening() {
    return this.phase==='mine' && !this.low && !this.atBoss &&
      (this.time-this.lastPing < this.carrierTime + Math.min(1.33,this.range*this.waveStep+.13) ||
        this.time>=this.finalNote-.08 && this.time<this.finalNote+.54 && (!!this.source || this.rareReplies.length>0))
  }
  get skillRanks() { return [...this.p.skills,this.p.pingRank] }
  get pingLimit() { return 1 + this.p.pingRank }
  get pingsLeft() { return this.pingLimit - this.pingsUsed }
  get cooldown() { return Math.max(0, this.lastPing + PING_DELAY - this.time) }
  get zone(){return stratumAt(this.y)}
  get seal(){return SEALS[this.zone]}
  get needed(){return LODE_HITS[this.zone]}
  get atBoss() { return this.y === this.seal - 1 && this.get(this.x,this.seal)===SEAL }
  get unlocked(){return Math.min(2,this.p.seals)}
  get nextTank(){return TANK_PRICES[this.p.tank]??0}
  get nextLink():readonly [number,number]|undefined{return LINK_COSTS[this.p.helper]}
  get latestPage(){return Math.max(0,Math.min(this.unlocked,Math.floor(this.p.stock.findLastIndex(n=>n>0)/4)))}
  get resistance(){return requiredPower(this.y+1)}
  get depth() { return this.y }
  get inPit() { return this.phase === 'mine' || this.phase === 'collapse' || this.phase === 'return' || this.phase === 'vista' }
  get mixTotal() { return sum(this.mix) }
  get mixFlawless() { return this.mix.some((n, i) => n > 0 && this.p.flawless[i] > 0) }
  get forging() { return this.phase === 'fire' || this.phase === 'forge' || this.phase === 'quench' || this.phase === 'birth' }
  get targeting(){return this.mob && lockedOn(this.mob,this.x,this.y,this.time)?this.mob:null}
  get danger() {
    if (!this.mob || this.mob.stun > this.time) return 0
    return clamp(1 - Math.hypot(this.mob.x - this.x, this.mob.y - this.y) / 6)
  }
  get layers() {
    if (this.phase === 'fire'){
      let layers=0
      for(let i=0;i<this.heat.results.length;i++)if(this.heat.results[i]===2)layers++
      return layers
    }
    return this.inPit ? this.bossHits : 0
  }
  get hearing() { return clamp(1 - Math.max(0, this.floor - voiceFloor(this.p.helper)) * .19) }
  get sellable() { return sum(this.p.stock) + this.p.shadows }
  private emit(e: GameEvent) { this.events.push(e) }
  private fx(id: Fx, power = 1, pan = 0) { this.emit({ type: 'fx', id, power, pan }) }
  private say(id: LineId, after = 0) { this.emit({ type: 'line', id, after }) }
  cue(id: Cue, n = 0) { this.emit({ type: 'cue', id, n }) }
  save() { this.emit({ type: 'save' }) }
  private teach(id: LineId, after = 0) {
    if (this.taught.has(id)) return
    this.taught.add(id)
    this.say(id, after)
  }
  phaseTo(phase: Phase, shot = 0) {
    this.bossWave=this.bossReply=null
    this.phase = phase
    this.skillPage=false
    this.takeoff = NO_TIME
    this.jumping = false
    this.jumpSide = 0
    this.forgePreview = false
    this.clearWave()
    this.entered = this.time
    this.cinematic = shot
    this.emit({ type: 'phase', phase })
  }
  coldStrike() {
    if (this.phase !== 'cold' || this.strikes > 0 && this.time - this.lastStrike < .105) return
    this.strikes++
    this.lastStrike = this.time
    this.fx('anvil', .68 + this.strikes * .14)
    if (this.strikes >= 4) {
      this.phaseTo('camp', 1.2)
      this.fx('title')
      this.say('open', .85)
    }
  }
  dive(announce = true) {
    if (!['camp','birth'].includes(this.phase)) return
    const landing=this.destination
    this.selectedStop=-1
    this.fromSurface=false
    const source=this.earnedBlock??this.nextBlock
    this.earnedBlock=undefined
    this.shaft={turn:this.p.dives,landing,...(source?{source:{...source}}:{})}
    this.grid=newShaft(this.p,this.p.dives,landing,source)
    this.spoils=-1
    this.damage.fill(0)
    this.flash.fill(NO_TIME)
    this.bag = blank()
    this.stones=[]
    this.gems = blank()
    this.shadow = 0
    this.deepCores = emptyDeep()
    this.assist = this.assist || this.stage
    this.air = this.cap
    this.combo=0
    this.helped = 0
    this.x=0
    this.y=this.deepest=landing
    this.reachUntil=NO_TIME
    this.sealStep=false
    this.dir = DOWN
    this.inAt = this.time
    this.lastGravity = this.time
    this.divePingBonus = this.nextPingBonus
    this.nextPingBonus = 0
    this.pingsUsed = 0
    this.lastStep = this.lastDamage = this.lastMove = this.lastStrike = this.lastPerfect = this.lastPing = this.lastBossBeat = NO_TIME
    this.crossing=NO_TIME
    this.nextHelp = this.time + echoPeriod(this.p.helper)
    this.low = this.hard = this.bossKnown = false
    this.sampled=-1
    this.strikeCount = this.bossHits = 0
    this.nextEncounter=landing+3
    this.mob = null
    this.phaseTo('mine', this.p.met ? .6 : 2.5)
    if (announce) this.fx('dive')
    if (!this.p.met) {
      this.say('who', .65)
      this.say('meet', 2.71)
      this.p.met = true
      this.save()
    } else if (announce && this.p.history.length) {
      const h = this.p.history[0]
      this.emit({type:'remark', kind:'memory', coins:0, floor:h.floor, collapsed:h.lost})
    }
    this.emit({ type: 'mineChanged' })
  }
  private clearWave(){
    this.wave.length=this.rareReplies.length=0
    this.source=undefined
    this.finalNote=Infinity
  }
  ping() {
    if (this.phase !== 'mine') return
    if (this.paused) return
    if (!this.pingsLeft) { this.cue('cooldown', 0); return }
    if (this.cooldown > 0) { this.cue('cooldown', Math.ceil(this.cooldown)); return }
    this.cinematic = 0
    this.pingsUsed++
    this.lastPing = this.time
    this.pingOrigin = {x: this.x, y: this.y}
    this.fx('ping')
    this.clearWave()
    // An initial travel from the stall accelerates through previously opened shafts.
    for (let row = Math.max(1, this.y - 3); row <= Math.min(BOTTOM - 1, this.y + this.range); row++) {
      for (let x = -SIDE; x <= SIDE; x++) {
        const i = this.get(x, row)
        const distance = Math.hypot(x - this.x, row - this.y)
        if (i < 0 || distance > this.range) continue
        const silence = shadowed(this.mob,x,row)
        if (!silence) this.wave.push({at: this.time + this.arrival(x, row), i, x, y:row, distance})
      }
    }
    this.wave.sort((a,b) => a.at - b.at)
    // The last ring singles out one real vein. Equal prices keep nearest-first order.
    this.rareReplies=this.wave.filter(r=>r.i%4>=2).sort((a,b)=>ORES[b.i].price-ORES[a.i].price)
    if(this.rareReplies.length)this.finalNote=this.wave.at(-1)!.at+.23
    if (this.mob) {
      this.mob.stun = this.time + SHADES[this.mob.kind].freeze
      this.cue('stunned')
    } else if (!this.rareReplies.length) this.teach('ping', 1.37 + this.carrierTime)
  }
  arrival(x: number, row: number) {
    const {x:px,y:py} = this.pingOrigin
    return this.carrierTime + Math.hypot(x - px, row - py) * this.waveStep
  }
  get(x: number, y: number) {
    if (y < 0 || y > BOTTOM || y>(SEALS[this.p.seals]??BOTTOM) || Math.abs(x) > SIDE) return EDGE
    return this.grid[at(x,y)]
  }
  canBreak(y: number) { return this.tool.power + .001 >= requiredPower(y) }
  private spendAir(cost: number) { this.air = Math.max(0, this.air - cost * tankRate(this.p.tank)) }
  private takeAttack(base:number){
    const before=this.air
    this.spendAir(base*(1-this.p.skills[1]*SKILL_GAIN[1]/100))
    this.lastDamage=this.time
    this.fx('hurt')
    return before-this.air
  }
  private cut(x: number, y: number) {
    const index = at(x,y)
    if (y >= ROWS && this.grid[index]!==RUBBLE&&!this.p.cleared.includes(index)) this.p.cleared.push(index)
    this.grid[index] = EMPTY
    this.emit({type:'mineChanged'})
  }
  // Keep the launch tile as the last safe foothold during flight. The save,
  // sonar, ore and depth counters only change position on a legal landing.
  get jumpReady(){return this.phase==='mine' && this.time-this.takeoff>=RECOVER}
  get jumpLift(){
    if(!this.jumping)return 0
    const t=this.time-this.takeoff
    const height=t*(LAND-t)/(RISE*CREST)
    return this.y>=2 ? Math.min(1,height) : height
  }
  get jumpShift(){
    if(!this.jumping || !this.jumpSide)return 0
    const u=clamp((this.time-this.takeoff-RISE)/(CREST-RISE))
    return this.jumpSide*u*u*(3-2*u)
  }
  private steerJump(dx:number){
    if((dx!==1&&dx!==-1)||this.time-this.takeoff>RISE)return
    this.facing=dx
    const head=this.get(this.x+dx,Math.max(0,this.y-1))
    this.jumpSide=head===EMPTY?dx:0
  }
  leap(dx=0){
    if(!this.jumpReady||this.paused||this.air<=0)return
    this.reachUntil=NO_TIME
    if(this.get(this.x,this.y+1)===EMPTY){this.cue('jumpBlocked',1);return}
    if(this.y>0&&this.get(this.x,this.y-1)!==EMPTY){this.cue('jumpBlocked');return}
    this.cinematic=0
    this.takeoff=this.time
    this.jumping=true
    this.jumpSide=0
    this.steerJump(dx)
    this.fx('step',.54)
  }
  private updateJump(){
    const x=this.x+this.jumpSide
    const ledge=this.jumpSide!==0 && this.get(x,this.y)!==EMPTY
    const y=this.y-(ledge?1:0)
    const landing=this.takeoff+(ledge?CREST:LAND)
    if(this.time<landing)return
    this.jumping=false
    this.jumpSide=0
    if(x!==this.x && this.get(x,y)===EMPTY && this.get(x,Math.max(0,this.y-1))===EMPTY)this.move(x,y)
    this.lastGravity=landing
    this.lastStep=this.time
    this.fx('step',.72)
  }
  private move(x: number, y: number) {
    this.reachUntil=NO_TIME
    this.sealStep=this.atBoss && x!==this.x && y===this.y
    const turning=x!==this.x&&this.bend
    this.lastMove = this.lastGravity = this.lastStep = this.time
    const previous=this.zone
    this.x = x
    this.y = y
    if(turning&&!this.bend)this.dir=DOWN
    if(this.zone>previous && y>this.deepest){
      this.crossing=this.time
      this.cinematic=1.92
      this.mob=null
      this.bossKnown=false
      this.fx('vista',.73)
      this.teach(this.zone===1?'brass':'hush',.48)
      this.cue('depth')
    }
    // An upgraded tank captures air once per fresh two-floor band.
    // Deepest survives jumps, revisits and resuming an interrupted trip.
    if(this.p.tank && y>this.deepest && y%(2*ROWS)===0 && this.air>0){
      const refill=this.p.tank===MAX_LEVEL?(this.zone===2?84:51):25+this.p.tank
      const gain=Math.min(this.cap-this.air,refill)
      this.air+=gain
      if(this.air>this.alarmAt)this.low=false
      if(gain>=1)this.cue('vent',Math.floor(gain))
    }
    this.deepest = Math.max(y, this.deepest)
    // Passing an old shaft should not trigger attacks from another room.
    if(this.mob && y-this.mob.y>4.82)this.mob=null
    if (y>=this.nextEncounter && !this.mob && y<this.seal-3 && this.time-this.crossing>1.55
      && this.time-this.lastDamage>2 && this.get(x,y+1)!==EMPTY)this.spawn()
    if(this.atBoss)this.dir=DOWN
    if (this.atBoss && !this.bossKnown) {
      this.mob = null
      this.bossKnown = true
      this.bossHits = 0
      this.cinematic = 1.15
      this.fx('boss')
      this.say('boss')
      this.cue('boss')
    }
  }
  private spawn() {
    const kind=species(this.y)
    this.nextEncounter=this.y+(this.zone===0?14:this.zone===1?13:12)
    const s=SHADES[kind]
    const x = this.x + (this.x > 2 ? -1 : 1) * 3.25
    this.mob = {kind,x, y: this.y - .32, hp:s.hp, stun:0, born:this.time, touch:0}
    this.fx('monster', .8, clamp((x - this.x) / 4, -1, 1))
    this.cue('monster',kind)
    if(this.pingsLeft)this.teach('monster',.38)
  }
  private hitMonster(perfect: boolean) {
    const m = this.mob!
    this.lastSwing = {x: Math.sign(m.x - this.x), y: 0}
    this.facing = this.lastSwing.x || this.facing
    m.hp -= perfect ? 3 : this.pick && m.kind!==3?2:1
    this.fx(perfect ? 'resonant' : 'hit')
    this.emit({type:'impact', x:m.x, y:m.y, ore:EDGE, resonance:perfect, broke:m.hp <= 0, amount:0})
    if (m.hp <= 0) {
      const loot=SHADES[m.kind].loot
      const core=Math.floor(m.kind/2)
      this.shadow+=loot
      if(core>0)this.deepCores[core-1]+=loot
      this.mob = null
      const air=Math.min(this.cap-this.air,3+this.zone*2+this.p.skills[2]*SKILL_GAIN[2])
      this.air+=air
      if(this.air>this.alarmAt)this.low=false
      const ore=perfect?this.zone*4+2:-1
      if(ore>=0)this.bag[ore]++
      this.emit({type:'bounty',air,ore,loot,core})
      this.fx('kill')
    } else if (perfect) {
      // Keep a resonant target in reach for the following beat. Repeated
      // off-beat strikes still hurt, but no longer pin a pursuing shade.
      m.stun = Math.max(m.stun, this.time + .873)
      m.x += this.facing * .15
    }
  }
  // The guardian marks the column of the first hit in each three-hit phrase.
  // A counter uses the same accepted hits as the seal, never extra taps.
  private resolveWave(counter=false) {
    const wave=this.bossWave
    if(!wave||!counter&&this.time-wave.start<this.waveDuration)return
    this.bossWave=null
    const evaded=this.x!==wave.x||!this.atBoss||this.jumping
    const cost=counter||evaded?0:this.takeAttack(2+this.zone)
    this.bossReply={at:this.time,result:counter?'counter':evaded?'evade':'hurt',cost}
    if(!cost)this.fx('resonant',.55)
  }
  private hitBoss(perfect: boolean, rushed: boolean) {
    // A resumed trip may start on the seal without crossing its entry trigger.
    this.bossKnown=true
    const b = Math.round((this.time - this.latency) / BEAT)
    // A miss cancels the lead-in, never a light already earned. A player
    // may rest between the two correct strikes, including across a save.
    const starting = this.zone > 0 && this.bossHits === 1
    if (starting && (!perfect || rushed)) this.lastBossBeat = NO_TIME
    if (rushed && perfect) { this.fx('hit'); return }
    if (perfect && b !== this.lastBossBeat) {
      const needsPair = starting && this.lastBossBeat === NO_TIME
      this.lastBossBeat = b
      if (needsPair) {
        this.fx('resonant')
        this.lastPerfect = this.time
        return
      }
      this.bossHits++
      if(this.bossWave&&this.countersLeft<=0)this.resolveWave(true)
      if(this.bossHits%3===1&&this.bossHits+1<this.needed){
        this.bossWave={x:this.x,start:this.time,hits:this.bossHits}
        this.bossReply=null
        this.fx('boss',.36)
      }
      this.fx('resonant', 1 + this.bossHits / 9)
      this.lastPerfect = this.time
      this.emit({type:'impact',x:this.x,y:this.seal,ore:this.bossOre,resonance:true,broke:this.bossHits === this.needed,amount:0})
      if (this.bossHits >= this.needed && this.air > 0) this.reveal()
    } else if (!perfect) {
      this.spendAir(1.2+this.zone*.6)
      this.fx('miss')
      this.cue('miss')
    }
  }
  private reveal() {
    this.p.opened = true
    this.spoils=this.bossOre
    this.p.seals=Math.max(this.zone+1,this.p.seals)
    if (this.firstClearAt < 0) this.firstClearAt = this.time
    const vein=this.spoils
    this.bag[vein]+=3
    this.gems[vein]++
    this.phaseTo('vista', 5.5)
    this.fx('break')
    this.say(this.zone===0?'vista':this.zone===1?'below':'last', 1.85)
    this.save()
  }
  dig(dx: number = this.dir.x, dy: number = this.dir.y) {
    if (this.phase !== 'mine' || Math.abs(dx) + Math.abs(dy) !== 1) return
    this.cinematic = 0
    // Jump is a separate action. Never move into air or climb a freshly
    // opened ceiling tile, even on the last row of a seal room.
    const guardian=this.atBoss
    this.reachUntil=NO_TIME
    if(this.jumping){this.steerJump(dx);return}
    if(dy<0 && !this.targeting){
      const above=this.get(this.x,this.y-1)
      if(above===EMPTY||above===EDGE||above===RIDGE||above===SEAL){
        this.reachUntil=this.time+1.08
        if(guardian||this.dir.y<0)this.dir=DOWN
        return
      }
    }
    // A quick change of direction updates the aim immediately. The next
    // step and the next strike still have their normal cooldowns.
    this.dir = guardian?DOWN:{ x:dx, y:dy }
    if (this.time - this.lastMove < .078 && !(guardian&&this.sealStep&&dy===1)) return
    const x = this.x + dx, y = this.y + dy, tile = this.get(x,y)
    if (dx) this.facing = dx
    const fight = this.targeting
    if(tile===RIDGE&&!fight){this.fx('error',.27);return}
    if (tile === EMPTY && !fight) {
      this.move(x,y)
      this.fx('step', .48)
      return
    }
    if (this.time - this.lastStrike < .225) return
    if (tile === EDGE && !fight) { this.cue('blocked'); return }
    const perfect = this.onPulse
    const beat = (time:number) => Math.round((time-this.latency)/BEAT)
    const gap = beat(this.time)-beat(this.lastStrike)
    // Only one playable strike per beat advances the chain. A second tap
    // on the same pulse cannot earn another discount.
    const canCut = tile===RUBBLE || this.canBreak(y)
    const playable = fight || tile===SEAL || canCut
    // Held directions repeat faster than a beat. They may reach a deep
    // seal but cannot play it, even with a pick that widens the window.
    const rushed = tile===SEAL && !fight && this.zone>0 && this.bossHits>0 && this.time-this.lastStrike<BEAT*.7
    if(!perfect || !playable || gap===0 || rushed)this.combo=0
    else this.combo=gap===1?this.combo+1:1
    const discount=this.combo>0 && this.combo%COMBO_STEP===0
    this.lastStrike = this.time
    this.lastSwing = {x:dx,y:dy}
    this.strikeCount++
    this.spendAir(this.tool.strikeAir*(discount?.5:1))
    if (!this.air) { this.collapse(); return }
    if (fight) { this.hitMonster(perfect); return }
    if (tile === SEAL) {
      this.hitBoss(perfect,rushed)
      if (this.air <= 0) this.collapse()
      return
    }
    if (!canCut) {
      this.fx('error')
      this.hard = true
      if(this.pick && this.sampled<0 && y>CHIME_END){
        this.sampled=coreSample(y)
        const amount=perfect?2:1
        this.bag[this.sampled]+=amount
        this.fx('rock',.74)
        this.emit({type:'impact',x,y,ore:this.sampled,resonance:perfect,broke:false,amount})
        this.cue('sample',this.sampled)
      }else this.cue('hard',requiredPower(y))
      this.teach('hard')
      return
    }
    this.hard=false
    const tool = this.tool
    const form=this.pick?.dna.form??0
    const broke=this.breakTile(x,y,tile,perfect,1)
    if(!broke || this.phase!=='mine')return
    if(dy<0)this.dir=DOWN
    else this.move(x,y)
    if (this.y === 1 && !perfect) this.teach('strike', .1)
    if (this.y >= 5 && !this.pick && sum(this.bag) >= MIN_MIX) this.teach('forgeReady', .25)
    // Forms never skip sealed floors or trigger an extra boss strike.
    const extra=(cx:number,cy:number,fraction:number)=>{
      const id=this.get(cx,cy)
      if(this.air<tool.strikeAir*2 || (id!==RUBBLE && (id<ROCK || !this.canBreak(cy))))return false
      this.spendAir(tool.strikeAir*(form===1?.82:.71))
      return this.breakTile(cx,cy,id,perfect,fraction)
    }
    if(form===1 && dy===1 && !this.atBoss){
      if(extra(x,y+1,perfect?.977:.654))this.move(x,y+1)
    }else if(form===2){
      extra(x-dy,y+dx,.784)
      extra(x+dy,y-dx,.784)
    }
    if(!this.air)this.collapse()
  }
  private breakTile(x:number,y:number,tile:number,perfect:boolean,fraction:number){
    const index=at(x,y),tool=this.tool
    const roll=hash(this.p.seed ^ this.strikeCount ^ this.p.dives * 719 ^ index * 91)
    const main=fraction===1,discord=tool.trait==='discord' && roll%4===0
    const boost=perfect?1+this.p.skills[0]*SKILL_GAIN[0]/100:1
    this.damage[index]+=tool.power*(perfect?1.78*boost:1)*(discord?1.8:1)*fraction
    const broke=tile===RUBBLE || this.damage[index]+.001>=seamStrength(y,tile)
    let amount=0
    if(perfect)this.lastPerfect=this.time
    if(broke){
      const newStone=tile!==RUBBLE && isGeode(this.p.seed,x,y)&&!this.p.cleared.includes(index)
      this.cut(x,y)
      if(newStone){
        this.stones.push(index)
        this.emit({type:'geode',action:'found',i:index})
      }
      if(tile>=0){
        // Reward a deliberate side cut in a deep vein. A hammer's
        // splash, a drill's follow-through and renewable ore do not qualify.
        const side=main && y>=ROWS && y===this.y && x!==this.x
        amount=1+Number(!this.pick&&y<=2)+Number(perfect)+Number((roll>>>8)%1000<tool.bonus*1000)+Number(this.stage)+Number(discord)+Number(side)
        this.bag[tile]+=amount
        const flawless=perfect && (roll%100<36 || !this.pick && sum(this.gems)===0)
        if(flawless){
          this.gems[tile]++
          this.fx('flawless',main?1:.54)
          this.cue('flawless')
          this.teach('perfect',.12)
        }
      }
      this.lastBreak=this.time
    }
    if(main)this.fx(perfect?'resonant':broke?'rock':'hit',tile===ROCK?.85:1)
    this.emit({type:'impact',x,y,ore:tile,resonance:perfect,broke,amount})
    if(discord){this.spendAir(.55);this.cue('discharge')}
    return broke
  }
  private updateMonster(dt: number) {
    const m = this.mob
    if (!m || m.stun > this.time) return
    const strain=SHADES[m.kind]
    const side=m.x<this.x?-1:1
    const dist=pursue(m,this.x,this.y,this.time,dt,this.floor)
    if(dist>=.71*strain.size || m.touch>this.time || this.time-m.born<.72)return
    // A close pass underneath buys only a short recovery on landing.
    if(this.jumpLift>.56 && m.y>=this.y-.28){
      m.touch=this.time+.72
      return
    }
    m.touch=this.time+3.2
    m.stun=this.time+.75
    m.x=this.x+side*1.92
    this.takeAttack(strain.air)
    let taken=0
    for(let k=0;k<(m.kind===4||m.kind===5?2:1);k++){
      const i=this.bag.findLastIndex(n=>n>0)
      if(i<0)break
      this.bag[i]--
      this.gems[i]=Math.min(this.bag[i],this.gems[i])
      taken++
    }
    this.cue('hurt',taken)
    this.teach('hurt')
  }
  climb() {
    if (this.phase !== 'mine' && this.phase !== 'vista') return
    // Boarding is the last decision. The lift animation is always safe.
    if(this.air<=0){this.collapse();return}
    this.mob = null
    this.phaseTo('return')
    this.fx('return')
  }
  get failure(){
    if(this.phase!=='collapse')return null
    if(this.lastDamage===this.entered)return this.atBoss?'guardian':'shade'
    if(this.lastStrike===this.entered)return 'strike'
    return 'air'
  }
  retry(){
    if(this.phase!=='collapse'||this.paused)return
    // Settlement must precede a new grid. A second retry is a no-op.
    this.bank(true)
    this.dive(false)
    this.fx('dive')
  }
  private collapse() {
    if (this.phase === 'collapse') return
    this.air = 0
    this.mob = null
    this.bossHits = 0
    this.phaseTo('collapse')
    this.cue('lost')
  }
  private bank(lost: boolean) {
    const p = this.p
    const haul = this.bag.slice()
    let drops = this.shadow
    if (lost) {
      let lose = Math.ceil((sum(haul) + drops + this.stones.length) / 2)
      const broken=Math.min(this.stones.length,lose)
      this.stones.length-=broken
      lose-=broken
      for (let i = haul.length-1; i >= 0; i--) {
        const take = Math.min(lose, haul[i])
        haul[i] -= take
        lose -= take
      }
      drops -= lose
      p.marks.unshift({ x:this.x, y:this.y, dive:p.dives + 1 })
      p.marks.length = Math.min(20, p.marks.length)
    }
    p.dives++
    this.spoils=-1
    p.shadows += drops
    // A collapse consumes common cores before rarer ones.
    const hush=Math.min(this.deepCores[1],drops)
    p.deepCores[1]+=hush
    p.deepCores[0]+=Math.min(this.deepCores[0],drops-hush)
    p.geodes.push(...this.stones)
    for (let i = 0; i < ORES.length; i++) {
      p.stock[i] += haul[i]
      p.flawless[i] += Math.min(haul[i],this.gems[i])
    }
    p.stock[0] += this.helped
    const floor = floorAt(this.deepest)
    const result = { floor, lost, count:sum(haul) + drops + this.stones.length, bonus:this.helped, seconds:Math.round(this.time - this.inAt), assisted:this.assist || this.stage || this.attract }
    p.history.unshift(result)
    p.history.length = Math.min(32,p.history.length)
    const record = !lost && !result.assisted && floor > p.record
    if (!lost && !result.assisted) p.best = Math.max(p.best,floor)
    if (record) p.record = floor
    this.air = this.cap
    this.phaseTo('camp')
    this.cue(lost ? 'lost' : 'saved', result.count)
    this.say(lost ? 'lost' : 'bank', .55)
    this.emit({type:'bank', result, record, x:this.x, y:this.y, rare:haul[11],flawless:Math.min(haul[11],this.gems[11])})
    this.bag = blank()
    this.stones=[]
    this.gems = blank()
    this.shadow = 0
    this.deepCores = emptyDeep()
    this.helped = 0
    this.bossHits = 0
    this.save()
  }
  get stone(){
    if(this.phase!=='geode')return null
    if(this.prize)return this.prize
    const id=this.p.geodes[this.stoneIndex]
    return id===undefined?null:contents(this.p.seed,id)
  }
  geodes(step=0){
    if(this.phase!=='camp' && this.phase!=='geode' || !Number.isInteger(step))return
    const n=this.p.geodes.length
    if(!n){if(this.phase==='geode')this.back();return}
    if(this.phase!=='geode')this.stoneIndex=0
    this.stoneIndex=((this.stoneIndex+step)%n+n)%n
    this.guess=-1
    this.prize=null
    this.rattledAt=this.openedAt=NO_TIME
    this.phaseTo('geode')
    this.fx('ui')
  }
  shakeStone(){
    const stone=this.stone
    if(!stone||this.prize||this.time-this.rattledAt<.38)return
    this.rattledAt=this.time
    this.emit({type:'geode',action:'shake',i:stone.ore})
  }
  guessNote(i:number){
    const stone=this.stone
    if(!stone||this.prize||!Number.isInteger(i)||i<stone.zone*4||i>=stone.zone*4+stone.count)return
    this.guess=i
    this.emit({type:'geode',action:'note',i})
  }
  crack(){
    const stone=this.stone
    if(!stone||this.prize||this.p.geodes[this.stoneIndex]!==stone.cell)return
    this.p.geodes.splice(this.stoneIndex,1)
    const bonus=this.guess===stone.ore
    this.prize={...stone,bonus}
    this.openedAt=this.time
    this.p.stock[stone.ore]+=stone.amount+Number(bonus)
    if(bonus)this.p.flawless[stone.ore]++
    this.emit({type:'geode',action:'crack',i:stone.ore})
    this.save()
  }
  shop() {
    if (this.phase !== 'camp' && this.phase !== 'birth') return
    if (!this.p.met) { this.cue('noShop'); this.fx('error'); return }
    this.orePage=this.latestPage
    this.phaseTo('shop', .55)
    this.say('shop')
  }
  private take(i: number, n: number, finest = false) {
    this.p.stock[i] -= n
    this.p.flawless[i] = finest ? Math.max(0,this.p.flawless[i] - n) : Math.min(this.p.stock[i],this.p.flawless[i])
  }
  keepOre(i:number){
    const p=this.p
    const link=LINK_COSTS.find(([id],n)=>id===i && p.helper<=n)
    // Keep three of the most useful new deep ore for the next tool.
    let strong=i>=4?MIN_MIX:0
    for(let n=i+1;n<p.stock.length && strong>0;n++){
      const pledge=LINK_COSTS.find(([id],k)=>id===n && p.helper<=k)?.[1]??0
      strong=Math.max(0,strong-Math.max(0,p.stock[n]-pledge))
    }
    return Math.max(p.flawless[i],(link?.[1]??0)+strong)
  }
  sell(ore = -1) {
    if (this.phase !== 'shop') return
    let price = 0
    const p = this.p
    // A manual tap sells one core. Never empty a player's skill budget
    // through the surplus button or Echo's equivalent sale.
    this.storedCores.forEach((have,type)=>{
      const n=ore===SHADE_ID+type?Math.min(1,have):ore===-1?Math.max(0,have-coreReserve(this.skillRanks,type)):0
      price+=n*SHADE_PRICE
      p.shadows-=n
      if(type>0)p.deepCores[type-1]-=n
    })
    // The one-button sale always keeps enough for a pick and the rare link upgrade.
    let spare = Math.max(0, sum(p.stock) - (p.picks.length ? 0 : MIN_MIX))
    for (let i = 0; i < ORES.length; i++) {
      const n = ore === i ? Math.min(p.stock[i],1) :
        ore === -1 ? Math.min(spare,Math.max(0,p.stock[i] - this.keepOre(i))) : 0
      if (n <= 0) continue
      this.take(i,n)
      price += ORES[i].price * n
      spare -= n
    }
    if (!price) { this.cue(ore === -1 ? 'reserve' : 'noOre'); this.fx('error'); return }
    p.coins += price
    this.cue('trade',price)
    this.fx('trade')
    this.emit({type:'remark',kind:'haul',coins:price,floor:p.history[0]?.floor ?? 1,collapsed:p.history[0]?.lost ?? false})
    this.save()
  }
  learn(i:number,rank:number){
    const p=this.p,cost=skillCosts(i)[rank]
    if(this.phase!=='shop'||!Number.isInteger(i)||i<0||i>p.skills.length||!Number.isInteger(rank)||
      !cost||rank!==this.skillRanks[i]||p.coins<cost.coins||
      this.storedCores.some((n,type)=>n<cost.types[type]))return false
    if(i===p.skills.length)p.pingRank++
    else p.skills[i]++
    p.shadows-=cost.cores
    p.deepCores[0]-=cost.types[1]
    p.deepCores[1]-=cost.types[2]
    p.coins-=cost.coins
    this.fx('upgrade')
    this.cue('upgrade')
    this.save()
    return true
  }
  upgrade(which: 'tank' | 'helper') {
    const p = this.p
    if (this.phase !== 'shop') return
    if (p[which]>=MAX_LEVEL) { this.cue('max'); return }
    if (which === 'tank') {
      if (p.coins < this.nextTank) { this.cue('tankCost',this.nextTank - p.coins); this.fx('error'); return }
      p.coins -= this.nextTank
      p.tank++
      this.air = this.cap
    } else {
      const [id,cost]=this.nextLink!
      if(p.stock[id]<cost){this.cue('echoOre',cost-p.stock[id]);this.fx('error');return}
      this.take(id,cost)
      p.helper++
    }
    this.say(which)
    this.fx('upgrade')
    this.cue('upgrade')
    this.save()
  }
  forge() {
    if (!['camp','shop','birth','geode'].includes(this.phase)) return
    this.mix = blank()
    this.form=this.pick?.dna.form??0
    this.orePage=this.latestPage
    for (let n = 0; n < MIN_MIX; n++) {
      const strong=this.p.stock.findLastIndex((v,i)=>i>=4 && v>this.mix[i])
      const i = strong>=0?strong:this.p.stock.findIndex((v, i) => v > this.mix[i] && this.mix[i] === 0)
      const choice = i < 0 ? this.p.stock.findIndex((v, i) => v > this.mix[i]) : i
      if (choice >= 0) this.mix[choice]++
    }
    this.forgeNonce = this.p.nonce
    this.phaseTo('forge',.43)
    this.emit({type:'chord'})
    this.teach('alloy')
  }
  selectForm(form:number){
    if(this.phase!=='forge'||!Number.isInteger(form)||form<0||form>=FORMS.length)return
    this.form=form
    this.fx('ui')
  }
  selectPage(tab:number){
    if((this.phase==='shop'||this.phase==='forge') && Number.isInteger(tab)&&tab>=0 && tab<=this.unlocked){
      this.orePage=tab
      this.fx('ui')
    }
  }
  adjust(index: number, delta: 1 | -1) {
    if (this.phase !== 'forge' || !Number.isInteger(index) || index < 0 || index >= ORES.length) return
    if (delta > 0 && this.mixTotal >= MAX_MIX) { this.cue('full'); return }
    if (this.mix[index] + delta < 0 || this.mix[index] + delta > this.p.stock[index]) { this.cue('noOre'); return }
    this.mix[index] += delta
    this.emit({type:'chord'})
  }
  dna(grade: number): DNA {
    return {version:2,form:this.form,alloy:quantize(this.mix),grade,seed:hash(this.p.seed + this.forgeNonce * 31991)}
  }
  rerollTool() {
    if (this.phase !== 'forge') return
    if (!this.mixTotal) { this.cue('short',MIN_MIX); return }
    const i = this.p.stock.findIndex((n,i) => n > this.mix[i])
    if (i < 0) { this.cue('short',1); this.fx('error'); return }
    const previous = stats(this.dna(1)).gift
    this.take(i,1)
    do { this.forgeNonce = this.p.nonce = (this.p.nonce + 1) >>> 0 } while (stats(this.dna(1)).gift === previous)
    this.fx('ui')
    this.cue('rerolled')
    this.save()
  }
  get fireStart(){return this.forgePreview?this.entered+forgeBeat(this.heat)/2:this.heat.start}
  get firePosition(){
    return this.forgePreview?(this.age/forgeBeat(this.heat))%4-.5:scoreBeats(this.heat,this.time)
  }
  startFire(quick = false, showPreview = false, bpm:ForgeBpm = BPM) {
    if (this.phase !== 'forge') return
    if (this.mixTotal < MIN_MIX || this.mix.some((n,i) => n > this.p.stock[i])) { this.cue('short',MIN_MIX - this.mixTotal); this.fx('error'); return }
    if (quick && this.p.tuned) { this.finishFire(QUICK_MAX); return }
    this.heat = scoreFor(this.mix,this.time,bpm)
    this.firedReply = false
    this.phaseTo('fire')
    this.forgePreview = showPreview && !this.p.tuned
    this.say('fire')
  }
  readyFire(){
    if(this.phase!=='fire'||!this.forgePreview||this.paused||this.age<.35)return
    this.forgePreview=false
    // Count in from the player's confirmation, including after a restored preview.
    this.entered=this.time
    this.heat=scoreFor(this.mix,this.time,this.heat.bpm)
  }
  hammer() {
    if (this.phase !== 'fire' || this.forgePreview) return
    const i = tapScore(this.heat,this.time,this.latency)
    if (i < 0) {
      const b = scoreBeats(this.heat,this.time)
      if (b >= LISTEN_AT - .5 && b <= REPLY_AT - .5) { this.cue('listen'); return }
      this.fx('miss',.53)
      this.cue('miss')
      return
    }
    this.lastStrike = this.time
    const perfect = this.heat.results[i] === 2
    this.fx(i < 4 ? 'bellows' : 'hammer', perfect ? 1 : .68)
    if (i >= 4) this.emit({type:'ore', i:this.heat.pitches[i-4], x:0, y:0, distance:0})
    this.cue(perfect ? 'perfect' : 'pulse')
    if (perfect) this.lastPerfect = this.time
  }
  private updateFire() {
    if(this.forgePreview)return
    const s = this.heat, b = scoreBeats(s,this.time)
    // Keep the complete calibrated late window open, even on a faster beat.
    const late = Math.max(.64,(this.latency+TAP_WINDOW)/forgeBeat(s))
    slots(s).forEach((v, i) => {
      if (s.results[i] < 0 && b > v + late) s.results[i] = 0
    })
    if (b >= 3.23 && !this.firedReply) {
      this.say('answer')
      this.firedReply = true
    }
    while (s.played < s.pattern.length && b >= LISTEN_AT + s.pattern[s.played]) {
      this.emit({type:'ore', i:s.pitches[s.played++], x:0, y:0, distance:0})
      this.fx('hammer',.56)
      this.lastStrike = this.time
    }
    if (b >= END_AT) {
      this.p.tuned = true
      this.finishFire(grade(s,this.mixFlawless),forgeReward(s).coins)
    }
  }
  private finishFire(quality: number,coins=0) {
    const dna = this.dna(quality)
    // Settle only once, in the same save as the pick. A quick forge skips scoring.
    this.forgeCoins=coins
    this.p.coins+=coins
    this.mix.forEach((n,i) => this.take(i,n,true))
    this.p.nonce++
    this.p.equipped = this.p.picks.push({dna,reroll:0}) - 1
    this.phaseTo('quench')
    this.emit({type:'quench'})
    this.save()
  }
  birth() {
    if (this.phase !== 'quench') return
    this.phaseTo('birth')
    if (this.firstForgeAt < 0) this.firstForgeAt = this.time
    this.emit({type:'birth'})
  }
  rename() {
    if (this.phase !== 'birth' || !this.pick) return
    this.pick.reroll++
    this.emit({type:'reroll'})
    this.fx('ui')
    this.save()
  }
  showPick(step = 0) {
    if (!['camp','birth'].includes(this.phase)) return
    const n = this.p.picks.length
    if (!n) { this.cue('needPick'); return }
    this.p.equipped = (this.p.equipped + n + step) % n
    this.phaseTo('birth')
    this.emit({type:'reroll'})
    this.save()
  }
  hall() {
    if (!['camp','shop','birth'].includes(this.phase)) return
    this.from = this.phase
    this.archive=false
    this.phaseTo('hall',.55)
    this.fx('ui')
  }
  back() {
    if(this.phase==='fire'&&this.forgePreview)this.phaseTo('forge')
    else if (this.phase === 'hall') this.phaseTo(this.from)
    else if (['shop','forge','birth','geode'].includes(this.phase)) this.phaseTo('camp')
    else if (this.phase === 'vista') this.climb()
    else return
    this.fx('ui')
  }
  tick(dt: number) {
    if (this.paused || this.phase === 'cold' && this.strikes === 0) return
    this.time += dt
    this.cinematic = Math.max(0,this.cinematic - dt)
    switch (this.phase) {
      case 'mine': {
        while (this.wave.length && this.wave[0].at <= this.time) {
          const r = this.wave.shift()!
          if (this.get(r.x,r.y) !== r.i) continue
          this.flash[at(r.x,r.y)] = this.time
          this.emit({type:'ore',i:r.i,x:r.x,y:r.y,distance:r.distance / this.range})
        }
        if(this.rareReplies.length && this.time>=this.finalNote){
          const r=this.rareReplies.find(v=>this.get(v.x,v.y)===v.i && this.flash[at(v.x,v.y)]>=this.lastPing)
          this.rareReplies.length=0
          if(r && !this.mob && !this.low && !this.atBoss){
            this.source=r
            this.flash[at(r.x,r.y)]=this.time
            this.emit({type:'bearing',i:r.i,dx:r.x-this.x,distance:r.distance/this.range})
          }
        }
        if (this.time > this.nextHelp && this.p.met) {
          this.helped++
          this.nextHelp += echoPeriod(this.p.helper)
        }
        // Keep a shaft's travel time stable under variable frame steps,
        // including bot input clocks. Never accrue falling time on solid ground.
        if(this.jumping)this.updateJump()
        for(let steps=0;!this.jumping&&steps<8;steps++){
          if(this.get(this.x,this.y+1)!==EMPTY){this.lastGravity=this.time;break}
          const next=this.lastGravity+(this.y<CHIME_END?DROP:.087)
          if(this.time+1e-8<next)break
          this.move(this.x,this.y+1)
          this.lastGravity=next
        }
        this.updateMonster(dt)
        if(this.bossWave)this.resolveWave()
        this.air = Math.max(0,this.air - dt * drainRate(this.y,this.p.tank))
        if(this.combo && this.time-this.lastStrike>BEAT+2*this.hitWindow)this.combo=0
        if (!this.low && this.air <= this.alarmAt) {
          this.low = true
          this.lowAt = this.time
          this.cue('low')
          this.fx('low')
          this.say('low')
        }
        if (!this.air) this.collapse()
        break
      }
      case 'return':
        if (this.age >= CLIMB) this.bank(false)
        break
      case 'collapse':
        if (this.age >= 1.96) { this.bank(true); this.fx('collapse') }
        break
      case 'fire': this.updateFire(); break
      case 'quench': if (this.age >= QUENCH) this.birth(); break
      case 'vista':
        if (this.age - dt < .9 && this.age >= .9) this.fx('vista')
        if (this.age >= 7) this.climb()
        break
    }
  }
  private supplyCounter() {
    this.p.stock = counts([8,6,3,2]).map((floor,i)=>Math.max(floor,this.p.stock[i]))
    this.p.flawless = counts([2,1]).map((floor,i)=>Math.max(floor,this.p.flawless[i]))
    this.p.shadows = Math.max(1,this.p.shadows)
  }
  /** Assisted snapshots contain no records or receipts. Only a manual etch can reach the relay. */
  jump(id: number) {
    if (!this.stage || id < 0 || id > 11) return
    const profile = this.p, latency = this.latency, attract = this.attract
    const time = this.time
    // In the spoken demo, 6 supplies deep ore between the two upgrades.
    // Let Echo finish the tank line and keep this visit at the counter.
    if(id===6 && this.phase==='shop' && !attract){
      this.assist=true
      this.supplyCounter()
      return
    }
    // The presenter may reach the alarm naturally a moment before pressing 5.
    // Keep the first performance and its captions across the assisted snapshot.
    const alarm = id===5 && this.phase==='mine' && this.low && time-this.lowAt<4 ? this.lowAt : undefined
    // A jump resets the scene. Only 0 resets the player's kit or overwrites a forged pick.
    Object.assign(this,new DigGame(id && !attract ? profile : fresh(profile.seed),true))
    this.assist = true
    this.latency = latency
    this.attract = attract
    this.time = id ? time : 0
    if (id === 0) { this.phaseTo('cold'); return }
    this.strikes = 4
    this.phaseTo('camp')
    if (id === 1) { this.fx('title'); this.say('open'); return }
    if (id <= 5) {
      this.fromSurface=true
      this.p.met = id !== 2
      this.dive(alarm===undefined)
      if (alarm!==undefined) { this.low=true; this.lowAt=alarm }
      if (id === 3) this.ping()
      if (id >= 4) {
        for (let i=1;i<=4;i++) this.cut(0,i)
        this.bag = counts([6,4])
        this.gems = counts([1])
        if(id===5)this.nextEncounter=17
        this.move(0,4)
        if (id === 5) { this.mob = null; this.air = 14; this.shadow = 1; this.deepCores=emptyDeep() }
      }
      return
    }
    this.p.met = true
    if(id <= 8 || !this.pick) {
      this.supplyCounter()
      if (id === 6) { this.shop(); return }
      this.forge()
      if (id === 7) return
      this.mix = counts([3,2,2,0])
      this.finishFire(5)
      if (id === 8) return
    }
    this.events = []
    this.phaseTo('birth')
    if (id === 11) { this.emit({type:'reroll'}); return }
    this.p.tank = Math.max(1,this.p.tank)
    this.fromSurface=true
    this.dive()
    for(let x=-SIDE;x<=SIDE;x++)this.grid[at(x,CHIME_END)]=SEAL
    for (let i=1; i<CHIME_END-1; i++) if(this.get(0,i)!==EMPTY)this.cut(0,i)
    this.move(0,CHIME_END-1)
    this.lastMove = NO_TIME
    this.air = 44
    if (id === 10) this.reveal()
  }
}

export { FLOORS, WIDTH }
