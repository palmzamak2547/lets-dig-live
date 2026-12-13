import type { DigGame } from '../core/game.ts'
import { T, V, PI, group, flat, mesh, glow, ring, sat, smooth } from './kit.ts'

/** Twin ribbons start on Echo's real, animated glass membranes. The wave
 * meets each answer at exactly the same time as the gameplay clock. */
export function makeSonar(root:T.Group) {
  const beacon=group(root)
  const additive={transparent:true, depthWrite:false, blending:T.AdditiveBlending}
  const rings=[.009,.005,.024].map((width,i)=>{
    const m=mesh(beacon,ring(1,width,88),flat([0xc7fffa,0x97f0fd,0x5effef][i],additive))
    return m
  })
  const gleam=glow(beacon,0x9dfff1,3,0,0,0,.8,true)
  const N=36
  const flights=[-1,1].map(s=>{
    const hue=s<0?0xc3a4ff:0x6dffe1
    const hoop=mesh(root,ring(1,.026,52),flat(hue,additive))
    const flash=glow(root,hue,1.9,0,0,0,1,true)
    const tip=glow(root,hue,.86,0,0,0,1,true)
    const core=mesh(root,new T.OctahedronGeometry(.085),flat(0xe5fffc))
    const shape=new T.BufferGeometry()
    const data=new T.BufferAttribute(new Float32Array((N+1)*6),3).setUsage(T.DynamicDrawUsage)
    const index=[]
    for(let j=0;j<N*2;j+=2)index.push(j,j+1,j+2,j+1,j+3,j+2)
    shape.setIndex(index)
    shape.setAttribute('position',data)
    const lane=mesh(root,shape,flat(hue,{...additive,side:T.DoubleSide}))
    lane.frustumCulled=false
    const out=V(),previous=V(),origin=V()
    return (head:T.Object3D,age:number,travel:number,px:number,py:number,energy:number,still:boolean)=>{
      const p=age/travel
      const alive=age>=0 && p<1.49
      hoop.visible=flash.visible=alive && py<9
      lane.visible=alive && !still
      tip.visible=core.visible=alive && p<=1.02
      if(!alive)return
      if(py<9)head.getWorldPosition(origin)
      else origin.set(0,1,.6)
      const launch=smooth(-.01,.57,p)
      hoop.position.copy(origin)
      hoop.position.z+=.064
      hoop.rotation.y=.43*s
      hoop.scale.setScalar(.295+launch*.56)
      hoop.material.opacity=1-smooth(.14,.96,p)
      flash.position.copy(hoop.position)
      flash.material.opacity=(.67+energy*.62)*(1-smooth(.25,.87,p))
      // At depth the pulse dives through the open shaft. The last two
      // turns of this helix remain visible even when the stall is far above.
      const coil=py>3
      for(let j=0;j<=N;j++){
        const f=j/N,u=sat(p-.48*(1-f))
        const arc=Math.sin(u*PI)
        const twist=arc*(coil?Math.sin(PI*u*3.67):1)
        out.set(
          origin.x+(px-origin.x)*u+twist*(coil?s*.597:-.116),
          origin.y+(-py-origin.y)*u+arc*(coil?1:.52-s*.37),
          origin.z+(.57-origin.z)*u+arc*(.27+s*.116),
        )
        const dx=out.x-previous.x,dy=out.y-previous.y
        const dir=.037*f*(.52+energy*.25+arc*.74)/Math.max(.001,Math.hypot(dx,dy))
        data.setXYZ(j*2,out.x-dy*dir,out.y+dx*dir,out.z)
        data.setXYZ(j*2+1,out.x+dy*dir,out.y-dx*dir,out.z)
        previous.copy(out)
      }
      tip.position.copy(out)
      core.position.copy(out)
      core.rotation.set(0,age*7,age*11)
      lane.material.opacity=.98*(1-smooth(.87,1.48,p))
      data.needsUpdate=true
    }
  })
  return (game:DigGame,heads:T.Object3D[],energy:number,still:boolean)=>{
    const {x,y}=game.pingOrigin
    const elapsed=game.time-game.lastPing, link=game.carrierTime
    for(let i=0;i<2;i++)flights[i](heads[i],elapsed,link,x,y,energy,still)
    const radius=(elapsed-link)/game.waveStep
    beacon.visible=elapsed>=link && radius<game.range+1.4
    if(!beacon.visible)return
    beacon.position.set(x,-y,.461)
    const fade=1-smooth(game.range*.57,game.range+1.4,radius)
    gleam.material.opacity=(1-smooth(0,.245,elapsed-link))*(.56+energy)
    for(let i=0;i<3;i++){
      const m=rings[i]
      m.scale.setScalar(Math.max(.002,radius-[0,.242,.046][i]))
      m.material.opacity=fade*[.96,.53,.149][i]/(1+.08*radius)
    }
  }
}
