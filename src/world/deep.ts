import { BRASS_END, CHIME_END, stratumAt } from '../core/mine.ts'
import { ORES } from '../core/dna.ts'
import { Batch,C,PI,T,TAU,cyl,flat,glow,group,mesh,pipe,ring,rng,sat,smooth } from './kit.ts'
import { bell, chain, gear, sky } from './foundry.ts'

/** A twelve-row foundry bay. Reuse geometry and materials through the whole
 * dig. Only the two bays around the player are submitted for each frame. */
function mill(parent:T.Group){
  const rand=rng(717)
  const frame=new T.Group(),steel=new Batch(),trim=new Batch()
  const wheels:T.Object3D[]=[]
  for(const s of [-1,1]){
    for(let k=0;k<6;k++){
      const x=(6.55+rand()*6)*s,r=.157+rand()*.6,y=rand()*4-3,z=-5-rand()*7
      steel.cyl(k%2?0x683836:0x412835,x,-6,z,r,12.1,9)
      for(let j=0;j<3;j++){
        steel.cyl(0xaf6946,x,y-j*4,z,r+.069,.299,10)
        trim.cyl(0xff713a,x,y-.13-j*4,z,r+.070,.059,10)
      }
    }
    // Pipes are behind the cut plane. The wheel teeth run in front of it.
    steel.cyl(0x612f2d,5.91*s,-6,-.964,.449,12.1,10)
    for(let j=0;j<4;j++){
      const y=-.771-j*3
      steel.cyl(0x9c5443,5.91*s,y,-.958,.517,.43,12)
      trim.cyl(0xffb663,5.91*s,y+.109,-.958,.522,.061,12)
      steel.box(0x4a2b31,6.33*s,y+.35,-.02,1.756,.21,.75)
    }
    steel.add(pipe([[s*7.11,-1.02,-1.71],[s*7.11,-3.51,-1.71],[s*6.13,-4.65,-1.56],[s*6.13,-5.88,-1.54]],.368,19),0x8c4732)
    steel.cyl(0x37212b,s*6.127,-5.83,-1.526,.452,.322,12)
    trim.cyl(0xff7630,s*6.127,-5.93,-1.526,.456,.061,12)
    const x=s*8.46
    chain(steel,x,-5.242,-3.35,5.71,.321)
    bell(steel,trim,x,-8.2,-3.35,1.744,0x943e28,0xd57a39,0xffb444)
    const wheel=group(frame,s*7.48,s===1?-2.73:-9.14,.449)
    const parts=new Batch()
    gear(parts,0,0,0,1.759,0x7b4033,24)
    parts.ring(0xdf8244,0,0,.136,1.32,.029)
    parts.bake(wheel,'metal')
    const indicator=new Batch()
    for(let i=0;i<6;i++){
      const a=i*PI/3
      indicator.box(0xffac61,1.232*Math.cos(a),1.232*Math.sin(a),.158,.081,.266,.078,a)
    }
    indicator.bake(wheel,'unlit')
    wheel.name='wheel'
    glow(frame,0xff7621,1.94,s*6.13,-6.377,-1.27,.91)
  }
  for(let i=-4;i<=4;i++){
    const x=i*3.274,z=-13.39-(i%2)*1.818
    steel.cyl(0x271d2a,x,-6,z,.612+rand()*.73,12.076,9)
    for(let h=0;h<4;h++){
      trim.box(h%2?0xaa4129:0xed6e39,x,-1.38-3*h,z+1.19,.261,.88,.227)
    }
    steel.box(0x6b4337,x,-8.46,-6.431,.29,4.397,.42,-.693)
  }
  steel.box(0x322233,0,-7.1,-6.316,28,.49,.638)
  trim.box(0xfba13b,0,-6.899,-5.921,28,.064,.097)
  steel.bake(frame)
  trim.bake(frame,'unlit')
  const hot=new T.ShaderMaterial({
    uniforms:{time:{value:0}},vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time;
    void main(){
      float t=v.y*26.+time*11.;
      float j=v.x*32.+sin(t*.21);
      float d=.23*sin(2.6*j+sin(t*.35))+.05*cos(j*3.+t);
      float h=pow(max(.001,sin(v.x*3.14159)),.48);
      float heat=clamp(h*(.49+d)+.19*sin(j*.685+sin(t)),0.,1.);
      vec3 c=mix(vec3(.23,.011,.002),vec3(.96,.215,.014),heat);
      c+=vec3(.24,.345,.048)*smoothstep(.63,.77,heat);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  })
  const waterfall=new T.PlaneGeometry(.722,5.91)
  for(const s of [-1,1]){
    mesh(frame,waterfall,hot,6.13*s,-8.955,-1.754)
    mesh(frame,waterfall,hot,7.14*s,-2.97,-1.76)
    const cataract=mesh(frame,waterfall,hot,3.32*s,-6,-9.27)
    cataract.scale.set(1.85,2.054,1)
  }
  const bays=Array.from({length:7},(_,i)=>{
    const bay=i?frame.clone():frame
    bay.position.y=-CHIME_END-i*12
    parent.add(bay)
    bay.traverse(obj=>{if(obj.name==='wheel')wheels.push(obj)})
    return bay
  })
  return (t:number,camY:number)=>{
    hot.uniforms.time.value=t
    for(const bay of bays)bay.visible=Math.abs(camY-bay.position.y+6)<15
    for(let i=0;i<wheels.length;i++)wheels[i].rotation.z=t*(i%2?-.31:.29)
  }
}

function wedges(parent:T.Group){
  const rand=rng(4391)
  const frame=group(parent)
  const b=new Batch(),ridges=new Batch()
  const pyramid=cyl(.007,.746,1.18,4)
  for(const s of [-1,1]){
    for(let j=0;j<13;j++)for(let k=0;k<5;k++){
      const x=(6.662+k*.827)*s,y=-j*.944,z=.332-k*1.069
      const len=.72+rand()*.457
      b.add(pyramid,j%2===0?0x111326:0x0b0f1c,x,y,z,PI*.24,.777,s*1.157,1.161,len,1.136)
      if((j+k)%3===0)ridges.add(new T.OctahedronGeometry(1),0x374167,x-s*.536,y+.221,z+.316,0,0,-s*.753,.017,.413,.012)
    }
    b.box(0x060610,s*7.44,-6,-4.82,2.94,12.39,5.79)
    for(let j=0;j<8;j++)for(let k=0;k<5;k++){
      const z=-6-k*1.01,x=s*(.729+k*1.425)
      b.add(pyramid,0x0c1021,x,-j*1.526,z,PI*.49,.787,0,1.633,1.77,1.653)
    }
  }
  b.bake(frame,'unlit')
  ridges.bake(frame,'unlit')
  const bays=Array.from({length:8},(_,i)=>{
    const bay=i?frame.clone():frame
    bay.position.y=-BRASS_END-i*12
    if(i)parent.add(bay)
    return bay
  })
  return (camY:number)=>{
    for(const bay of bays)bay.visible=Math.abs(camY-bay.position.y+6)<15
  }
}

export function lower(parent:T.Group) {
  const brass=group(parent),hush=group(parent)
  const horizon=sky(brass,41,0x3d2034,0x612623,0x983c16)
  const tick=mill(brass),mute=wedges(hush)
  const voidSky=sky(hush,39,0x02030a,0x000001,0x030613)
  const shade=glow(hush,0x7891ff,5.39,0,0,-4.2,.129)
  return (t:number,y:number,x:number,pulse:number,openTo:number)=>{
    const zone=Math.min(stratumAt(-y),openTo)
    brass.visible=openTo>0 && y< -CHIME_END+7 && y> -BRASS_END-5
    hush.visible=openTo>1 && y< -BRASS_END+6
    if(brass.visible){
      horizon.visible=zone===1
      horizon.position.y=y
      tick(t,y)
    }
    if(hush.visible){
      mute(y)
      voidSky.visible=zone===2
      voidSky.position.y=y
      shade.position.set(x,y,-4.2)
      shade.material.opacity=.07+.035*pulse
    }
  }
}

/** The last landmark is a bell seen straight up its mouth. On the final chord
 * every ore lights one of its ribs, and colour returns from the centre out. */
export function stillBell(){
  const root=new T.Group(),rand=rng(840)
  const dome=group(root,0,1.251,-7.11),mouth=group(dome)
  const skyLight=sky(root,41,0x050613,0x000000,0x121938)
  const body=new Batch(),rays=new Batch()
  const facet=cyl(.003,.653,1.746,4)
  for(let i=0;i<60;i++){
    const a=TAU*i/60,x=Math.sin(a),y=Math.cos(a)
    const r=i%5===0?5.672:5.182
    body.add(facet,i%5?0x171935:0x323251,r*x,r*y,.24,.614,.762,PI-a,.92,1.464+rand()*.81,.96)
    rays.add(new T.OctahedronGeometry(1),i%5?0x6f7ca1:0xc4d1ff,4.556*x,4.556*y,.284,0,0,-a,.042,i%5?.167:.423,.059)
  }
  for(let j=0;j<6;j++)body.ring(0x0f1324,0,0,-j*.471,4.37-.377*j,.175-.019*j,0,0,0,72)
  body.bake(mouth,'unlit')
  rays.bake(mouth,'unlit')
  const holes=new Batch(),glints=new Batch()
  for(const sign of [-1,1])for(let j=0;j<14;j++)for(let k=0;k<5;k++){
    const x=sign*(6.47+k*.83),y=j*.931-4.92,z=-1.34-k*1.41
    holes.add(facet,0x111328,x,y,z,.71,.714,sign*1.217,1.42,1.14+rand()*.85,1.445)
    if(rand()>.631)glints.beam(0x545e97,[x,y+.211,z+.11],[x-sign*.733,y+.378,z+.33],.016,.009)
  }
  holes.bake(root,'unlit');glints.bake(root,'unlit')
  const iris=mesh(dome,new T.CircleGeometry(4.183,72),flat(0x000001,{fog:false}),0,0,-.26)
  const voice=glow(dome,0x778aff,12.731,0,0,.383,.266)
  const glint=glow(dome,0xcedaff,1.336,0,0,1.01,.87,true)
  const halo=mesh(dome,ring(4.22,.046,84),flat(0xb2bdff))
  const weights=ORES.map((o,i)=>{
    const spoke=group(dome)
    spoke.rotation.z=i/12*TAU
    const bar=new Batch()
    for(let k=0;k<11;k++){
      const len=.56+Math.sin(i*3.42+k*.236)**2*1.53
      bar.add(new T.OctahedronGeometry(1),o.hue,.103*(k-5),3.234,.111,0,0,0,.068,len,.071)
    }
    bar.bake(spoke,'unlit')
    glow(spoke,o.hue,3.47,0,3.24,.522,.826)
    return spoke
  })
  const ledge=new Batch()
  ledge.add(cyl(1.191,.077,3.19,6),0x272441,0,-3.085,-.12)
  ledge.cyl(0x938aba,0,-1.54,-.12,1.184,.129,6)
  ledge.bake(root)
  const dust=new Batch()
  for(let k=0;k<272;k++)dust.add(new T.OctahedronGeometry(.014+rand()*.019),0xa9bbe7,rand()*19-9.5,rand()*14-6.6,-rand()*8-1.34)
  const stars=dust.bake(root,'unlit')
  const beam=glow(root,0xffd799,9.814,0,1.5,-4.7,.89)
  const white=glow(root,0xfff9df,1.914,0,1.5,-4.3,.94,true)
  const dawn=C(0xff9c54),midnight=C(0x0b1334),black=C(0x000001)
  return {root,update(t:number,pulse:number,final:boolean,age:number,still:boolean) {
    const p=final?smooth(.93,4.37,age):0
    const open=final?smooth(1.75,5.21,age):0
    for(let i=0;i<weights.length;i++){
      const s=still?p:sat(12*p-i)
      weights[i].visible=s>.001
      weights[i].scale.setScalar(s*(.894+.078*pulse))
    }
    mouth.rotation.z=still?0:t*.042
    stars.rotation.z=still?0:t*.0144
    skyLight.material.uniforms.shine.value.copy(midnight).lerp(dawn,open)
    iris.material.color.copy(black).lerp(dawn,open*.68)
    iris.scale.setScalar(1-open*.78)
    voice.material.opacity=.12+pulse*.129+open*.4
    halo.material.color.set(0x879eff).lerp(dawn,open)
    glint.material.opacity=final?.724:.354+.411*pulse
    glint.scale.setScalar(.731+.25*pulse+open*2.62)
    beam.material.opacity=.94*open
    white.material.opacity=1.5*open
    beam.scale.setScalar(5.56+5.23*open)
  }}
}
