import { T, V } from './kit.ts'

const radius=5.6, tile=1024
const lightAxis=V(5,9,6).normalize()
const right=V().crossVectors(V(0,1,0),lightAxis).normalize()
const above=V().crossVectors(lightAxis,right)
const step=2*radius/tile

/** Move the shadow camera in whole light-space texels. Walking and the long
 * ride to the surface should not crawl across a static receiver. */
export function anchor(point:T.Vector3,x:number,y:number,z:number){
  point.set(x,y,z)
  const a=point.dot(right),b=point.dot(above)
  return point.addScaledVector(right,Math.round(a/step)*step-a)
    .addScaledVector(above,Math.round(b/step)*step-b)
}

export class KeyShadow {
  private receivers:T.Mesh[]=[]
  private enabled?:boolean
  private last=-Infinity
  private aim=V()
  constructor(renderer:T.WebGLRenderer,scene:T.Scene,private key:T.DirectionalLight) {
    // Keep a single program layout through manual and automatic changes.
    // The contact-only tier skips the depth draw and the PCF lookup.
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    key.castShadow=true
    scene.add(key.target)
    const shadow=key.shadow
    const camera=shadow.camera
    camera.left=camera.bottom=-radius
    camera.right=camera.top=radius
    camera.near=.35
    camera.far=28
    camera.updateProjectionMatrix()
    shadow.mapSize.set(tile,tile)
    shadow.bias=-.00026
    shadow.normalBias=.017
    shadow.radius=2.42
    shadow.intensity=.84
    shadow.autoUpdate=false
    shadow.needsUpdate=true
  }
  prepare(scene:T.Scene,actors:T.Object3D[]) {
    for(const actor of actors)actor.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&!o.material.transparent)
        o.castShadow=true
    })
    scene.traverse(o=>{
      if(o instanceof T.Mesh&&!o.material.transparent&&
         (o.material instanceof T.MeshLambertMaterial||o.material instanceof T.MeshStandardMaterial)){
        this.receivers.push(o)
      }
    })
  }
  restore(){this.last=-Infinity}
  frame(enable:boolean,t:number,cut:boolean,active:boolean,x:number,y:number){
    const key=this.key
    const change=this.enabled!==enable
    if(change){
      for(let i=0;i<this.receivers.length;i++)this.receivers[i].receiveShadow=enable
      this.enabled=enable
    }
    if(!enable&&this.last!==-Infinity)return
    anchor(this.aim,x,y,0)
    if(!cut&&!change&&t-this.last<(active?1/86:1/32)&&this.aim.distanceToSquared(key.target.position)<.033)return
    key.position.copy(this.aim).addScaledVector(lightAxis,13)
    key.target.position.copy(this.aim)
    key.shadow.needsUpdate=true
    this.last=t
  }
}
