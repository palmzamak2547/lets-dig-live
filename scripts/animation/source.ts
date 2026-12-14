import { type Accessor, type AnimationSampler, type Root } from '@gltf-transform/core'
import { quat, Skeleton, vec, type Joint } from './rig.ts'

/** Source animation sampling, including unevenly spaced keys and cubic tangents. */
function sampler(channel: AnimationSampler, joint: Joint, rotation: boolean) {
  const input = channel.getInput() as Accessor
  const output = channel.getOutput() as Accessor
  const last = input.getCount() - 1
  const mode = channel.getInterpolation()
  const cubic = mode === 'CUBICSPLINE'
  if (last < 0 || output.getCount() !== (last+1) * (cubic ? 3 : 1)) throw Error('Invalid source channel')
  const times = Array.from({length:last+1}, (_,i) => input.getScalar(i))
  if (times.some((x,i) => !Number.isFinite(x) || x < 0 || i && x <= times[i-1])) throw Error('Invalid source times')
  return {
    duration: times[last],
    apply(t: number) {
      let i = 0, end = last
      while (i < end) {
        const mid = (i + end + 1) >> 1
        if (times[mid] <= t) i = mid
        else end = mid - 1
      }
      const j = Math.min(last,i+1)
      const d = times[j]-times[i]
      const f = mode === 'STEP' || d === 0 ? 0 : Math.max(0, (t-times[i])/d)
      const a = output.getElement(cubic ? i*3+1 : i,[])
      const b = output.getElement(cubic ? j*3+1 : j,[])
      if (cubic) {
        const outgoing = output.getElement(i*3+2,[])
        const incoming = output.getElement(j*3,[])
        const h = f*f*(3-2*f)
        const value = a.map((x,k) => (1-h)*x + h*b[k] + d*f*(1-f)*((1-f)*outgoing[k] - f*incoming[k]))
        if (rotation) joint.rotation.fromArray(value).normalize()
        else joint.local.fromArray(value)
      } else if (rotation) joint.rotation.fromArray(a).normalize().slerp(quat().fromArray(b).normalize(), f)
      else joint.local.fromArray(a).lerp(vec().fromArray(b), f)
    }
  }
}

export class Source {
  readonly skeleton: Skeleton
  readonly clips = new Map<string, { duration:number; sample:(t:number) => Skeleton }>()
  constructor(root: Root) {
    const rig = this.skeleton = new Skeleton(root)
    for (const anim of root.listAnimations()) {
      const channels = anim.listChannels().flatMap(c => {
        const joint = rig.members.get(c.getTargetNode()!)
        const path = c.getTargetPath()
        return joint && (path === 'rotation' || path === 'translation')
          ? [sampler(c.getSampler()!,joint,path === 'rotation')] : []
      })
      if (!channels.length) continue
      const duration = Math.max(...channels.map(c => c.duration))
      if (!(duration > 0 && duration <= 60)) throw Error('Use a source take between zero and 60 s')
      this.clips.set(anim.getName(), { duration, sample(t) {
        rig.reset()
        for (const c of channels) c.apply(t*duration)
        rig.update()
        return rig
      } })
    }
  }
}
