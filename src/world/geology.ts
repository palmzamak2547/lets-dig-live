import { shadowed } from '../core/shades.ts'
import { ORES, hash } from '../core/dna.ts'
import { at, BOTTOM, CHIME_END, EDGE, EMPTY, SEAL, ROWS, SIDE, WIDTH, stratumAt } from '../core/mine.ts'
import type { DigGame } from '../core/game.ts'
import { Batch, C, PI, T, TAU, V, box, cyl, gradientTexture, polygon, rng, sat, sphere } from './kit.ts'

function stone(id:number) {
  const rand=rng(525+id)
  const p:number[]=[], tint:number[]=[]
  const tri=(a:T.Vector3,b:T.Vector3,c:T.Vector3,hue:number,s:number)=>{
    p.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    for(let j=0;j<3;j++) tint.push(...C(hue).multiplyScalar(s).toArray())
  }
  const face:number[]=[0x284052,0x283d55,0x294458,0x21374b,0x384357,0x2b4857]
  const h=face[id%face.length]
  const colors=[0x213044,0x1e3548,0x243447,0x152230]
  // A shared footprint seals tile boundaries. The exposed rock has a chipped double bevel.
  const outline=[[-.5,-.365],[-.394,-.498],[.347,-.5],[.5,-.374],[.5,.323],[.369,.499],[-.359,.5],[-.5,.344]]
  const near=outline.map(([x,y])=>V(x*(.881+.083*rand()),y*(.873+.104*rand()),.069+rand()*.037))
  const mid=outline.map(([x,y])=>V(x*.992,y*.992,-.001))
  const back=outline.map(([x,y])=>V(x*1.006,y*1.006,-1.324))
  const center=V(rand()*.32-.16,rand()*.32-.16,.1+rand()*.027)
  for(let i=0;i<8;i++) {
    const k=(i+1)%8
    tri(near[i],near[k],center,h,.79+rand()*.28)
    const v=1+.88*near[i].y
    tri(near[i],mid[i],mid[k],h,.73*v)
    tri(near[i],mid[k],near[k],h,1.24*v)
    tri(back[i],back[k],mid[i],colors[id%4],.63)
    tri(mid[i],back[k],mid[k],colors[id%4],.82)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.computeVertexNormals()
  const b=new Batch().add(g,0xffffff)
  b.box(0x101928,0,0,-.722,1.002,1.002,1.15)
  for (let i=0;i<7;i++){
    const x=rand()*.83-.415,y=rand()*.79-.395,w=.026+rand()*.107
    b.add(new T.OctahedronGeometry(1),rand()>.32?0x1c2c3c:0x476075,x,y,.123,0,.14,rand()*.57-.19,w,w*.28,.016)
  }
  for (let i=0;i<2;i++) {
    const x=rand()*.57-.33,y=rand()*.67-.29
    b.add(new T.IcosahedronGeometry(.054),h,x,y,.119,rand(),rand(),rand(),1.8,.98,.52)
  }
  return b.geom()
}

function gem(n=5,wide=.27,h=.69,seed=1) {
  const a:number[]=[],c:number[]=[]
  const add=(p:T.Vector3,q:T.Vector3,r:T.Vector3,t:number,glint=.05)=>{
    a.push(...p.toArray(),...q.toArray(),...r.toArray())
    for(const k of [.87,.96,1.09])c.push(t*k+glint,t*k+glint,t*k+glint)
  }
  const top=V(.014,h*.56,0)
  const bot=V(0,-h*.52,-.027)
  const rand=rng(seed)
  const rim=(height:number,r:number)=>Array.from({length:n},(_,i)=>V(r*Math.cos(i*TAU/n),height,r*Math.sin(i*TAU/n)))
  const hi=rim(h*.198,wide), lo=rim(-.256*h,wide*.789)
  for(let i=0;i<n;i++) {
    const k=(i+1)%n
    add(hi[k],hi[i],top,.57+rand()*.71)
    const v=rand()*.55+.09
    add(lo[k],lo[i],hi[i],v)
    add(hi[i],hi[k],lo[k],v+.18)
    add(lo[i],lo[k],bot,.19+rand()*.29)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(a,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.computeVertexNormals()
  return g
}

export function crystal(kind:number) {
  const b=new Batch()
  const o=ORES[kind]
  const pale=C(o.hue).lerp(C(0xffffff),.63)
  const bright=C(o.hue).multiplyScalar(1.54)
  if (kind===0) {
    b.add(gem(5,.107,.435,3),o.mid,-.201,-.012,.048,.19,-.1,.648)
      .add(gem(5,.099,.447,24),bright,.194,-.087,.11,.075,.109,-.78)
      .add(gem(5,.155,.676,7),bright,.003,.044,.166,.23,.3,-.17)
      .add(gem(4,.064,.224,64),pale,-.267,-.151,.148,0,.15,.82)
      .add(gem(5,.017,.286,1),pale,-.043,.138,.321,.14,.18,-.216)
  } else if (kind===1) {
    for (const [i,[x,y,s,r]] of [[-.207,-.119,.191,.578],[.159,-.126,.215,-.279],[.008,.102,.364,.501],[.256,.11,.133,.23],[-.231,.183,.125,-.34]].entries()) {
      // Only the central nugget needs a round bevel at projector size.
      b.add(box(s,s,s,i===2?.026:0),i===2 ? 0xffaf27:o.mid,x,y,.066+i*.016,.24,-.305,r)
      b.add(box(.93*s,.91*s,.05,0),bright,x+.026,y+.025,.107+i*.016+s*.337,.24,-.295,r)
      b.add(box(.8*s,.154*s,.041,0),pale,x-.005,y+.40*s,.119+i*.015+s*.377,.24,-.295,r)
    }
  } else if(kind===2){
    b.ring(o.mid,0,0,.08,.299,.046,.58,.39,.95,16)
      .add(new T.IcosahedronGeometry(.266,1),bright,0,0,.163)
      .add(sphere(.078,.112,.031,10),pale,-.099,.104,.383,-.308,-.41,-.303)
      .ring(0xe9e1ff,0,0,.176,.328,.016,.804,.61,-.42,32)
      .add(new T.IcosahedronGeometry(.066,0),pale,.292,-.188,.195)
  } else if(kind===3){
    for(let i=0;i<5;i++){
      const a=TAU*i/5
      b.add(gem(4,.116,.544,83+i),bright,-Math.sin(a)*.122,Math.cos(a)*.122,.115,.13,.37,a)
    }
    b.add(new T.OctahedronGeometry(.2),0xffb5d3,0,0,.24,0,.19,.05)
      .add(new T.OctahedronGeometry(.126),pale,0,0,.335,0,.37)
  } else if(kind===4){
    // Burnished torc. A real hole survives desaturation.
    b.ring(o.mid,0,0,.058,.251,.103,.2,-.32,.05,8)
      .ring(bright,0,0,.148,.249,.079,.2,-.32,.05,8)
      .ring(pale,0,0,.216,.219,.021,.2,-.32,.05,8)
      .add(new T.OctahedronGeometry(.074),pale,-.179,.167,.18)
  } else if(kind===5){
    b.add(cyl(.042,.259,.356,7),bright,0,.092,.105,.12,.22,-.11)
      .add(cyl(.267,.129,.207,7),o.mid,-.029,-.176,.126,.12,.22,-.11)
      .add(new T.IcosahedronGeometry(.132),pale,-.047,-.087,.288)
      .beam(pale,[-.151,-.034,.318],[.02,.339,.213],.035,.005)
  } else if(kind===6){
    for(const x of [-1,1]){
      b.add(gem(4,.127,.563,6),bright,.178*x,.062,.101,.158,.42,-x*.69)
      b.add(gem(4,.088,.442,6),o.mid,.179*x,-.155,.113,.17,.69,-x*.97)
    }
    b.add(gem(5,.105,.73,43),pale,0,.018,.23)
  } else if(kind===7){
    const heart=[[-.348,.095],[-.27,.239],[-.12,.264],[0,.145],[.12,.264],[.27,.239],[.348,.095],[.313,-.044],[0,-.35],[-.313,-.044]]
    b.add(polygon(heart,.141,.015),o.mid,0,.019,.094)
    for(const x of [-1,1]){
      b.add(new T.IcosahedronGeometry(.18),bright,x*.147,.089,.193,.07,.46,-x*.51,1,1.13,.771)
    }
    b.add(new T.OctahedronGeometry(.2),bright,0,-.074,.22,.12,.24,0,1.14,1.34,.66)
    b.add(new T.OctahedronGeometry(.068),pale,-.15,.135,.317)
  } else if(kind===8){
    for(let i=0;i<3;i++){
      const x=(i-1)*.179
      b.box(o.mid,x,-.018,.089,.125,.543,.145,-.34)
      b.box(bright,x,.02,.171,.114,.523,.037,-.34)
      b.box(pale,x+.088,.247,.197,.099,.041,.04,-.34)
    }
  } else if(kind===9){
    for(const s of [1,-1]){
      b.ring(s===1?o.mid:bright,0,.095*s,.146-s*.063,.264,.042,.1,.321*s,0,4)
    }
    b.add(new T.OctahedronGeometry(.124),pale,0,0,.261,0,.46,0,.79,1.53,1)
  } else if(kind===10){
    for(let i=0;i<10;i++){
      const r=i/9,a=(.55+1.07*r)*PI
      b.add(new T.IcosahedronGeometry(.069+.052*Math.sin(r*PI)),i<6?bright:o.mid,
        .097+.276*Math.cos(a),.261*Math.sin(a),.151,.15,.41,a)
    }
    b.add(new T.OctahedronGeometry(.141),pale,.165,.059,.236,.11,.37,0,.65,1.29,.9)
  } else {
    for(let i=0;i<8;i++){
      const a=i*PI/4
      b.add(gem(4,.064,i%2?.299:.58,64),i%2?o.mid:bright,-Math.sin(a)*.142,Math.cos(a)*.142,.122,0,.361,a)
    }
    b.ring(o.hue,0,0,.172,.273,.016,0,0,0,16)
    b.add(new T.IcosahedronGeometry(.141),pale,0,0,.285)
  }
  for (let i=0;i<4;i++) b.add(new T.OctahedronGeometry(.053),i%2?o.mid:o.hue,Math.cos(1.6*i+1)*.351,Math.sin(1.6*i+1)*.32,.09,i*.15,i*7,i*.87)
  return b.geom()
}

type Pool = ReturnType<typeof pool>
function pool(root:T.Group,g:T.BufferGeometry,m:T.Material,n=WIDTH*27) {
  const instances=new T.InstancedMesh(g,m,n),matrix=new T.Matrix4(),rot=new T.Euler(),scale=V()
  instances.frustumCulled=false
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
  instances.setColorAt(0,C(0xffffff))
  instances.instanceColor!.setUsage(T.DynamicDrawUsage)
  root.add(instances)
  const result={
    instances,
    reset(){instances.count=0},
    put(color:T.Color,x:number,y:number,z:number,k=1,a=0,sy=1) {
      matrix.makeRotationFromEuler(rot.set(0,0,a)).scale(scale.set(k,k*sy,k)).setPosition(x,y,z)
      const i=instances.count++
      instances.setMatrixAt(i,matrix)
      instances.setColorAt(i,color)
    },
    flush(){instances.instanceMatrix.needsUpdate=true;instances.instanceColor!.needsUpdate=true},
  }
  return result
}
/** The instanced terrain stays bounded by the frustum even with an arbitrarily deep shaft. */
export function geology(parent:T.Group) {
  const root=new T.Group()
  parent.add(root)
  const rockMat=new T.MeshLambertMaterial({vertexColors:true})
  const oresMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const rocks=Array.from({length:6},(_,i)=>pool(root,stone(i),rockMat))
  const ores=ORES.map((_,i)=>pool(root,crystal(i),oresMat))
  const gleam=pool(root,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,opacity:.62,map:gradientTexture(),depthWrite:false,blending:T.AdditiveBlending,
  }))
  const points=pool(root,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,opacity:.93,map:gradientTexture('star'),depthWrite:false,blending:T.AdditiveBlending,
  }))
  const cracks=new Batch()
  for(const s of [1,-1]){
    cracks.beam(0x060b13,[0,.021,0],[s*.189,s*.183,.026],.025,.008)
      .beam(0x060b13,[s*.189,s*.183,.026],[s*.29,s*.105,.021],.021,.009)
      .beam(0x060b13,[s*.29,s*.105,.021],[s*.481,s*.174,.023],.013,.003)
      .beam(0x040813,[0,0,0],[-s*.137,.25*s,0],.023,.013)
      .beam(0x060b13,[-s*.137,.25*s,0],[-s*.053,s*.433,0],.015,.005)
  }
  const dents=pool(root,cracks.geom(),oresMat)
  const washes=pool(root,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,opacity:.27,depthWrite:false,blending:T.AdditiveBlending,map:gradientTexture('shade'),
  }))
  const markers=new Batch().box(0x6c6651,0,0,0,.028,.84,.029)
  markers.box(0xffd77c,.124,.297,0,.277,.173,.041).box(0x1e2233,.123,.299,.029,.076,.076,.019,PI/4)
  const marks=pool(root,markers.geom(),oresMat)
  const pennant=new Batch()
  pennant.box(0xb0bee4,0,.046,0,.035,.81,.043)
  pennant.add(polygon([[0,0],[-.37,-.12],[0,-.24]],.027,.009),0xffffff,0,.429,.003)
  pennant.box(0x07132a,-.093,.303,.029,.066,.065,.033,PI*.25)
  const endings=pool(root,pennant.geom(),oresMat)
  const safe=C(0x66ffe2),fallen=C(0xff735e)
  const all:Pool[]=[...rocks,...ores,gleam,points,dents,washes,marks,endings]
  const color=C(0xffffff),shade=C(0xffffff), white=C(0xffffff), high=C(0xb0fff6), light=C(0x83dafe)
  const tones=ORES.map(o=>C(o.hue))
  function update(game:DigGame,yCam:number,pulse:number,t:number,portrait:boolean){
    const rows=portrait?12:6
    const lo=Math.max(1,Math.floor(-yCam)-rows),hi=Math.min(BOTTOM-1,Math.ceil(-yCam)+rows)
    for (const p of all)p.reset()
    const ox=game.time-game.lastPing, air=sat(game.air/game.cap)
    const lit=.9+.36*air
    for(let j=lo; j<=hi; j++){
      for(let x=-SIDE;x<=SIDE;x++){
        if(portrait&&Math.abs(x-game.x)>6&&game.phase==='mine')continue
        const index=at(x,j), value=game.get(x,j)
        if (value===EMPTY || value===EDGE || value===SEAL) continue
        const zone=stratumAt(j)
        const salt=hash(index^game.p.seed), side=(Math.abs(x)/SIDE)**3
        const near=Math.hypot(x-game.x,j-game.y), local=1-sat((near-.48)*.28)
        const distance=ox-game.arrival(x,j)
        const shadeNear=shadowed(game.mob,x,j)
        const wave=ox<4.27 && ox>=0 && !shadeNear?sat(1-Math.abs(distance)*4.2):0
        const ago=game.time-game.flash[index]
        const hit=sat(1-ago/1.83)
        const exposed=game.get(x,j-1)===EMPTY
        const rim=exposed || game.get(x-1,j)===EMPTY || game.get(x+1,j)===EMPTY
        const ambient=(1-.32*side)*(zone===0?.87-j*.008:zone===1?.69:.076)*lit
        if(zone===0)color.setRGB(.73,.87,1)
        else if(zone===1)color.setRGB(2.55,.916,.501)
        else color.setRGB(.754,.738,.86)
        color.multiplyScalar(ambient*(rim?1.22:.67)+local*.76)
        if (wave>0) color.lerp(high, .65*wave).multiplyScalar(1+wave*2.4)
        if (hit>0 && value>=0) color.lerp(tones[value],hit*.45).multiplyScalar(1+hit*.82)
        if (value>=0)color.lerp(tones[value],zone===2?.019:.082)
        rocks[salt%rocks.length].put(color,x,-j,0)
        if (game.damage[index]>0) dents.put(white,x,-j,.342,1,(salt%6)*PI/6)
        if (wave>.02) washes.put(shade.copy(light).multiplyScalar(wave),x,-j,.278,1.87)
        if (value<0)continue
        const k=((salt>>6)%49)/220, visible=sat((2.07-near)*.865)
        const reveal=game.phase==='shop' ? .56: Math.max(visible,hit)
        const dim=zone===0?1-.009*j:zone===1?.776:Math.max(.016,Math.min(1,.071+local*.71+hit+wave))
        const power=(.19+.118*pulse+.64*reveal+.24*local+.76*wave)*(1-.37*side)*dim*(.69+.38*air)
        color.setScalar(power)
        const twist=(salt%147-73)/(value===0?205:value>=4?364:128)
        const size=.66+(salt>>>12)%71/400+.085*pulse+.255*reveal+.074*wave
        ores[value].put(color,x+k*.42,-j+k*.23,.165,size,twist,.91+(salt>>>22)%27/141)
        const lightness=((.096+.09*pulse)*(zone===2?dim:1)+.18*visible+.43*hit+.49*wave)
        gleam.put(shade.copy(tones[value]).multiplyScalar(lightness),x,-j,.585,1.14+.64*hit+.21*pulse)
        if(wave>.01 || reveal>.3 || (t*.53+index*.29)%3<.21 && zone!==2) {
          const scale=.121+.211*pulse+.41*wave+.079*Math.cos(t*4.16+index)
          points.put(shade.copy(tones[value]).lerp(white,.53).multiplyScalar(.397+reveal),x-.095,-j+.148,.647,scale,.111)
        }
      }
    }
    for(const m of game.p.marks)if(m.y>=lo-1 && m.y<=hi)marks.put(white,m.x+.207,-m.y,.53,.99,.072)
    for(const m of game.landmarks)if(m.y>=lo-1 && m.y<=hi){
      endings.put(m.lost?fallen:safe,m.x-.371,-m.y+(m.lost?.409:.064),.648,1.02,-.072)
    }
    for(const p of all)p.flush()
  }
  return {root,update}
}

export function outcrops(parent:T.Group) {
  const random=rng(581), b=new Batch(),l=new Batch()
  const shard=gem(5,.205,1.122,16)
  const rock=new T.DodecahedronGeometry(.57,0)
  const beam=box(1.17,.094,.94,.017)
  for(let j=0;j<CHIME_END;j++)for(const sign of [-1,1]){
    const x=sign*(SIDE+.69)
    b.add(rock,random()>.5?0x142333:0x243147,x,-j-.59,-.58,random(),random(),random(),.79+random()*.47,1.31,1.35)
    if (j%ROWS===0) {
      b.add(beam,0x876243,x,-j-.47,0)
        .cyl(0x9f6232,x,-j-.791,.167,.18,.43,10)
      l.cyl(0xffd188,x,-j-.792,.213,.189,.265,10)
    } else if (random()>.54) {
      for(let k=0;k<4;k++) {
        l.add(shard,random()>.5?0x269eaa:0x495f9c,x+sign*(.31+.2*random()),-j-.5,.047,.15,.16,sign*random()*.74,.63,.49+random()*.81,.78)
      }
    }
  }
  b.bake(parent)
  l.bake(parent,'unlit')
}
