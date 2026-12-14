import { CHIME_END,SEAL } from '../core/mine.ts'
import type { DigGame } from '../core/game.ts'
import { Batch,C,PI,T,TAU,V,cyl,flat,glow,group,mesh,metal,polygon,rng,sat,smooth } from './kit.ts'
import { gear } from './foundry.ts'
import { mineralGlass } from './stone.ts'

const colors=[0xff3572,0xff7321,0x7470ca] as const
const rims=[0xffc182,0xffea99,0xa4fdff] as const
const core=[0xb80746,0xd35310,0x181526] as const

// Keep the crown open above the eyes. The calibrated strike target sits
// there, and the progress crystals need the outer rim to themselves.
function guardian(heart:T.Group,zone:number) {
  const mask=group(heart,0,.135,1.116)
  const shell=new Batch(), eyes=new Batch()
  const inset=0x0b0b1b
  const facet=new T.OctahedronGeometry(1)
  const plate=(tone:number,side:number,z:number,outline:number[][])=>{
    shell.add(polygon(outline.map(([x,y])=>[x*side,y]),.084,.014),tone,0,0,z)
  }
  if(zone===0){
    // Ruby owl. Inset eyes, a split beak and swept crystal feathers.
    for(const s of [-1,1]){
      const x=.421*s
      plate(0x6b163c,s,0,[[0,.136],[.742,.291],[.94,.013],[.67,-.397],[.127,-.65],[0,-.533]])
      shell.cyl(0xffb568,x,0,.077,.358,.109,16,PI/2)
        .cyl(inset,x,0,.137,.312,.068,16,PI/2)
      for(let i=0;i<3;i++) {
        shell.add(facet,i===0?0xffc186:0xdc3862,s*(.878-.146*i),-.113-.156*i,.136,
          .12,s*.23,-s*.745,.124,.369,.136)
      }
      plate(0xff556e,s,.206,[[.024,.124],[.19,.271],[.691,.418],[1.083,.785],[.925,.305],[.638,.219],[.168,.067]])
      shell.add(facet,0xffce6c,.72*s,.378,.25,0,s*.13,-s*1.074,.044,.303,.052)
      eyes.cyl(0xff8930,x,0,.207,.228,.045,16,PI/2)
        .cyl(0xffeb9c,x,0,.234,.171,.036,16,PI/2)
        .cyl(inset,x-s*.034,.017,.255,.091,.026,12,PI/2)
        .cyl(0xffffff,x-s*.064,.076,.275,.038,.024,8,PI/2)
    }
    shell.add(facet,0xffb032,0,-.172,.25,-.21,.23,0,.175,.322,.224)
    shell.add(facet,0xff476a,0,.144,.294,0,0,0,.12,.156,.117)
  }else if(zone===1){
    // A cast brass bull with flared horns, a broad snout and a nose ring.
    plate(0x713023,1,.022,[[-.711,.272],[0,.17],[.711,.272],[.754,-.134],[.336,-.577],[-.336,-.577],[-.754,-.134]])
    for(const s of [-1,1]){
      plate(0xffbb42,s,.034,[[.553,.139],[.8,.288],[1.097,.79],[1.146,.321],[.994,.062],[.717,-.086]])
      plate(0xffeead,s,.116,[[.82,.283],[1.083,.73],[1.026,.334],[.781,.16]])
      shell.cyl(0x91401b,.753*s,.182,.135,.135,.278,8,0,-s*1.036)
        .cyl(0xe49233,.758*s,.177,.136,.155,.111,8,0,-s*1.036)
      plate(inset,s,.11,[[.101,.076],[.639,.211],[.677,-.18],[.18,-.193]])
      plate(0xee913b,s,.197,[[.064,.128],[.376,.347],[.716,.312],[.647,.191],[.156,.053]])
      eyes.add(polygon([[.177,-.051],[.584,.105],[.517,-.083],[.299,-.122]]
        .map(([x,y])=>[s*x,y]),.034),0xffee82,0,0,.225)
      eyes.add(facet,0xfffcee,.399*s,0,.256,0,0,-s*.28,.054,.073,.028)
      shell.add(facet,0xf09c40,.562*s,-.265,.13,0,.24,-s*.755,.104,.248,.135)
    }
    shell.add(facet,0xfbbc56,0,-.012,.232,-.19,0,0,.143,.267,.126)
    plate(0xc9713b,1,.278,[[-.29,-.221],[.29,-.221],[.391,-.387],[.27,-.496],[-.27,-.496],[-.391,-.387]])
    for(const s of [-1,1])shell.cyl(inset,.167*s,-.342,.344,.069,.042,8,PI/2)
    shell.ring(0xffdd62,0,-.444,.361,.165,.04,.417,0,0,16)
  }else{
    // A single luminous slit framed by two tiers of split amethyst.
    for(const s of [-1,1]){
      plate(0x5644ac,s,.042,[[0,.244],[.578,.309],[.867,.691],[.832,.217],[1.132,.337],[.85,-.23],[.398,-.533],[0,-.754]])
      for(let i=0;i<3;i++){
        shell.add(facet,i===0?0x8d96ff:0x625ec5,s*(.717-i*.209),-.258-i*.093,.19,
          0,s*.212,-s*.753,.126,.41,.119)
      }
      shell.add(facet,0xb3eaff,.691*s,.302,.206,0,0,-s*.745,.073,.494,.097)
    }
    plate(inset,1,.261,[[-.794,.021],[-.312,.303],[0,.33],[.312,.303],[.794,.021],[.336,-.301],[0,-.408],[-.336,-.301]])
    eyes.add(polygon([[-.654,.022],[-.214,.228],[.214,.228],[.654,.022],[.218,-.219],[0,-.285],[-.218,-.219]],.036),0x7dfaff,0,0,.339)
    eyes.cyl(0xe0fffe,0,0,.369,.226,.047,20,PI/2)
      .add(facet,0x241550,0,0,.421,0,0,0,.108,.244,.069)
      .add(facet,0xffffff,.079,.102,.482,0,0,0,.041,.068,.033)
  }
  const armour=mesh(mask,shell.geom(),metal(0xffffff,.12,.6))
  armour.material.vertexColors=true
  const gaze=eyes.bake(mask,'unlit')
  return {mask,armour,gaze}
}

export function guardianMasks(heart:T.Group){
  const guardians=colors.map((_,zone)=>guardian(heart,zone))
  let visible=-1
  return (g:DigGame,pulse:number,still:boolean)=>{
    const z=g.zone,charge=g.bossHits/g.needed
    const heat=still?.39:pulse
    if(z!==visible){
      for(let i=0;i<guardians.length;i++)guardians[i].mask.visible=i===z
      visible=z
    }
    const {mask,armour,gaze}=guardians[z]
    const awake=smooth(5,1,g.seal-g.y)
    const answered=g.atBoss && g.bossHits>0 && g.lastPerfect===g.lastStrike && g.lastSwing.y===1
    const strike=answered && !still ? 1-smooth(.024,.264,g.time-g.lastPerfect) : 0
    // Two batches for the active mask. Only its eyes brighten on the beat.
    // A landed strike pushes the casting back into its seat.
    mask.position.y=.123+.037*heat*awake-.077*strike
    mask.rotation.x=-.139*(1-awake)+.173*strike
    mask.position.z=1.116-.113*strike
    armour.material.emissive.set(colors[z]).multiplyScalar(.047+.062*charge)
    gaze.scale.y=.105+awake*(.796+.099*heat-.376*strike)
    gaze.material.color.setScalar(.123+awake*(.68+.215*heat+.129*charge+.31*strike))
    if(g.bossWave){
      const power=still?.6:smooth(0,g.waveDuration,g.time-g.bossWave.start)
      mask.position.z+=.19*power
      mask.rotation.x-=.15*power
      gaze.material.color.setRGB(2,.25+.6*(1-power),.09)
      armour.material.emissive.setRGB(.21+.31*power,.032,.014)
    }
  }
}

// Cut a scalenohedron from a table, a belt, and two offset sets of faces.
// Hard normals preserve the polish line as the lode winds up under load.
function cut(){
  const v:number[]=[],c:number[]=[]
  const a=[1,.81,.98,.93,1.03,.92,.92]
  const layers=[[.02,-1.09],[.78,-.32],[.91,.21],[.51,.75],[.02,1.17]]
  function point(i:number,j:number){
    const [r,y]=layers[j]
    const t=i*TAU/7+.319*j
    const f=a[i%7]*r
    return [Math.cos(t)*f,y,Math.sin(t)*f]
  }
  for(let j=0;j<4;j++)for(let i=0;i<7;i++){
    const p=point(i,j),q=point(i+1,j),s=point(i,j+1),t=point(i+1,j+1)
    v.push(...p,...s,...q,...q,...s,...t)
    for(let k=0;k<6;k++){
      const b=.573+.13*j+.07*((i+(k<3?j:2))%3)
      c.push(b,b,b)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.computeVertexNormals()
  return g
}

export function motherlode(root:T.Group){
  const nest=group(root,0,-CHIME_END-.938,-.523)
  const rand=rng(8591)
  // Two uneven banks frame an open shaft. Columns lag the fracture according
  // to distance. The cool, dark faces stay readable against the hot opening.
  const feldspar=new T.IcosahedronGeometry(1,0)
  const basalt=new T.InstancedMesh(feldspar,metal(0xffffff,.164,.717),164)
  const facets=cut()
  const teeth=new T.InstancedMesh(facets,mineralGlass(),108)
  const vein=C(0xffffff),spark=C(0xffffff)
  const mass=[basalt,teeth].map((o,layer)=>{
    nest.add(o)
    o.frustumCulled=false
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    return Array.from({length:o.count},(_,i)=>{
      const j=i%41,m=Math.floor(i/41),x=(j-20)*.315+rand()*.174
      const u=Math.abs(x)*.19
      const y=layer?.4-m*.58+rand()*.351+u*u*.33:-.19-m*.493+rand()*.247+u*u*.28
      const size=(layer?.168:.441)*(rand()*.84+.651)
      const z=layer?.592+rand()*.37-m*.243:.153-m*.27+rand()*.42
      const twist=(rand()-.5)*(layer?1.142:2.83)
      const angle=rand()*TAU
      const hue=i%5===0?0x493836:i%4===1?0x354456:i%3===2?0x352d43:0x221f2f
      const cold=layer?C(0xffffff).multiplyScalar(rand()*.45+.326):C(hue)
      o.setColorAt(i,cold)
      return {x,y,z,twist,angle,start:rand()*.093,w:size*(.78+.427*rand()),h:size*(layer?2.877:1.781),
        cold,rate:1.58+rand()*4.5}
    })
  })
  const apron=new Batch()
  // Teeth anchored to the side walls and underside remain after the plunge.
  for(const s of [-1,1]){
    for(let i=0;i<27;i++){
      const u=i/26,x=s*(5.67+rand()*.645-.862*u*u),y=2.311-6.58*u
      const f=.61+rand()*.87
      apron.add(feldspar,i%3?0x1d2b3b:0x372942,x,y,-.98+rand()*.411,rand(),rand(),rand(),f,1.43*f,.91)
      apron.add(facets,i%3?0x3b4256:0x94566e,x-s*.6,y,.324,rand(),.16,-s*(.34+rand()),.195,.91,.244)
    }
    for(let n=0;n<17;n++){
      const x=s*(.671+n*.295),r=.12+rand()*.301
      apron.add(feldspar,0x304049,x,2.383-r*.425,-.421,rand(),rand(),rand(),.47,r*1.171,.353)
      if(n%5===2)apron.add(facets,0x55314a,x,2.208,-.335,-.193,.234,s*.337,.11,r*2.175,.164)
    }
  }
  apron.bake(nest,'dull')
  const heart=group(nest,0,.096,1.398)
  const masks=guardianMasks(heart)
  const bands=new Batch(), ticking=new Batch(), cheeks=new Batch()
  for(const s of [-1,1]){
    // The brass bed is broken just above the miner to reveal the working face.
    for(let j=0;j<=22;j++){
      const a=(.72+j*.105)*s,y=Math.cos(a),x=Math.sin(a)
      bands.add(new T.BoxGeometry(.35,j%5===2?.342:.184,.23),j%5===2?0xffc871:0x93502e,
        x*1.759,y*1.759,-.51,.076,.06,-a)
      ticking.box(j%5===2?0xffeb9a:0xbf845c,x*1.761,y*1.761,-.377,.036,j%5===2?.239:.084,.055,-a)
      if(j%3===2)bands.add(feldspar,0xef9d4b,x*1.61,y*1.61,-.336,0,0,a,.067,.067,.049)
    }
    const chain=group(heart,s*1.48,.688,-.59)
    chain.rotation.z=s*-.19
    const links=new Batch()
    for(let n=0;n<7;n++)links.ring(n%2===0?0xaf693f:0x4e2b24,.011*Math.cos(n*PI),n*.319,0,.158,.046,0,n%2*1.16,0,12)
    links.bake(chain,'metal')
    for(let i=0;i<7;i++){
      const d=1.09+i*.455,u=.84-i*.092
      cheeks.add(facets,i%3===0?0xd9b98c:0x973559,s*d,-1.42+i*.16,-.081,.156,s*.27,-s*(.63+rand()*.73),.407*u,2.489*u,.643*u)
    }
  }
  bands.ring(0xb87345,0,-.025,-.541,1.626,.059,0,0,0,58)
    .ring(0x603221,0,-.039,-.593,1.413,.167,0,0,0,51)
  bands.bake(heart,'metal')
  ticking.bake(heart,'unlit')
  const crust=cheeks.bake(heart,'metal')
  const jewel=mesh(heart,facets,metal(0xffffff,.285,.214),0,.071,.18)
  jewel.material.vertexColors=true
  jewel.scale.set(1.112,1.021,1)
  const lattice=new T.EdgesGeometry(facets,18)
  const trace=new T.LineSegments(lattice,new T.LineBasicMaterial({color:0xffacba,transparent:true,opacity:.73}))
  trace.scale.setScalar(1.017)
  jewel.add(trace)
  const gears=group(heart),chassis=new Batch()
  gear(chassis,0,0,-.665,1.933,0xc26329,21)
  chassis.bake(gears,'metal')
  const negative=group(heart)
  mesh(negative,new T.IcosahedronGeometry(1,2),flat(0x000001,{fog:false}),0,0,.15)
  const cold=new Batch()
  for(let i=0;i<30;i++){
    const a=TAU*i/30
    cold.add(cyl(.012,.163,.921,4),i%5===0?0xc6d8ff:0x514681,
      1.227*Math.sin(a),1.227*Math.cos(a),.04,.19,.726,-a+PI)
  }
  cold.ring(0xa3cdff,0,0,.428,1.08,.035,0,0,0,54)
  cold.bake(negative,'unlit')
  const keys=new T.InstancedMesh(facets,mineralGlass(),10)
  keys.frustumCulled=false
  keys.setColorAt(0,vein)
  heart.add(keys)
  const aura=glow(heart,0xff4184,5.97,0,0,1.17,.31)
  const light=glow(heart,0xff4275,8.2,0,0,-.24,.514)
  const flare=glow(heart,0xffad94,.57,-.187,.563,1.195,.43,true)
  const well=glow(nest,0xff8b1e,5.01,0,-.3,0,.97)
  const transform=new T.Matrix4(),rot=new T.Euler(),scale=V()
  const halo=group(nest,0,-.813,-1.31)
  const tunnels=new Batch()
  for(let i=0;i<6;i++){
    const z=-i*1.57,r=2.21+i*.21
    tunnels.ring(i%2===0?0xcc632a:0x832b19,0,0,z,r,.052,0,0,0,43)
    for(let k=0;k<8;k++){
      const a=k*PI/4
      tunnels.box(0x503526,r*Math.sin(a),r*Math.cos(a),z,.26,.32,.267,-a)
    }
  }
  tunnels.bake(halo,'unlit')
  let lastX=-99,lastCharge=-1,lastZone=-1,lastPulse=-1,wasBreak=false
  return (g:DigGame,t:number,p:number,still:boolean)=>{
    nest.visible=g.y>g.seal-10 && g.get(g.x,g.seal)===SEAL
    if(!nest.visible)return
    const breaking=g.phase==='vista'
    const fall=breaking?smooth(.004,.891,g.age):0
    const shatter=breaking?1-smooth(.029,.271,g.age):1
    nest.position.y=-g.seal-.938
    const z=g.zone
    const charge=g.bossHits/g.needed
    if(still)t=0
    const tint=colors[z]
    const x0=g.x*.735
    const heat=still?.39:p
    masks(g,p,still)
    jewel.visible=z!==2
    gears.visible=z===1
    negative.visible=z===2
    negative.scale.setScalar(.973+.067*heat)
    gears.rotation.z=-t*.41
    negative.rotation.z=t*.21
    jewel.material.color.set(tint)
    jewel.material.emissive.set(core[z])
    crust.material.color.set(z===0?0xffffff:z===1?0xff9f47:0x8990ff)
    trace.material.color.set(rims[z])
    trace.material.opacity=.34+.38*heat+.19*charge
    aura.material.color.set(tint)
    light.material.color.set(tint)
    flare.material.color.set(rims[z])
    well.material.color.set(z===0?0xff8b1e:z===1?0x6156ac:0xffdf86)
    heart.position.x=x0
    heart.scale.setScalar(shatter*(1+.061*heat*charge))
    heart.visible=shatter>.001
    well.visible=halo.visible=breaking
    if(breaking){
      well.position.x=halo.position.x=x0
      well.scale.set(4.31+fall*21,5.69+fall*14,1)
      well.material.opacity=.248+fall*.467
      halo.rotation.z=still?0:fall*.498
      halo.scale.setScalar(.392+fall*1.268)
    }
    const pulse=Math.round(heat*12)/12
    const recast=charge!==lastCharge||lastZone!==z||lastX!==g.x||lastPulse!==pulse
    if(breaking||wasBreak||lastX!==g.x||lastZone!==z){
      for(let l=0;l<2;l++){
        const o=l?teeth:basalt,b=mass[l]
        for(let i=0;i<b.length;i++){
          const k=b[i],r=k.x-x0,u=Math.abs(r),sign=r>=0?1:-1
          const dt=breaking?Math.max(0,g.age-k.start-u*.031):0
          const outward=still?0:sign*dt*k.rate
          const speed=dt*(still?.28:k.rate)
          const y=k.y-.734*Math.exp(-r*r*.193)
          const drop=dt*((l?3.2:1.09)-dt*10.51)
          transform.makeRotationFromEuler(rot.set(k.angle*.094+speed*.351,k.angle+speed,k.twist-outward*1.34))
          transform.scale(scale.set(k.w,k.h,k.w))
          transform.setPosition(k.x+outward,y+drop,k.z+speed*.774)
          o.setMatrixAt(i,transform)
        }
        o.instanceMatrix.needsUpdate=true
      }
    }
    if(recast){
      for(let l=0;l<2;l++){
        const o=l?teeth:basalt,b=mass[l]
        if(!o.instanceColor)continue
        for(let i=0;i<b.length;i++){
          const k=b[i],range=Math.abs(k.x-x0)
          const edge=sat((.318+pulse*.583+charge*1.261-range*.34-k.start*3)*1.95)
          if(l)vein.set(tint).lerp(spark.set(rims[z]),edge).multiply(k.cold).multiplyScalar(.689+pulse*.327+edge*.7)
          else vein.copy(k.cold).add(spark.set(tint).multiplyScalar(.185*edge))
          o.setColorAt(i,vein)
        }
        o.instanceColor.needsUpdate=true
      }
    }
    wasBreak=breaking
    lastX=g.x;lastZone=z;lastCharge=charge;lastPulse=pulse
    jewel.rotation.set(.093,t*.323+.183*charge,.057*Math.sin(t))
    jewel.material.emissiveIntensity=.602+.331*heat+charge*.862
    aura.material.opacity=.136+heat*.103+charge*.154
    flare.material.opacity=.068+heat*.135+charge*.22
    light.material.opacity=.284+heat*.16
    keys.count=g.needed
    for(let i=0;i<keys.count;i++){
      const a=(i-(g.needed-1)*.5)*(4.36/g.needed)
      const fired=i<g.bossHits,r=1.57+(fired?.117:.084)*heat
      transform.makeRotationFromEuler(rot.set(.02,t*.18+i*.862,a))
      transform.scale(scale.set(.222,fired?.67:.54,.26))
      transform.setPosition(r*Math.sin(a),-r*Math.cos(a),.671)
      keys.setMatrixAt(i,transform)
      keys.setColorAt(i,vein.set(fired?rims[z]:tint).multiplyScalar((fired?.956:.451)+.261*heat))
    }
    keys.instanceMatrix.needsUpdate=keys.instanceColor!.needsUpdate=true
  }
}
