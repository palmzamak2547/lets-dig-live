import { Object3D, Quaternion, Vector3 } from 'three'
import { gait, type State } from './actions.ts'
import type { Player } from './player.ts'
const vec = () => new Vector3()
const quat = () => new Quaternion()

/** World-space two-link solve. The end effector can be a point inside the
 * glove or a boot joint. Never extend a rigid limb past its two link lengths. */
export class Reach {
  private from = vec()
  private toward = vec()
  private delta = quat()
  private parent = quat()
  private a = vec()
  private b = vec()
  private end = vec()
  private ray = vec()
  private pole = vec()

  private aim(bone:Object3D,origin:Vector3,end:Vector3,point:Vector3,weight:number) {
    this.from.subVectors(end,origin).normalize()
    this.toward.subVectors(point,origin).normalize()
    this.delta.setFromUnitVectors(this.from,this.toward)
    bone.parent!.getWorldQuaternion(this.parent)
    this.delta.multiply(this.parent).premultiply(this.parent.invert()).multiply(bone.quaternion)
    bone.quaternion.slerp(this.delta,weight)
  }

  place(upper:Object3D,lower:Object3D,tip:Object3D,point:Vector3,basis:Quaternion,
      side:number,hand:boolean,weight=1) {
    const {a,b,end,ray,pole} = this
    upper.getWorldPosition(a)
    lower.getWorldPosition(b)
    tip.getWorldPosition(end)
    const u=a.distanceTo(b),v=b.distanceTo(end)
    ray.subVectors(point,a)
    const d = Math.min(u+v-.00005,Math.max(Math.abs(u-v)+.00005,ray.length()))
    ray.normalize()
    const along = (u*u+d*d-v*v)/(2*d)
    if (hand) pole.set(side*.604,-1,-.176)
    else pole.set(side*.126,0,1)
    pole.applyQuaternion(basis).addScaledVector(ray,-pole.dot(ray)).normalize()
    pole.multiplyScalar(Math.sqrt(Math.max(0,u*u-along*along))).addScaledVector(ray,along).add(a)
    this.aim(upper,a,b,pole,weight)
    lower.getWorldPosition(b)
    tip.getWorldPosition(end)
    this.aim(lower,b,end,point,weight)
  }
}

class Boot {
  readonly upper:Object3D
  readonly knee:Object3D
  readonly ankle:Object3D
  readonly bind = quat()
  readonly sole:number
  readonly leg:number
  readonly pin = vec()
  readonly current = vec()
  locked = false
  planted = false
  constructor(bank:Player,ankle:number,readonly side:number) {
    this.upper = bank.bones[ankle+2].node
    this.knee = bank.bones[ankle+1].node
    this.ankle = bank.bones[ankle].node
    this.ankle.getWorldQuaternion(this.bind)
    this.sole = this.ankle.getWorldPosition(this.current).y
    this.leg = this.ankle.position.length()+this.knee.position.length()
  }
}

export class Footing {
  readonly boots:Boot[]
  private readonly reach = new Reach()
  private readonly axis = quat()
  private readonly rotation = quat()
  private readonly scratch = vec()
  private readonly origin = vec()

  constructor(private pivot:Object3D,private body:Object3D,bank:Player) {
    this.boots = bank.actor === 'kubit' ? [new Boot(bank,4,1),new Boot(bank,7,-1)]
      : [new Boot(bank,9,1),new Boot(bank,5,-1)]
  }

  /** Pin both x/z and the sole plane in world space until toe-off. Reject an
   * obsolete pin on a teleport or an assisted stage cut. */
  update(state:State,phase:number,walking:number,preview=false) {
    const body = this.body, pivot = this.pivot
    body.getWorldQuaternion(this.axis)
    pivot.getWorldPosition(this.origin)
    const scale = Math.max(.001,pivot.getWorldScale(this.scratch).y)
    const airborne = state === 'fall' || state === 'climb'
    const leap = state === 'hop' || state === 'cheer'
    let lower = 0
    for (let i=0;i<2;i++) {
      const b = this.boots[i]
      b.ankle.getWorldPosition(b.current)
      const y = this.origin.y+b.sole*scale
      const clearance = (b.current.y-y)/scale
      const stance = ((phase+.5*i)%1) < (state==='run' ? .316 : .521)
      const intentionalStep = gait(state) || walking > .08 || state === 'start' || state === 'stop'
        || state === 'turnLeft' || state === 'turnRight'
      const shouldHold = !airborne && (leap ? clearance < .004 :
        intentionalStep ? (gait(state) && stance && clearance < .021 || clearance < .0035) : true)
      const distance = b.pin.distanceToSquared(b.current)
      if (!shouldHold || distance > scale*scale*.046 || preview) b.locked = false
      b.planted = shouldHold
      if (!b.planted) continue
      if (!b.locked) b.pin.copy(b.current)
      b.locked = true
      b.pin.y = y
      b.upper.getWorldPosition(this.scratch).sub(b.pin)
      const max = (b.leg-.0004)*scale
      const dy = Math.sqrt(Math.max(0,max*max-this.scratch.x**2-this.scratch.z**2))
      lower = Math.min(lower,dy-this.scratch.y)
    }
    body.position.y += Math.max(-.076,lower/scale)
    for (let i=0;i<2;i++) {
      const b = this.boots[i]
      if (!b.planted) continue
      this.reach.place(b.upper,b.knee,b.ankle,b.pin,this.axis,b.side,false)
      b.knee.getWorldQuaternion(this.rotation)
      b.ankle.quaternion.copy(this.rotation.invert()).multiply(this.axis).multiply(b.bind)
    }
  }
}
