import assert from 'node:assert/strict'
import type { Root } from '@gltf-transform/core'
import { Group, Matrix4, Mesh, Vector3 } from 'three'
import type { Player } from '../../src/world/motion/player.ts'
import type { KubitRig } from '../../src/world/motion/bot.ts'

/** Reconstruct skinned vertices from rest transforms. Incorrectly attaching
 * Echo's wrist to a disc stretched a 0.026-unit edge past one model unit. */
export function checkSkin(root:Root,scene:Group,bank:Player) {
  const mesh=root.listMeshes()[0].listPrimitives()[0]
  const ids=mesh.getAttribute('JOINTS_0')!,weights=mesh.getAttribute('WEIGHTS_0')!
  const pos=mesh.getAttribute('POSITION')!,index=mesh.getIndices()!
  const bones=root.listSkins()[0].listJoints().map(j=>scene.getObjectByName(j.getName())!)
  scene.updateMatrixWorld(true)
  const rest=bones.map(b=>b.matrixWorld.clone().invert())
  const v=new Vector3()
  const points=Array.from({length:pos.getCount()},(_,i)=>v.clone().fromArray(pos.getElement(i,[])))
  const data=points.map((_,i)=>{
    const w=weights.getElement(i,[])
    assert.ok(w.every(n=>n>=0&&n<=1))
    assert.ok(Math.abs(w.reduce((sum,n)=>sum+n,0)-1)<.00001)
    return {ids:ids.getElement(i,[]),w}
  })
  const current=points.map(pt=>pt.clone())
  for(const state of ['swingDrill','strikeHammer','climb'] as const) for(const p of [.541,.953]) {
    bank.begin()
    bank.layer(state,p)
    bank.finish(state,0,38,true)
    scene.updateMatrixWorld(true)
    const m=bones.map((b,i)=>b.matrixWorld.clone().multiply(rest[i]))
    for(let i=0;i<points.length;i++) {
      const q=current[i].set(0,0,0),{ids,w}=data[i]
      for(let j=0;j<4;j++) if(w[j]>0) q.addScaledVector(v.copy(points[i]).applyMatrix4(m[ids[j]]),w[j])
    }
    let stretch=0
    for(let i=0;i<index.getCount();i+=3) for(let j=0;j<3;j++) {
      const a=index.getScalar(i+j),b=index.getScalar(i+(j+1)%3)
      stretch=Math.max(stretch,current[a].distanceTo(current[b])-points[a].distanceTo(points[b]))
    }
    assert.ok(stretch<.17,bank.actor+' '+state+' stretched an edge by '+stretch.toFixed(4))
  }
}

/** Matrices for the screen, chest and boot follow the actual bones. Sample
 * every vertex of the assembled tool so that rear edges and the heel count. */
export function clearances(rig:KubitRig,scene:Group) {
  const pivot=rig.pivot
  function attach(bone:number,x:number,y:number,z:number) {
    const g=new Group()
    g.position.set(x,y,z)
    scene.add(g)
    rig.joint(bone).attach(g)
    return g
  }
  const bounds=[
    {g:attach(18,0,1.493,0),x:.62,y:.35,z:.343},
    {g:attach(18,0,1.493,0),x:.48,y:.23,z:.402},
    {g:attach(2,0,.741,.01),x:.191,y:.214,z:.145},
    {g:attach(4,.167,.144,.044),x:.109,y:.135,z:.159}
  ]
  const m=new Matrix4(),v=new Vector3()
  return (tool:Group,label:string)=>{
    pivot.updateMatrixWorld(true)
    let lowest=Infinity,nearest=Infinity
    tool.traverse(o=>{
      if(!(o instanceof Mesh))return
      const pos=o.geometry.attributes.position
      m.copy(pivot.matrixWorld).invert().multiply(o.matrixWorld)
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(m)
        lowest=Math.min(lowest,v.y)
      }
      for(const {g,x,y,z} of bounds) {
        m.copy(g.matrixWorld).invert().multiply(o.matrixWorld)
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(m)
          nearest=Math.min(nearest,Math.max(Math.abs(v.x)-x,Math.abs(v.y)-y,Math.abs(v.z)-z))
        }
      }
    })
    assert.ok(lowest>=-.001,label+' buried the tool by '+(-lowest).toFixed(4))
    assert.ok(nearest>=-.001,label+' tool entered body by '+(-nearest).toFixed(4))
  }
}
