import { makeSonar } from './sonar.ts'
import { shoal } from './shades.ts'
import { SHADES } from '../core/shades.ts'
import { lower } from './deep.ts'
import { at, BRASS_END, CHIME_END, EMPTY, SEAL, SIDE } from '../core/mine.ts'
import type { DigGame } from '../core/game.ts'
import { Batch,C,PI,T,TAU,V,atmosphere,box,cyl,flat,glow,gradientTexture,group,mesh,metal,pipe,polygon,ring,rng,sat,shadow,smooth,sphere } from './kit.ts'
import { bell,chain,gear,sky } from './foundry.ts'
import { crystal,geology,outcrops } from './geology.ts'

export const SHOP_X=-3.18
function stall(parent:T.Group) {
  const root=group(parent,SHOP_X,-.464,-.412)
  const b=new Batch(), trim=new Batch(), l=new Batch()
  const iron=0x112935, copper=0xae6030, gold=0xffad48, mint=0x06a493
  b.add(box(3.53,.15,1.87,.028),iron,0,.022,-.23)
  trim.box(copper,0,.066,.692,3.5,.075,.072)
  b.box(0x3c3a37,0,.95,-1.045,3.3,1.972,.154)
  for(let i=-4;i<=4;i++) b.box(i%2?0x693e2d:0x875238,i*.364,.991,-.952,.337,1.866,.108)
  b.box(copper,0,1.735,-.766,3.241,.067,.527)
  b.box(0x33302e,0,1.97,-.82,3.545,.353,.388)
  for(const s of [-1,1]){
    const x=1.56*s
    b.cyl(iron,x,1.349,.407,.092,2.511,8)
    trim.cyl(copper,x,1.369,.406,.066,2.63,10)
    for(const y of [.156,.302,1.846,2.106]) trim.cyl(gold,x,y,.407,.113,.093,10)
    trim.beam(copper,[x,1.417,.407],[x-s*.5,2.04,.407],.037)
    const ix=x+s*.242
    b.cyl(iron,ix,1.877,.416,.034,.636,8)
    trim.cyl(gold,ix,1.49,.416,.144,.116,10)
    trim.cyl(gold,ix,1.063,.416,.124,.069,10)
    l.cyl(0xffe592,ix,1.268,.413,.107,.354,10)
    glow(root,0xffb940,1.442,ix,1.262,.552,.71)
    b.add(cyl(.297,.262,.529,10),0x735039,s*1.15,.361,.139)
    for (const y of [.174,.563])trim.cyl(iron,1.15*s,y,.139,.31,.064,10)
    b.add(box(.7,.533,.512,.023),0x875438,s*.989,.35,.537)
    b.box(copper,s*.989,.617,.537,.847,.061,.652)
    trim.box(gold,s*.989,.55,.806,.673,.058,.027)
    for(let i=0;i<3;i++) {
      const pos=s*(.743+i*.232)
      const h=.23+(i%2)*.145
      b.cyl(iron,pos,.649,.627,.086,.088,8)
      l.cyl([0x56f2df,0xf4c354,0xa299ff][i],pos,.683+h*.5,.628,.082,h,10)
      trim.cyl(gold,pos,.686+h,.628,.076,.06,10)
    }
    for(let i=0;i<4;i++) l.add(crystal((i+(s===1?1:0))%4),0xffffff,s*(.437+i*.239),1.882,-.726,0,.3,-.2+i*.12,.47,.47,.47)
  }
  for(let i=-5;i<=5;i++) {
    const x=i*.341,c=i%2?0xffda85:mint
    b.add(box(.343,.092,1.841,.031),c,x,2.331,-.223,.267)
    b.add(polygon([[-.17,.062],[.17,.062],[.17,-.092],[.116,-.187],[0,-.229],[-.116,-.187],[-.17,-.092]],.072,.009),c,x,2.11,.672)
    if (!(i%2)) l.box(0xffcb77,x,1.977,.727,.061,.061,.037,PI/4)
  }
  trim.box(copper,0,2.19,.698,3.898,.086,.092)
  for(const x of [-1.92,1.92]) trim.add(sphere(.108,.108,.108,10),gold,x,2.188,.695)
  // Two bars and two waves in a sunburst. Echo's trade sign can be read without letters.
  b.cyl(iron,0,2.389,.694,.482,.261,24,PI/2)
  trim.ring(gold,0,2.389,.839,.488,.037)
  l.ring(0x76eaca,0,2.389,.853,.403,.009)
  for (const x of [-1,1]) {
    l.add(box(.071,.307,.075,.029),0xfff5c3,.076*x,2.424,.874)
    for(let k=0;k<2;k++)l.add(pipe([[x*(.201+k*.064),2.307,.874],[x*(.252+k*.063),2.407,.874],[x*(.205+k*.064),2.516,.874]],.016,7,5),0x6dfadf)
  }
  l.add(pipe([[-.109,2.22,.865],[0,2.167,.871],[.109,2.22,.865]],.018,9,6),0xffedc9)
  b.bake(root)
  trim.bake(root,'metal')
  l.bake(root,'unlit')
  glow(root,0x73ffd5,1.63,0,2.384,.89,.31)
  shadow(root,0,.141,.131,1.82,1.03)
  return root
}

function chimes(parent:T.Group) {
  const b=new Batch(),cyan=new Batch(),l=new Batch(),rand=rng(66)
  for(const s of [-1,1]) {
    for(let i=0;i<13;i++) {
      const x=s*(.53+i*1.51)
      const z=-13.02-rand()*8.717
      const height=rand()*7+6, bot=-7+rand()*8.6-.65*(i%5)
      const tone=C(0x3988a2).lerp(C(0x4a3d84),rand()*.74)
      b.cyl(tone,x,bot+height/2,z,.541+rand()*.24,height,7)
      b.add(cyl(.677,.023,1.54,7),tone,x,bot-.77,z)
      for(const off of [.21,.474,4.71]) b.cyl(0x80583e,x,bot+off,z,.72,.144,10)
      l.cyl(0x64ffd3,x,bot+.364,z,.716,.072,8)
      l.cyl(0x4eabbd,x+.26*s,bot+height*.43,z+.584,.032,height*.754,5)
    }
    for(let k=0;k<8;k++) {
      const x=(5.85+rand()*3)*s, y=3+rand()*4,z=-rand()*5
      const a=.447+rand()*.48
      b.add(cyl(a,.019,rand()*4+3,6),0x143041,x,y,z,0,0,-s*.104)
      cyan.add(cyl(a*.65,.006,rand()*3.14+2,5),0x40888c,x+.41,y-.25,z-.129,0,0,-s*.133)
    }
    for(let i=0;i<19;i++) {
      const x=s*(6.6+rand()*2),y=1-i*2.23,z=-.59-rand()*1.6
      b.cyl(0x0e263c,x,y,z,rand()*.53+.61,6.56,7)
      if(i%3===0) {
        cyan.add(cyl(.24,.02,2.44,5),0x329d9a,x-s*.47,y,z,0,0,-s*.54)
        cyan.add(cyl(.19,.012,1.47,5),0x08606e,x-s*.77,y-1.34,z,0,0,-s*.356)
      }
    }
    for (let n=0;n<6;n++) {
      const z=-6.3-rand()*4, x=s*(7.5+rand()*5),y=rand()*17-25
      b.cyl(0x173246,x,y,z,.321,59,9)
      for(let k=-3;k<=6;k++) {
        b.cyl(0x826449,x,y+5*k,z,.413,.32,10)
        l.cyl(0x2aa4b5,x,y+5*k-.22,z,.359,.09,10)
      }
    }
    chain(b,s*5.348,1.62,-1.483,7,.217)
    bell(b,l,s*5.349,.781,-1.484,.488,0x815137,0xdca863,0x7ee7d4)
    // Luminous organ-light and floating stalactites behind the excavation.
    for(let k=0;k<18;k++){
      const x=s*(.51+rand()*13), y=3.729+rand()*7,z=-8.19+rand()*3
      const a=rand()*.64+.23, point=1.496+rand()*2.944
      cyan.add(cyl(a,.017,point,6),C(k%3 ? 0x348997:0x5d6fb5).multiplyScalar(rand()*.83+.4),x,y-point*.32,z,.121,rand(),rand()*.133)
      cyan.cyl(k%3?0x17455a:0x3c4777,x,y+3,z,a,6,6)
      l.cyl(k%3?0x73ffe1:0xb3baff,x-.116,y+.435,z+.483,.029,2.79,5)
    }
    atmosphere(parent,0x3fb6df,V(s*3.4,8.21,-4.83),V(s*-2.6,-6.5,-3.7),3.1,.16)
    atmosphere(parent,0x87ffe3,V(s*5.31,7.7,-6.17),V(s*1.2,-3.7,-4.42),1.35,.114)
    glow(parent,0x42e7e2,10,s*3.1,2.47,-10,.41)
  }
  // Tuned hanging pipes. A faceted tip and two illuminated collars
  // silhouette the bank against the blue light behind the little stall.
  for (const [i,x] of [-7.42,-5.62,-2.11,-.83,.39,1.61,2.94,4.09,5.93,7.48].entries()){
    const z=-4.674-1.472*(i%2), tip=1.19+.554*Math.cos(i*1.221)+.19*(i%3)
    const r=.31+.117*(i%3), neck=tip+1.44*r
    const hue=i%3===0?0x66559b:0x146e86, trim=i%3===0?0xd3a9ff:0x67f6ff
    cyan.cyl(hue,x,neck+4,z,r,8,7)
    cyan.add(cyl(r,.007,neck-tip,7),hue,x,(tip+neck)*.5,z)
    for(const d of [0,.19,2.16]) {
      b.cyl(0x85583b,x,neck+d,z,r+.046,.114,10)
      l.cyl(d>0?0xffc880:trim,x,neck+d-.059,z,r+.055,.028,10)
    }
    l.cyl(trim,x-.26*r,neck+1.13,z+.938*r,.016,1.59,4)
    l.beam(trim,[x,tip+.039,z+.011],[x-.26*r,neck,z+.938*r],.022)
    l.add(new T.OctahedronGeometry(.071),trim,x,tip,z,0,0,0,1,1.73,1)
    if (i%2===0) glow(parent,trim,1.21,x,tip,z+.09,.37,true)
  }
  for(let k=0;k<3;k++) {
    const z=-3.532-k*1.79
    b.add(pipe([[-9,6-k,z],[-4,3.7-k*.42,z],[.77,2.668-k*.43,z],[5,3.008-k*.51,z],[9,5.5-k,z]],.031,33,4),0x241d29)
    for (let i=0;i<14;i++) {
      const x=i*.84-5.34
      const y=2.623+.035*(x-.991)**2-k*.444
      if (k===2) l.add(sphere(.051,.087,.051,6),i%2?0xffb55c:0x8dffff,x,y,z)
    }
  }
  for(let j=0;j<7;j++) {
    const z=-5-j*.13,y=.812-j*6
    b.box(0x153043,0,y,z,29,.303,1.4)
    for (let x=-12;x<=12;x+=1.83) {
      b.box(0x22465a,x,y-.79,z,.197,2.6,.251,.75)
      b.box(0x1c3547,x,y-.79,z-.1,.197,2.6,.251,-.75)
      l.box(0x288495,x,y+.16,z+.731,.792,.052,.054)
    }
  }
  b.bake(parent)
  cyan.bake(parent,'dull')
  l.bake(parent,'unlit')
}
function voidling(root:T.Group) {
  const groupRoot=group(root), body=group(groupRoot)
  const maw=mesh(body,new T.IcosahedronGeometry(.335,1),flat(0x010107))
  const edges=new Batch(), eyes=new Batch()
  for(const s of [-1,1]){
    edges.add(cyl(.011,.169,.421,5),0x05050a,s*.23,.241,0,.03,0,-s*.511)
    edges.add(cyl(.114,.01,.342,5),0x010207,s*.099,-.277,.062,.04,0,s*.337)
    eyes.add(box(.147,.061,.04,.022),0xf1ffec,s*.131,.054,.316,0,0,s*.429)
    eyes.add(new T.OctahedronGeometry(.025),0xf14d98,s*.18,-.077,.31)
  }
  edges.bake(body,'unlit')
  eyes.bake(body,'unlit')
  const jaw=mesh(body,pipe([[-.104,-.078,.334],[-.049,-.111,.338],[0,-.069,.343],[.049,-.111,.338],[.104,-.078,.334]],.013,8,5),flat(0x98408e))
  const hole=mesh(groupRoot,new T.PlaneGeometry(2.39,2.39),flat(0x010108,{map:gradientTexture('shade'),transparent:true,depthWrite:false}),0,0,-.669)
  const halo=glow(groupRoot,0xf054a5,.832,0,0,-.607,.58)
  const motes=new Batch()
  for(let i=0;i<13;i++){
    const a=i*TAU/13
    motes.add(new T.OctahedronGeometry(.061+.021*Math.sin(i)),0x090517,.53*Math.cos(a),.461*Math.sin(a),.06,.21,.37,a,.88,.68,1)
  }
  const cloud=motes.bake(body,'unlit')
  const stun=mesh(groupRoot,ring(.48,.019,27),flat(0x80f9dc),0,.29,.01)
  stun.rotation.x=1.2
  const creatures=shoal(groupRoot)
  return (g:DigGame,t:number,still:boolean)=>{
    const m=g.mob
    groupRoot.visible=!!m
    if (!m)return
    const age=g.time-m.born
    const stunned=g.time<m.stun
    groupRoot.position.set(m.x,-m.y+.127+.108*Math.sin(t*4.3),1.416)
    groupRoot.scale.setScalar(.61+.57*smooth(0,.45,age))
    const shape=SHADES[m.kind]
    creatures(m,g.time,t,stunned,still)
    hole.scale.setScalar(shape.radius/1.12)
    halo.scale.setScalar((stunned?2.44:2.07)*shape.radius)
    halo.material.color.set([0xf054a5,0xffb9fd,0xff793b,0xffb583,0x6e89ff,0x9bb4ff][m.kind])
    stun.scale.setScalar(shape.size)
    body.visible=m.kind===0 && (stunned || age>.49)
    body.rotation.z=.11*Math.sin(t*4)+Number(stunned)*.22
    body.scale.y=1+.078*Math.sin(t*6)
    cloud.rotation.z=-t*1.1
    hole.material.opacity=stunned?.6:.985
    maw.scale.y=1+.174*Math.cos(t*5)
    stun.visible=stunned
    stun.position.y=(m.kind===0?.38:.578)*shape.size+(still?0:.114*Math.sin(t*8))
    halo.material.opacity=age<.365&&!stunned?.12:stunned?.91:m.kind>=4?.842:.44
    jaw.scale.y=.76+.36*Math.cos(t*7)
  }
}

function motherlode(root:T.Group) {
  const nest=group(root,0,-CHIME_END-.938,-.523)
  const rand=rng(8591),b=new Batch(),c=new Batch()
  for(let i=0;i<41;i++) {
    const x=-5.49+i*.272
    b.add(new T.IcosahedronGeometry(.883),0x2a2948,x,-.398+rand()*.23,-.434,rand(),rand(),rand(),.86,1.672,1)
    const k=.6+rand()*.75
    c.add(crystal(i%4===0?2:3),0xffffff,x,.013+rand()*.351,.295,0,.21,rand()-.46,k,1.48*k,k)
  }
  const ledge=b.bake(nest)
  const seam=c.bake(nest,'unlit')
  const heart=group(nest,0,.56,.752)
  const jewel=mesh(heart,new T.OctahedronGeometry(1,0),metal(0xe24478,.21,.18))
  jewel.material.emissive.set(0x761339)
  jewel.scale.set(1.08,1.43,.914)
  const pivots=[0,1,2].map(i=>{
    const g=group(heart)
    const parts=new Batch()
    parts.ring(i===1?0xffcf92:0xff7d9b,0,0,0,1.135+i*.188,.014,0,0,0,44)
    for(let k=0;k<9;k++) {
      const a=k*TAU/9
      parts.add(new T.OctahedronGeometry(.058),0xffefd3,Math.cos(a)*(1.135+i*.188),Math.sin(a)*(1.135+i*.188),0,0,.11,a)
    }
    parts.bake(g,'unlit')
    return g
  })
  const inner=mesh(heart,new T.OctahedronGeometry(1,0),flat(0xffbb92,{wireframe:true}),0,0,.021)
  const engine=group(heart),chassis=new Batch()
  gear(chassis,0,0,-.53,1.579,0xc26329,20)
  for(let k=0;k<12;k++){
    const a=TAU*k/12
    chassis.box(0xffce72,1.163*Math.sin(a),1.163*Math.cos(a),-.35,.064,.363,.44,-a)
  }
  chassis.bake(engine,'metal')
  const negative=group(heart)
  const eclipse=mesh(negative,new T.IcosahedronGeometry(.955,2),flat(0x000001,{fog:false}),0,0,.15)
  const cold=new Batch()
  for(let i=0;i<30;i++){
    const a=TAU*i/30
    cold.add(cyl(.012,.173,.921,4),i%5===0?0xc6d8ff:0x514681,
      1.242*Math.sin(a),1.242*Math.cos(a),.04,.19,.726,-a+PI)
  }
  cold.ring(0xa3cdff,0,0,.428,.966,.035,0,0,0,54)
  cold.bake(negative,'unlit')
  const shards=Array.from({length:10},(_,i)=>{
    const a=(i-2.5)*.603
    const s=mesh(heart,new T.OctahedronGeometry(.428),metal(0x8a2458,.16,.21),-2.21*Math.sin(a),1.023*Math.cos(a)-.386,-.181)
    s.scale.set(.766,1.84,1.09)
    s.rotation.z=a
    return s
  })
  const aura=glow(heart,0xff4184,5.96,0,0,1.07,.687)
  const flare=glow(heart,0xffad94,1.83,0,0,1.09,.9,true)
  const light=glow(heart,0xff4275,8.2,0,0,-.24,.514)
  const fragments=new T.InstancedMesh(new T.OctahedronGeometry(1),flat(0xffffff),48)
  const debris=Array.from({length:fragments.count},(_,i)=>{
    const angle=(.5+i)*TAU/fragments.count
    fragments.setColorAt(i,C([0xff8e91,0xfe428a,0xffdf76,0x742249][i%4]))
    return {x:Math.cos(angle),y:Math.sin(angle),s:.125+rand()*.38,v:rand()*6.41+2.12,z:rand()*2.5}
  })
  nest.add(fragments)
  fragments.frustumCulled=false
  fragments.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const transform=new T.Matrix4(),rot=new T.Euler(),scale=V()
  const well=glow(nest,0xff8b1e,5.01,0,-.3,0,.97)
  return (g:DigGame,t:number,p:number,still:boolean)=>{
    nest.visible=g.y>g.seal-10 && g.get(g.x,g.seal)===SEAL
    if (!nest.visible)return
    const breaking=g.phase==='vista'
    const fall=breaking?smooth(.025,.897,g.age):0
    const shatter=breaking?1-smooth(.034,.333,g.age):1
    nest.position.y=-g.seal-.938
    const z=g.zone
    const charge=g.bossHits/g.needed
    const tint=[0xff578d,0xff822e,0x9584ff][z]
    jewel.visible=z!==2
    engine.visible=z===1
    negative.visible=z===2
    eclipse.scale.setScalar(.975+.066*p)
    engine.rotation.z=-t*.41
    negative.rotation.z=t*.21
    inner.visible=z!==2
    jewel.material.color.set(z===1?0xff8131:0xe24478)
    jewel.material.emissive.set(z===1?0xa63207:0x761339)
    aura.material.color.set(tint)
    light.material.color.set(tint)
    flare.material.color.set(z===2?0xe0faff:0xffad94)
    well.material.color.set(z===0?0xff8b1e:z===1?0x6156ac:0xffdf86)
    seam.material.color.set(z===0?0xffffff:z===1?0xff9d35:0x7e9abe)
    seam.material.color.multiplyScalar(z===2?.69:1)
    for(let k=0;k<pivots.length;k++){
      const steel=pivots[k].children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
      steel.material.color.set(z===0?0xffffff:z===1?0xffc850:0x8ad5ff)
    }
    heart.position.x=g.x*.63
    heart.scale.setScalar(shatter*(1+.108*p*charge))
    heart.visible=shatter>.001
    well.visible=fragments.visible=breaking
    ledge.position.y=seam.position.y=-fall*5.67
    if(breaking) {
      well.position.x=g.x*.6
      well.scale.set(4.88+fall*25,3.61+fall*14,1)
      well.material.opacity=.21+fall*.79
      const time=g.age*(still?.23:1)
      for(let i=0;i<debris.length;i++){
        const k=debris[i],r=.28+time*k.v
        transform.makeRotationFromEuler(rot.set(time*k.v,i+time*1.78,i*4.21+time*5.53))
        transform.scale(scale.set(k.s*.44,k.s,k.s*.57))
        transform.setPosition(g.x*.63+k.x*r,.57+k.y*r+time*(2.273-7.68*time),.86+k.z*time)
        fragments.setMatrixAt(i,transform)
      }
      fragments.instanceMatrix.needsUpdate=true
    }
    jewel.rotation.set(.073,t*.368,.036*Math.sin(t))
    inner.rotation.copy(jewel.rotation)
    inner.scale.copy(jewel.scale).multiplyScalar(1.05+.051*p)
    jewel.material.emissiveIntensity=1+p*.75+charge*2.1
    aura.material.opacity=.34+p*.24+charge*.543
    flare.material.opacity=.46+.42*p+.6*charge
    light.material.opacity=.42+.25*p
    pivots.forEach((o,i)=>o.rotation.set(.52*Math.sin(t*.54+i*2),.46*Math.cos(t*.36+i),t*(.19+.04*i)*((i%2)*2-1)))
    shards.forEach((s,i)=>{
      s.visible=i<g.needed
      const a=(i-(g.needed-1)*.5)*(3.62/g.needed)
      s.position.set(-2.21*Math.sin(a),1.023*Math.cos(a)-.386,-.181)
      s.rotation.z=a
      s.material.color.set(z===0?0x8a2458:z===1?0xb2451a:0x232642)
      s.material.emissive.set(i<g.bossHits?z===2?0xa2faff:0xffad3e:z===0?0x961953:z===1?0x922104:0x212456)
      s.material.emissiveIntensity=(i<g.bossHits?1.66:.82)+.26*p
    })
  }
}

export function cavern() {
  const root=new T.Group()
  const first=group(root)
  const blue=sky(first,56,0x185475,0x020917,0x17a7be)
  chimes(first)
  const deep=lower(root)
  const town=stall(root)
  outcrops(first)
  const rock=geology(root)
  const monster=voidling(root)
  const boss=motherlode(root)
  const entry=new Batch(),trim=new Batch()
  for(let i=-SIDE;i<=SIDE;i++) {
    if (i===0)continue
    entry.box(0x203546,i,-.476,-.837,.992,.097,1.218)
    trim.box(0xc08753,i,-.422,-.27,.956,.058,.063)
    if (i>0 || i===-SIDE) entry.cyl(0x3b3938,i,-.086,-1.421,.066,.921,9)
  }
  for(const x of [1,3,5]){
    entry.cyl(0x9a5b32,x,.443,-1.421,.154,.074,8)
    trim.cyl(0xffd06f,x,.289,-1.421,.094,.245,8)
    glow(root,0xffb84b,1.415,x,.251,-1.336,.48)
  }
  entry.box(0x3a342f,3,.109,-1.415,4.142,.087,.1)
  entry.bake(root)
  trim.bake(root,'unlit')
  const sonar=makeSonar(root)
  const well=glow(root,0x50eaea,4.34,0,0,-.68,.34)
  const starter=mesh(root,new T.OctahedronGeometry(.149),flat(0xffcb65))
  function update(game:DigGame,t:number,camY:number,pulse:number,heads:T.Object3D[],energy:number,still:boolean,portrait:boolean) {
    const shop=game.phase==='shop'
    first.visible=shop||camY>-CHIME_END-9
    const openTo=shop?0:game.get(0,CHIME_END)!==EMPTY?0:game.get(0,BRASS_END)!==EMPTY?1:2
    blue.visible=shop||camY>=-CHIME_END||openTo===0
    deep(still?0:t,shop?0:camY,game.x,pulse,openTo)
    town.visible=shop || game.y<10
    town.position.x=SHOP_X
    rock.update(game,camY,pulse,t,portrait)
    monster(game,still?0:t,still)
    boss(game,t,pulse,still)
    sonar(game,heads,energy,still)
    starter.visible=!shop && game.y===0 && game.get(0,1)!==EMPTY && game.grid[at(0,1)]>=0 && game.p.dives===0
    starter.position.set(0,-.486+.067*Math.sin(t*4),.611)
    starter.rotation.y=t*1.9
    well.position.set(game.x,-game.y,-.536)
    well.material.opacity=(.22+.14*pulse)*sat(game.air/15)
  }
  return {root,update}
}

export function brassDeeps() {
  const root=new T.Group(),rand=rng(323)
  sky(root,45,0x493147,0xdf4312,0xff8424)
  const b=new Batch(), l=new Batch(),wheels:T.Group[]=[]
  const streams:ReturnType<typeof lava>[]=[]
  for(let k=0;k<3;k++)for(let i=-4;i<=4;i++){
    const x=3.92*i+k*1.21,z=-9.74-5*k-rand()*3,y=rand()*9-5
    const h=5+y
    b.cyl(0x311e2b,x,y-7,z,1.41,h+9,9)
    b.cyl(0x674037,x,y-2.92,z,1.43,.22,9)
    for (let j=-1;j<=1;j++) l.box(0xffb13c,x+j*.528,y-4,z+1.25,.226,1.19,.21)
    b.cyl(0x3c2028,x+.852,y,z,.248,14,9)
    b.cyl(0x7f4531,x+.852,y+.412,z,.331,.389,10)
    b.cyl(0x261c26,x-.687,y+.765,z,.41,16,11)
  }
  for(const s of [-1,1]) {
    for(const [x,y,z,r] of [[4.26,.2,-2.05,1.48],[7.89,-1.9,-6.2,1.814],[2.94,2.93,-7,.934],[6.98,3.52,-4,.818]]) {
      chain(b,s*x,y+1.8*r,z,7,.28)
      bell(b,l,s*x,y,z,r,0x9d4522,0xf99637,0xffe381,true)
      glow(root,0xff5b09,4.77,s*x,y,z+.8,.419)
    }
    const wheel=group(root,5.9*s,-1.53,.684)
    const gearwork=new Batch()
    gear(gearwork,0,0,0,2.41,0x6c392b,28)
    gearwork.bake(wheel,'metal')
    wheels.push(wheel)
    for(const x of [1.59,3.1,7.52]){
      b.add(pipe([[s*(x+2),8,-3.28],[s*(x+2),5,-3.28],[s*x,4.24,-3.28],[s*x,3.46,-3.28]],.236,18),0x693121)
      b.cyl(0x39202a,s*x,3.623,-3.274,.36,.451,12)
      streams.push(lava(root,s*x,-.44,-3.28,.485,7.681,false))
      glow(root,0xff7927,3.628,s*x,1,-3.22,.79)
    }
    atmosphere(root,0xffad46,V(3.37*s,9.6,-2.57),V(-1.241*s,-4.39,-2.33),4.103,.16)
  }
  bell(b,l,0,1.28,-7.318,2.713,0xab5d33,0xe4a562,0xffca68,true)
  b.cyl(0x5c3b35,0,6.109,-7.324,.395,4,12)
  b.box(0x291d25,0,-1.668,-.7,20,.31,2.36)
  b.cyl(0x422321,0,-2.74,-.265,1.998,2.16,12)
  for(let i=-10;i<=10;i++) {
    b.cyl(0x342232,i,-1.331,-1.72,.04,.81,8)
    l.box(0xffd072,i,-1.557,.541,.37,.073,.042)
  }
  b.box(0x814323,0,-.946,-1.72,20,.087,.064)
  // The river extends towards the camera in the reveal. Keep that sheet
  // out of the open shaft once the player is travelling behind the gate.
  const river=group(root)
  streams.push(lava(river,0,-3.26,-2.79,40,41,true))
  b.bake(root)
  l.bake(root,'unlit')
  glow(root,0xff7124,14,0,.161,-4.317,.55)
  return {root, update(t:number,passing=false){
    river.visible=!passing
    wheels.forEach((o,i)=>o.rotation.z=(i?1:-1)*t*.291)
    streams.forEach(fn=>fn(t))
  }}
}
function lava(parent:T.Group,x:number,y:number,z:number,w:number,h:number,river:boolean){
  const m=new T.ShaderMaterial({
    uniforms:{time:{value:0},side:{value:river?1:0}},
    vertexShader:`varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;uniform float side;varying vec2 tex;
    void main(){vec2 uv=tex;
      float t=time;
      float density=mix(6.,119.,side);
      float j=uv.x*density+sin(t+uv.y*4.)*.55;
      float n=sin(j*2.4+sin(uv.y*33.+t*13.))*.5+.5;
      n+=.2*sin(uv.y*22.+t*9.+sin(j*7.));
      float v=mix((.7+.28*n)*sin(uv.x*3.14159),n*.67+.12,side);
      vec3 col=mix(vec3(.82,.048,.006),vec3(1.,.515,.032),smoothstep(.06,.71,v));
      col+=vec3(.28,.43,.37)*smoothstep(.71,.931,v);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  })
  const o=mesh(parent,new T.PlaneGeometry(w,h),m,x,y,z)
  if (river)o.rotation.x=-PI/2
  return (time:number)=>m.uniforms.time.value=time+x
}
