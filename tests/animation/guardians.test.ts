import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Mesh, Vector3 } from 'three'
import { DigGame } from '../../src/core/game.ts'
import { SEALS } from '../../src/core/mine.ts'
import { fresh } from '../../src/core/profile.ts'
import { guardianMasks } from '../../src/world/rift.ts'

test('each seal wakes one mask and leaves the upper strike target open',()=>{
  const heart=new Group(), update=guardianMasks(heart), v=new Vector3()
  const g=new DigGame(fresh(911))
  for(const [zone,seal] of SEALS.entries()){
    g.p.seals=zone
    g.y=seal-5
    update(g,1,false)
    const visible=heart.children.filter(o=>o.visible)
    assert.deepEqual(visible,[heart.children[zone]])
    const mask=visible[0], eyes=mask.children[1]
    assert.ok(eyes.scale.y<.2)
    g.y=seal-1
    assert.ok(g.atBoss)
    update(g,0,false)
    const between=eyes.scale.y
    update(g,1,false)
    assert.ok(between>.8 && between<eyes.scale.y)
    mask.updateWorldMatrix(true,true)
    let triangles=0
    assert.equal(mask.children.length,2)
    for(const part of mask.children){
      assert.ok(part instanceof Mesh)
      const pos=part.geometry.getAttribute('position')
      triangles+=(part.geometry.index?.count??pos.count)/3
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld)
        assert.ok(Math.hypot(v.x,v.y)<1.5,'keep the outer brass ring exposed')
        assert.ok(Math.abs(v.x)>.44 || v.y<.54,'leave room for the strike target')
      }
    }
    assert.ok(triangles<=1024)
  }
})

test('a seal reacts to a resonant strike, then settles and respects reduced motion',()=>{
  const heart=new Group(), update=guardianMasks(heart), g=new DigGame(fresh(133))
  g.y=g.seal-1
  g.time=4
  g.bossHits=1
  g.lastStrike=g.time
  g.lastPerfect=2
  update(g,0,false)
  const mask=heart.children[0], start=mask.position.clone()
  g.lastPerfect=g.time
  update(g,0,false)
  assert.ok(mask.position.z<start.z && mask.position.y<start.y)
  g.time+=.3
  update(g,0,false)
  assert.ok(mask.position.equals(start))
  update(g,0,true)
  const rest=mask.position.clone(), eye=mask.children[1].scale.clone()
  g.lastPerfect=g.lastStrike=g.time
  update(g,1,true)
  assert.ok(mask.position.equals(rest) && mask.children[1].scale.equals(eye))
})
