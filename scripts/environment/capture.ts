import * as T from 'three'
import { DigGame } from '../../src/core/game.ts'
import { fresh } from '../../src/core/profile.ts'
import { foundry } from '../../src/world/foundry.ts'
import { cavern,brassDeeps,SHOP_X } from '../../src/world/cavern.ts'
import { stillBell } from '../../src/world/deep.ts'
import { surfaceReady } from '../../src/world/stone.ts'
import { height,levels,range,size,tile,width,type Place } from '../../src/world/environment/layout.ts'
const sourceSize=256

function stage(place:Place){
  const scene=new T.Scene()
  const position=new T.Vector3()
  const fog=(color:number,density:number)=>{
    scene.background=new T.Color(color)
    scene.fog=new T.FogExp2(color,density)
  }
  const day=(sky:number,earth:number,fill:number,color:number,power:number,rim:number)=>{
    const sun=new T.DirectionalLight(color,power),edge=new T.DirectionalLight(rim,2.23)
    sun.position.set(5,9,6)
    edge.position.set(-5,4,-5)
    scene.add(new T.HemisphereLight(sky,earth,fill),sun,edge)
  }
  // Give the point lights a visible filament in the reflection.
  const lamp=(color:number,power:number,x:number,y:number,z:number,r:number)=>{
    const light=new T.PointLight(color,power,14,1.78)
    light.position.set(x,y,z)
    scene.add(light)
    const filament=new T.Mesh(new T.SphereGeometry(r,16,12),
      new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(3.94)}))
    filament.scale.y=2.42
    filament.position.copy(light.position)
    scene.add(filament)
  }
  if(place==='foundry'){
    const room=foundry()
    scene.add(room.root)
    room.update(1.2,.42,0,.52,true,false)
    position.set(-.56,2.48,.875)
    fog(0x231d2b,.054)
    day(0xd5ecff,0xb3695f,1.03,0xffebe0,1.59,0x70dbff)
    lamp(0xff791b,26,0,2.78,-1.604,.319)
    lamp(0x63c8ff,13.84,-3.283,4.317,1.446,.249)
  }else if(place==='brass'){
    const room=brassDeeps()
    scene.add(room.root)
    room.update(2.28)
    position.set(-.32,-.217,.875)
    fog(0x4a1f22,.046)
    day(0xffddac,0xff5425,.867,0xffdbb7,1.73,0xff7036)
    lamp(0xff762b,7.23,-.87,-2.3,2.62,.339)
    lamp(0xffdec1,4.57,1.23,1.5,2.113,.217)
  }else if(place==='hush'){
    const room=stillBell()
    scene.add(room.root)
    room.update(1.73,.31,false,0,false)
    position.set(0,-.127,.875)
    fog(0x020314,.017)
    day(0xbbeaff,0x676aa7,.26,0xbad8ff,.42,0x819eff)
    lamp(0x8495ff,1.51,-.814,-1.32,1.122,.114)
    lamp(0xc1d4fa,6.14,.59,1.613,.495,.165)
  }else{
    const room=cavern(),game=new DigGame(fresh(43),true)
    const shop=place==='stall'
    game.jump(shop?6:2)
    scene.add(room.root)
    room.update(game,1.45,0,.263,[],0,false,false)
    position.set(shop?SHOP_X:0,shop?.78:.41,shop?.854:.733)
    fog(0x092539,.052)
    day(0xbbeaff,0x676aa7,shop?1.027:.764,0xbad8ff,1.31,0x8aecff)
    if(shop)lamp(0xffad43,4.8,SHOP_X,1.1,2.21,.124)
    else lamp(0x6ef4ff,4.57,-.81,1.5,2.113,.153)
    lamp(0xffab51,shop?1.97:6.34,SHOP_X+1,.717,1.542,.096)
  }
  // Camera-facing stages are open on the audience side. Continue the bay
  // behind the camera with an offset copy of the real set, minus its lights.
  // A front-facing visor can now reflect a rail, a window or a hanging chain.
  const rear=scene.children[0].clone()
  rear.rotation.y=Math.PI+.115
  rear.position.set(place==='stall'?-2.8:1.91,0,place==='foundry'?7.18:5.71)
  scene.add(rear)
  return {scene,position}
}

function atlas(renderer:T.WebGLRenderer,pmrem:T.WebGLCubeRenderTarget){
  const gl=renderer.getContext()
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')!
  const pixels=ctx.createImageData(width,height)
  const step=sourceSize/size
  const floats=new Float32Array(sourceSize**2*4)
  if(pmrem.texture.mipmaps.length!==levels||!Number.isInteger(step))throw Error('PMREM layout changed')
  for(let lod=0;lod<levels;lod++){
    for(let face=0;face<6;face++){
      const {x,y,n}=tile(face,lod),side=n*step
      // Three flips world X for image cubes but leaves render targets intact.
      renderer.setRenderTarget(pmrem,face<2?1-face:face,lod)
      gl.readPixels(0,0,side,side,gl.RGBA,gl.FLOAT,floats)
      if(gl.getError()!==gl.NO_ERROR)throw Error('Cannot read a float PMREM face')
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const a=(side*j+n-1-i)*step*4
        const offset=((y+j)*width+x+i)*4
        for(let c=0;c<3;c++){
          let sum=0
          for(let dy=0;dy<step;dy++)for(let dx=0;dx<step;dx++)sum+=floats[a+c+(dy*side+dx)*4]
          const v=sum/(range*step*step)
          if(!Number.isFinite(v))throw Error('Non-finite radiance')
          pixels.data[offset+c]=255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055)
        }
        pixels.data[offset+3]=255
      }
    }
  }
  renderer.setRenderTarget(null)
  ctx.putImageData(pixels,0,0)
  return canvas.toDataURL().split(',')[1]
}
const renderer=new T.WebGLRenderer({antialias:false})
const generator=new T.PMREMGenerator(renderer)
export async function capture(place:Place){
  const {scene,position}=stage(place)
  await surfaceReady()
  const target=generator.fromScene(scene,0,.064,110,{position,size:sourceSize})
  const result=atlas(renderer,target)
  target.dispose()
  scene.traverse(o=>{
    if(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite){
      o.geometry.dispose()
      for(const m of [o.material].flat())m.dispose()
    }
  })
  return result
}
