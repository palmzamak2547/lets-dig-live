import { breath, SHADES, type Monster } from '../core/shades.ts'
import { Batch,PI,TAU,T,cyl,group,pipe,polygon,sphere } from './kit.ts'

const ink=0x000004, edge=0x201d36, ivory=0xfffee6, shell=0x0e0920
const eyes=(g:Batch,x:number,y:number,z:number,hue=ivory)=>{
  for(const s of [-1,1])g.add(sphere(.074,.036,.026,9),hue,s*x,y,z,0,0,s*.53)
}

// Two hinged panels, two tails and feathered antennae. The negative space
// between wings stays visible through all phases of the stroke.
function moth(parent:T.Group){
  const root=group(parent)
  const core=new Batch(),wings:T.Object3D[]=[]
  core.add(sphere(.156,.337,.19,12),ink)
  for(const s of [-1,1]){
    const lobe=group(root,s*.121,.072,-.02),b=new Batch()
    b.add(polygon([[0,0],[.272*s,.31],[.68*s,.42],[.58*s,.078],[.29*s,-.097],[.169*s,-.118]],.083,.017),ink)
    b.add(polygon([[0,0],[.41*s,-.12],[.37*s,-.341],[.145*s,-.53]],.052,.017),shell)
    b.add(polygon([[.154*s,.072],[.479*s,.284],[.389*s,.11]],.02),0x574160,0,0,.061)
    b.ring(0xf09de6,s*.382,.156,.074,.091,.016)
    b.beam(0xc391de,[s*.14,-.143,.05],[s*.23,-.316,.052],.021,.006)
    b.bake(lobe,'unlit')
    wings.push(lobe)
    core.add(pipe([[s*.055,.28,0],[s*.08,.408,0],[s*.186,.438,.001]],.021,7,5),ink)
    core.add(new T.OctahedronGeometry(.032),ivory,s*.181,.438,.001)
  }
  eyes(core,.071,.123,.18)
  core.bake(root,'unlit')
  return {root,act(t:number){
    wings.forEach((w,k)=>{w.rotation.y=(k?1:-1)*(.204+.513*Math.sin(t*15.32));w.rotation.z=(k?1:-1)*Math.cos(t*15.32)*.14})
  }}
}

function ray(parent:T.Group){
  const root=group(parent),b=new Batch()
  const head=group(root)
  b.add(polygon([[0,.351],[.228,.19],[.962,.061],[.521,-.251],[.43,-.104],[0,-.32],[-.43,-.104],[-.521,-.251],[-.962,.061],[-.228,.19]],.19,.04),ink)
  for(const s of [-1,1]){
    b.add(cyl(.002,.108,.373,4),ink,.198*s,.32,.04,0,0,s*.161)
    b.add(polygon([[.333*s,.023],[.73*s,.014],[.373*s,-.06]],.021),0xff7834,0,0,.14)
    b.add(new T.OctahedronGeometry(.058),0xffd779,s*.51,-.086,.149)
  }
  b.add(sphere(.29,.232,.217,11),ink)
  eyes(b,.126,.016,.218)
  b.bake(head,'unlit')
  const whip=group(root,0,-.17,-.074),tendril=new Batch()
  tendril.add(pipe([[0,0,0],[.047,-.343,.052],[-.137,-.58,.031],[-.087,-.861,.053]],.038,12,5),shell)
  tendril.add(new T.OctahedronGeometry(.084),0xff9764,-.087,-.873,.053,0,0,0,.79,1.69,1)
  tendril.bake(whip,'unlit')
  return {root,act(t:number,b:number){
    whip.rotation.z=Math.sin(t*7.2)*.42
    head.rotation.x=.307*Math.sin(t*5.271)
    head.scale.x=1+.18*Math.sin(PI*b)
    head.scale.y=.838+.322*b
  }}
}

function carillon(parent:T.Group){
  const root=group(parent),b=new Batch(),spokes=new Batch(),wheel=group(root,0,0,-.067)
  for(let i=0;i<10;i++){
    const a=i*TAU/10,x=Math.sin(a),y=Math.cos(a)
    spokes.box(ink,x*.43,y*.43,0,.158,.274,.23,-a)
    spokes.box(0xffab5f,x*.532,y*.532,.128,.108,.042,.038,-a)
  }
  spokes.ring(shell,0,0,0,.414,.089)
  spokes.bake(wheel,'unlit')
  b.add(sphere(.442,.442,.201,15),ink)
  b.ring(edge,0,0,.126,.377,.045)
  b.add(cyl(.109,.282,.349,8),shell,0,.084,.205)
  b.cyl(ink,0,-.109,.21,.298,.07,12)
  b.add(new T.OctahedronGeometry(.081),0xffbf7a,0,-.198,.255)
  eyes(b,.085,.043,.441)
  b.bake(root,'unlit')
  return {root,act(t:number){
    wheel.rotation.z=-2.377*t
    root.rotation.z=.195*Math.sin(t*5.236)
  }}
}

function swimmer(parent:T.Group){
  const root=group(parent),b=new Batch(),tentacles:T.Group[]=[]
  b.add(sphere(.379,.323,.26,13),ink,0,.149)
  b.add(cyl(.263,.411,.156,9),ink,0,.089,0)
  b.ring(0x7f83c9,0,.021,0,.381,.016,PI*.5)
  for(let k=-2;k<=2;k++){
    const strand=group(root,.133*k,.036,.002)
    const line=new Batch()
    line.add(pipe([[0,0,0],[.031*k,-.13,0],[.008*k,-.288,.063],[.059*k,-.599+.057*Math.abs(k),.025]],.052,11,5),shell)
    line.add(new T.OctahedronGeometry(.072),k%2===0?0x7688df:edge,.059*k,-.599+.057*Math.abs(k),.029,0,0,0,.617,1.538,.61)
    line.bake(strand,'unlit')
    tentacles.push(strand)
    if(k%2===0)b.add(sphere(.045,.078,.027,9),ivory,k*.082,.176,.27)
  }
  b.bake(root,'unlit')
  return {root,act(t:number){
    tentacles.forEach((strand,i)=>{strand.rotation.z=.291*Math.sin(t*5.25+i*.633);strand.scale.y=.943+.107*Math.cos(t*6.41+i)})
  }}
}

function choir(parent:T.Group){
  const root=group(parent),rays=group(root,0,0,-.04),masks:T.Group[]=[]
  const crown=new Batch()
  for(let i=0;i<15;i++){
    const a=i*TAU/15
    crown.add(cyl(.001,.109,i%3?.202:.436,4),i%3?shell:ink,Math.sin(a)*.462,Math.cos(a)*.462,0,0,0,-a)
    crown.add(new T.OctahedronGeometry(i%3?.017:.044),i%3?0x8782b5:0xa7c7ff,.528*Math.sin(a),.528*Math.cos(a),.114)
  }
  crown.ring(edge,0,0,.025,.445,.074)
  crown.bake(rays,'unlit')
  for(const i of [-1,0,1]){
    const face=group(root,i*.358,i===0?.049:-.098,i===0?.276:.111)
    const mask=new Batch()
    mask.add(sphere(.259,.341,.147,12),ink)
    mask.add(polygon([[-.178,.119],[0,.042],[.178,.119],[.124,-.095],[0,-.216],[-.124,-.095]],.018),shell,0,.025,.148)
    eyes(mask,.083,.055,.17,0xe2f9ff)
    mask.add(sphere(.033,.049,.024,8),i?0x7e81dc:0xffedc3,0,-.086,.171)
    mask.bake(face,'unlit')
    masks.push(face)
  }
  return {root,act(t:number,b:number){
    rays.rotation.z=t*1.423
    rays.scale.setScalar(.91+.195*Math.sin(PI*b))
    masks.forEach((m,i)=>{
      m.position.y=(i===1?.091:-.138)+.059*Math.sin(t*6.513+i*1.88)
      m.position.x=(i-1)*(.32+.131*Math.sin(PI*b))
      m.rotation.z=(i-1)*-.286
    })
  }}
}

export function shoal(parent:T.Group){
  const cast=[moth(parent),ray(parent),carillon(parent),swimmer(parent),choir(parent)]
  for(const c of cast)c.root.visible=false
  return (m:Monster,time:number,t:number,stun:boolean,still:boolean)=>{
    const def=SHADES[m.kind]
    for(let i=0;i<cast.length;i++){
      const creature=cast[i]
      creature.root.visible=i+1===m.kind && (stun||time-m.born>.49)
      if(!creature.root.visible)continue
      const b=still?.42:breath(m,time)
      creature.act(still?0:stun?.014*Math.sin(t*4):t,b)
      creature.root.scale.setScalar(def.size*(stun?.89:1))
      creature.root.rotation.y=stun?.114:0
    }
  }
}
