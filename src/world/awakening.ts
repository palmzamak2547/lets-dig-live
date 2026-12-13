import { sigilWave } from '../chain/codec.ts'
import { ORES, type DNA } from '../core/dna.ts'
import { T, group, rng, smooth, sat, flat, glow, TAU, PI } from './kit.ts'

/** A luminous, three-dimensional projection of the 21 bars in tokenURI. */
export function awakening(parent:T.Object3D) {
  const root=group(parent)
  const material=flat(0xffffff,{transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const bars=new T.InstancedMesh(new T.CylinderGeometry(.046,.046,2,8),material,21)
  root.add(bars)
  bars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  bars.frustumCulled=false
  const frame=new T.Matrix4()
  const core=glow(root,0xffdfb1,3.14,0,0,.01,.84,true)
  const halo=glow(root,0xffffff,4.5,0,0,-.012,.75)
  const grain=rng(1781)
  // Composite tiny pockets of vapour into one texture shared by the plumes.
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d')!
  for(let i=0;i<70;i++){
    const angle=grain()*TAU,dist=grain()*36,r=10+grain()*18
    const x=64+Math.cos(angle)*dist,y=64+Math.sin(angle)*dist
    const cloud=c.createRadialGradient(x,y,0,x,y,r)
    cloud.addColorStop(0,'#fff4')
    cloud.addColorStop(.4,'#eef9ff21')
    cloud.addColorStop(1,'#ffffff00')
    c.fillStyle=cloud
    c.fillRect(x-r,y-r,r*2,r*2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const puffs=Array.from({length:12},(_,i)=>{
    const puff=new T.Sprite(new T.SpriteMaterial({color:i%3?0xc3e7ed:0xecf6de,map,transparent:true,depthWrite:false,fog:false}))
    const angle=grain()*TAU
    root.add(puff)
    return {puff,angle,speed:.68+grain()*.69,delay:i*.055,start:(grain()-.5)*1.23}
  })
  let wave:number[]=[]
  function change(dna?:DNA) {
    wave=dna?sigilWave(dna):[]
    const color=dna?ORES[dna.alloy.indexOf(Math.max(...dna.alloy))].hue:0xffdf85
    material.color.set(color)
    halo.material.color.set(color)
  }
  function update(born:boolean,age:number,energy:number,glint:boolean,motion:boolean) {
    root.visible=born?age<2.51:true
    if (!root.visible)return
    for(const {puff,angle,speed,delay,start} of puffs) {
      const u=(age-delay)*speed*.626
      puff.visible=!born && u>=0 && u<1
      if (!puff.visible)continue
      const size=.56+u*2.571
      puff.position.set(start+Math.cos(angle+u*2.1)*u*(motion?1.44:.475),-.91+u*2.73,.71+Math.sin(angle)*u)
      puff.scale.set(size,size*.914,1)
      puff.material.rotation=angle+u*.81
      puff.material.opacity=Math.sin(PI*Math.sqrt(u))*.51
    }
    const ignition=born?1-smooth(.68,2.08,age):smooth(1.07,2.14,age)*.36
    const amplitude=born?.44+.56*smooth(0,.185,age):.386
    const light=glint?1:.51
    bars.visible=!!wave.length && ignition>.001
    material.opacity=ignition*(.68+energy*.193)*light
    halo.material.opacity=ignition*.39*light
    core.material.opacity=born?(1-smooth(.04,.437,age))*light*.67:0
    core.scale.x=born?3.28+smooth(.02,.44,age)*6:1
    halo.scale.set(5.6,2.971,1)
    if (!bars.visible)return
    for(let i=0;i<21;i++) {
      const build=born?.51+.49*smooth(0,.17,age-.013*Math.abs(i-10)):sat((age-1.12-.027*Math.abs(i-10))*2.331)
      frame.makeScale(1,wave[i]*.0212*amplitude*build,1).setPosition((i-10)*.1908,0,0)
      bars.setMatrixAt(i,frame)
    }
    bars.instanceMatrix.needsUpdate=true
  }
  return {change,update}
}
