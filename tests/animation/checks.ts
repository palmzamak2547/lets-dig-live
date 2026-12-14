import assert from 'node:assert/strict'
import type { Root } from '@gltf-transform/core'
import { Skeleton, type Actor } from '../../scripts/animation/rig.ts'

export function checkSoles(root:Root, actor:Actor) {
  const rig = new Skeleton(root,actor)
  const joints = root.listSkins()[0].listJoints()
  const mesh = root.listMeshes()[0].listPrimitives()[0]
  const pos = mesh.getAttribute('POSITION')!
  const indices = mesh.getAttribute('JOINTS_0')!
  const weights = mesh.getAttribute('WEIGHTS_0')!
  let count = 0, worst = 0
  for (let i=0;i<pos.getCount();i++) {
    const [x,y] = pos.getElement(i,[0,0,0])
    if (y > .064) continue
    const ids = indices.getElement(i,[0,0,0,0])
    const side = rig.sides[x > 0 ? 0 : 1]
    const influence = weights.getElement(i,[0,0,0,0]).reduce((s,w,k) =>
      s + (joints[ids[k]] === side.ankle.node ? w : 0),0)
    count++
    worst = Math.max(worst,Math.abs(1-influence))
  }
  assert.ok(count > 40)
  assert.ok(worst < .0001,actor+' sole has '+(100*worst).toFixed(1)+'% non-ankle weight')
}
