import { rigBytes } from './rigs.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Pick } from '../core/profile.ts'
import { Batch, PI, T, TAU, box, disposeObject, flat, glow, group, mesh, metal, pipe, ring, rng, shadow, smooth, sphere } from './kit.ts'
import { pickaxe } from './tools.ts'
import { moveAura } from './aura.ts'

import type { HeroFrame } from './motion/perform.ts'
import { KubitRig } from './motion/bot.ts'
import { EchoRig } from './motion/echo.ts'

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
  // Seat the optical barrel on the brim. Every ring and the glow share
  // its axis, even when the helmet tilts towards the workbench.
  const z=bot?.385:.293, r=bot?.143:.12, y=(bot?.055:.036)+r
  trim.cyl(0x49322b,0,y,z,r,.134,32,PI/2)
    .cyl(0xdf9536,0,y,z+.063,.938*r,.054,32,PI/2)
    .cyl(0x4c3025,0,y,z+.091,.816*r,.017,32,PI/2)
    .ring(0xffd467,0,y,z+.093,.861*r,.061*r)
  lit.add(sphere(.714*r,.714*r,.024,32),0xffb947,0,y,z+.099)
    .add(sphere(.568*r,.568*r,.025,28),0xffe396,0,y,z+.106)
    .add(sphere(.394*r,.394*r,.019,24),0xfff5cf,0,y,z+.117)
  shell.bake(g,'dull');trim.bake(g,'metal');lit.bake(g,'unlit')
  const halo=glow(g,0xffbb55,4.5*r,0,y,z+.138,.2)
  return {g,halo,y}
}

function drawMonitor() {
  const c=document.createElement('canvas')
  c.width=384;c.height=220
  const ctx=c.getContext('2d')!,tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
  const mat=flat(0xffffff,{map:tex,transparent:true,alphaTest:.2,toneMapped:false,side:T.DoubleSide})
  let last=-1
  function paint(f:HeroFrame,blink:boolean) {
    const danger=f.air<.3, faint=f.air<=0, hurt=f.hurt>.15
    const dizzy=f.hurt>.03 && f.hurt<.58 && !faint
    const voice=Math.round(f.voice*6)
    const effort=f.swing>.274 && f.swing<.731
    const attentive=effort || f.phase==='forge'||f.phase==='fire'||f.phase==='shop'||f.phase==='mine'
    const glance=attentive?Math.round((f.look??f.facing*.63)*4):0
    const key=Number(hurt)+2*Number(danger)+4*Number(faint)+8*Number(blink)+16*Number(f.cheer)+
      32*Math.round(f.air*20)+1024*voice+8192*(glance+4+9*Number(attentive)+18*Number(effort))+
      524288*(faint||dizzy ? 1+Math.floor(f.t*14) : 0)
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
      } else if(attentive&&!f.cheer) {
        const u=x+glance*3, v=effort?93:85
        ctx.beginPath();ctx.ellipse(u,v,15,effort?14:23,0,0,TAU);ctx.fill()
        if(effort) {
          const dir=x>192?1:-1
          ctx.lineWidth=9
          line([[u-21*dir,68],[u+17*dir,53]])
          ctx.lineWidth=12
        }
      } else {
        ctx.beginPath();ctx.moveTo(x-27,100);ctx.quadraticCurveTo(x,63,x+27,100);ctx.stroke()
      }
    }
    if (hurt||danger||faint) {
      line([[151,156],[171,145],[192,157],[212,145],[232,156]])
    } else {
      const size = f.voice>.01 ? 12+voice*8 : f.cheer?62:effort?18:44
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
  const {scene,animations}=await new GLTFLoader().parseAsync(await rigBytes('kubit'),'')
  const pivot=group(parent)
  const rig=new KubitRig(pivot,scene,animations)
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
  const joint=(n:number)=>rig.joint(n)
  // The skinned mittens are almost black under the furnace backlight.
  // Split the knuckles and thumb into curved, contrasting armour plates.
  for(const side of [-1,1]) {
    const glove=new Batch()
    const pad=box(.164,.055,.091,.022)
    for(const i of [-1,0,1]) {
      glove.add(pad,i?0x537087:0x7595a4,.041*side,-.022+.065*i,.035-.014*i*i,0,.42*side,.084*side)
    }
    glove.add(box(.086,.137,.099,.035),0x46647a,-side*.074,.03,.039,0,-side*.29,-side*.56)
    glove.add(box(.077,.046,.091,.017),0xffb339,-side*.093,.06,.049,0,-side*.29,-side*.56)
    glove.bake(side>0?rig.positive:rig.negative,'dull')
  }
  // Attach in rest coordinates, then every accessory inherits the same head transform.
  const head=group(scene)
  head.position.set(0,1.493,0)
  joint(18).attach(head)
  const monitor=drawMonitor()
  mesh(head,new T.PlaneGeometry(.964,.552),monitor.mat,0,.002,.375)
  const receivers=group(head)
  const casing=new Batch()
  for(const side of [-1,1]){
    casing.add(box(.048,.181,.241,.018),0x474d56,side*.753,0,.094)
    for(let i=0;i<3;i++) casing.box(i===1?0xa2e8d5:0x22272c,side*.777,-.041+.041*i,.094,.011,.014,.153)
  }
  casing.bake(receivers,'dull')
  const hat=helmet(head,true)
  hat.g.position.set(0,.382,0)
  const lamp=new T.PointLight(0xffd698,1.65,5,1.6)
  // Keep light count stable even when Kubit leaves frame. Otherwise every lit
  // shader needs a second variant the first time the shop opens.
  const bulb=group(hat.g,0,hat.y,.741)
  parent.add(lamp)
  let axe=pickaxe(rig.tool), current:Pick['dna']|undefined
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
  let settle=0,velocity=0,servo=0,drift=0
  function update(f:HeroFrame,pick?:Pick) {
    if (pick?.dna!==current) {
      disposeObject(axe)
      current=pick?.dna
      axe=pickaxe(rig.tool,current)
    }
    moveAura(axe,f.motion===false?0:f.t)
    rig.update(f,current?.form??0,f.forge?axe.userData.forgeEdge:axe.userData.edge)
    const weary=smooth(.35,0,f.air), dt=Math.min(.085,rig.motion.dt)
    const goal=f.motion===false?0:rig.lift*.052-.08*smooth(.29,.53,f.swing)*(1-smooth(.59,.87,f.swing))
    const d=settle-goal, k=velocity+28*d, e=Math.exp(-28*dt)
    settle=goal+(d+k*dt)*e
    velocity=(velocity-28*k*dt)*e
    if (f.preview || f.motion===false) {settle=goal;velocity=0}
    const step=rig.motion.stride*.021*Math.sin(TAU*rig.motion.phase)
    const load=goal+step, delta=servo-load, force=drift+19*delta, decay=Math.exp(-19*dt)
    servo=load+(delta+force*dt)*decay
    drift=(drift-19*force*dt)*decay
    if (f.preview || f.motion===false) {servo=load;drift=0}
    receivers.rotation.z=(servo-load)*.29*rig.side
    receivers.position.z=servo*.32
    hat.g.rotation.x=settle
    hat.g.rotation.z=.27*settle*rig.side
    hat.halo.material.opacity=.19+f.energy*.11+rig.lift*.055
    lamp.intensity=(1.17+f.energy*.59)*(1-.64*weary)
    bulb.getWorldPosition(lamp.position)
    monitor.paint(f,f.motion!==false && !f.swing && (f.t+.297*Math.sin(f.t*.763))%3.47<.105)
    contact.material.opacity=.65-rig.jump*.8
  }
  return {root:pivot,update,lamp,contact,tip:()=>rig.tip()}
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
    uniforms:{follow:{value:0}},
    vertexShader:`varying vec2 vUv; varying float shell; varying vec3 vNormal;
    uniform float follow;
    void main(){
      shell=float(gl_InstanceID+1)/5.;
      vUv=uv;vNormal=normalize(normalMatrix*normal);
      vec3 p=position+normal*(.032*shell);p.y-=shell*shell*(.014+.018*follow);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec2 vUv; varying float shell; varying vec3 vNormal;
    float noise(vec2 p) {vec3 p3=fract(p.xyx*.1031); p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    void main(){
      float n=noise(floor(vUv*vec2(650.,350.)));if(n<.28+shell*.66)discard;
      vec3 N=normalize(vNormal);
      float l=clamp(dot(N,vec3(-.49,.65,.54))*.5+.48,.0,1.);
      float rim=pow(1.-abs(N.z),2.1)*(.54+.46*N.y);
      vec3 sheen=mix(vec3(.264,.73,1.),vec3(1.,.58,.167),N.x*.5+.5);
      vec3 c=mix(vec3(.58,.423,.393),vec3(1.,.956,.83),l)+vec3(.06*shell);
      gl_FragColor=vec4(c+.86*sheen*rim,.105+.03*l+rim*.18);
      #include <colorspace_fragment>
    }`,transparent:true,depthWrite:false,
  }),5)
  shells.frustumCulled=false
  body.add(shells)
  return shells.material.uniforms.follow
}

function glassDisc(body:T.Group,s:number) {
  // The cushion may compress into the fur, but the front plate and rim
  // remain in front of the coat across the full flex of the receiver.
  const rest=.34, yaw=.856
  const root=group(body,s*.767,rest,.173)
  root.rotation.y=s*yaw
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
      color+=vec3(.24,.075,.25)*(1.-smoothstep(.07,.56,r));
      color+=vec3(.11,.32,.51)*(smoothstep(.77,.97,wave)+smoothstep(.85,.99,r));
      color+=vec3(.78,.95,1.)*(.6+.39*energy)*smoothstep(.96,.998,sin(h+1.18))*smoothstep(.38,.54,r);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,side:T.DoubleSide})
  const lens=mesh(root,new T.CircleGeometry(.469,48),face,0,0,.096)
  lens.scale.y=1.071
  const cuff=new Batch()
  cuff.add(sphere(.422,.451,.18,28),0x5c4a58,0,0,-.076)
    .add(ring(.46,.048,40),0x8b889c,0,0,.007,0,0,0,1,1.071)
    .add(ring(.477,.027,40),0xc7fbff,0,0,.079,0,0,0,1,1.071)
  cuff.bake(root,'metal')
  const halos=[.128,.238,.345,.435].map((r,i)=>{
    const m=flat(i%2===0?0xc1fdff:0xfbe3ff,{transparent:true,opacity:.65,depthWrite:false})
    return mesh(root,ring(r,.012,32),m,0,0,.134-i*.006)
  })
  const halo=glow(root,0x60ebff,1.81,0,0,.184,.29)
  const update=(f:HeroFrame,follow:number)=>{
    const strength=Math.max(f.energy*.8,f.voice)
    const t=f.motion===false?0:f.t
    face.uniforms.t.value=t
    face.uniforms.energy.value=strength
    face.uniforms.pulse.value=f.ping
    root.rotation.y=s*(yaw+.047*Math.sin(t*2.4)+.035*f.voice)
    root.rotation.z=-s*(.12+follow*.05)
    root.position.y=rest-follow*.032
    root.scale.setScalar(.795*(1+.05*f.ping+.03*strength))
    halo.material.opacity=.095+.48*f.voice+.7*f.ping
    halos.forEach((o,i)=>{
      const v=1+.043*Math.sin(t*4.2-i*1.51)*(.5+3*strength)+f.ping*.29
      o.scale.set(v,v*1.071,1)
      o.material.opacity=.5+strength*.28+.16*Math.sin(t*6-i)
    })
  }
  return {lens,update}
}

export function makeEcho(parent:T.Object3D) {
  const pivot=group(parent), center=group(pivot)
  const body=group(center,0,.972,0)
  const coat=furEgg(body)
  const handMat=metal(0xffedd7,.005,.83)
  const ink=metal(0x160f17,.06,.35)
  const eyeLids=group(body)
  const squint=group(body)
  const lashes=new Batch()
  for (const s of [-1,1]) for (const tilt of [-1,1]) {
    lashes.add(new T.CapsuleGeometry(.024,.16,4,8),0x160f17,s*.138,.112,.612,0,s*.13,tilt*.777)
  }
  lashes.bake(squint,'dull')
  squint.visible=false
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
    mesh(g,sphere(.151,.149,.263),handMat,0,0,.171)
    const foot=mesh(center,sphere(.201,.139,.274),handMat,s*.286,.14,.127)
    return {g,foot}
  })
  const grip=group(center)
  let axe=pickaxe(grip),current:Pick['dna']|undefined
  const tipPoint=new T.Vector3()
  grip.visible=false
  const shade=shadow(pivot,0,.019,0,2.06,.995,.67)
  let rig:EchoRig|undefined
  const ready=rigBytes('echo-motion').then(buffer=>new GLTFLoader().parseAsync(buffer,'')).then(({scene,animations})=>{
    rig=new EchoRig(pivot,scene,animations)
  })
  function update(f:HeroFrame,pick?:Pick) {
    if (!rig) return
    if (current!==pick?.dna) {
      disposeObject(axe)
      current=pick?.dna
      axe=pickaxe(grip,current)
    }
    moveAura(axe,f.motion===false?0:f.t)
    rig.update(f,center,body,arms,grip,axe.userData.edge)
    coat.value=rig.follow
    const t=f.t, joy=f.cheer || f.ping>.02
    const shut=f.motion!==false && (t+.8+.197*Math.sin(t*1.8))%3.13<.107 || f.hurt>.5
    const tired=f.preview==='tired'||f.lost>.098
    squint.visible=f.lost>.42||f.hurt>.086
    eyeLids.visible=!squint.visible
    const look=f.look??f.facing*.27
    for(let i=0;i<2;i++) {
      eyes[i].scale.y=shut?.113:tired?.48:joy?.81:1
      eyes[i].position.x=(i?.138:-.138)+look*.016
      discs[i].update(f,rig.follow)
    }
    hat.g.rotation.x=.14+rig.follow*.045
    hat.g.position.y=.767-rig.follow*.016
    inside.scale.y=.07+2.43*f.voice
    inside.visible=f.voice>.035
    mouth.scale.y=1+f.voice*.52
    mouth.rotation.z=tired||squint.visible?PI:0
    mouth.position.y=tired||squint.visible?-.221:-.171
    hat.halo.material.opacity=.16+.084*f.voice
    shade.material.opacity=.67-rig.hop*.96
  }
  return {root:pivot,update,ready,heads:discs.map(d=>d.lens),tip:()=>grip.localToWorld(tipPoint.fromArray(axe.userData.edge))}
}
