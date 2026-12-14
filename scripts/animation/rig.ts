import { Quaternion, Vector3 } from 'three'
import type { Node, Root } from '@gltf-transform/core'

export type Actor = 'kubit' | 'echo'
export type Side = 1 | -1
export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const quat = () => new Quaternion()

/** A scratch forward-kinematics tree. Rest offsets and world bind poses never change. */
export class Joint {
  readonly children: Joint[]
  readonly offset: Vector3
  readonly rest: Quaternion
  readonly home: Vector3
  readonly bind: Quaternion
  readonly scale: number
  readonly local = vec()
  readonly rotation = quat()
  readonly position = vec()
  readonly world = quat()

  constructor(readonly node: Node, readonly parent?: Joint) {
    this.offset = vec().fromArray(node.getTranslation())
    this.rest = quat().fromArray(node.getRotation()).normalize()
    this.home = vec().fromArray(node.getWorldTranslation())
    this.bind = quat().fromArray(node.getWorldRotation()).normalize()
    this.scale = node.getWorldScale()[0]
    this.children = node.listChildren().map(child => new Joint(child, this))
  }

  reset() {
    this.local.copy(this.offset)
    this.rotation.copy(this.rest)
  }

  update() {
    const p = this.parent
    this.position.copy(this.local)
    this.world.copy(this.rotation)
    if (p) {
      this.position.multiplyScalar(p.scale).applyQuaternion(p.world).add(p.position)
      this.world.premultiply(p.world)
    }
    for (const child of this.children) child.update()
  }

  /** Express a world-space change in the current parent frame. */
  bend(delta: Quaternion) {
    this.rotation.copy(delta).multiply(this.world)
    if (this.parent) this.rotation.premultiply(this.parent.world.clone().invert())
    this.rotation.normalize()
    this.update()
  }

  /** Place a joint at an absolute delta from its own world rest basis. */
  orient(delta: Quaternion) {
    this.rotation.copy(delta).multiply(this.bind)
    if (this.parent) this.rotation.premultiply(this.parent.world.clone().invert())
    this.rotation.normalize()
    this.update()
  }

  delta() { return this.world.clone().multiply(this.bind.clone().invert()).normalize() }
}

function descend(joint: Joint) {
  const chain = [joint]
  while (joint.children.length === 1) {
    joint = joint.children[0]
    chain.push(joint)
  }
  return chain
}

function fork(joint: Joint) {
  if (joint.children.length < 3) throw Error('Expected left, central and right branches below ' + joint.node.getName())
  const children = [...joint.children].sort((a,b) => a.home.x - b.home.x)
  const middle = children.slice(1,-1).sort((a,b) =>
    Math.abs(joint.home.x - a.home.x) - Math.abs(joint.home.x - b.home.x))[0]
  return { positive:children.at(-1)!, negative:children[0], middle }
}

export type Limb = {
  sign:Side
  shoulder?:Joint
  upper:Joint
  elbow:Joint
  hand:Joint
  thigh:Joint
  knee:Joint
  ankle:Joint
  palm:Vector3
}

/** The two SmartRig exports number their sides differently. Discover arms at the
 * second fork, legs at the first. A source with a different joint naming scheme
 * uses the same geometry-based correspondence. All coordinates are Y-up, +Z front. */
export class Skeleton {
  readonly roots: Joint[]
  readonly members = new Map<Node, Joint>()
  readonly hips: Joint
  readonly trunk: Joint[]
  readonly neck?: Joint
  readonly head: Joint
  readonly sides: [Limb,Limb]
  readonly controlled: Joint[]
  readonly height: number

  constructor(root: Root, readonly actor?: Actor) {
    const scene = root.getDefaultScene() ?? root.listScenes()[0]
    if (!scene) throw Error('A humanoid scene is required')
    this.roots = scene.listChildren().map(node => new Joint(node))
    const visit = (j: Joint) => {
      this.members.set(j.node, j)
      for (const child of j.children) visit(child)
    }
    this.roots.forEach(visit)
    const hips = [...this.members.values()].find(j => {
      if (j.children.length < 3) return false
      const {positive, middle, negative} = fork(j)
      const trunk = descend(middle)
      return positive.home.x > j.home.x && negative.home.x < j.home.x &&
        trunk.at(-1)!.children.length >= 3 && trunk.at(-1)!.home.y > j.home.y
    })
    if (!hips) throw Error('No connected humanoid pelvis and torso. See docs/MOTION.md')
    this.hips = hips
    const legs = fork(hips)
    this.trunk = descend(legs.middle)
    const arms = fork(this.trunk.at(-1)!)
    const center = descend(arms.middle)
    this.neck = center.length > 1 ? center[0] : undefined
    this.head = center[1] ?? center[0]
    const side = (sign: Side): Limb => {
      const which = sign === 1 ? 'positive' : 'negative'
      const arm = descend(arms[which]), leg = descend(legs[which])
      if (arm.length < 3 || leg.length < 3) throw Error('An arm or leg chain is incomplete')
      const [shoulder, upper, elbow, hand] = arm.length >= 4 ? arm : [undefined,...arm]
      const [thigh, knee, ankle] = leg
      const palm = actor === 'kubit' ? vec(.675 * sign,.66,.142)
        : actor === 'echo' ? vec(1.032 * sign,1.358,.142) : hand!.home.clone()
      return { sign, shoulder, upper:upper!, elbow:elbow!, hand:hand!, thigh, knee, ankle,
        palm:palm.sub(hand!.home).applyQuaternion(hand!.bind.clone().invert()) }
    }
    this.sides = [side(1), side(-1)]
    this.height = this.sides[0].thigh.home.y - this.sides[0].ankle.home.y
    if (!(this.height > 0)) throw Error('Rest legs must point down')
    this.controlled = [hips,...this.trunk,...(this.neck ? [this.neck] : []),this.head,
      ...this.sides.flatMap(a => [...(a.shoulder ? [a.shoulder] : []),a.upper,a.elbow,a.hand,a.thigh,a.knee,a.ankle])]
    this.reset()
    this.update()
  }

  reset() { for (const j of this.members.values()) j.reset() }
  update() { this.roots.forEach(j => j.update()) }
  palm(a: Limb) { return a.palm.clone().applyQuaternion(a.hand.world).add(a.hand.position) }
}

/** Two-link analytic IK with a projected pole. The end may be the center of a
 * glove, beyond the actual wrist joint. Dampen the singularity at full extension. */
export function solve(upper: Joint, lower: Joint, end: Vector3, goal: Vector3, pole: Vector3) {
  const from = upper.position
  const a = lower.position.distanceTo(from)
  const line = end.clone().sub(lower.position)
  const b = line.length()
  const ray = goal.clone().sub(from)
  const d = Math.min(a+b-.00008, Math.max(Math.abs(a-b)+.00008, ray.length()))
  if (ray.lengthSq() < 1e-12) ray.set(0,-1,0)
  ray.normalize()
  const along = (a*a + d*d - b*b) / (2*d)
  pole.addScaledVector(ray, -pole.dot(ray))
  if (pole.lengthSq() < 1e-12) pole.set(1,0,0).cross(ray)
  pole.normalize().multiplyScalar(Math.sqrt(Math.max(0,a*a - along*along))).addScaledVector(ray,along)
  const turn = quat().setFromUnitVectors(lower.position.clone().sub(from).normalize(), pole.normalize())
  line.applyQuaternion(turn)
  upper.bend(turn)
  const to = ray.multiplyScalar(d).add(from).sub(lower.position)
  lower.bend(quat().setFromUnitVectors(line.normalize(),to.normalize()))
}
