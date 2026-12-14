// Optional provenance rebuild. Routine bakes use the tiny, offline subset.
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Document, NodeIO, type Node } from '@gltf-transform/core'
import { Quaternion, Vector3 } from 'three'
import { Tracks } from './tracks.ts'

const selected = [
  'Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Crouch_Fwd_Loop',
  'Hit_Chest', 'Jump_Loop', 'Jump_Land', 'Interact'
]
const source = '1b7bf67866360665426bb99e4c71bd619f19b408453c24e30f0c3071601eee5c'
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const input = await readFile(process.argv[2])
if (sha(input) !== source) throw Error('Expected the credited Quaternius Standard GLB. See docs/MOTION.md')
const io = new NodeIO()
const root = (await io.readBinary(input)).getRoot()
const doc = new Document()
doc.getRoot().getAsset().copyright = 'Animation by Quaternius, CC0-1.0'
doc.getRoot().setExtras({ title:'Universal Animation Library, Standard', author:'Quaternius', source,
  license:'https://creativecommons.org/publicdomain/zero/1.0/' })
const scene = doc.createScene()
const writer = new Tracks(doc)
const map = new Map<Node, Node>()
const retain = (node: Node) => {
  const n = doc.createNode(node.getName()).setTranslation(node.getTranslation())
    .setRotation(node.getRotation()).setScale(node.getScale())
  map.set(node, n)
  for (const child of node.listChildren()) {
    if (!child.getMesh() && !/^DEF-(f_|thumb)/.test(child.getName())) n.addChild(retain(child))
  }
  return n
}
for (const node of root.listScenes()[0].listChildren()) if (!node.getMesh()) scene.addChild(retain(node))

for (const name of selected) {
  const action = root.listAnimations().find(a => a.getName() === name)
  if (!action) throw Error('Missing source ' + name)
  const dest = doc.createAnimation(name)
  for (const channel of action.listChannels()) {
    const node = map.get(channel.getTargetNode()!)
    const path = channel.getTargetPath()
    if (!node || path !== 'rotation' && !(path === 'translation' && node.getName() === 'DEF-hips')) continue
    const sampler = channel.getSampler()!, input = sampler.getInput()!, output = sampler.getOutput()!
    if (sampler.getInterpolation() !== 'LINEAR') throw Error('Unexpected source interpolation')
    const keys = Array.from({length:input.getCount()}, (_, i) => i)
    const times = keys.map(i => input.getScalar(i))
    const data = keys.map(i => path === 'translation'
      ? new Vector3().fromArray(output.getElement(i, []))
      : new Quaternion().fromArray(output.getElement(i, [])).normalize())
    writer.add(dest, node, path, times, data, path === 'translation' ? .00015 : .001)
  }
}
const bytes = await io.writeBinary(doc)
const dir = process.argv[3] ?? 'assets/motion'
await mkdir(dir, {recursive:true})
const output = join(dir, 'quaternius.glb')
await writeFile(output, bytes)
console.log(output, bytes.length, 'bytes', sha(bytes))
