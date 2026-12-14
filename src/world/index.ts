import { at, BRASS_END, CHIME_END, EMPTY, SEALS, stratumAt } from '../core/mine.ts'
import { CLIMB, DigGame, type GameEvent, type Phase } from '../core/game.ts'
import { fresh } from '../core/profile.ts'
import { DRIVE } from '../core/contact.ts'
import { BEAT, beatError } from '../core/beat.ts'
import { ORES, clamp, stats, sum, type DNA } from '../core/dna.ts'
import type { Speaker } from '../core/lines.ts'
import { brassDeeps, cavern, SHOP_X } from './cavern.ts'
import { stillBell } from './deep.ts'
import { awakening } from './awakening.ts'
import { surfaceReady } from './stone.ts'
import { Reflections } from './reflections.ts'
import { KeyShadow } from './sun.ts'
import { Film } from './film.ts'
import { canvasExtent,tierNames,type FramePolicy } from '../ui/device.ts'
import { crucible } from './crucible.ts'
import { foundry } from './foundry.ts'
import { geodeModel } from './geode.ts'
import type { HeroFrame } from './motion/perform.ts'
import { makeEcho, makeKubit } from './heroes.ts'
import { T, V, damp, disposeObject, glow, group, sat, smooth } from './kit.ts'
import { Motes } from './motes.ts'
import { pickaxe, presentTool } from './tools.ts'
import { moveAura } from './aura.ts'

export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra'
export type Look = { motion: boolean; flash: boolean; shake: boolean; quality:Quality; colour?:boolean }
export type Meter = { starting?:boolean; level:number; voiceLevel:number; speaking:Speaker|null }
const GOLD=0xffb448
// At this point in a normal swing the teeth have reached the steel.
const ANVIL_CONTACT=.056
const X=V()
const pingLight=new T.Color(0x68ffdf)
const strikesLens=[8.491,6.836,9.624,11.494]
const openingLight=[0,.117,.218,.409]
const heroFrame=():HeroFrame=>({
  t:0,air:1,voice:0,energy:0,ping:0,walk:0,swing:0,hurt:0,facing:1,cheer:false,lost:0,
  twoHands:false,forge:false,billet:false,aimDown:false,
})

export class World {
  readonly renderer:T.WebGLRenderer
  readonly scene=new T.Scene()
  readonly camera=new T.PerspectiveCamera(34,16/9,.08,130)
  private reflections=new Reflections(this.scene)
  private film:Film
  private shadows:KeyShadow
  private halo=new T.HemisphereLight(0xeafaff,0xd69b69,1.34)
  private sun=new T.DirectionalLight(0xffdfb1,1.96)
  private rim=new T.DirectionalLight(0x6fe2ff,2.31)
  private key=new T.PointLight(0xff7d2a,33,14,1.77)
  private fill=new T.PointLight(0x5ab6ff,14,12,1.8)
  private impact=new T.PointLight(0xffba41,0,6,1.7)
  private fog=new T.FogExp2(0x1f1d32,.048)
  private geode=geodeModel(this.scene)
  private camp!:ReturnType<typeof foundry>
  private pot=crucible(this.scene)
  private mine!:ReturnType<typeof cavern>
  private other!:ReturnType<typeof brassDeeps>
  private silent!:ReturnType<typeof stillBell>
  private echo=makeEcho(this.scene)
  private bot!:Awaited<ReturnType<typeof makeKubit>>
  private fx:Motes
  exhibit?:DNA
  private lastStrum=-Infinity
  strum(time=-Infinity){this.lastStrum=time}
  private plinth=group(this.scene)
  private itemGroup=group(this.plinth)
  private axe?:T.Group
  private shown?:DNA
  private performer=heroFrame()
  private helper=heroFrame()
  private firefly=glow(this.plinth,GOLD,3,0,0,-.55,.48)
  private shard=glow(this.plinth,0xfff4af,.672,.49,.51,.4,.41,true)
  private orbit=group(this.scene)
  private sigil=awakening(this.orbit)
  private pulseRings:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>[]=[]
  private shake=0
  private lightning=0
  private punch=0
  private freeze=0
  private steam=0
  private echoImpact=false
  private ding=0
  private burst=0
  private t=0
  private hero=V(0,0,0)
  private vistaAge=0
  private arriving=false
  private was:Phase|'init'='init'
  private focal=V(0,2,0)
  private eye=V(0,3.5,12.8)
  private look=V()
  private desired=V()
  private qualityScale=0
  private touchEdge=0
  private qualityTier=-1
  private qualityFx=-1
  private width=0
  private height=0
  private rendererName=''
  private started=false
  private blackElapsed=0
  private sparkClock=0
  private crumbs:Extract<GameEvent,{type:'impact'}>[]=[]
  private contactAt=Infinity
  private windup=false
  private firstContact=-Infinity
  private active=true
  private query=new T.Raycaster()
  private plane=new T.Plane(V(0,0,1),-.207)
  private mouse=new T.Vector2()
  private ref=V()
  private pointOnScreen={x:0,y:0}
  private glHeight=0
  private get mobile(){return this.policy.device.narrow&&this.policy.device.touch}
  private portrait=false
  private shiftX=0
  private shiftY=0
  projection={x:0,y:0,cell:0}
  get info(){
    return {rise:this.bot.root.position.y,lens:this.focal.y,exposure:this.film.params.dim.value,
      renderer:this.rendererName,light:this.mobile,quality:tierNames[this.policy.tier],adjustments:this.policy.changes,
      width:this.renderer.domElement.width,height:this.renderer.domElement.height,internalHeight:this.glHeight,
      textures:this.renderer.info.memory.textures,geometries:this.renderer.info.memory.geometries,programs:this.renderer.info.programs?.length??0,
      shadows:this.policy.shadow,detail:this.qualityFx,calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,ready:this.started}
  }
  constructor(canvas:HTMLCanvasElement,private prefs:Look,private policy:FramePolicy) {
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',stencil:false})
    const gl=this.renderer.getContext()
    const name=String(gl.getParameter(gl.RENDERER))
    const ext=/^WebKit WebGL$|^WebGL(?: Renderer)?$/i.test(name)?gl.getExtension('WEBGL_debug_renderer_info'):null
    this.rendererName=ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : name
    this.policy.device.renderer=this.rendererName
    this.policy.configure()
    this.scene.background=new T.Color(0x142333)
    this.scene.fog=this.fog
    this.shadows=new KeyShadow(this.renderer,this.scene,this.sun)
    this.rim.position.set(-5,4,-5)
    this.scene.add(this.halo,this.rim,this.sun,this.key,this.fill,this.impact)
    this.fx=new Motes(this.scene)
    for(let i=0;i<3;i++){
      const m=new T.Mesh(new T.RingGeometry(1-.021/(i+1),1,72),new T.MeshBasicMaterial({color:0xffd462,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
      this.pulseRings.push(m)
      this.orbit.add(m)
    }
    this.renderer.info.autoReset=false
    this.film=new Film(this.renderer)
    this.resize()
    window.addEventListener('resize',()=>this.resize())
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.active=false})
    canvas.addEventListener('webglcontextrestored',()=>{this.shadows.restore();this.resize();this.active=true})
  }
  private async places(){
    // Let the compositor present and accept anvil taps between the large
    // procedural batches. These never share live visual state with a dive.
    const breathe=()=>new Promise<void>(r=>setTimeout(r,0))
    await breathe()
    this.camp=foundry()
    await breathe()
    this.mine=cavern()
    await breathe()
    this.other=brassDeeps()
    await breathe()
    this.silent=stillBell()
    this.scene.add(this.camp.root,this.mine.root,this.other.root,this.silent.root)
    this.camp.root.visible=this.mine.root.visible=this.other.root.visible=this.silent.root.visible=false
    performance.mark('rooms-built')
  }
  async load(g:DigGame){
    const [kubit]=await Promise.all([makeKubit(this.scene),surfaceReady(),this.echo.ready,this.reflections.ready,this.places()])
    this.bot=kubit
    this.started=true
    performance.mark('rig-ready')
    const silent={level:0,voiceLevel:0,speaking:null}
    this.camp.root.visible=this.mine.root.visible=this.other.root.visible=this.plinth.visible=this.orbit.visible=true
    this.itemTool()
    this.shadows.prepare(this.scene,[this.bot.root,this.echo.root,this.geode.root,this.pot.root])
    await this.film.prepare(this.scene,this.camera)
    performance.mark('programs-ready')
    // ANGLE often defers shader work and first uploads to the draw itself.
    // Exercise every vertex layout behind black before the first prompt.
    // None of the rehearsal game's events go to audio, storage or the relay.
    const warm=new DigGame(fresh(43),true)
    // Zero instances don't exercise the instanced spark or stone shader.
    // Touch both layouts in the hidden pass, then leave the anvil clean.
    this.fx.burst(0,1.86,.63,GOLD,24,3.1,true)
    this.fx.silt(0,1.9,.46,0xd7ffee,2,true)
    for(const id of [1,3,4,6,7,8,9,10]) {
      warm.jump(id===3?2:id)
      if(id===3){
        this.draw(warm,silent,0,true) // Arrival uses a wider frustum than sonar.
        warm.ping()
        warm.tick(.43)
      }
      if(id===4)warm.tick(.69)
      if(id===8){
        // Steam alone omits the instanced waveform, which first lights at 1.1 s.
        this.draw(warm,silent,0,true)
        warm.tick(1.53)
      }
      if(id===10) {
        warm.tick(.28)
        this.draw(warm,silent,0,true)
        warm.tick(.99)
      }
      this.draw(warm,silent,0,true)
      if (id===1)this.fx.clear()
      if (id===1 || id===3 || this.mobile)await new Promise(requestAnimationFrame)
    }
    for(const zone of [1,2]){
      warm.p.seals=zone
      warm.grid[at(0,SEALS[zone-1])]=EMPTY
      warm.phaseTo('mine')
      warm.y=SEALS[zone]-1
      this.draw(warm,silent,0,true)
      if(zone===2){
        warm.phaseTo('vista')
        warm.tick(4.63)
        this.draw(warm,silent,0,true)
      }
    }
    this.draw(g,silent,0,true)
    performance.mark('gpu-submitted')
    const gl=this.renderer.getContext() as WebGL2RenderingContext
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(fence) {
      gl.flush()
      const deadline=performance.now()+2500
      while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED && performance.now()<deadline) {
        await new Promise(r=>setTimeout(r,12))
      }
      gl.deleteSync(fence)
    }
    performance.mark('gpu-ready')
  }
  /** Present the already-black frame during the HUD's raster passes. On
   * D3D11 a fenced offscreen draw alone doesn't warm the swap chain. */
  presentBlack(){
    if(!this.active || this.film.params.dim.value!==0)return
    this.renderer.info.reset()
    this.film.render(this.scene,this.camera)
  }
  resize(){
    this.width=innerWidth
    this.height=innerHeight
    this.portrait=this.width<this.height
    this.touchEdge=this.policy.touchEdge
    const {width:w,height:h}=canvasExtent(this.width,this.height,devicePixelRatio,this.touchEdge)
    this.qualityScale=this.policy.scale
    this.qualityTier=this.policy.tier
    this.qualityFx=this.policy.effects
    this.glHeight=Math.round(h*this.qualityScale)
    if(this.renderer.domElement.width!==w||this.renderer.domElement.height!==h)this.renderer.setSize(w,h,false)
    this.camera.aspect=this.width/this.height
    this.shiftX=this.shiftY=0
    this.camera.clearViewOffset()
    this.camera.fov=this.portrait?clamp(2*Math.atan(.268/this.camera.aspect)*180/Math.PI,45.9,72):
      34*Math.max(1,Math.min(1.35,1.6/this.camera.aspect))
    this.camera.updateProjectionMatrix()
    this.film.resize(Math.round(w*this.qualityScale),this.glHeight,this.qualityTier,this.qualityFx,
      this.policy.smoothEdges)
  }
  private configureQuality(){
    const q=this.policy
    if(this.qualityScale!==q.scale||this.qualityTier!==q.tier||this.qualityFx!==q.effects||this.touchEdge!==q.touchEdge)this.resize()
    this.fx.budget=q.effects===0?.46:1
  }
  private projectInto(x:number,y:number,z:number,out=this.pointOnScreen){
    const v=this.ref.set(x,y,z).project(this.camera)
    out.x=(v.x+1)*.5*this.width
    out.y=(1-v.y)*.5*this.height
    return out
  }
  project(x:number,y:number,z:number){
    return this.projectInto(x,y,z,{x:0,y:0})
  }
  point(x:number,y:number){
    this.mouse.set(2*x/this.width-1,1-2*y/this.height)
    this.query.setFromCamera(this.mouse,this.camera)
    const at=this.query.ray.intersectPlane(this.plane,this.ref)
    if (!at) return {x:0,y:0}
    return {x:Math.round(at.x),y:Math.round(-at.y)}
  }
  private itemTool(dna?:DNA) {
    if (this.axe&&this.shown===dna) return
    if (this.axe) disposeObject(this.axe)
    this.axe=pickaxe(this.itemGroup,dna,true)
    this.axe.position.y=-.22
    this.shown=dna
    this.sigil.change(dna)
    this.firefly.material.color.set(dna?stats(dna).tint:GOLD)
    for(const m of this.pulseRings)m.material.color.copy(this.firefly.material.color)
  }
  private hit(x:number,y:number,z:number,color:T.ColorRepresentation,force:number) {
    this.impact.color.set(color)
    this.impact.position.set(x,y,z)
    this.lightning=force
    this.shake=force
    this.punch=Math.min(force,1.25)
  }
  event(e:GameEvent,g:DigGame,level:number,starting=false){
    if(e.type==='phase') {
      if (!['return','collapse','vista','birth'].includes(e.phase))this.fx.clear()
      this.lastStrum=-Infinity
      this.windup=false;this.firstContact=-Infinity
      if(e.phase!=='camp')this.contactAt=Infinity
      if(e.phase==='cold'){this.ding=this.shake=this.lightning=this.punch=this.burst=0;this.was='init'}
      if(e.phase==='mine'){this.hero.set(0,-.45,.366)}
      if(e.phase==='shop')this.hero.set(-1.55,-.435,.448)
    } else if (e.type==='fx') {
      if (e.id==='anvil' || e.id==='hammer' || e.id==='bellows') {
        this.windup=starting&&e.id==='anvil'&&g.phase==='cold'&&g.strikes===1
        this.contactAt=this.windup?Infinity:g.time+ANVIL_CONTACT
      } else if (e.id==='hurt')this.hit(g.x,-g.y,.9,0xff492e,1.12)
      else if (e.id==='break') {
        this.hit(g.x,-g.seal,1,ORES[g.zone*4+3].hue,2.25)
        this.fx.burst(g.x,-g.seal,.906,ORES[g.zone*4+3].hue,237,8.3,true)
        this.fx.silt(g.x,-g.seal,1,ORES[g.zone*4+3].hue,this.prefs.motion?27:6)
        this.burst=1.3
      } else if(e.id==='vista') {
        this.fx.burst(0,-1.4,1,0xffbe4a,112,6.1)
      }
    } else if(e.type==='geode' && e.action==='crack'){
      const hue=ORES[e.i].hue
      this.hit(0,2.78,2.1,hue,.917)
      this.fx.burst(0,2.819,1.62,hue,this.prefs.motion?116:21,3.84+level,true)
    } else if(e.type==='impact'){
      this.crumbs.push(e)
      this.freeze=Math.max(this.freeze,e.resonance?.05:.029)
    } else if(e.type==='quench') {
      this.steam=1
      this.hit(0,1.88,.63,0xffb74e,.993)
      this.fx.silt(0,1.86,.62,0xffe3a2,this.prefs.motion?19:5,true)
      this.fx.burst(0,1.86,.412,0xffcf84,this.prefs.motion?21:6,2.09)
    } else if(e.type==='birth') {
      this.itemTool(g.pick?.dna)
      this.hit(0,2.83,1.071,this.firefly.material.color,1.437)
      this.fx.burst(0,2.865,.57,this.firefly.material.color,151,5.677)
      this.burst=1
    }
  }
  private stageLights(g:DigGame,cave:boolean,shop:boolean,vista:boolean,air:number,beat:number,depth:number) {
    const low=cave?sat(1-air*2):0
    if (cave) {
      const z=shop?0:stratumAt(depth)
      this.fog.color.set(z===2?0x01020b:z===1?0x4a1f22:0x092539)
      this.fog.density=z===0?.052+Math.min(depth,CHIME_END)*.00064:z===1?.046:.042
      this.halo.color.set(0xbbeaff);this.halo.groundColor.set(0x676aa7)
      this.halo.intensity=shop?1.027:.764*(1-.71*low)
      this.sun.color.set(0xbad8ff);this.sun.intensity=shop?1.22:1.31*(1-.7*low)
      this.rim.color.set(0x8aecff);this.rim.intensity=1.95*(1-.6*low)
      this.key.color.set(shop?0xffad43:0x6ef4ff)
      this.key.position.set(shop?SHOP_X:g.x-.81,shop?1.1:-depth+1.5,shop?2.21:2.113)
      this.key.intensity=shop?4.8:4.57+beat*.39
      this.fill.position.set(shop?SHOP_X+1:g.atBoss?g.x:SHOP_X,g.atBoss && !shop?-g.seal+1.067:.717,1.542)
      this.fill.color.set(g.atBoss && !shop?0xff4488:0xffab51)
      this.fill.intensity=shop?1.97:g.atBoss?12+beat*4:6.34
      if(z===1){
        this.halo.color.set(0xffddac);this.halo.groundColor.set(0xff5425)
        this.halo.intensity*=1.137
        this.sun.color.set(0xffdbb7);this.sun.intensity*=1.32
        this.rim.color.set(0xff7036);this.rim.intensity=3.16
        this.key.color.set(0xffdec1)
        this.fill.position.set(g.x-.87,-depth-2.3,2.62)
        this.fill.color.set(0xff762b)
        this.fill.intensity=g.atBoss?14.31:7.23
      }else if(z===2){
        this.halo.intensity=.146;this.sun.intensity=.158;this.rim.intensity=.388
        this.key.color.set(0xd6f6ff)
        this.key.intensity=6.314*sat(.34+air)
        this.fill.position.set(g.x,-depth-1.32,1.122)
        this.fill.color.set(0x8495ff)
        this.fill.intensity=g.atBoss?8.231:1.513
      }
      const age=g.time-g.lastPing
      if (age>=0 && age<g.carrierTime+.48) {
        const p=sat(age/g.carrierTime)
        const weight=1-smooth(g.carrierTime,g.carrierTime+.48,age)
        this.fill.position.lerp(X.set(g.pingOrigin.x,-g.pingOrigin.y,1.28),p*weight)
        this.fill.color.lerp(pingLight,weight)
        this.fill.intensity+=7.69*weight
      }
    } else {
      this.fog.color.set(vista?0x3e3539:0x231d2b)
      this.fog.density=vista?.0495:.054
      this.halo.color.set(0xd5ecff);this.halo.groundColor.set(0xb3695f)
      this.halo.intensity=vista?.967:1.03
      this.sun.color.set(vista?0x90deff:0xffebe0);this.sun.intensity=vista?1.71:1.59
      this.rim.color.set(vista?0xffca89:0x70dbff);this.rim.intensity=2.26
      this.key.color.set(0xff791b);this.key.position.set(0,2.78,-1.604)
      this.key.intensity=(vista?14:26)+this.ding*14+beat*1.097
      this.fill.position.set(-3.283,4.317,1.446)
      this.fill.color.set(0x63c8ff)
      this.fill.intensity=vista?7.911:13.842
      if(vista&&g.zone!==0){
        const f=g.zone===2?smooth(1,5.42,g.age):0
        this.fog.color.set(0x020314)
        this.fog.density=.017
        this.halo.intensity=.36+f
        this.rim.color.set(0x819eff)
        this.sun.intensity=.72+f
        this.key.color.set(0xc1d4fa);this.key.position.set(.59,1.613,.495)
        this.key.intensity=6.144
        this.fill.intensity=2.346
      }
    }
    this.impact.intensity=this.lightning*(cave?6.2:24)*(this.prefs.flash?1:.22)
  }

  draw(g:DigGame,a:Meter,dt:number,warm=false) {
    if (!this.started || !this.active) return
    const phase=g.phase
    const cut=this.was!==phase
    const shop=phase==='shop'
    const returning=phase==='return'
    if(cut)this.arriving=phase==='camp'&&this.was==='return'
    if(phase==='vista')this.vistaAge=g.age
    if(cut&&returning&&this.was!=='vista')this.vistaAge=6
    const departing=returning&&g.spoils>=0&&this.vistaAge>.89
    const vista=phase==='vista' && g.age>.89 || departing
    const cave=(g.inPit || shop) && !vista
    const firstVista=phase==='vista' && !vista
    const birth=phase==='birth'
    const show=phase==='hall' && !!this.exhibit
    const resonance=show?g.time-this.lastStrum:Infinity
    const geode=phase==='geode'
    const camp=phase==='camp'
    const cold=phase==='cold'
    const tuning=phase==='forge' || phase==='fire'
    const quench=phase==='quench'
    const forge=phase==='fire'
    const air=g.inPit?sat(g.air/g.cap):1
    const motion=this.prefs.motion
    const opening=cold && g.strikes===0
    if (!warm && !cut && opening){
      // Keep the composited canvas active at low cadence while the operator
      // is waiting at the anvil. Never advance the scene or the beat clock.
      this.blackElapsed+=dt
      if (!this.mobile && this.blackElapsed>=.038){
        this.blackElapsed=0
        this.presentBlack()
      }
      return
    }
    this.configureQuality()
    const td=g.paused?0:dt
    this.freeze=Math.max(0,this.freeze-td)
    this.t+=this.freeze>0 && motion ? td*.14:td
    const t=this.t,age=g.age+(departing?this.vistaAge:0)
    const pulse=1-smooth(.013,.263,Math.abs(beatError(forge?g.firePosition*BEAT:g.time)))
    const pending=clamp(1-(g.time-g.lastStrike)/.44)
    const rate=motion ? 1-Math.exp(-dt*6.36) : 1
    this.lightning=damp(this.lightning,0,9.36,td)
    this.punch=damp(this.punch,0,10.338,td)
    this.ding=damp(this.ding,0,8.29,td)
    this.burst=damp(this.burst,0,2.129,td)
    this.steam=damp(this.steam,0,3.61,td)
    this.shake=damp(this.shake,0,12.83,td)
    // The visor comes up immediately. A cold sound device can take a
    // fraction of a beat to open, so hold the upswing until its first block.
    if(this.windup&&g.time-g.lastStrike>=ANVIL_CONTACT&&(!a.starting||g.time-g.lastStrike>=.34)){
      this.windup=false
      this.firstContact=g.time
      this.contactAt=g.time
    }
    this.camp.root.visible=!cave&&!vista
    this.mine.root.visible=cave
    // Pull forward clear of the rock face, then rise within one shot.
    // Never race the camera back through hundreds of rows and three sets.
    const boarding=returning&&motion?smooth(0,.38,g.age):0
    const riding=returning&&motion?smooth(.21,CLIMB,g.age):0
    const lowered=g.y
    const layer=shop?0:stratumAt(lowered)
    const brassGate=cave&&!shop&&g.get(0,CHIME_END)===EMPTY && lowered>=CHIME_END-4 && lowered<CHIME_END+13
    const hushGate=cave&&!shop&&g.get(0,BRASS_END)===EMPTY && lowered>=BRASS_END-4 && lowered<BRASS_END+13
    this.other.root.visible=brassGate||vista&&g.zone===0
    this.silent.root.visible=hushGate||vista&&g.zone>0
    if(this.other.root.visible){
      this.other.root.position.set(0,brassGate?-CHIME_END-2.11:0,brassGate?-5.707:0)
      this.other.update(motion?t:0,brassGate)
    }
    if(this.silent.root.visible){
      this.silent.root.position.set(0,hushGate?-BRASS_END-1.272:0,hushGate?-4.32:0)
      this.silent.update(t,pulse,vista&&g.zone===2,age,!motion)
    }
    this.echo.root.visible=shop || cave && g.y<10 || camp && g.p.met
    this.bot.root.visible=!geode&&!birth&&!quench&&!shop&&phase!=='hall'
    this.bot.root.rotation.z=0
    const contact=g.time>=this.contactAt && (cold||camp||forge) && !warm
    if(contact) {
      this.contactAt=Infinity
      this.ding=1
      this.hit(-.69,forge?1.994:1.86,.63,GOLD,forge?.762:1.31)
    }
    this.stageLights(g,cave,shop,vista,air,pulse,lowered)
    this.reflections.use(shop?'stall':vista?(g.zone===0?'brass':'hush'):!cave?'foundry':layer===0?'crystal':layer===1?'brass':'hush',cave?Math.min(1,.3+air):1)
    const kick=(motion?this.punch*.174:0)
    const target=this.look,pos=this.desired
    const shot=motion?sat(g.cinematic/2):0
    // Portrait panels sit below the actors. An off-axis projection keeps
    // the framing independent of the ray used to tap individual tiles.
    const ph=this.portrait
    const short=this.height<740
    const offset=ph?(shop?.29:phase==='forge'?(short?.247:.287):geode?.22:birth?.134:0):0
    const shift=show?.304:0
    if(offset!==this.shiftY || shift!==this.shiftX){
      this.shiftX=shift
      this.shiftY=offset
      if(offset||shift)this.camera.setViewOffset(this.width,this.height,this.width*shift,this.height*offset,this.width,this.height)
      else this.camera.clearViewOffset()
    }
    if (cave) {
      if (shop) {
        target.set(SHOP_X+(ph?0:1.49),.721,0)
        pos.set(SHOP_X+(ph?.222:1.812),1.477,(ph?7.91:6.778)+shot*1.22)
        this.echo.root.position.set(SHOP_X,-.316,.041)
        this.echo.root.scale.setScalar(.94)
      } else {
        const descending=phase==='mine'
        const climbing=phase==='return'
        const loss=phase==='collapse'
        const x=g.x
        const threshold=Math.abs(this.hero.y+lowered) > 5.39 || cut && descending
        const plant=descending&&(g.time-g.lastStrike<DRIVE||this.freeze>0)
        const heroStep=motion?plant?.001:1-Math.exp(-td*(climbing?24.423:19.17)):1
        // Move the rig independently of the lens. The grid catches up at landing.
        this.hero.lerp(X.set(x+g.jumpShift,-lowered-.446+g.jumpLift+2.45*riding,.368+1.29*boarding),threshold||g.jumping?1:heroStep)
        this.bot.root.position.copy(this.hero)
        this.bot.root.scale.setScalar(.538)
        this.echo.root.scale.setScalar(.722)
        this.echo.root.position.set(SHOP_X,-.325,.059)
        const nearVent=g.y>2 && g.grid[at(0,g.y)]===EMPTY && g.get(-2,g.y)===EMPTY && g.get(2,g.y)===EMPTY
        const boss=g.y>=g.seal-3
        const threat=ph&&g.mob&&descending?clamp((g.mob.x-x)*.34,-1.13,1.13):0
        const tx=ph?clamp(x*.86+threat-.711*sat(1-g.y/4),-4.09,4.09):clamp(x*.52,-2.88,2.88)
        const focusEnemy=g.mob && !climbing?clamp(g.y-g.mob.y,-1.8,2.6)*.42:0
        const centre=-(lowered+(boss?1.478:.884))+shot*1.086+focusEnemy+1.66*riding
        target.set(tx-shot*1.074,centre+(boss?.029:0),0)
        const distance=(boss?ph?13.26:12.086:nearVent?13.748:12.551)+(motion?shot*2.246+1.251*riding:0)
        pos.set(tx+.243*x-.739*shot,centre+1.735,distance-(loss?2.42*smooth(0,1.64,age):0)-kick)
        if(firstVista && motion){
          const fall=smooth(.12,.94,age)
          const plunge=sat((age-.165)/.74)
          this.bot.root.position.y-=4.373*plunge*plunge
          this.bot.root.rotation.z=-.224*plunge
          pos.z+=fall*2.72
          pos.y-=fall*1.11
          target.y-=fall*2.28
        }
      }
    } else if(vista) {
      const f=motion?1-smooth(.84,5.255,age):.3
      target.set(-.25+.62*f,.288-1.3*f,-2)
      pos.set(.8+2.35*f,1.119+2.913*f,13.8-4.311*f)
      const drop=motion?sat((age-.89)/.171):1
      const squash=motion?Math.sin(Math.PI*sat((age-1.061)/.226))*.096:0
      this.bot.root.position.set(.065,-1.493+1.183*(1-drop)-squash+1.25*riding,-.112+.4*boarding)
      this.bot.root.scale.set(.641+squash*.36,.641-squash,.641+squash*.36)
    } else {
      this.bot.root.position.set(-2.294,.795,.592)
      this.bot.root.scale.setScalar(.97)
      this.echo.root.scale.setScalar(.961)
      this.echo.root.position.set(2.494,.018,.161)
      if (cold) {
        const d=ph?10.91+g.strikes*.374:(strikesLens[g.strikes]??12.282)
        // In portrait the first composition must already include Kubit.
        // Keep the horn on the other side and recenter for the title.
        const centre=ph?-.74+g.strikes*.083:0
        target.set(centre,1.637+g.strikes*.173,0)
        pos.set(ph?-.471:1.43-g.strikes*.39,2.096+.777*g.strikes,d-kick)
      } else if(tuning) {
        const dx=ph?(forge?-.964:-.844):forge?0:1.57
        target.set(dx,ph&&!forge?1.997:1.721,0)
        pos.set(dx-.92,forge?3.353:ph?4.998:5.17,forge?8.923:10.434)
        this.bot.root.scale.setScalar(forge?(ph?.906:.995):.856)
      } else if(quench || birth) {
        target.set(0,2.589,0)
        pos.set(motion?.534*Math.sin(t*.19):0,2.53,(birth?ph?10.163:9.303:6.27)-kick)
      } else if(geode) {
        target.set(ph?0:1.627,2.48,.4)
        pos.set(ph?.123:1.757,3.31,8.715-kick)
      } else if(show){
        target.set(0,2.763,0)
        pos.set(motion?.48*Math.sin(t*.273):.2,2.715,9.58)
        this.key.color.copy(this.firefly.material.color)
        this.key.intensity=13.4+sat(1-resonance)*(this.prefs.flash?14:3.2)
      } else if(phase==='hall'){
        target.set(-.384,2.74,0)
        pos.set(-3.021,3.431,14.533)
      } else {
        target.set(0,2.674,0)
        pos.set(motion?.176*Math.sin(t*.217):0,3.631,13.767+shot*.772-kick)
      }
    }
    if(motion&&!cold&&!birth&&!show){
      // Shift the lens around the target. The near silhouettes travel farther
      // than the haze beyond them. The ray and the reticle use this matrix.
      const span=shop?.033:cave?.059:.075
      pos.x+=span*(Math.sin(t*.67)*.68+Math.sin(t*.357)*.32)
      pos.y+=span*.412*Math.sin(t*.82)
    }
    const jumpDistance=this.look.distanceTo(this.focal)
    const hardCut=this.was==='init'||warm||jumpDistance>8.5||cut && (shop || this.was==='shop'|| g.inPit && !['mine','return'].includes(this.was) || camp && this.was!=='cold')
    this.eye.lerp(pos,hardCut?1:rate)
    this.focal.lerp(target,hardCut?1:rate)
    this.camera.position.copy(this.eye)
    const shake=motion&&this.prefs.shake?this.shake*.058:0
    this.camera.position.x+=Math.sin(t*167+1.4)*shake
    this.camera.position.y+=Math.cos(t*131-.65)*shake
    this.camera.lookAt(this.focal)
    this.camera.updateMatrixWorld()
    this.was=phase
    const dist=this.windup?Math.min(.022,g.time-g.lastStrike):
      cold&&g.strikes===1&&Number.isFinite(this.firstContact)?g.time-this.firstContact+ANVIL_CONTACT:g.time-g.lastStrike
    const stroke=(cold || forge || camp) ? ANVIL_CONTACT : DRIVE
    const anim=dist<0 || dist>.426 ? 0 : dist<stroke ? dist/stroke*.54 :
      dist<.141?.54:.54+sat((dist-.141)/.285)*.46
    const walking=g.phase==='mine'?sat(1-(g.time-g.lastStep)*3.797):0
    const singing=a.speaking==='echo'?a.voiceLevel:0
    const gaze=g.mob?clamp(g.mob.x-g.x,-1,1):g.bearing?clamp(g.bearing.x-g.x,-1,1):camp?1:g.facing*.38
    const base=this.performer
    base.t=t
    base.air=air
    base.phase=phase
    base.age=age
    base.motion=motion
    base.dt=td
    base.carrying=cave?sat((sum(g.bag)+g.stones.length+g.shadow)/22):0
    base.look=gaze
    base.voice=a.speaking==='kubit'?a.voiceLevel:0
    base.energy=a.level
    base.ping=sat(1-(g.time-g.lastPing)/.97)
    base.walk=walking
    base.falling=g.jumping?true:undefined
    base.swing=anim
    base.hurt=sat(1-(g.time-g.lastDamage)/.751)
    base.facing=cave&&!shop?g.facing:1
    base.cheer=camp&&g.p.opened&&age<2
    base.lost=phase==='collapse'?smooth(.16,1.06,age):0
    base.twoHands=forge||cold||camp&&anim>0||cave&&g.lastSwing.y===1
    base.forge=forge||cold||camp
    base.billet=forge
    base.aimDown=cave&&g.lastSwing.y>0
    base.aimUp=cave&&g.lastSwing.y<0
    if(this.bot.root.visible)this.bot.update(base,g.pick)
    this.bot.contact.position.y=.018-g.jumpLift/this.bot.root.scale.y
    if(g.jumping)this.bot.contact.material.opacity*=1-.68*g.jumpLift
    if(returning)this.bot.contact.material.opacity*=1-boarding
    if(this.crumbs.length){
      const tip=this.bot.tip()
      for(let i=0;i<this.crumbs.length;i++){
        const e=this.crumbs[i]
        const hue=ORES[e.ore]?.hue??(e.ore===-4?0xff7f65:0xffe0a4)
        if(!i){
          if(this.burst<1)this.hit(tip.x,tip.y,tip.z,hue,e.resonance?.847:.466)
          this.fx.burst(tip.x,tip.y,tip.z,hue,motion?e.resonance?22:11:4,2.28+a.level)
        }
        if(e.broke){
          this.fx.burst(e.x,-e.y,.346,hue,motion?e.resonance?22:14:5,3.51+a.level,true)
          this.fx.silt(e.x,-e.y,.41,hue,motion?7:2)
        }
      }
      this.crumbs.length=0
    }
    if(contact) {
      const tip=this.bot.tip()
      this.impact.position.copy(tip)
      this.camp.contact(tip)
      this.fx.burst(tip.x,tip.y,tip.z,0xffb639,motion?52:14,5.3+a.level)
      this.fx.burst(tip.x,tip.y,tip.z,0xffeed0,motion?20:4,2.71+a.level)
    }
    this.bot.lamp.intensity*=this.bot.root.visible?1:0
    const echoStrike=g.echoSwing
    const mining=phase==='mine' && g.y<9 && g.p.met && base.ping===0
    const echoHits=mining && echoStrike>.445 && echoStrike<.81
    if(this.echo.root.visible){
      const buddy=this.helper
      buddy.t=t
      buddy.air=air
      buddy.phase=phase
      buddy.age=age
      buddy.motion=motion
      buddy.dt=td
      buddy.energy=a.level
      buddy.ping=base.ping
      buddy.twoHands=base.twoHands
      buddy.forge=base.forge
      buddy.billet=forge
      buddy.aimDown=base.aimDown
      buddy.facing=camp?-1:1
      buddy.voice=singing
      buddy.look=camp||shop?-.89:clamp((g.x-SHOP_X)*.5,-1,1)
      buddy.swing=mining&&echoStrike<.959?echoStrike/.959:0
      buddy.cheer=shop&&age<1.085
      this.echo.update(buddy)
    }
    if(echoHits && !this.echoImpact){
      const tip=this.echo.tip()
      this.fx.burst(tip.x,tip.y,tip.z,0x6ffae5,motion?16:4,1.683+a.level,true)
    }
    this.echoImpact=echoHits
    if(cave)this.mine.update(g,t,this.focal.y,pulse,this.echo.heads,a.level,!motion,ph,!!this.prefs.colour)
    else if(!vista)this.camp.update(motion?t:0,pulse,this.ding*(this.prefs.flash?1:.18),forge?.28+g.layers*.111:quench?1:0,forge,quench||birth||show)
    this.geode.root.visible=geode
    if(geode){
      this.geode.update(g,t,!motion,a.level)
      this.fill.color.set(g.prize?ORES[g.prize.ore].hue:0x82dec8)
      this.fill.position.set(.91,3.74,2.39)
      this.fill.intensity=g.prize?3.86:2.49+sat(1-(g.time-g.rattledAt)/.6)*2.54
    }
    this.orbit.visible=birth||quench||resonance<2.52
    this.pot.root.visible=phase==='forge'
    this.plinth.visible=birth||quench||show
    if(this.pot.root.visible){
      const hot=this.pot.update(g,t,pulse,td,motion)
      this.fill.color.copy(hot)
      this.fill.position.set(-.18,2.86,.83)
      this.fill.intensity=2.3+g.mixTotal*.41
    }
    if (birth||quench||show) {
      this.itemTool(show?this.exhibit:g.pick?.dna)
      const grow=show?1:birth?smooth(0,.65,age):0
      const spin=motion?(show?t*.68:t):0
      moveAura(this.axe!,spin)
      const accent=show&&motion?Math.sin(sat(resonance/.37)*Math.PI)*.11:0
      presentTool(this.plinth,this.itemGroup,spin,grow,accent,show?this.exhibit!.form:undefined)
      this.firefly.scale.setScalar(2.462+1.882*grow+.233*pulse)
      this.firefly.material.opacity=.452+.09*pulse
      this.orbit.position.set(0,2.811,-.155)
      const onset=show?resonance:age
      this.sigil.update(birth||show,onset,a.level,this.prefs.flash,motion)
      for(let i=0;i<3;i++){
        const r=sat((onset-.23*i)/1.776)
        this.pulseRings[i].material.opacity=(show?(motion?.45:0):.88)*(1-r)
        this.pulseRings[i].scale.setScalar(.15+r*(3.94+i*.32))
      }
      this.shard.material.opacity=(birth?.53:.24)+.14*Math.sin(t*4.52)
    }
    if (this.steam>.07 && t>this.sparkClock) {
      this.fx.silt(0,1.922,.614,0xcaf2e3,motion?3:1,true)
      this.sparkClock=t+.052
    }
    const enemy=g.targeting
    if(phase==='mine'){
      const x=enemy?enemy.x:g.outOfReach?g.x:g.x+g.dir.x
      const y=enemy?-enemy.y+.118:g.outOfReach?-g.y+1:-g.y-g.dir.y,z=enemy?1.41:.4
      this.projectInto(x,y,z,this.projection)
      this.projection.cell=Math.abs(this.projectInto(x+1,y,z).x-this.projection.x)
    }
    this.fx.update(t,td,this.focal.y,cave,this.width,a.level,!motion||this.mobile||this.qualityFx===0)
    const film=this.film.params
    const highlight=cold?this.projectInto(0,1.8,.3):cave?this.projectInto(g.x,-g.y,.48):this.projectInto(0,birth||show?2.8:1.82,.4)
    film.center.value.set(highlight.x/this.width,1-highlight.y/this.height)
    this.shadows.frame(this.policy.shadow,t,cut||warm,!!anim||!!walking||!!this.freeze||birth||forge,
      shop?SHOP_X:cave?g.x:0,shop?.78:cave?-lowered:vista?-.74:1.4)
    film.focus.value=Math.max(1,this.eye.distanceTo(this.focal)-(birth||show?.75:cave?.35:.23))
    film.aperture.value=shop||birth||show||geode?.85:cave?.18:forge||cold?.64:.44
    film.gain.value=cave?shop?1:.96:vista?.88:.94
    film.cave.value=cave?1:0
    film.heat.value=motion && (vista&&g.zone===0||cave&&!shop&&layer===1)?.01+t:0
    const shortfall=phase==='return'?0:Math.max(sat(1-air*2.81),sat(1-(g.air-g.reserve)*.1))
    film.alarm.value=cave && !shop?(shortfall*(this.prefs.flash?.56+pulse*.44:.7)+base.hurt*(this.prefs.flash?.437:.26))*.91:0
    film.blue.value=cave?sat(1-(g.time-g.lastPing)/1.94)*.55:0
    const eclipse=cave && !shop && layer===2 || vista && g.zone===1
    film.hush.value=cold?1-g.strikes*.21:cave?Math.max(eclipse?.83-.64*film.blue.value:0,sat((.32-air)*3.18)):eclipse?.51:0
    film.black.value=eclipse||vista&&g.zone===2?1:0
    const coldLight=openingLight[g.strikes]??1
    film.dim.value=warm?0:cold?coldLight+(this.windup||this.contactAt<Infinity ? .169 : 0)+
      this.ding*(this.prefs.flash ? .5+.103*g.strikes : .237):phase==='collapse'?1-.62*smooth(.13,1.17,age):
      quench?.415+this.steam*.532:show?.793:phase==='hall'?.185:birth?.79:1
    film.flash.value=(this.prefs.flash?1:.136)*(cold?this.ding*1.96:Math.max(.56*this.burst,.135*this.lightning))
    if(returning||this.arriving){
      const fade=returning?1-smooth(CLIMB-.49,CLIMB-.05,g.age):smooth(0,.29,g.age)
      film.dim.value*=fade
      film.flash.value*=fade
    }
    film.strength.value=(cave?.83:1.09)+(this.prefs.flash?.393:.05)*pending
    this.renderer.info.reset()
    this.film.render(this.scene,this.camera)
  }
}
