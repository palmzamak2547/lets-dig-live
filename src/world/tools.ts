import { mountAura } from './aura.ts'
import { ORES, hash, stats, type DNA } from '../core/dna.ts'
import { Batch,C,PI,T,TAU,box,cyl,group,polygon,sphere } from './kit.ts'

export function presentTool(plinth:T.Group,item:T.Group,spin:number,grow:number,accent:number,exhibit?:number) {
  plinth.position.set(0,2.3+.512*grow+.048*Math.sin(spin*2.23)+accent,.703)
  item.rotation.set(.218+.124*Math.cos(spin),.325*Math.sin(spin*1.093)+TAU*(1-grow),-.671+.138*Math.sin(spin*1.413)-accent)
  item.scale.setScalar(exhibit===undefined ? 1.101+.749*grow : exhibit===2 ? 1.529 : 1.681)
}

/** Origin is the grip. The head is a separate forged profile for each imprint. */
export function pickaxe(parent:T.Object3D, dna?:DNA,display=false) {
  const mount = group(parent), steel=new Batch(), fire=new Batch(), fittings=new Batch()
  const spec = dna ? stats(dna) : null
  const gold = dna ? [0xad917b,0xfbb551,0xf9c060,0xffda83,0xffe8a8][dna.grade-1] : 0xf2ad50
  const colors=dna?dna.alloy.map((n,i)=>n>0?i:-1).filter(i=>i!==-1):[]
  const tint = spec?.tint ?? 0x75ffc7
  const roll = spec?.roll ?? 5
  const r = (i:number) => hash(roll + 521*i) / 4294967296
  const scale = .94 + (dna ? .074 * dna.grade : 0)
  const tip = (.51 + r(0)*.2)*scale
  const rise = .045 + (dna ? r(1)*.15 : 0)
  const lift = (.15 + r(2)*.13)*scale
  const h = .615 + (spec ? .03 + .09 * r(4) : 0)
  mount.userData.edge = [tip,h-lift,0]
  const metalColor = dna ? C(tint).lerp(C(0xd7e6ee),.6) : C(0xbacbd2)
  steel.add(cyl(.043,.056,h+.385,10),dna ? 0x4f2f30 : 0x9b5428,0,(h-.385)/2,0)
  for (let i=0;i<8;i++) steel.cyl(i%2 ? 0x4f2e2c:0x321e20,0,-.305+i*.062,0,.058,.055,10,0,.09)
  for (const y of [-.38,-.32,.158,h-.19,h-.11,h+.085]) fittings.cyl(gold,0,y,0,.065,.04,10)
  if (spec) fire.cyl(tint,0,.17+(h-.36)/2,0,.046,h-.36,10)
  if(dna?.form===1){
    const end=tip+.116
    mount.userData.edge=[end,h,0]
    steel.cyl(0x2e3747,-.096,h,0,.19,.49,12,0,PI/2)
    fittings.cyl(gold,-.302,h,0,.213,.065,12,0,PI/2)
    for(let n=0;n<5;n++){
      const step=(end-.087)/5
      const r=.211*(1-n/5),x=.087+(n+.5)*step
      steel.add(cyl(r,r*.46,step+.02,9),metalColor,x,h,0,.111+n*.232,0,PI/2)
      fire.cyl(ORES[colors[n%colors.length]].hue,x-step*.42,h,0,r*.95,.029,9,0,PI/2)
    }
    for(let i=0;i<4;i++)fire.box(tint,-.181,h-.102+i*.062,.18,.084,.024,.026)
    fittings.cyl(gold,.092,h,0,.223,.079,12,0,PI/2)
  } else if(dna?.form===2){
    const half=tip*.737
    mount.userData.edge=[half+.046,h-.199,0]
    steel.add(box(half*1.95,.396,.325,.033),0x293449,0,h,0)
    for(const sign of [-1,1]){
      steel.add(box(.157,.474,.411,.049),metalColor,sign*(half-.02),h,0)
      fittings.add(box(.051,.421,.362,.017),gold,sign*(half-.136),h,0)
      fire.box(tint,sign*(half-.02),h,.214,.104,.312,.027)
      for(let i=0;i<3;i++)fire.box(ORES[colors[i%colors.length]].hue,sign*(.11+i*.048),h,.174,.024,.256-i*.05,.025)
    }
  } else for(const sign of [-1,1]) {
    const long = sign===1 || spec?.trait!=='purity'
    const t = long ? tip : tip*.77
    const points = [[.018,.066],[.22*scale,.046+rise*.22],[t*.76,-.045-rise*.23],[t,-lift],[t*.72,-.108-rise*.5],[.2*scale,-.068],[.025,-.075]]
    if (!long) { points[2]=[t,.05];points[3]=[t+.052,-.14];points[4]=[t*.75,-.13] }
    steel.add(polygon(points.map(([x,y])=>[sign*x,y]),.103,.016),metalColor,0,h,0)
    const stripe=[[.09,.022],[.24*scale,.005],[t*.75,-.07-rise*.3],[t-.035,-lift+.015],[t*.73,-.09-rise*.35],[.21*scale,-.046],[.09,-.04]]
    if (long) for(const z of [-1,1]) {
      fire.add(polygon(stripe.map(([x,y])=>[sign*x,y]),.003),spec ? tint : 0xf0fbff,0,h,.069*z)
    }
    if (spec) {
      const n = Math.max(1,Math.min(4,Math.ceil((dna!.grade + colors.length)/2)))
      for (let i=0;i<n;i++) {
        const hue=ORES[colors[(i + (sign>0 ? 0 : 1))%colors.length]].hue
        const x=sign*(.109+i*.067)
        const len=.175 + r(i+7)*.16 - i*.036
        steel.add(new T.OctahedronGeometry(1),hue,x,h+.04-i*.019,0,.1,0,-sign*(.29+.17*i),.064,len,.064)
        fire.add(new T.OctahedronGeometry(1),hue,x,h+.048-i*.019,.019,.1,.4,-sign*(.29+.17*i),.039,len*.9,.052)
      }
    }
  }
  steel.add(box(.202,.24,.166,.03),0x384252,0,h,0)
  fittings.add(box(.14,.14,.188,.014),gold,0,h,0,0,0,PI/4)
  for (const z of [-1,1]) fire.add(new T.OctahedronGeometry(.078),tint,0,h,.109*z,0,.15,0,1,1,.7)
  if (spec) {
    fittings.cyl(gold,0,-.396,0,.077,.071,8)
    fire.add(new T.OctahedronGeometry(.095),tint,0,-.458,0,0,0,0,.81,1.14,.81)
    for (let i=0;i<dna!.grade;i++) fittings.add(sphere(.015,.014,.016,6),0xffe4aa,0,h-.23-i*.051,.046)
  }
  const head=steel.bake(mount,'dull')
  head.castShadow=true
  // The forging edge is the lower forward rim, including the bevel and
  // depth of the head. Measure it once instead of aiming the centre plane.
  const vertices=head.geometry.getAttribute('position')
  let support=-Infinity
  const rim=[0,0,0]
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i)
    if(x<.15)continue
    const down=dna?.form===2 ? x*.18-y*1.05+z*.56 : x*.66-y*.65+z*.56
    if(down>support){support=down;rim[0]=x;rim[1]=y;rim[2]=z}
  }
  mount.userData.forgeEdge=rim
  fittings.bake(mount,'metal').castShadow=true
  fire.bake(mount,'unlit')
  if (dna) mountAura(mount,dna,h,display)
  return mount
}
