import { Euler, type Vector3 } from 'three'
import { gait, type State } from '../../src/world/motion/actions.ts'
import { ease, pose, sat } from './poses.ts'
import { quat, Skeleton, solve, vec, type Joint, type Limb } from './rig.ts'

type Frame = ReturnType<typeof pose>
const turn = (x=0,y=0,z=0) => quat().setFromEuler(new Euler(x,y,z,'ZXY'))
const delta = (source:Joint | undefined, weight:number) => source ? quat().slerp(source.delta(),weight) : quat()
const clip = (v:number, lo:number, hi:number) => Math.max(lo,Math.min(v,hi))

/** Compose absolute trunk rotations in the shared +Y / +Z frame. Rotating
 * relative to each joint's own rest pose avoids shoulder-axis assumptions. */
function trunk(target:Skeleton, g:Frame, source?:Skeleton) {
  const soft = target.actor === 'echo'
  const amount = g.sourceWeight * (soft ? .39 : .61)
  const hips = target.hips
  hips.local.add(vec(g.x, g.y + g.bounce - (soft ? .017 : .023), g.z))
  if (source) {
    const motion = source.hips.position.clone().sub(source.hips.home).multiplyScalar(target.height / source.height)
    hips.local.x += clip(motion.x,-.046,.046) * g.sourceWeight
    hips.local.y += clip(motion.y,-.042,.044) * g.sourceWeight
    hips.local.z += clip(motion.z,-.027,.029) * g.sourceWeight
  }
  const spine = (t:number) => turn(g.pitch*t, g.pelvis*(1-t*.52) + g.twist*t, g.roll*t)
  hips.orient(spine(.238).multiply(delta(source?.hips,amount*.64)))
  for (const [i,bone] of target.trunk.entries()) {
    const f = (i+1)/target.trunk.length
    const joint = source?.trunk[Math.ceil(f*source.trunk.length)-1]
    bone.orient(spine(.238+f*.762).multiply(delta(joint,amount)))
  }
  if (target.neck) target.neck.orient(spine(.87).multiply(delta(source?.neck,amount)))
  const head = turn(g.nod,g.gaze,g.tilt).multiply(spine(soft ? .91 : .68))
  target.head.orient(head.multiply(delta(source?.head,amount*.85)))
}

function step(target:Skeleton, side:Limb, i:number, state:State, g:Frame, source?:Skeleton) {
  const soft = target.actor === 'echo'
  const [out,up,fore] = g.steps[i]
  const position = side.ankle.home.clone().add(vec(side.sign*out,up+g.bounce,fore))
  let toe = 0
  const ref = source?.sides[i]
  if (g.stride > 0) {
    const phase = (g.gaitTime+i*.5)%1
    const run = state === 'run', loaded = state === 'carry'
    const distance = (soft ? .61 : 1)*(run ? .582 : loaded ? .334 : .389)*g.stride
    const stance = run ? .316 : .521
    const air = sat((phase-stance)/(1-stance))
    const lift = Math.sin(air*Math.PI)**2
    // The grounded half moves back at constant speed in the actor frame.
    // Match that velocity through both ends of the airborne return.
    position.z += distance*(stance/2-phase+ease(air))
    const rise = (run ? .153 : loaded ? .066 : .101)*(soft ? .446 : 1)
    const sourceRise = ref && source ? clip((ref.ankle.position.y-ref.ankle.home.y)/source.height,0,.53) : 0
    position.y += g.stride*lift*(rise+(soft ? .021 : .076)*sourceRise)
    toe = lift*(.174-.152*air)
  }
  return { position, toe }
}

/** Short legs have less reach than the source. Lower the pelvis before
 * solving each knee so that a planted ankle can stay exactly on the ground. */
function plant(target:Skeleton, goals:{position:Vector3;toe:number}[]) {
  let lower = 0
  for (const [i,side] of target.sides.entries()) {
    const hip = side.thigh.position
    const reach = side.thigh.home.distanceTo(side.knee.home)+side.knee.home.distanceTo(side.ankle.home)-.004
    const delta = goals[i].position.clone().sub(hip)
    // At the end of a slump, both soles must remain below the knees.
    const distance = Math.hypot(delta.x,delta.z)
    if (distance > reach*.824) {
      const scale = reach*.824/distance
      delta.x *= scale
      delta.z *= scale
      goals[i].position.x = hip.x+delta.x
      goals[i].position.z = hip.z+delta.z
    }
    const reachY = Math.sqrt(Math.max(0,reach**2-delta.x**2-delta.z**2))
    const excess = delta.y+reachY
    lower = (lower+excess-Math.hypot(lower-excess,.011))*.5
  }
  target.hips.local.y += lower
  target.hips.update()
  for (const [i,side] of target.sides.entries()) {
    const {position,toe} = goals[i]
    // A round ankle with a small lower link also has a minimum reach.
    const r = side.thigh.home.distanceTo(side.knee.home)
    const s = side.knee.home.distanceTo(side.ankle.home)
    const min = Math.max(Math.abs(r-s)+.014,(r+s)*.318)
    const step = side.thigh.position.y - min
    position.y = Math.max(side.ankle.home.y,Math.min(step,position.y))
    solve(side.thigh,side.knee,side.ankle.position,position,vec(.129*side.sign,0,1))
    side.ankle.orient(turn(toe))
  }
}

function hand(target:Skeleton, i:number, g:Frame, state:State, source?:Skeleton) {
  const side = target.sides[i], ref = source?.sides[i], soft = target.actor === 'echo'
  const s = side.sign
  if (side.shoulder) {
    const q = turn(-.073*g.reach, -s*.047*g.reach, .037*s*g.reach)
    side.shoulder.bend(q)
  }
  const [out,up,fore] = g.hands[i]
  const reach = vec(s*out,up,fore)
  if (ref && source) {
    // Transfer the source wrist arc as a direction and a normalized reach.
    // Using raw source quaternions here would point Echo's arms up through its discs.
    const scale = ref.upper.home.distanceTo(ref.elbow.home) + ref.elbow.home.distanceTo(ref.hand.home)
    const v = ref.hand.position.clone().sub(ref.upper.position).multiplyScalar(1/scale)
    const influence = (soft ? .293 : .334)*g.sourceWeight
    reach.x += (v.x-s*.238)*influence*.73
    reach.y += (v.y+.89)*influence*.857
    reach.z += (v.z-.133)*influence*(gait(state) ? 1.22 : .83)
  }
  const palm = side.upper.position.clone().add(reach)
  const limit = side.upper.home.distanceTo(side.elbow.home) + target.palm(side).distanceTo(side.elbow.position) - .006
  const inFront = ease((palm.z-.185)/.198)
  const avoid = (soft ? .75 : .475)*(1-inFront) + (soft ? .65 : .054)*inFront
  palm.x = s*(avoid+s*palm.x+Math.hypot(avoid-s*palm.x,.036))*.5
  const height = ease((reach.y+.319)/.402)
  const front = soft || state.startsWith('strike') || state === 'climb' || state === 'shop'
  if (front) palm.z += height*Math.max(0,(soft ? .477 : .535)-palm.z)
  else {
    palm.x += s*height*Math.max(0,(state === 'cheer' ? 1.031 : .925)-s*palm.x)
    palm.z += height*Math.max(0,.227-palm.z)
  }
  // Ease into full extension instead of hitting the IK singularity on a single frame.
  const reachLength = palm.sub(side.upper.position).length()
  const excess = reachLength - (limit-.109)
  if (excess > 0) palm.setLength(limit-.109*Math.exp(-excess/.109))
  palm.add(side.upper.position)
  solve(side.upper,side.elbow,target.palm(side),palm,vec(s*.64,-.99,-.28))
}

export function retarget(target:Skeleton, state:State, p:number, take?:{ sample(t:number):Skeleton }) {
  const g = pose(target.actor!,state,p)
  const source = take?.sample(g.sourceTime)
  target.reset()
  target.update()
  trunk(target,g,source)
  const steps = target.sides.map((side,i) => step(target,side,i,state,g,source))
  plant(target,steps)
  hand(target,0,g,state,source)
  hand(target,1,g,state,source)
  return steps
}
