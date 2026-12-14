import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { Group, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Document } from '@gltf-transform/core'
import { actions, states } from '../../src/world/motion/actions.ts'
import { KubitRig } from '../../src/world/motion/bot.ts'
import { EchoRig } from '../../src/world/motion/echo.ts'
import { Player } from '../../src/world/motion/player.ts'
import { Footing } from '../../src/world/motion/contact.ts'
import { pickaxe, presentTool } from '../../src/world/tools.ts'
import { PRESS_DROP } from '../../src/world/foundry.ts'
import { disposeObject } from '../../src/world/kit.ts'
import { io } from '../../scripts/animation/geometry.ts'
import { Skeleton } from '../../scripts/animation/rig.ts'
import { Source } from '../../scripts/animation/source.ts'
import { retarget } from '../../scripts/animation/retarget.ts'
import { checkSoles } from './checks.ts'
import { checkSkin, clearances } from './deformation.ts'
import { poseFrame, samples } from '../../src/world/motion/study.ts'

const base = {
  t:0,dt:1/60,air:1,voice:0,energy:.13,ping:0,walk:0,swing:0,hurt:0,facing:1,
  cheer:false,lost:0,twoHands:false,forge:false,billet:false,aimDown:false
}

// Exercise the production GLTFLoader and normalized key tracks in Node, without
// opening a browser. Texture decoding is covered independently by the stage lap.
async function load(doc:Document) {
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) n.setMesh(null).setSkin(null)
  const bytes = await io.writeBinary(doc)
  return new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
}

function motionTests(dir:string) {
  test('offline source is a nine-take CC0 skeleton with no mesh or textures',async () => {
    const root = (await io.read('assets/motion/quaternius.glb')).getRoot()
    assert.equal(root.listMeshes().length+root.listTextures().length,0)
    assert.equal(root.getExtras().author,'Quaternius')
    assert.equal(root.getExtras().license,'https://creativecommons.org/publicdomain/zero/1.0/')
    const source = new Source(root)
    assert.equal(source.clips.size,9)
    const clip = source.clips.get('Walk_Loop')!
    const z = clip.sample(0).sides[0].ankle.position.z
    assert.ok(Math.abs(clip.sample(.5).sides[0].ankle.position.z-z) > .435)
    // The source names may change without changing anatomical correspondence.
    root.listNodes().forEach((node,i) => node.setName('joint'+i))
    const unnamed = new Source(root)
    for (const id of ['kubit','echo'] as const) {
      const rig = new Skeleton((await io.read(join(dir,id+'.glb'))).getRoot(),id)
      retarget(rig,'walk',.3,unnamed.clips.get('Walk_Loop'))
      const front = rig.palm(rig.sides[0]).clone()
      retarget(rig,'walk',.8,unnamed.clips.get('Walk_Loop'))
      assert.ok(front.distanceTo(rig.palm(rig.sides[0])) > .053)
    }
  })

  for (const id of ['kubit','echo'] as const) {
    test(id+' has weighted soles, closed loops, bounded joints and flat planted feet',async () => {
      const doc = await io.read(join(dir,id+'.glb'))
      checkSoles(doc.getRoot(),id)
      const skin = doc.getRoot().listSkins()[0]
      assert.equal(skin.listJoints().length,id==='kubit'?32:34)
      const {scene,animations} = await load(doc)
      assert.deepEqual(animations.map(a => a.name),states)
      const pivot = new Group(),body = new Group()
      pivot.add(body)
      body.add(scene)
      const bank = new Player(scene,animations,id)
      const feet = new Footing(pivot,body,bank)
      checkSkin(doc.getRoot(),scene,bank)
      const at = new Vector3(),v = new Vector3()
      for (const state of states) {
        const [duration,loop] = actions[state]
        assert.ok(Math.abs(duration-bank.duration(state)) < 1e-5)
        const start = bank.bones.map(b => b.rest.clone())
        const prev = start.map(x => x.clone())
        for (let k=0;k<=120;k++) {
          const p = k/120
          bank.begin()
          bank.layer(state,p)
          bank.finish(state,1/120,38,true)
          bank.bones.forEach((bone,i) => {
            const q = bone.node.quaternion
            assert.ok(Math.abs(1-q.length()) < .0001,state+' quaternion')
            if (!k) start[i].copy(q)
            else assert.ok(q.angleTo(prev[i]) < .718,state+' angular discontinuity')
            if (loop && k===120) assert.ok(q.angleTo(start[i]) < .00015,state+' loop seam')
            prev[i].copy(q)
          })
          for (const foot of feet.boots)
            assert.ok(foot.ankle.getWorldPosition(v).y >= foot.sole-.0037,state+' ankle penetrated floor')
        }
      }
      // Move in world space at the stride speed. A stance foot should stay in
      // place while the actor moves over it, including through knee flexion.
      for (let k=0;k<=60;k++) {
        const p = k/120
        pivot.position.z = p*.389*(id==='echo'?.61:1)
        body.position.y = 0
        bank.begin()
        bank.layer('walk',p)
        bank.finish('walk',1/120,38,true)
        feet.update('walk',p,1)
        const step = feet.boots[0]
        step.ankle.getWorldPosition(v)
        if (!k) at.copy(v)
        assert.ok(at.distanceTo(v) < .0005,'sliding boot')
        assert.ok(Math.abs(step.sole-v.y) < .0005,'floating boot')
      }
    })
  }

  test('the entire shaft and head clear the monitor, chest, boot and floor', async () => {
    const {scene,animations}=await load(await io.read(join(dir,'kubit.glb')))
    const pivot=new Group(), rig=new KubitRig(pivot,scene,animations)
    const check=clearances(rig,scene)
    for(const form of [-1,0,1,2]){
      const tool=pickaxe(rig.tool,samples[form]?.dna)
      for(const action of ['side','down','forge','cheer','climb']) {
        const forge=action==='forge', light=action==='side'
        pivot.position.set(forge?-2.294:0,forge?.795:0,forge?.592:0)
        pivot.scale.setScalar(forge?.995:.538)
        for(const p of [0,.086,.24,.31,.478,.54,.619,.75,.885,1]){
          const f=poseFrame(action==='cheer'||action==='climb'?action:light?
            form===1?'swingDrill':form===2?'swingHammer':'swingPick':
            form===1?'strikeDrill':form===2?'strikeHammer':'strikePick',p)
          f.forge=f.billet=forge
          f.aimDown=action==='down'
          rig.update(f,Math.max(0,form),forge?tool.userData.forgeEdge:tool.userData.edge)
          check(tool,action+' '+form+' at '+p)
        }
      }
      disposeObject(tool)
    }
  })

  test('reversals transfer the shaft and a rapid advance releases each shoe before moving it',async () => {
    for(const hz of [60,144]) {
      const {scene,animations}=await load(await io.read(join(dir,'kubit.glb')))
      const pivot=new Group(),rig=new KubitRig(pivot,scene,animations)
      const tool=pickaxe(rig.tool)
      const previous=new Vector3(),current=new Vector3()
      const soles=rig.footing.boots.map(()=>({planted:false,at:new Vector3()}))
      let holds=0,free=0,change=0
      const dt=1/hz
      for(let k=0;k<hz*3;k++) {
        const t=k*dt, facing=t>=1&&t<2?-1:1
        const walking=t>=2
        if(walking) pivot.position.x+=(1-pivot.position.x)*(1-Math.exp(-19.17*dt))
        rig.update({...base,t,dt,walk:walking?1:0,facing,phase:'mine',look:facing*.38},0,tool.userData.edge)
        const tip=rig.tip()
        if(k>0&&!walking) change=Math.max(change,previous.distanceTo(tip))
        previous.copy(tip)
        const lead=rig.side>0?rig.positive:rig.negative
        const hand=rig.tool.worldToLocal(lead.getWorldPosition(current))
        assert.ok(Math.hypot(hand.x,hand.z)<.0001&&Math.abs(hand.y)<.413)
        rig.footing.boots.forEach((b,i)=>{
          const prior=soles[i]
          b.ankle.getWorldPosition(current)
          if(prior.planted&&b.planted) {
            assert.ok(prior.at.distanceTo(current)<.0007,'stationary shoe slipped')
            holds++
          }
          if(walking&&!b.planted&&current.y>b.sole+.02)free++
          prior.at.copy(current)
          prior.planted=b.planted
        })
      }
      assert.ok(change<32/hz,'tool jumped to the other hand')
      assert.ok(holds>hz*2 && free>4,'expected both a stance and a release')
      // A second input can interrupt a handover at the strike frame.
      rig.update({...base,t:3,dt,facing:-1,swing:.54},0,tool.userData.edge)
      assert.ok(Math.abs(rig.tip().y-.34)<.001)
      disposeObject(tool)
    }
  })

  test('idle grip offsets stay bounded after waiting at camp and changing hands',async () => {
    const {scene,animations}=await load(await io.read(join(dir,'kubit.glb')))
    const rig=new KubitRig(new Group(),scene,animations)
    const tool=pickaxe(rig.tool)
    for(let i=0;i<360;i++){
      const camp=i<180
      rig.update({...base,phase:camp?'camp':'mine',facing:camp?1:-1,t:i/60,forge:camp},0,
        camp?tool.userData.forgeEdge:tool.userData.edge)
      for(const id of [10,14]){
        const wrist=rig.bank.bones[id]
        assert.ok(wrist.node.quaternion.angleTo(wrist.rest)<.05,'wrist rotated beyond the grip at frame '+i)
      }
    }
    disposeObject(tool)
  })

  test('the full tool clears the anvil on return, while choosing a recipe and throughout its reveal',async () => {
    const {scene,animations}=await load(await io.read(join(dir,'kubit.glb')))
    const pivot=new Group(),rig=new KubitRig(pivot,scene,animations)
    pivot.position.set(-2.294,.795,.592)
    const plinth=new Group(), item=new Group(), v=new Vector3()
    plinth.add(item)
    for(const form of [-1,0,1,2]){
      const tool=pickaxe(rig.tool,samples[form]?.dna)
      function clearance(surface:number,label:string){
        tool.updateWorldMatrix(true,true)
        let low=Infinity
        tool.traverse(part=>{
          if(!(part instanceof Mesh))return
          const points=part.geometry.getAttribute('position')
          for(let i=0;i<points.count;i++){
            v.fromBufferAttribute(points,i).applyMatrix4(part.matrixWorld)
            if(Math.abs(v.x)<=1.33 && Math.abs(v.z)<=.688)low=Math.min(low,v.y)
          }
        })
        assert.ok(low>surface,label+' form '+form+' at height '+low)
      }
      for(const phase of ['camp','forge','fire'] as const){
        const fire=phase==='fire'
        for(const scale of fire?[.906,.995]:[phase==='camp'?.97:.856]){
          pivot.scale.setScalar(scale)
          for(const t of [0,.32,.68,1.45,2.28,3.17,4.1,5.65]){
            rig.update({...base,phase,t,age:t,cheer:phase==='camp'&&t<2,
              twoHands:fire,billet:fire,forge:phase!=='forge'},Math.max(0,form),tool.userData.forgeEdge)
            clearance(1.8445,phase)
          }
        }
      }
      item.add(tool)
      tool.position.y=-.22
      for(const grow of [0,.25,.5,.75,1])for(const spin of [0,1.1,2.7,3.7,4.6,5.2,6.3]){
        presentTool(plinth,item,spin,grow,0)
        clearance(1.859-PRESS_DROP+.04,'reveal')
      }
      disposeObject(tool)
    }
  })

  test('forge contact on y and z, support grip and drill clearance across forms, seeds and grades',async () => {
    const {scene,animations} = await load(await io.read(join(dir,'kubit.glb')))
    const pivot = new Group()
    const rig = new KubitRig(pivot,scene,animations)
    const tmp = new Vector3(), pt = new Vector3()
    let count = 0
    for (const form of [-1,0,1,2]) for (let seed=0;seed<(form<0?1:24);seed++) {
      for (const grade of form<0?[1]:[1,3,5]) {
        const tool = pickaxe(new Group(),form<0?undefined:{
          version:2,form,grade,seed,alloy:[6,5,5,0,0,0,0,0,0,0,0,0]
        })
        const {edge,forgeEdge} = tool.userData
        disposeObject(tool)
        pivot.position.set(-2.294,.795,.592)
        for (const scale of form<0?[.995,.906,.97]:[.995,.906]) {
          const billet = scale!==.97
          pivot.scale.setScalar(scale)
          for (const t of [0,.82,1.6,2.1,3.3,5.6]) {
            rig.update({...base,t,swing:.54,forge:true,twoHands:true,billet},Math.max(0,form),forgeEdge)
            const {x,y,z} = rig.tip()
            assert.ok(Math.abs(y-(billet?1.994:1.86))<.0012)
            assert.ok(Math.abs(z-.515)<.0012)
            assert.ok(x>=-.831 && x<.185,'edge missed the narrow billet')
            const support = rig.tool.localToWorld(pt.set(0,-.345,0))
            assert.ok(support.distanceTo(rig.negative.getWorldPosition(tmp))/scale < .014,'floating glove')
            count++
          }
        }
        pivot.position.set(0,0,0)
        pivot.scale.setScalar(.538)
        for (const facing of [-1,1]) for (const down of [false,true]) {
          rig.update({...base,swing:.54,facing,twoHands:down,aimDown:down},Math.max(0,form),edge)
          assert.ok(rig.tip().y >= .011,'buried tool')
        }
      }
    }
    assert.equal(count,2610)
  })

  test('Echo costume uses the same skeleton and timing as the full character',async () => {
    const lite = await io.read(join(dir,'echo-motion.glb'))
    assert.equal(lite.getRoot().listMeshes().length,0)
    const {scene,animations} = await load(lite)
    const full = await load(await io.read(join(dir,'echo.glb')))
    for (const [k,a] of animations.entries()) {
      const reference = full.animations[k]
      assert.equal(a.name,reference.name)
      assert.equal(a.tracks.length,reference.tracks.length)
      a.tracks.forEach((t,i) => {
        assert.deepEqual(t.times,reference.tracks[i].times)
        assert.deepEqual(t.values,reference.tracks[i].values)
      })
    }
    const rig = new EchoRig(new Group(),scene,animations)
    const center = new Group(),body = new Group(),tool = new Group()
    const arms = [-1,1].map(s => {
      const g = new Group()
      g.position.set(s*.589,-.192,.078)
      return {g,foot:new Group()}
    })
    const edge = [.547,.369,0]
    const update = (p:number,swing=0) => rig.update({...base,t:p,swing,preview:swing?'dig':'hop',progress:p},
      center,body,arms,tool,edge)
    update(.465)
    assert.ok(body.position.y > 1.2 && arms.every(a => a.foot.position.y>.4))
    update(.465,.465)
    assert.ok(Math.abs(tool.localToWorld(new Vector3().fromArray(edge)).y-.19)<.004)
    assert.ok(arms.every(a => Math.abs(a.foot.position.y-.14)<.002))
  })
}

motionTests('public/models')
