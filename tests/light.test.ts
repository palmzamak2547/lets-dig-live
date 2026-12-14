import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { T,V } from '../src/world/kit.ts'
import { anchor,KeyShadow } from '../src/world/sun.ts'

test('a climb through 216 metres stays registered to fixed light texels',()=>{
  const f=V(5,9,6).normalize()
  const right=V().crossVectors(V(0,1,0),f).normalize()
  const up=V().crossVectors(f,right)
  const p=V()
  for(let i=0;i<=4096;i++){
    const y=-216*i/4096,x=4*Math.sin(y/2)
    anchor(p,x,y,0)
    assert.ok(p.distanceTo(V(x,y,0))<.008)
    for(const v of [right,up]){
      const u=p.dot(v)*1024/11.2
      assert.ok(Math.abs(u-Math.round(u))<1e-9)
    }
  }
})

test('one shadow program covers light, full, a stopped game and context recovery',()=>{
  const scene=new T.Scene(),key=new T.DirectionalLight()
  scene.add(key)
  const actor=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  const root=new T.Group(),glass=new T.Mesh(new T.BoxGeometry(),new T.MeshPhysicalMaterial({transparent:true}))
  root.add(actor,glass)
  scene.add(root)
  const shadow=new KeyShadow({shadowMap:{}} as T.WebGLRenderer,scene,key)
  shadow.prepare(scene,[root])
  shadow.frame(false,0,true,false,0,0)
  assert.equal(actor.receiveShadow,false)
  assert.equal(actor.castShadow,true)
  assert.equal(glass.castShadow,false)
  key.shadow.needsUpdate=false
  shadow.frame(false,.1,true,true,4,-180)
  assert.equal(key.shadow.needsUpdate,false)
  shadow.frame(true,.11,false,false,4,-180)
  assert.equal(key.shadow.needsUpdate,true)
  assert.equal(actor.receiveShadow,true)
  assert.equal(glass.receiveShadow,false)
  assert.ok(key.position.clone().sub(key.target.position).normalize().distanceTo(V(5,9,6).normalize())<1e-7)
  key.shadow.needsUpdate=false
  shadow.frame(true,.11,false,false,4,-180)
  assert.equal(key.shadow.needsUpdate,false)
  shadow.frame(false,.11,false,false,4,-180)
  assert.equal(actor.receiveShadow,false)
  shadow.restore()
  shadow.frame(false,.11,false,false,4,-180)
  assert.equal(key.shadow.needsUpdate,true)
})
