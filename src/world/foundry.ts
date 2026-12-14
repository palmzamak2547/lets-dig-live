import { Batch,C,PI,T,TAU,V,atmosphere,box,cyl,glow,group,mesh,pipe,polygon,rng,sat,shadow,sphere } from './kit.ts'

import { pennants } from './pennants.ts'
import { mineralMaterial } from './stone.ts'

const gold=0xe99745, brass=0x956039, iron=0x23303e, dark=0x101925, fire=0xffb43c, hot=0xffed96, blue=0x83ffec

export function sky(parent:T.Object3D,far:number,top:number,bottom:number,bloom:number) {
  const shader=new T.ShaderMaterial({
    uniforms:{top:{value:C(top)},base:{value:C(bottom)},shine:{value:C(bloom)}},
    vertexShader:`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 top;uniform vec3 base;uniform vec3 shine;varying vec2 vUv;
    void main(){
      vec2 d=(vUv-vec2(.5,.47))*vec2(2.,1.4);
      vec3 c=mix(base,top,smoothstep(.20,.82,vUv.y));
      c+=shine*exp(-dot(d,d)*14.);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,depthWrite:false,
  })
  const o=mesh(parent,new T.PlaneGeometry(130,96),shader,0,4,-far)
  o.renderOrder=-10
  return o
}

export function gear(b:Batch,x:number,y:number,z:number,r:number,hue:number,teeth=20) {
  b.ring(hue,x,y,z,r*.86,r*.105,0,0,0,teeth*2)
    .ring(hue,x,y,z,r*.61,r*.038)
    .cyl(hue,x,y,z,r*.27,r*.32,14,PI/2)
    .cyl(dark,x,y,z+.04*r,r*.14,r*.34,12,PI/2)
  for(let i=0;i<teeth;i++) {
    const a=TAU*i/teeth
    b.box(hue,x+r*Math.cos(a),y+r*Math.sin(a),z,r*.21,r*2.95/teeth,r*.13,a)
    if (i%4===0)b.box(hue,x+r*.48*Math.cos(a),y+r*.48*Math.sin(a),z,r*.75,r*.12,r*.1,a)
  }
}

export function chain(b:Batch,x:number,y:number,z:number,len:number,size=.19) {
  const shape=new T.TorusGeometry(size*.53,size*.144,4,8).scale(.85,1.29,1)
  for(let i=0;i<Math.ceil(len/size);i++) b.add(shape,0x2a2626,x,y+i*size,z,0,(i%2?.97:.1))
}

const profile=[[.03,1.535],[.29,1.535],[.36,1.49],[.45,1.33],[.49,1.18],[.52,1.1],[.57,.66],[.67,.39],[.78,.236],[1,.084],[1,0],[.908,-.032],[.847,.08],[.695,.211],[.554,.41],[.44,.69],[.417,1.07],[.236,1.35],[0,1.351]]
const mouldings=[[.033,.998,.036],[.135,.93,.016],[.26,.772,.019],[.398,.683,.012],[.687,.575,.018],[1.15,.512,.035],[1.44,.389,.016]]
export function bell(b:Batch,l:Batch,x:number,y:number,z:number,r:number,body=0x654332,rim=0xb66a32,light=0xffb049,detail=false) {
  const shape=new T.LatheGeometry(profile.map(([xx,yy])=>new T.Vector2(xx,yy)),detail?64:26)
  b.add(shape,body,x,y,z,0,0,0,r,r,r)
  for (const [height,radius,thickness] of mouldings) {
    b.ring(rim,x,y+height*r,z,r*radius,r*thickness,PI/2,0,0,detail?64:26)
  }
  b.cyl(rim,x,y+1.57*r,z,r*.325,.1*r)
  b.ring(rim,x,y+1.729*r,z,.158*r,.042*r)
  if(!detail) {
    b.cyl(body,x,y+.35*r,z,r*.073,r*.88,10)
    b.add(sphere(r*.15,r*.202,r*.15,12),rim,x,y-.117*r,z)
  }
  l.ring(light,x,y+.003*r,z,.905*r,.014*r,PI/2,0,0,detail?72:32)
  l.ring(light,x,y+.258*r,z,.784*r,.005*r,PI/2,0,0,detail?72:28)
  if (!detail) return
  for(let i=0;i<72;i++) {
    const a=TAU*i/72, s=Math.sin(a),c=Math.cos(a)
    const h=.038+.02*(i%2)+.044*Math.abs(Math.sin(a*7))
    b.box(rim,x+s*.641*r,y+.52*r,z+c*.641*r,r*.014,r*h,r*.021,0,a,-.3)
    if(i%6===0)b.box(rim,x+s*.793*r,y+.227*r,z+c*.793*r,r*.063,r*.063,r*.033,PI/4,a)
  }
}
function grandBell(parent:T.Object3D) {
  const shell=group(parent,0,3.34,-9.3)
  shell.rotation.set(-.107,0,-.098)
  const b=new Batch(), l=new Batch()
  bell(b,l,0,0,0,6.7,0x77462c,0xc48245,0xffbf66,true)
  // Trace the outer wall and its raised rings. Taper from a chip at the
  // lip into fine, unlit hairlines, keeping the light on the bronze.
  const surface=(x:number,y:number)=>{
    const h=y/6.7,i=profile.findIndex(([,v])=>v<=h)
    const [a,top]=profile[i-1],[c,bottom]=profile[i]
    let radius=a+(c-a)*(top-h)/(top-bottom)
    for(const [mid,r,t] of mouldings){
      if(Math.abs(h-mid)<t)radius=Math.max(radius,r+Math.sqrt(t*t-(mid-h)**2))
    }
    return [x,y,Math.sqrt((6.7*radius)**2-x*x)+.012]
  }
  function fissure(points:number[][],thick:number){
    let p=surface(points[0][0],points[0][1])
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[u,v]=points[i],steps=Math.ceil((v-y)/.046)
      for(let j=1;j<=steps;j++){
        const t=j/steps,q=surface(x+(u-x)*t,y+(v-y)*t)
        const w=thick*(1-.86*(i-1+t)/(points.length-1))
        b.beam(0x291615,p,q,w,w,4)
        p=q
      }
    }
  }
  fissure([[1.18,0],[1.25,.31],[1.12,.42],[1.11,.68],[.92,.86],[.99,1.01],[.84,1.34],[.9,1.44],[.73,1.79],[.76,1.94],[.63,2.33]],.047)
  fissure([[.99,1.01],[1.16,1.24],[1.24,1.29],[1.29,1.54]],.024)
  mesh(shell,b.geom(),mineralMaterial(false))
  l.bake(shell,'unlit')
  const clapper=group(shell,0,3.76,0),weight=new Batch(),trim=new Batch()
  weight.cyl(0x4f3032,0,-1.81,0,.187,4.27,14)
  weight.add(sphere(.778,.921,.778,22),0x88522d,0,-3.981,0)
  for(const [y,r,h] of [[-3.04,.368,.178],[-3.163,.479,.106],[-3.832,.797,.1],[-4.072,.804,.12],[-4.622,.547,.152]]){
    weight.cyl(0xde9247,0,y,0,r,h,20)
  }
  trim.cyl(0xffb046,0,-3.946,0,.789,.074,24)
  for(let i=0;i<8;i++){
    const a=TAU*i/8
    weight.box(0x381c20,.751*Math.sin(a),-3.949,.751*Math.cos(a),.283,.283,.097,PI/4,a)
    trim.box(0xffda87,.817*Math.sin(a),-3.949,.817*Math.cos(a),.121,.121,.056,PI/4,a)
  }
  weight.bake(clapper,'metal')
  trim.bake(clapper,'unlit')
  return {shell,clapper}
}

export const PRESS_DROP=.52

export function anvil(parent:T.Object3D) {
  const root=group(parent)
  const b=new Batch(), steel=new Batch(), shine=new Batch()
  b.cyl(dark,0,.102,0,1.66,.204,12)
    .cyl(brass,0,.25,0,1.543,.132,12)
    .cyl(iron,0,.355,0,1.47,.16,12)
    .cyl(0x4f3f3a,0,.475,0,1.32,.132,12)
  shine.ring(fire,0,.282,0,1.521,.022,PI/2)
  for(let i=0;i<12;i++){
    const a=(i+.5)*TAU/12
    for (const side of [-1,1]) b.box(gold,Math.sin(a)*1.486,.255,Math.cos(a)*1.486,.093,.28,.068,side*.51,a)
    b.cyl(0x27222c,Math.sin(a)*1.142,.536,Math.cos(a)*1.142,.077,.047,6)
  }
  const ironShape=[[-1.01,0],[1.01,0],[1.01,.13],[.651,.27],[.564,.51],[.718,.71],[1.153,.818],[1.21,1.09],[-1.17,1.09],[-1.17,.788],[-.69,.69],[-.517,.47],[-.628,.268],[-1.01,.118]]
  steel.add(polygon(ironShape,1.059,.055),0x364456,0,.586,0)
  steel.add(box(2.66,.22,1.37,.071),0x77858e,0,1.727,0)
  steel.add(box(2.63,.077,1.375,.035),0xd4c9a5,0,1.806,0)
  steel.add(polygon([[1.15,1.021],[2.108,1.142],[2.02,1.036],[1.49,.747],[1.15,.726]],.76,.036),0x839198,0,.58,0)
  steel.add(box(2.225,.165,1.302,.039),0x333b4b,0,.657,0)
  b.add(box(2.51,.102,1.248,.026),gold,0,1.565,0)
  b.add(box(2.21,.062,1.32,.021),gold,0,.742,0)
  for(const s of [-1,1]){
    b.add(box(.19,.661,1.256,.025),brass,s*.603,1.13,0,0,0,s*.181)
    b.add(box(.095,.65,1.266,.02),gold,s*.646,1.13,0,0,0,s*.185)
    b.cyl(gold,s*.938,1.466,.574,.058,.077,8,PI/2)
    b.cyl(gold,s*.915,.679,.651,.041,.029,8,PI/2)
  }
  b.add(box(.606,.606,.106,.04),gold,0,1.139,.616,0,0,PI/4)
  b.add(box(.512,.512,.105,.026),0x10272c,0,1.139,.668,0,0,PI/4)
  const icon=[-2,-1,0,1,2]
  for (const i of icon) shine.box(blue,.082*i,1.139,.732,.039,.405-.147*Math.abs(i),.024)
  shine.add(box(2.186,.017,.23,.023),hot,0,1.85,0)
  mesh(root,b.geom(),mineralMaterial(false)).castShadow=true
  mesh(root,steel.geom(),mineralMaterial(false)).castShadow=true
  shine.bake(root,'unlit')
  glow(root,0x34ffdf,1.048,0,1.139,.822,.47)
  const flare=glow(root,0xff782b,3.2,0,1.883,.217,.51)
  flare.scale.y=.71
  const pool=glow(root,0xffb938,2.11,0,1.903,.295,.34)
  shadow(root,0,.009,0,5.37,4,.98)
  return {root,flare,pool}
}

// Hollow, tapered tongues share one draw call per bowl. Their roots dip
// just inside the coals. Only the rising part bends, in both horizontal axes.
function tongues(){
  const vertices:number[]=[],coords:number[]=[],faces:number[]=[]
  const steps=8,rows=8
  for(const [lane,cx,cz,width,height] of [[0,0,0,.61,2.28],[1,-.345,.105,.282,1.42],[2,.353,-.156,.251,1.64]]){
    for(let row=0;row<=rows;row++){
      const h=row/rows
      const radius=width*(.91+.126*Math.sin(h*TAU))*Math.pow(1-h,.765)
      const first=vertices.length/3
      for(let i=0;i<steps;i++){
        const a=i*TAU/steps
        vertices.push(cx+radius*Math.sin(a),h*height-.018,cz+radius*Math.cos(a))
        coords.push(lane,h)
        if(row===rows)continue
        const j=first+i,k=first+(i+1)%steps
        faces.push(j,k,j+steps)
        if(row<rows-1)faces.push(k,k+steps,j+steps)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geo.setIndex(faces)
  return geo
}
export function flame(parent:T.Object3D,x:number,y:number,z:number,r:number) {
  const heat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},off:{value:x+z}},
    vertexShader:`varying float burn;
    uniform float clock,off;
    void main(){
      float h=uv.y,t=clock*4.1+off+uv.x*2.35;
      vec3 p=position;
      float surge=sin(9.*h-t*1.27);
      p.xz+=h*vec2(.189*surge+.097*cos(14.*h-t*1.8),.198*sin(7.*h-t));
      p.y+=h*(.139*sin(t*1.8)+.094*surge);
      burn=h+.178*uv.x+.085*surge+.094*abs(position.x);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying float burn;
    void main(){
      vec3 c=mix(vec3(1.55,1.1,.35),vec3(1.,.345,.026),smoothstep(.05,.54,burn));
      c=mix(c,vec3(1.,.084,.008),smoothstep(.38,.93,burn));
      gl_FragColor=vec4(c,1.-smoothstep(.37,1.08,burn));
      #include <colorspace_fragment>
    }`,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  })
  const m=mesh(parent,tongues(),heat,x,y,z)
  m.scale.setScalar(r)
  const h=glow(parent,0xff6c15,r*7,x,y+.51*r,z+.05,.62)
  return (t:number)=>{
    heat.uniforms.clock.value=t
    h.material.opacity=.51+.043*Math.sin(t*8.8+z)+.034*Math.cos(t*17+x)
  }
}

export function foundry() {
  const root=new T.Group(), rand=rng(733)
  sky(root,48,0x091327,0x8e321d,0x883916)
  const bell=grandBell(root)
  const cloth=pennants(root)
  const lamps:T.Object3D[]=[]
  const b=new Batch(),l=new Batch(),floor=new Batch(), trim=new Batch(), silhouettes=new Batch()
  const gears:T.Group[]=[],fires:((t:number)=>void)[]=[]
  const jewel=anvil(root)
  const blank=new Batch()
  blank.add(box(1.62,.118,.312,.03),0xe95e0e,0,1.915,.297)
  blank.add(box(1.413,.077,.255,.025),0xffd267,0,1.9555,.293)
  for(let i=-2;i<=2;i++)blank.box(0xffcb73,.25*i,1.924,.458,.093,.03,.018)
  const billet=blank.bake(root,'unlit')
  billet.position.set(-.316,0,.213)
  const smith=group(root,-2.294,0,.592)
  const lift=new Batch()
  lift.cyl(0x372934,0,.313,0,.613,.626,14)
    .cyl(0xba7138,0,.116,0,.78,.125,14)
    .cyl(0x59485a,0,.58,0,.778,.139,14)
    .cyl(0xd59143,0,.688,0,.789,.078,14)
    .cyl(0x303442,0,.746,0,.75,.078,14)
  for(let i=0;i<14;i++){
    const a=TAU*i/14
    lift.box(0xa0633a,.603*Math.sin(a),.337,.603*Math.cos(a),.162,.384,.146,0,a)
  }
  mesh(smith,lift.geom(),mineralMaterial(false)).castShadow=true
  l.ring(0xff9c4f,-2.294,.48,.592,.631,.024,PI/2)
  shadow(root,-2.294,.006,.592,2.37,1.85,.92)
  for(const s of [-1,1]){
    for(let i=0;i<6;i++) {
      const x=s*(1.96+i*2.61), z=-20+i*.53
      silhouettes.box(0x302636,x,5,z,1.06,29,1.34)
      silhouettes.box(0x50404a,x,4,z+.75,.548,22,.32)
      l.box(0xf49743,x+.855*s,4,z,.116,22,.37)
      l.box(0xffdb89,x+1.71*s,2,z,.067,19,.43)
      silhouettes.add(pipe([[x,4,z],[x,6,z],[x+s*.5,7.95,z],[x+s*1.304,8.6,z],[x+s*2.11,7.95,z],[x+s*2.61,6,z],[x+s*2.61,4,z]],.203,16),0x423745)
    }
    for(let i=0;i<3;i++){
      const x=(6.1+i*2.26)*s,z=-1.4-i*3.93
      b.cyl(0x243440,x,4,z,.741,17,10)
      for(const y of [-1,.2,4.4,5,7]) {
        b.cyl(0x714831,x,y,z,.945,.35,10)
          .cyl(0xb47739,x,y+.132,z,.951,.068,10)
      }
      b.cyl(brass,x-s*.565,3.7,z+.54,.097,14,8)
      b.cyl(0x1c1b28,x-s*1.157,4.7,z+.14,.21,18,10)
      trim.add(pipe([[x-s*1.16,2.51,z+.14],[x-s*1.272,3.8,z+.14],[x-s*2.411,4.3,z+.14],[x-s*2.59,7.67,z+.14]],.12,16),brass)
      l.box(0xffb048,x-s*.185,2.5,z+.767,.081,2.72,.035)
    }
    const spinner=group(root,s*4.85,1.19,-5.91)
    const parts=new Batch()
    gear(parts,0,0,0,2.37,0x74442e,28)
    parts.bake(spinner,'metal')
    gears.push(spinner)
    for(const [x,y,z,r] of [[3.24,.48,-4.51,.91],[6.1,3.2,-7.28,1.46],[1.83,-.53,-3.32,.56]])gear(b,x*s,y,z,r,0x5b4133)
    for (const [x,y,z] of [[4.23,2.924,-.73],[3.51,3.93,-1.15],[6.88,3.81,1.27],[2.21,4.7,-1.61]]) {
      const swings=x===4.23
      const pivot=swings?group(root,x*s,y+7,z):root
      if(swings)lamps.push(pivot)
      const ironwork=swings?new Batch():b, lens=swings?new Batch():l
      const xx=swings?0:x*s,yy=swings?-7:y,zz=swings?0:z
      chain(ironwork,xx,yy,zz,7)
      ironwork.cyl(dark,xx,yy,zz,.221,.17,8)
      ironwork.cyl(gold,xx,yy-.496,zz,.205,.147,8)
      lens.cyl(hot,xx,yy-.263,zz,.137,.397,8)
      for(const k of [-1,1])ironwork.cyl(brass,xx+k*.129,yy-.242,zz+.09,.022,.443,6)
      glow(pivot,0xff862a,1.88,xx,yy-.257,zz+.162,.47)
      if(swings){ironwork.bake(pivot,'metal');lens.bake(pivot,'unlit')}
    }
    for(const [x,y,z,r] of [[4.947,.912,.729,.55],[4.391,.648,-1.535,.39],[3.64,1.631,-3.54,.322],[5.56,2.345,-3.513,.355]]) {
      b.cyl(iron,x*s,y-.9,z,.19,1.7,10)
      b.add(cyl(r,r*.464,.32,10),0x8e5d3d,x*s,y-.178,z)
      b.cyl(gold,x*s,y-.058,z,r*1.04,.06,10)
      l.cyl(0xff7731,x*s,y,z,r*.958,.045,10)
      fires.push(flame(root,x*s,y,z,r*1.46))
      shadow(root,x*s,.013,z,1.72,1.03)
    }
    for(const x of [1.54,3.1,4.63,6.17]) {
      const xx=x*s
      b.cyl(iron,xx,.52,-2.65,.073,1.47,9)
      b.cyl(brass,xx,1.085,-2.65,.136,.126,9)
      b.cyl(gold,xx,1.28,-2.65,.105,.083,8)
    }
    for (const y of [.41,.981]) {
      b.beam(brass,[1.54*s,y,-2.65],[6.39*s,y,-2.65],.051)
      b.beam(gold,[6.23*s,y+.44,-2.65],[7.4*s,y+.44,1.5],.064)
    }
    atmosphere(root,0xffbc70,V(s*3.41,9,-3.81),V(-s*.1,-1,-3.28),2.76,.18)
    atmosphere(root,0x4cdbe1,V(s*7.21,7,.41),V(s*3.83,-1,0),2.81,.103)
    glow(root,0xff8334,11,s*2.51,1.45,-11,.42)
    for(let i=0;i<12;i++) {
      const x=(5+rand()*6.1)*s,z=rand()*5-1,y=rand()*1.14-.48
      b.add(new T.DodecahedronGeometry(1,0),0x222632,x,y,z,rand(),rand(),rand(),.57,.44,.61)
    }
  }
  b.box(iron,0,-1.55,-.04,19,2.66,6.36)
  const stone=box(1.23,.237,.871,.039)
  for(let i=-8;i<=8;i++) for(let k=-3;k<=3;k++) {
    const x=1.25*(i+k%2*.5),z=k*.891
    floor.add(stone,C(0x424554).multiplyScalar(.7+rand()*.52),x,-.126,z)
  }
  for(const z of [-2.29,2.498,2.617]) {
    trim.box(0x95602f,0,.016,z,18,.029,.094)
    l.box(0xe79643,0,.032,z,16,.008,.018)
  }
  for(const r of [1.92,2.01,2.78,2.818]) trim.ring(0xb17842,0,.008,0,r,.022,PI/2,0,0,72)
  for(let i=0;i<36;i++) {
    const a=TAU*i/36,x=Math.cos(a),z=Math.sin(a)
    trim.box(0xa16d46,x*2.531,.013,z*2.531,i%3?.138:.32,.022,.053,0,-a)
    if(i%3===0)l.box(fire,x*2.157,.02,z*2.157,.128,.021,.081,0,-a)
  }
  b.box(0x14232f,0,-.46,3.066,19,.296,.392)
  trim.box(0x945739,0,-.301,3.156,19,.112,.341)
  l.box(0xff8e2b,0,-.615,3.185,19,.049,.223)
  for(let i=-10;i<=10;i++) trim.box(0x694028,i*.92,-.816,3.13,.24,1.571,.23,0)
  for(const x of [-5.465,5.465]) {
    const coal=group(root,x,-.022,2.869)
    const lumps=new Batch()
    for(let i=0;i<17;i++)lumps.add(new T.DodecahedronGeometry(.23+rand()*.43),0x1c2230,rand()*1.83-.83,rand()*.42-.1,rand(),rand(),rand(),rand())
    lumps.bake(coal)
  }
  for (const bld of [b,silhouettes,floor]) bld.bake(root)
  mesh(root,trim.geom(),mineralMaterial(false))
  l.bake(root,'unlit')
  const flash=glow(root,0xffd16a,2.91,0,1.917,.902,0,true)
  const glare=glow(root,0xffaf4d,9,0,2.143,0,0)
  return {root,contact(tip:T.Vector3) {
    // Both light sources sit just in front of the working edge.
    flash.position.set(tip.x,tip.y,tip.z+.074)
    glare.position.copy(flash.position)
  },update(t:number,pulse:number,anvilHit:number,heat:number,tuning:boolean,forged:boolean){
    cloth.value=t
    // The lift retracts beneath the display and is back at its calibrated
    // striking height whenever the smith is present.
    jewel.root.position.y=forged?-PRESS_DROP:0
    for(let i=0;i<lamps.length;i++){
      lamps[i].rotation.z=.013*Math.sin(t*1.18+i*2.4)+.004*Math.cos(t*.66+1.51*i)
      lamps[i].rotation.x=.008*Math.cos(t*1.153+i*.541)
    }
    bell.shell.rotation.z=-.098+.017*Math.sin(t*.481)
    bell.clapper.rotation.z=(forged?-.883:-.39)+.163*Math.sin(t*1.732)+anvilHit*.041
    billet.visible=tuning
    billet.material.color.setRGB(1.318,.37+.574*heat+.42*anvilHit,.194+.34*heat+.42*anvilHit)
    billet.scale.x=.632+.438*heat
    fires.forEach(f=>f(t))
    gears[0].rotation.z=t*.051
    gears[1].rotation.z=t*-.047
    flash.material.opacity=anvilHit*1.074
    glare.material.opacity=anvilHit*.42+heat*.11
    jewel.pool.material.opacity=.27+.097*pulse+heat*.425+anvilHit*.513
    jewel.flare.material.opacity=sat(.49+heat*.31+anvilHit+.14*Math.sin(t*3))
  }}
}
