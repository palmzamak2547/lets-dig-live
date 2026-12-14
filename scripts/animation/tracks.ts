import { type Accessor, type Animation, type Document, type Node } from '@gltf-transform/core'
import { Quaternion, Vector3 } from 'three'

export type Sample = Quaternion | Vector3

/** Adaptive key reduction in the same space and interpolation mode used at playback.
 * Test the complete interval, including the middle of a return to the same pose. */
export function reduce(times: number[], data: Sample[], tolerance: number) {
  const last = times.length - 1
  if (last < 0 || data.length !== times.length || times.some((t, i) =>
    !Number.isFinite(t) || t < 0 || i > 0 && t <= times[i - 1])) throw Error('Invalid key times')
  const keep = [0]
  const q = new Quaternion(), v = new Vector3()
  const span = (a: number, b: number) => {
    let split = -1, max = tolerance
    for (let i = a + 1; i < b; i++) {
      const f = (times[i] - times[a]) / (times[b] - times[a])
      const error = data[i] instanceof Quaternion
        ? q.slerpQuaternions(data[a] as Quaternion, data[b] as Quaternion, f).angleTo(data[i] as Quaternion)
        : v.lerpVectors(data[a] as Vector3, data[b] as Vector3, f).distanceTo(data[i] as Vector3)
      if (error > max) { max = error; split = i }
    }
    if (split >= 0) {
      span(a, split)
      span(split, b)
    } else if (b > a) keep.push(b)
  }
  span(0, last)
  return keep
}

export class Tracks {
  private inputs = new Map<string, Accessor>()
  private outputs = new Map<string, Accessor>()
  constructor(private doc: Document) {}

  add(anim: Animation, node: Node, path: 'translation' | 'rotation' | 'scale', times: number[],
      data: Sample[], tolerance = path === 'rotation' ? .004 : .00055) {
    const rotation = path === 'rotation'
    const buffer = this.doc.getRoot().listBuffers()[0] ?? this.doc.createBuffer()
    const keep = reduce(times, data, tolerance)
    const stamp = new Float32Array(keep.map(i => times[i]))
    const key = stamp.join(',')
    let input = this.inputs.get(key)
    if (!input) {
      input = this.doc.createAccessor().setType('SCALAR').setArray(stamp).setBuffer(buffer)
      this.inputs.set(key, input)
    }
    const values: number[] = []
    const prev = new Quaternion()
    for (const i of keep) {
      const value = data[i]
      if (value instanceof Quaternion) {
        const q = value.clone().normalize()
        if (prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
        prev.copy(q)
        values.push(...q.toArray().map(n => Math.round(n * 32767)))
      } else values.push(...value.toArray())
    }
    if (values.some(n => !Number.isFinite(n))) throw Error('Non-finite pose for ' + node.getName())
    const array = rotation ? new Int16Array(values) : new Float32Array(values)
    const digest = path + Buffer.from(array.buffer).toString('base64')
    let output = this.outputs.get(digest)
    if (!output) {
      output = this.doc.createAccessor().setType(rotation ? 'VEC4' : 'VEC3')
        .setArray(array).setNormalized(rotation).setBuffer(buffer)
      this.outputs.set(digest, output)
    }
    const sampler = this.doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR')
    anim.addSampler(sampler).addChannel(this.doc.createAnimationChannel().setSampler(sampler)
      .setTargetNode(node).setTargetPath(path))
  }
}
