import { ORES } from '../core/dna.ts'
import type { DigGame } from '../core/game.ts'
import { Batch, T, PI, TAU, group, mesh, flat, glow, C, rng, smooth, sat } from './kit.ts'
import { crystal } from './geology.ts'

/** Two cut stone cups. Both rims meet around a seam in the yz plane. The
 * shell turns its druse towards the camera as the crystal comes free. */
function cup(parent:T.Group,side:number) {
  const root=group(parent),shell=new Batch(),lining=new Batch(),reef=new Batch()
  const rand=rng(side+843)
  const skin=new T.SphereGeometry(.806,13,10,side===1?Math.PI/2:-Math.PI/2,Math.PI)
  const points=skin.getAttribute('position')
  for(let k=0;k<points.count;k++){
    const x=points.getX(k),y=points.getY(k),z=points.getZ(k)
    const r=.989+.058*Math.sin(x*17.77+y*8.7)*Math.cos(z*19.1)+.021*Math.cos(y*23+z*31.68)
    points.setXYZ(k,x*r,y*r,z*r)
  }
  skin.computeVertexNormals()
  const low=skin.toNonIndexed()
  low.computeVertexNormals()
  shell.add(low,0x596678)
  const cut=new T.CircleGeometry(.78,32)
  shell.add(cut,0x221e35,-side*.027,0,0,0,-side*PI*.5)
  for(let n=0;n<4;n++)shell.ring([0x88726c,0xf5b982,0x694945,0x453450][n],
    -side*(.027+n*.004),0,0,.779-.049*n,.032,0,PI*.5,0,32)
  for(let n=0;n<29;n++){
    const a=TAU*n/29,y=Math.cos(a),z=Math.sin(a)
    const x=.15+rand()*.39
    const r=Math.sqrt(.785**2-x*x)
    shell.add(new T.DodecahedronGeometry(.041+rand()*.114),n%3?0x384256:0x576277,
      side*x,y*r,z*r,rand(),rand(),rand(),.973,1.14,1.01)
    const s=.101+rand()*.105
    reef.add(new T.OctahedronGeometry(s),n%2?0xa8b3c4:0xffe5e1,-.081*side,y*.567,z*.567,
      -a,0,-side*1.1,.72,1.42,.62)
    lining.add(new T.OctahedronGeometry(.057),0xfbe5b4,-side*.025,y*.797,z*.797,a,0,0,.331,1.712,.684)
  }
  const band=shell.bake(root,'metal')
  band.material.side=T.DoubleSide
  const inside=reef.bake(root,'unlit')
  lining.bake(root,'unlit')
  return {root,inside}
}

export function geodeModel(parent:T.Scene){
  const root=group(parent)
  const left=cup(root,-1),right=cup(root,1)
  const ring=new Batch().ring(0xffd978,0,0,0,.824,.018,0,PI*.5,0,32)
  const joint=ring.bake(root,'unlit')
  const treasures=ORES.slice(0,11).map((_,i)=>{
    const mat=flat(0xffffff,{vertexColors:true})
    return mesh(root,crystal(i),mat)
  })
  const light=glow(root,0xffc360,3.74,0,0,-.417,.32)
  const spark=glow(root,0xfffcba,.981,0,0,.74,.743,true)
  const shine=C(0xffe29b)
  const halves=[left,right]
  const fork=new Batch()
  for(let k=0;k<26;k++){
    const a=TAU*k/26
    fork.box(k%2?0x969276:0xe5b869,Math.cos(a)*1.096,Math.sin(a)*1.096,-.597,.053,k%2?.013:.024,.027,a)
  }
  fork.ring(0xd79d54,0,0,-.612,1.058,.012,0,0,0,48)
  const track=fork.bake(root,'metal')
  root.visible=false
  return {root,update(g:DigGame,t:number,reduced:boolean,level:number){
    const stone=g.stone
    if(!stone)return
    const open=!!g.prize
    const p=open?reduced?1:smooth(0,.73,g.time-g.openedAt):0
    const d=g.time-g.rattledAt
    const kick=d>=0?1-sat(d/.599):0
    const wobble=reduced?0:Math.sin(d*39)*kick
    const color=ORES[stone.ore].hue
    const pulse=reduced?0:Math.sin(t*2.73)
    root.position.set(wobble*.142,2.772+p*.169+Math.abs(wobble)*.056,1.277)
    track.visible=!open
    track.scale.setScalar(reduced?1:1+kick*.29)
    track.rotation.z=kick*.281
    root.rotation.set(.057,.104+.168*pulse+.076*wobble,wobble*.34)
    joint.visible=p<.04
    for(const half of halves){
      const side=half===left?-1:1
      half.root.position.set(side*(.014+.984*p),-.183*p,-.22*p)
      half.root.rotation.y=side*p*1.098
      half.root.rotation.z=-side*.421*p
      half.inside.material.color.set(open?color:0x905222)
    }
    for(let i=0;i<treasures.length;i++){
      const ore=treasures[i]
      ore.visible=open && i===stone.ore
      if(!ore.visible)continue
      ore.position.set(0,.08+.037*pulse,.126)
      ore.rotation.set(.066,.23+.367*pulse,.037*pulse)
      ore.scale.setScalar(1.95*p)
    }
    light.material.color.copy(shine).lerp(left.inside.material.color,p)
    spark.position.x=.058+wobble*.26
    spark.position.y=.249+p*.264
    spark.scale.setScalar(.421+kick*.76+level*.77+p*.31)
    spark.material.opacity=.41+kick*.35+p*.097
    light.material.opacity=.44+kick*.49+p*.33
  }}
}
