import { Euler, Object3D, Quaternion, Vector3, type AnimationClip, type KeyframeTrack } from 'three'
import { states, type State } from './actions.ts'

export type Character = 'kubit' | 'echo'
const q = () => new Quaternion()
const vec = () => new Vector3()
const clamp = (x:number) => Math.min(1,Math.max(0,x))

class Bone {
  readonly rest:Quaternion
  readonly base:Quaternion
  readonly inverse:Quaternion
  readonly aim = q()
  readonly current = q()
  readonly previous = q()
  readonly start = q()
  readonly speed = [0,0,0,0]
  readonly upper:boolean
  mirror:Bone
  constructor(readonly index:number,readonly node:Object3D,actor:Character) {
    this.rest = node.quaternion.normalize().clone()
    this.base = node.parent!.getWorldQuaternion(q())
    this.inverse = this.base.clone().invert()
    this.current.copy(this.rest)
    this.previous.copy(this.rest)
    this.mirror = this
    this.upper = index > (actor === 'echo' ? 11 : 9) || (index > 0 && index < 4)
  }
  // Reflect a displacement in the original armature frame. Do not reflect
  // the mesh or the material with the team emblem.
  reflect(value:Quaternion) {
    value.multiply(this.rest.clone().invert()).premultiply(this.base).multiply(this.inverse)
    value.set(value.x,-value.y,-value.z,value.w)
    return value.premultiply(this.mirror.inverse).multiply(this.mirror.base).multiply(this.mirror.rest).normalize()
  }
  interrupt(frequency:number) {
    this.start.copy(this.current)
    const a = this.current, b = this.previous, v = this.speed
    const sign = a.dot(b) < 0 ? -1 : 1
    v[0] = (a.x-b.x*sign)*frequency
    v[1] = (a.y-b.y*sign)*frequency
    v[2] = (a.z-b.z*sign)*frequency
    v[3] = (a.w-b.w*sign)*frequency
  }
  publish(residual:number,lead:number) {
    const a = this.start, b = this.aim, v = this.speed
    this.previous.copy(this.current)
    if (residual > 0) {
      const w = (a.dot(b) < 0 ? -1 : 1)*(1-residual)
      this.current.set(
        (a.x+v[0]*lead)*residual+b.x*w, (a.y+v[1]*lead)*residual+b.y*w,
        (a.z+v[2]*lead)*residual+b.z*w, (a.w+v[3]*lead)*residual+b.w*w
      ).normalize()
    } else this.current.copy(b).normalize()
    this.node.quaternion.copy(this.current)
  }
}

class Keys {
  readonly mirrored:Float32Array
  readonly rotation:boolean
  constructor(readonly bone:Bone,readonly data:KeyframeTrack,readonly restX:number) {
    this.rotation = data.name.endsWith('.quaternion')
    this.mirrored = new Float32Array(data.values.length)
    const temp = q()
    if (this.rotation) {
      for (let i=0;i<data.values.length;i+=4) {
        temp.fromArray(data.values,i).normalize().toArray(data.values,i)
        bone.reflect(temp).toArray(this.mirrored,i)
      }
    } else {
      this.mirrored.set(data.values)
      for (let i=0;i<data.values.length;i+=3) this.mirrored[i] = 2*restX-data.values[i]
    }
  }
}

// All arrays and temporary objects are allocated at load. Retain the two last
// unmodified poses so interruption velocity excludes procedural look/IK layers.
export class Player {
  readonly bones:Bone[] = []
  private readonly active:Bone[] = []
  private readonly bank = {} as Record<State,Keys[]>
  private readonly durations = {} as Record<State,number>
  private readonly first = q()
  private readonly second = q()
  private readonly position = vec()
  private readonly other = vec()
  private readonly euler = new Euler(0,0,0,'ZXY')
  private readonly origin:Vector3
  private readonly root = vec()
  private readonly start = vec()
  private readonly velocity = vec()
  private readonly previous = vec()
  private readonly current = vec()
  private clock = 0
  private lastDt = 0
  private previousState = ''
  constructor(scene:Object3D, clips:AnimationClip[], readonly actor:Character) {
    scene.updateWorldMatrix(true,true)
    const pairs = actor === 'kubit' ? [[4,7,3],[10,14,4]] : [[4,8,4],[12,16,4]]
    const count = actor === 'kubit' ? 20 : 22
    for (let i=0;i<count;i++) {
      const node = scene.getObjectByName('Bone_'+String(i).padStart(3,'0'))
      if (!node) throw Error('Missing SmartRig joint '+i)
      this.bones.push(new Bone(i,node,actor))
    }
    for (const [a,b,n] of pairs) for (let i=0;i<n;i++) {
      this.bones[a+i].mirror = this.bones[b+i]
      this.bones[b+i].mirror = this.bones[a+i]
    }
    this.origin = this.bones[0].node.position.clone()
    this.current.copy(this.origin)
    this.previous.copy(this.origin)
    for (const state of states) {
      const clip = clips.find(a => a.name === state)
      if (!clip) throw Error('Missing baked motion '+state+'. Run npm run motion.')
      this.durations[state] = clip.duration
      this.bank[state] = clip.tracks.map(track => {
        const index = Number(track.name.slice(5,8))
        const bone = this.bones[index]
        if (!bone) throw Error('Unbound motion track '+track.name)
        if (!this.active.includes(bone)) this.active.push(bone)
        return new Keys(bone,track,this.origin.x)
      })
    }
  }

  duration(state:State) { return this.durations[state] }

  begin() {
    this.root.copy(this.origin)
    for (let i=0;i<this.active.length;i++) this.active[i].aim.copy(this.active[i].rest)
  }

  layer(state:State, phase:number, weight=1, mirror=false, lowerWeight=1) {
    if (weight <= 0) return
    const items = this.bank[state]
    const t = clamp(phase)*this.durations[state]
    for (let k=0;k<items.length;k++) {
      const item = items[k]
      const target = mirror ? item.bone.mirror : item.bone
      const amount = target.upper ? weight : weight*lowerWeight
      if (amount <= 0) continue
      const x = item.data.times
      const y = mirror ? item.mirrored : item.data.values
      let a = 0, b = x.length-1
      while (b-a>1) {
        const m = (a+b) >> 1
        if (x[m] <= t) a=m
        else b=m
      }
      const f = x[b] > x[a] ? clamp((t-x[a])/(x[b]-x[a])) : 0
      if (item.rotation) {
        this.first.fromArray(y,4*a).slerp(this.second.fromArray(y,4*b),f)
        target.aim.slerp(this.first,amount)
      } else {
        this.position.fromArray(y,3*a).lerp(this.other.fromArray(y,3*b),f)
        this.root.lerp(this.position,amount)
      }
    }
  }

  /** Damped continuation from the actual outgoing pose and velocity. */
  finish(key:string, dt:number, speed=38, snap=false, impact=0, restart=false) {
    const reset = !this.previousState || dt > .19 || snap
    if (key !== this.previousState || reset || restart) {
      this.clock = reset ? 2 : 0
      const hz = this.lastDt > 0 ? Math.min(240,1/this.lastDt) : 0
      for (let i=0;i<this.active.length;i++) this.active[i].interrupt(hz)
      this.start.copy(this.current)
      this.velocity.subVectors(this.current,this.previous).multiplyScalar(hz)
      this.previousState = key
    }
    this.clock += dt
    const step = speed*this.clock
    const residual = step > 10 ? 0 : (1+step)*Math.exp(-step)*(1-impact)
    const lead = this.clock/(1+step)
    for (let i=0;i<this.active.length;i++) this.active[i].publish(residual,lead)
    this.previous.copy(this.current)
    this.current.copy(this.start).addScaledVector(this.velocity,lead).lerp(this.root,1-residual)
    this.bones[0].node.position.copy(this.current)
    this.lastDt = dt
  }

  add(i:number,x:number,y:number,z:number) {
    const bone = this.bones[i]
    const delta = this.first.setFromEuler(this.euler.set(x,y,z,'ZXY'))
    delta.premultiply(bone.inverse).multiply(bone.base)
    bone.node.quaternion.premultiply(delta)
  }
}
