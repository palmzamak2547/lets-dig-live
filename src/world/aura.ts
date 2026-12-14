import { auraOf } from '../core/aura.ts'
import type { DNA } from '../core/dna.ts'
import { C, TAU, T, flat, mesh } from './kit.ts'

// A single translucent mesh, at the head socket behind the tool. Keep
// the cutting edge and contact points independent of the ornament.
export function mountAura(mount:T.Group,dna:DNA,h:number,display:boolean) {
  const aura=auraOf(dna)
  if (!aura) return
  const tier=aura.level, tone=C(aura.hue), light=tone.clone().lerp(C(0xfffff5),.72)
  const positions:number[]=[], colors:number[]=[], indices:number[]=[]
  function vertex(x:number,y:number,c:T.Color,opacity:number){
    positions.push(x,y,0)
    colors.push(c.r,c.g,c.b,opacity)
    return positions.length/3-1
  }
  // Feathered arcs with an opaque filament and a tapered tail.
  function arc(r:number,aspect:number,tilt:number,start:number,length:number,width:number,glint:boolean){
    const count=Math.ceil(64*length/TAU)
    for(let i=0;i<=count;i++){
      const w=i/count,a=start+w*length
      const intensity=glint?Math.sqrt(w):1
      for (const k of [-1,-.09,.09,1]){
        const d=r+k*width*intensity,x=d*Math.cos(a),y=d*Math.sin(a)*aspect
        const j=vertex(x*Math.cos(tilt)-y*Math.sin(tilt),x*Math.sin(tilt)+y*Math.cos(tilt),
          Math.abs(k)===1?tone:glint?light:tone,Math.abs(k)===1?0:(glint?.96:.59)*intensity)
        if(i && k!==-1)indices.push(j-5,j-4,j,j,j-1,j-5)
      }
    }
  }
  function star(angle:number,r:number,w:number) {
    const x=r*Math.cos(angle),y=r*Math.sin(angle)
    const center=vertex(x,y,light,1)
    for(let i=0;i<8;i++){
      const a=angle+i*TAU/8,k=i%2?.26:i%4?.69:1.25
      vertex(x+w*k*Math.cos(a),y+w*k*Math.sin(a),tone,i%2?.96:.46)
      indices.push(center,center+i+1,center+1+(i+1)%8)
    }
  }
  arc(.26,1,0,0,TAU,.254,false)
  if(tier===2){
    for (const sign of [-1,1]) arc(.61,.55,sign*.71,0,TAU,.052,true)
  }else{
    const radius=tier===1?.36:.51
    for(let i=0;i<3;i++)arc(radius,1,0,i*TAU/3,TAU*.292,.069,true)
    if(tier===3)arc(.408,1,0,0,TAU,.038,false)
  }
  const rays=tier===3?24:3*tier
  for (let i=0;i<rays;i++){
    const main=i%(tier===3?4:3)===0
    const r=tier===3?(main?.61:.566):tier===2?.54:.41
    star(i*TAU/rays-.17,r,main?(tier===3?.117:.08):.036)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.setIndex(indices)
  const mat=flat(0xffffff,{vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,toneMapped:false,fog:false})
  mat.forceSinglePass=true
  const ring=mesh(mount,geo,mat,0,h,-.125)
  ring.name='aura'
  ring.scale.setScalar(display?1:.72)
  ring.renderOrder=1
  mount.userData.aura=ring
}

export function moveAura(tool:T.Group,t:number) {
  const ring=tool.userData.aura as T.Mesh|undefined
  if(ring)ring.rotation.z=t*.39
}
