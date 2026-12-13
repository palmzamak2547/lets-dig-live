import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { hash } from '../core/dna.ts'

export { T }
export type Hue = T.ColorRepresentation
export const PI = Math.PI
export const TAU = PI * 2
export const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
export const C = (color:Hue) => new T.Color(color)
export const sat = (n:number) => Math.min(1,Math.max(0,n))
export const smooth = (a:number,b:number,n:number) => { const v=sat((n-a)/(b-a)); return v*v*(3-2*v) }
export const damp = (a:number,b:number,rate:number,dt:number) => a+(b-a)*(1-Math.exp(-rate*dt))
export const rng = (seed:number) => () => (seed = hash(seed + 1009)) / 4294967296
export const metal = (color: Hue, sheen=.45, roughness=.4) => new T.MeshStandardMaterial({color,metalness:sheen,roughness})
export const lit = (color: Hue) => new T.MeshLambertMaterial({color})
export const flat = (color: Hue, props:T.MeshBasicMaterialParameters={}) => new T.MeshBasicMaterial({color,...props})
export function group(parent: T.Object3D, x=0, y=0, z=0) {
  const g = new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}
export function mesh<G extends T.BufferGeometry,M extends T.Material>(parent:T.Object3D,geo:G,mat:M,x=0,y=0,z=0) {
  const obj = new T.Mesh(geo,mat)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export const sphere = (x=1,y=1,z=1,res=20) => new T.SphereGeometry(1,res,Math.max(6,Math.ceil(res*.65))).scale(x,y,z)
export const box = (x:number,y:number,z:number,b=.045) => b ? new RoundedBoxGeometry(x,y,z,1,b) : new T.BoxGeometry(x,y,z)
export const cyl = (rt:number,rb:number,h:number,n=16) => new T.CylinderGeometry(rt,rb,h,n)
export const ring = (r:number,w:number,n=40) => new T.TorusGeometry(r,w,6,n)
export const polygon = (points: number[][],depth:number,bevel=0) => {
  const shape = new T.Shape(points.map(([x,y]) => new T.Vector2(x,y)))
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel}).translate(0,0,-depth*.5)
}
export function pipe(p: number[][], r: number, segments = 20, radial = 6) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(p.map(([x,y,z])=>V(x,y,z))),segments,r,radial,false)
}
export function beam(a:number[], b:number[], r:number, width = r, steps=7) {
  const p=V(...a), q=V(...b)
  const d=q.clone().sub(p)
  const g=cyl(width,r,d.length(),steps)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()))
  return g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2)
}
export function disposeObject(g:T.Object3D) {
  g.traverse(o=>{
    if (o instanceof T.Mesh || o instanceof T.Points) {
      o.geometry.dispose()
      for (const mat of [o.material].flat()) mat.dispose()
    }
  })
  g.removeFromParent()
}
let softMap:T.CanvasTexture, shadeMap:T.CanvasTexture, starMap:T.CanvasTexture
export function gradientTexture(type:'glow'|'shade'|'star'='glow') {
  if(type==='glow' && softMap)return softMap
  if(type==='shade' && shadeMap)return shadeMap
  if(type==='star' && starMap)return starMap
  const el=document.createElement('canvas')
  el.width=el.height=128
  const c=el.getContext('2d')!,g=c.createRadialGradient(64,64,0,64,64,64)
  const alphas=type==='shade'?[.93,.89,.76,.59,.36,.19,.07,.02,0]:[1,.69,.41,.245,.128,.064,.027,.009,0]
  alphas.forEach((a,i)=>g.addColorStop(i/8,'rgba(255,255,255,'+a+')'))
  c.fillStyle=g
  c.fillRect(0,0,128,128)
  if (type==='star') {
    c.fillStyle='white'
    c.beginPath()
    c.moveTo(64,0);c.quadraticCurveTo(66,62,128,64);c.quadraticCurveTo(66,66,64,128)
    c.quadraticCurveTo(62,66,0,64);c.quadraticCurveTo(62,62,64,0);c.fill()
  }
  const t = new T.CanvasTexture(el)
  if (type==='glow') softMap=t
  if (type==='shade') shadeMap=t
  if (type==='star') starMap=t
  return t
}
export function glow(parent:T.Object3D,hue:Hue,r:number,x=0,y=0,z=0,strength=.65,star=false) {
  const o=new T.Sprite(new T.SpriteMaterial({
    color:hue,map:gradientTexture(star?'star':'glow'),blending:T.AdditiveBlending,
    opacity:strength,depthWrite:false,transparent:true,fog:false,toneMapped:false,
  }))
  o.scale.set(r,r,1)
  o.position.set(x,y,z)
  o.renderOrder=2
  parent.add(o)
  return o
}
export function shadow(parent:T.Object3D,x:number,y:number,z:number,w:number,d:number,alpha=.7) {
  const o=mesh(parent,new T.PlaneGeometry(w,d),flat(0x02040d,{transparent:true,map:gradientTexture('shade'),opacity:alpha,depthWrite:false}),x,y,z)
  o.rotation.x=-PI/2
  return o
}
const axes = new T.Matrix4()
const normalMat = new T.Matrix3()
const euler = new T.Euler()
const vec = V(), norm = V(), tint = C(0xffffff)
const unitBox = new T.BoxGeometry()
const columnCache = new Map<number,T.CylinderGeometry>()
/** Batch static diegetic props into one set of vertices instead of one draw per rivet. */
export class Batch {
  positions:number[]=[]
  normals:number[]=[]
  colors:number[]=[]
  indices:number[]=[]
  add(geo:T.BufferGeometry, hue:Hue, x=0,y=0,z=0, rx=0,ry=0,rz=0, sx=1,sy=1,sz=1) {
    const pos=geo.getAttribute('position'), normals=geo.getAttribute('normal'), color=geo.getAttribute('color')
    const index=geo.getIndex(),start=this.positions.length/3
    axes.makeRotationFromEuler(euler.set(rx,ry,rz)).scale(vec.set(sx,sy,sz)).setPosition(x,y,z)
    normalMat.getNormalMatrix(axes)
    tint.set(hue)
    for (let i=0;i<pos.count;i++) {
      vec.fromBufferAttribute(pos,i).applyMatrix4(axes)
      this.positions.push(vec.x,vec.y,vec.z)
      norm.fromBufferAttribute(normals,i).applyNormalMatrix(normalMat)
      this.normals.push(norm.x,norm.y,norm.z)
      if (color) this.colors.push(tint.r*color.getX(i),tint.g*color.getY(i),tint.b*color.getZ(i))
      else this.colors.push(tint.r,tint.g,tint.b)
    }
    if (index) for(let i=0;i<index.count;i++)this.indices.push(start+index.getX(i))
    else for(let i=0;i<pos.count;i++)this.indices.push(start+i)
    return this
  }
  box(h:Hue,x:number,y:number,z:number,w:number,t:number,d:number,rz=0,ry=0,rx=0) {
    return this.add(unitBox,h,x,y,z,rx,ry,rz,w,t,d)
  }
  cyl(h:Hue,x:number,y:number,z:number,r:number,t:number,n=12,rx=0,rz=0) {
    if (!columnCache.has(n)) columnCache.set(n,cyl(1,1,1,n))
    return this.add(columnCache.get(n)!,h,x,y,z,rx,0,rz,r,t,r)
  }
  ring(h:Hue,x:number,y:number,z:number,r:number,w:number,rx=0,ry=0,rz=0,n=36) {
    return this.add(ring(r,w,n),h,x,y,z,rx,ry,rz)
  }
  beam(h:Hue,a:number[],b:number[],r:number,r2=r,n=7) {
    return this.add(beam(a,b,r,r2,n),h)
  }
  geom() {
    const out=new T.BufferGeometry()
    out.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    out.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    out.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    out.setIndex(this.indices)
    return out
  }
  bake(parent:T.Object3D, mode:'lit'|'metal'|'unlit'|'dull'='lit') {
    const m=mode==='unlit'? flat(0xffffff) : mode==='metal'? metal(0xffffff,.4,.34) : mode==='dull'? metal(0xffffff,.12,.6) : lit(0xffffff)
    m.vertexColors=true
    const o=mesh(parent,this.geom(),m)
    o.geometry.computeBoundingSphere()
    this.positions.length=this.normals.length=this.colors.length=this.indices.length=0
    return o
  }
}

export function atmosphere(parent:T.Object3D, hue:Hue, top:T.Vector3, bottom:T.Vector3, radius:number, opacity=.13) {
  const h=top.distanceTo(bottom)
  const geo = new T.PlaneGeometry(radius*2,h)
  const mat=new T.ShaderMaterial({
    uniforms:{ tint:{value:C(hue)}, strength:{value:opacity} },
    vertexShader:`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 tint; uniform float strength; varying vec2 vUv;
    void main(){float y=vUv.y; float x=abs(vUv.x-.5)*2.;float a=(1.-smoothstep(.04,1.,x/(1.-y*.70)))*sin(3.14159265*pow(y,1.52));
    gl_FragColor=vec4(tint,a*strength);
    #include <colorspace_fragment>
    }`,
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  })
  mat.forceSinglePass=true
  const o=mesh(parent,geo,mat)
  o.position.lerpVectors(top,bottom,.5)
  o.quaternion.setFromUnitVectors(V(0,1,0),top.clone().sub(bottom).normalize())
  return o
}
