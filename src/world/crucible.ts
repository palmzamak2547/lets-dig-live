import type { DigGame } from '../core/game.ts'
import { ORES } from '../core/dna.ts'
import { Batch,C,T,TAU,mesh,flat,group,PI,shadow,sat } from './kit.ts'
import { mineralMaterial } from './stone.ts'

// The charge goes into eight sockets cast into the lip. Pieces sink under
// their own weight, then illuminate the bath and the underside of the mould.
export function crucible(parent:T.Object3D){
  const root=group(parent,-.17,1.87,.22)
  const frame=new Batch(), trim=new Batch()
  frame.add(new T.CylinderGeometry(.715,.49,.76,18,1,true),0x3e3026,0,.43,0)
    .cyl(0x110f0c,0,.749,0,.696,.063,24)
    .cyl(0x17130f,0,.18,0,.537,.205,16)
  trim.cyl(0x795132,0,.056,0,.591,.112,16)
    .ring(0xdca65c,0,.815,0,.715,.071,PI/2)
    .ring(0xc48642,0,.647,0,.685,.026,PI/2)
    .ring(0x95663a,0,.179,0,.563,.044,PI/2)
  for(let i=0;i<14;i++){
    const a=i*TAU/14,x=Math.sin(a),z=Math.cos(a)
    trim.beam(0x93552b,[x*.574,.18,z*.574],[x*.711,.787,z*.711],.035,.047,5)
    trim.add(new T.IcosahedronGeometry(.046),0xffce7e,x*.714,.68,z*.714)
    if(i%2===0)frame.box(0x361e0f,x*.653,.438,z*.653,.15,.15,.059,.68,a,-.22)
  }
  for(const side of [-1,1]){
    frame.cyl(0x3f3231,side*.742,.52,0,.147,.314,12,0,PI/2)
    trim.ring(0xcea166,side*.925,.524,0,.155,.043,PI/2,0,0,14)
      .beam(0xaf7c42,[side*.897,.643,.004],[side*1.327,1.153,-.172],.049,.083)
      .beam(0xd59b4b,[side*1.275,1.119,-.168],[side*1.469,1.322,-.044],.088,.055)
  }
  frame.bake(root,'dull')
  mesh(root,trim.geom(),mineralMaterial(false))
  shadow(root,0,.003,0,2.1,1.3,.84)
  const metal=mesh(root,new T.CircleGeometry(.652,32),flat(0xff7822),0,.802,0)
  metal.rotation.x=-PI/2
  const billet=new T.IcosahedronGeometry(1)
  const buttons=new T.InstancedMesh(billet,flat(0xffffff),8)
  const matrix=new T.Matrix4(),accent=C(0xffffff),white=C(0xffdf87)
  const weight=new Float32Array(8)
  const die=C(0xffffff),latest=new Int8Array(8).fill(-1)
  const poses=new T.Object3D()
  buttons.instanceMatrix.setUsage(T.DynamicDrawUsage)
  buttons.frustumCulled=false
  buttons.count=0
  buttons.setColorAt(0,white)
  root.add(buttons)
  return {root,update(g:DigGame,t:number,pulse:number,dt:number,motion:boolean){
    const n=g.mixTotal
    die.set(0xff6c0e)
    let slot=0
    for(let k=0;k<g.mix.length;k++)for(let j=0;j<g.mix[k];j++){
      const note=ORES[k]
      accent.set(note.hue)
      die.lerp(accent,.11)
      if(latest[slot]!==k){weight[slot]=motion?.28:0;latest[slot]=k}
      weight[slot]=Math.max(0,weight[slot]-dt)
      const a=slot*2.39996,r=.135+.156*Math.sqrt(slot)
      const u=sat(1-weight[slot]/.28)
      const lift=1-u*u+Math.sin(u*PI)*.127
      poses.position.set(r*Math.cos(a),.892+1.06*lift+(motion?.031*Math.sin(t*4.26+k):0),r*Math.sin(a))
      poses.rotation.set(a*.33+lift,a*2.343,.448+a*.73)
      poses.scale.set(.143,.21-.037*pulse,.173)
      poses.updateMatrix()
      buttons.setMatrixAt(slot,matrix.copy(poses.matrix))
      buttons.setColorAt(slot,accent.multiplyScalar(1.17+.77*pulse))
      slot++
    }
    buttons.count=n
    latest.fill(-1,n)
    buttons.instanceMatrix.needsUpdate=true
    buttons.instanceColor!.needsUpdate=true
    metal.material.color.copy(die).multiplyScalar(n?.64+.116*n+.264*pulse:.076)
    return metal.material.color
  }}
}
