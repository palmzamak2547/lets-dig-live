import { T, C, V, TAU, gradientTexture,rng,sat } from './kit.ts'

export class Motes {
  budget=1
  private root=new T.Group()
  private dust:T.Points<T.BufferGeometry,T.ShaderMaterial>
  private fire:T.InstancedMesh
  private grit:T.InstancedMesh
  private sparks=Array.from({length:300},()=>({
    pos:V(),speed:V(),gravity:0,hue:C(0xffffff),time:0,life:0,size:0,chip:false,seed:0,
  }))
  private matrix=new T.Matrix4()
  private rot=new T.Euler()
  private scl=V()
  private shade=C(0xffffff)
  private next=0
  private cloud:T.InstancedMesh
  private vapour=Array.from({length:96},()=>({pos:V(),velocity:V(),age:1,life:0,size:0,angle:0,hue:C(0xffffff),hot:false}))
  private mist=0
  private rand=rng(73)
  constructor(parent:T.Scene) {
    parent.add(this.root)
    const cloud = new T.BufferGeometry(),positions:number[]=[],scales:number[]=[]
    for(let i=0;i<790;i++) {
      positions.push((this.rand()-.5)*23,(this.rand()-.5)*15,this.rand()*13-8)
      scales.push(.21+this.rand()*.84)
    }
    cloud.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    cloud.setAttribute('weight',new T.Float32BufferAttribute(scales,1))
    const material=new T.ShaderMaterial({
      uniforms:{time:{value:0},offset:{value:0},tint:{value:C(0xffd283)},size:{value:1},activity:{value:0},
        map:{value:gradientTexture('star')}},
      vertexShader:`uniform float time;uniform float offset;uniform float size;uniform float activity;
      attribute float weight;varying float power;
      void main(){
        vec3 v=position; v.y=mod(position.y+time*(.21+weight*.69),15.)-7.5+offset;
        v.x+=sin(position.y*26.+time*weight)*.53;
        vec4 mv=modelViewMatrix*vec4(v,1.);
        gl_Position=projectionMatrix*mv;
        power=weight*(.62+.41*sin(time*2.55+position.x*13.))*(.84+activity*.47);
        gl_PointSize=(1.9+4.7*power)*size*clamp(12./-mv.z,.5,1.4);
      }`,
      fragmentShader:`uniform vec3 tint;uniform sampler2D map; varying float power;
      void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(tint,power*a);
      #include <colorspace_fragment>
      }`,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    })
    this.dust=new T.Points(cloud,material)
    this.dust.frustumCulled=false
    this.root.add(this.dust)
    // Soft irregular banks of steam, each with its own curl and lifetime.
    const vapour=new T.MeshBasicMaterial({map:gradientTexture('shade'),transparent:true,depthWrite:false})
    vapour.customProgramCacheKey=()=> 'silt'
    vapour.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 vMist; varying float vFade;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvMist=position.xy; vFade=instanceMatrix[2].z;')
      s.fragmentShader='varying vec2 vMist; varying float vFade;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float w=sin(vMist.x*18.+vMist.y*7.)*cos(vMist.y*15.-vMist.x*12.);
        diffuseColor.a*=vFade*(.8+.2*w);
      `)
    }
    this.cloud=new T.InstancedMesh(new T.PlaneGeometry(),vapour,this.vapour.length)
    this.cloud.renderOrder=3
    this.cloud.frustumCulled=false
    this.cloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.cloud.setColorAt(0,this.shade)
    this.cloud.count=0
    this.root.add(this.cloud)
    this.fire=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({blending:T.AdditiveBlending,depthWrite:false,transparent:true}),300)
    this.grit=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshLambertMaterial({flatShading:true}),300)
    for(const m of [this.fire,this.grit]){
      m.frustumCulled=false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.setColorAt(0,C(0xffffff))
      m.count=0
      this.root.add(m)
    }
  }
  burst(x:number,y:number,z:number,hue:T.ColorRepresentation,count:number,force:number,stone=false) {
    count=Math.ceil(count*this.budget)
    for(let i=0;i<count;i++) {
      const a=this.sparks[this.next++%this.sparks.length], rand=this.rand
      const angle=TAU*rand(),power=.27+rand()*.84
      a.pos.set(x,y,z)
      a.speed.set(Math.cos(angle)*power*force,(Math.abs(Math.sin(angle))*.84+.33+rand()*.57)*power*force,(rand()-.35)*force*.85)
      a.chip=stone && rand()>.51
      a.time=a.life=(rand()*.6+.21)*(a.chip?.92:1)
      a.hue.set(a.chip?0x374b59:hue).lerp(this.shade.set(0xfff5ce),rand()*(a.chip?.13:.69))
      a.seed=rand()
      a.gravity=Math.max(7.4,force*(2.17+rand()*.938))*(a.chip?1.83:1.24)
      a.size=(a.chip?.037:.009)+rand()*(a.chip?.062:.015)
    }
  }
  silt(x:number,y:number,z:number,hue:T.ColorRepresentation,count:number,hot=false){
    count=Math.ceil(count*this.budget)
    for(let i=0;i<count;i++){
      const s=this.vapour[this.mist++%this.vapour.length],r=this.rand
      const side=i%2?1:-1
      s.pos.set(x+(hot?side*(.216+r()*.51):(r()-.5)*.56),y+(r()-.5)*.2,z+r()*.35)
      s.velocity.set(hot?side*(.477+r()*1.236):(r()-.5)*.858,hot?1.26+r()*2.43:.21+r()*.74,r()*.57)
      s.age=0;s.life=(hot?1.04:.56)+r()*.67
      s.hot=hot
      s.size=(hot?.873:.711)+r()*(hot?1.246:.831)
      s.angle=r()*TAU
      s.hue.set(hot?0xc9e6de:0x736963).lerp(this.shade.set(hue),r()*(hot?.18:.24))
    }
  }
  clear(){
    for (const s of this.vapour)s.age=s.life
    for (const s of this.sparks)s.time=0
  }
  update(t:number,dt:number,y:number,cave:boolean,w:number,energy:number,reduced:boolean){
    const u=this.dust.material.uniforms
    u.time.value=t
    u.offset.value=y
    u.size.value=w/1600
    u.activity.value=energy
    u.tint.value.set(cave?0x86eae8:0xffc168)
    this.dust.geometry.setDrawRange(0,reduced?148:Math.min(770,Math.max(234,Math.floor(w*.482))))
    this.cloud.count=0
    for(const p of this.vapour){
      if(p.age>=p.life)continue
      p.age+=dt
      const u=sat(p.age/p.life)
      p.velocity.y-=(p.hot?.88:1.53)*dt
      p.velocity.x+=(Math.cos(p.angle+u*4.4)*.87-p.velocity.x)*dt
      p.pos.addScaledVector(p.velocity,dt)
      const k=p.size*(.17+Math.sqrt(u))*(reduced?.66:1)
      const fade=Math.min(1,u*12)*(1-u)*(1-u)*(p.hot?.385:.38)
      this.rot.set(0,0,p.angle+u*1.27)
      this.scl.set(k*(p.hot?.96:1.46),k*(p.hot?1.29:.71),fade)
      this.matrix.makeRotationFromEuler(this.rot).scale(this.scl).setPosition(p.pos)
      this.cloud.setMatrixAt(this.cloud.count,this.matrix)
      this.cloud.setColorAt(this.cloud.count++,p.hue)
    }
    if(this.cloud.count){
      this.cloud.instanceMatrix.needsUpdate=true
      this.cloud.instanceColor!.needsUpdate=true
    }
    this.fire.count=this.grit.count=0
    for(const s of this.sparks){
      if(s.time<=0)continue
      s.time-=dt
      const life=sat(s.time/s.life)
      const drag=1/(1+dt*(s.chip?.94:1.36))
      s.speed.multiplyScalar(drag)
      s.speed.y-=s.gravity*dt
      s.pos.addScaledVector(s.speed,dt)
      const k=s.size*sat(life*3)*(reduced?.58:1)
      if(s.chip) {
        const spin=s.seed*32+s.time*13
        this.rot.set(spin*.59,spin*1.78,spin)
        this.scl.set(k,k*.66,k*1.18)
      } else {
        this.rot.set(0,0,Math.atan2(s.speed.y,s.speed.x))
        this.scl.set(k*(1.4+s.speed.length()*.36),k*.59,k*.63)
      }
      this.matrix.makeRotationFromEuler(this.rot).scale(this.scl).setPosition(s.pos)
      const m=s.chip?this.grit:this.fire
      m.setMatrixAt(m.count,this.matrix)
      this.shade.copy(s.hue)
      if(!s.chip){
        this.shade.g*=.32+.68*life
        this.shade.b*=.073+.927*life*life
        this.shade.multiplyScalar(life*(1.057+life*2.36))
      }
      m.setColorAt(m.count++,this.shade)
    }
    for(const m of [this.grit,this.fire]){
      m.instanceMatrix.needsUpdate=true
      m.instanceColor!.needsUpdate=true
    }
  }
}
