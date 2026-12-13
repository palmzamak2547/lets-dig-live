import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Pick } from '../core/profile.ts'
import { Batch, PI, T, TAU, V, box, disposeObject, flat, glow, group, mesh, metal, pipe, ring, rng, sat, shadow, smooth, sphere } from './kit.ts'
import { pickaxe } from './tools.ts'

type HeroFrame = {
  t:number; air:number; voice:number; energy:number; ping:number; walk:number; swing:number
  hurt:number; facing:number; cheer:boolean; lost:number; twoHands:boolean; forge:boolean; billet:boolean; aimDown:boolean
}
function helmet(p:T.Object3D, bot:boolean) {
  const g=group(p)
  const shell=new Batch(),trim=new Batch(),lit=new Batch()
  if (bot) {
    const cap=new T.SphereGeometry(1,28,12,0,TAU,0,PI*.5)
    shell.add(cap,0xffb82e,0,.028,0,0,0,0,.64,.248,.374)
      .add(box(1.395,.075,.842,.04),0xffb51c,0,.018,.025)
      .add(box(1.37,.037,.805,.02),0x772c0e,0,-.026,.008)
    for(const x of [-.25,0,.25]){
      shell.add(cap,0xffcf48,x,.062,.012,0,0,0,.058,x?.19:.25,x?.355:.382)
    }
    for (const x of [-.51,-.39,.39,.51]) trim.cyl(0x754217,x,.081,.301,.03,.12,8,PI/2)
  } else {
    shell.add(new T.SphereGeometry(1,24,10,0,TAU,0,PI*.51),0xffaf1b,0,0,0,0,0,0,.342,.224,.31)
    shell.cyl(0xffc840,0,.012,0,.381,.049,24)
    trim.cyl(0x9e5021,0,-.02,0,.369,.023,24)
    shell.add(sphere(.064,.187,.319),0xffcd48,0,.064,0)
  }
  const z=bot?.385:.293
  trim.cyl(0x352521,0,.121,z,.173,.125,24,PI/2)
    .cyl(0xc77e25,0,.121,z+.058,.143,.065,24,PI/2)
    .ring(0xffd467,0,.121,z+.098,.12,.017)
  lit.add(sphere(.113,.113,.05),0xfff6be,0,.121,z+.098)
  shell.bake(g,'dull');trim.bake(g,'metal');lit.bake(g,'unlit')
  const halo=glow(g,0xffbd49,.88,0,.125,z+.156,.7)
  const spark=glow(g,0xfff4b1,.48,0,.125,z+.158,1,true)
  return {g,halo,spark}
}

function drawMonitor() {
  const c=document.createElement('canvas')
  c.width=384;c.height=220
  const ctx=c.getContext('2d')!,tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
  const mat=flat(0xffffff,{map:tex,transparent:true,alphaTest:.2,toneMapped:false,side:T.DoubleSide})
  let last=''
  function paint(f:HeroFrame,blink:boolean) {
    const danger=f.air<.3, faint=f.air<=0, hurt=f.hurt>.15
    const dizzy=f.hurt>.03 && f.hurt<.58 && !faint
    const voice=Math.round(f.voice*6)
    const key=[hurt,danger,faint,Math.round(f.air*20),voice,blink,f.cheer,f.swing>.48,faint||dizzy ? Math.floor(f.t*14) : 0].join('_')
    if (last===key) return
    last=key
    const line=(p:number[][])=>{
      ctx.beginPath()
      p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.stroke()
    }
    ctx.clearRect(0,0,c.width,c.height)
    ctx.save()
    ctx.beginPath();ctx.roundRect(0,0,384,220,32);ctx.clip()
    const bg=ctx.createLinearGradient(0,0,0,220)
    bg.addColorStop(0,hurt?'#660c25':'#0e1b2b');bg.addColorStop(.6,hurt?'#32061d':'#02070e');bg.addColorStop(1,'#071122')
    ctx.fillStyle=bg;ctx.fillRect(0,0,384,220)
    ctx.lineCap='round';ctx.lineJoin='round'
    ctx.strokeStyle='#496479';ctx.lineWidth=5;ctx.stroke()
    ctx.strokeStyle='#a7bcd4';ctx.lineWidth=6
    ctx.beginPath();ctx.moveTo(21,50);ctx.quadraticCurveTo(22,15,68,16);ctx.stroke()
    ctx.fillStyle=ctx.strokeStyle=danger||hurt?'#ff6653':'#f2fffd'
    ctx.shadowColor=danger?'#ff4433':'#83ffdc';ctx.shadowBlur=12;ctx.lineWidth=12
    for (const x of [104,280]) {
      if (dizzy) {
        ctx.lineWidth=8
        ctx.beginPath()
        for(let j=0;j<=52;j++){
          const radius=3+j*.51,angle=j*.247-f.t*18
          ctx.lineTo(x+Math.cos(angle)*radius,88+Math.sin(angle)*radius)
        }
        ctx.stroke()
        ctx.lineWidth=12
      } else if (faint||hurt) {
        line([[x-17,68],[x+17,102]]);line([[x-17,102],[x+17,68]])
      } else if(blink) line([[x-25,95],[x+25,95]])
      else if (danger) {
        ctx.beginPath();ctx.ellipse(x,87,13,23,0,0,TAU);ctx.fill()
        line([[x-21,49+(x>192?10:-9)],[x+21,49+(x>192?-9:10)]])
      } else {
        ctx.beginPath();ctx.moveTo(x-27,100);ctx.quadraticCurveTo(x,63,x+27,100);ctx.stroke()
      }
    }
    if (hurt||danger||faint) {
      line([[151,156],[171,145],[192,157],[212,145],[232,156]])
    } else {
      const size = f.voice>.01 ? 12+voice*8 : f.cheer?62:44
      ctx.beginPath();ctx.moveTo(142,124);ctx.lineTo(242,124)
      ctx.bezierCurveTo(241,124+size*1.32,143,124+size*1.32,142,124);ctx.closePath();ctx.fill()
    }
    ctx.shadowBlur=0
    if (f.air<.996) {
      ctx.fillStyle='#33404d';ctx.fillRect(84,193,216,7)
      ctx.fillStyle=danger?'#ff7059':'#4af8cb';ctx.fillRect(84,193,216*f.air,7)
    }
    if (faint) {
      const rand=rng(Math.floor(f.t*14))
      for (let i=0;i<1300;i++) {
        ctx.fillStyle='rgba(201,239,246,'+(rand()*.55)+')'
        ctx.fillRect(rand()*384,rand()*220,2+rand()*13,3)
      }
    }
    ctx.fillStyle='#090f221c'
    for(let y=0;y<220;y+=5)ctx.fillRect(0,y,384,1)
    ctx.restore()
    tex.needsUpdate=true
  }
  return {mat,paint}
}

export async function makeKubit(parent:T.Object3D) {
  const {scene}=await new GLTFLoader().loadAsync('/models/kubit.glb')
  const pivot=group(parent)
  const feet=group(pivot)
  const body=group(feet)
  body.add(scene)
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if (o instanceof T.SkinnedMesh) {
      o.frustumCulled=false
      const mat=o.material as T.MeshStandardMaterial
      mat.roughness=.82
      mat.metalness=.07
      mat.emissive.set(0x2a3540)
      mat.emissiveMap=mat.map
      mat.emissiveIntensity=.5
      mat.normalScale.set(.35,.35)
    }
  })
  const joint=(n:number)=>scene.getObjectByName('Bone_'+String(n).padStart(3,'0')) as T.Bone
  const bind = Array.from({length:32},(_,i)=>{
    const b=joint(i)
    return {b,original:b.quaternion.clone(),basis:b.parent!.getWorldQuaternion(new T.Quaternion())}
  })
  const q=new T.Quaternion(), inv=new T.Quaternion(), e=new T.Euler()
  function pose(i:number,x:number,y:number,z:number) {
    const {b,original,basis}=bind[i]
    q.setFromEuler(e.set(x,y,z,'ZXY'))
    b.quaternion.copy(inv.copy(basis).invert()).multiply(q).multiply(basis).multiply(original)
  }
  // Attach in rest coordinates, then every accessory inherits the same head transform.
  const head=group(scene)
  head.position.set(0,1.493,0)
  joint(18).attach(head)
  const monitor=drawMonitor()
  mesh(head,new T.PlaneGeometry(.964,.552),monitor.mat,0,.002,.375)
  const hat=helmet(head,true)
  hat.g.position.set(0,.382,0)
  const lamp=new T.PointLight(0xffd698,1.65,5,1.6)
  // Keep light count stable even when Kubit leaves frame. Otherwise every lit
  // shader needs a second variant the first time the shop opens.
  const bulb=group(hat.g,0,.155,.741)
  parent.add(lamp)
  const rightHand=group(scene,.675,.66,.142),leftHand=group(scene,-.675,.66,.142)
  joint(10).attach(rightHand)
  joint(14).attach(leftHand)
  const grip=group(rightHand)
  const tool=group(grip)
  let axe=pickaxe(tool), dnaKey=''
  const tank=group(scene,0,.755,-.287)
  const pack=new Batch()
  for (const x of [-.117,.117]) {
    pack.add(new T.CapsuleGeometry(.119,.33,5,12),0x317384,x,0,0)
    pack.cyl(0xc0e4e6,x,.14,0,.12,.055,12)
    pack.cyl(0xffbd42,x,-.14,0,.12,.049,12)
    pack.cyl(0xfea529,x,.25,0,.043,.074,8)
  }
  pack.bake(tank,'metal')
  joint(2).attach(tank)
  const contact=shadow(pivot,0,.018,0,1.87,.965)
  const hpos=V(), handPos=V(),worldHand = new T.Quaternion()
  // The upper arm and the forearm/glove act as two rigid links. Aim each
  // link in world space, then express the rotation in the rig's bone axes.
  const goal=V(),a=V(),b=V(),palm=V(),ray=V(),pole=V(),toward=V(),from=V()
  const delta=new T.Quaternion(),parentRotation=new T.Quaternion()
  function aim(bone:T.Bone,origin:T.Vector3,end:T.Vector3,point:T.Vector3,mix:number){
    from.subVectors(end,origin).normalize()
    toward.subVectors(point,origin).normalize()
    delta.setFromUnitVectors(from,toward)
    bone.parent!.getWorldQuaternion(parentRotation)
    delta.multiply(parentRotation).premultiply(parentRotation.invert()).multiply(bone.quaternion)
    bone.quaternion.slerp(delta,mix)
  }
  function reach(side:number,point:T.Vector3,weight:number){
    const upper=bind[side>0?12:16].b,elbow=bind[side>0?11:15].b
    const grip=side>0?rightHand:leftHand
    upper.getWorldPosition(a)
    elbow.getWorldPosition(b)
    grip.getWorldPosition(palm)
    const u=a.distanceTo(b),v=b.distanceTo(palm)
    ray.subVectors(point,a)
    const d=Math.min(u+v-.0005,Math.max(Math.abs(u-v)+.0005,ray.length()))
    ray.normalize()
    const along=(u*u+d*d-v*v)/(2*d)
    pole.set(side*.57,-1,.06).applyQuaternion(q)
    pole.addScaledVector(ray,-pole.dot(ray)).normalize()
    pole.multiplyScalar(Math.sqrt(Math.max(0,u*u-along*along))).addScaledVector(ray,along).add(a)
    aim(upper,a,b,pole,weight)
    elbow.getWorldPosition(b)
    grip.getWorldPosition(palm)
    aim(elbow,b,palm,point,weight)
  }
  const tip=()=>tool.localToWorld(hpos.fromArray(axe.userData.edge))
  function placeGrip(drop:number,z:number){
    tool.position.set(0,drop,0).applyQuaternion(tool.quaternion)
    tool.position.z+=z
  }
  function update(f:HeroFrame,pick?:Pick) {
    const id=pick ? JSON.stringify(pick.dna) : ''
    if (id!==dnaKey) {
      disposeObject(axe)
      axe=pickaxe(tool,pick?.dna)
      dnaKey=id
    }
    const t=f.t, walk=Math.sin(t*15.7)*f.walk, inhale=Math.sin(t*3.1), weary=smooth(.35,0,f.air), hit=f.hurt
    const swing=f.swing, up=Math.sin(PI*sat(swing/.36))*(1-smooth(.26,.46,swing))
    const drive=smooth(.22,.53,swing)*(1-smooth(.58,1,swing))
    const brace=f.twoHands && f.forge ? smooth(.01,.24,swing)*(1-smooth(.67,.987,swing)):0
    const recovery=Math.sin(PI*sat((swing-.45)/.55))
    const jump=f.cheer?Math.pow(Math.max(0,Math.sin(t*6.2)),2)*.255:0
    const tilt=(f.aimDown ? .18 : .09)*drive
    const sign=f.facing<0?-1:1
    const yaw=sign * ((f.walk?.63:.29) + drive*(f.forge?.023:.25))
    feet.rotation.y=yaw+sign*.537*brace
    // Swap the working hand and joint arcs. Mirroring the model reverses its chest emblem.
    const hand=sign<0?leftHand:rightHand
    if(grip.parent!==hand)hand.add(grip)
    body.position.y=.01 + .016*inhale + jump + .075*Math.abs(walk) - (f.forge?.045:.11)*drive - .06*hit - .055*weary + .062*up
    body.rotation.set(tilt - .14*up + .064*weary,sign*.1*drive,sign*(.035*inhale + .14*up - .18*drive + .14*hit + f.lost*1.35))
    body.position.x=sign*(hit*-.092 + .12*drive)
    body.position.z=brace*.227*drive
    body.position.y+=f.lost*.29
    const leg=.53*walk
    pose(6,leg,0,-.035-.085*drive)
    pose(9,-leg,0,.04+.11*up)
    pose(5,Math.max(0,-leg*.77),0,0)
    pose(8,Math.max(0,leg*.77),0,0)
    pose(1,.04*inhale+.09*weary+.07*drive,Math.sin(t*1.4)*.051,-.023*walk)
    pose(18,.055*inhale+.17*drive-.09*up+.14*weary,-(.13+.33*brace)*sign+Math.sin(t*1.66)*.11,.055*Math.sin(t*2.65)+brace*drive*.205)
    const cheer=Number(f.cheer)
    pose(sign>0?12:16,-.27+.13*walk-.25*up-.54*drive,-.08*sign,sign*(.143+1.12*up+(f.forge?.22:-.51)*drive+.76*cheer))
    pose(sign>0?11:15,-.15-.59*up-.64*drive,-.08*sign,sign*(.23+.38*up+(f.forge?.092:-.25)*drive))
    pose(sign>0?16:12,-.17-.55*walk - (f.twoHands ? .86*recovery : .25*up),f.twoHands?-.82*drive*sign:0,sign*(.24-.073*inhale-1.54*cheer-.23*drive))
    pose(sign>0?15:11,-.16-(f.twoHands?.85*drive:0),f.twoHands?-.63*drive*sign:0,sign*(.07-.29*cheer))
    body.getWorldQuaternion(q)
    if(brace>0){
      body.localToWorld(goal.set(.064*sign,1.127+.12*up,.351-.038*up))
      reach(sign,goal,brace)
    }
    hand.getWorldQuaternion(worldHand)
    grip.quaternion.copy(worldHand.invert()).multiply(q)
    tool.rotation.z=sign*(f.forge?-.246+.038*inhale+.417*up-.09*drive:-.52+.067*inhale+up*1.09-(f.aimDown?1.69:1.08)*drive+.19*cheer)
    tool.rotation.x=.19+.15*drive
    tool.rotation.y=-(.18+.36*brace)*sign
    const handle=.165*brace
    const forward=.071+(f.forge?.038:.15)*drive
    placeGrip(handle,forward)
    if(f.forge && drive>.05){
      // Keep the working edge against the actual billet even on long forged heads.
      const y=f.billet?1.994:1.86
      grip.getWorldPosition(handPos)
      for(let i=0;i<4;i++){
        const point=tip()
        const turn=(y-point.y)/Math.max(.3,point.x-handPos.x)
        tool.rotation.z+=Math.min(.248,Math.max(-.232,turn))*smooth(.1,.96,drive)
        placeGrip(handle,forward)
      }
    }
    if(brace>0){
      tool.localToWorld(goal.set(0,-.345,0))
      reach(-sign,goal,brace)
    }
    hat.halo.material.opacity=.57+f.energy*.37+up*.18
    hat.spark.material.opacity=.77+f.energy*.19
    lamp.intensity=(1.17+f.energy*.59)*(1-.64*weary)
    bulb.getWorldPosition(lamp.position)
    monitor.paint(f,t%3.47<.105)
    contact.material.opacity=.65-jump*.8
  }
  return {root:pivot,update,lamp,tip}
}

function furEgg(body:T.Group) {
  const egg = sphere(.736,.81,.597,52)
  const pos=egg.attributes.position
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)
    pos.setX(i,pos.getX(i)*(1-.107*y));pos.setZ(i,pos.getZ(i)*(1-.091*y))
  }
  egg.computeVertexNormals()
  const coat=metal(0xffeed7,.01,.89)
  coat.emissive.set(0x352310)
  mesh(body,egg,coat)
  // Five translucent shells over the egg. A stable UV noise cutout keeps the fluff anchored when it hops.
  const shells=new T.InstancedMesh(egg,new T.ShaderMaterial({
    vertexShader:`varying vec2 vUv; varying float shell; varying vec3 vNormal;
    void main(){
      shell=float(gl_InstanceID+1)/5.;
      vUv=uv;vNormal=normalize(normalMatrix*normal);
      vec3 p=position+normal*(.032*shell);p.y-=shell*shell*.014;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec2 vUv; varying float shell; varying vec3 vNormal;
    float noise(vec2 p) {vec3 p3=fract(p.xyx*.1031); p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    void main(){
      float n=noise(floor(vUv*vec2(650.,350.)));if(n<.28+shell*.66)discard;
      float l=clamp(dot(normalize(vNormal),vec3(-.49,.65,.54))*.5+.48,.0,1.);
      vec3 c=mix(vec3(.58,.423,.393),vec3(1.,.956,.83),l)+vec3(.06*shell);
      gl_FragColor=vec4(c,.106+.03*l);
      #include <colorspace_fragment>
    }`,transparent:true,depthWrite:false,
  }),5)
  shells.frustumCulled=false
  body.add(shells)
}

function glassDisc(body:T.Group,s:number) {
  const root=group(body,s*.685,.195,-.108)
  root.rotation.y=s*.94
  root.rotation.z=-s*.12
  const glass=new T.MeshPhysicalMaterial({color:0xcaefff,metalness:.18,roughness:.14,clearcoat:1,
    iridescence:1,iridescenceIOR:1.41,iridescenceThicknessMinimum:180,iridescenceThicknessMaximum:510,transparent:true,opacity:.47,depthWrite:false})
  mesh(root,sphere(.473,.509,.128,32),glass)
  const face=new T.ShaderMaterial({
    uniforms:{pulse:{value:0},t:{value:0},energy:{value:0}},
    vertexShader:`varying vec2 uvp;void main() { uvp=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 uvp;uniform float pulse; uniform float t;uniform float energy;
    void main(){
      float r=length(uvp);
      float h=atan(uvp.y,uvp.x);
      float a=h+2.5*sin(r*3.2)-t*.62+energy;
      vec3 milk=.72+.28*cos(vec3(.25,3.71,1.85)+a);
      float wave=sin(31.4*r-t*1.5-energy*3.-pulse*4.);
      vec3 color=mix(vec3(.035,.149,.32),milk,clamp(.38+.17*wave+.12*sin(h)+energy*.26+.19*pulse,.0,1.));
      color+=vec3(.11,.32,.51)*(smoothstep(.77,.97,wave)+smoothstep(.85,.99,r));
      color+=vec3(.78,.95,1.)*(.6+.39*energy)*smoothstep(.96,.998,sin(h+1.18))*smoothstep(.38,.54,r);
      gl_FragColor=vec4(color,.93);
      #include <colorspace_fragment>
    }`,side:T.DoubleSide,transparent:true,depthWrite:false})
  const lens=mesh(root,new T.CircleGeometry(.469,48),face,0,0,.096)
  lens.scale.y=1.071
  const rim=metal(0xc7fbff,.48,.24)
  mesh(root,ring(.477,.027,40),rim,0,0,.071).scale.y=1.071
  const halos=[.128,.238,.345,.435].map((r,i)=>{
    const m=flat(i%2===0?0xc1fdff:0xfbe3ff,{transparent:true,opacity:.65,depthWrite:false})
    return mesh(root,ring(r,.012,32),m,0,0,.134-i*.006)
  })
  const halo=glow(root,0x60ebff,1.81,0,0,.184,.29)
  const update=(f:HeroFrame)=>{
    const strength=Math.max(f.energy*.8,f.voice)
    face.uniforms.t.value=f.t
    face.uniforms.energy.value=strength
    face.uniforms.pulse.value=f.ping
    root.rotation.y=s*(.93+.1*Math.sin(f.t*2.4)+.12*f.voice)
    root.scale.setScalar(1+.09*f.ping+.041*strength)
    halo.material.opacity=.095+.48*f.voice+.7*f.ping
    halos.forEach((o,i)=>{
      const v=1+.043*Math.sin(f.t*4.2-i*1.51)*(.5+3*strength)+f.ping*.29
      o.scale.set(v,v*1.071,1)
      o.material.opacity=.5+strength*.28+.16*Math.sin(f.t*6-i)
    })
  }
  return {lens,update}
}

export function makeEcho(parent:T.Object3D) {
  const pivot=group(parent), center=group(pivot)
  const body=group(center,0,.972,0)
  furEgg(body)
  const handMat=metal(0xffedd7,.005,.83)
  const ink=metal(0x160f17,.06,.35)
  const eyeLids=group(body)
  const discs=[glassDisc(body,-1),glassDisc(body,1)]
  const eyes=[-1,1].map(s=>{
    const g=group(eyeLids,s*.138,.112,.588)
    g.rotation.y=s*.13
    mesh(g,new T.CapsuleGeometry(.065,.284,6,12),ink)
    mesh(g,sphere(.019,.035,.016,8),flat(0xfffaf3),-.016,.125,.057)
    return g
  })
  const mouth=group(body,0,-.171,.598)
  mesh(mouth,pipe([[-.105,0,0],[-.066,-.046,.01],[0,-.062,.018],[.067,-.046,.01],[.105,0,0]],.019,12),ink)
  const inside=mesh(mouth,sphere(.079,.042,.029),ink,0,-.04,.004)
  const hat=helmet(body,false)
  hat.g.position.set(0,.767,.056)
  hat.g.rotation.x=.14
  const arms=[-1,1].map(s=>{
    const g=group(body,s*.589,-.192,.078)
    mesh(g,sphere(.15,.149,.273),handMat,s*.104,.01,.18)
    const foot = mesh(center,sphere(.201,.139,.274),handMat,s*.286,.151,.127)
    return {g,foot}
  })
  const grip=group(arms[1].g,.15,.053,.37)
  const axe=pickaxe(grip)
  axe.scale.setScalar(.76)
  shadow(pivot,0,.019,0,2.06,.995,.67)
  function update(f:HeroFrame) {
    const t=f.t, breath=Math.sin(t*3.81)
    const working=f.swing>0
    const drive=smooth(.26,.49,f.swing)*(1-smooth(.55,.98,f.swing))
    const lift=Math.sin(PI*sat(f.swing/.33))
    const joy=f.cheer || f.ping>.02
    const bounce=(joy?.205:.039)*Math.pow(Math.max(0,Math.sin(t*(joy?7:3.8))),2)
    center.position.y=.024+bounce+.014*breath-.041*drive+.052*lift
    center.rotation.y=f.facing*(.33+.081*Math.sin(t*2.14))
    body.scale.y=1+.031*breath-.067*drive+.043*lift
    body.rotation.z=.061*Math.sin(t*2.9)+.124*lift-.144*drive
    body.rotation.x=.04*Math.sin(t*3.17)+.15*drive-.061*f.voice
    const shut=(t+.8)%3.13<.107 || f.hurt>.5
    eyes.forEach((g,i)=>{
      g.scale.y=shut?.113:joy?.81:1
      const s=i?1:-1
      arms[i].g.rotation.z=s*((joy?.55:-.18)+.11*breath)
      arms[i].g.rotation.x=working && i ? -.62*lift+.68*drive : -.18-f.voice*.3-.32*Number(joy)
      arms[i].foot.position.z=.127+.137*f.walk*s*Math.sin(t*10)
    })
    grip.rotation.z=.49+1.23*lift-2.07*drive
    grip.position.y=.033+.21*lift-.11*drive
    axe.visible=working
    axe.scale.setScalar(.76*smooth(.001,.086,f.swing)*(1-smooth(.84,1,f.swing)))
    inside.scale.y=.07+2.43*f.voice
    inside.visible=f.voice>.035
    mouth.scale.y=1+f.voice*.52
    hat.halo.material.opacity=.5+.27*f.voice
    discs.forEach(d=>d.update(f))
  }
  return {root:pivot,update,heads:discs.map(d=>d.lens)}
}
