import type { Node, Primitive } from '@gltf-transform/core'
import type { Actor } from './rig.ts'

const ramp=(a:number,b:number,v:number)=>{
  const x=Math.min(1,Math.max(0,(v-a)/(b-a)))
  return x*x*(3-2*x)
}

/** Regularize against the actual triangle graph. Weld texture seams for the
 * weight solve only. The original vertex positions, UVs and triangles survive. */
function smooth(mesh:Primitive, points:number[][], raw:Float64Array[]) {
  const transformed=raw.map(q=>q.slice())
  const links=raw.map(()=>new Set<number>())
  const index=mesh.getIndices()!
  const known=new Map<string,number>()
  const duplicate=new Map<number,number[]>()
  function edge(i:number,j:number) {
    links[i].add(j)
    links[j].add(i)
  }
  for(let i=0;i<points.length;i++){
    const key=points[i].map(x=>Math.round(x*1e5)).join(' ')
    const base=known.get(key)
    if(base===undefined) known.set(key,i)
    else {
      edge(i,base)
      if(!duplicate.has(base)) duplicate.set(base,[base])
      duplicate.get(base)!.push(i)
    }
  }
  for(let i=0;i<index.getCount();i+=3) for(let j=0;j<3;j++) {
    edge(index.getScalar(i+j),index.getScalar(i+(j+1)%3))
  }
  for(let n=0;n<3;n++){
    for(let i=0;i<points.length;i++){
      const q=transformed[i]
      q.set(raw[i])
      const [x,y,z]=points[i]
      let amount=1
      for(const k of links[i]){
        const [u,v,w]=points[k]
        const d=Math.hypot(x-u,y-v,z-w)
        const m=d<.0001?1.24:Math.min(.42,.0059/d)
        for(let j=0;j<q.length;j++) q[j]+=m*raw[k][j]
        amount+=m
      }
      for(let j=0;j<q.length;j++) q[j]/=amount
    }
    raw.forEach((q,k)=>q.set(transformed[k]))
    for(const [index,stitched] of duplicate) {
      const out=transformed[index].fill(0)
      for(const i of stitched) for(let j=0;j<out.length;j++) out[j]+=raw[i][j]/stitched.length
      for(const i of stitched) raw[i].set(out)
    }
  }
}

export function correctWeights(id:Actor,mesh:Primitive,joints:Node[]){
  const pos=mesh.getAttribute('POSITION')!
  const ids=mesh.getAttribute('JOINTS_0')!,weights=mesh.getAttribute('WEIGHTS_0')!
  const numbers=joints.map(j=>Number(j.getName().slice(-3)))
  const count=pos.getCount(), robot=id==='kubit'
  const raw=Array.from({length:count},()=>new Float64Array(joints.length))
  const points=Array.from({length:count},(_,i)=>pos.getElement(i,[]))
  const foot=(x:number)=>robot?(x>0?4:7):(x>0?9:5)
  for(let i=0;i<count;i++){
    const [x,y,z]=points[i]
    const a=Math.abs(x),q=raw[i]
    const ankle=foot(x)
    const arm=robot?(x>0?12:16):(x>0?18:14)
    const numbersHere=ids.getElement(i,[]).map(j=>numbers[j]),ws=weights.getElement(i,[])
    for(let k=0;k<4;k++){
      let j=numbersHere[k]
      if(j>=(robot?20:22))j=arm-2
      q[j]+=ws[k]
    }
    const mix=(j:number,k:number,f:number)=>{
      q[k]+=q[j]*f
      q[j]*=1-f
    }
    const pin=(j:number,f:number)=>{
      for(let k=0;k<q.length;k++) q[k]*=1-f
      q[j]+=f
    }
    if(y<.344){
      pin(ankle+1,(1-ramp(.217,.339,y))*(robot?.68:.16))
      pin(ankle,1-ramp(.132,robot?.284:.305,y))
    }
    if(robot) {
      // Keep the monitor casing rigid and remove hip influence on the emblem.
      pin(18,ramp(1.035,1.102,y))
      if(y<1.068){
        const chest=ramp(.788,.951,y)*(1-ramp(.172,.277,a))
        const abdomen=ramp(.468,.701,y)*(1-ramp(.238,.372,a))
        pin(2,abdomen*(1-ramp(.76,.897,y)))
        pin(1,chest)
        for(const j of [6,9]) mix(j,2,ramp(.454,.716,y))
        pin(arm-2,ramp(.506,.668,a)*(1-ramp(.739,.921,y)))
      }
    } else {
      // Echo's raised arms touch the discs. Preserve the exported separation
      // between the two surfaces and sharpen the hand only on the front.
      const upper=ramp(.51,.867,y)*.33
      for(const j of [19,15,1,2]) mix(j,20,upper)
      for(const j of [7,11]) mix(j,1,ramp(.29,.579,y))
      if(y>.603){
        const influence=q[arm]+q[arm-1]+q[arm-2]
        const armWeight=Math.min(influence+q[20],.81*influence+.19*ramp(.098,.928,influence))
        if(influence>.0001){
          const gain=armWeight/influence
          for(const j of [arm,arm-1,arm-2]) q[j]*=gain
          q[20]+=influence-armWeight
        }
        pin(arm-2,ramp(.94,1.048,a)*ramp(.956,1.272,y)*(1-ramp(1.52,1.591,y))*ramp(-.03,.044,z))
      }
    }
  }
  smooth(mesh,points,raw)
  for(let i=0;i<count;i++){
    const [x,y]=points[i]
    const q=raw[i]
    if(y<=.126||robot&&y>1.107){
      q.fill(0)
      q[y>.126?18:foot(x)]=1
    }
    const best=[...numbers].sort((a,b)=>q[b]-q[a]).slice(0,4)
    const total=best.reduce((s,j)=>s+q[j],0)
    if(!(total>0)) throw Error('Invalid skin weights on '+id+' vertex '+i)
    ids.setElement(i,best.map(j=>numbers.indexOf(j)))
    weights.setElement(i,best.map(j=>q[j]/total))
  }
}
