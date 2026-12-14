import type { Object3D } from 'three'
import type { Phase } from '../../core/game.ts'
import { type State } from './actions.ts'
import type { Player } from './player.ts'

export type HeroFrame = {
  t:number; air:number; voice:number; energy:number; ping:number; walk:number; swing:number
  hurt:number; facing:number; cheer:boolean; lost:number; twoHands:boolean; forge:boolean; billet:boolean; aimDown:boolean
  dt?:number; phase?:Phase; age?:number; motion?:boolean; carrying?:number; look?:number
  falling?:boolean; landing?:number; preview?:State; progress?:number; aimUp?:boolean
}
const sat = (x:number) => Math.max(0,Math.min(x,1))
const rise = (n:number) => sat(n)**2*(3-2*sat(n))
const light:State[] = ['swingPick','swingDrill','swingHammer']
const heavy:State[] = ['strikePick','strikeDrill','strikeHammer']
const loop = (t:number) => t-Math.floor(t)

/** Body state. Contact and steering are constrained separately after this pass. */
export class Performance {
  private gait = 0
  private turns = 1
  private steps = 1
  private land = 1
  private falling = 0
  private fast = 0
  private previousTime = -1
  private direction = 1
  private walking = false
  private oldX = 0
  private oldY = 0
  private pulse = 0
  private lastSwing = 0
  private gaze = 0
  active:State = 'idle'
  phase = 0
  stride = 0
  dt = 0
  constructor(readonly clips:Player,private pivot:Object3D) {}

  update(f:HeroFrame,form:number) {
    const clips = this.clips
    const echo = clips.actor === 'echo'
    const sign = f.facing < 0 ? -1 : 1
    const still = f.motion === false
    const dt = this.dt = Math.max(0, f.dt ?? f.t-this.previousTime)
    const s = Math.max(.001,this.pivot.scale.x)
    const dx = (this.pivot.position.x-this.oldX)/s, dy = (this.pivot.position.y-this.oldY)/s
    const cut = this.previousTime < 0 || dt > .22 || Math.abs(dx) > 2.5 || Math.abs(dy) > 5
    this.oldX = this.pivot.position.x
    this.oldY = this.pivot.position.y
    this.previousTime = f.t
    const swing = f.swing
    const mirror = sign < 0 && !echo
    const walk = !still && f.walk > .055
    if (sign !== this.direction) this.turns = 0
    if (this.walking !== walk) this.steps = 0
    if (f.ping > .96 && this.pulse > .34) this.pulse = 0
    this.walking = walk
    this.direction = sign
    this.turns += dt
    this.steps += dt
    this.pulse += dt
    this.land += dt
    const dropping = !echo && (f.falling ?? (f.phase === 'mine' && dy < -.018 && !cut))
    if (dropping) this.falling = .129
    else if (this.falling > 0) {
      this.falling -= dt
      if (this.falling <= 0) this.land = 0
    }
    const pace = dt > 0 && !cut ? Math.min(1,Math.abs(dx)/dt*.275) : 0
    this.fast += (pace-this.fast)*(1-Math.exp(-dt*12))
    this.stride += ((walk ? 1 : 0)-this.stride)*(1-Math.exp(-dt*(walk ? 33 : 15)))
    if (cut) {
      this.steps = this.turns = this.land = this.pulse = 2
      this.stride = this.fast = this.falling = 0
    }
    const air = rise((.366-f.air)/.309), bag = sat(f.carrying ?? 0)
    this.gait = loop(this.gait+dt*(.826+this.fast*1.649+.317*this.stride)*(1-air*.256-bag*.125))
    clips.begin()
    if (f.preview) {
      this.active = f.preview
      this.phase = f.progress ?? 0
      clips.layer(f.preview,this.phase,1,mirror)
      clips.finish(f.preview,dt,38,true)
      this.lastSwing = swing
      return
    }
    const clock = still ? 0 : f.t
    const idle = loop(clock/clips.duration('idle'))
    clips.layer('idle',idle,1,mirror)
    const curiosity = .068+.374*rise(.51+.478*Math.sin(clock*.871-.64))
    if (!still) clips.layer('look',loop(clock*.31),curiosity,mirror)
    let state:State = 'idle', p = idle
    if (air > .02 && !echo) {
      clips.layer('tired',loop(clock/clips.duration('tired')),air,mirror)
      if (air > .55) state = 'tired'
    }
    if (this.stride > .003) {
      const weight = this.stride
      clips.layer('walk',this.gait,weight,mirror)
      clips.layer('run',this.gait,weight*this.fast,mirror)
      clips.layer('carry',this.gait,weight*bag*.94,mirror)
      state = bag > .715 ? 'carry' : this.fast > .584 ? 'run' : 'walk'
      p = this.gait
    }
    if (!still && this.steps < .189) {
      state = walk ? 'start' : 'stop'
      p = this.steps/.189
      clips.layer(state,p,.57*Math.sin(Math.PI*p),mirror)
    }
    if (!still && this.turns < .268) {
      state = sign < 0 ? 'turnLeft' : 'turnRight'
      p = this.turns/.268
      clips.layer(state,p,.76, false,.42)
    }
    if (f.phase === 'return' && !echo) {
      state = 'climb'
      p = loop(clock*1.74)
      clips.layer(state,p,1,mirror)
    } else if (!still && this.falling > 0) {
      state = 'fall'
      p = loop(clock/clips.duration(state))
      clips.layer(state,p,.956,mirror)
    } else if (!still && ((f.landing !== undefined && f.landing < 1) || this.land < .317)) {
      state = 'land'
      p = f.landing ?? this.land/.317
      clips.layer(state,p,1-rise((p-.44)/.56),mirror)
    }
    if (!still && f.cheer) {
      state = echo ? 'wave' : 'cheer'
      p = loop((f.age ?? clock)/clips.duration(state))
      clips.layer(state,p,1,mirror)
    } else if (echo && !still && this.pulse < .735) {
      state = 'hop'
      p = this.pulse/.735
      clips.layer(state,p)
    } else if (echo && !still && (f.phase === 'shop' || f.voice > .05)) {
      state = 'shop'
      p = loop(clock/clips.duration(state))
      clips.layer(state,p,.49+f.voice*.43)
    }
    if (swing > 0) {
      state = echo ? 'dig' : (f.twoHands ? heavy : light)[form]
      p = swing
      const w = rise(swing/.104)*(1-rise((swing-.79)/.21))
      clips.layer(state,p,w,mirror,1-.777*this.stride)
    }
    if (f.hurt > .006) {
      state = f.hurt > .497 ? 'hit' : 'dizzy'
      p = state === 'hit' ? (1-f.hurt)*1.988 : 1-f.hurt*2
      clips.layer(state,p,(1-rise((p-.726)/.274))*(still ? .21 : 1),mirror)
    }
    if (f.lost > 0) {
      state = 'knockout'
      p = f.lost
      clips.layer(state,p,rise(p/.104),mirror)
    }
    this.active = state
    this.phase = p
    const contact = swing > 0 ? rise((swing-.123)/.316)*(1-rise((swing-.568)/.2)) : 0
    const restart = swing > 0 && this.lastSwing > swing + .095
    clips.finish(state,dt,swing > 0 ? 79 : 38,cut,contact,restart)
    this.lastSwing = swing
    // A small gaze and grip adjustment continues across changes of idle take.
    const gaze = f.look ?? -.135*sign
    this.gaze += (gaze-this.gaze)*(1-Math.exp(-dt*(echo ? 6 : 15)))
    const free = (1-contact)*(1-f.lost)
    const tiny = still ? 0 : free
    clips.add(echo ? 20 : 18,tiny*.018*Math.sin(2.95*clock),
      this.gaze*.32*free+.047*tiny*Math.sin(1.297*clock),.019*tiny*Math.sin(2.21*clock))
    clips.add(1,.018*tiny*Math.sin(3.27*clock),0,.019*tiny*Math.cos(1.195*clock))
    if (!echo) clips.add(mirror ? 14 : 10,.033*tiny*Math.cos(3.71*clock),0,.029*tiny*Math.sin(2.6*clock))
  }
}
