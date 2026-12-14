import { shadowed } from '../core/shades.ts'
import { ORES, hash } from '../core/dna.ts'
import { at, BOTTOM, CHIME_END, EDGE, EMPTY, ROCK, RIDGE, RUBBLE, SEAL, ROWS, SIDE, WIDTH, stratumAt, visibleOre } from '../core/mine.ts'
import type { DigGame } from '../core/game.ts'
import { Batch, C, PI, T, TAU, V, box, cyl, gradientTexture, polygon, rng, sat, sphere } from './kit.ts'

import { mineralGlass, mineralMaterial, stone } from './stone.ts'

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
    // Native brass grows along a narrow seam, with intergrown crystals,
    // a warm basal fracture and a single broad polished face.
    const flake=new T.IcosahedronGeometry(1,0)
    b.add(flake,o.mid,-.092,-.032,.071,.4,.16,.46,.347,.168,.142)
    for(const [i,[x,y,w,h,z]] of [[-.212,-.088,.142,.122,.147],[-.07,-.022,.233,.158,.177],
      [.081,.078,.14,.21,.118],[.21,.109,.117,.083,.124],[.154,-.12,.072,.074,.169],
      [-.277,.185,.065,.036,.081],[-.044,.17,.104,.063,.152]].entries()){
      b.add(flake,i===1?bright:i%2?o.mid:0xffbc31,x,y,z,.28+i*.43,-.16-i*.09,.51,w,h,.11)
    }
    b.beam(pale,[-.201,.024,.275],[.039,.091,.241],.019,.008,4)
    b.add(flake,pale,.093,.213,.191,.57,.16,-.36,.063,.025,.047)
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
  const matrixRange={start:0,count:0},colorRange={start:0,count:0}
  const result={
    instances,
    reset(){instances.count=0},
    put(color:T.Color,x:number,y:number,z:number,k=1,a=0,sy=1) {
      matrix.makeRotationFromEuler(rot.set(0,0,a)).scale(scale.set(k,k*sy,k)).setPosition(x,y,z)
      const i=instances.count++
      instances.setMatrixAt(i,matrix)
      instances.setColorAt(i,color)
    },
    flush(){
      instances.visible=instances.count>0
      if(!instances.visible)return
      // One contiguous upload per populated batch. Never resend unused rows.
      const matrix=instances.instanceMatrix,colors=instances.instanceColor!
      matrix.clearUpdateRanges()
      colors.clearUpdateRanges()
      matrixRange.count=instances.count*16
      colorRange.count=instances.count*3
      matrix.updateRanges.push(matrixRange)
      colors.updateRanges.push(colorRange)
      matrix.needsUpdate=true
      colors.needsUpdate=true
    },
  }
  return result
}
/** The instanced terrain stays bounded by the frustum even with an arbitrarily deep shaft. */
export function geology(parent:T.Group) {
  const root=new T.Group()
  parent.add(root)
  const rockMat=mineralMaterial(true)
  const oresMat=mineralGlass()
  const ink=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const rocks=Array.from({length:6},(_,i)=>pool(root,stone(i),rockMat))
  const ores=ORES.map((_,i)=>pool(root,crystal(i),oresMat))
  const draw=rng(8191)
  const lip=new Batch(),roots=new Batch(),streaks=new Batch()
  const chunk=new T.IcosahedronGeometry(1)
  for(let i=0;i<8;i++){
    const size=.04+draw()*.087
    lip.add(chunk,i%4===0?0x779097:0x3d5158,draw()*.914-.457,.482+draw()*.072,.04+draw()*.164,
      draw()*1.5,draw()*.7,draw()-.5,size,.56*size,size)
  }
  // Hanging tap roots thread across hollow freshly exposed undersides.
  for(let i=0;i<3;i++){
    const x=draw()*.77-.394, end=.125+draw()*.51,rot=draw()*.38-.17
    const dark=i===1?0x655043:0x997550
    roots.beam(dark,[x,-.317,.157],[x+.035,-.467,.146],.027,.021,4)
    roots.beam(dark,[x+.035,-.467,.146],[x+rot,-.525-end*.54,.134],.021,.011,4)
    roots.beam(dark,[x+rot,-.525-end*.54,.134],[x+rot*.71,-.529-end,.171],.011,.003,4)
    roots.beam(dark,[x+rot,-.525-end*.54,.134],[x+rot+.083,-.525-end*.723,.166],.011,.001,3)
  }
  const fleck=new T.OctahedronGeometry(1)
  for(let i=0;i<13;i++){
    const x=.94*draw()-.46
    const y=x*.358+draw()*.126-.05
    streaks.add(fleck,i%3?0xbfb7a1:0x686465,x,y,.224+draw()*.101,.12,.22,.223+draw()*.28,.021+draw()*.074,.009+draw()*.018,.025)
  }
  const rimRock=pool(root,lip.geom(),new T.MeshLambertMaterial({vertexColors:true}),WIDTH*27*3)
  const vines=pool(root,roots.geom(),new T.MeshLambertMaterial({vertexColors:true}))
  const veins=pool(root,streaks.geom(),ink)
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
  const dents=pool(root,cracks.geom(),ink)
  const rail=new Batch().box(0x221c19,0,0,0,1,.24,.035).box(0xaa672b,0,.09,.026,1,.036,.02)
  for(const x of [-.32,0,.32])rail.box(0xffc05a,x,0,.029,.108,.17,.022,-.48)
  const braces=pool(root,rail.geom(),ink,WIDTH*4)
  const washes=pool(root,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,opacity:.27,depthWrite:false,blending:T.AdditiveBlending,map:gradientTexture('shade'),
  }))
  const markers=new Batch().box(0x6c6651,0,0,0,.028,.84,.029)
  markers.box(0xffd77c,.124,.297,0,.277,.173,.041).box(0x1e2233,.123,.299,.029,.076,.076,.019,PI/4)
  const marks=pool(root,markers.geom(),ink)
  const pennant=new Batch()
  pennant.box(0xb0bee4,0,.046,0,.035,.81,.043)
  pennant.add(polygon([[0,0],[-.37,-.12],[0,-.24]],.027,.009),0xffffff,0,.429,.003)
  pennant.box(0x07132a,-.093,.303,.029,.066,.065,.033,PI*.25)
  const endings=pool(root,pennant.geom(),ink)
  const safe=C(0x66ffe2),fallen=C(0xff735e)
  // A slotted assay plate sits just in front of each visible sample. One
  // instanced batch is enough for all four patterns and every stratum.
  const notches=pool(root,new Batch().box(0xfff3ce,0,0,0,.039,.134,.015).geom(),ink,WIDTH*27*4)
  const stamps=pool(root,new Batch().box(0x100f0d,0,0,0,.379,.192,.019).geom(),ink)
  const drop=pool(root,new T.OctahedronGeometry(.021,1),new T.MeshBasicMaterial(),128)
  const mist=C(0x87e7ed)
  const all:Pool[]=[braces,drop,stamps,notches,...rocks,...ores,rimRock,vines,veins,gleam,points,dents,washes,marks,endings]
  const color=C(0xffffff),shade=C(0xffffff), white=C(0xffffff), high=C(0xb0fff6), light=C(0x83dafe)
  const tones=ORES.map(o=>C(o.hue))
  function update(game:DigGame,yCam:number,pulse:number,t:number,portrait:boolean,colour=false,still=false){
    const rows=portrait?12:6
    const limit=game.get(0,game.seal)===SEAL?game.seal:BOTTOM
    const lo=Math.max(1,Math.floor(-yCam)-rows),hi=Math.min(limit-1,Math.ceil(-yCam)+rows)
    for(let i=0;i<all.length;i++)all[i].reset()
    const ox=game.time-game.lastPing, air=sat(game.air/game.cap)
    const lit=.9+.36*air, ringing=ox<4.27&&ox>=0
    for(let j=lo; j<=hi; j++){
      for(let x=-SIDE;x<=SIDE;x++){
        if(portrait&&Math.abs(x-game.x)>6&&game.phase==='mine')continue
        const index=at(x,j), tile=game.get(x,j)
        if (tile===EMPTY || tile===EDGE || tile===SEAL) continue
        // Conceal the mineral before computing light bounce, silhouettes and
        // accessibility marks. A passing wave alone cannot reveal muted cells.
        const ago=game.time-game.flash[index]
        const value=tile>=0 && !visibleOre(x-game.x,j-game.y,ago)?ROCK:tile
        const zone=stratumAt(j)
        const salt=hash(index^game.p.seed), side=(Math.abs(x)/SIDE)**3
        const near=Math.hypot(x-game.x,j-game.y), local=1-sat((near-.48)*.28)
        const wave=ringing&&!shadowed(game.mob,x,j)?sat(1-Math.abs(ox-game.arrival(x,j))*4.2):0
        const hit=sat(1-ago/2.5)
        const exposed=game.get(x,j-1)===EMPTY
        const left=game.get(x-1,j)===EMPTY,right=game.get(x+1,j)===EMPTY,over=game.get(x,j+1)===EMPTY
        const rim=exposed || left || right || over
        const ambient=(1-.32*side)*(zone===0?.87-j*.008:zone===1?.69:.076)*lit
        if(zone===0)color.setRGB(.73,.87,1)
        else if(zone===1)color.setRGB(2.55,.916,.501)
        else color.setRGB(.754,.738,.86)
        color.multiplyScalar(ambient*(rim?1.233:.833)+local*.808)
        // Short bounce from the floor, the singing mineral and the lamp.
        const neighbour=game.get(x,j+1)
        if(neighbour>=0 && visibleOre(x-game.x,j+1-game.y,game.time-game.flash[index+WIDTH]))color.lerp(tones[neighbour],.075*lit)
        if(value===RUBBLE)color.lerp(tones[1],.31)
        if(zone===1&&over)color.lerp(tones[4],.314)
        if (wave>0) color.lerp(high, .65*wave).multiplyScalar(1+wave*2.4)
        if (hit>0 && value>=0) color.lerp(tones[value],hit*.45).multiplyScalar(1+hit*.82)
        if (value>=0)color.lerp(tones[value],zone===2?.019:.082)
        if(limit-j<5){
          const spill=sat(1-Math.hypot(x-game.x*.735,j-limit)*.199)
          color.add(shade.copy(tones[zone*4+3]).multiplyScalar(spill*(.42+pulse*.19+game.bossHits*.134)))
        }
        if(value===RIDGE){
          color.setRGB(.53,.53,.69)
          braces.put(white,x,-j+.24,.39)
        }
        rocks[salt%rocks.length].put(color,x,-j,0)
        if(exposed&&(j>1||salt%3===0))rimRock.put(color,x,-j,.024,.928+(salt%16)*.009)
        if(left)rimRock.put(color,x,-j,.018,.892+(salt%11)*.012,PI/2)
        if(right)rimRock.put(color,x,-j,.019,.966-(salt%9)*.009,-PI/2)
        if(over && zone===0 && salt%4!==0)vines.put(color,x,-j,.031,.938,0,.77+(salt%21)*.014)
        // Condensation clings, accelerates down a real open shaft and
        // breaks into two droplets on the first solid lip below it.
        if(!still&&over&&zone===0&&salt%3!==0&&drop.instances.count<=124){
          const phase=(t+(salt%1031)*.019)%(2.74+(salt%79)*.021)-.46
          const px=x-.314+(salt%41)*.015
          let gap=1
          while(gap<6&&game.get(x,j+gap+1)===EMPTY)gap++
          const fall=Math.sqrt((gap-.102)/5.63)
          if(phase<fall){
            const k=phase<0?sat(1+phase*2.173):1
            const age=Math.max(phase,0)
            drop.put(mist,px,-j-.539-5.63*age*age,.296,k*.91,0,1+k*.53+1.53*age)
          }else if(phase<fall+.171&&gap<6){
            const a=phase-fall,k=.73-3.94*a
            const y=-j-gap-.451+1.39*a-7.71*a*a
            drop.put(mist,px-a*.842,y,.316,k)
            drop.put(mist,px+a*.721,y-.33*a,.294,k*.81)
          }
        }
        if (game.damage[index]>0 || value===RUBBLE) dents.put(white,x,-j,.342,1,(salt%6)*PI/6)
        if (wave>.02) washes.put(shade.copy(light).multiplyScalar(wave),x,-j,.278,1.87)
        if (value<0)continue
        const k=(((salt>>>6)%79)-39)/274, visible=sat((2.07-near)*.865)
        const reveal=game.phase==='shop' ? .56: Math.max(visible,hit)
        const dim=zone===0?1-.009*j:zone===1?.776:Math.max(.016,Math.min(1,.071+local*.71+hit+wave))
        const power=(.224+.082*pulse+.572*reveal+.201*local+.496*wave)*(1-.37*side)*dim*(.69+.38*air)
        color.setScalar(power)
        const twist=(salt%163-81)/(value===0?177:value===1?96:value>=4?364:156)
        const size=.642+(salt>>>12)%79/268+.047*pulse+.148*reveal+.052*wave
        const dy=(((salt>>>14)%79)-39)/363
        veins.put(shade.copy(tones[value]).multiplyScalar(power*.692),x,-j,.019,.719+.288*size,twist*.618)
        ores[value].put(color,x+k,-j+dy,.201,size,twist,.831+(salt>>>22)%41/156)
        if(colour&&power>.19){
          const count=value%4
          stamps.put(white,x+k,-j+dy-.224,.666)
          for(let i=0;i<=count;i++)notches.put(white,x+k+(2*i-count)*.041,-j+dy-.224,.688)
        }
        const lightness=((.053+.068*pulse)*(zone===2?dim:1)+.123*visible+.31*hit+.32*wave)
        gleam.put(shade.copy(tones[value]).multiplyScalar(lightness),x+k,-j+dy,.585,1.03+.43*hit+.161*pulse)
        if(wave>.01 || reveal>.3 || (t*.53+index*.29)%3<.21 && zone!==2) {
          const scale=.097+.154*pulse+.277*wave+.044*Math.cos(t*4.16+index)
          points.put(shade.copy(tones[value]).lerp(white,.53).multiplyScalar(.397+reveal),x-.095,-j+.148,.647,scale,.111)
        }
      }
    }
    for(const m of game.p.marks)if(m.y>=lo-1 && m.y<=hi)marks.put(white,m.x+.207,-m.y,.53,.99,.072)
    for(const m of game.landmarks)if(m.y>=lo-1 && m.y<=hi){
      endings.put(m.lost?fallen:safe,m.x-.371,-m.y+(m.lost?.409:.064),.648,1.02,-.072)
    }
    for(let i=0;i<all.length;i++)all[i].flush()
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
